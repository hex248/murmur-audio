import { define, ms, param, perc, sine } from "../../index.ts";

export default define({
	name: "tone",
	description: "a short test tone",
	duration: ms(200),
	params: {
		pitch: param.hz(440, { min: 100, max: 4000, description: "how high" }),
		decayTime: param.ms(100),
	},
	render: ({ pitch, decayTime }) => sine(pitch).shape(perc({ attack: ms(1), decay: decayTime })),
});
