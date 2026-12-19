/// <reference lib="webworker" />
import { analyze, renderSound, type SoundDefinition, seconds } from "murmur-audio";
import { compileSound, message } from "./compile.ts";
import type { ParamControl, RenderRequest, RenderResponse, SoundSummary } from "./protocol.ts";

declare const self: DedicatedWorkerGlobalScope;

function summarise(
	sound: SoundDefinition,
	layers: string[],
	seed: number,
	duration: number | null,
): SoundSummary {
	const params: ParamControl[] = Object.entries(sound.params).map(([name, spec]) => ({
		name,
		kind: spec.kind,
		value: spec.default,
		...(spec.min !== undefined && { min: spec.min }),
		...(spec.max !== undefined && { max: spec.max }),
		...(spec.description !== undefined && { description: spec.description }),
	}));
	return { name: sound.name, description: sound.description, duration, params, layers, seed };
}

self.onmessage = (event: MessageEvent<RenderRequest>) => {
	const request = event.data;
	const respond = (response: RenderResponse, transfer: Transferable[] = []) =>
		self.postMessage(response, transfer);

	try {
		const sound = compileSound(request.code);
		const endless = sound.duration === "endless";
		const started = performance.now();
		const result = renderSound(sound, {
			mute: request.mute,
			// previews skip most of the warm-up so they come back quickly
			...(endless && {
				duration: seconds(request.loopSeconds),
				loop: request.preview ? { preroll: seconds(0.5) } : true,
			}),
		});
		const renderMs = performance.now() - started;
		const analysis = analyze(result.buffer);
		const { left, right, sampleRate } = result.buffer;

		respond(
			{
				type: "result",
				id: request.id,
				summary: summarise(
					sound,
					result.layers,
					result.seed,
					endless ? null : result.buffer.frames / sampleRate,
				),
				left,
				right,
				sampleRate,
				loop: endless,
				measurements: {
					peak: analysis.peak,
					loudness: analysis.loudness,
					brightness: analysis.brightness,
					decay: analysis.decay.db60 ?? analysis.decay.db40,
					warnings: analysis.warnings,
				},
				renderMs,
				preview: endless && request.preview,
				code: request.code,
				mute: request.mute,
			},
			[left.buffer, right.buffer],
		);
	} catch (error) {
		respond({ type: "error", id: request.id, message: message(error) });
	}
};
