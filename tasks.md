# Tasks

Version 1 of murmur. See `murmur.html` for decisions and API shape. Each task ends with a commit.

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
11. [ ] **CLI `render` and `info`**: load a `.ts` sound, map params to flags, `--duration`, `--mute`, `--bits`, `--seed`, `--no-limiter`, `-o`.
12. [ ] **CLI watch mode**: `--watch` re-renders on save and runs the user's `--exec` command with `{file}`.
13. [ ] **CLI `analysis`**: peak, loudness (LUFS), clipping, silence, brightness (spectral centroid) and decay time for a WAV.
14. [ ] **Examples**: ambient rain, ding, explosion, gunshot, water droplet. Render each and check with `analysis`.
15. [ ] **Docs**: `llms.txt`, README usage, verify Node 22.18+ and Bun both run the CLI.
