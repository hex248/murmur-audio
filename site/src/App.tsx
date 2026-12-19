import { useEffect, useState } from "react";
import { Editor } from "./code/Editor.tsx";
import { Controls } from "./controls/Controls.tsx";
import { Sections } from "./Sections.tsx";
import { Stage } from "./scene/Stage.tsx";
import { useEngine } from "./useEngine.ts";

const INSTALL = "bun add -d murmur-audio";

function Readout({ label, value }: { label: string; value: string }) {
	return (
		<div>
			<div className="text-[10px] uppercase tracking-[0.2em] text-dim">{label}</div>
			<div className="text-sm text-lime tabular-nums whitespace-nowrap">{value}</div>
		</div>
	);
}

function CopyCode({ code }: { code: string }) {
	const [copied, setCopied] = useState(false);
	return (
		<button
			type="button"
			onClick={async () => {
				await navigator.clipboard.writeText(code);
				setCopied(true);
				setTimeout(() => setCopied(false), 1400);
			}}
			className="text-dim hover:text-lime uppercase tracking-[0.2em] transition-colors"
		>
			{copied ? "copied" : "copy"}
		</button>
	);
}

function Install() {
	const [copied, setCopied] = useState(false);
	return (
		<button
			type="button"
			onClick={async () => {
				await navigator.clipboard.writeText(INSTALL);
				setCopied(true);
				setTimeout(() => setCopied(false), 1400);
			}}
			className="group flex items-center gap-2 text-xs border border-lime-soft px-3 py-1.5 hover:border-lime transition-colors"
		>
			<span className="text-lime">$</span>
			<span>{INSTALL}</span>
			<span className="text-dim group-hover:text-lime w-12 text-right">
				{copied ? "copied" : "copy"}
			</span>
		</button>
	);
}

export function App() {
	const engine = useEngine();
	const { measurements, summary } = engine;

	// space plays or stops, unless someone is typing in the editor
	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			const target = event.target as HTMLElement;
			if (event.code !== "Space" || target.closest(".cm-editor, input, button")) return;
			event.preventDefault();
			if (engine.playing) engine.stop();
			else engine.play();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [engine]);

	const loudness = measurements?.loudness;
	const duration = summary
		? summary.duration === null
			? "endless"
			: `${summary.duration.toFixed(2)} s`
		: "…";

	return (
		<div className="min-h-screen">
			<div className="grain" aria-hidden="true" />

			<header className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-b border-lime-soft">
				<a href="#top" className="flex items-center gap-3">
					<img src="/icon-192.png" alt="" className="w-9 h-9" />
					<span className="text-2xl font-bold tracking-tight text-lime">murmur</span>
				</a>
				<nav className="flex flex-wrap items-center gap-5 text-xs uppercase tracking-[0.2em]">
					<a className="text-dim hover:text-lime transition-colors" href="#how">
						how it works
					</a>
					<a
						className="text-dim hover:text-lime transition-colors"
						href="https://github.com/hex248/murmur-audio"
					>
						github
					</a>
					<a
						className="text-dim hover:text-lime transition-colors"
						href="https://www.npmjs.com/package/murmur-audio"
					>
						npm
					</a>
					<Install />
				</nav>
			</header>

			<main
				id="top"
				className="grid lg:grid-cols-[300px_minmax(0,1fr)_minmax(0,1.05fr)] lg:h-[calc(100vh-69px)]"
			>
				<aside className="order-2 lg:order-1 border-r border-lime-soft p-5 overflow-y-auto">
					<Controls engine={engine} />
				</aside>

				<section className="order-1 lg:order-2 relative flex flex-col border-r border-lime-soft min-h-[460px]">
					<div className="px-5 pt-5">
						<p className="text-[11px] uppercase tracking-[0.25em] text-lime/70">now playing</p>
						<h1 className="text-4xl font-bold text-lime mt-1">{engine.sound.id}</h1>
						<p className="text-sm text-dim mt-1 max-w-md">{summary?.description ?? " "}</p>
					</div>

					<div className="relative flex-1 min-h-[300px]">
						<Stage engine={engine} />
					</div>

					<div className="px-5 pb-5 flex flex-wrap items-end justify-between gap-5">
						<div className="flex items-center gap-3">
							<button
								type="button"
								onClick={() => (engine.playing ? engine.stop() : engine.play())}
								className="min-w-36 px-6 py-3 bg-lime text-ink font-bold text-sm uppercase tracking-[0.3em] hover:bg-paper transition-colors"
							>
								{engine.playing ? "stop" : "play"}
							</button>
							<button
								type="button"
								onClick={engine.download}
								disabled={!summary}
								className="px-4 py-3 border border-lime-soft text-xs uppercase tracking-[0.2em] text-paper hover:border-lime hover:text-lime disabled:opacity-30 transition-colors"
							>
								.wav
							</button>
							<span className="hidden xl:inline text-[11px] text-dim">space to play</span>
						</div>
						<div className="flex flex-wrap gap-x-6 gap-y-3">
							<Readout label="length" value={duration} />
							<Readout
								label="loudness"
								value={loudness == null ? "…" : `${loudness.toFixed(1)} LUFS`}
							/>
							<Readout
								label="brightness"
								value={measurements?.brightness ? `${Math.round(measurements.brightness)} Hz` : "…"}
							/>
							<Readout
								label="render"
								value={engine.renderMs == null ? "…" : `${Math.round(engine.renderMs)} ms`}
							/>
						</div>
					</div>
				</section>

				<section className="order-3 flex flex-col min-h-[520px]">
					<div className="flex items-center justify-between px-5 py-3 border-b border-lime-soft text-xs">
						<div className="flex items-center gap-3">
							<span className="text-lime">{engine.sound.file}</span>
							{engine.rendering ? <span className="text-dim">rendering…</span> : null}
							{engine.edited ? <span className="text-dim">edited</span> : null}
						</div>
						<div className="flex items-center gap-4">
							<CopyCode code={engine.code} />
							<button
								type="button"
								onClick={engine.reset}
								disabled={!engine.edited}
								className="text-dim hover:text-lime disabled:opacity-30 disabled:hover:text-dim uppercase tracking-[0.2em] transition-colors"
							>
								reset
							</button>
						</div>
					</div>
					{engine.error ? (
						<div
							role="alert"
							className="px-5 py-2 text-xs bg-red/15 text-red border-b border-red/40"
						>
							{engine.error}
						</div>
					) : null}
					<div className="flex-1 min-h-0 overflow-auto">
						<Editor value={engine.code} onChange={engine.edit} />
					</div>
				</section>
			</main>

			<Sections />
		</div>
	);
}
