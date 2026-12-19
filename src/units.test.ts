import { describe, expect, test } from "bun:test";
import { Decibels, Duration, db, Frequency, hz, ms, seconds } from "./units.ts";

describe("frequency", () => {
	test("arithmetic stays in hertz", () => {
		expect(hz(440).times(2)).toBeInstanceOf(Frequency);
		expect(hz(440).times(2).hz).toBe(880);
		expect(hz(440).plus(hz(10)).hz).toBe(450);
		expect(hz(440).minus(hz(40)).hz).toBe(400);
	});

	test("octaves and semitones", () => {
		expect(hz(440).octaves(-1).hz).toBe(220);
		expect(hz(440).semitones(12).hz).toBeCloseTo(880);
		expect(hz(440).semitones(7).hz).toBeCloseTo(659.255, 3);
	});

	test("period is a duration", () => {
		expect(hz(100).period).toBeInstanceOf(Duration);
		expect(hz(100).period.ms).toBeCloseTo(10);
	});

	test("rejects non-finite values", () => {
		expect(() => hz(Number.NaN)).toThrow(RangeError);
		expect(() => hz(Number.POSITIVE_INFINITY)).toThrow(RangeError);
	});
});

describe("duration", () => {
	test("ms and seconds are the same unit", () => {
		expect(ms(500).seconds).toBe(0.5);
		expect(seconds(1.2).ms).toBeCloseTo(1200);
		expect(seconds(1).plus(ms(250)).seconds).toBe(1.25);
	});

	test("converts to samples", () => {
		expect(seconds(1).samples(48000)).toBe(48000);
		expect(ms(10).samples(48000)).toBe(480);
	});

	test("rejects negative and non-finite values", () => {
		expect(() => seconds(-1)).toThrow(RangeError);
		expect(() => ms(100).minus(seconds(1))).toThrow(RangeError);
		expect(() => seconds(Number.NaN)).toThrow(RangeError);
	});
});

describe("decibels", () => {
	test("converts to and from linear amplitude", () => {
		expect(db(0).linear).toBe(1);
		expect(db(-6).linear).toBeCloseTo(0.501, 3);
		expect(db(20).linear).toBeCloseTo(10);
		expect(Decibels.fromLinear(0.5).db).toBeCloseTo(-6.0206, 4);
	});

	test("negative infinity is silence", () => {
		expect(db(Number.NEGATIVE_INFINITY).linear).toBe(0);
		expect(Decibels.fromLinear(0).db).toBe(Number.NEGATIVE_INFINITY);
	});

	test("rejects invalid values", () => {
		expect(() => db(Number.NaN)).toThrow(RangeError);
		expect(() => db(Number.POSITIVE_INFINITY)).toThrow(RangeError);
		expect(() => Decibels.fromLinear(-1)).toThrow(RangeError);
	});
});

describe("type safety", () => {
	test("units cannot be swapped", () => {
		const takesDuration = (value: Duration) => value.seconds;
		// @ts-expect-error a frequency is not a duration
		takesDuration(hz(440));
		// @ts-expect-error decibels are not a duration
		takesDuration(db(-6));
		// @ts-expect-error plain numbers need a unit helper
		takesDuration(1.2);
		expect(takesDuration(ms(5))).toBe(0.005);
	});
});
