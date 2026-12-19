import { describe, expect, test } from "bun:test";
import { render } from "../engine/engine.ts";
import { constant, type Signal } from "../graph.ts";
import { hz, ms, seconds } from "../units.ts";
import { lfo } from "./modulation.ts";
import { brown, custom, noise, pink, saw, sine, square, triangle } from "./sources.ts";

const play = (signal: Signal<"audio">, duration = seconds(1), seed = 0) =>
	render(signal, { duration, seed, limiter: false });

function zeroCrossings(samples: Float32Array): number {
	let count = 0;
	for (let i = 1; i < samples.length; i++) {
		if (samples[i - 1] < 0 && samples[i] >= 0) count++;
	}
	return count;
}

const rms = (samples: Float32Array) =>
	Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length);

// energy above and below a split, using a one-pole lowpass as a cheap band split
function lowShare(samples: Float32Array): number {
	let state = 0;
	let low = 0;
	let total = 0;
	for (const v of samples) {
		state += 0.02 * (v - state);
		low += state * state;
		total += v * v;
	}
	return low / total;
}

describe("oscillators", () => {
	test.each([
		["sine", sine],
		["saw", saw],
		["square", square],
		["triangle", triangle],
	] as const)("%s runs at the requested frequency", (_name, osc) => {
		const out = play(osc(hz(100)));
		expect(zeroCrossings(out.left)).toBeGreaterThanOrEqual(99);
		expect(zeroCrossings(out.left)).toBeLessThanOrEqual(101);
	});

	test("stay within full scale", () => {
		for (const osc of [sine, saw, square, triangle]) {
			const out = play(osc(hz(3000)));
			expect(Math.max(...out.left.map(Math.abs))).toBeLessThan(1.2);
		}
	});

	test("square pulse width changes the duty cycle", () => {
		const narrow = play(square(hz(100), { width: 0.25 }));
		const positive = narrow.left.filter((v) => v > 0).length / narrow.frames;
		expect(positive).toBeCloseTo(0.25, 1);
	});

	test("pulse waves stay centred, even with a moving width", () => {
		const mean = (samples: Float32Array) => samples.reduce((sum, v) => sum + v, 0) / samples.length;
		expect(Math.abs(mean(play(square(hz(100), { width: 0.1 })).left))).toBeLessThan(0.01);
		const moving = play(square(hz(110), { width: lfo(hz(0.5), { min: 0.1, max: 0.9 }) }));
		expect(Math.abs(mean(moving.left))).toBeLessThan(0.01);
		expect(Math.max(...moving.left.map(Math.abs))).toBeLessThan(1.2);
	});

	test("frequency can be a signal", () => {
		const out = play(sine(constant(200, "hz")));
		expect(zeroCrossings(out.left)).toBeGreaterThanOrEqual(199);
	});

	test("phase offsets the start", () => {
		expect(play(sine(hz(1), { phase: 0.25 }), ms(1)).left[0]).toBeCloseTo(1);
	});

	test("band-limiting keeps high saws cleaner than a naive saw", () => {
		// a naive saw at 7 kHz aliases heavily; polyblep reduces the jump at each reset
		const out = play(saw(hz(7000)), ms(20));
		let maxStep = 0;
		for (let i = 1; i < out.frames; i++) {
			maxStep = Math.max(maxStep, Math.abs(out.left[i] - out.left[i - 1]));
		}
		expect(maxStep).toBeLessThan(2);
	});
});

describe("noise", () => {
	test("is reproducible from a seed", () => {
		expect(play(noise(), ms(20), 1).left).toEqual(play(noise(), ms(20), 1).left);
		expect(play(noise(), ms(20), 1).left).not.toEqual(play(noise(), ms(20), 2).left);
	});

	test("colours get progressively darker", () => {
		const white = lowShare(play(noise()).left);
		const pinkShare = lowShare(play(pink()).left);
		const brownShare = lowShare(play(brown()).left);
		expect(pinkShare).toBeGreaterThan(white);
		expect(brownShare).toBeGreaterThan(pinkShare);
	});

	test("levels are comparable and under full scale", () => {
		for (const source of [noise(), pink(), brown()]) {
			const out = play(source, seconds(5));
			expect(rms(out.left)).toBeGreaterThan(0.15);
			expect(Math.max(...out.left.map(Math.abs))).toBeLessThanOrEqual(1);
		}
	});

	test("mono by default, independent channels when stereo", () => {
		const mono = play(noise(), ms(10));
		expect(mono.left).toEqual(mono.right);
		const wide = play(noise({ stereo: true }), ms(10));
		expect(wide.left).not.toEqual(wide.right);
	});
});

describe("custom", () => {
	test("runs a function per sample with time and frame", () => {
		const out = render(
			custom((ctx) => ctx.frame),
			{ duration: ms(10), sampleRate: 1000, limiter: false },
		);
		expect(Array.from(out.left)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
		const timed = render(
			custom((ctx) => ctx.time),
			{ duration: ms(3), sampleRate: 1000, limiter: false },
		);
		expect(timed.left[2]).toBeCloseTo(0.002);
	});

	test("returns stereo pairs", () => {
		const out = play(
			custom(() => [0.1, -0.1]),
			ms(1),
		);
		expect(out.left[0]).toBeCloseTo(0.1);
		expect(out.right[0]).toBeCloseTo(-0.1);
	});

	test("reads inputs and uses seeded randomness", () => {
		const doubled = play(
			custom((ctx) => ctx.inputs[0] * 2, { inputs: [constant(0.2, "audio")] }),
			ms(1),
		);
		expect(doubled.left[0]).toBeCloseTo(0.4);
		const random = () => custom((ctx) => ctx.random());
		expect(play(random(), ms(5), 3).left).toEqual(play(random(), ms(5), 3).left);
	});

	test("can produce control signals", () => {
		const sweep = custom((ctx) => 100 + ctx.time * 100, { unit: "hz" });
		expect(sweep.unit).toBe("hz");
		expect(zeroCrossings(play(sine(sweep)).left)).toBeGreaterThan(140);
	});
});
