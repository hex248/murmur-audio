import type { ProcessorFactory } from "../types.ts";

/** zero-delay-feedback state variable filter (andrew simper / cytomic), one per channel */
function createSvf() {
	const state = {
		ic1: 0,
		ic2: 0,
		low: 0,
		band: 0,
		step(input: number, a1: number, a2: number, a3: number) {
			const v3 = input - state.ic2;
			const v1 = a1 * state.ic1 + a2 * v3;
			const v2 = state.ic2 + a2 * state.ic1 + a3 * v3;
			state.ic1 = 2 * v1 - state.ic1;
			state.ic2 = 2 * v2 - state.ic2;
			state.low = v2;
			state.band = v1;
		},
	};
	return state;
}

export const filterProcessor: ProcessorFactory = (node, env) => {
	const mode = node.options.mode as string;
	const k = 1 / (node.options.q as number);
	const sampleRate = env.ctx.sampleRate;
	const nyquistLimit = sampleRate * 0.49;
	const left = createSvf();
	const right = createSvf();
	let lastCutoff = Number.NaN;
	let a1 = 0;
	let a2 = 0;
	let a3 = 0;

	const pick = (input: number, low: number, band: number) => {
		if (mode === "lowpass") return low;
		// scaled by k so the band peaks at unity whatever the resonance
		if (mode === "bandpass") return band * k;
		const high = input - k * band - low;
		return mode === "highpass" ? high : low + high;
	};

	return {
		process(inputs, output, frames) {
			const [audio, cutoff] = inputs;
			for (let i = 0; i < frames; i++) {
				const fc = Math.min(nyquistLimit, Math.max(1, cutoff.left[i]));
				if (fc !== lastCutoff) {
					const g = Math.tan((Math.PI * fc) / sampleRate);
					a1 = 1 / (1 + g * (g + k));
					a2 = g * a1;
					a3 = g * a2;
					lastCutoff = fc;
				}
				left.step(audio.left[i], a1, a2, a3);
				right.step(audio.right[i], a1, a2, a3);
				output.left[i] = pick(audio.left[i], left.low, left.band);
				output.right[i] = pick(audio.right[i], right.low, right.band);
			}
		},
	};
};

export const panProcessor: ProcessorFactory = () => ({
	process(inputs, output, frames) {
		const [audio, position] = inputs;
		for (let i = 0; i < frames; i++) {
			const p = Math.min(1, Math.max(-1, position.left[i]));
			// equal power, normalised so the centre is unity gain
			const angle = ((p + 1) * Math.PI) / 4;
			output.left[i] = audio.left[i] * Math.cos(angle) * Math.SQRT2;
			output.right[i] = audio.right[i] * Math.sin(angle) * Math.SQRT2;
		}
	},
});

export const delayProcessor: ProcessorFactory = (node, env) => {
	const sampleRate = env.ctx.sampleRate;
	const feedback = node.options.feedback as number;
	const mix = node.options.mix as number;
	const size = Math.ceil((node.options.maxTime as number) * sampleRate) + 2;
	const lines = [new Float32Array(size), new Float32Array(size)];
	let write = 0;

	const read = (line: Float32Array, delaySamples: number) => {
		const position = write - delaySamples + size;
		const index = Math.floor(position);
		const fraction = position - index;
		const a = line[index % size];
		const b = line[(index + 1) % size];
		return a + (b - a) * fraction;
	};

	return {
		process(inputs, output, frames) {
			const [audio, time] = inputs;
			for (let i = 0; i < frames; i++) {
				const delaySamples = Math.min(size - 2, Math.max(1, time.left[i] * sampleRate));
				const dryL = audio.left[i];
				const dryR = audio.right[i];
				const wetL = read(lines[0], delaySamples);
				const wetR = read(lines[1], delaySamples);
				lines[0][write] = dryL + wetL * feedback;
				lines[1][write] = dryR + wetR * feedback;
				output.left[i] = dryL * (1 - mix) + wetL * mix;
				output.right[i] = dryR * (1 - mix) + wetR * mix;
				write = (write + 1) % size;
			}
		},
	};
};

// mutually prime delay lengths in milliseconds at size 1, chosen to avoid
// shared echoes; scaled down for smaller rooms
const FDN_LENGTHS_MS = [29.7, 37.1, 41.1, 43.7, 53.3, 59.9, 67.1, 73.3];
const DIFFUSER_LENGTHS_MS = [4.77, 3.59, 12.73, 9.31];

function createAllpass(length: number, gain: number) {
	const buffer = new Float32Array(length);
	let index = 0;
	return (input: number) => {
		const delayed = buffer[index];
		const value = input + delayed * gain;
		buffer[index] = value;
		index = (index + 1) % length;
		return delayed - value * gain;
	};
}

export const reverbProcessor: ProcessorFactory = (node, env) => {
	const sampleRate = env.ctx.sampleRate;
	const size = node.options.size as number;
	const decay = node.options.decay as number;
	const damping = node.options.damping as number;
	const mix = node.options.mix as number;
	const scale = 0.25 + size * 0.75;

	const lengths = FDN_LENGTHS_MS.map((m) =>
		Math.max(8, Math.round((m * scale * sampleRate) / 1000)),
	);
	const lines = lengths.map((length) => new Float32Array(length));
	const positions = lengths.map(() => 0);
	// per-line gain so every path falls 60 dB over the decay time
	const gains = lengths.map((length) => 10 ** ((-3 * length) / (decay * sampleRate)));
	const filters = lengths.map(() => 0);
	const dampCoef = 0.05 + damping * 0.6;

	const diffuserLength = (ms: number) => Math.max(1, Math.round((ms * sampleRate) / 1000));
	const diffuseL = DIFFUSER_LENGTHS_MS.slice(0, 2).map((m) =>
		createAllpass(diffuserLength(m), 0.6),
	);
	const diffuseR = DIFFUSER_LENGTHS_MS.slice(2).map((m) => createAllpass(diffuserLength(m), 0.6));

	const reads = new Float64Array(8);
	const mixed = new Float64Array(8);

	return {
		process(inputs, output, frames) {
			const audio = inputs[0];
			for (let i = 0; i < frames; i++) {
				let inL = audio.left[i];
				let inR = audio.right[i];
				for (const stage of diffuseL) inL = stage(inL);
				for (const stage of diffuseR) inR = stage(inR);

				for (let n = 0; n < 8; n++) {
					const raw = lines[n][positions[n]];
					filters[n] += (raw - filters[n]) * (1 - dampCoef);
					reads[n] = filters[n] * gains[n];
				}

				// 8-point hadamard mix keeps energy constant while spreading every line into every other
				for (let n = 0; n < 8; n++) mixed[n] = reads[n];
				for (let span = 1; span < 8; span *= 2) {
					for (let start = 0; start < 8; start += span * 2) {
						for (let j = start; j < start + span; j++) {
							const a = mixed[j];
							const b = mixed[j + span];
							mixed[j] = a + b;
							mixed[j + span] = a - b;
						}
					}
				}

				for (let n = 0; n < 8; n++) {
					const feed = n % 2 === 0 ? inL : inR;
					lines[n][positions[n]] = mixed[n] / Math.sqrt(8) + feed;
					positions[n] = (positions[n] + 1) % lengths[n];
				}

				const wetL = (reads[0] - reads[2] + reads[4] - reads[6]) * 0.5;
				const wetR = (reads[1] - reads[3] + reads[5] - reads[7]) * 0.5;
				output.left[i] = audio.left[i] * (1 - mix) + wetL * mix;
				output.right[i] = audio.right[i] * (1 - mix) + wetR * mix;
			}
		},
	};
};

export const saturateProcessor: ProcessorFactory = (node) => {
	const drive = node.options.drive as number;
	const mix = node.options.mix as number;
	const norm = 1 / Math.tanh(Math.max(1, drive));
	const shape = (x: number) => Math.tanh(x * drive) * norm;
	return {
		process(inputs, output, frames) {
			const audio = inputs[0];
			for (let i = 0; i < frames; i++) {
				const l = audio.left[i];
				const r = audio.right[i];
				output.left[i] = l + (Math.min(1, Math.max(-1, shape(l))) - l) * mix;
				output.right[i] = r + (Math.min(1, Math.max(-1, shape(r))) - r) * mix;
			}
		},
	};
};

export const fmProcessor: ProcessorFactory = (node, env) => {
	const ratio = node.options.ratio as number;
	const sampleRate = env.ctx.sampleRate;
	let carrierPhase = 0;
	let modulatorPhase = 0;
	return {
		process(inputs, output, frames) {
			const [carrier, index] = inputs;
			for (let i = 0; i < frames; i++) {
				const modulator = Math.sin(2 * Math.PI * modulatorPhase);
				const value = Math.sin(2 * Math.PI * carrierPhase + index.left[i] * modulator);
				output.left[i] = value;
				output.right[i] = value;
				const increment = carrier.left[i] / sampleRate;
				carrierPhase += increment;
				carrierPhase -= Math.floor(carrierPhase);
				modulatorPhase += increment * ratio;
				modulatorPhase -= Math.floor(modulatorPhase);
			}
		},
	};
};
