// the murmur icon: a dense flock sweeping through an s-curve, thinning at its edges.
// params: out, background ([r,g,b] or null for transparent), bird ([r,g,b]), light ([r,g,b] or null),
// count, seed, size (pixels), birdScale. linear colours; with light set, birds vary between bird and
// light for depth. small icons use fewer, larger birds so the flock still reads
import bpy from 'bpy';
import { assign, backdrop, camera, setup } from './lib.js';

const background = params.background === undefined ? [0, 0, 0] : params.background;
const birdColor = params.bird ?? [0.4793, 0.0467, 0.1329];
const lightColor = params.light ?? null;
const count = params.count ?? 3200;
const pixels = params.size ?? 1024;
const birdScale = params.birdScale ?? 1;

await ba.session.reset({ width: pixels, height: pixels });
setup({ samples: 64, graphic: true });
bpy.context.scene.render.resolution_x = pixels;
bpy.context.scene.render.resolution_y = pixels;
camera({ location: [0, -20, 0], ortho: 3.4 });
if (background) backdrop(background);

// flat emissive colour, optionally varied per bird through a vertex colour
const mat = bpy.data.materials.new('Bird');
mat.use_nodes = true;
const tree = mat.node_tree;
tree.nodes.clear();
const emit = tree.nodes.new('ShaderNodeEmission');
const out = tree.nodes.new('ShaderNodeOutputMaterial');
tree.links.new(emit.outputs.get('Emission'), out.inputs.get('Surface'));
let attr = null;
if (lightColor) {
	attr = tree.nodes.new('ShaderNodeAttribute');
	tree.links.new(attr.outputs.get('Color'), emit.inputs.get('Color'));
} else {
	emit.inputs.get('Color').default_value = [...birdColor, 1];
}

let seed = params.seed ?? 11;
const rand = () => {
	seed = (seed * 16807) % 2147483647;
	return seed / 2147483647;
};
// roughly gaussian spread from summed uniforms
const spread = () => (rand() + rand() + rand() - 1.5) / 1.5;

const positions = [];
const faces = [];
const sizes = [];
const colors = [];
for (let n = 0; n < count; n++) {
	const t = rand();
	// the flock's spine: a smooth s across the frame, swelling in the middle
	const x = -1.5 + t * 3;
	const spine = 0.72 * Math.sin(t * Math.PI * 2 - 0.3) * (0.6 + 0.4 * t);
	const thickness = 0.06 + 0.36 * Math.sin(t * Math.PI) ** 2;
	const z = spine + spread() * thickness;
	const s = (0.005 + rand() * 0.008) * birdScale;
	// birds near the spine read nearer, so slightly larger and brighter
	const near = 1 - Math.min(1, Math.abs(z - spine) / (thickness * 1.5));
	const size = s * (0.75 + 0.5 * near);
	const base = positions.length / 3;
	for (const [dx, dz] of [
		[size * 1.8, 0],
		[-size * 1.8, 0],
		[0, size * 0.6],
		[0, -size * 0.6],
	]) {
		positions.push(x + dx, -0.1, z + dz);
	}
	// a flat diamond facing the camera, stretched sideways like a bird with wings out
	faces.push(base, base + 2, base + 1, base + 3);
	sizes.push(4);
	if (lightColor) {
		const mixAmount = near * rand();
		const c = birdColor.map((v, k) => v + (lightColor[k] - v) * mixAmount);
		for (let k = 0; k < 4; k++) colors.push(c[0], c[1], c[2], 1);
	}
}

const mesh = bpy.data.meshes.new('Flock');
const flock = bpy.data.objects.new('Flock', mesh);
bpy.context.scene.collection.objects.link(flock);
await bulk.mesh_upload({
	object: flock.name,
	positions: new Float32Array(positions),
	face_vertices: new Int32Array(faces),
	face_sizes: new Int32Array(sizes),
	...(lightColor && { colors: new Float32Array(colors), color_domain: 'POINT' }),
});
// read the colour layer's real name rather than guessing it
if (attr) attr.attribute_name = mesh.color_attributes[0].name;
assign(flock, mat);

return await ba.render.frame({ path: params.out, attach: 'none' });
