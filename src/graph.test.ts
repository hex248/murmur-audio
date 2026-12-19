import { describe, expect, test } from "bun:test";
import {
	constant,
	type Effect,
	mix,
	node,
	Signal,
	toAmount,
	toDuration,
	toFrequency,
	walk,
} from "./graph.ts";
import { db, hz, ms } from "./units.ts";

const source = (name = "test") => new Signal(node("test-source", [], { name }), "audio");

describe("signal", () => {
	test("through applies an effect", () => {
		const wrap: Effect = (input) => new Signal(node("wrapped", [input.node]), "audio");
		const out = source().through(wrap);
		expect(out.node.type).toBe("wrapped");
		expect(out.node.inputs[0]?.type).toBe("test-source");
	});

	test("gain in decibels becomes a linear multiplier", () => {
		const out = source().gain(db(-6));
		expect(out.node.type).toBe("multiply");
		expect(out.node.inputs[1]?.options.value).toBeCloseTo(0.501, 3);
	});

	test("gain accepts a plain amount or a control signal", () => {
		expect(source().gain(0.25).node.inputs[1]?.options.value).toBe(0.25);
		const lfo = new Signal(node("test-lfo"), "amount");
		expect(source().gain(lfo).node.inputs[1]).toBe(lfo.node);
	});

	test("scale and shape keep the unit", () => {
		const cutoff = constant(800, "hz").scale(0.5);
		expect(cutoff.unit).toBe("hz");
		const env = new Signal(node("test-env"), "amount");
		expect(source().shape(env).node.inputs[1]).toBe(env.node);
	});
});

describe("mix", () => {
	test("sums signals", () => {
		const out = mix(source("a"), source("b"), source("c"));
		expect(out.node.type).toBe("mix");
		expect(out.node.inputs).toHaveLength(3);
	});

	test("one input is returned as is, none is silence", () => {
		const only = source();
		expect(mix(only)).toBe(only);
		expect(mix().node.options.value).toBe(0);
	});
});

describe("unit conversion", () => {
	test("fixed values become constant signals", () => {
		expect(toFrequency(hz(440)).node.options.value).toBe(440);
		expect(toDuration(ms(250)).node.options.value).toBe(0.25);
		expect(toAmount(0.3).node.options.value).toBe(0.3);
	});

	test("signals pass straight through", () => {
		const sweep = new Signal(node("test-sweep"), "hz");
		expect(toFrequency(sweep)).toBe(sweep);
	});

	test("constants must be finite", () => {
		expect(() => constant(Number.NaN, "amount")).toThrow(RangeError);
	});
});

describe("walk", () => {
	test("orders inputs before the nodes that use them", () => {
		const a = source("a");
		const out = mix(a.gain(0.5), source("b"));
		const types = walk(out.node).map((n) => n.type);
		expect(types.indexOf("multiply")).toBeGreaterThan(types.indexOf("test-source"));
		expect(types.at(-1)).toBe("mix");
	});

	test("visits shared nodes once", () => {
		const shared = source();
		const out = mix(shared, shared.gain(0.5));
		expect(walk(out.node).filter((n) => n === shared.node)).toHaveLength(1);
	});

	test("rejects cycles", () => {
		const inputs: { type: string; inputs: unknown[]; options: object }[] = [];
		const looped = { type: "loop", inputs, options: {} };
		inputs.push(looped);
		expect(() => walk(looped as never)).toThrow("cycle");
	});
});

describe("type safety", () => {
	test("units are enforced", () => {
		const cutoff = constant(800, "hz");
		// @ts-expect-error effects only take audio
		cutoff.through((input) => input);
		// @ts-expect-error a frequency signal is not audio
		mix(cutoff);
		// @ts-expect-error durations can't be used as frequencies
		expect(() => toFrequency(ms(5))).toThrow(RangeError);
		expect(cutoff.unit).toBe("hz");
	});
});

describe("at", () => {
	test("wraps the signal, or returns it unchanged at zero", () => {
		const signal = source();
		expect(signal.at(ms(0))).toBe(signal);
		expect(signal.at(ms(10)).node.type).toBe("at");
		expect(signal.at(ms(10)).unit).toBe("audio");
	});
});
