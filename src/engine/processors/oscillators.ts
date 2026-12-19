import type { Block, ProcessorFactory } from "../types.ts";

type Shape = (phase: number, increment: number, width: number) => number;

// polynomial band-limited step: smooths each discontinuity over one sample
// either side, which removes most of the aliasing of naive waveforms
function polyBlep(t: number, dt: number): number {
	if (t < dt) {
		const x = t / dt;
		return x + x - x * x - 1;
	}
	if (t > 1 - dt) {
		const x = (t - 1) / dt;
		return x * x + x + x + 1;
	}
	return 0;
}

const shapes: Record<string, Shape> = {
	sine: (phase) => Math.sin(2 * Math.PI * phase),
	saw: (phase, dt) => 2 * phase - 1 - polyBlep(phase, dt),
	triangle: (phase) => 1 - 4 * Math.abs(phase - 0.5),
	square: (phase, dt, width) => {
		const naive = phase < width ? 1 : -1;
		const pulse = naive + polyBlep(phase, dt) - polyBlep((phase + 1 - width) % 1, dt);
		// a pulse that isn't half high and half low averages 2 * width - 1 rather than 0.
		// removing that keeps moving widths free of dc offset and thumps, and the scale
		// keeps the taller side at full scale
		const offset = 2 * width - 1;
		return (pulse - offset) / (1 + Math.abs(offset));
	},
};

export const oscillatorProcessor: ProcessorFactory = (node, env) => {
	const shape = shapes[node.type];
	if (shape === undefined) throw new Error(`unknown oscillator "${node.type}"`);
	const sampleRate = env.ctx.sampleRate;
	let phase = (node.options.phase as number) % 1;

	return {
		process(inputs, output, frames) {
			const frequency = (inputs[0] as Block).left;
			const width = inputs[1]?.left;
			for (let i = 0; i < frames; i++) {
				const increment = frequency[i] / sampleRate;
				const dt = Math.min(Math.abs(increment), 0.5);
				const pulse = width === undefined ? 0.5 : Math.min(0.99, Math.max(0.01, width[i]));
				const value = shape(phase, dt, pulse);
				output.left[i] = value;
				output.right[i] = value;
				phase += increment;
				phase -= Math.floor(phase);
			}
		},
	};
};
