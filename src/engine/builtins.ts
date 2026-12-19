import { constantProcessor, mixProcessor, multiplyProcessor } from "./processors/core.ts";
import type { ProcessorFactory, Registry } from "./types.ts";

const entries: [string, ProcessorFactory][] = [
	["constant", constantProcessor],
	["mix", mixProcessor],
	["multiply", multiplyProcessor],
];

/** Processors for every node type murmur ships with. */
export const builtinRegistry: Registry = new Map(entries);

/** Extend the built-in processors with your own node types. */
export function extendRegistry(extra: Record<string, ProcessorFactory>): Registry {
	return new Map([...builtinRegistry, ...Object.entries(extra)]);
}
