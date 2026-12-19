import { describeSound, type SoundInfo } from "../define.ts";
import { kebabCase, type ParsedArgs } from "./args.ts";
import { loadSound } from "./load.ts";

export const infoUsage = `Usage: murmur info <sound.ts> [--json]

Shows a sound's description, length, params (with defaults and ranges) and layers.`;

export function formatInfo(info: SoundInfo): string {
	const lines = [info.name];
	if (info.description) lines.push(info.description);
	lines.push("", `duration: ${info.duration}`);

	if (info.params.length > 0) {
		lines.push("", "params:");
		const rows = info.params.map((p) => {
			const range =
				p.min !== undefined || p.max !== undefined ? ` (${p.min ?? "…"} to ${p.max ?? "…"})` : "";
			return {
				flag: `--${kebabCase(p.name)}`,
				detail: `${p.kind}, default ${p.default}${range}`,
				note: p.description,
			};
		});
		const width = Math.max(...rows.map((r) => r.flag.length));
		for (const row of rows) {
			lines.push(`  ${row.flag.padEnd(width)}  ${row.detail}${row.note ? ` - ${row.note}` : ""}`);
		}
	}

	lines.push("", `layers: ${info.layers.join(", ")}`);
	return lines.join("\n");
}

export async function infoCommand(args: ParsedArgs): Promise<number> {
	if (args.flags.has("help")) {
		console.log(infoUsage);
		return 0;
	}
	const [file, ...extra] = args.positionals;
	if (file === undefined) throw new Error(`info needs a sound file\n\n${infoUsage}`);
	if (extra.length > 0) throw new Error(`unexpected argument "${extra[0]}"`);

	const info = describeSound(await loadSound(file));
	console.log(args.flags.has("json") ? JSON.stringify(info, null, 2) : formatInfo(info));
	return 0;
}
