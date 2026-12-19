// fuzzball, the website's monster: a lumpy ball with one big googly eye, a wide mouth and stubby feet.
// exports fuzzball.glb to params.dir. the site grows his soft fur in a shader.
import bpy from 'bpy';
import { blob, eyeOn, LIME, material, mouthOn, toMesh } from './lib.js';

await ba.session.reset({ width: 1024, height: 1024 });
const body = material('Body', LIME, { rough: 0.6 });

// a ball with a few off-centre bulges so it isn't quite round
const shape = toMesh(
	blob('Body', [
		{ co: [0, 0, 1.05], radius: 1.1 },
		{ co: [0.32, 0.1, 1.42], radius: 0.62 },
		{ co: [-0.4, -0.05, 0.82], radius: 0.6 },
		{ co: [0.15, 0.3, 0.7], radius: 0.55 },
		{ co: [-0.25, 0.2, 1.5], radius: 0.45 },
		{ co: [-0.42, -0.15, 0.12], radius: 0.35 },
		{ co: [0.4, -0.12, 0.14], radius: 0.33 },
	], body),
);
// low-frequency noise for a soft, uneven surface
const noise = bpy.data.textures.new('Lumps', 'CLOUDS');
noise.noise_scale = 0.55;
const displace = shape.modifiers.new('Lumps', 'DISPLACE');
displace.texture = noise;
displace.strength = 0.12;
displace.mid_level = 0.5;
bpy.ops.object.shade_smooth();

eyeOn(shape, 'C', 0.04, 1.38, 0.44, [0.12, -1, 0.05], 0.5, 0.4);
const mouthRoot = mouthOn(shape, 'M', 0.02, 0.74, 0.62, 0.42, { teeth: 2 });

// group the eye under one pivot at its centre so the site can turn it to follow the cursor
const white = bpy.data.objects.get('CEye');
const pivot = bpy.data.objects.new('Eye', null);
bpy.context.scene.collection.objects.link(pivot);
pivot.location = white.location;
bpy.context.view_layer.update();
for (const name of ['CEye', 'CPupil', 'CGlint']) {
	const part = bpy.data.objects.get(name);
	const world = part.matrix_world.copy();
	part.parent = pivot;
	part.matrix_world = world;
}
// the site opens his mouth by scaling this pivot
mouthRoot.name = 'Mouth';
bpy.context.view_layer.update();

return await ba.export.glb({ path: `${params.dir}/fuzzball.glb` });
