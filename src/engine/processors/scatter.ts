import type { Signal } from "../../graph.ts";
import type { ScatterEvent, ScatterVariation } from "../../signals/scatter.ts";
import type { ProcessorFactory, Runner } from "../types.ts";

interface Voice {
	runner: Runner;
	/** samples into the block where the event started */
	offset: number;
	/** frames of the event left to render */
	remaining: number;
	/** tail of the previous block that spilled past its end */
	carryLeft: Float32Array;
	carryRight: Float32Array;
	carryCount: number;
}

export const scatterProcessor: ProcessorFactory = (node, env) => {
	const build = node.options.build as (event: ScatterEvent) => Signal<"audio">;
	const rate = node.options.rate as number;
	const vary = node.options.vary as Required<ScatterVariation>;
	const maxVoices = node.options.maxVoices as number;
	const { sampleRate, blockSize } = env.ctx;
	const lengthFrames = Math.max(1, Math.round((node.options.length as number) * sampleRate));
	// events fade out over the last few milliseconds instead of stopping dead
	const fadeFrames = Math.max(1, Math.min(lengthFrames, Math.round(0.005 * sampleRate)));
	const random = env.random;
	const voices: Voice[] = [];
	let index = 0;

	// exponential gaps give a poisson process: random timing at a steady average rate
	const nextGap = () =>
		rate > 0
			? Math.max(1, Math.round((-Math.log(1 - random.next()) / rate) * sampleRate))
			: Infinity;
	let untilNext = nextGap();

	const startVoice = (offset: number) => {
		const eventRandom = env.stream(`event${index}`);
		const pitch = Math.max(0.01, 1 + random.bipolar() * vary.pitch);
		const gain = 1 - random.next() * vary.gain;
		const pan = random.bipolar() * vary.pan;
		const signal = build({ pitch, index, random: eventRandom }).gain(gain).pan(pan);
		voices.push({
			runner: env.compile(signal.node, `event${index}`),
			offset,
			remaining: lengthFrames,
			carryLeft: new Float32Array(blockSize),
			carryRight: new Float32Array(blockSize),
			carryCount: 0,
		});
		index++;
		if (voices.length > maxVoices) {
			// steal the oldest voice that isn't already fading
			const oldest = voices.find((voice) => voice.remaining > fadeFrames);
			if (oldest) oldest.remaining = fadeFrames;
		}
	};

	return {
		process(_inputs, output, frames) {
			output.left.fill(0, 0, frames);
			output.right.fill(0, 0, frames);

			let position = 0;
			while (untilNext < frames - position) {
				position += untilNext;
				startVoice(position);
				untilNext = nextGap();
			}
			untilNext -= frames - position;

			for (let v = voices.length - 1; v >= 0; v--) {
				const voice = voices[v];
				for (let i = 0; i < voice.carryCount && i < frames; i++) {
					output.left[i] += voice.carryLeft[i];
					output.right[i] += voice.carryRight[i];
				}
				voice.carryCount = 0;

				if (voice.remaining <= 0) {
					voices.splice(v, 1);
					continue;
				}

				voice.runner.process(frames);
				const { left, right } = voice.runner.output;
				const count = Math.min(frames, voice.remaining);
				for (let i = 0; i < count; i++) {
					const framesLeft = voice.remaining - i;
					const gain = framesLeft < fadeFrames ? framesLeft / fadeFrames : 1;
					const target = i + voice.offset;
					if (target < frames) {
						output.left[target] += left[i] * gain;
						output.right[target] += right[i] * gain;
					} else {
						voice.carryLeft[target - frames] = left[i] * gain;
						voice.carryRight[target - frames] = right[i] * gain;
						voice.carryCount = target - frames + 1;
					}
				}
				voice.remaining -= frames;
			}
		},
	};
};
