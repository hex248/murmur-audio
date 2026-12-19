// renders every example to examples/out and prints its analysis.
// run with `bun run examples`, which builds the package first
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";

const root = join(import.meta.dirname, "..");
const cli = join(root, "dist", "cli.js");
const examples = join(root, "examples");
const out = join(examples, "out");
mkdirSync(out, { recursive: true });

const run = (args: string[]) => {
	const result = spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
	if (result.status !== 0) {
		console.error(result.stderr.trim());
		process.exit(1);
	}
	return result.stdout.trim();
};

for (const file of readdirSync(examples)
	.filter((f) => f.endsWith(".ts"))
	.sort()) {
	const name = basename(file, ".ts");
	const wav = join(out, `${name}.wav`);
	// endless sounds need a length
	const endless = JSON.parse(run(["info", join(examples, file), "--json"])).duration === "endless";
	run(["render", join(examples, file), "-o", wav, ...(endless ? ["--duration", "20"] : [])]);
	console.log(`${run(["analysis", wav])}\n`);
}
