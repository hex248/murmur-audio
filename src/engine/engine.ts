import { createStereoBuffer, type StereoBuffer } from "../buffer.ts";
import { createContext, type RenderContext, type RenderContextOptions } from "../context.ts";
import { type GraphNode, type Signal, walk } from "../graph.ts";
import type { Duration } from "../units.ts";
import { builtinRegistry } from "./builtins.ts";
import { type LimiterOptions, limit } from "./limiter.ts";
import type { Block, Registry, Runner } from "./types.ts";

function createBlock(size: number): Block {
	return { left: new Float32Array(size), right: new Float32Array(size) };
}

/**
 * Turn a graph into a runner. `namespace` keeps random streams of separate
 * graphs (layers, scattered events) independent of each other.
 */
export function compile(
	root: GraphNode,
	ctx: RenderContext,
	registry: Registry = builtinRegistry,
	namespace = "root",
): Runner {
	const nodes = walk(root);
	const positions = new Map<GraphNode, number>();
	const typeCounts = new Map<string, number>();

	const steps = nodes.map((current, position) => {
		positions.set(current, position);
		const factory = registry.get(current.type);
		if (factory === undefined) {
			throw new Error(`no processor registered for node type "${current.type}"`);
		}
		// keyed by type and occurrence, so adding a node of one type leaves
		// the random streams of other types untouched
		const occurrence = typeCounts.get(current.type) ?? 0;
		typeCounts.set(current.type, occurrence + 1);

		const processor = factory(current, {
			ctx,
			random: ctx.random(`${namespace}/${current.type}#${occurrence}`),
			stream: (key) => ctx.random(`${namespace}/${current.type}#${occurrence}/${key}`),
			compile: (subRoot, subNamespace) =>
				compile(
					subRoot,
					ctx,
					registry,
					`${namespace}/${current.type}#${occurrence}/${subNamespace}`,
				),
		});
		return { processor, output: createBlock(ctx.blockSize), inputs: [] as Block[] };
	});

	nodes.forEach((current, position) => {
		const step = steps[position];
		if (step === undefined) return;
		step.inputs = current.inputs.map((input) => {
			const inputStep = steps[positions.get(input) as number];
			if (inputStep === undefined) throw new Error("graph input was not compiled");
			return inputStep.output;
		});
	});

	const last = steps.at(-1);
	if (last === undefined) throw new Error("cannot compile an empty graph");

	return {
		output: last.output,
		process(frames) {
			for (const step of steps) step.processor.process(step.inputs, step.output, frames);
		},
	};
}

export interface RenderOptions extends RenderContextOptions {
	duration: Duration;
	/** safety limiter on the master output, on unless set to false */
	limiter?: boolean | LimiterOptions;
	registry?: Registry;
}

/** Render a signal to a stereo buffer. */
export function render(signal: Signal<"audio">, options: RenderOptions): StereoBuffer {
	return renderLayers({ main: signal }, options);
}

/**
 * Render named layers and sum them. Each layer gets its own random namespace,
 * so muting or changing one layer leaves the others sounding the same.
 */
export function renderLayers(
	layers: Readonly<Record<string, Signal<"audio">>>,
	options: RenderOptions,
): StereoBuffer {
	const ctx = createContext(options);
	const frames = options.duration.samples(ctx.sampleRate);
	const buffer = createStereoBuffer(frames, ctx.sampleRate);
	const runners = Object.entries(layers).map(([name, layer]) =>
		compile(layer.node, ctx, options.registry, name),
	);

	for (let offset = 0; offset < frames; offset += ctx.blockSize) {
		const count = Math.min(ctx.blockSize, frames - offset);
		for (const runner of runners) {
			runner.process(count);
			for (let i = 0; i < count; i++) {
				buffer.left[offset + i] += runner.output.left[i];
				buffer.right[offset + i] += runner.output.right[i];
			}
		}
	}

	sanitize(buffer);
	if (options.limiter !== false) {
		limit(buffer, typeof options.limiter === "object" ? options.limiter : {});
	}
	return buffer;
}

// a broken custom node shouldn't produce a file full of NaN or infinities
function sanitize(buffer: StereoBuffer): void {
	for (const channel of [buffer.left, buffer.right]) {
		for (let i = 0; i < channel.length; i++) {
			if (!Number.isFinite(channel[i])) channel[i] = 0;
		}
	}
}
