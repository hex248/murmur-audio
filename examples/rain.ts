import {
	bandpass,
	brown,
	db,
	define,
	drift,
	highpass,
	hz,
	lowpass,
	ms,
	noise,
	param,
	perc,
	perMinute,
	pink,
	type ScatterEvent,
	scatter,
	seconds,
	sine,
	sweep,
} from "murmur-audio";

// steady rain: a soft wash, thousands of tiny ticks, occasional nearby plinks and a distant rumble.
// nothing loops: every layer drifts or is scattered at random
export default define({
	name: "rain",
	description: "Endless ambient rain. Render with --duration.",
	duration: "endless",
	params: {
		seed: param.seed(),
		intensity: param.amount(0.5, { description: "from a light shower to a downpour" }),
		closeness: param.amount(0.4, { description: "how many drops land nearby" }),
	},

	render: ({ intensity, closeness }) => {
		const wash = pink({ stereo: true })
			.through(highpass(hz(400)))
			.through(lowpass(drift(hz(3000), hz(7000), { period: seconds(9) })))
			.gain(db(-15 + intensity * 8));

		const tick = (event: ScatterEvent) =>
			noise()
				.through(bandpass(hz(event.random.range(2500, 9000)), { resonance: 1.5 }))
				.shape(perc({ attack: ms(0.3), decay: ms(event.random.range(3, 12)) }));

		const ticks = scatter(tick, {
			rate: perMinute(1200 + intensity * 4800),
			vary: { gain: 0.9, pan: 1 },
			length: ms(40),
			maxVoices: 64,
		}).gain(db(-8 + intensity * 4));

		const plink = (event: ScatterEvent) => {
			const start = hz(event.random.range(900, 2200) * event.pitch);
			return sine(sweep(start, start.times(1.8), ms(25))).shape(
				perc({ attack: ms(1), decay: ms(50) }),
			);
		};

		const plinks = scatter(plink, {
			rate: perMinute(10 + closeness * 80),
			vary: { pitch: 0.2, gain: 0.7, pan: 0.8 },
			length: ms(200),
		}).gain(db(-17 + closeness * 6));

		const rumble = brown({ stereo: true })
			.through(lowpass(drift(hz(120), hz(260), { period: seconds(14) })))
			.gain(db(-23 + intensity * 6));

		return { wash, ticks, plinks, rumble };
	},
});
