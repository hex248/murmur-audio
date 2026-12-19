#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { analysisCommand } from "./cli/analysis.ts";
import { parseArgs } from "./cli/args.ts";
import { infoCommand } from "./cli/info.ts";
import { renderCommand } from "./cli/render.ts";
import { version } from "./version.ts";

const usage = `murmur ${version}

Usage:
  murmur render <sound.ts> [options]   render a sound to a WAV file
  murmur info <sound.ts>               list a sound's params and layers
  murmur analysis <file.wav>           measure a rendered WAV

Run "murmur <command> --help" for a command's options.

Options:
  -h, --help       show this help
  -v, --version    show the version`;

const commands: Record<string, (args: ReturnType<typeof parseArgs>) => Promise<number>> = {
	render: renderCommand,
	info: infoCommand,
	analysis: analysisCommand,
};

export async function run(argv: string[]): Promise<number> {
	const [command, ...rest] = argv;

	if (command === undefined || command === "-h" || command === "--help") {
		console.log(usage);
		return 0;
	}
	if (command === "-v" || command === "--version") {
		console.log(version);
		return 0;
	}

	const handler = commands[command];
	if (handler === undefined) {
		console.error(`murmur: unknown command "${command}"\n\n${usage}`);
		return 1;
	}

	try {
		return await handler(parseArgs(rest));
	} catch (error) {
		console.error(`murmur: ${error instanceof Error ? error.message : String(error)}`);
		return 1;
	}
}

function isEntryPoint(): boolean {
	const entry = process.argv[1];
	if (entry === undefined) return false;
	// bin installs are symlinks, so compare real paths
	return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url));
}

if (isEntryPoint()) {
	process.exitCode = await run(process.argv.slice(2));
}
