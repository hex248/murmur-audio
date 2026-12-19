import { describe, expect, test } from "bun:test";
import { define, renderSound } from "../define.ts";
import { param } from "../params.ts";
import { lowpass } from "../signals/effects.ts";
import { drift } from "../signals/modulation.ts";
import { noise, sine } from "../signals/sources.ts";
import { db, hz, ms, seconds } from "../units.ts";

// smooth, never-repeating material: any jump at the seam stands out against it
const ambience = define({
	name: "ambience",
	duration: "endless",
	params: { seed: param.seed(1) },
	render: () =>
		noise({ stereo: true }).through(lowpass(drift(hz(200), hz(600), { period: seconds(1) }))),
});

function steps(samples: Float32Array) {
	let max = 0;
	for (let i = 1; i < samples.length; i++)
		max = Math.max(max, Math.abs(samples[i] - samples[i - 1]));
	return { max, seam: Math.abs(samples[0] - samples[samples.length - 1]) };
}

describe("loop", () => {
	test("renders exactly the requested length", () => {
		const { buffer } = renderSound(ambience, { duration: seconds(3), loop: true });
		expect(buffer.frames).toBe(144000);
	});

	test("the seam is no bigger than any step inside the loop", () => {
		const { buffer } = renderSound(ambience, { duration: seconds(3), loop: true, limiter: false });
		for (const channel of [buffer.left, buffer.right]) {
			const { max, seam } = steps(channel);
			expect(seam).toBeLessThanOrEqual(max);
		}
	});

	test("without a crossfade the seam would jump", () => {
		const plain = renderSound(ambience, { duration: seconds(3), limiter: false }).buffer;
		const looped = renderSound(ambience, {
			duration: seconds(3),
			loop: true,
			limiter: false,
		}).buffer;
		expect(steps(looped.left).seam).toBeLessThan(steps(plain.left).seam);
	});

	test("level stays steady through the crossfade", () => {
		const { buffer } = renderSound(ambience, { duration: seconds(8), loop: true, limiter: false });
		const rms = (from: number, to: number) => {
			let sum = 0;
			for (let i = from; i < to; i++) sum += buffer.left[i] ** 2;
			return Math.sqrt(sum / (to - from));
		};
		// the first 2 s are the crossfade, the rest is untouched
		const faded = rms(0, 96000);
		const body = rms(96000, buffer.frames);
		expect(Math.abs(20 * Math.log10(faded / body))).toBeLessThan(1.5);
	});

	test("respects crossfade and preroll options and stays reproducible", () => {
		const options = {
			duration: seconds(1),
			loop: { crossfade: ms(100), preroll: ms(500) },
			seed: 3,
		};
		const a = renderSound(ambience, options).buffer;
		const b = renderSound(ambience, options).buffer;
		expect(a.left).toEqual(b.left);
		// past the crossfade, the loop is the plain render shifted by the preroll
		const plain = renderSound(ambience, { duration: seconds(2), seed: 3, limiter: false }).buffer;
		const raw = renderSound(ambience, { ...options, limiter: false }).buffer;
		expect(raw.left[10000]).toBeCloseTo(plain.left[10000 + 24000], 6);
	});

	test("limits as a loop, keeping peaks under the ceiling", () => {
		const loud = define({
			name: "loud",
			duration: seconds(1),
			render: () => sine(hz(110)).gain(db(12)),
		});
		const { buffer } = renderSound(loud, { loop: true });
		const ceiling = db(-1).linear + 1e-6;
		expect(buffer.left.every((v) => Math.abs(v) <= ceiling)).toBe(true);
	});
});
