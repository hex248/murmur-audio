import { node, Signal } from "../graph.ts";
import type { Random } from "../random.ts";
import { type Duration, type Rate, seconds } from "../units.ts";

/** What each scattered event is told when it is created. */
export interface ScatterEvent {
	/** pitch multiplier around 1, from `vary.pitch`; multiply your frequencies by it */
	pitch: number;
	/** 0 for the first event, then 1, 2 and so on */
	index: number;
	/** a seeded random stream for this event */
	random: Random;
}

/** A fixed sound, or a function that builds a new variation for every event. */
export type ScatterSource = Signal<"audio"> | ((event: ScatterEvent) => Signal<"audio">);

export interface ScatterVariation {
	/** random pitch spread, e.g. 0.15 for up to 15% higher or lower */
	pitch?: number;
	/** random level drop, e.g. 0.3 for events between 70% and 100% level */
	gain?: number;
	/** random stereo spread from 0 (centre) to 1 (anywhere left to right) */
	pan?: number;
}

export interface ScatterOptions {
	/** average events per minute or second; timing is random, like rain or footsteps in a crowd */
	rate: Rate;
	vary?: ScatterVariation;
	/** how long each event is allowed to ring before it fades out, 2 s unless set */
	length?: Duration;
	/** most events sounding at once; beyond this the oldest fades out quickly, 32 unless set */
	maxVoices?: number;
}

/**
 * Play a sound at random moments. Each event gets its own random pitch, level
 * and position, so the result never sounds like a loop.
 */
export function scatter(source: ScatterSource, options: ScatterOptions): Signal<"audio"> {
	const build = typeof source === "function" ? source : () => source;
	const maxVoices = options.maxVoices ?? 32;
	if (!Number.isInteger(maxVoices) || maxVoices < 1) {
		throw new RangeError(`maxVoices must be a whole number above zero, got ${maxVoices}`);
	}
	return new Signal(
		node("scatter", [], {
			build,
			rate: options.rate.perSecond,
			vary: {
				pitch: options.vary?.pitch ?? 0,
				gain: options.vary?.gain ?? 0,
				pan: options.vary?.pan ?? 0,
			},
			length: (options.length ?? seconds(2)).seconds,
			maxVoices,
		}),
		"audio",
	);
}
