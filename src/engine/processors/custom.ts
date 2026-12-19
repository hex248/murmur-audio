import type { SampleContext, SampleFunction } from "../../signals/sources.ts";
import type { ProcessorFactory } from "../types.ts";

export const customProcessor: ProcessorFactory = (node, env) => {
	const fn = node.options.fn as SampleFunction;
	const sampleRate = env.ctx.sampleRate;
	const ctx: SampleContext = {
		time: 0,
		frame: 0,
		sampleRate,
		random: env.random.next,
		inputs: node.inputs.map(() => 0),
	};

	return {
		process(inputs, output, frames) {
			for (let i = 0; i < frames; i++) {
				for (let n = 0; n < inputs.length; n++) ctx.inputs[n] = inputs[n].left[i];
				const value = fn(ctx);
				if (typeof value === "number") {
					output.left[i] = value;
					output.right[i] = value;
				} else {
					output.left[i] = value[0];
					output.right[i] = value[1];
				}
				ctx.frame++;
				ctx.time = ctx.frame / sampleRate;
			}
		},
	};
};
