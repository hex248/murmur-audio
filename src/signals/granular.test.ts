import { describe, expect, test } from "bun:test";
import { render } from "../engine/engine.ts";
import type { Signal } from "../graph.ts";
import { hz, ms, perSecond, seconds } from "../units.ts";
import { granular } from "./granular.ts";
import { noise, sine } from "./sources.ts";

const play = (signal: Signal<"audio">, seed = 0) =>
	render(signal, { duration: seconds(2), seed, limiter: false });

const rms = (samples: Float32Array) =>
	Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length);

function zeroCrossings(samples: Float32Array): number {
	let count = 0;
	for (let i = 1; i < samples.length; i++) if (samples[i - 1] < 0 && samples[i] >= 0) count++;
	return count;
}

describe("granular", () => {
	test("dense clouds keep roughly the input level", () => {
		const out = play(noise().through(granular({ density: perSecond(100) })));
		const level = rms(out.left.subarray(24000));
		expect(level).toBeGreaterThan(0.35);
		expect(level).toBeLessThan(0.8);
	});

	test("pitch changes the playback speed of grains", () => {
		const octaveUp = play(
			sine(hz(200)).through(
				granular({ pitch: 2, scatter: ms(0), spread: 0, density: perSecond(60) }),
			),
		);
		// 200 Hz read at double speed is 400 Hz: about 400 crossings in the last second
		const crossings = zeroCrossings(octaveUp.left.subarray(48000));
		expect(crossings).toBeGreaterThan(360);
		expect(crossings).toBeLessThan(440);
	});

	test("spread places grains across the stereo field", () => {
		const centred = play(sine(hz(300)).through(granular({ spread: 0 })));
		expect(centred.left).toEqual(centred.right);
		const wide = play(sine(hz(300)).through(granular({ spread: 1 })));
		expect(wide.left).not.toEqual(wide.right);
	});

	test("is reproducible and silent with no grains", () => {
		const make = () => noise().through(granular({ pitchSpread: 0.2 }));
		expect(play(make(), 4).left).toEqual(play(make(), 4).left);
		const none = play(noise().through(granular({ density: perSecond(0) })));
		expect(none.left.every((v) => v === 0)).toBe(true);
	});

	test("mix blends the dry input back in", () => {
		const dry = play(sine(hz(300)));
		const blended = play(sine(hz(300)).through(granular({ mix: 0 })));
		expect(blended.left).toEqual(dry.left);
	});

	test("slow grains stay in range of the buffer", () => {
		const out = play(
			noise().through(granular({ pitch: 0.25, size: ms(400), density: perSecond(20) })),
		);
		expect(out.left.every(Number.isFinite)).toBe(true);
		expect(rms(out.left)).toBeGreaterThan(0.05);
	});

	test("rejects invalid settings", () => {
		expect(() => granular({ size: ms(0) })).toThrow(RangeError);
		expect(() => granular({ pitch: 0 })).toThrow(RangeError);
		expect(() => granular({ pitchSpread: 1 })).toThrow(RangeError);
	});
});
