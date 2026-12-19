import { describe, expect, spyOn, test } from "bun:test";
import { run } from "./cli.ts";
import { version } from "./version.ts";

describe("cli", () => {
	test("prints usage with no arguments", () => {
		const log = spyOn(console, "log").mockImplementation(() => {});
		expect(run([])).toBe(0);
		expect(log.mock.calls[0]?.[0]).toContain("Usage:");
		log.mockRestore();
	});

	test("prints the version", () => {
		const log = spyOn(console, "log").mockImplementation(() => {});
		expect(run(["--version"])).toBe(0);
		expect(log).toHaveBeenCalledWith(version);
		log.mockRestore();
	});

	test("fails on an unknown command", () => {
		const error = spyOn(console, "error").mockImplementation(() => {});
		expect(run(["nope"])).toBe(1);
		error.mockRestore();
	});
});
