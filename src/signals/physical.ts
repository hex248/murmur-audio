import { node, Signal } from "../graph.ts";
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
