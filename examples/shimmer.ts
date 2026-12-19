import {
	db,
	define,
	granular,
	mix,
	ms,
	param,
	perSecond,
	pluck,
	reverb,
	seconds,
} from "murmur-audio";

// a plucked string that blooms into a shimmering cloud an octave above itself
export default define({
	name: "shimmer",
	description: "A plucked note smeared into a granular shimmer.",
	duration: ({ decay }) => decay.times(0.6).plus(seconds(1)),
	params: {
		seed: param.seed(2),
		pitch: param.hz(330, { min: 60, max: 1500, description: "string pitch" }),
		decay: param.seconds(3, { min: 0.5, max: 10, description: "how long the string rings" }),
		bloom: param.amount(0.6, { description: "level of the shimmer cloud" }),
	},

	render: ({ pitch, decay, bloom }) => {
		const string = pluck(pitch, { decay, brightness: 0.35 });
		const cloud = string.through(
			granular({
				size: ms(120),
				density: perSecond(40),
				position: ms(200),
				scatter: ms(600),
				pitch: 2,
				pitchSpread: 0.003,
				spread: 1,
			}),
		);
		return mix(string, cloud.gain(bloom))
			.gain(db(1))
			.through(reverb({ size: 0.8, decay: seconds(4), mix: 0.35 }));
	},
});
