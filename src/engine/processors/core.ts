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
