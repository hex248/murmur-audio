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

	test("cuts events at their length", () => {
		const out = render(
			scatter(constant(0.5, "audio"), { rate: perMinute(6), length: ms(10) }),
			options(6),
		);
		const hits = onsets(out.left);
		expect(hits.length).toBeGreaterThan(0);
		// each event lasts 480 samples at 48 kHz
		expect(hits.length % 480).toBe(0);
	});

	test("silent at a rate of zero", () => {
		const out = render(scatter(click(), { rate: perSecond(0) }), options());
		expect(onsets(out.left)).toHaveLength(0);
	});

	test("rejects invalid voice limits", () => {
		expect(() => scatter(click(), { rate: perSecond(1), maxVoices: 0 })).toThrow(RangeError);
	});
});
