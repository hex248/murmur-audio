import { describe, expect, test } from "bun:test";
import { analyze } from "./analysis.ts";
import { createStereoBuffer } from "./buffer.ts";
import { render } from "./engine/engine.ts";
import { constant, mix, type Signal } from "./graph.ts";
import { highpass, lowpass } from "./signals/effects.ts";
import { perc } from "./signals/modulation.ts";
import { noise, sine } from "./signals/sources.ts";
import { db, hz, ms, seconds } from "./units.ts";

const measure = (signal: Signal<"audio">, duration = seconds(2)) =>
	analyze(render(signal, { duration, limiter: false }));

describe("analyze", () => {
	test("measures level and loudness of a reference tone", () => {
		// a 1 kHz tone at -20 dBFS in both channels reads about -20 LUFS
		const a = measure(sine(hz(1000)).gain(db(-20)));
		expect(a.peak).toBeCloseTo(-20, 1);
		expect(a.rms).toBeCloseTo(-23.01, 1);
		expect(a.loudness).not.toBeNull();
		expect(a.loudness as number).toBeCloseTo(-20, 0);
		expect(a.clippedSamples).toBe(0);
		expect(a.warnings).toEqual([]);
	});

	test("k-weighting reads low rumble as quieter than its level", () => {
		const low = measure(sine(hz(40)).gain(db(-20)));
		expect(low.loudness as number).toBeLessThan(-21);
	});

	test("brightness follows the spectrum", () => {
		const dark = measure(noise().through(lowpass(hz(500))));
		const bright = measure(noise().through(highpass(hz(5000))));
		expect(dark.brightness as number).toBeLessThan(1500);
		expect(bright.brightness as number).toBeGreaterThan(6000);
		expect(measure(sine(hz(1000))).brightness as number).toBeCloseTo(1000, -2);
	});

	test("brightness counts content right at the start of a file", () => {
		// a bright click with its energy in the first few milliseconds
		const click = noise()
			.through(highpass(hz(4000)))
			.shape(perc({ attack: ms(0.2), decay: ms(5) }));
		const plain = measure(click, ms(30)).brightness as number;
		// same sound with silence before it should measure about the same
		const shifted = render(click, { duration: ms(73), limiter: false });
		const delayed = {
			...shifted,
			left: new Float32Array(shifted.frames),
			right: new Float32Array(shifted.frames),
		};
		delayed.left.set(shifted.left.subarray(0, shifted.frames - 2064), 2064);
		delayed.right.set(shifted.right.subarray(0, shifted.frames - 2064), 2064);
		const reference = analyze(delayed).brightness as number;
		expect(plain).toBeGreaterThan(4000);
		expect(Math.abs(plain - reference) / reference).toBeLessThan(0.1);
	});

	test("measures decay from the loudest moment", () => {
		const a = measure(sine(hz(440)).shape(perc({ attack: ms(1), decay: ms(500) })));
		expect(a.decay.db20).toBeCloseTo(0.167, 1);
		expect(a.decay.db60).toBeCloseTo(0.5, 1);
		expect(a.trailingSilence).toBeGreaterThan(1.3);
		expect(a.warnings.some((w) => w.includes("silence at the end"))).toBe(true);
	});

	test("reports clipping, dc offset and silence", () => {
		const clipped = measure(constant(1, "audio"), ms(100));
		expect(clipped.clippedSamples).toBe(9600);
		expect(clipped.dcOffset).toBeCloseTo(1);
		expect(clipped.warnings.some((w) => w.includes("clipped"))).toBe(true);

		const silent = analyze(createStereoBuffer(4800, 48000));
		expect(silent.loudness).toBeNull();
		expect(silent.peak).toBe(Number.NEGATIVE_INFINITY);
		expect(silent.silentShare).toBe(1);
		expect(silent.warnings).toEqual(["the file is silent"]);
	});

	test("stereo correlation", () => {
		expect(measure(sine(hz(300))).stereoCorrelation).toBeCloseTo(1);
		expect(Math.abs(measure(noise({ stereo: true })).stereoCorrelation)).toBeLessThan(0.05);
		const inverted = render(mix(sine(hz(300))), { duration: ms(200), limiter: false });
		for (let i = 0; i < inverted.frames; i++) inverted.right[i] = -inverted.left[i];
		expect(analyze(inverted).stereoCorrelation).toBeCloseTo(-1);
	});

	test("handles files shorter than a gating block", () => {
		const a = measure(sine(hz(1000)).gain(db(-20)), ms(100));
		expect(a.loudness as number).toBeCloseTo(-20, 0);
	});
});
