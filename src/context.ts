import { createRandom, deriveSeed, type Random } from "./random.ts";

export const DEFAULT_SAMPLE_RATE = 48000;
export const DEFAULT_BLOCK_SIZE = 128;

/** Settings shared by everything in one render. */
export interface RenderContext {
	readonly sampleRate: number;
	/** frames processed per block */
	readonly blockSize: number;
	readonly seed: number;
	/** an independent, reproducible random stream for a part of the graph */
	random(key: string | number): Random;
}

export interface RenderContextOptions {
	sampleRate?: number;
	blockSize?: number;
	seed?: number;
}

export function createContext(
	options: RenderContextOptions = {},
): RenderContext {
	const sampleRate = options.sampleRate ?? DEFAULT_SAMPLE_RATE;
	const blockSize = options.blockSize ?? DEFAULT_BLOCK_SIZE;
	const seed = options.seed ?? 0;

	if (!Number.isInteger(sampleRate) || sampleRate <= 0) {
		throw new RangeError(
			`sample rate must be a positive integer, got ${sampleRate}`,
		);
	}
	if (!Number.isInteger(blockSize) || blockSize <= 0) {
		throw new RangeError(
			`block size must be a positive integer, got ${blockSize}`,
		);
	}
	if (!Number.isInteger(seed))
		throw new RangeError(`seed must be an integer, got ${seed}`);

	return {
		sampleRate,
		blockSize,
		seed,
		random: (key) => createRandom(deriveSeed(seed, key)),
	};
}
