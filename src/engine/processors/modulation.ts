import type { EnvelopePoint } from "../../signals/modulation.ts";
import type { ProcessorFactory } from "../types.ts";

function interpolate(from: number, to: number, x: number, exponential: boolean): number {
	// geometric interpolation only works between values of the same sign
	if (exponential && from * to > 0) return from * (to / from) ** x;
	return from + (to - from) * x;
}

export const envelopeProcessor: ProcessorFactory = (node, env) => {
	const points = node.options.points as EnvelopePoint[];
	const sampleRate = env.ctx.sampleRate;
	let frame = 0;
	let segment = 0;

	const valueAt = (time: number): number => {
		while (segment < points.length - 1 && time >= points[segment + 1].time) segment++;
		const current = points[segment];
		const next = points[segment + 1];
		if (time < points[0].time) return points[0].value;
		if (next === undefined) return current.value;
		const span = next.time - current.time;
		const x = span > 0 ? (time - current.time) / span : 1;
		return interpolate(current.value, next.value, x, next.curve === "exponential");
	};

	return {
		process(_inputs, output, frames) {
			for (let i = 0; i < frames; i++) {
				const value = valueAt(frame / sampleRate);
				output.left[i] = value;
				output.right[i] = value;
				frame++;
			}
		},
	};
};

const lfoShapes: Record<string, (phase: number) => number> = {
	sine: (phase) => Math.sin(2 * Math.PI * phase),
	triangle: (phase) => 1 - 4 * Math.abs(phase - 0.5),
	square: (phase) => (phase < 0.5 ? 1 : -1),
	saw: (phase) => 2 * phase - 1,
};

export const lfoProcessor: ProcessorFactory = (node, env) => {
	const shape = lfoShapes[node.options.shape as string];
	if (shape === undefined) throw new Error(`unknown lfo shape "${node.options.shape}"`);
	const min = node.options.min as number;
	const max = node.options.max as number;
	const sampleRate = env.ctx.sampleRate;
	let phase = (node.options.phase as number) % 1;

	return {
		process(inputs, output, frames) {
			const rate = inputs[0].left;
			for (let i = 0; i < frames; i++) {
				const value = min + ((shape(phase) + 1) / 2) * (max - min);
				output.left[i] = value;
				output.right[i] = value;
				phase += rate[i] / sampleRate;
				phase -= Math.floor(phase);
			}
		},
	};
};

export const driftProcessor: ProcessorFactory = (node, env) => {
	const min = node.options.min as number;
	const max = node.options.max as number;
	const period = (node.options.period as number) * env.ctx.sampleRate;
	const random = env.random;
	// positive ranges wander in log space so frequency drift sounds even across the range
	const logScale = min > 0 && max > 0;
	const toSpace = (v: number) => (logScale ? Math.log(v) : v);
	const fromSpace = (v: number) => (logScale ? Math.exp(v) : v);
	const low = toSpace(Math.min(min, max));
	const high = toSpace(Math.max(min, max));
	const pick = () => random.range(low, high);

	let from = pick();
	let to = pick();
	let length = Math.max(1, period * random.range(0.5, 1.5));
	let position = 0;

	return {
		process(_inputs, output, frames) {
			for (let i = 0; i < frames; i++) {
				if (position >= length) {
					from = to;
					to = pick();
					length = Math.max(1, period * random.range(0.5, 1.5));
					position = 0;
				}
				const x = (1 - Math.cos((Math.PI * position) / length)) / 2;
				const value = fromSpace(from + (to - from) * x);
				output.left[i] = value;
				output.right[i] = value;
				position++;
			}
		},
	};
};
