import {
	atProcessor,
	constantProcessor,
	mixProcessor,
	multiplyProcessor,
} from "./processors/core.ts";
import { customProcessor } from "./processors/custom.ts";
import {
	delayProcessor,
	filterProcessor,
	fmProcessor,
	panProcessor,
	reverbProcessor,
	saturateProcessor,
} from "./processors/effects.ts";
import { granularProcessor } from "./processors/granular.ts";
import { driftProcessor, envelopeProcessor, lfoProcessor } from "./processors/modulation.ts";
import { noiseProcessor } from "./processors/noise.ts";
import { oscillatorProcessor } from "./processors/oscillators.ts";
import {
	impulseProcessor,
	pluckProcessor,
	resonateProcessor,
	strikeExciterProcessor,
} from "./processors/physical.ts";
import { scatterProcessor } from "./processors/scatter.ts";
import type { ProcessorFactory, Registry } from "./types.ts";

const entries: [string, ProcessorFactory][] = [
	["constant", constantProcessor],
	["mix", mixProcessor],
	["multiply", multiplyProcessor],
	["at", atProcessor],
	["sine", oscillatorProcessor],
	["saw", oscillatorProcessor],
	["square", oscillatorProcessor],
	["triangle", oscillatorProcessor],
	["noise", noiseProcessor],
	["custom", customProcessor],
	["envelope", envelopeProcessor],
	["lfo", lfoProcessor],
	["drift", driftProcessor],
	["filter", filterProcessor],
	["pan", panProcessor],
	["delay", delayProcessor],
	["reverb", reverbProcessor],
	["saturate", saturateProcessor],
	["fm", fmProcessor],
	["scatter", scatterProcessor],
	["granular", granularProcessor],
	["pluck", pluckProcessor],
	["resonate", resonateProcessor],
	["strike-exciter", strikeExciterProcessor],
	["impulse", impulseProcessor],
];

/** Processors for every node type murmur ships with. */
export const builtinRegistry: Registry = new Map(entries);

/** Extend the built-in processors with your own node types. */
export function extendRegistry(extra: Record<string, ProcessorFactory>): Registry {
	return new Map([...builtinRegistry, ...Object.entries(extra)]);
}
