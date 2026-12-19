import { readFileSync } from "node:fs";
import { type Analysis, analyze } from "../analysis.ts";
import { decodeWav } from "../wav.ts";
import type { ParsedArgs } from "./args.ts";

export const analysisUsage = `Usage: murmur analysis <file.wav>... [--json]

Measures rendered audio so you can check a sound without hearing it:
peak, loudness (LUFS), rms, brightness (spectral centroid), decay times,
silence at either end, stereo correlation, clipping and DC offset,
plus warnings for common problems.`;

const db = (value: number) => (Number.isFinite(value) ? `${value.toFixed(1)} dBFS` : "-inf dBFS");
const time = (value: number | null) => (value === null ? "not reached" : `${value.toFixed(2)} s`);

export function formatAnalysis(file: string, a: Analysis, bits: number, channels: number): string {
	const correlation = a.stereoCorrelation;
	const width =
		correlation > 0.99
			? "mono"
			: correlation > 0.5
				? "narrow"
				: correlation > -0.2
					? "wide"
					: "out of phase";
	const rows: [string, string][] = [
		[
			"duration",
			`${a.duration.toFixed(2)} s (${a.sampleRate / 1000} kHz, ${bits}-bit, ${channels === 1 ? "mono" : "stereo"})`,
		],
		["peak", `${db(a.peak)} at ${a.peakTime.toFixed(2)} s`],
		["loudness", a.loudness === null ? "silent" : `${a.loudness.toFixed(1)} LUFS`],
		["rms", db(a.rms)],
		[
			"brightness",
			a.brightness === null ? "n/a" : `${Math.round(a.brightness)} Hz spectral centroid`,
		],
		[
			"decay",
			`-20 dB ${time(a.decay.db20)}, -40 dB ${time(a.decay.db40)}, -60 dB ${time(a.decay.db60)}`,
		],
		[
			"silence",
			`${a.leadingSilence.toFixed(2)} s at start, ${a.trailingSilence.toFixed(2)} s at end`,
		],
		["stereo", `correlation ${correlation.toFixed(2)} (${width})`],
		["clipping", a.clippedSamples === 0 ? "none" : `${a.clippedSamples} samples`],
		["dc offset", a.dcOffset.toFixed(4)],
	];
	const lines = [file, ...rows.map(([label, value]) => `  ${label.padEnd(11)} ${value}`)];
	if (a.warnings.length > 0) lines.push("warnings:", ...a.warnings.map((w) => `  - ${w}`));
	return lines.join("\n");
}

export async function analysisCommand(args: ParsedArgs): Promise<number> {
	if (args.flags.has("help")) {
		console.log(analysisUsage);
		return 0;
	}
	if (args.positionals.length === 0)
		throw new Error(`analysis needs a WAV file\n\n${analysisUsage}`);
	if (args.options.size > 0) throw new Error(`unknown option --${[...args.options.keys()][0]}`);

	const results = args.positionals.map((file) => {
		let bytes: Uint8Array;
		try {
			bytes = readFileSync(file);
		} catch {
			throw new Error(`could not read ${file}`);
		}
		const decoded = decodeWav(bytes);
		return { file, bits: decoded.bits, channels: decoded.channels, ...analyze(decoded.buffer) };
	});

	if (args.flags.has("json")) {
		console.log(JSON.stringify(results.length === 1 ? results[0] : results, null, 2));
	} else {
		console.log(results.map((r) => formatAnalysis(r.file, r, r.bits, r.channels)).join("\n\n"));
	}
	return 0;
}
