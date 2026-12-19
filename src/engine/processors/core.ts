import type { ProcessorFactory } from "../types.ts";

export const constantProcessor: ProcessorFactory = (node) => {
	const value = node.options.value as number;
	return {
		process(_inputs, output, frames) {
			output.left.fill(value, 0, frames);
			output.right.fill(value, 0, frames);
		},
	};
};

export const mixProcessor: ProcessorFactory = () => ({
	process(inputs, output, frames) {
		output.left.fill(0, 0, frames);
		output.right.fill(0, 0, frames);
		for (const input of inputs) {
			for (let i = 0; i < frames; i++) {
				output.left[i] += input.left[i];
				output.right[i] += input.right[i];
			}
		}
	},
});

export const multiplyProcessor: ProcessorFactory = () => ({
	process(inputs, output, frames) {
		const [a, b] = inputs as [typeof output, typeof output];
		for (let i = 0; i < frames; i++) {
			output.left[i] = a.left[i] * b.left[i];
			output.right[i] = a.right[i] * b.right[i];
		}
	},
});

/** Delays its input by a fixed time, so a signal starts later. */
export const atProcessor: ProcessorFactory = (node, env) => {
	const delay = Math.round((node.options.time as number) * env.ctx.sampleRate);
	const size = delay + 1;
	const left = new Float32Array(size);
	const right = new Float32Array(size);
	let write = 0;
	return {
		process(inputs, output, frames) {
			const input = inputs[0];
			for (let i = 0; i < frames; i++) {
				left[write] = input.left[i];
				right[write] = input.right[i];
				const read = (write + 1) % size;
				output.left[i] = left[read];
				output.right[i] = right[read];
				write = read;
			}
		},
	};
};
