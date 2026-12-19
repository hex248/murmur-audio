import { type FrequencyInput, node, Signal, toFrequency } from "../graph.ts";
import type { Frequency } from "../units.ts";
import { type Duration, ms } from "../units.ts";

/** A plain amount, a frequency or a duration. Control signals take the unit of their values. */
export type ControlValue = number | Frequency | Duration;

export type UnitOf<V extends ControlValue> = V extends Frequency
	? "hz"
	: V extends Duration
		? "seconds"
		: "amount";

function unwrap(value: ControlValue): { raw: number; unit: "hz" | "seconds" | "amount" } {
	if (typeof value === "number") return { raw: value, unit: "amount" };
	if (value.unit === "hz") return { raw: value.hz, unit: "hz" };
	return { raw: value.seconds, unit: "seconds" };
}

function unwrapRange(min: ControlValue, max: ControlValue) {
	const a = unwrap(min);
	const b = unwrap(max);
	if (a.unit !== b.unit) throw new TypeError(`range mixes ${a.unit} and ${b.unit}`);
	return { min: a.raw, max: b.raw, unit: a.unit };
}

export type Curve = "linear" | "exponential";

export interface EnvelopePoint {
	/** seconds from the start */
	time: number;
	value: number;
	/** shape of the segment arriving at this point */
	curve: Curve;
}

function envelopeSignal<U extends "hz" | "seconds" | "amount">(
	points: EnvelopePoint[],
	unit: U,
): Signal<U> {
	return new Signal(node("envelope", [], { points }), unit);
}

export interface PercOptions {
	/** when the envelope begins, 0 unless set; silent before then */
	start?: Duration;
	/** rise time, 2 ms unless set */
	attack?: Duration;
	/** time to fade to -60 dB */
	decay: Duration;
}

/** A percussive envelope: a fast rise then an exponential fade. Use with `.shape()`. */
export function perc(options: PercOptions): Signal<"amount"> {
	const start = options.start?.seconds ?? 0;
	const attack = start + (options.attack ?? ms(2)).seconds;
	const end = attack + options.decay.seconds;
	return envelopeSignal(
		[
			{ time: start, value: 0, curve: "linear" },
			{ time: attack, value: 1, curve: "linear" },
			{ time: end, value: 0.001, curve: "exponential" },
			{ time: end + 0.001, value: 0, curve: "linear" },
		],
		"amount",
	);
}

export interface AdsrOptions {
	/** when the envelope begins, 0 unless set; silent before then */
	start?: Duration;
	attack: Duration;
	decay: Duration;
	/** level held after the decay, from 0 to 1 */
	sustain: number;
	/** how long the note is held before release, counted from `start` */
	hold: Duration;
	release: Duration;
}

/** Attack, decay, sustain, release. */
export function adsr(options: AdsrOptions): Signal<"amount"> {
	const start = options.start?.seconds ?? 0;
	const attack = start + options.attack.seconds;
	const decayEnd = attack + options.decay.seconds;
	const releaseStart = Math.max(decayEnd, start + options.hold.seconds);
	const releaseEnd = releaseStart + options.release.seconds;
	const sustain = Math.max(0, Math.min(1, options.sustain));
	const fade: Curve = sustain > 0 ? "exponential" : "linear";
	return envelopeSignal(
		[
			{ time: start, value: 0, curve: "linear" },
			{ time: attack, value: 1, curve: "linear" },
			{ time: decayEnd, value: sustain, curve: fade },
			{ time: releaseStart, value: sustain, curve: "linear" },
			{ time: releaseEnd, value: sustain > 0 ? 0.001 : 0, curve: fade },
			{ time: releaseEnd + 0.001, value: 0, curve: "linear" },
		],
		"amount",
	);
}

export interface EnvelopeOptions {
	/** how values move between points, linear unless set */
	curve?: Curve;
}

/**
 * Move through values at given times, then hold the last one. Values can be
 * amounts, frequencies or durations, e.g. a pitch contour:
 * `envelope([[ms(0), hz(400)], [ms(30), hz(1200)]])`.
 */
export function envelope<V extends ControlValue>(
	points: readonly (readonly [Duration, V])[],
	options: EnvelopeOptions = {},
): Signal<UnitOf<V>> {
	if (points.length === 0) throw new RangeError("an envelope needs at least one point");
	const curve = options.curve ?? "linear";
	const first = points[0];
	const unit = unwrap(first[1]).unit;
	const converted = points.map(([time, value]) => {
		const { raw, unit: pointUnit } = unwrap(value);
		if (pointUnit !== unit) throw new TypeError(`envelope mixes ${unit} and ${pointUnit}`);
		return { time: time.seconds, value: raw, curve };
	});
	for (let i = 1; i < converted.length; i++) {
		if (converted[i].time < converted[i - 1].time) {
			throw new RangeError("envelope points must be in time order");
		}
	}
	return envelopeSignal(converted, unit) as Signal<UnitOf<V>>;
}

/** Glide from one value to another over a duration. Exponential unless set, which suits pitch. */
export function sweep<V extends ControlValue>(
	from: V,
	to: V,
	duration: Duration,
	options: EnvelopeOptions = {},
): Signal<UnitOf<V>> {
	return envelope<V>(
		[
			[ms(0), from],
			[duration, to],
		],
		{ curve: options.curve ?? "exponential" },
	);
}

export type LfoShape = "sine" | "triangle" | "square" | "saw";

export interface LfoOptions<V extends ControlValue> {
	min: V;
	max: V;
	/** sine unless set */
	shape?: LfoShape;
	/** starting phase from 0 to 1 */
	phase?: number;
}

/** A repeating wave between two values, for wobble, tremolo and vibrato. */
export function lfo<V extends ControlValue>(
	rate: FrequencyInput,
	options: LfoOptions<V>,
): Signal<UnitOf<V>> {
	const { min, max, unit } = unwrapRange(options.min, options.max);
	return new Signal(
		node("lfo", [toFrequency(rate).node], {
			min,
			max,
			shape: options.shape ?? "sine",
			phase: options.phase ?? 0,
		}),
		unit,
	) as Signal<UnitOf<V>>;
}

export interface DriftOptions {
	/** average time between new targets */
	period: Duration;
}

/**
 * Wander smoothly and randomly between two values without repeating. Good for
 * wind gusts, slowly moving filters and anything that should feel alive.
 */
export function drift<V extends ControlValue>(
	min: V,
	max: V,
	options: DriftOptions,
): Signal<UnitOf<V>> {
	const range = unwrapRange(min, max);
	if (options.period.seconds <= 0) throw new RangeError("drift period must be above zero");
	return new Signal(
		node("drift", [], { min: range.min, max: range.max, period: options.period.seconds }),
		range.unit,
	) as Signal<UnitOf<V>>;
}
