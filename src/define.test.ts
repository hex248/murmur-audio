import { describe, expect, test } from "bun:test";
import { define, describeSound, isSoundDefinition, renderSound } from "./define.ts";
import { constant, mix } from "./graph.ts";
import { param, parseRaw } from "./params.ts";
import { noise, sine } from "./signals/sources.ts";
import { db, hz, ms, seconds } from "./units.ts";

const tone = define({
	name: "tone",
	description: "a test tone",
	duration: ms(100),
	params: {
		pitch: param.hz(440, { min: 100, max: 2000, description: "how high" }),
		level: param.db(-6),
		decay: param.ms(250),
		click: param.amount(0.2),
	},
	render: ({ pitch, level, decay, click }) => {
		expect(pitch.hz).toBeGreaterThan(0);
		expect(decay.seconds).toBeGreaterThan(0);
		expect(typeof click).toBe("number");
		return sine(pitch).gain(level);
	},
});

const scape = define({
	name: "scape",
	duration: "endless",
	params: { seed: param.seed(3), rate: param.perMinute(12) },
	render: ({ rate }) => {
		expect(rate.perMinute).toBeGreaterThan(0);
		return { air: noise().gain(db(-20)), hum: constant(0.1, "audio") };
	},
});

describe("define", () => {
	test("returns a tagged definition", () => {
		expect(isSoundDefinition(tone)).toBe(true);
		expect(isSoundDefinition({ name: "nope" })).toBe(false);
	});

	test("rejects more than one seed and bad ranges", () => {
		expect(() =>
			define({
				name: "x",
				duration: ms(1),
				params: { a: param.seed(), b: param.seed() },
				render: () => mix(),
			}),
		).toThrow("at most one seed");
		expect(() => param.hz(50, { min: 100 })).toThrow(RangeError);
		expect(() => param.amount(2)).toThrow(RangeError);
		expect(() => param.hz(-1)).toThrow("cannot be negative");
	});
});

describe("renderSound", () => {
	test("uses param defaults and the declared duration", () => {
		const { buffer, params, layers } = renderSound(tone);
		expect(buffer.frames).toBe(4800);
		expect(params.pitch).toBe(440);
		expect(params.decay).toBe(0.25);
		expect(layers).toEqual(["main"]);
	});

	test("accepts overrides as text, numbers or unit values", () => {
		expect(renderSound(tone, { params: { pitch: "1.2khz" } }).params.pitch).toBe(1200);
		expect(renderSound(tone, { params: { decay: "100ms" } }).params.decay).toBeCloseTo(0.1);
		expect(renderSound(tone, { params: { pitch: 880 } }).params.pitch).toBe(880);
		expect(renderSound(tone, { params: { pitch: hz(660) } }).params.pitch).toBe(660);
		expect(renderSound(tone, { params: { level: db(-12) } }).params.level).toBe(-12);
	});

	test("validates overrides", () => {
		expect(() => renderSound(tone, { params: { pitch: "50" } })).toThrow("below the minimum");
		expect(() => renderSound(tone, { params: { pitch: "loud" } })).toThrow("not a valid");
		expect(() => renderSound(tone, { params: { pitch: ms(5) } })).toThrow(TypeError);
		expect(() => renderSound(tone, { params: { nope: 1 } })).toThrow('no param "nope"');
		expect(() => renderSound(tone, { params: { decay: "-5ms" } })).toThrow("cannot be negative");
	});

	test("endless sounds need a duration", () => {
		expect(() => renderSound(scape)).toThrow("needs a duration");
		expect(renderSound(scape, { duration: seconds(1) }).buffer.frames).toBe(48000);
	});

	test("renders named layers, with mute and per-layer gain", () => {
		const options = { duration: ms(50), limiter: false };
		const full = renderSound(scape, options);
		expect(full.layers).toEqual(["air", "hum"]);
		const humOnly = renderSound(scape, { ...options, mute: ["air"] });
		expect(humOnly.buffer.left[10]).toBeCloseTo(0.1);
		const quieter = renderSound(scape, { ...options, mute: ["air"], layerGain: { hum: db(-6) } });
		expect(quieter.buffer.left[10]).toBeCloseTo(0.0501, 3);
		expect(() => renderSound(scape, { ...options, mute: ["rain"] })).toThrow('no layer "rain"');
	});

	test("seed comes from the seed param, overridable", () => {
		const options = { duration: ms(20) };
		expect(renderSound(scape, options).seed).toBe(3);
		const a = renderSound(scape, { ...options, seed: 7 });
		const b = renderSound(scape, { ...options, seed: 7 });
		expect(a.seed).toBe(7);
		expect(a.buffer.left).toEqual(b.buffer.left);
		expect(renderSound(scape, { ...options, seed: 8 }).buffer.left).not.toEqual(a.buffer.left);
	});

	test("rejects layers that aren't audio", () => {
		const broken = define({
			name: "broken",
			duration: ms(1),
			render: () => ({ cutoff: constant(100, "hz") }) as never,
		});
		expect(() => renderSound(broken)).toThrow("not an audio signal");
	});
});

describe("param-driven duration", () => {
	const tail = define({
		name: "tail",
		duration: ({ length }) => length.plus(ms(100)),
		params: { length: param.seconds(0.5) },
		render: () => sine(hz(200)),
	});

	test("follows the params", () => {
		expect(renderSound(tail).buffer.frames).toBe(28800);
		expect(renderSound(tail, { params: { length: "1" } }).buffer.frames).toBe(52800);
		expect(renderSound(tail, { duration: ms(10) }).buffer.frames).toBe(480);
	});

	test("is described with its default length", () => {
		expect(describeSound(tail).duration).toBe("600 ms (depends on params)");
	});

	test("must return a duration", () => {
		const broken = define({ name: "b", duration: () => 3 as never, render: () => sine(hz(1)) });
		expect(() => renderSound(broken)).toThrow("must return a duration");
	});
});

describe("describeSound", () => {
	test("lists params with formatted defaults and ranges, and layers", () => {
		const info = describeSound(tone);
		expect(info.name).toBe("tone");
		expect(info.duration).toBe("100 ms");
		expect(info.params[0]).toEqual({
			name: "pitch",
			kind: "hz",
			default: "440 Hz",
			min: "100 Hz",
			max: "2000 Hz",
			description: "how high",
		});
		expect(info.params[2].default).toBe("250 ms");
		// implicit non-negative limits aren't shown as a range
		expect(info.params[2].min).toBeUndefined();
		expect(info.params[1].min).toBeUndefined();
		expect(describeSound(scape).layers).toEqual(["air", "hum"]);
		expect(describeSound(scape).duration).toBe("endless");
	});
});

describe("parseRaw", () => {
	test("understands unit suffixes", () => {
		expect(parseRaw("hz", "440")).toBe(440);
		expect(parseRaw("hz", "2kHz")).toBe(2000);
		expect(parseRaw("seconds", "1.5s")).toBe(1.5);
		expect(parseRaw("db", "-6dB")).toBe(-6);
		expect(parseRaw("rate", "0.5/s")).toBe(30);
		expect(() => parseRaw("amount", "")).toThrow(RangeError);
	});
});
