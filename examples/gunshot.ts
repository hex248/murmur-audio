import {
	brown,
	db,
	define,
	highpass,
	hz,
	lowpass,
	mix,
	ms,
	noise,
	param,
	perc,
	reverb,
	saturate,
	seconds,
	sine,
	sweep,
} from "murmur-audio";

// a sharp crack, a short thump of body and a long outdoor tail
export default define({
	name: "gunshot",
	description: "A single gunshot with an outdoor echo.",
	// the echo sets the length, so a longer tail renders without --duration
	duration: ({ tail }) => seconds(0.2).plus(tail.times(0.7)),
	params: {
		weight: param.amount(0.6, { description: "how much low-end thump" }),
		distance: param.amount(0.2, { description: "0 is close up, 1 is far away" }),
		tail: param.seconds(1.8, { min: 0.2, max: 5, description: "length of the echo" }),
	},

	render: ({ weight, distance, tail }) => {
		const crack = noise()
			.through(highpass(hz(1200)))
			.shape(perc({ attack: ms(0.3), decay: ms(35) }))
			.through(saturate({ drive: db(12) }));

		const thump = sine(sweep(hz(160), hz(45), ms(120)))
			.shape(perc({ attack: ms(1), decay: ms(180) }))
			.gain(weight);

		const blast = brown()
			.through(lowpass(hz(900)))
			.shape(perc({ attack: ms(1), decay: ms(260) }))
			.gain(weight * 0.8);

		// distance trades direct sound for air absorption and echo
		return mix(crack, thump, blast)
			.through(lowpass(hz(16000 - distance * 12000)))
			.gain(db(3 - distance * 9))
			.through(reverb({ size: 0.9, decay: tail, damping: 0.6, mix: 0.15 + distance * 0.35 }));
	},
});
