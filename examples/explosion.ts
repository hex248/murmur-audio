import {
	bandpass,
	brown,
	db,
	define,
	envelope,
	hz,
	lowpass,
	ms,
	noise,
	param,
	perc,
	perSecond,
	reverb,
	type ScatterEvent,
	saturate,
	scatter,
	seconds,
	sine,
	sweep,
} from "murmur-audio";

// a layered explosion: an initial crack, a deep boom, a long rumble and falling debris
export default define({
	name: "explosion",
	description: "A large explosion with rumble and debris.",
	duration: ({ size }) => seconds(1.5 + size * 4.3),
	params: {
		seed: param.seed(1),
		size: param.amount(0.7, { description: "how big the blast is" }),
		debris: param.amount(0.5, { description: "how much falling debris" }),
	},

	render: ({ size, debris }) => {
		const length = seconds(1.5 + size * 2.5);

		const crack = noise()
			.through(lowpass(hz(6000)))
			.shape(perc({ attack: ms(0.5), decay: ms(60) }))
			.through(saturate({ drive: db(18) }))
			.gain(db(3));

		const boom = sine(sweep(hz(110), hz(28), ms(600)))
			.shape(perc({ attack: ms(3), decay: length.times(0.5) }))
			.through(saturate({ drive: db(9) }))
			.gain(db(-2));

		// the rumble darkens as it fades
		const closing = sweep(hz(2500), hz(150), length);
		const rumble = brown({ stereo: true })
			.through(lowpass(closing, { resonance: 0.9 }))
			.shape(perc({ attack: ms(20), decay: length }))
			.gain(db(6));

		const chunk = (event: ScatterEvent) =>
			noise()
				.through(bandpass(hz(event.random.range(300, 2500) * event.pitch), { resonance: 3 }))
				.shape(perc({ attack: ms(0.5), decay: ms(event.random.range(15, 60)) }));

		// debris keeps falling for a while, thinning out as it goes
		const fall = envelope(
			[
				[ms(0), 0],
				[ms(300), 1],
				[length.times(1.3), 0],
			],
			{ curve: "linear" },
		);
		const pieces = scatter(chunk, {
			rate: perSecond(25),
			vary: { pitch: 0.4, gain: 0.8, pan: 1 },
			length: ms(120),
		})
			.shape(fall)
			.gain(db(12).linear * debris);

		const space = reverb({ size: 0.95, decay: seconds(3.5), damping: 0.5, mix: 0.3 });
		return {
			crack: crack.through(space),
			boom: boom.through(space),
			rumble: rumble.through(space),
			debris: pieces.through(space),
		};
	},
});
