# Tasks

Work on murmur. See `murmur.html` for decisions and API shape. Each task ends with a commit.

1. [x] **Project setup**: git repo, `package.json` (`murmur-audio`, MIT, `bin: murmur`), TypeScript config, Biome, `bun test`, source layout, licence file.
2. [x] **Units**: `hz()`, `ms()`, `seconds()`, `db()` as typed values with in-unit arithmetic (`times`, `plus`), conversions, tests.
3. [x] **Graph core**: signal node type, stereo frames, `.through()`, `.gain()`, `.shape()`, `mix()`, render context (sample rate, seeded RNG, time), separation of graph description from engine.
4. [x] **Offline engine**: render a graph to stereo 32-bit float buffers in blocks, master safety limiter (on by default).
5. [x] **WAV writer**: 16-bit, 24-bit and 32-bit float stereo output, tests against known headers.
6. [x] **Sources**: sine, saw, square, triangle (band-limited), white, pink and brown noise, `custom()` escape hatch.
7. [x] **Envelopes and modulation**: `perc`, ADSR, breakpoint envelopes, `drift`, LFOs, parameters that accept signals.
8. [x] **Filters and effects**: lowpass, highpass, bandpass, notch (state-variable), pan, delay, reverb (FDN), FM, saturation.
9. [x] **`define()` and params**: typed params (`param.hz`, `param.seconds`, `param.amount`, `param.seed`, `param.perMinute`), defaults, ranges, validation, named layers, endless duration.
10. [x] **`scatter`**: randomised event scheduling with rate and per-event variation.
11. [x] **CLI `render` and `info`**: load a `.ts` sound, map params to flags, `--duration`, `--mute`, `--bits`, `--seed`, `--no-limiter`, `-o`.
12. [x] **CLI watch mode**: `--watch` re-renders on save and runs the user's `--exec` command with `{file}`.
13. [x] **CLI `analysis`**: peak, loudness (LUFS), clipping, silence, brightness (spectral centroid) and decay time for a WAV.
14. [x] **Examples**: ambient rain, ding, explosion, gunshot, water droplet. Render each and check with `analysis`.
15. [x] **Docs**: `llms.txt`, README usage, verify Node 22.18+ and Bun both run the CLI.

## Version 1 fixes

16. [x] **Cleaner `info` ranges**: only show ranges the sound declares, not the implicit non-negative minimum for frequencies, durations and rates.
17. [x] **Param-driven durations**: `duration` can be a function of params, so changing e.g. a reverb tail doesn't need `--duration`. Update examples to use it.
18. [x] **Click-free scatter voices**: fade events out at their length cut and when the voice limit steals the oldest.

## Version 2

19. [x] **`--loop`**: render seamless loops with a pre-roll and an equal-power crossfade at the seam.
20. [x] **Granular synthesis**: a `granular()` effect that plays overlapping windowed grains from its input, with size, density, position, scatter, pitch and stereo spread.
21. [x] **Plucked strings**: `pluck()` using extended Karplus-Strong with tuning, brightness and decay.
22. [x] **Impact models**: `impulse()`, a modal `resonate()` effect, and `strike()` with wood, metal, glass, stone and membrane materials.
23. [x] **Docs and examples**: document the new features in `llms.txt` and the README, and add examples that use them.

## Feedback from the murmur-sfx agent

24. [x] **Brightness on short hits**: pad the start of the audio before measuring the spectral centroid, so sounds that start with a hit (and files under 43 ms) aren't under-read.
25. [x] **Starting later**: a `start` option for `perc()` and `adsr()`, and a way to shift any signal later in time, so multi-note sounds don't need `custom()` workarounds.
26. [x] **Explain decay and silence in `llms.txt`**: decay is measured on 10 ms windows relative to the loudest window and is null unless the file runs past the crossing; trailing silence uses a fixed -60 dBFS threshold, so the two can disagree.
27. [x] **Square width and DC offset**: a moving pulse width creates a DC offset. Fix it in the oscillator or document the highpass fix.

## Website

28. [x] **Lime logo**: re-render the icons in #B6FF3B.
29. [x] **Monster drafts**: model three or four goofy lime monsters in Blender (baku) and pick one.
30. [x] **Browser-safe library**: remove the disk read from the package entry so murmur runs in a browser.
31. [x] **Site scaffold**: `site/` with Vite, React, TypeScript, Tailwind and Geist Mono; black, lime and noise.
32. [x] **Live audio**: compile editable sound code in the browser, render with murmur in a worker, play one-shots on demand and soundscapes as loops.
33. [x] **Controls and code**: sound list, controls generated from each sound's params, layer toggles, seed, and an editable highlighted code panel kept in sync.
34. [x] **Monster**: rig the chosen design with an open-mouth shape key, export a GLB, and drive the mouth from the audio level.
35. [x] **Rendering**: full-resolution three.js scene with the style guide's 3D materials and a single glow pass (no VHS or pixelation, by request).
36. [x] **Polish**: responsive layout, loading states, accessibility, and checks in a browser.
