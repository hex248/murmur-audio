import type { Decibels, Duration, Frequency } from "./units.ts";

/**
 * What a signal carries. Audio is what you hear; the rest are control signals
 * that drive parameters, e.g. a drifting filter cutoff is a "hz" signal.
 */
export type SignalUnit = "audio" | "hz" | "seconds" | "amount";

/**
 * A node in a sound graph. Nodes are plain descriptions with no behaviour, so
 * any engine can run them. Engines look up how to process a node by its type.
 */
export interface GraphNode {
	readonly type: string;
	readonly inputs: readonly GraphNode[];
	readonly options: Readonly<Record<string, unknown>>;
}

/** Something that transforms audio, used with `.through()`. Any function of this shape works. */
export type Effect = (input: Signal<"audio">) => Signal<"audio">;

/** A value that can be fixed or modulated by a control signal. */
export type FrequencyInput = Frequency | Signal<"hz">;
export type DurationInput = Duration | Signal<"seconds">;
export type AmountInput = number | Signal<"amount">;

export class Signal<U extends SignalUnit = "audio"> {
	readonly unit: U;
	readonly node: GraphNode;

	constructor(node: GraphNode, unit: U) {
		this.node = node;
		this.unit = unit;
	}

	/** run audio through an effect or filter */
	through(this: Signal<"audio">, effect: Effect): Signal<"audio"> {
		return effect(this);
	}

	/** set the level: decibels, a linear amount, or a control signal */
	gain(level: Decibels | AmountInput): Signal<U> {
		const factor = isDecibels(level) ? constant(level.linear, "amount") : toAmount(level);
		return multiply(this, factor);
	}

	/** multiply by an envelope or other amount signal */
	shape(envelope: Signal<"amount">): Signal<U> {
		return multiply(this, envelope);
	}

	/** place audio between left (-1) and right (1) */
	pan(this: Signal<"audio">, position: AmountInput): Signal<"audio"> {
		return new Signal(node("pan", [this.node, toAmount(position).node]), "audio");
	}

	/**
	 * Start this signal later: silence (or zero) until `time`, then the signal from
	 * its own beginning. Use it to place the notes of a melody or the parts of a sound.
	 */
	at(time: Duration): Signal<U> {
		if (!(time.seconds >= 0)) throw new RangeError("a signal can't start before 0");
		if (time.seconds === 0) return this;
		return new Signal(node("at", [this.node], { time: time.seconds }), this.unit);
	}

	/** multiply by a plain number, keeping the unit */
	scale(factor: number): Signal<U> {
		return multiply(this, constant(factor, "amount"));
	}
}

/** Create a graph node. For library and effect authors. */
export function node(
	type: string,
	inputs: readonly GraphNode[] = [],
	options: Record<string, unknown> = {},
): GraphNode {
	return { type, inputs, options };
}

/** A signal that holds one value forever. */
export function constant<U extends SignalUnit>(value: number, unit: U): Signal<U> {
	if (!Number.isFinite(value)) throw new RangeError(`constant must be finite, got ${value}`);
	return new Signal(node("constant", [], { value }), unit);
}

/** Sum audio signals. With no inputs, returns silence. */
export function mix(...signals: Signal<"audio">[]): Signal<"audio"> {
	if (signals.length === 0) return constant(0, "audio");
	if (signals.length === 1 && signals[0]) return signals[0];
	return new Signal(
		node(
			"mix",
			signals.map((signal) => signal.node),
		),
		"audio",
	);
}

function multiply<U extends SignalUnit>(signal: Signal<U>, factor: Signal<"amount">): Signal<U> {
	return new Signal(node("multiply", [signal.node, factor.node]), signal.unit);
}

// units are checked by their tag rather than instanceof, so values still work
// when two copies of murmur are loaded (e.g. a global cli and a local package)
function isDecibels(value: unknown): value is Decibels {
	return typeof value === "object" && value !== null && (value as Decibels).unit === "db";
}

function isSignal(value: unknown): value is Signal<SignalUnit> {
	return typeof value === "object" && value !== null && "node" in value;
}

export function toFrequency(input: FrequencyInput): Signal<"hz"> {
	return isSignal(input) ? (input as Signal<"hz">) : constant((input as Frequency).hz, "hz");
}

export function toDuration(input: DurationInput): Signal<"seconds"> {
	return isSignal(input)
		? (input as Signal<"seconds">)
		: constant((input as Duration).seconds, "seconds");
}

export function toAmount(input: AmountInput): Signal<"amount"> {
	return typeof input === "number" ? constant(input, "amount") : input;
}

/**
 * Every node reachable from a root, ordered so inputs come before the nodes
 * that use them. Shared nodes appear once.
 */
export function walk(root: GraphNode): GraphNode[] {
	const ordered: GraphNode[] = [];
	const done = new Set<GraphNode>();
	const visiting = new Set<GraphNode>();

	const visit = (current: GraphNode): void => {
		if (done.has(current)) return;
		if (visiting.has(current)) throw new Error(`cycle detected at a "${current.type}" node`);
		visiting.add(current);
		for (const input of current.inputs) visit(input);
		visiting.delete(current);
		done.add(current);
		ordered.push(current);
	};

	visit(root);
	return ordered;
}
