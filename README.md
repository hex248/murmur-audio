> This tool was created entirely with Claude Opus 5.5 and has not been reviewed by a human.

<img src="brand/icons/icon-256.png" alt="murmur icon" width="128">

# murmur

Synthesise sound effects and soundscapes from TypeScript files. Built for agents, easy for humans to tweak.

A sound is a `.ts` file. Its params sit at the top, typed and ranged. How it's built sits below, as a chain of oscillators, noise, envelopes, filters and effects. murmur renders it to a WAV. Everything is generated from scratch: no samples, no AI models.

```ts
// ding.ts
import { define, param, sine, mix, perc, reverb, ms, db } from "murmur-audio";

export default define({
	name: "ding",
	duration: ms(1600),
	params: {
		pitch: param.hz(1046, { min: 200, max: 4000 }),
		decay: param.seconds(1.2),
	},

	render: ({ pitch, decay }) =>
		mix(
			sine(pitch).shape(perc({ decay })),
			sine(pitch.times(2.76))
				.shape(perc({ decay: decay.times(0.4) }))
				.gain(0.2),
		)
			.gain(db(-6))
			.through(reverb({ size: 0.3, mix: 0.2 })),
});
```

```sh
murmur render ding.ts                  # writes ding.wav
murmur render ding.ts --pitch 660 --decay 500ms -o low.wav
murmur info ding.ts                    # params, defaults, ranges and layers
murmur analysis ding.wav               # loudness, peak, brightness, decay, warnings
```

## Install

```sh
bun add -d murmur-audio     # or: npm install -D murmur-audio
```

Requires Bun, or Node 22.18 or later (Node runs `.ts` sound files directly).

## Features

- **Sources:** sine, saw, square, triangle (band-limited), white, pink and brown noise, two-operator FM, and `custom()` for writing a signal one sample at a time.
- **Physical models:** plucked strings, and struck wood, metal, glass, stone and drum skins from modal synthesis.
- **Shaping:** `perc`, `adsr` and breakpoint envelopes, sweeps, LFOs, and `drift` for smooth random movement.
- **Effects:** lowpass, highpass, bandpass and notch filters, delay, reverb, saturation, panning and granular synthesis. Any parameter can be fixed or driven by another signal.
- **Soundscapes:** `scatter` plays events at random moments with per-event variation. Named layers can be muted or rebalanced from the CLI. Endless sounds render to any length, or as seamless loops with `--loop`.
- **Typed units:** `hz()`, `ms()`, `seconds()`, `db()` and `perMinute()`, so a frequency can't end up where a duration belongs.
- **Reproducible:** the same seed always renders the same file.
- **Safe output:** a lookahead limiter keeps peaks at -1 dBFS unless you turn it off.
- **WAV output:** stereo, 48 kHz, 16-bit, 24-bit or 32-bit float.

## Rendering

```sh
murmur render rain.ts --duration 60 --intensity 0.8 --mute plinks --layer rumble=-6 -o storm.wav
murmur render wind-chimes.ts --duration 30 --loop      # seamless loop for a game or app
```

Every param in a sound becomes a flag. camelCase names become kebab-case, so `dripRate` is `--drip-rate`. Values accept units, e.g. `1.2khz`, `800ms`, `-6db`, `0.5/s`. Run `murmur render --help` for every option.

### Listening while you edit

murmur only writes files. It never plays audio itself. To hear changes as you save, give it your own player:

```sh
murmur render ding.ts --watch --exec "pw-play {file}"   # Linux (PipeWire)
murmur render ding.ts --watch --exec "afplay {file}"    # macOS
```

## Checking a sound without hearing it

`murmur analysis` measures a WAV and flags common problems. Agents use it to check their work. Humans use it to compare takes.

```
ding.wav
  duration    1.60 s (48 kHz, 24-bit, stereo)
  peak        -5.4 dBFS at 0.00 s
  loudness    -17.7 LUFS
  brightness  1083 Hz spectral centroid
  decay       -20 dB 0.59 s, -40 dB 1.11 s, -60 dB 1.43 s
  ...
```

Add `--json` for machine-readable output.

## For agents

The package ships [`llms.txt`](./llms.txt), a complete guide to writing sounds: file anatomy, every building block, the CLI, how to read analysis, and sound design notes. Point your agent at `node_modules/murmur-audio/llms.txt`.

## Examples

[`examples/`](./examples) has a ding, a water droplet, a gunshot, a layered explosion, an endless rain soundscape, wind chimes and a granular shimmer. Render them all with `bun run examples`.

## Development

```sh
bun install
bun test             # tests
bun run typecheck    # tsc
bun run check        # biome
bun run build        # compile to dist/
bun run murmur ...   # run the cli from source
bun run site         # the website, with live examples (install with: cd site && bun install)
```

## Licence

MIT
