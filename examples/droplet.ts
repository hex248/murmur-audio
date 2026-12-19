import {
	db,
	define,
	highpass,
	hz,
	mix,
	ms,
	noise,
	param,
	perc,
	reverb,
	seconds,
	sine,
	sweep,
} from "murmur-audio";

// a water drop: a tiny bubble whose pitch rises quickly as it forms, plus a soft splash
export default define({
	name: "droplet",
	description: "A single water drop, as in a cave or sink.",
	duration: seconds(1),
	params: {
		pitch: param.hz(700, { min: 200, max: 3000, description: "starting pitch of the bubble" }),
		rise: param.number(2.4, {
			min: 1,
			max: 6,
			description: "how far the pitch climbs, as a multiple",
		}),
		decay: param.ms(90, { min: 20, max: 400, description: "how long the bubble rings" }),
		space: param.amount(0.2, { description: "how much cave echo" }),
	},

	render: ({ pitch, rise, decay, space }) => {
		const bubble = sine(sweep(pitch, pitch.times(rise), decay.times(0.6))).shape(
			perc({ attack: ms(1), decay }),
		);
		const splash = noise()
			.through(highpass(hz(2500)))
			.shape(perc({ attack: ms(0.5), decay: ms(6) }))
			.gain(db(-20));

		return mix(bubble, splash)
			.gain(db(0))
			.through(reverb({ size: 0.6, decay: seconds(1.5), damping: 0.4, mix: space }));
	},
});
