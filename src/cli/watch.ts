import { type ChildProcess, spawn } from "node:child_process";
import { type FSWatcher, watch } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ParsedArgs } from "./args.ts";
import type { RenderSummary } from "./render.ts";

// the cli entry sits next to this folder, as cli.ts in source and cli.js when built
const CLI_ENTRY = fileURLToPath(
	new URL(import.meta.url.endsWith(".ts") ? "../cli.ts" : "../cli.js", import.meta.url),
);

const DEBOUNCE_MS = 150;

export interface WatchOptions {
	file: string;
	args: ParsedArgs;
	/** shell command run after each render; {file} is replaced with the WAV path */
	exec?: string;
	log?: (message: string) => void;
	error?: (message: string) => void;
}

export interface WatchHandle {
	close(): void;
}

/** Rebuild render arguments without the watch options, for the child process. */
export function renderArgv(file: string, args: ParsedArgs): string[] {
	const argv = ["render", file];
	for (const [name, values] of args.options) {
		if (name === "exec") continue;
		for (const value of values) argv.push(`--${name}=${value}`);
	}
	for (const flag of args.flags) {
		if (flag !== "watch" && flag !== "json") argv.push(`--${flag}`);
	}
	argv.push("--json");
	return argv;
}

/** Quote a path for the platform's shell. */
function quote(path: string): string {
	if (process.platform === "win32") return `"${path.replace(/"/g, '""')}"`;
	return `'${path.replace(/'/g, "'\\''")}'`;
}

export function execCommand(template: string, file: string): string {
	return template.includes("{file}")
		? template.replaceAll("{file}", quote(file))
		: `${template} ${quote(file)}`;
}

/**
 * Re-render whenever anything in the sound's folder changes. Each render runs
 * in a fresh process, so edits to imported modules are picked up too.
 */
export function watchSound(options: WatchOptions): WatchHandle {
	const log = options.log ?? console.log;
	const error = options.error ?? console.error;
	const file = resolve(options.file);
	const folder = dirname(file);
	const argv = renderArgv(file, options.args);

	let timer: ReturnType<typeof setTimeout> | undefined;
	let rendering: ChildProcess | undefined;
	let player: ChildProcess | undefined;
	let pending = false;
	let closed = false;
	let lastOutput: string | undefined;

	const play = (output: string) => {
		if (options.exec === undefined) return;
		player?.kill();
		player = spawn(execCommand(options.exec, output), { shell: true, stdio: "inherit" });
		player.on("error", (cause) => error(`murmur: could not run --exec: ${cause.message}`));
	};

	const renderOnce = () => {
		if (closed) return;
		if (rendering) {
			pending = true;
			return;
		}
		let stdout = "";
		let stderr = "";
		const child = spawn(process.execPath, [...process.execArgv, CLI_ENTRY, ...argv], {
			stdio: ["ignore", "pipe", "pipe"],
		});
		rendering = child;
		child.stdout?.on("data", (chunk) => {
			stdout += chunk;
		});
		child.stderr?.on("data", (chunk) => {
			stderr += chunk;
		});
		child.on("close", (code) => {
			rendering = undefined;
			if (closed) return;
			if (code === 0) {
				const summary = JSON.parse(stdout) as RenderSummary;
				lastOutput = resolve(summary.file);
				log(`rendered ${summary.file} (${summary.duration.toFixed(2)} s)`);
				play(lastOutput);
			} else {
				error(stderr.trim() || `murmur: render failed with code ${code}`);
			}
			if (pending) {
				pending = false;
				renderOnce();
			}
		});
	};

	const watcher: FSWatcher = watch(folder, { recursive: true }, (_event, changed) => {
		const name = changed ? basename(changed.toString()) : "";
		// our own output, and other audio files, shouldn't trigger a render
		if (
			name.endsWith(".wav") ||
			(lastOutput && resolve(folder, changed?.toString() ?? "") === lastOutput)
		) {
			return;
		}
		clearTimeout(timer);
		timer = setTimeout(renderOnce, DEBOUNCE_MS);
	});

	log(`watching ${options.file} (ctrl+c to stop)`);
	renderOnce();

	return {
		close() {
			closed = true;
			clearTimeout(timer);
			watcher.close();
			rendering?.kill();
			player?.kill();
		},
	};
}

/** Watch until interrupted. */
export function watchUntilInterrupted(options: WatchOptions): Promise<number> {
	return new Promise((resolveExit) => {
		const handle = watchSound(options);
		const stop = () => {
			handle.close();
			resolveExit(0);
		};
		process.once("SIGINT", stop);
		process.once("SIGTERM", stop);
	});
}
