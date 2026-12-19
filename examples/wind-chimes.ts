import {
	db,
	define,
	drift,
	highpass,
	hz,
	lowpass,
	type Material,
	param,
	perMinute,
	pink,
	reverb,
	type ScatterEvent,
	scatter,
	seconds,
	strike,
} from "murmur-audio";

// a pentatonic set of chimes knocked by a drifting breeze. endless, and loops cleanly with --loop
const SCALE = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2];

export default define({
	name: "wind-chimes",
	description:
		"Endless wind chimes in a light breeze. Render with --duration, add --loop for a seamless loop.",
	duration: "endless",
	params: {
		seed: param.seed(),
		root: param.hz(880, { min: 200, max: 2000, description: "lowest chime" }),
		wind: param.amount(0.4, {
			description: "breeze strength, which also sets how often chimes ring",
		}),
		glass: param.amount(0, { description: "0 for metal tubes, 1 for glass" }),
	},

	render: ({ root, wind, glass }) => {
		const chime = (event: ScatterEvent) => {
			const step = SCALE[Math.floor(event.random.next() * SCALE.length)];
			const material: Material = event.random.next() < glass ? "glass" : "metal";
			return strike({
				frequency: root.times(step),
				material,
				hardness: event.random.range(0.5, 0.9),
				ring: event.random.range(0.8, 1.4),
			});
		};

		const chimes = scatter(chime, {
			rate: perMinute(8 + wind * 50),
			vary: { gain: 0.6, pan: 0.7 },
			length: seconds(4),
		})
			.gain(db(-6))
			.through(reverb({ size: 0.6, mix: 0.25 }));

		const breeze = pink({ stereo: true })
			.through(highpass(hz(200)))
			.through(lowpass(drift(hz(400), hz(400 + wind * 1600), { period: seconds(6) })))
			.gain(drift(0.3, 1, { period: seconds(5) }))
			.gain(db(-30 + wind * 10));

		return { chimes, breeze };
	},
});
