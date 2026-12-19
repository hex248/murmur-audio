import type { StereoBuffer } from "./buffer.ts";
import { DEFAULT_SAMPLE_RATE } from "./context.ts";
import { type RenderOptions, renderLayers } from "./engine/engine.ts";
import type { LimiterOptions } from "./engine/limiter.ts";
import { foldLoop, limitLoop } from "./engine/loop.ts";
import type { Registry } from "./engine/types.ts";
import type { Signal } from "./graph.ts";
import {
	formatRaw,
	type Param,
	type ParamKind,
	type ParamSpecs,
	type ParamValues,
	resolveRaw,
	toValue,
} from "./params.ts";
import { type Decibels, type Duration, seconds } from "./units.ts";

/**
 * How long a sound lasts: fixed, "endless" (rendered to any length with a
 * duration option), or worked out from the params, e.g. `({ tail }) => tail.plus(ms(200))`.
 */
export type DurationSpec<P extends ParamSpecs> =
	| Duration
	| "endless"
	// wrapped in a method type so definitions with specific params stay assignable
	| { bivariant(params: ParamValues<P>): Duration }["bivariant"];

/** What `render` returns: one signal, or named layers that can be muted and adjusted. */
export type RenderResult = Signal<"audio"> | Readonly<Record<string, Signal<"audio">>>;

export interface DefineOptions<P extends ParamSpecs> {
	name: string;
	description?: string;
	/** how long the sound lasts: fixed, "endless" for soundscapes, or a function of the params */
	duration: DurationSpec<P>;
	params?: P;
	render: (params: ParamValues<P>) => RenderResult;
}

export interface SoundDefinition<P extends ParamSpecs = ParamSpecs> {
	readonly kind: "murmur-sound";
	readonly name: string;
	readonly description?: string;
	readonly duration: DurationSpec<P>;
	readonly params: P;
	// method syntax keeps definitions with specific params assignable to SoundDefinition
	render(params: ParamValues<P>): RenderResult;
}

/** Declare a sound: its name, length and params at the top, and how to build it below. */
export function define<P extends ParamSpecs = Record<never, Param>>(
	options: DefineOptions<P>,
): SoundDefinition<P> {
	if (options.name.trim() === "") throw new Error("a sound needs a name");
	const params = (options.params ?? {}) as P;
	const seeds = Object.values(params).filter((spec) => spec.kind === "seed");
	if (seeds.length > 1) throw new Error("a sound can declare at most one seed param");
	return {
		kind: "murmur-sound",
		name: options.name,
		description: options.description,
		duration: options.duration,
		params,
		render: options.render,
	};
}

export function isSoundDefinition(value: unknown): value is SoundDefinition {
	return (
		typeof value === "object" &&
		value !== null &&
		(value as SoundDefinition).kind === "murmur-sound"
	);
}

export interface RenderSoundOptions {
	/** param overrides: cli text, plain numbers in the param's unit, or unit values */
	params?: Readonly<Record<string, unknown>>;
	/** required for endless sounds, overrides the length of others */
	duration?: Duration;
	seed?: number;
	sampleRate?: number;
	/** layers to leave out */
	mute?: readonly string[];
	/** extra gain per layer */
	layerGain?: Readonly<Record<string, Decibels>>;
	limiter?: boolean | LimiterOptions;
	/** render a seamless loop of the duration */
	loop?: boolean | LoopOptions;
	registry?: Registry;
}

export interface LoopOptions {
	/** overlap blended across the seam; a quarter of the loop, at most 2 s, unless set */
	crossfade?: Duration;
	/** audio rendered and thrown away first so reverbs and drifting layers settle; 2 s for endless sounds, none otherwise, unless set */
	preroll?: Duration;
}

export interface RenderedSound {
	buffer: StereoBuffer;
	/** every layer the sound produced, including muted ones */
	layers: string[];
	/** resolved param values in their base units */
	params: Record<string, number>;
	seed: number;
}

/** Resolve params, build the graph and render it. */
export function renderSound(
	sound: SoundDefinition,
	options: RenderSoundOptions = {},
): RenderedSound {
	const raw = resolveParams(sound, options.params, options.seed);
	const layers = buildLayers(sound, raw);
	const names = Object.keys(layers);

	for (const name of [...(options.mute ?? []), ...Object.keys(options.layerGain ?? {})]) {
		if (!names.includes(name)) {
			throw new Error(`"${sound.name}" has no layer "${name}". Layers: ${names.join(", ")}`);
		}
	}

	const active: Record<string, Signal<"audio">> = {};
	for (const name of names) {
		if (options.mute?.includes(name)) continue;
		const gain = options.layerGain?.[name];
		active[name] = gain === undefined ? layers[name] : layers[name].gain(gain);
	}

	const duration = options.duration ?? durationOf(sound, raw);
	if (duration === undefined) {
		throw new Error(`"${sound.name}" is endless, so it needs a duration to render`);
	}

	const seed = seedOf(sound, raw);
	const sampleRate = options.sampleRate ?? DEFAULT_SAMPLE_RATE;
	const renderOptions: RenderOptions = {
		duration,
		seed,
		sampleRate,
		limiter: options.limiter,
		registry: options.registry,
	};
	const result = { layers: names, params: raw, seed };

	if (!options.loop) return { ...result, buffer: renderLayers(active, renderOptions) };

	const loop = options.loop === true ? {} : options.loop;
	const frames = duration.samples(sampleRate);
	const crossfade = Math.min(
		frames,
		loop.crossfade?.samples(sampleRate) ?? Math.min(frames / 4, 2 * sampleRate),
	);
	const fade = Math.round(crossfade);
	const preroll = (loop.preroll ?? seconds(sound.duration === "endless" ? 2 : 0)).samples(
		sampleRate,
	);
	const source = renderLayers(active, {
		...renderOptions,
		duration: seconds((preroll + frames + fade) / sampleRate),
		limiter: false,
	});
	const buffer = foldLoop(source, frames, fade, preroll);
	if (options.limiter !== false) {
		limitLoop(buffer, typeof options.limiter === "object" ? options.limiter : {});
	}
	return { ...result, buffer };
}

function resolveParams(
	sound: SoundDefinition,
	overrides: Readonly<Record<string, unknown>> = {},
	seed: number | undefined,
): Record<string, number> {
	const names = Object.keys(sound.params);
	for (const name of Object.keys(overrides)) {
		if (!names.includes(name)) {
			const known = names.length > 0 ? names.join(", ") : "none";
			throw new Error(`"${sound.name}" has no param "${name}". Params: ${known}`);
		}
	}
	const raw: Record<string, number> = {};
	for (const [name, spec] of Object.entries(sound.params)) {
		const override = spec.kind === "seed" && seed !== undefined ? seed : overrides[name];
		raw[name] = override === undefined ? spec.default : resolveRaw(spec, override, name);
	}
	return raw;
}

function seedOf(sound: SoundDefinition, raw: Record<string, number>): number {
	const name = Object.keys(sound.params).find((key) => sound.params[key].kind === "seed");
	return name === undefined ? 0 : raw[name];
}

function valuesOf(sound: SoundDefinition, raw: Record<string, number>): ParamValues<ParamSpecs> {
	const values: Record<string, unknown> = {};
	for (const [name, spec] of Object.entries(sound.params)) {
		values[name] = toValue(spec.kind, raw[name]);
	}
	return values as ParamValues<ParamSpecs>;
}

/** The sound's own length for these params, or undefined if it is endless. */
function durationOf(sound: SoundDefinition, raw: Record<string, number>): Duration | undefined {
	if (sound.duration === "endless") return undefined;
	if (typeof sound.duration !== "function") return sound.duration;
	const duration = sound.duration(valuesOf(sound, raw));
	if (typeof duration !== "object" || duration?.unit !== "seconds") {
		throw new TypeError(`the duration function of "${sound.name}" must return a duration`);
	}
	return duration;
}

function buildLayers(
	sound: SoundDefinition,
	raw: Record<string, number>,
): Record<string, Signal<"audio">> {
	const result = sound.render(valuesOf(sound, raw));

	const layers: Record<string, unknown> = isSignal(result) ? { main: result } : { ...result };
	if (Object.keys(layers).length === 0) throw new Error(`"${sound.name}" rendered no layers`);
	for (const [name, layer] of Object.entries(layers)) {
		if (!isSignal(layer) || layer.unit !== "audio") {
			throw new TypeError(`layer "${name}" of "${sound.name}" is not an audio signal`);
		}
	}
	return layers as Record<string, Signal<"audio">>;
}

function isSignal(value: unknown): value is Signal<"audio"> {
	return typeof value === "object" && value !== null && "node" in value && "unit" in value;
}

export interface ParamInfo {
	name: string;
	kind: ParamKind;
	default: string;
	min?: string;
	max?: string;
	description?: string;
}

export interface SoundInfo {
	name: string;
	description?: string;
	duration: string;
	params: ParamInfo[];
	layers: string[];
}

/** A summary of a sound for people and agents: params, ranges and layers. */
export function describeSound(sound: SoundDefinition): SoundInfo {
	const raw = resolveParams(sound, {}, undefined);
	const params = Object.entries(sound.params).map(([name, spec]) => ({
		name,
		kind: spec.kind,
		default: formatRaw(spec.kind, spec.default),
		...(spec.min !== undefined && { min: formatRaw(spec.kind, spec.min) }),
		...(spec.max !== undefined && { max: formatRaw(spec.kind, spec.max) }),
		...(spec.description !== undefined && { description: spec.description }),
	}));
	return {
		name: sound.name,
		...(sound.description !== undefined && { description: sound.description }),
		duration: describeDuration(sound, raw),
		params,
		layers: Object.keys(buildLayers(sound, raw)),
	};
}

function describeDuration(sound: SoundDefinition, raw: Record<string, number>): string {
	const duration = durationOf(sound, raw);
	if (duration === undefined) return "endless";
	const text = formatRaw("seconds", duration.seconds);
	return typeof sound.duration === "function" ? `${text} (depends on params)` : text;
}
