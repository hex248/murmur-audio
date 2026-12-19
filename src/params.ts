import {
	type Decibels,
	type Duration,
	db,
	type Frequency,
	hz,
	perMinute,
	type Rate,
	seconds,
} from "./units.ts";

export type ParamKind = "hz" | "seconds" | "db" | "amount" | "number" | "rate" | "seed";

/** The value each kind of param hands to `render`. */
interface ValueOf {
	hz: Frequency;
	seconds: Duration;
	db: Decibels;
	amount: number;
	number: number;
	rate: Rate;
	seed: number;
}

/**
 * A tunable value declared at the top of a sound. Stored as a plain number in
 * its base unit (hz, seconds, dB, per minute) so the cli can parse and print it.
 */
export interface Param<K extends ParamKind = ParamKind> {
	readonly kind: K;
	readonly default: number;
	readonly min?: number;
	readonly max?: number;
	readonly description?: string;
}

export type ParamSpecs = Readonly<Record<string, Param>>;

export type ParamValues<P extends ParamSpecs> = {
	readonly [K in keyof P]: P[K] extends Param<infer Kind> ? ValueOf[Kind] : never;
};

export interface ParamOptions {
	min?: number;
	max?: number;
	description?: string;
}

function create<K extends ParamKind>(kind: K, value: number, options: ParamOptions = {}): Param<K> {
	const spec: Param<K> = { kind, default: value, ...options };
	if (spec.min !== undefined && spec.max !== undefined && spec.min > spec.max) {
		throw new RangeError(`param min ${spec.min} is above max ${spec.max}`);
	}
	checkRange(spec, value, "default");
	return spec;
}

// frequencies, durations and rates can never be negative, whatever range a sound declares
const NON_NEGATIVE = new Set<ParamKind>(["hz", "seconds", "rate"]);

function checkRange(spec: Param, value: number, label: string): void {
	if (!Number.isFinite(value))
		throw new RangeError(`${label} must be a finite number, got ${value}`);
	if (spec.min !== undefined && value < spec.min) {
		throw new RangeError(
			`${label} ${formatRaw(spec.kind, value)} is below the minimum ${formatRaw(spec.kind, spec.min)}`,
		);
	}
	if (spec.max !== undefined && value > spec.max) {
		throw new RangeError(
			`${label} ${formatRaw(spec.kind, value)} is above the maximum ${formatRaw(spec.kind, spec.max)}`,
		);
	}
	if (NON_NEGATIVE.has(spec.kind) && value < 0) {
		throw new RangeError(`${label} cannot be negative, got ${formatRaw(spec.kind, value)}`);
	}
	if (spec.kind === "seed" && !Number.isInteger(value)) {
		throw new RangeError(`${label} must be a whole number, got ${value}`);
	}
}

export const param = {
	/** a frequency in hertz */
	hz: (value: number, options?: ParamOptions): Param<"hz"> => create("hz", value, options),
	/** a duration in seconds */
	seconds: (value: number, options?: ParamOptions): Param<"seconds"> =>
		create("seconds", value, options),
	/** a duration given in milliseconds, stored and printed in seconds */
	ms: (value: number, options?: ParamOptions): Param<"seconds"> =>
		create("seconds", value / 1000, {
			...options,
			...(options?.min !== undefined && { min: options.min / 1000 }),
			...(options?.max !== undefined && { max: options.max / 1000 }),
		}),
	/** a level in decibels */
	db: (value: number, options?: ParamOptions): Param<"db"> => create("db", value, options),
	/** a plain amount, 0 to 1 unless a range is given */
	amount: (value: number, options?: ParamOptions): Param<"amount"> =>
		create("amount", value, { min: 0, max: 1, ...options }),
	/** any plain number */
	number: (value: number, options?: ParamOptions): Param<"number"> =>
		create("number", value, options),
	/** how often something happens, in events per minute */
	perMinute: (value: number, options?: ParamOptions): Param<"rate"> =>
		create("rate", value, options),
	/** the random seed; change it for a different take of the same sound */
	seed: (value = 0, options?: Pick<ParamOptions, "description">): Param<"seed"> =>
		create("seed", value, options),
};

export function toValue<K extends ParamKind>(kind: K, raw: number): ValueOf[K] {
	const values: { [Kind in ParamKind]: (n: number) => ValueOf[Kind] } = {
		hz,
		seconds,
		db,
		amount: (n) => n,
		number: (n) => n,
		rate: perMinute,
		seed: (n) => n,
	};
	return values[kind](raw) as ValueOf[K];
}

const SUFFIXES: Record<ParamKind, [string, number][]> = {
	hz: [
		["khz", 1000],
		["hz", 1],
	],
	seconds: [
		["ms", 0.001],
		["s", 1],
	],
	db: [["db", 1]],
	amount: [],
	number: [],
	rate: [
		["/min", 1],
		["/s", 60],
	],
	seed: [],
};

/** Parse command line text such as "440", "1.2khz", "800ms" or "-6db". */
export function parseRaw(kind: ParamKind, text: string): number {
	const normalized = text.trim().toLowerCase();
	for (const [suffix, factor] of SUFFIXES[kind]) {
		if (normalized.endsWith(suffix)) {
			const number = Number(normalized.slice(0, -suffix.length));
			if (normalized.length > suffix.length && Number.isFinite(number)) return number * factor;
		}
	}
	const number = Number(normalized);
	if (normalized === "" || !Number.isFinite(number)) {
		throw new RangeError(`"${text}" is not a valid ${describeKind(kind)}`);
	}
	return number;
}

/** Accept cli text, a plain number in the base unit, or a unit value like `hz(440)`. */
export function resolveRaw(spec: Param, input: unknown, label: string): number {
	let raw: number;
	if (typeof input === "string") raw = parseRaw(spec.kind, input);
	else if (typeof input === "number") raw = input;
	else raw = fromUnitValue(spec.kind, input, label);
	checkRange(spec, raw, label);
	return raw;
}

function fromUnitValue(kind: ParamKind, input: unknown, label: string): number {
	const value = input as { unit?: string } & Record<string, number>;
	const expected: Partial<Record<ParamKind, [string, (v: typeof value) => number]>> = {
		hz: ["hz", (v) => v.hz],
		seconds: ["seconds", (v) => v.seconds],
		db: ["db", (v) => v.db],
		rate: ["rate", (v) => v.perMinute],
	};
	const match = expected[kind];
	if (typeof input === "object" && input !== null && match && value.unit === match[0]) {
		return match[1](value);
	}
	throw new TypeError(`${label} expects a ${describeKind(kind)}`);
}

function describeKind(kind: ParamKind): string {
	const names: Record<ParamKind, string> = {
		hz: "frequency (e.g. 440 or 1.2khz)",
		seconds: "duration (e.g. 0.5 or 500ms)",
		db: "level in dB (e.g. -6)",
		amount: "amount",
		number: "number",
		rate: "rate per minute (e.g. 12 or 0.5/s)",
		seed: "whole number seed",
	};
	return names[kind];
}

export function formatRaw(kind: ParamKind, raw: number): string {
	const round = (n: number) => Number(n.toPrecision(6));
	switch (kind) {
		case "hz":
			return `${round(raw)} Hz`;
		case "seconds":
			return raw < 1 ? `${round(raw * 1000)} ms` : `${round(raw)} s`;
		case "db":
			return `${round(raw)} dB`;
		case "rate":
			return `${round(raw)}/min`;
		default:
			return `${round(raw)}`;
	}
}
