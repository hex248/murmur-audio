import type { StereoBuffer } from "../buffer.ts";
import { type Decibels, type Duration, db, ms } from "../units.ts";

export interface LimiterOptions {
	/** highest allowed sample peak */
	ceiling?: Decibels;
	/** how far ahead the limiter looks, so gain is already down when a peak arrives */
	lookahead?: Duration;
	/** how long gain takes to recover after a peak */
	release?: Duration;
}

/**
 * Offline lookahead peak limiter, applied in place. Gain is guaranteed to keep
 * every sample at or under the ceiling, with smooth transitions either side.
 */
export function limit(buffer: StereoBuffer, options: LimiterOptions = {}): void {
	const ceiling = (options.ceiling ?? db(-1)).linear;
	const radius = Math.max(1, (options.lookahead ?? ms(5)).samples(buffer.sampleRate));
	const releaseSamples = Math.max(1, (options.release ?? ms(100)).samples(buffer.sampleRate));
	const { left, right, frames } = buffer;
	if (frames === 0) return;

	// gain each sample needs on its own
	const needed = new Float32Array(frames);
	let anyOver = false;
	for (let i = 0; i < frames; i++) {
		const peak = Math.max(Math.abs(left[i]), Math.abs(right[i]));
		const gain = peak > ceiling ? ceiling / peak : 1;
		if (gain < 1) anyOver = true;
		needed[i] = gain;
	}
	if (!anyOver) return;

	// minimum over a centred window, then a moving average over the same radius.
	// every averaged value comes from a window containing i, so the result never
	// exceeds needed[i]
	const windowMin = slidingMin(needed, radius);
	const smooth = movingAverage(windowMin, radius);

	// exponential release on top; recovering towards smooth never overshoots it
	const releaseCoef = 1 - Math.exp(-1 / releaseSamples);
	let envelope = 1;
	for (let i = 0; i < frames; i++) {
		const target = smooth[i];
		envelope = target < envelope ? target : envelope + (target - envelope) * releaseCoef;
		left[i] *= envelope;
		right[i] *= envelope;
	}
}

function slidingMin(values: Float32Array, radius: number): Float32Array {
	const length = values.length;
	const out = new Float32Array(length);
	// monotonic deque of indices, implemented over a fixed array
	const deque = new Int32Array(length);
	let head = 0;
	let tail = 0;
	let next = 0;

	for (let i = 0; i < length; i++) {
		const right = Math.min(length - 1, i + radius);
		while (next <= right) {
			const value = values[next];
			while (tail > head && values[deque[tail - 1]] >= value) tail--;
			deque[tail++] = next++;
		}
		while (deque[head] < i - radius) head++;
		out[i] = values[deque[head]];
	}
	return out;
}

function movingAverage(values: Float32Array, radius: number): Float32Array {
	const length = values.length;
	const out = new Float32Array(length);
	// prefix sums in float64 to avoid drift
	const prefix = new Float64Array(length + 1);
	for (let i = 0; i < length; i++) prefix[i + 1] = prefix[i] + values[i];
	for (let i = 0; i < length; i++) {
		const start = Math.max(0, i - radius);
		const end = Math.min(length, i + radius + 1);
		out[i] = (prefix[end] - prefix[start]) / (end - start);
	}
	return out;
}
