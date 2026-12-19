/** Two channels of 32-bit float samples, the unit murmur renders and processes in. */
export interface StereoBuffer {
	readonly sampleRate: number;
	readonly frames: number;
	readonly left: Float32Array;
	readonly right: Float32Array;
}

export function createStereoBuffer(
	frames: number,
	sampleRate: number,
): StereoBuffer {
	if (!Number.isInteger(frames) || frames < 0) {
		throw new RangeError(
			`frames must be a non-negative integer, got ${frames}`,
		);
	}
	return {
		sampleRate,
		frames,
		left: new Float32Array(frames),
		right: new Float32Array(frames),
	};
}
