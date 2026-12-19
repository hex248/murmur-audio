import { describe, expect, test } from "bun:test";
import { createStereoBuffer } from "../buffer.ts";
import { createContext } from "../context.ts";
import { constant, mix, node, Signal } from "../graph.ts";
import { db, ms, seconds } from "../units.ts";
import { extendRegistry } from "./builtins.ts";
import { compile, render, renderLayers } from "./engine.ts";
import { limit } from "./limiter.ts";
import type { ProcessorFactory } from "./types.ts";

// counts frames so tests can see block boundaries; noise uses the node's random stream
const counter: ProcessorFactory = () => {
	let frame = 0;
	return {
		process(_inputs, output, frames) {
			for (let i = 0; i < frames; i++) {
				output.left[i] = frame;
				output.right[i] = -frame;
				frame++;
			}
		},
	};
};

const testNoise: ProcessorFactory = (_node, env) => ({
	process(_inputs, output, frames) {
		for (let i = 0; i < frames; i++) {
			const value = env.random.bipolar() * 0.5;
			output.left[i] = value;
			output.right[i] = value;
		}
	},
});

const registry = extendRegistry({ counter, "test-noise": testNoise });
const counterSignal = () => new Signal(node("counter"), "audio");
const noise = () => new Signal(node("test-noise"), "audio");

describe("render", () => {
	test("renders the requested length across partial blocks", () => {
		const out = render(counterSignal(), {
			duration: seconds(1),
			sampleRate: 1000,
			blockSize: 64,
			registry,
			limiter: false,
		});
		expect(out.frames).toBe(1000);
		expect(out.left[0]).toBe(0);
		expect(out.left[999]).toBe(999);
		expect(out.right[500]).toBe(-500);
	});

	test("applies gain and mixing", () => {
		const out = render(mix(constant(0.25, "audio"), constant(0.25, "audio").gain(db(-6))), {
			duration: ms(10),
			limiter: false,
		});
		expect(out.left[0]).toBeCloseTo(0.25 + 0.25 * 0.501, 3);
	});

	test("same seed renders the same audio", () => {
		const options = { duration: ms(50), seed: 4, registry };
		const a = render(noise(), options);
		const b = render(noise(), options);
		expect(a.left).toEqual(b.left);
		expect(render(noise(), { ...options, seed: 5 }).left).not.toEqual(a.left);
	});

	test("shared nodes are processed once per block", () => {
		const shared = counterSignal();
		const out = render(mix(shared, shared), {
			duration: ms(10),
			sampleRate: 1000,
			registry,
			limiter: false,
		});
		expect(Array.from(out.left)).toEqual([0, 2, 4, 6, 8, 10, 12, 14, 16, 18]);
	});

	test("unknown node types fail clearly", () => {
		expect(() => render(new Signal(node("nope"), "audio"), { duration: ms(1) })).toThrow(
			'no processor registered for node type "nope"',
		);
	});

	test("non-finite samples are replaced with silence", () => {
		const broken: ProcessorFactory = () => ({
			process(_inputs, output, frames) {
				output.left.fill(Number.NaN, 0, frames);
				output.right.fill(Number.POSITIVE_INFINITY, 0, frames);
			},
		});
		const out = render(new Signal(node("broken"), "audio"), {
			duration: ms(5),
			registry: extendRegistry({ broken }),
		});
		expect(out.left.every((v) => v === 0) && out.right.every((v) => v === 0)).toBe(true);
	});
});

describe("layers", () => {
	test("layers are summed", () => {
		const out = renderLayers(
			{ a: constant(0.1, "audio"), b: constant(0.2, "audio") },
			{ duration: ms(5), limiter: false },
		);
		expect(out.left[0]).toBeCloseTo(0.3);
	});

	test("removing a layer leaves the others unchanged", () => {
		const options = { duration: ms(20), seed: 1, registry, limiter: false };
		const both = renderLayers({ air: noise(), drips: noise() }, options);
		const airOnly = renderLayers({ air: noise() }, options);
		const dripsOnly = renderLayers({ drips: noise() }, options);
		for (let i = 0; i < both.frames; i++) {
			expect(both.left[i]).toBeCloseTo(airOnly.left[i] + dripsOnly.left[i], 6);
		}
	});

	test("sub-graphs compile with their own random namespace", () => {
		const ctx = createContext({ seed: 2 });
		const a = compile(noise().node, ctx, registry, "a");
		const b = compile(noise().node, ctx, registry, "b");
		a.process(8);
		b.process(8);
		expect(a.output.left).not.toEqual(b.output.left);
	});
});

describe("limiter", () => {
	test("keeps every sample under the ceiling", () => {
		const out = render(noise().gain(db(18)), { duration: ms(200), seed: 3, registry });
		const ceiling = db(-1).linear;
		for (let i = 0; i < out.frames; i++) {
			expect(Math.abs(out.left[i])).toBeLessThanOrEqual(ceiling + 1e-6);
		}
	});

	test("leaves quiet audio untouched", () => {
		const quiet = render(noise(), { duration: ms(50), seed: 3, registry });
		const raw = render(noise(), { duration: ms(50), seed: 3, registry, limiter: false });
		expect(quiet.left).toEqual(raw.left);
	});

	test("reduces gain smoothly around a single spike", () => {
		const buffer = createStereoBuffer(48000, 48000);
		buffer.left.fill(0.5);
		buffer.right.fill(0.5);
		buffer.left[2400] = 2;
		limit(buffer);
		expect(buffer.left[2400]).toBeLessThanOrEqual(db(-1).linear + 1e-6);
		// gain ramps down ahead of the spike instead of jumping
		expect(buffer.left[2400 - 120]).toBeLessThan(0.5);
		expect(buffer.left[2400 - 120]).toBeGreaterThan(buffer.left[2399] - 1e-6);
		// and recovers afterwards
		expect(buffer.left[47999]).toBeCloseTo(0.5, 3);
	});

	test("can be switched off", () => {
		const out = render(constant(2, "audio"), { duration: ms(5), limiter: false });
		expect(out.left[0]).toBe(2);
	});
});
