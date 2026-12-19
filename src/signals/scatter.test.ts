import { describe, expect, test } from "bun:test";
import { render } from "../engine/engine.ts";
import { constant } from "../graph.ts";
import { hz, ms, perMinute, perSecond, seconds } from "../units.ts";
import { perc } from "./modulation.ts";
import { scatter } from "./scatter.ts";
import { custom, sine } from "./sources.ts";

// a one-sample click, so each event is easy to find in the output
const click = () => custom((ctx) => (ctx.frame === 0 ? 1 : 0));

const onsets = (samples: Float32Array) => {
	const found: number[] = [];
	samples.forEach((v, i) => {
		if (v !== 0) found.push(i);
	});
	return found;
};

const options = (seed = 0) => ({ duration: seconds(10), seed, limiter: false as const });

describe("scatter", () => {
	test("fires events at roughly the requested rate", () => {
		const out = render(scatter(click(), { rate: perSecond(5) }), options());
		const count = onsets(out.left).length;
		expect(count).toBeGreaterThan(30);
		expect(count).toBeLessThan(70);
	});

	test("timing is random but reproducible", () => {
		const a = onsets(render(scatter(click(), { rate: perSecond(5) }), options(1)).left);
		const b = onsets(render(scatter(click(), { rate: perSecond(5) }), options(1)).left);
		const c = onsets(render(scatter(click(), { rate: perSecond(5) }), options(2)).left);
		expect(a).toEqual(b);
		expect(a).not.toEqual(c);
		const gaps = a.slice(1).map((v, i) => v - a[i]);
		expect(new Set(gaps).size).toBeGreaterThan(gaps.length / 2);
	});

	test("events land on exact samples, not block boundaries", () => {
		const out = render(scatter(click(), { rate: perSecond(20) }), options(3));
		expect(onsets(out.left).some((i) => i % 128 !== 0)).toBe(true);
	});

	test("events ring across block boundaries", () => {
		const ring = () => sine(hz(1000)).shape(perc({ decay: ms(50) }));
		const out = render(scatter(ring, { rate: perSecond(2) }), options(4));
		const first = onsets(out.left)[0];
		// a 50 ms ring spans many 128-sample blocks without gaps
		for (let i = first + 1; i < first + 2000; i++) {
			expect(Math.abs(out.left[i]) + Math.abs(out.left[i + 1])).toBeGreaterThan(0);
		}
	});

	test("varies pitch, gain and pan per event", () => {
		const pitches: number[] = [];
		const source = (event: { pitch: number }) => {
			pitches.push(event.pitch);
			return click();
		};
		const out = render(
			scatter(source, { rate: perSecond(10), vary: { pitch: 0.2, gain: 0.5, pan: 1 } }),
			options(5),
		);
		expect(Math.min(...pitches)).toBeGreaterThanOrEqual(0.8);
		expect(Math.max(...pitches)).toBeLessThanOrEqual(1.2);
		expect(new Set(pitches).size).toBe(pitches.length);
		const hits = onsets(out.left);
		const levels = hits.map((i) => out.left[i] + out.right[i]);
		expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThan(0.2);
		expect(hits.some((i) => Math.abs(out.left[i] - out.right[i]) > 0.1)).toBe(true);
	});

	test("ends events at their length with a short fade", () => {
		const out = render(
			scatter(constant(0.5, "audio"), { rate: perMinute(6), length: ms(20) }),
			options(6),
		);
		const hits = onsets(out.left);
		expect(hits.length).toBeGreaterThan(0);
		// each event lasts 960 samples at 48 kHz
		expect(hits.length % 960).toBe(0);
		// the last 5 ms ramp down instead of stopping at full level
		const end = hits[959];
		expect(out.left[end]).toBeLessThan(0.01);
		expect(out.left[end - 120]).toBeCloseTo(0.25, 1);
		expect(out.left[end - 300]).toBeCloseTo(0.5, 2);
	});

	test("stealing a voice fades it out instead of cutting it", () => {
		const out = render(
			scatter(constant(0.5, "audio"), { rate: perSecond(40), maxVoices: 1, length: seconds(1) }),
			{ duration: seconds(2), seed: 7, limiter: false },
		);
		// a stolen voice overlaps the new one briefly while it fades, so the sum
		// rises above a single voice but never reaches two full voices for long
		const overlapping = out.left.filter((v) => v > 0.55).length;
		expect(overlapping).toBeGreaterThan(0);
		expect(overlapping).toBeLessThan(out.frames * 0.2);
		// events closer together than the fade can stack a few fading voices
		expect(Math.max(...out.left)).toBeLessThan(1.5);
	});

	test("silent at a rate of zero", () => {
		const out = render(scatter(click(), { rate: perSecond(0) }), options());
		expect(onsets(out.left)).toHaveLength(0);
	});

	test("rejects invalid voice limits", () => {
		expect(() => scatter(click(), { rate: perSecond(1), maxVoices: 0 })).toThrow(RangeError);
	});
});
