// fuzzball: a round furry blob with mismatched googly eyes, a big open mouth and tiny feet
import { blob, eyeOn, LIME, material, mouthOn, stage, strands, toMesh } from './lib.js';

await ba.session.reset({ width: 1024, height: 1024 });
stage({ samples: 64 });
const body = material('Body', LIME, { rough: 0.6, sheen: 0.6 });
const hair = material('Hair', LIME, { rough: 0.7, sheen: 1 });

const shape = toMesh(
	blob('Body', [
		{ co: [0, 0, 1.05], radius: 1.1 },
		{ co: [-0.42, -0.15, 0.12], radius: 0.35 },
		{ co: [0.42, -0.15, 0.12], radius: 0.35 },
	], body),
);
await strands(shape, [0, 0, 1.05], hair, {
	count: 16000,
	length: 0.24,
	bare: [
		[0.02, 0.78, 0.42],
		[-0.36, 1.35, 0.32],
		[0.36, 1.28, 0.24],
	],
});
eyeOn(shape, 'L', -0.36, 1.35, 0.3, [0.25, -1, 0.1]);
eyeOn(shape, 'R', 0.36, 1.28, 0.22, [-0.2, -1, 0.15], 0.6);
mouthOn(shape, 'M', 0.02, 0.78, 0.62, 0.42, { teeth: 2 });

return await ba.render.frame({ path: params.out, attach: 'none' });
