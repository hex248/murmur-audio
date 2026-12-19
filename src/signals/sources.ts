import {
	type AmountInput,
	type FrequencyInput,
	node,
	Signal,
	type SignalUnit,
	toAmount,
	toFrequency,
} from "../graph.ts";

export interface OscillatorOptions {
	/** starting phase from 0 to 1 */
	phase?: number;
}

const oscillator = (type: string, frequency: FrequencyInput, options: OscillatorOptions = {}) =>
	new Signal(node(type, [toFrequency(frequency).node], { phase: options.phase ?? 0 }), "audio");

/** A pure tone. */
export const sine = (frequency: FrequencyInput, options?: OscillatorOptions): Signal<"audio"> =>
	oscillator("sine", frequency, options);

/** A bright, buzzy tone with every harmonic. Band-limited. */
export const saw = (frequency: FrequencyInput, options?: OscillatorOptions): Signal<"audio"> =>
	oscillator("saw", frequency, options);

/** A soft, flute-like tone with odd harmonics. */
export const triangle = (frequency: FrequencyInput, options?: OscillatorOptions): Signal<"audio"> =>
	oscillator("triangle", frequency, options);

export interface SquareOptions extends OscillatorOptions {
	/** pulse width from 0 to 1, where 0.5 is a square wave */
	width?: AmountInput;
}

/** A hollow tone with odd harmonics. Band-limited, with adjustable pulse width. */
export function square(frequency: FrequencyInput, options: SquareOptions = {}): Signal<"audio"> {
	return new Signal(
		node("square", [toFrequency(frequency).node, toAmount(options.width ?? 0.5).node], {
			phase: options.phase ?? 0,
		}),
		"audio",
	);
}

export interface NoiseOptions {
	/** independent noise in each channel instead of the same noise in both */
	stereo?: boolean;
}

const noiseSource = (color: string, options: NoiseOptions = {}) =>
	new Signal(node("noise", [], { color, stereo: options.stereo ?? false }), "audio");

/** White noise: equal energy at every frequency. Bright hiss. */
export const noise = (options?: NoiseOptions): Signal<"audio"> => noiseSource("white", options);

/** Pink noise: equal energy per octave. Balanced, like rain or a waterfall. */
export const pink = (options?: NoiseOptions): Signal<"audio"> => noiseSource("pink", options);

/** Brown noise: energy falls steeply with frequency. Deep rumble. */
export const brown = (options?: NoiseOptions): Signal<"audio"> => noiseSource("brown", options);

/** What a custom function sees on every sample. The same object is reused, so don't store it. */
export interface SampleContext {
	/** seconds since this node started */
	time: number;
	/** samples since this node started */
	frame: number;
	readonly sampleRate: number;
	/** seeded random number in [0, 1) */
	random(): number;
	/** current value of each input signal, in the order given */
	readonly inputs: number[];
}

export type SampleFunction = (ctx: SampleContext) => number | readonly [number, number];

export interface CustomOptions<U extends SignalUnit> {
	/** what the output carries, "audio" unless set */
	unit?: U;
	/** signals to read on every sample through `ctx.inputs` */
	inputs?: readonly Signal<SignalUnit>[];
}

/**
 * Write a signal one sample at a time. Return a number for mono or a
 * `[left, right]` pair for stereo. Use `ctx.random()` instead of
 * `Math.random()` so renders stay reproducible.
 */
export function custom<U extends SignalUnit = "audio">(
	fn: SampleFunction,
	options: CustomOptions<U> = {},
): Signal<U> {
	const inputs = (options.inputs ?? []).map((input) => input.node);
	return new Signal(node("custom", inputs, { fn }), (options.unit ?? "audio") as U);
}
