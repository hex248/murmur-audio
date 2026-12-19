import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import * as murmur from "./index.ts";

test("public api exports the main building blocks", () => {
	for (const name of [
		"render",
		"renderLayers",
		"encodeWav",
		"sine",
		"noise",
		"custom",
		"hz",
		"db",
		"mix",
	]) {
		expect(typeof (murmur as Record<string, unknown>)[name]).toBe("function");
	}
});

test("the package entry runs in a browser: nothing it loads imports node built-ins", () => {
	const seen = new Set<string>();
	const offenders: string[] = [];
	const visit = (file: string) => {
		if (seen.has(file)) return;
		seen.add(file);
		const source = readFileSync(file, "utf8");
		for (const match of source.matchAll(/^(?:import|export)[^"']*["']([^"']+)["']/gm)) {
			const specifier = match[1];
			if (specifier.startsWith("node:") || specifier === "fs" || specifier === "path") {
				offenders.push(`${file} imports ${specifier}`);
			} else if (specifier.startsWith(".")) {
				visit(join(dirname(file), specifier));
			}
		}
	};
	visit(join(import.meta.dir, "index.ts"));
	expect(offenders).toEqual([]);
	expect(seen.size).toBeGreaterThan(10);
});
