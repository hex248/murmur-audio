import { type Effect, node, Signal } from "../graph.ts";
import { type Duration, ms, perSecond, type Rate } from "../units.ts";

export interface GranularOptions {
	/** length of each grain, 60 ms unless set; shorter is grainier, longer is smoother */
	size?: Duration;
	/** grains started per second on average, 30 per second unless set */
	density?: Rate;
	/** how far back in the input each grain starts reading, 100 ms unless set */
	position?: Duration;
	/** random extra distance back for each grain, 100 ms unless set; smears the input in time */
	scatter?: Duration;
	/** playback speed of each grain: 2 is an octave up, 0.5 an octave down; 1 unless set */
	pitch?: number;
	/** random pitch variation per grain, e.g. 0.05 for up to 5% either way */
	pitchSpread?: number;
	/** random stereo placement per grain from 0 (centre) to 1 (anywhere), 0.5 unless set */
	spread?: number;
	/** balance between the dry input and the grains, from 0 to 1; 1 unless set */
	mix?: number;
}

/**
 * Granular synthesis: replay the input as a cloud of short, overlapping,
 * windowed grains. Turns any source into shimmering, smeared or frozen textures.
 */
export function granular(options: GranularOptions = {}): Effect {
	const size = (options.size ?? ms(60)).seconds;
	const density = (options.density ?? perSecond(30)).perSecond;
	const pitch = options.pitch ?? 1;
	const pitchSpread = options.pitchSpread ?? 0;
	if (size <= 0) throw new RangeError("grain size must be above zero");
	if (!(pitch > 0)) throw new RangeError(`grain pitch must be above zero, got ${pitch}`);
	if (pitchSpread < 0 || pitchSpread >= 1)
		throw new RangeError("pitchSpread must be from 0 to below 1");

	return (input) =>
		new Signal(
			node("granular", [input.node], {
				size,
				density,
				position: (options.position ?? ms(100)).seconds,
				scatter: (options.scatter ?? ms(100)).seconds,
				pitch,
				pitchSpread,
				spread: Math.min(1, Math.max(0, options.spread ?? 0.5)),
				mix: Math.min(1, Math.max(0, options.mix ?? 1)),
			}),
			"audio",
		);
}
