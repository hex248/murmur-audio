/** A seeded pseudo-random number generator. Same seed, same sequence. */
export interface Random {
	/** uniform in [0, 1) */
	next(): number;
	/** uniform in [min, max) */
	range(min: number, max: number): number;
	/** uniform in [-1, 1) */
	bipolar(): number;
}

// mulberry32: tiny, fast and plenty good for audio noise and event timing
export function createRandom(seed: number): Random {
	let state = seed >>> 0;

	const next = (): number => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};

	return {
		next,
		range: (min, max) => min + next() * (max - min),
		bipolar: () => next() * 2 - 1,
	};
}

/**
 * Derive an independent seed from a parent seed and a key, so each part of a
 * graph gets its own stream and adding one node doesn't reshuffle the others.
 */
export function deriveSeed(seed: number, key: string | number): number {
	// fnv-1a over the key, mixed with the parent seed
	let hash = (0x811c9dc5 ^ seed) >>> 0;
	const text = String(key);
	for (let i = 0; i < text.length; i++) {
		hash ^= text.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193) >>> 0;
	}
	return hash;
}
