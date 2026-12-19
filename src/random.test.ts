import { describe, expect, test } from "bun:test";
import { createContext } from "./context.ts";
import { createRandom, deriveSeed } from "./random.ts";

describe("random", () => {
	test("same seed gives the same sequence", () => {
		const a = createRandom(42);
		const b = createRandom(42);
		for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
	});

	test("different seeds diverge", () => {
		expect(createRandom(1).next()).not.toBe(createRandom(2).next());
	});

	test("values stay in range and are roughly uniform", () => {
		const random = createRandom(7);
		let sum = 0;
		for (let i = 0; i < 10000; i++) {
			const value = random.next();
			expect(value).toBeGreaterThanOrEqual(0);
			expect(value).toBeLessThan(1);
			sum += value;
		}
		expect(sum / 10000).toBeCloseTo(0.5, 1);
	});

	test("range and bipolar", () => {
		const random = createRandom(3);
		for (let i = 0; i < 1000; i++) {
			const r = random.range(10, 20);
			expect(r >= 10 && r < 20).toBe(true);
			const b = random.bipolar();
			expect(b >= -1 && b < 1).toBe(true);
		}
	});

	test("derived seeds are stable and independent", () => {
		expect(deriveSeed(1, "drips")).toBe(deriveSeed(1, "drips"));
		expect(deriveSeed(1, "drips")).not.toBe(deriveSeed(1, "air"));
		expect(deriveSeed(1, "drips")).not.toBe(deriveSeed(2, "drips"));
	});
});

describe("context", () => {
	test("defaults to 48 kHz", () => {
		const ctx = createContext();
		expect(ctx.sampleRate).toBe(48000);
		expect(ctx.blockSize).toBe(128);
		expect(ctx.seed).toBe(0);
	});

	test("random streams are keyed and reproducible", () => {
		const ctx = createContext({ seed: 9 });
		expect(ctx.random("a").next()).toBe(
			createContext({ seed: 9 }).random("a").next(),
		);
		expect(ctx.random("a").next()).not.toBe(ctx.random("b").next());
	});

	test("rejects invalid settings", () => {
		expect(() => createContext({ sampleRate: 0 })).toThrow(RangeError);
		expect(() => createContext({ blockSize: 1.5 })).toThrow(RangeError);
		expect(() => createContext({ seed: 0.5 })).toThrow(RangeError);
	});
});
