import { describe, expect, test } from "bun:test";
import { mix, type Signal, type SignalUnit } from "../graph.ts";
import { adsr, perc } from "../signals/modulation.ts";
import { custom, sine } from "../signals/sources.ts";
import { hz, ms } from "../units.ts";
import { render } from "./engine.ts";

const values = (signal: Signal<SignalUnit>, duration = ms(10)) =>
	Array.from(
		render(signal as unknown as Signal<"audio">, { duration, sampleRate: 1000, limiter: false })
			.left,
	);

describe("starting later", () => {
	test(".at() delays a signal from its own beginning", () => {
		const counter = custom((ctx) => ctx.frame + 1);
		expect(values(counter.at(ms(3)))).toEqual([0, 0, 0, 1, 2, 3, 4, 5, 6, 7]);
	});

	test("notes can be placed in sequence", () => {
		const note = (start: number) =>
			sine(hz(250))
				.shape(perc({ decay: ms(2), attack: ms(1) }))
				.at(ms(start));
		const out = values(mix(note(0), note(5)), ms(10));
		expect(Math.abs(out[1])).toBeGreaterThan(0);
		expect(out[4]).toBe(0);
		expect(Math.abs(out[6])).toBeGreaterThan(0);
	});

	test("perc and adsr take a start time", () => {
		const late = values(perc({ start: ms(4), attack: ms(2), decay: ms(100) }));
		expect(late.slice(0, 5)).toEqual([0, 0, 0, 0, 0]);
		expect(late[6]).toBeCloseTo(1);
		const held = values(
			adsr({
				start: ms(5),
				attack: ms(1),
				decay: ms(1),
				sustain: 0.5,
				hold: ms(4),
				release: ms(10),
			}),
			ms(20),
		);
		expect(held[4]).toBe(0);
		expect(held[6]).toBeCloseTo(1);
		expect(held[8]).toBeCloseTo(0.5);
		expect(held[9]).toBeCloseTo(0.5);
		expect(held[12]).toBeLessThan(0.5);
	});
});
