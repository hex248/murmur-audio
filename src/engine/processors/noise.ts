import type { Random } from "../../random.ts";
import type { ProcessorFactory } from "../types.ts";

type Generator = () => number;

function white(random: Random): Generator {
	return () => random.bipolar();
}

// paul kellet's refined pink filter: white noise through parallel one-pole
// filters approximating -3 dB per octave
function pink(random: Random): Generator {
	let b0 = 0;
	let b1 = 0;
	let b2 = 0;
	let b3 = 0;
	let b4 = 0;
	let b5 = 0;
	let b6 = 0;
	return () => {
		const w = random.bipolar();
		b0 = 0.99886 * b0 + w * 0.0555179;
		b1 = 0.99332 * b1 + w * 0.0750759;
		b2 = 0.969 * b2 + w * 0.153852;
		b3 = 0.8665 * b3 + w * 0.3104856;
		b4 = 0.55 * b4 + w * 0.5329522;
		b5 = -0.7616 * b5 - w * 0.016898;
		const out = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
		b6 = w * 0.115926;
		return out * 0.13;
	};
}

// leaky integrator: a random walk that drifts back to zero
function brown(random: Random): Generator {
	let last = 0;
	return () => {
		last = (last + 0.02 * random.bipolar()) / 1.02;
		return last * 3.5;
	};
}

const colors: Record<string, (random: Random) => Generator> = { white, pink, brown };

export const noiseProcessor: ProcessorFactory = (node, env) => {
	const make = colors[node.options.color as string];
	if (make === undefined) throw new Error(`unknown noise color "${node.options.color}"`);
	const stereo = node.options.stereo === true;
	const left = make(env.random);
	const right = stereo ? make(env.stream("right")) : left;

	return {
		process(_inputs, output, frames) {
			for (let i = 0; i < frames; i++) {
				const l = left();
				output.left[i] = l;
				output.right[i] = stereo ? right() : l;
			}
		},
	};
};
