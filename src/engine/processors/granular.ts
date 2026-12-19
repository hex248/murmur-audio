import type { ProcessorFactory } from "../types.ts";

const MAX_GRAINS = 64;

interface Grain {
	/** read position in the ring buffer, fractional */
	read: number;
	/** samples advanced per output sample */
	step: number;
	length: number;
	age: number;
	gainLeft: number;
	gainRight: number;
}

export const granularProcessor: ProcessorFactory = (node, env) => {
	const { sampleRate } = env.ctx;
	const options = node.options as {
		size: number;
		density: number;
		position: number;
		scatter: number;
		pitch: number;
		pitchSpread: number;
		spread: number;
		mix: number;
	};
	const random = env.random;
	const length = Math.max(2, Math.round(options.size * sampleRate));
	const position = options.position * sampleRate;
	const scatter = options.scatter * sampleRate;
	const highestStep = options.pitch * (1 + options.pitchSpread);
	const lowestStep = options.pitch * (1 - options.pitchSpread);

	// a grain reading faster than real time must start far enough back not to overtake
	// the newest input; a slower one drifts further back, so the buffer covers both
	const minimumDelay = Math.max(0, (highestStep - 1) * length) + 2;
	const size =
		Math.ceil(minimumDelay + position + scatter + Math.max(0, (1 - lowestStep) * length)) + 4;
	const bufferLeft = new Float32Array(size);
	const bufferRight = new Float32Array(size);
	let write = 0;

	// hann window, precomputed
	const window = new Float32Array(length);
	for (let i = 0; i < length; i++)
		window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (length - 1));

	// overlapping grains add up, so scale by the expected overlap to keep level steady.
	// a hann window keeps 0.375 of the power, which the scale makes up for
	const overlap = Math.max(1, options.density * options.size);
	const normalise = 1 / Math.sqrt(0.375 * overlap);

	const grains: Grain[] = [];
	const meanGap = sampleRate / Math.max(options.density, 1e-9);
	const nextGap = () =>
		options.density > 0 ? Math.max(1, meanGap * random.range(0.5, 1.5)) : Infinity;
	let untilNext = nextGap();

	const startGrain = () => {
		if (grains.length >= MAX_GRAINS) return;
		const step = options.pitch * (1 + random.bipolar() * options.pitchSpread);
		const delay = minimumDelay + position + random.next() * scatter;
		const pan = random.bipolar() * options.spread;
		const angle = ((pan + 1) * Math.PI) / 4;
		grains.push({
			read: (write - delay + size * 4) % size,
			step,
			length,
			age: 0,
			gainLeft: Math.cos(angle) * Math.SQRT2,
			gainRight: Math.sin(angle) * Math.SQRT2,
		});
	};

	const readAt = (buffer: Float32Array, at: number) => {
		const index = Math.floor(at);
		const fraction = at - index;
		const a = buffer[index % size];
		const b = buffer[(index + 1) % size];
		return a + (b - a) * fraction;
	};

	return {
		process(inputs, output, frames) {
			const input = inputs[0];
			for (let i = 0; i < frames; i++) {
				bufferLeft[write] = input.left[i];
				bufferRight[write] = input.right[i];

				untilNext--;
				while (untilNext <= 0) {
					startGrain();
					untilNext += nextGap();
				}

				let wetLeft = 0;
				let wetRight = 0;
				for (let g = grains.length - 1; g >= 0; g--) {
					const grain = grains[g];
					const amplitude = window[grain.age];
					wetLeft += readAt(bufferLeft, grain.read) * amplitude * grain.gainLeft;
					wetRight += readAt(bufferRight, grain.read) * amplitude * grain.gainRight;
					grain.read = (grain.read + grain.step) % size;
					grain.age++;
					if (grain.age >= grain.length) grains.splice(g, 1);
				}

				output.left[i] = input.left[i] * (1 - options.mix) + wetLeft * normalise * options.mix;
				output.right[i] = input.right[i] * (1 - options.mix) + wetRight * normalise * options.mix;
				write = (write + 1) % size;
			}
		},
	};
};
