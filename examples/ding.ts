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
} from "murmur-audio";

// a struck bell: a few inharmonic partials that fade at different speeds, plus a tiny strike click
export default define({
	name: "ding",
	description: "A clean notification bell.",
	duration: ({ decay }) => decay.plus(seconds(0.4)),
	params: {
		pitch: param.hz(1046, { min: 200, max: 4000, description: "fundamental frequency" }),
		decay: param.seconds(1.2, { min: 0.05, max: 6, description: "how long it rings" }),
		brightness: param.amount(0.4, { description: "level of the upper partials" }),
		space: param.amount(0.2, { description: "how much room sound" }),
	},

	render: ({ pitch, decay, brightness, space }) => {
		const partial = (ratio: number, level: number, length: number) =>
			sine(pitch.times(ratio))
				.shape(perc({ attack: ms(2), decay: decay.times(length) }))
				.gain(level);

		const body = mix(
			partial(1, 1, 1),
			partial(2.76, 0.5 * brightness, 0.45),
			partial(5.4, 0.25 * brightness, 0.25),
			partial(8.93, 0.12 * brightness, 0.12),
		);
		const strike = noise()
			.through(highpass(hz(3000)))
			.shape(perc({ attack: ms(0.5), decay: ms(8) }))
			.gain(0.15 * brightness);

		return mix(body, strike)
			.gain(db(-6))
			.through(reverb({ size: 0.3, mix: space }));
	},
});
