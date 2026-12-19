import { constant, define, param } from "../../index.ts";

export default define({
	name: "layers",
	duration: "endless",
	params: { seed: param.seed(1) },
	render: () => ({
		low: constant(0.1, "audio"),
		high: constant(0.2, "audio"),
	}),
});
