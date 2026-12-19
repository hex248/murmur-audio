// fuzzball: a lumpy furry ball with one big googly eye, a wide open mouth and stubby furry feet.
// params: dir (output folder), export (true to write fuzzball.glb for the website instead of renders)
import bpy from 'bpy';
import { blob, eyeOn, LIME, material, mouthOn, stage, strands, toMesh } from './lib.js';

const forWeb = params.export === true;

await ba.session.reset({ width: 1024, height: 1024 });
stage({ samples: 64 });
const body = material('Body', LIME, { rough: 0.6, sheen: 0.6 });
const hair = material('Hair', LIME, { rough: 0.7, sheen: 1 });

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

const eyeX = 0.04;
const eyeZ = 1.38;
const mouthZ = 0.74;
// the web version uses fewer, thicker strands: it renders at quarter resolution
await strands(shape, [0, 0, 1.05], hair, {
	count: forWeb ? 7000 : 18000,
	width: forWeb ? 0.02 : 0.012,
	length: 0.24,
	bare: [
		[0.02, mouthZ, 0.33],
		[eyeX, eyeZ, 0.4],
	],
});
eyeOn(shape, 'C', eyeX, eyeZ, 0.44, [0.12, -1, 0.05], 0.5, 0.4);
const mouthRoot = mouthOn(shape, 'M', 0.02, mouthZ, 0.62, 0.42, { teeth: 2 });

if (forWeb) {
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
	mouthRoot.name = 'Mouth';
	bpy.context.view_layer.update();
	return await ba.export.glb({ path: `${params.dir}/fuzzball.glb` });
}

await ba.session.save({ path: `${params.dir}/fuzzball.blend` });
const front = await ba.render.frame({ path: `${params.dir}/drafts/fuzzball.png`, attach: 'none' });
await ba.render.contact_sheet({
	path: `${params.dir}/drafts/fuzzball-turn.png`,
	preset: 'scene',
	tile_width: 512,
	tile_height: 512,
	views: [
		{ label: 'front', location: [0, -7.8, 1.3], target: [0, 0, 1.05], lens: 75 },
		{ label: 'three quarter', location: [4.5, -6.2, 1.8], target: [0, 0, 1.05], lens: 75 },
		{ label: 'side', location: [7.8, 0, 1.3], target: [0, 0, 1.05], lens: 75 },
		{ label: 'back', location: [-3, 7.2, 1.8], target: [0, 0, 1.05], lens: 75 },
	],
});
return { front: front.path };
