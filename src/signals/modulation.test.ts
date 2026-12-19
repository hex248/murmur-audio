import { describe, expect, test } from "bun:test";
import { render } from "../engine/engine.ts";
import type { Signal, SignalUnit } from "../graph.ts";
import { hz, ms, seconds } from "../units.ts";
import { adsr, drift, envelope, lfo, perc, sweep } from "./modulation.ts";
import { sine } from "./sources.ts";

// control signals are rendered by treating them as audio for inspection
const values = (signal: Signal<SignalUnit>, duration = seconds(1), seed = 0) =>
	render(signal as unknown as Signal<"audio">, {
		duration,
		seed,
		sampleRate: 1000,
		limiter: false,
	}).left;

describe("perc", () => {
	test("rises over the attack then decays to -60 dB", () => {
		const v = values(perc({ attack: ms(10), decay: ms(500) }));
		expect(v[0]).toBe(0);
		expect(v[5]).toBeCloseTo(0.5, 1);
		expect(v[10]).toBeCloseTo(1, 2);
		expect(v[260]).toBeCloseTo(0.0316, 2); // halfway through the decay is -30 dB
		expect(v[600]).toBe(0);
	});

	test("shapes a tone", () => {
		const out = render(sine(hz(440)).shape(perc({ decay: ms(50) })), {
			duration: ms(200),
			limiter: false,
		});
		expect(Math.max(...out.left.subarray(9000).map(Math.abs))).toBe(0);
	});
});

describe("adsr", () => {
	test("holds the sustain level until release", () => {
		const v = values(
			adsr({ attack: ms(10), decay: ms(90), sustain: 0.5, hold: ms(500), release: ms(200) }),
		);
		expect(v[10]).toBeCloseTo(1, 2);
		expect(v[300]).toBeCloseTo(0.5);
		expect(v[499]).toBeCloseTo(0.5);
		expect(v[600]).toBeLessThan(0.1);
		expect(v[800]).toBe(0);
	});
});

describe("envelope", () => {
	test("interpolates between points and holds the last value", () => {
		const v = values(
			envelope([
				[ms(0), 0],
				[ms(100), 1],
				[ms(200), 0.5],
			]),
		);
		expect(v[50]).toBeCloseTo(0.5);
		expect(v[150]).toBeCloseTo(0.75);
		expect(v[900]).toBe(0.5);
	});

	test("carries the unit of its values", () => {
		const pitch = envelope([
			[ms(0), hz(200)],
			[ms(100), hz(400)],
		]);
		expect(pitch.unit).toBe("hz");
		expect(perc({ decay: ms(10) }).unit).toBe("amount");
	});

	test("rejects mixed units and unordered points", () => {
		expect(() =>
			envelope([
				[ms(0), hz(200)],
				[ms(10), 3 as never],
			]),
		).toThrow(TypeError);
		expect(() =>
			envelope([
				[ms(10), 0],
				[ms(5), 1],
			]),
		).toThrow(RangeError);
	});
});

describe("sweep", () => {
	test("glides exponentially by default", () => {
		const v = values(sweep(hz(100), hz(400), ms(100)));
		expect(v[0]).toBeCloseTo(100);
		expect(v[50]).toBeCloseTo(200, 0); // geometric midpoint
		expect(v[500]).toBeCloseTo(400);
	});

	test("can glide linearly", () => {
		expect(values(sweep(0, 1, ms(100), { curve: "linear" }))[50]).toBeCloseTo(0.5);
	});
});

describe("lfo", () => {
	test("moves between min and max at the given rate", () => {
		const v = values(lfo(hz(2), { min: 0.2, max: 0.8 }));
		expect(Math.min(...v)).toBeCloseTo(0.2, 2);
		expect(Math.max(...v)).toBeCloseTo(0.8, 2);
		expect(v[125]).toBeCloseTo(0.8, 2); // quarter of a 2 Hz cycle
	});

	test("can modulate a frequency", () => {
		const vibrato = lfo(hz(5), { min: hz(430), max: hz(450) });
		expect(vibrato.unit).toBe("hz");
		const v = values(vibrato);
		expect(Math.min(...v)).toBeGreaterThanOrEqual(430 - 1e-3);
	});
});

describe("drift", () => {
	test("stays in range, moves smoothly and is seeded", () => {
		const v = values(drift(hz(300), hz(900), { period: ms(200) }), seconds(5), 1);
		let maxStep = 0;
		for (let i = 1; i < v.length; i++) maxStep = Math.max(maxStep, Math.abs(v[i] - v[i - 1]));
		expect(Math.min(...v)).toBeGreaterThanOrEqual(300 - 1e-3);
		expect(Math.max(...v)).toBeLessThanOrEqual(900 + 1e-3);
		expect(Math.max(...v) - Math.min(...v)).toBeGreaterThan(200);
		expect(maxStep).toBeLessThan(20);
		const again = values(drift(hz(300), hz(900), { period: ms(200) }), seconds(5), 1);
		expect(again).toEqual(v);
	});

	test("works with plain amounts and scales", () => {
		const d = drift(0, 1, { period: seconds(1) }).scale(0.5);
		expect(d.unit).toBe("amount");
		expect(Math.max(...values(d, seconds(5)))).toBeLessThanOrEqual(0.5);
	});
});
