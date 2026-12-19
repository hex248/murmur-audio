import { type Effect, node, Signal } from "../graph.ts";
import { type Duration, type Frequency, seconds } from "../units.ts";

export interface PluckOptions {
	/** time for the string to fade by 60 dB, 2 s unless set */
	decay?: Duration;
	/** from 0 (soft, dull) to 1 (bright, metallic), 0.5 unless set */
	brightness?: number;
	/** where the string is plucked, from 0 to 0.5 of its length; near 0 is twangy, 0.5 is hollow. 0.2 unless set */
	pick?: number;
}

/** A plucked string: guitar, harp, koto, pizzicato. Extended Karplus-Strong. */
export function pluck(frequency: Frequency, options: PluckOptions = {}): Signal<"audio"> {
	if (!(frequency.hz > 0))
		throw new RangeError(`pluck frequency must be above zero, got ${frequency.hz}`);
	const decay = (options.decay ?? seconds(2)).seconds;
	if (decay <= 0) throw new RangeError("pluck decay must be above zero");
	return new Signal(
		node("pluck", [], {
			frequency: frequency.hz,
			decay,
			brightness: clamp(options.brightness ?? 0.5, 0, 1),
			pick: clamp(options.pick ?? 0.2, 0, 0.5),
		}),
		"audio",
	);
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

/** One resonant mode of an object: how far above the base frequency, how long it rings and how loud it is. */
export interface Mode {
	/** frequency as a multiple of the base */
	ratio: number;
	/** time to fade by 60 dB */
	decay: Duration;
	/** level, 1 for the loudest mode */
	gain: number;
}

export interface ResonateOptions {
	frequency: Frequency;
	modes: readonly Mode[];
}

/**
 * Ring the input through a bank of resonant modes, like an object being struck.
 * Feed it something short such as `impulse()` or a noise burst.
 */
export function resonate(options: ResonateOptions): Effect {
	if (!(options.frequency.hz > 0)) throw new RangeError("resonate frequency must be above zero");
	if (options.modes.length === 0) throw new RangeError("resonate needs at least one mode");
	const modes = options.modes.map((mode) => {
		if (!(mode.ratio > 0)) throw new RangeError(`mode ratio must be above zero, got ${mode.ratio}`);
		if (!(mode.decay.seconds > 0)) throw new RangeError("mode decay must be above zero");
		return {
			frequency: options.frequency.hz * mode.ratio,
			decay: mode.decay.seconds,
			gain: mode.gain,
		};
	});
	return (input) => new Signal(node("resonate", [input.node], { modes }), "audio");
}

const mode = (ratio: number, decay: number, gain: number): Mode => ({
	ratio,
	decay: seconds(decay),
	gain,
});

/** Mode sets for common materials, usable with `resonate()` or `strike()`. */
export const materials = {
	wood: [
		mode(1, 0.12, 1),
		mode(2.57, 0.08, 0.6),
		mode(4.4, 0.05, 0.4),
		mode(6.8, 0.035, 0.25),
		mode(9.2, 0.025, 0.15),
	],
	metal: [
		mode(1, 2.5, 1),
		mode(2.76, 1.8, 0.6),
		mode(5.4, 1.2, 0.45),
		mode(8.93, 0.8, 0.3),
		mode(13.34, 0.5, 0.2),
		mode(18.64, 0.35, 0.12),
	],
	glass: [
		mode(1, 1.2, 1),
		mode(2.32, 0.9, 0.7),
		mode(4.25, 0.6, 0.5),
		mode(6.63, 0.4, 0.35),
		mode(9.38, 0.25, 0.2),
	],
	stone: [
		mode(1, 0.06, 1),
		mode(1.58, 0.045, 0.8),
		mode(2.37, 0.035, 0.6),
		mode(3.56, 0.025, 0.5),
		mode(5.1, 0.018, 0.35),
	],
	membrane: [
		mode(1, 0.45, 1),
		mode(1.59, 0.3, 0.7),
		mode(2.14, 0.22, 0.55),
		mode(2.3, 0.2, 0.5),
		mode(2.65, 0.16, 0.4),
		mode(2.92, 0.14, 0.35),
		mode(3.16, 0.12, 0.3),
	],
} satisfies Record<string, readonly Mode[]>;

export type Material = keyof typeof materials;

export interface StrikeOptions {
	frequency: Frequency;
	/** wood, metal, glass, stone or membrane (drum skin) */
	material: Material;
	/** from 0 (soft mallet, dull) to 1 (hard hammer, bright click); 0.5 unless set */
	hardness?: number;
	/** multiplies how long every mode rings, 1 unless set */
	ring?: number;
}

// strikes peak between about -10 dBFS (soft) and -2 dBFS (hard)
const LEVEL = 0.9;

/** Hit an object: knocks, clanks, taps, chimes and drums from modal synthesis. */
export function strike(options: StrikeOptions): Signal<"audio"> {
	const modes = materials[options.material];
	if (modes === undefined) throw new RangeError(`unknown material "${options.material}"`);
	const ring = options.ring ?? 1;
	if (!(ring > 0)) throw new RangeError(`ring must be above zero, got ${ring}`);
	const hardness = Math.min(1, Math.max(0, options.hardness ?? 0.5));
	const exciter = new Signal(
		node("strike-exciter", [], { hardness, frequency: options.frequency.hz }),
		"audio",
	);
	const body = exciter.through(
		resonate({
			frequency: options.frequency,
			modes: modes.map((m) => ({ ...m, decay: m.decay.times(ring) })),
		}),
	);
	// modes add up, so scale by their total to keep every material at a similar level
	const total = modes.reduce((sum, m) => sum + m.gain, 0);
	return body.gain(LEVEL / total);
}

/** A single click: one full-scale sample at the given time. The simplest exciter. */
export function impulse(options: { at?: Duration; level?: number } = {}): Signal<"audio"> {
	return new Signal(
		node("impulse", [], { at: options.at?.seconds ?? 0, level: options.level ?? 1 }),
		"audio",
	);
}
