import type { ParamKind } from "murmur-audio";
import type { ParamControl } from "../audio/protocol.ts";

// matches `name: param.helper(` and the number that follows, or empty parens for seeds
const paramPattern = (name: string) =>
	new RegExp(`(\\b${name}\\s*:\\s*param\\.(\\w+)\\(\\s*)(-?\\d*\\.?\\d+(?:e-?\\d+)?)?`);

const trim = (value: number, digits: number) => String(Number(value.toFixed(digits)));

/** the literal to write in code for a raw value, in the unit the helper expects */
function literal(helper: string, raw: number): string {
	switch (helper) {
		case "ms":
			return trim(raw * 1000, 1);
		case "seed":
			return String(Math.round(raw));
		case "hz":
			return trim(raw, raw < 100 ? 1 : 0);
		case "seconds":
			return trim(raw, 3);
		case "db":
		case "perMinute":
			return trim(raw, 1);
		default:
			return trim(raw, 2);
	}
}

/**
 * Read a param's current value straight from the code, in its base unit. The
 * controls use this so they follow the code instantly rather than waiting for
 * the next render. Returns undefined when the value isn't a plain number.
 */
export function readParamFromCode(code: string, name: string): number | undefined {
	const match = code.match(paramPattern(name));
	if (!match || match[3] === undefined) return undefined;
	const value = Number(match[3]);
	return match[2] === "ms" ? value / 1000 : value;
}

/** Rewrite one param's default value in the code, leaving everything else as it is. */
export function setParamInCode(code: string, name: string, raw: number): string {
	return code.replace(
		paramPattern(name),
		(_match, prefix: string, helper: string) => prefix + literal(helper, raw),
	);
}

export interface SliderRange {
	min: number;
	max: number;
	step: number;
	/** frequencies feel even on a log scale */
	log: boolean;
}

/** A sensible slider range, using the param's own min and max where it has them. */
export function sliderRange(param: ParamControl): SliderRange {
	const { kind, value } = param;
	const fallback: Record<ParamKind, [number, number]> = {
		hz: [20, Math.max(2000, value * 4)],
		seconds: [0, Math.max(1, value * 4)],
		db: [-48, 12],
		amount: [0, 1],
		number: [0, Math.max(1, value * 3)],
		rate: [0, Math.max(60, value * 4)],
		seed: [0, 999],
	};
	const [lo, hi] = fallback[kind];
	const min = param.min ?? lo;
	const max = param.max ?? hi;
	const step = kind === "seed" ? 1 : kind === "hz" ? 1 : (max - min) / 400;
	return { min, max, step, log: kind === "hz" && min > 0 };
}

export function formatValue(kind: ParamKind, raw: number): string {
	switch (kind) {
		case "hz":
			return raw >= 1000 ? `${trim(raw / 1000, 2)} kHz` : `${trim(raw, 0)} Hz`;
		case "seconds":
			return raw < 1 ? `${trim(raw * 1000, 0)} ms` : `${trim(raw, 2)} s`;
		case "db":
			return `${trim(raw, 1)} dB`;
		case "rate":
			return `${trim(raw, 0)}/min`;
		case "seed":
			return `#${Math.round(raw)}`;
		default:
			return trim(raw, 2);
	}
}
