#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { version } from "./version.ts";

const usage = `murmur ${version}

Usage:
  murmur render <sound.ts> [options]   render a sound to a WAV file
  murmur info <sound.ts>               list a sound's params
  murmur analysis <file.wav>           measure a rendered WAV

Options:
  -h, --help       show this help
  -v, --version    show the version`;

export function run(args: string[]): number {
	const [command] = args;

	if (command === undefined || command === "-h" || command === "--help") {
		console.log(usage);
		return 0;
	}

	if (command === "-v" || command === "--version") {
		console.log(version);
		return 0;
	}

	console.error(`murmur: unknown command "${command}"\n\n${usage}`);
	return 1;
}

function isEntryPoint(): boolean {
	const entry = process.argv[1];
	if (entry === undefined) return false;
	// bin installs are symlinks, so compare real paths
	return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url));
}

if (isEntryPoint()) {
	process.exitCode = run(process.argv.slice(2));
}
