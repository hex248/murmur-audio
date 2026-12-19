// wiggle: a squat body with three eyes on stalks, noodle arms thrown up and a huge shouting mouth
import { blob, eyeOn, LIME, material, mouthOn, stage, toMesh } from './lib.js';

await ba.session.reset({ width: 1024, height: 1024 });
stage({ samples: 64 });
const body = material('Body', LIME, { rough: 0.45, coat: 0.3 });

const parts = [
	{ type: 'ELLIPSOID', co: [0, 0, 0.75], radius: 1, size: [0.9, 0.7, 0.75] },
	{ co: [-0.32, 0, 0.08], radius: 0.4 },
	{ co: [0.32, 0, 0.08], radius: 0.4 },
	// eye stalks
	{ co: [0, 0, 1.55], radius: 0.5 },
	{ co: [-0.55, 0, 1.4], radius: 0.44 },
	{ co: [0.55, 0, 1.4], radius: 0.44 },
];
// noodle arms: a chain of balls curving up
for (const side of [-1, 1]) {
	for (let i = 0; i < 9; i++) {
		const t = i / 8;
		parts.push({ co: [side * (0.85 + Math.sin(t * 1.4) * 0.35), -0.05, 0.75 + t * 1.5], radius: 0.2 - t * 0.04 });
	}
	parts.push({ co: [side * 1.2, -0.05, 2.35], radius: 0.28 });
}
const shape = toMesh(blob('Body', parts, body));
eyeOn(shape, 'C', 0, 1.68, 0.26, [0, -1, 0.1]);
eyeOn(shape, 'L', -0.58, 1.5, 0.2, [0.3, -1, 0]);
eyeOn(shape, 'R', 0.58, 1.5, 0.2, [-0.25, -1, 0.15]);
mouthOn(shape, 'M', 0, 0.78, 0.72, 0.5, { teeth: 4, fangs: true });

return await ba.render.frame({ path: params.out, attach: 'none' });
