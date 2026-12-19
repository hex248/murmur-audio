import type { ParamKind } from "murmur-audio";

/** A param as the controls need it: raw numbers in the param's base unit. */
export interface ParamControl {
	name: string;
	kind: ParamKind;
	value: number;
	min?: number;
	max?: number;
	description?: string;
}

export interface SoundSummary {
	name: string;
	description?: string;
	/** seconds, or null for endless soundscapes */
	duration: number | null;
	params: ParamControl[];
	layers: string[];
	seed: number;
}

export interface Measurements {
	peak: number;
	loudness: number | null;
	brightness: number | null;
	decay: number | null;
	warnings: string[];
}

export interface RenderRequest {
	type: "render";
	id: number;
	code: string;
	mute: string[];
	/** how long to render endless sounds, which loop seamlessly */
	loopSeconds: number;
	/** a quick first pass for endless sounds, followed by the full loop */
	preview: boolean;
}

export type RenderResponse =
	| {
			type: "result";
			id: number;
			summary: SoundSummary;
			left: Float32Array;
			right: Float32Array;
			sampleRate: number;
			loop: boolean;
			measurements: Measurements;
			renderMs: number;
			preview: boolean;
			/** echoed back so the full loop can be requested after a preview */
			code: string;
			mute: string[];
	  }
	| { type: "error"; id: number; message: string };
