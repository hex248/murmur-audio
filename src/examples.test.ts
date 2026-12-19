import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { analyze } from "./analysis.ts";
import { isSoundDefinition, renderSound } from "./define.ts";
import { seconds } from "./units.ts";

const folder = join(import.meta.dir, "..", "examples");
const files = readdirSync(folder).filter((file) => file.endsWith(".ts"));

describe("examples", () => {
	test.each(files)("%s renders cleanly", async (file) => {
		const { default: sound } = await import(join(folder, file));
		expect(isSoundDefinition(sound)).toBe(true);
		const duration = sound.duration === "endless" ? seconds(5) : undefined;
		const { buffer } = renderSound(sound, { duration });
		const result = analyze(buffer);
		expect(result.clippedSamples).toBe(0);
		expect(result.loudness).not.toBeNull();
		expect(result.loudness as number).toBeGreaterThan(-30);
		expect(result.warnings).toEqual([]);
	});
});
