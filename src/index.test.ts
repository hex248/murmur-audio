import { expect, test } from "bun:test";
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
