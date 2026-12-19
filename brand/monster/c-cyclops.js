// peep: a pear-shaped cyclops with one huge eye, bobbly antennae, little arms and a round "oh" mouth
import bpy from 'bpy';
import { blob, eyeOn, LIME, material, mouthOn, PALE, sphere, stage, toMesh } from './lib.js';

await ba.session.reset({ width: 1024, height: 1024 });
stage({ samples: 64 });
const body = material('Body', LIME, { rough: 0.45, coat: 0.3 });
const pale = material('Pale', PALE, { rough: 0.4 });

const shape = toMesh(
	blob('Body', [
		{ type: 'ELLIPSOID', co: [0, 0, 0.85], radius: 1, size: [0.95, 0.85, 0.85] },
		{ co: [0, 0, 1.45], radius: 0.7 },
		{ co: [-0.95, -0.15, 0.8], radius: 0.3 },
		{ co: [-1.2, -0.25, 0.62], radius: 0.24 },
		{ co: [0.95, -0.15, 0.8], radius: 0.3 },
		{ co: [1.2, -0.25, 1.0], radius: 0.24 },
		{ co: [-0.35, -0.1, 0.08], radius: 0.38 },
		{ co: [0.35, -0.1, 0.08], radius: 0.38 },
	], body),
);
// antennae: thin stalks with balls on top
for (const side of [-1, 1]) {
	bpy.ops.mesh.primitive_cylinder_add({ radius: 0.035, depth: 0.7, location: [side * 0.28, 0, 2.25], rotation: [0, side * 0.35, 0] });
	bpy.context.object.data.materials.append(body);
	sphere(`Bob${side}`, [side * 0.4, 0, 2.58], [0.12, 0.12, 0.12], pale);
}
eyeOn(shape, 'C', 0, 1.45, 0.42, [0.05, -1, 0.05], 0.5);
mouthOn(shape, 'M', 0, 0.72, 0.4, 0.4, { teeth: 1 });

return await ba.render.frame({ path: params.out, attach: 'none' });
