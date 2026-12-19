export { type Analysis, analyze, type DecayTimes } from "./analysis.ts";
export { createStereoBuffer, type StereoBuffer } from "./buffer.ts";
export { createContext, type RenderContext, type RenderContextOptions } from "./context.ts";
export {
	type DefineOptions,
	type DurationSpec,
	define,
	describeSound,
	isSoundDefinition,
	type ParamInfo,
	type RenderedSound,
	type RenderResult,
	type RenderSoundOptions,
	renderSound,
	type SoundDefinition,
	type SoundInfo,
} from "./define.ts";
export { extendRegistry } from "./engine/builtins.ts";
export { compile, type RenderOptions, render, renderLayers } from "./engine/engine.ts";
export { type LimiterOptions, limit } from "./engine/limiter.ts";
export type {
	Block,
	Processor,
	ProcessorEnv,
	ProcessorFactory,
	Registry,
	Runner,
} from "./engine/types.ts";
export {
	type AmountInput,
	constant,
	type DurationInput,
	type Effect,
	type FrequencyInput,
	type GraphNode,
	mix,
	node,
	Signal,
	type SignalUnit,
} from "./graph.ts";
export {
	type Param,
	type ParamKind,
	type ParamOptions,
	type ParamSpecs,
	type ParamValues,
	param,
} from "./params.ts";
export { createRandom, deriveSeed, type Random } from "./random.ts";
export {
	bandpass,
	type DelayOptions,
	delay,
	type FilterMode,
	type FilterOptions,
	type FmOptions,
	fm,
	highpass,
	lowpass,
	notch,
	pan,
	type ReverbOptions,
	reverb,
	type SaturateOptions,
	saturate,
} from "./signals/effects.ts";
export { type GranularOptions, granular } from "./signals/granular.ts";
export {
	type AdsrOptions,
	adsr,
	type ControlValue,
	type Curve,
	type DriftOptions,
	drift,
	type EnvelopeOptions,
	envelope,
	type LfoOptions,
	type LfoShape,
	lfo,
	type PercOptions,
	perc,
	sweep,
	type UnitOf,
} from "./signals/modulation.ts";
export {
	impulse,
	type Material,
	type Mode,
	materials,
	type PluckOptions,
	pluck,
	type ResonateOptions,
	resonate,
	type StrikeOptions,
	strike,
} from "./signals/physical.ts";
export {
	type ScatterEvent,
	type ScatterOptions,
	type ScatterSource,
	type ScatterVariation,
	scatter,
} from "./signals/scatter.ts";
export {
	brown,
	type CustomOptions,
	custom,
	type NoiseOptions,
	noise,
	type OscillatorOptions,
	pink,
	type SampleContext,
	type SampleFunction,
	type SquareOptions,
	saw,
	sine,
	square,
	triangle,
} from "./signals/sources.ts";
export {
	Decibels,
	Duration,
	db,
	Frequency,
	hz,
	ms,
	perMinute,
	perSecond,
	Rate,
	seconds,
} from "./units.ts";
export { version } from "./version.ts";
export { BIT_DEPTHS, type BitDepth, type DecodedWav, decodeWav, encodeWav } from "./wav.ts";
