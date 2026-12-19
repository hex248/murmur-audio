// the site plays the repo's own examples, so they can never drift from the package
const sources = import.meta.glob<string>("../../examples/*.ts", {
	query: "?raw",
	import: "default",
	eager: true,
});

export interface SoundEntry {
	id: string;
	file: string;
	group: "one-shot" | "soundscape";
	code: string;
}

const ORDER: [id: string, group: SoundEntry["group"]][] = [
	["ding", "one-shot"],
	["droplet", "one-shot"],
	["shimmer", "one-shot"],
	["gunshot", "one-shot"],
	["explosion", "one-shot"],
	["rain", "soundscape"],
	["wind-chimes", "soundscape"],
];

export const sounds: SoundEntry[] = ORDER.flatMap(([id, group]) => {
	const code = sources[`../../examples/${id}.ts`];
	return code === undefined ? [] : [{ id, file: `${id}.ts`, group, code }];
});
