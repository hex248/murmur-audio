import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "./args.ts";
import { execCommand, renderArgv, type WatchHandle, watchSound } from "./watch.ts";

const INDEX = join(import.meta.dir, "..", "index.ts");

const soundSource = (
	pitch: number,
) => `import { define, hz, ms, sine } from ${JSON.stringify(INDEX)};
export default define({ name: "w", duration: ms(50), render: () => sine(hz(${pitch})) });
`;

async function waitFor(check: () => boolean, timeoutMs = 10000): Promise<void> {
	const start = Date.now();
	while (!check()) {
		if (Date.now() - start > timeoutMs) throw new Error("timed out waiting");
		await new Promise((resolve) => setTimeout(resolve, 50));
	}
}

let handle: WatchHandle | undefined;
let dir: string | undefined;

afterEach(() => {
	handle?.close();
	if (dir) rmSync(dir, { recursive: true, force: true });
	handle = undefined;
	dir = undefined;
});

describe("watch", () => {
	test("renders on start and again on every change, running --exec each time", async () => {
		dir = mkdtempSync(join(tmpdir(), "murmur-watch-"));
		const sound = join(dir, "sound.ts");
		const out = join(dir, "out.wav");
		const played = join(dir, "played.txt");
		writeFileSync(sound, soundSource(440));

		const logs: string[] = [];
		const errors: string[] = [];
		handle = watchSound({
			file: sound,
			args: parseArgs(["-o", out]),
			exec: `echo {file} >> ${JSON.stringify(played)}`,
			log: (m) => logs.push(m),
			error: (m) => errors.push(m),
		});

		const plays = () =>
			existsSync(played) ? readFileSync(played, "utf8").trim().split("\n").length : 0;
		await waitFor(() => plays() === 1);
		expect(readFileSync(played, "utf8").trim()).toBe(out);

		writeFileSync(sound, soundSource(880));
		await waitFor(() => plays() === 2);

		// a broken edit is reported and watching continues
		writeFileSync(sound, "export default 1;");
		await waitFor(() => errors.length === 1);
		expect(errors[0]).toContain("define()");

		writeFileSync(sound, soundSource(660));
		await waitFor(() => plays() === 3);
		expect(logs.filter((l) => l.startsWith("rendered"))).toHaveLength(3);
	}, 30000);
});

describe("helpers", () => {
	test("rebuilds render arguments without watch options", () => {
		const args = parseArgs([
			"--pitch",
			"440",
			"--watch",
			"--exec",
			"play",
			"--no-limiter",
			"--json",
		]);
		expect(renderArgv("a.ts", args)).toEqual([
			"render",
			"a.ts",
			"--pitch=440",
			"--no-limiter",
			"--json",
		]);
	});

	test("substitutes or appends the quoted file", () => {
		if (process.platform === "win32") return;
		expect(execCommand("pw-play {file}", "/tmp/a b.wav")).toBe("pw-play '/tmp/a b.wav'");
		expect(execCommand("afplay", "/tmp/it's.wav")).toBe("afplay '/tmp/it'\\''s.wav'");
	});
});
