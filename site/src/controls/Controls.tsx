import type { ParamControl } from "../audio/protocol.ts";
import { formatValue, readParamFromCode, sliderRange } from "../code/params.ts";
import { sounds } from "../sounds.ts";
import type { Engine } from "../useEngine.ts";

function Label({ children }: { children: React.ReactNode }) {
	return <h2 className="text-[11px] uppercase tracking-[0.25em] text-lime/70 mb-3">{children}</h2>;
}

function Slider({ param, onChange }: { param: ParamControl; onChange: (value: number) => void }) {
	const range = sliderRange(param);
	// frequencies move on a log scale so low and high notes get equal room
	const toSlider = (v: number) =>
		range.log
			? Math.log(v / range.min) / Math.log(range.max / range.min)
			: (v - range.min) / (range.max - range.min);
	const fromSlider = (s: number) =>
		range.log ? range.min * (range.max / range.min) ** s : range.min + s * (range.max - range.min);
	const position = Math.min(1, Math.max(0, toSlider(param.value)));
	const steps = param.kind === "seed" ? range.max - range.min : 1000;

	return (
		<label className="block group">
			<div className="flex justify-between items-baseline text-xs mb-1">
				<span className="text-paper group-hover:text-lime transition-colors">{param.name}</span>
				<span className="text-lime tabular-nums">{formatValue(param.kind, param.value)}</span>
			</div>
			<input
				type="range"
				min={0}
				max={steps}
				step={1}
				value={Math.round(position * steps)}
				style={{ "--fill": `${position * 100}%` } as React.CSSProperties}
				onChange={(event) => {
					const s = Number(event.target.value) / steps;
					const value = param.kind === "seed" ? Math.round(range.min + s * steps) : fromSlider(s);
					onChange(value);
				}}
				aria-label={param.description ? `${param.name}: ${param.description}` : param.name}
			/>
			{param.description ? (
				<p className="text-[11px] text-dim mt-0.5 leading-snug">{param.description}</p>
			) : null}
		</label>
	);
}

export function Controls({ engine }: { engine: Engine }) {
	const { summary, sound, code } = engine;
	// kinds and ranges come from the last render; values come from the code, so they move at once
	const live = (summary?.params ?? []).map((p) => ({
		...p,
		value: readParamFromCode(code, p.name) ?? p.value,
	}));
	const params = live.filter((p) => p.kind !== "seed");
	const seed = live.find((p) => p.kind === "seed");

	return (
		<div className="flex flex-col gap-8">
			<section>
				<Label>sounds</Label>
				<div className="grid grid-cols-2 gap-1.5">
					{sounds.map((entry) => {
						const active = entry.id === sound.id;
						return (
							<button
								type="button"
								key={entry.id}
								onClick={() => engine.choose(entry)}
								className={`text-left px-2.5 py-2 text-xs border transition-colors ${
									active
										? "bg-lime text-ink border-lime"
										: "border-lime-soft text-paper hover:border-lime hover:text-lime"
								}`}
							>
								<span className="block font-medium">{entry.id}</span>
								<span className={`block text-[10px] ${active ? "text-ink/70" : "text-dim"}`}>
									{entry.group}
								</span>
							</button>
						);
					})}
				</div>
			</section>

			<section>
				<Label>params</Label>
				<div className="flex flex-col gap-4">
					{params.length === 0 ? (
						<p className="text-xs text-dim">this sound has no params</p>
					) : null}
					{params.map((param) => (
						<Slider
							key={param.name}
							param={param}
							onChange={(value) => engine.setParam(param.name, value)}
						/>
					))}
				</div>
			</section>

			{summary && summary.layers.length > 1 ? (
				<section>
					<Label>layers</Label>
					<div className="flex flex-wrap gap-1.5">
						{summary.layers.map((layer) => {
							const on = !engine.mute.includes(layer);
							return (
								<button
									type="button"
									key={layer}
									aria-pressed={on}
									onClick={() => engine.toggleLayer(layer)}
									className={`px-2.5 py-1.5 text-xs border transition-colors ${
										on ? "border-lime text-lime" : "border-[#333] text-dim line-through"
									}`}
								>
									{layer}
								</button>
							);
						})}
					</div>
				</section>
			) : null}

			<section>
				<Label>volume</Label>
				<label className="block">
					<div className="flex justify-between text-xs mb-1">
						<span>output</span>
						<span className="text-lime tabular-nums">{Math.round(engine.volume * 100)}%</span>
					</div>
					<input
						type="range"
						min={0}
						max={100}
						value={Math.round(engine.volume * 100)}
						style={{ "--fill": `${engine.volume * 100}%` } as React.CSSProperties}
						onChange={(event) => engine.setVolume(Number(event.target.value) / 100)}
						aria-label="volume"
					/>
				</label>
			</section>

			{seed ? (
				<section>
					<Label>take</Label>
					<div className="flex items-center gap-3">
						<button
							type="button"
							onClick={() => engine.setParam(seed.name, Math.floor(Math.random() * 1000))}
							className="px-3 py-1.5 text-xs border border-lime text-lime hover:bg-lime hover:text-ink transition-colors"
						>
							new take
						</button>
						<span className="text-xs text-dim tabular-nums">seed {seed.value}</span>
					</div>
				</section>
			) : null}
		</div>
	);
}
