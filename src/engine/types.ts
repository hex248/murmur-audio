import type { RenderContext } from "../context.ts";
import type { GraphNode } from "../graph.ts";
import type { Random } from "../random.ts";

/** One block of stereo samples passed between processors. */
export interface Block {
	readonly left: Float32Array;
	readonly right: Float32Array;
}

/**
 * Runs one graph node. `process` must write `frames` samples to both channels
 * of `output`. Inputs arrive in the same order as the node's inputs.
 */
export interface Processor {
	process(inputs: readonly Block[], output: Block, frames: number): void;
}

/** A compiled graph that produces one block per `process` call. */
export interface Runner {
	readonly output: Block;
	process(frames: number): void;
}

export interface ProcessorEnv {
	readonly ctx: RenderContext;
	/** a random stream that belongs to this node */
	readonly random: Random;
	/** compile a sub-graph at render time, e.g. one scattered event */
	compile(root: GraphNode, namespace: string): Runner;
	/** an extra independent random stream for this node, e.g. a second channel */
	stream(key: string): Random;
}

export type ProcessorFactory = (node: GraphNode, env: ProcessorEnv) => Processor;

export type Registry = ReadonlyMap<string, ProcessorFactory>;
