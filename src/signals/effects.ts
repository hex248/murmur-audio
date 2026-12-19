import {
	type AmountInput,
	type DurationInput,
	type Effect,
	type FrequencyInput,
	node,
	Signal,
	toAmount,
	toDuration,
	toFrequency,
} from "../graph.ts";
import { type Decibels, type Duration, db, seconds } from "../units.ts";

export type FilterMode = "lowpass" | "highpass" | "bandpass" | "notch";

export interface FilterOptions {
	/** resonance as a Q factor; 0.707 is flat, higher values ring at the cutoff */
	resonance?: number;
}

function filter(mode: FilterMode, cutoff: FrequencyInput, options: FilterOptions = {}): Effect {
	const q = options.resonance ?? Math.SQRT1_2;
	if (!(q > 0)) throw new RangeError(`resonance must be above zero, got ${q}`);
	return (input) =>
		new Signal(node("filter", [input.node, toFrequency(cutoff).node], { mode, q }), "audio");
}

/** Keep frequencies below the cutoff. Darker, muffled. */
export const lowpass = (cutoff: FrequencyInput, options?: FilterOptions): Effect =>
	filter("lowpass", cutoff, options);

/** Keep frequencies above the cutoff. Thinner, brighter. */
export const highpass = (cutoff: FrequencyInput, options?: FilterOptions): Effect =>
	filter("highpass", cutoff, options);

/** Keep a band around the centre frequency. Higher resonance makes the band narrower. */
export const bandpass = (center: FrequencyInput, options?: FilterOptions): Effect =>
	filter("bandpass", center, options);

/** Remove a band around the centre frequency. */
export const notch = (center: FrequencyInput, options?: FilterOptions): Effect =>
	filter("notch", center, options);

/** Place audio between left (-1) and right (1). Centre (0) leaves the level unchanged. */
export const pan =
	(position: AmountInput): Effect =>
	(input) =>
		input.pan(position);

export interface DelayOptions {
	time: DurationInput;
	/** how much of each echo feeds back into the next, from 0 to below 1 */
	feedback?: number;
	/** balance between dry and echoed sound, from 0 to 1 */
	mix?: number;
	/** longest time a modulated delay can reach, 2 s unless set */
	maxTime?: Duration;
}

/** Echoes. */
export function delay(options: DelayOptions): Effect {
	const feedback = options.feedback ?? 0.3;
	if (feedback < 0 || feedback >= 1) throw new RangeError("feedback must be from 0 to below 1");
	const fixedTime = "node" in options.time ? undefined : options.time;
	const maxTime = options.maxTime ?? fixedTime ?? seconds(2);
	return (input) =>
		new Signal(
			node("delay", [input.node, toDuration(options.time).node], {
				feedback,
				mix: options.mix ?? 0.3,
				maxTime: maxTime.seconds,
			}),
			"audio",
		);
}

export interface ReverbOptions {
	/** size of the space from 0 (small room) to 1 (cathedral) */
	size?: number;
	/** time for the tail to fall by 60 dB; follows size unless set */
	decay?: Duration;
	/** how quickly high frequencies die away, from 0 to 1 */
	damping?: number;
	/** balance between dry and reverberant sound, from 0 to 1 */
	mix?: number;
}

/** A sense of space: a feedback delay network reverb. */
export function reverb(options: ReverbOptions = {}): Effect {
	const size = clamp(options.size ?? 0.5, 0, 1);
	const decay = options.decay?.seconds ?? 0.4 + size * 4.6;
	return (input) =>
		new Signal(
			node("reverb", [input.node], {
				size,
				decay,
				damping: clamp(options.damping ?? 0.5, 0, 1),
				mix: clamp(options.mix ?? 0.25, 0, 1),
			}),
			"audio",
		);
}

export interface SaturateOptions {
	/** how hard the signal is pushed into the curve */
	drive?: Decibels;
	/** balance between clean and saturated sound, from 0 to 1 */
	mix?: number;
}

/** Soft clipping that adds warmth and grit. Output stays within full scale. */
export function saturate(options: SaturateOptions = {}): Effect {
	const drive = (options.drive ?? db(6)).linear;
	return (input) =>
		new Signal(
			node("saturate", [input.node], { drive, mix: clamp(options.mix ?? 1, 0, 1) }),
			"audio",
		);
}

export interface FmOptions {
	carrier: FrequencyInput;
	/** modulator frequency as a multiple of the carrier; whole numbers sound harmonic, others metallic */
	ratio: number;
	/** modulation depth in radians; higher is brighter */
	index: AmountInput;
}

/** Two-operator FM synthesis: bells, metallic hits, electric tones. */
export function fm(options: FmOptions): Signal<"audio"> {
	return new Signal(
		node("fm", [toFrequency(options.carrier).node, toAmount(options.index).node], {
			ratio: options.ratio,
		}),
		"audio",
	);
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}
