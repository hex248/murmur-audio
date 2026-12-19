import { describe, expect, test } from "bun:test";
import { analyze } from "../analysis.ts";
import { render } from "../engine/engine.ts";
import { hz, seconds } from "../units.ts";
import { pluck } from "./physical.ts";

const play = (signal: ReturnType<typeof pluck>, duration = seconds(1.5), seed = 0) =>
	render(signal, { duration, seed, limiter: false });

// autocorrelation peak near the expected period, refined with a parabola
function measuredPitch(samples: Float32Array, expected: number): number {
	const from = 24000;
	const length = 8192;
	const correlate = (lag: number) => {
		let sum = 0;
		for (let i = from; i < from + length; i++) sum += samples[i] * samples[i + lag];
		return sum;
	};
	const period = 48000 / expected;
	let bestLag = Math.floor(period * 0.8);
	for (let lag = bestLag; lag <= Math.ceil(period * 1.2); lag++) {
		if (correlate(lag) > correlate(bestLag)) bestLag = lag;
	}
	const [a, b, c] = [correlate(bestLag - 1), correlate(bestLag), correlate(bestLag + 1)];
	return 48000 / (bestLag + (a - c) / (2 * (a - 2 * b + c)));
}

const cents = (measured: number, target: number) => 1200 * Math.log2(measured / target);

function levelDb(samples: Float32Array, at: number): number {
	let sum = 0;
	for (let i = at; i < at + 2400; i++) sum += samples[i] ** 2;
	return 10 * Math.log10(sum / 2400);
}

describe("pluck", () => {
	test.each([110, 440, 1760, 3520])("is in tune at %i Hz", (frequency) => {
		const out = play(pluck(hz(frequency), { decay: seconds(3), brightness: 0 }));
		expect(Math.abs(cents(measuredPitch(out.left, frequency), frequency))).toBeLessThan(3);
	});

	test.each([220, 3520])("fades by about 60 dB per decay time at %i Hz", (frequency) => {
		const out = play(pluck(hz(frequency), { decay: seconds(1) }), seconds(1.5));
		// level drop between 0.2 s and 1.2 s should be close to 60 dB
		const drop = levelDb(out.left, 9600) - levelDb(out.left, 57600);
		expect(drop).toBeGreaterThan(50);
		expect(drop).toBeLessThan(70);
	});

	test("peaks consistently below full scale", () => {
		for (const brightness of [0, 0.5, 1]) {
			const peak = analyze(play(pluck(hz(220), { brightness }))).peak;
			expect(peak).toBeLessThan(-2);
			expect(peak).toBeGreaterThan(-4);
		}
	});

	test("brightness adds treble", () => {
		const dull = analyze(play(pluck(hz(220), { brightness: 0 }))).brightness as number;
		const bright = analyze(play(pluck(hz(220), { brightness: 1 }))).brightness as number;
		expect(bright).toBeGreaterThan(dull * 1.5);
	});

	test("is reproducible, with seeds giving different plucks", () => {
		expect(play(pluck(hz(330)), seconds(0.2), 1).left).toEqual(
			play(pluck(hz(330)), seconds(0.2), 1).left,
		);
		expect(play(pluck(hz(330)), seconds(0.2), 2).left).not.toEqual(
			play(pluck(hz(330)), seconds(0.2), 1).left,
		);
	});

	test("rejects invalid settings", () => {
		expect(() => pluck(hz(0))).toThrow(RangeError);
		expect(() => pluck(hz(220), { decay: seconds(0) })).toThrow(RangeError);
	});
});
