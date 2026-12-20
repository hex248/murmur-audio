// fuzzball, the website's monster: a lumpy ball with one big googly eye, buck teeth and stubby feet.
// exports fuzzball.glb to params.dir. the site grows his soft fur in a shader.
//
// the mouth is modelled the way cartoon mouths are: a mouth bag carved into the head, so the
// lips are the head's own skin rolling inward. the head carries an "Open" shape key that swings
// the jaw down and drops the lower body, tongue included; the site blends towards it with the sound.
import bpy from 'bpy';
import { Quaternion, Vector } from 'mathutils';
import { blob, eyeOn, LIME, material, sphere, surface, toMesh } from './lib.js';

await ba.session.reset({ width: 1024, height: 1024 });

// a ball with a few off-centre bulges so it isn't quite round
const PARTS = [
	{ co: [0, 0, 1.05], radius: 1.1 },
	{ co: [0.32, 0.1, 1.42], radius: 0.62 },
	{ co: [-0.4, -0.05, 0.82], radius: 0.6 },
	{ co: [0.15, 0.3, 0.7], radius: 0.55 },
	{ co: [-0.25, 0.2, 1.5], radius: 0.45 },
	{ co: [-0.42, -0.15, 0.12], radius: 0.35 },
	{ co: [0.4, -0.12, 0.14], radius: 0.33 },
];

/** the lips' slit (metaball units): width, height, its parting at rest, how far behind the face */
const MOUTH = { width: 1.15, height: 0.04, rest: 0.135, depth: 0.22, bag: 0.5, radius: 0.55, stiffness: 6 };
/** a big hollow behind the slit, kept under the skin, so a wide-open jaw shows dark mouth, not skin */
const CAVITY = { width: 1.1, height: 0.75, depth: 0.55, bag: 0.6, radius: 0.55, stiffness: 4 };
/** the bag's walls start this far behind the face; in front of that is lip */
const LIP = 0.05;
/** jaw hinge: behind and slightly below the mouth, and how far the jaw swings open (radians) */
const HINGE = { back: 0.45, down: 0.05 };
const OPEN_ANGLE = 1.1;
/** on top of the swing, the whole lower body (legs and all) drops this far, splitting the head wide */
const DROP = 0.4;
/** half the width of the opening, where the corners of the mouth stay put */
const CORNER = 0.75;
/** the buck teeth: across from the centre, width, length, and how much shows below the upper lip */
const TEETH = [-0.065, 0.065].map((x) => ({ x, w: 0.12, h: 0.2, show: 0.13 }));

const body = material('Body', LIME, { rough: 0.6 });
const toothMat = material('MTooth', [0.9, 0.92, 0.84], { rough: 0.3, coat: 0.5 });
const tongueMat = material('MTongue', [0.85, 0.16, 0.24], { rough: 0.4, coat: 0.3 });
// the skin blends into the dark inside of the mouth by the Inside attribute (exported as vertex colour)
{
	const nodes = body.node_tree.nodes;
	const attr = nodes.new('ShaderNodeAttribute');
	attr.attribute_name = 'Inside';
	const mix = nodes.new('ShaderNodeMix');
	mix.data_type = 'RGBA';
	mix.inputs.get('A').default_value = [...LIME, 1];
	mix.inputs.get('B').default_value = [0.07, 0.006, 0.01, 1];
	body.node_tree.links.new(attr.outputs.get('Fac'), mix.inputs[0]);
	body.node_tree.links.new(mix.outputs.get('Result'), nodes.get('Principled BSDF').inputs.get('Base Color'));
}

// the eye and the mouth's frame are placed on a plain head first
const plain = toMesh(blob('Plain', PARTS, body));
eyeOn(plain, 'C', 0.04, 1.38, 0.44, [0.12, -1, 0.05], 0.5, 0.4);
const { at: AT, normal } = surface(plain, 0.02, 0.84);
D.objects.remove(plain);
// F points out of the face at the mouth, U up along it, X across
const F = normal.copy().normalized();
const U = new Vector([0, 0, 1]).sub(F.copy().mul(F.z)).normalized();
const X = new Vector([1, 0, 0]);
const frame = F.copy().mul(-1).to_track_quat('Y', 'Z');
const point = (x, u, out) => AT.copy().add(X.copy().mul(x)).add(U.copy().mul(u)).add(F.copy().mul(out));
const smooth = (t) => {
	const c = Math.min(1, Math.max(0, t));
	return c * c * (3 - 2 * c);
};

// the head, with the mouth bag carved out by a negative metaball
const half = (MOUTH.height + MOUTH.rest) / 2;
const bagCentre = AT.copy().sub(F.copy().mul(MOUTH.depth)).sub(U.copy().mul(MOUTH.rest / 2));
const cavityCentre = AT.copy().sub(F.copy().mul(CAVITY.depth)).sub(U.copy().mul(CAVITY.height * 0.3));
const meta = blob('Body', PARTS, body, { resolution: 0.025 });
for (const [shape, co, sizeZ] of [
	[MOUTH, bagCentre, half],
	[CAVITY, cavityCentre, CAVITY.height / 2],
]) {
	const el = meta.data.elements.new('ELLIPSOID');
	el.co = co;
	el.radius = shape.radius;
	el.size_x = shape.width;
	el.size_y = shape.bag;
	el.size_z = sizeZ;
	el.rotation = frame;
	el.use_negative = true;
	el.stiffness = shape.stiffness;
}
const head = toMesh(meta);
head.name = 'Body';
bpy.ops.object.shade_smooth();

// low-frequency lumps everywhere but around the mouth, so the lip line stays clean
const calm = head.vertex_groups.new({ name: 'Lumps' });
for (const v of head.data.vertices) {
	const w = smooth((new Vector(v.co).sub(AT).length - 0.35) / 0.35);
	calm.add([v.index], w, 'REPLACE');
}
const noise = D.textures.new('Lumps', 'CLOUDS');
noise.noise_scale = 0.55;
const displace = head.modifiers.new('Lumps', 'DISPLACE');
displace.texture = noise;
displace.strength = 0.12;
displace.mid_level = 0.5;
displace.vertex_group = 'Lumps';
// fewer triangles away from the mouth: the site draws this mesh again for every fur shell
const thin = head.modifiers.new('Thin', 'DECIMATE');
thin.ratio = 0.3;
thin.vertex_group = 'Lumps';
// shape keys need both baked in
C.view_layer.objects.active = head;
bpy.ops.object.modifier_apply({ modifier: 'Lumps' });
bpy.ops.object.modifier_apply({ modifier: 'Thin' });

// Inside, red: 0 on the skin, rising to 1 a little way behind the lips, only within the bag.
// green: 1 where the skin starts rolling in at the lips, so the site keeps fur off them
const inv = frame.to_matrix().inverted();
const inside = head.data.color_attributes.new({ name: 'Inside', type: 'FLOAT_COLOR', domain: 'POINT' });
let verts = head.data.vertices;
for (let i = 0; i < verts.length; i++) {
	const co = new Vector(verts[i].co);
	const depth = -co.copy().sub(AT).dot(F);
	const reach = (centre, shape, sizeZ) => {
		const local = inv.matmul(co.copy().sub(centre));
		return Math.hypot(local.x / (shape.width * shape.radius), local.y / (shape.bag * shape.radius), local.z / (sizeZ * shape.radius));
	};
	const d = Math.min(reach(bagCentre, MOUTH, half), reach(cavityCentre, CAVITY, CAVITY.height / 2));
	const near = smooth((1.3 - d) / 0.25);
	const value = smooth((depth - LIP) / 0.06) * smooth((1.15 - d) / 0.15);
	const lip = smooth((depth + 0.01) / 0.05) * near;
	inside.data[i].color = [value, lip, 0, 1];
}

/** the lip edges at x: where rays from the front fall into the bag (its back is far deeper than the chin) */
function lips(x) {
	const hitDepth = (u) => {
		const from = point(x, u, 1);
		const [hit, location] = head.ray_cast(from, F.copy().mul(-1));
		return hit ? new Vector(location).sub(from).length - 1 : 9;
	};
	let top = null;
	let bottom = null;
	for (let u = 0.1; u > -0.42; u -= 0.003) {
		const deep = hitDepth(u) > 0.3;
		if (deep && top === null) top = u;
		if (!deep && top !== null && bottom === null) bottom = u;
	}
	if (top === null || bottom === null) throw new Error(`no mouth opening found at x=${x}`);
	return { top, bottom };
}
// measured before the tongue goes in, which would block the rays
const rest = lips(0);
const parting = (rest.top + rest.bottom) / 2;
const upperLip = TEETH.map((t) => lips(t.x).top);

// the tongue rests on the floor of the mouth; it is part of the head so the jaw takes it along
const tongue = sphere('MTongue', [0, 0, 0], [0.11, 0.16, 0.05], tongueMat);
tongue.location = point(0, rest.bottom + 0.02, -0.22);
tongue.rotation_euler = frame.to_euler();
for (const ob of C.scene.objects) ob.select_set(false);
tongue.select_set(true);
head.select_set(true);
C.view_layer.objects.active = head;
// joining appends the tongue's vertices after the head's
const tongueFrom = head.data.vertices.length;
bpy.ops.object.join();
verts = head.data.vertices;

// the Open shape key: everything below the parting, near the mouth, swings down about the hinge
const hinge = point(0, -HINGE.down, -HINGE.back);
const swing = Quaternion(X, OPEN_ANGLE).to_matrix();
head.shape_key_add({ name: 'Basis' });
const open = head.shape_key_add({ name: 'Open', from_mix: false });
for (let i = 0; i < verts.length; i++) {
	const co = new Vector(verts[i].co);
	const u = co.copy().sub(AT).dot(U);
	// the drop is deepest in the middle and eases out past the corners, so it opens in a curve;
	// beyond the corners the skin above and below the lip line shears gently instead of creasing
	const x = Math.abs(co.x - AT.x);
	const across = smooth(1 - (x / CORNER) ** 2);
	const band = 0.03 + Math.max(0, x - 0.45) * 0.8;
	// the tongue rides with the jaw whole, rather than stretching across the parting
	const below = i >= tongueFrom ? 1 : smooth((parting - u) / band + 0.5);
	if (below <= 0) continue;
	// the swing fades out by height below the lips, so it curls the jaw without bending the legs
	const w = below * across * smooth((parting - u - 0.75) / -0.5);
	const swung = hinge.copy().add(swing.matmul(co.copy().sub(hinge)));
	open.data[i].co = co.copy().add(swung.sub(co).mul(w)).sub(U.copy().mul(DROP * below));
}

// buck teeth: set inside behind the upper lip, their roots hidden, the tips showing
TEETH.forEach((t, i) => {
	bpy.ops.mesh.primitive_cube_add({ size: 1 });
	const tooth = C.object;
	tooth.name = `MTooth${i}`;
	tooth.scale = [t.w, 0.06, t.h];
	bpy.ops.object.transform_apply({ location: false, rotation: false, scale: true });
	const soft = tooth.modifiers.new('Soft', 'SUBSURF');
	soft.levels = 3;
	soft.render_levels = 3;
	bpy.ops.object.shade_smooth();
	tooth.data.materials.append(toothMat);
	tooth.location = point(t.x, upperLip[i] - (t.show - t.h / 2), -0.05);
	tooth.rotation_mode = 'QUATERNION';
	tooth.rotation_quaternion = frame;
});

// marks the middle of the lips, where the site keeps the fur short
const mouthMark = D.objects.new('Mouth', null);
C.scene.collection.objects.link(mouthMark);
mouthMark.location = AT;

// group the eye under one pivot at its centre so the site can turn it to follow the cursor
const white = D.objects.get('CEye');
const pivot = D.objects.new('Eye', null);
C.scene.collection.objects.link(pivot);
pivot.location = white.location;
C.view_layer.update();
for (const name of ['CEye', 'CPupil', 'CGlint']) {
	const part = D.objects.get(name);
	const world = part.matrix_world.copy();
	part.parent = pivot;
	part.matrix_world = world;
}
C.view_layer.update();

const result = await ba.export.glb({ path: `${params.dir}/fuzzball.glb` });
return { ...result, vertices: verts.length, lips: rest };
