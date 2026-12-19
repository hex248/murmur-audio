const STEPS = [
	{
		title: "write",
		body: "TypeScript files represent sound. Typed params sit at the top, and the sound is built below from oscillators, noise, envelopes, filters, and effects.",
	},
	{
		title: "render",
		body: "The murmur CLI renders your .ts file to WAV. Each param can be controlled with a flag. You can render an endless soundscape at any length, and as a seamless loop.",
	},
	{
		title: "check",
		body: "Obviously, agents cannot hear things. That's why murmur can measure the sound and report back to the agent. Loudness, peak, brightness, decay, and warnings for clipping are all provided by murmur analysis.",
	},
];

const BLOCKS = [
	["sources", "sine, saw, square, triangle, noise colours, fm, custom()"],
	["shaping", "perc, adsr, envelopes, sweeps, lfos, drift"],
	["effects", "filters, delay, reverb, saturation, pan, granular"],
	["physical", "plucked strings; struck wood, metal, glass, stone, skin"],
	["soundscapes", "scatter, named layers, seamless loops"],
	["output", "48 kHz stereo WAV, 16 or 24-bit or 32-bit float"],
];

const CLI = `murmur render ding.ts --pitch 660 -o low.wav
murmur render rain.ts --duration 30 --loop
murmur info rain.ts
murmur analysis low.wav --json`;

export function Sections() {
	return (
		<>
			<section id="how" className="border-t border-lime-soft px-5 py-16">
				<h2 className="text-[11px] uppercase tracking-[0.25em] text-lime/70 mb-8">how it works</h2>
				<div className="grid md:grid-cols-3 gap-px bg-lime-soft border border-lime-soft">
					{STEPS.map((step, i) => (
						<div key={step.title} className="bg-ink p-6">
							<div className="text-5xl font-bold text-lime">0{i + 1}</div>
							<h3 className="text-xl text-paper mt-4 mb-2">{step.title}</h3>
							<p className="text-sm text-dim leading-relaxed">{step.body}</p>
						</div>
					))}
				</div>
			</section>

			<section className="border-t border-lime-soft px-5 py-16 grid lg:grid-cols-2 gap-12">
				<div className="min-w-0">
					<h2 className="text-[11px] uppercase tracking-[0.25em] text-lime/70 mb-8">
						building blocks
					</h2>
					<dl className="divide-y divide-lime-soft border-y border-lime-soft">
						{BLOCKS.map(([name, items]) => (
							<div key={name} className="flex gap-4 sm:gap-6 py-3 text-sm">
								<dt className="w-24 sm:w-28 shrink-0 text-lime">{name}</dt>
								<dd className="text-dim">{items}</dd>
							</div>
						))}
					</dl>
				</div>
				<div className="min-w-0">
					<h2 className="text-[11px] uppercase tracking-[0.25em] text-lime/70 mb-8">
						from the terminal
					</h2>
					<pre className="border border-lime-soft p-5 text-sm leading-7 overflow-x-auto">
						{CLI.split("\n").map((line) => (
							<div key={line}>
								<span className="text-lime">$ </span>
								{line}
							</div>
						))}
					</pre>
					<p className="text-sm text-dim mt-5 leading-relaxed">
						Runs on Bun and Node 22.18+. Point an agent at{" "}
						<code className="text-lime">node_modules/murmur-audio/llms.txt</code> and it can write
						sounds on its own.
					</p>
				</div>
			</section>

			<footer className="border-t border-lime-soft px-5 py-10 flex flex-wrap items-center justify-between gap-6 text-xs text-dim">
				<p>Created entirely with Claude Opus 5.5 and not reviewed by a human.</p>
				<div className="flex gap-5 uppercase tracking-[0.2em]">
					<a
						className="hover:text-lime transition-colors"
						href="https://github.com/hex248/murmur-audio"
					>
						github
					</a>
					<a
						className="hover:text-lime transition-colors"
						href="https://www.npmjs.com/package/murmur-audio"
					>
						npm
					</a>
					<span>mit</span>
				</div>
			</footer>
		</>
	);
}
