import { describe, expect, test } from "bun:test";
import { analyze } from "../analysis.ts";
import { render } from "../engine/engine.ts";
import { hz, ms, seconds } from "../units.ts";
import { impulse, type Material, materials, pluck, resonate, strike } from "./physical.ts";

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

describe("impulse", () => {
	test("is one sample at the given time", () => {
		const out = render(impulse({ at: ms(1), level: 0.5 }), {
			duration: ms(3),
			sampleRate: 1000,
			limiter: false,
		});
		expect(Array.from(out.left)).toEqual([0, 0.5, 0]);
	});
});

describe("resonate", () => {
	test("rings at each mode's frequency, gain and decay", () => {
		const out = render(
			impulse().through(
				resonate({ frequency: hz(500), modes: [{ ratio: 1, decay: seconds(1), gain: 0.5 }] }),
			),
			{ duration: seconds(1.5), limiter: false },
		);
		const peak = Math.max(...out.left.subarray(0, 480).map(Math.abs));
		expect(peak).toBeCloseTo(0.5, 1);
		const drop = levelDb(out.left, 2400) - levelDb(out.left, 50400);
		expect(drop).toBeCloseTo(60, -1);
		expect(analyze(out).brightness as number).toBeCloseTo(500, -2);
	});

	test("skips modes it can't represent and validates input", () => {
		const high = render(
			impulse().through(
				resonate({ frequency: hz(30000), modes: [{ ratio: 1, decay: seconds(1), gain: 1 }] }),
			),
			{ duration: ms(10), limiter: false },
		);
		expect(high.left.every((v) => v === 0)).toBe(true);
		expect(() => resonate({ frequency: hz(100), modes: [] })).toThrow(RangeError);
		expect(() =>
			resonate({ frequency: hz(100), modes: [{ ratio: 0, decay: seconds(1), gain: 1 }] }),
		).toThrow(RangeError);
	});
});

describe("strike", () => {
	const hit = (options: Parameters<typeof strike>[0]) =>
		analyze(render(strike(options), { duration: seconds(3), limiter: false }));

	test.each(Object.keys(materials) as Material[])("%s sits at a consistent level", (material) => {
		for (const hardness of [0, 1]) {
			for (const frequency of [150, 1200]) {
				const { peak } = hit({ frequency: hz(frequency), material, hardness });
				expect(peak).toBeGreaterThan(-12);
				expect(peak).toBeLessThan(-1);
			}
		}
	});

	test("materials ring for different lengths", () => {
		const ring = (material: Material) => hit({ frequency: hz(400), material }).decay.db40 ?? 99;
		expect(ring("stone")).toBeLessThan(ring("wood"));
		expect(ring("wood")).toBeLessThan(ring("membrane"));
		expect(ring("membrane")).toBeLessThan(ring("glass"));
		expect(ring("glass")).toBeLessThan(ring("metal"));
	});

	test("harder hits are brighter and ring scales the decay", () => {
		const soft = hit({ frequency: hz(300), material: "metal", hardness: 0 });
		const hard = hit({ frequency: hz(300), material: "metal", hardness: 1 });
		expect(hard.brightness as number).toBeGreaterThan((soft.brightness as number) * 1.3);
		const short = hit({ frequency: hz(300), material: "glass", ring: 0.5 }).decay.db40 as number;
		const long = hit({ frequency: hz(300), material: "glass", ring: 1 }).decay.db40 as number;
		expect(long).toBeGreaterThan(short * 1.6);
	});

	test("rejects invalid settings", () => {
		expect(() => strike({ frequency: hz(300), material: "cheese" as Material })).toThrow(
			RangeError,
		);
		expect(() => strike({ frequency: hz(300), material: "wood", ring: 0 })).toThrow(RangeError);
	});
});
