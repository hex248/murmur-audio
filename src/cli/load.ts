import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isSoundDefinition, type SoundDefinition } from "../define.ts";

/** Import a sound file and return its default export. */
export async function loadSound(path: string, cacheBust = false): Promise<SoundDefinition> {
	const absolute = resolve(path);
	if (!existsSync(absolute)) throw new Error(`no such file: ${path}`);

	const url = pathToFileURL(absolute);
	if (cacheBust) url.searchParams.set("t", `${Date.now()}`);

	let module: { default?: unknown };
	try {
		module = await import(url.href);
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		throw new Error(`could not load ${path}: ${message}`);
	}

	if (!isSoundDefinition(module.default)) {
		throw new Error(`${path} must have a default export created with define()`);
	}
	return module.default;
}
