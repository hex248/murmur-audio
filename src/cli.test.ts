import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "./cli/args.ts";
import { run } from "./cli.ts";
import { version } from "./version.ts";
import { decodeWav } from "./wav.ts";

const fixture = (name: string) => join(import.meta.dir, "cli", "fixtures", name);

let dir: string;
let logs: string[];
let errors: string[];
let restore: () => void;

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), "murmur-cli-"));
	logs = [];
	errors = [];
	const log = spyOn(console, "log").mockImplementation((...args) => logs.push(args.join(" ")));
	const error = spyOn(console, "error").mockImplementation((...args) =>
		errors.push(args.join(" ")),
	);
	restore = () => {
		log.mockRestore();
		error.mockRestore();
	};
});

afterEach(() => {
	restore();
	rmSync(dir, { recursive: true, force: true });
});

describe("cli", () => {
	test("prints usage and version", async () => {
		expect(await run([])).toBe(0);
		expect(logs[0]).toContain("Usage:");
		expect(await run(["--version"])).toBe(0);
		expect(logs[1]).toBe(version);
	});

	test("fails on an unknown command", async () => {
		expect(await run(["nope"])).toBe(1);
		expect(errors[0]).toContain('unknown command "nope"');
	});
});

describe("render", () => {
	test("writes a WAV with defaults", async () => {
		const out = join(dir, "tone.wav");
		expect(await run(["render", fixture("tone.ts"), "-o", out])).toBe(0);
		const { buffer, bits } = decodeWav(readFileSync(out));
		expect(bits).toBe(24);
		expect(buffer.frames).toBe(9600);
		expect(logs[0]).toContain("wrote");
	});

	test("maps kebab-case flags to params and applies render options", async () => {
		const out = join(dir, "custom.wav");
		const code = await run([
			"render",
			fixture("tone.ts"),
			"--pitch",
			"880",
			"--decay-time",
			"50ms",
			"--duration",
			"0.5",
			"--bits",
			"16",
			"--sample-rate",
			"44100",
			"--out",
			out,
			"--json",
		]);
		expect(code).toBe(0);
		const summary = JSON.parse(logs[0]);
		expect(summary.params).toEqual({ pitch: 880, decayTime: 0.05 });
		const { buffer, bits } = decodeWav(readFileSync(out));
		expect(bits).toBe(16);
		expect(buffer.sampleRate).toBe(44100);
		expect(buffer.frames).toBe(22050);
	});

	test("explains bad params and unknown options", async () => {
		expect(
			await run(["render", fixture("tone.ts"), "--pitch", "20", "-o", join(dir, "x.wav")]),
		).toBe(1);
		expect(errors[0]).toContain("below the minimum");
		expect(await run(["render", fixture("tone.ts"), "--colour", "red"])).toBe(1);
		expect(errors[1]).toContain("--pitch, --decay-time");
		expect(await run(["render", fixture("tone.ts"), "--bits", "8"])).toBe(1);
	});

	test("handles layers, mute, layer gain and endless durations", async () => {
		const out = join(dir, "layers.wav");
		expect(await run(["render", fixture("layers.ts"), "-o", out])).toBe(1);
		expect(errors[0]).toContain("needs a duration");

		const args = ["render", fixture("layers.ts"), "-o", out, "--duration", "100ms", "--bits", "32"];
		expect(await run([...args, "--mute", "high", "--layer", "low=-6", "--no-limiter"])).toBe(0);
		expect(logs[0]).toContain("high (muted)");
		expect(decodeWav(readFileSync(out)).buffer.left[0]).toBeCloseTo(0.1 * 0.501, 3);

		expect(await run([...args, "--mute", "nope"])).toBe(1);
		expect(errors[1]).toContain('no layer "nope"');
	});

	test("renders seamless loops", async () => {
		const out = join(dir, "loop.wav");
		const args = ["render", fixture("layers.ts"), "-o", out, "--duration", "1", "--json"];
		expect(await run([...args, "--loop", "--crossfade", "200ms", "--preroll", "0"])).toBe(0);
		expect(JSON.parse(logs[0]).loop).toBe(true);
		expect(decodeWav(readFileSync(out)).buffer.frames).toBe(48000);
		expect(await run([...args, "--crossfade", "200ms"])).toBe(1);
		expect(errors[0]).toContain("only work with --loop");
	});

	test("defaults the output name to the sound name", async () => {
		const cwd = process.cwd();
		process.chdir(dir);
		try {
			expect(await run(["render", fixture("tone.ts")])).toBe(0);
			expect(existsSync(join(dir, "tone.wav"))).toBe(true);
		} finally {
			process.chdir(cwd);
		}
	});

	test("rejects files that aren't sounds", async () => {
		expect(await run(["render", fixture("not-a-sound.ts")])).toBe(1);
		expect(errors[0]).toContain("default export created with define()");
		expect(await run(["render", join(dir, "missing.ts")])).toBe(1);
		expect(errors[1]).toContain("no such file");
	});
});

describe("info", () => {
	test("lists params as flags, with layers", async () => {
		expect(await run(["info", fixture("tone.ts")])).toBe(0);
		expect(logs[0]).toContain("--pitch");
		expect(logs[0]).toContain("default 440 Hz (100 Hz to 4000 Hz) - how high");
		expect(logs[0]).toContain("--decay-time");
		expect(logs[0]).toContain("layers: main");
	});

	test("prints json for agents", async () => {
		expect(await run(["info", fixture("layers.ts"), "--json"])).toBe(0);
		const info = JSON.parse(logs[0]);
		expect(info.duration).toBe("endless");
		expect(info.layers).toEqual(["low", "high"]);
	});
});

describe("analysis", () => {
	test("measures rendered files, as text or json", async () => {
		const out = join(dir, "tone.wav");
		await run(["render", fixture("tone.ts"), "-o", out]);
		expect(await run(["analysis", out])).toBe(0);
		expect(logs[1]).toContain("loudness");
		expect(logs[1]).toContain("LUFS");
		expect(await run(["analysis", out, "--json"])).toBe(0);
		const result = JSON.parse(logs[2]);
		expect(result.peak).toBeLessThanOrEqual(-1 + 1e-3);
		expect(result.brightness).toBeCloseTo(440, -2);
	});

	test("fails clearly on missing or invalid files", async () => {
		expect(await run(["analysis", join(dir, "missing.wav")])).toBe(1);
		expect(errors[0]).toContain("could not read");
		expect(await run(["analysis", fixture("tone.ts")])).toBe(1);
		expect(errors[1]).toContain("not a WAV");
	});
});

describe("parseArgs", () => {
	test("handles values, equals, flags, negatives and repeats", () => {
		const args = parseArgs([
			"a.ts",
			"--level",
			"-6",
			"--mute=x",
			"--mute",
			"y",
			"--json",
			"-o",
			"out.wav",
		]);
		expect(args.positionals).toEqual(["a.ts"]);
		expect(args.options.get("level")).toEqual(["-6"]);
		expect(args.options.get("mute")).toEqual(["x", "y"]);
		expect(args.options.get("out")).toEqual(["out.wav"]);
		expect(args.flags.has("json")).toBe(true);
	});

	test("rejects missing values", () => {
		expect(() => parseArgs(["--pitch"])).toThrow("needs a value");
		expect(() => parseArgs(["--pitch", "--json"])).toThrow("needs a value");
	});
});
