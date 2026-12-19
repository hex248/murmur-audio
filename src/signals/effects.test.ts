import { describe, expect, test } from "bun:test";
import { render } from "../engine/engine.ts";
import { constant, type Signal } from "../graph.ts";
import { db, hz, ms, seconds } from "../units.ts";
import { bandpass, delay, fm, highpass, lowpass, notch, reverb, saturate } from "./effects.ts";
import { perc } from "./modulation.ts";
import { custom, noise, sine } from "./sources.ts";

const play = (signal: Signal<"audio">, duration = seconds(1)) =>
	render(signal, { duration, limiter: false });

// rms of the second half, after filters settle
function rms(samples: Float32Array, from = Math.floor(samples.length / 2)): number {
	let sum = 0;
	for (let i = from; i < samples.length; i++) sum += samples[i] ** 2;
	return Math.sqrt(sum / (samples.length - from));
}

const SINE_RMS = Math.SQRT1_2;

describe("filters", () => {
	test("lowpass passes lows and cuts highs", () => {
		expect(rms(play(sine(hz(100)).through(lowpass(hz(1000)))).left)).toBeCloseTo(SINE_RMS, 1);
		expect(rms(play(sine(hz(8000)).through(lowpass(hz(500)))).left)).toBeLessThan(0.02);
	});

	test("highpass passes highs and cuts lows", () => {
		expect(rms(play(sine(hz(8000)).through(highpass(hz(500)))).left)).toBeCloseTo(SINE_RMS, 1);
		expect(rms(play(sine(hz(60)).through(highpass(hz(2000)))).left)).toBeLessThan(0.01);
	});

	test("bandpass keeps the centre, notch removes it", () => {
		const centre = sine(hz(1000));
		expect(rms(play(centre.through(bandpass(hz(1000)))).left)).toBeCloseTo(SINE_RMS, 1);
		expect(
			rms(play(sine(hz(100)).through(bandpass(hz(1000), { resonance: 5 }))).left),
		).toBeLessThan(0.05);
		expect(rms(play(centre.through(notch(hz(1000)))).left)).toBeLessThan(0.01);
	});

	test("resonance boosts the cutoff", () => {
		const flat = rms(play(sine(hz(1000)).through(lowpass(hz(1000)))).left);
		const ringing = rms(play(sine(hz(1000)).through(lowpass(hz(1000), { resonance: 8 }))).left);
		expect(ringing).toBeGreaterThan(flat * 4);
	});

	test("cutoff can be modulated and stays stable", () => {
		const sweepUp = custom((ctx) => 50 + ctx.time * 20000, { unit: "hz" });
		const out = play(noise().through(lowpass(sweepUp, { resonance: 4 })));
		expect(out.left.every(Number.isFinite)).toBe(true);
		expect(Math.max(...out.left.map(Math.abs))).toBeLessThan(10);
	});

	test("rejects invalid resonance", () => {
		expect(() => lowpass(hz(100), { resonance: 0 })).toThrow(RangeError);
	});
});

describe("pan", () => {
	test("centre is unity, hard left silences the right", () => {
		const centre = play(constant(0.5, "audio").pan(0), ms(1));
		expect(centre.left[0]).toBeCloseTo(0.5);
		expect(centre.right[0]).toBeCloseTo(0.5);
		const left = play(constant(0.5, "audio").pan(-1), ms(1));
		expect(left.right[0]).toBeCloseTo(0);
		expect(left.left[0]).toBeGreaterThan(0.5);
	});
});

describe("delay", () => {
	test("echoes after the delay time", () => {
		const click = custom((ctx) => (ctx.frame === 0 ? 1 : 0));
		const out = render(click.through(delay({ time: ms(100), feedback: 0.5, mix: 0.5 })), {
			duration: ms(350),
			sampleRate: 1000,
			limiter: false,
		});
		expect(out.left[0]).toBeCloseTo(0.5);
		expect(out.left[100]).toBeCloseTo(0.5);
		expect(out.left[200]).toBeCloseTo(0.25);
		expect(out.left[300]).toBeCloseTo(0.125);
		expect(out.left[50]).toBe(0);
	});

	test("rejects runaway feedback", () => {
		expect(() => delay({ time: ms(10), feedback: 1 })).toThrow(RangeError);
	});
});

describe("reverb", () => {
	const hit = () => noise().shape(perc({ decay: ms(20) }));

	test("adds a decaying tail", () => {
		const out = play(hit().through(reverb({ decay: seconds(1), mix: 1 })), seconds(2));
		const early = rms(out.left.subarray(4800, 9600), 0);
		const late = rms(out.left.subarray(48000, 52800), 0);
		expect(early).toBeGreaterThan(0.005);
		expect(late).toBeLessThan(early / 100);
	});

	test("larger spaces ring longer", () => {
		const tail = (size: number) =>
			rms(play(hit().through(reverb({ size, mix: 1 })), seconds(2)).left.subarray(48000, 72000), 0);
		expect(tail(1)).toBeGreaterThan(tail(0.1) * 10);
	});

	test("spreads a mono source across the stereo field", () => {
		const out = play(hit().through(reverb({ mix: 1 })), seconds(1));
		expect(out.left).not.toEqual(out.right);
	});

	test("stays stable with a long decay", () => {
		const out = play(noise().through(reverb({ decay: seconds(20), mix: 1 })), seconds(3));
		expect(Math.max(...out.left.map(Math.abs))).toBeLessThan(10);
	});

	test("dry when mix is zero", () => {
		expect(play(sine(hz(100)).through(reverb({ mix: 0 })), ms(50)).left).toEqual(
			play(sine(hz(100)), ms(50)).left,
		);
	});
});

describe("saturate", () => {
	test("keeps loud input within full scale", () => {
		const out = play(
			sine(hz(100))
				.gain(db(12))
				.through(saturate({ drive: db(12) })),
		);
		expect(Math.max(...out.left.map(Math.abs))).toBeLessThanOrEqual(1);
	});

	test("clean when mix is zero", () => {
		const out = play(constant(0.5, "audio").through(saturate({ mix: 0 })), ms(1));
		expect(out.left[0]).toBe(0.5);
	});
});

describe("fm", () => {
	test("with zero index it is a plain sine", () => {
		const a = play(fm({ carrier: hz(440), ratio: 2, index: 0 }), ms(50)).left;
		const b = play(sine(hz(440)), ms(50)).left;
		for (let i = 0; i < a.length; i++) expect(a[i]).toBeCloseTo(b[i], 4);
	});

	test("higher index adds brightness", () => {
		const roughness = (index: number) => {
			const v = play(fm({ carrier: hz(200), ratio: 1.4, index }), seconds(0.5)).left;
			let sum = 0;
			for (let i = 1; i < v.length; i++) sum += Math.abs(v[i] - v[i - 1]);
			return sum;
		};
		expect(roughness(5)).toBeGreaterThan(roughness(0.5) * 2);
	});
});
