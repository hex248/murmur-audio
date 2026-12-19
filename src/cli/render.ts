import { writeFileSync } from "node:fs";
import { type RenderSoundOptions, renderSound, type SoundDefinition } from "../define.ts";
import { parseRaw } from "../params.ts";
import { type Decibels, db, seconds } from "../units.ts";
import { BIT_DEPTHS, type BitDepth, encodeWav } from "../wav.ts";
import { camelCase, kebabCase, type ParsedArgs } from "./args.ts";
import { loadSound } from "./load.ts";
import { watchUntilInterrupted } from "./watch.ts";

/** Options the render command understands itself; anything else is a sound param. */
const RENDER_OPTIONS = new Set([
	"out",
	"duration",
	"seed",
	"bits",
	"sample-rate",
	"mute",
	"layer",
	"exec",
	"crossfade",
	"preroll",
]);

export interface RenderSettings {
	file: string;
	out: string;
	bits: BitDepth;
	options: RenderSoundOptions;
}

export const renderUsage = `Usage: murmur render <sound.ts> [options] [--<param> <value>...]

Options:
  -o, --out <file>        output path, <name>.wav unless set
  --duration <time>       length, e.g. 30 or 1500ms; required for endless sounds
  --seed <n>              random seed, for a different take of the same sound
  --bits <16|24|32>       WAV bit depth, 24 unless set (32 is float)
  --sample-rate <hz>      48000 unless set
  --mute <layer>          leave a layer out; repeat or comma-separate for more
  --layer <name>=<dB>     change a layer's level, e.g. --layer rain=-6
  --no-limiter            turn off the safety limiter
  --loop                  render a seamless loop of the duration
  --crossfade <time>      with --loop, overlap blended across the seam (a quarter of the loop, at most 2 s)
  --preroll <time>        with --loop, audio skipped first so the sound settles (2 s for endless sounds)
  --watch                 re-render whenever the sound's folder changes
  --exec <command>        with --watch, run after each render, e.g. --exec "pw-play {file}";
                          {file} is the WAV path, appended if left out
  --json                  print the result as JSON

Run "murmur info <sound.ts>" to see a sound's params and layers.`;

function single(args: ParsedArgs, name: string): string | undefined {
	const values = args.options.get(name);
	if (values === undefined) return undefined;
	if (values.length > 1) throw new Error(`--${name} was given more than once`);
	return values[0];
}

function parseSeed(text: string): number {
	const seed = Number(text);
	if (!Number.isInteger(seed)) throw new Error(`--seed must be a whole number, got "${text}"`);
	return seed;
}

function parseLayerGains(values: readonly string[]): Record<string, Decibels> {
	const gains: Record<string, Decibels> = {};
	for (const value of values) {
		const equals = value.indexOf("=");
		if (equals <= 0) throw new Error(`--layer expects <name>=<dB>, got "${value}"`);
		gains[value.slice(0, equals)] = db(parseRaw("db", value.slice(equals + 1)));
	}
	return gains;
}

/** Turn parsed arguments into render settings for a loaded sound. */
export function settingsFor(
	sound: SoundDefinition,
	file: string,
	args: ParsedArgs,
): RenderSettings {
	const paramNames = Object.keys(sound.params);
	const params: Record<string, string> = {};
	for (const [name, values] of args.options) {
		if (RENDER_OPTIONS.has(name)) continue;
		const key = paramNames.includes(name) ? name : camelCase(name);
		if (!paramNames.includes(key)) {
			const known = paramNames.map((p) => `--${kebabCase(p)}`).join(", ") || "none";
			throw new Error(`unknown option --${name}. Params for "${sound.name}": ${known}`);
		}
		if (values.length > 1) throw new Error(`--${name} was given more than once`);
		params[key] = values[0];
	}

	const bitsText = single(args, "bits") ?? "24";
	const bits = Number(bitsText) as BitDepth;
	if (!BIT_DEPTHS.includes(bits)) throw new Error(`--bits must be 16, 24 or 32, got "${bitsText}"`);

	const durationText = single(args, "duration");
	const seedText = single(args, "seed");
	const sampleRateText = single(args, "sample-rate");
	const mute = (args.options.get("mute") ?? [])
		.flatMap((value) => value.split(","))
		.filter(Boolean);
	const crossfadeText = single(args, "crossfade");
	const prerollText = single(args, "preroll");
	if (!args.flags.has("loop") && (crossfadeText !== undefined || prerollText !== undefined)) {
		throw new Error("--crossfade and --preroll only work with --loop");
	}
	const loop = args.flags.has("loop") && {
		...(crossfadeText !== undefined && { crossfade: seconds(parseRaw("seconds", crossfadeText)) }),
		...(prerollText !== undefined && { preroll: seconds(parseRaw("seconds", prerollText)) }),
	};

	const options: RenderSoundOptions = {
		params,
		mute,
		layerGain: parseLayerGains(args.options.get("layer") ?? []),
		limiter: !args.flags.has("no-limiter"),
		loop,
		...(durationText !== undefined && { duration: seconds(parseRaw("seconds", durationText)) }),
		...(seedText !== undefined && { seed: parseSeed(seedText) }),
		...(sampleRateText !== undefined && { sampleRate: parseRaw("hz", sampleRateText) }),
	};

	const name = sound.name.replace(/[^a-z0-9._-]+/gi, "-");
	return { file, out: single(args, "out") ?? `${name}.wav`, bits, options };
}

export interface RenderSummary {
	file: string;
	sound: string;
	duration: number;
	sampleRate: number;
	bits: BitDepth;
	seed: number;
	layers: string[];
	muted: string[];
	loop: boolean;
	params: Record<string, number>;
}

/** Load, render and write one sound. */
export async function renderFile(
	file: string,
	args: ParsedArgs,
	cacheBust = false,
): Promise<RenderSummary> {
	const sound = await loadSound(file, cacheBust);
	const settings = settingsFor(sound, file, args);
	const result = renderSound(sound, settings.options);
	writeFileSync(settings.out, encodeWav(result.buffer, settings.bits));
	return {
		file: settings.out,
		sound: sound.name,
		duration: result.buffer.frames / result.buffer.sampleRate,
		sampleRate: result.buffer.sampleRate,
		bits: settings.bits,
		seed: result.seed,
		layers: result.layers,
		muted: [...(settings.options.mute ?? [])],
		loop: Boolean(settings.options.loop),
		params: result.params,
	};
}

export function formatSummary(summary: RenderSummary): string {
	const layers =
		summary.layers.length > 1 || summary.layers[0] !== "main"
			? `\nlayers: ${summary.layers.map((l) => (summary.muted.includes(l) ? `${l} (muted)` : l)).join(", ")}`
			: "";
	return `wrote ${summary.file} (${summary.duration.toFixed(2)} s, ${summary.sampleRate / 1000} kHz, ${summary.bits}-bit, stereo, seed ${summary.seed}${summary.loop ? ", seamless loop" : ""})${layers}`;
}

export async function renderCommand(args: ParsedArgs): Promise<number> {
	if (args.flags.has("help")) {
		console.log(renderUsage);
		return 0;
	}
	const [file, ...extra] = args.positionals;
	if (file === undefined) throw new Error(`render needs a sound file\n\n${renderUsage}`);
	if (extra.length > 0) throw new Error(`unexpected argument "${extra[0]}"`);

	const exec = single(args, "exec");
	if (args.flags.has("watch")) return watchUntilInterrupted({ file, args, exec });
	if (exec !== undefined) throw new Error("--exec only works with --watch");

	const summary = await renderFile(file, args);
	console.log(args.flags.has("json") ? JSON.stringify(summary, null, 2) : formatSummary(summary));
	return 0;
}
