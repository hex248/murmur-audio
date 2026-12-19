import bpy from 'bpy';
import { Vector } from 'mathutils';

const D = bpy.data;
const C = bpy.context;

export const LIME = [0.4678, 1, 0.0437];
export const PALE = [0.7913, 1, 0.4793];
export const DEEP = [0.06, 0.25, 0.005];

export function stage({ samples = 96 } = {}) {
	const scene = C.scene;
	scene.render.engine = 'CYCLES';
	scene.cycles.device = 'GPU';
	scene.cycles.samples = samples;
	scene.cycles.use_denoising = true;
	scene.render.resolution_x = 1024;
	scene.render.resolution_y = 1024;
	scene.view_settings.view_transform = 'AgX';
	scene.view_settings.look = 'AgX - Punchy';
	if (!scene.world) scene.world = D.worlds.new('World');
	scene.world.use_nodes = true;
	const bg = scene.world.node_tree.nodes.get('Background');
	bg.inputs[0].default_value = [0, 0, 0, 1];
	bg.inputs[1].default_value = 0;

	camera([2.2, -7.5, 1.6], [0, 0, 1.05], 75);
	light('Key', [-3, -4, 4], 700, 3);
	light('Fill', [4, -3, 1.5], 150, 4);
	// strong rim from behind so the silhouette glows against black
	light('Rim', [1.5, 5, 3], 1400, 2.5);
	light('Rim2', [-3, 4, 1], 700, 2);
}

function camera(location, target, lens) {
	const data = D.cameras.new('Cam');
	data.lens = lens;
	const cam = D.objects.new('Cam', data);
	C.scene.collection.objects.link(cam);
	cam.location = location;
	cam.rotation_euler = new Vector(target).sub(new Vector(location)).to_track_quat('-Z', 'Y').to_euler();
	C.scene.camera = cam;
}

function light(name, location, energy, size) {
	const data = D.lights.new(name, 'AREA');
	data.energy = energy;
	data.size = size;
	const ob = D.objects.new(name, data);
	C.scene.collection.objects.link(ob);
	ob.location = location;
	ob.rotation_euler = new Vector([0, 0, 1]).sub(new Vector(location)).to_track_quat('-Z', 'Y').to_euler();
}

export function material(name, color, { rough = 0.5, coat = 0, emit = 0, sheen = 0 } = {}) {
	const mat = D.materials.new(name);
	mat.use_nodes = true;
	const p = mat.node_tree.nodes.get('Principled BSDF');
	p.inputs.get('Base Color').default_value = [...color, 1];
	p.inputs.get('Roughness').default_value = rough;
	p.inputs.get('Coat Weight').default_value = coat;
	p.inputs.get('Sheen Weight').default_value = sheen;
	if (emit) {
		p.inputs.get('Emission Color').default_value = [...color, 1];
		p.inputs.get('Emission Strength').default_value = emit;
	}
	return mat;
}

function assign(ob, mat) {
	ob.data.materials.clear();
	ob.data.materials.append(mat);
	return ob;
}

/**
 * A soft body from metaball elements that melt into each other.
 * parts: [{ type: 'BALL' | 'ELLIPSOID' | 'CAPSULE', co, radius, size?: [x,y,z], rotation? }]
 */
export function blob(name, parts, mat, { resolution = 0.04, threshold = 0.15 } = {}) {
	const meta = D.metaballs.new(name);
	meta.resolution = resolution;
	meta.render_resolution = resolution * 0.6;
	meta.threshold = threshold;
	for (const part of parts) {
		const el = meta.elements.new(part.type ?? 'BALL');
		el.co = part.co;
		el.radius = part.radius;
		if (part.size) {
			el.size_x = part.size[0];
			el.size_y = part.size[1];
			el.size_z = part.size[2];
		}
		if (part.rotation) el.rotation = part.rotation;
		el.stiffness = part.stiffness ?? 1.2;
	}
	const ob = D.objects.new(name, meta);
	C.scene.collection.objects.link(ob);
	meta.materials.append(mat);
	return ob;
}

export function sphere(name, location, scale, mat, rotation = [0, 0, 0]) {
	bpy.ops.mesh.primitive_uv_sphere_add({ radius: 1, location, rotation, segments: 48, ring_count: 24 });
	const ob = C.object;
	ob.name = name;
	ob.scale = scale;
	bpy.ops.object.shade_smooth();
	return assign(ob, mat);
}

export function cone(name, location, radius, depth, mat, rotation = [0, 0, 0]) {
	bpy.ops.mesh.primitive_cone_add({ radius1: radius, radius2: 0, depth, location, rotation, vertices: 24 });
	const ob = C.object;
	ob.name = name;
	bpy.ops.object.shade_smooth();
	return assign(ob, mat);
}

// a curved horn: a cone bent along its length
export function horn(name, location, radius, length, mat, rotation, bend = 0.6) {
	bpy.ops.mesh.primitive_cone_add({
		radius1: radius,
		radius2: radius * 0.08,
		depth: length,
		location,
		rotation,
		vertices: 24,
		end_fill_type: 'NOTHING',
	});
	const ob = C.object;
	ob.name = name;
	const sub = ob.modifiers.new('Cuts', 'SUBSURF');
	sub.levels = 2;
	sub.render_levels = 2;
	const deform = ob.modifiers.new('Bend', 'SIMPLE_DEFORM');
	deform.deform_method = 'BEND';
	deform.deform_axis = 'X';
	deform.angle = bend;
	bpy.ops.object.shade_smooth();
	return assign(ob, mat);
}

/** a googly eye: white ball, dark pupil pushed forward, a tiny catchlight */
export function eye(prefix, location, radius, look = [0, -1, 0], pupilScale = 0.55) {
	const white = material(`${prefix}White`, [0.95, 0.97, 0.9], { rough: 0.15, coat: 1 });
	const dark = material(`${prefix}Pupil`, [0.01, 0.01, 0.01], { rough: 0.1, coat: 1 });
	const glint = material(`${prefix}Glint`, [1, 1, 1], { emit: 6 });
	sphere(`${prefix}Eye`, location, [radius, radius, radius], white);
	const dir = new Vector(look).normalized();
	const pupilAt = new Vector(location).add(dir.copy().mul(radius * 0.78));
	const pupil = sphere(`${prefix}Pupil`, [pupilAt.x, pupilAt.y, pupilAt.z], [radius * pupilScale, radius * pupilScale, radius * pupilScale * 0.6], dark);
	pupil.rotation_euler = dir.to_track_quat('Z', 'Y').to_euler();
	const glintAt = pupilAt.copy().add(new Vector([-radius * 0.18, -radius * 0.22, radius * 0.2]));
	sphere(`${prefix}Glint`, [glintAt.x, glintAt.y, glintAt.z], [radius * 0.12, radius * 0.12, radius * 0.12], glint);
}

/**
 * an open mouth on the front of a body: a dark cavity, a tongue and teeth.
 * width/height in metres; location is the mouth centre on the body surface
 */
export function mouth(prefix, location, width, height, { teeth = 2, fangs = false, tongue = true } = {}) {
	const cavity = material(`${prefix}Cavity`, [0.012, 0.03, 0.003], { rough: 0.6 });
	const tongueMat = material(`${prefix}Tongue`, [0.9, 0.18, 0.25], { rough: 0.35, coat: 0.5 });
	const tooth = material(`${prefix}Tooth`, [0.95, 0.97, 0.88], { rough: 0.25, coat: 0.6 });
	const [x, y, z] = location;
	sphere(`${prefix}Mouth`, [x, y, z], [width / 2, width * 0.18, height / 2], cavity);
	if (tongue) sphere(`${prefix}Tongue`, [x, y - width * 0.12, z - height * 0.28], [width * 0.28, width * 0.12, height * 0.18], tongueMat);
	for (let i = 0; i < teeth; i++) {
		const t = teeth === 1 ? 0 : i / (teeth - 1) - 0.5;
		const tx = x + t * width * (fangs ? 0.7 : 0.35);
		const size = fangs ? width * 0.11 : width * 0.08;
		cone(`${prefix}Tooth${i}`, [tx, y - width * 0.16, z + height * 0.42], size, size * 2.2, tooth, [Math.PI, 0, 0]);
	}
}

/** fur: a hair particle system on a mesh, for the fuzzy drafts */
export function fur(ob, mat, { count = 30000, length = 0.18, clump = 0.4 } = {}) {
	C.view_layer.objects.active = ob;
	ob.select_set(true);
	const mod = ob.modifiers.new('Fur', 'PARTICLE_SYSTEM');
	const settings = mod.particle_system.settings;
	settings.type = 'HAIR';
	settings.count = count;
	settings.hair_length = length;
	settings.child_type = 'INTERPOLATED';
	settings.rendered_child_count = 6;
	settings.child_nbr = 2;
	settings.clump_factor = clump;
	settings.roughness_2 = 0.25;
	settings.root_radius = 0.6;
	settings.tip_radius = 0;
	settings.radius_scale = 0.012;
	ob.data.materials.append(mat);
	settings.material_slot = mat.name;
}

export function toMesh(ob) {
	C.view_layer.objects.active = ob;
	for (const other of C.scene.objects) other.select_set(false);
	ob.select_set(true);
	bpy.ops.object.convert({ target: 'MESH' });
	return C.object;
}

/** where a ray from the front at (x, z) hits the body, with the surface normal there */
export function surface(body, x, z) {
	C.view_layer.update();
	const inverse = body.matrix_world.inverted();
	const origin = inverse.matmul(new Vector([x, -10, z]));
	const direction = inverse.to_3x3().matmul(new Vector([0, 1, 0])).normalized();
	const [hit, location, normal] = body.ray_cast(origin, direction);
	if (!hit) throw new Error(`nothing to hit at x=${x} z=${z}`);
	const world = body.matrix_world.matmul(location);
	const worldNormal = body.matrix_world.to_3x3().matmul(normal).normalized();
	return { at: world, normal: worldNormal };
}

/** an eye half sunk into the body where it faces the camera */
export function eyeOn(body, prefix, x, z, radius, look = [0, -1, 0], pupilScale = 0.55, sink = -0.35) {
	const { at, normal } = surface(body, x, z);
	// sink below zero pushes the eye deeper into the body
	const centre = at.copy().add(normal.copy().mul(-radius * sink));
	eye(prefix, [centre.x, centre.y, centre.z], radius, look, pupilScale);
}

/** an open mouth set into the body surface, facing along its normal */
export function mouthOn(body, prefix, x, z, width, height, options = {}) {
	const { at, normal } = surface(body, x, z);
	const facing = normal.copy().mul(-1).to_track_quat('Y', 'Z').to_euler();
	const cavity = material(`${prefix}Cavity`, [0.012, 0.03, 0.003], { rough: 0.6 });
	const tongueMat = material(`${prefix}Tongue`, [0.9, 0.18, 0.25], { rough: 0.35, coat: 0.5 });
	const tooth = material(`${prefix}Tooth`, [0.95, 0.97, 0.88], { rough: 0.25, coat: 0.6 });
	const root = D.objects.new(`${prefix}Mouth`, null);
	C.scene.collection.objects.link(root);
	root.location = at;
	root.rotation_euler = facing;
	// children are placed in the mouth's own space: x across, z up, -y out of the face
	const child = (ob, location) => {
		ob.parent = root;
		ob.location = location;
		return ob;
	};
	child(sphere(`${prefix}Hole`, [0, 0, 0], [width / 2, 0.05, height / 2], cavity), [0, 0.02, 0]);
	if (options.tongue !== false) {
		child(sphere(`${prefix}Tongue`, [0, 0, 0], [width * 0.3, 0.04, height * 0.2], tongueMat), [0, -0.02, -height * 0.25]);
	}
	const teeth = options.teeth ?? 2;
	for (let i = 0; i < teeth; i++) {
		const t = teeth === 1 ? 0 : i / (teeth - 1) - 0.5;
		const size = options.fangs ? width * 0.1 : width * 0.075;
		const toothOb = cone(`${prefix}Tooth${i}`, [0, 0, 0], size, size * 2.2, tooth, [Math.PI, 0, 0]);
		child(toothOb, [t * width * (options.fangs ? 0.7 : 0.35), -0.03, height * 0.5 - size]);
	}
	return root;
}

/** fur from thousands of thin tapered strands growing out of a roughly round body */
export async function strands(body, centre, mat, { count = 12000, length = 0.2, width = 0.012, seed = 3, bare = [] } = {}) {
	const mesh = await bulk.mesh_read({ object: body.name });
	const source = mesh.positions;
	const vertexCount = source.length / 3;
	let state = seed;
	const rand = () => {
		state = (state * 16807) % 2147483647;
		return state / 2147483647;
	};
	const positions = [];
	const faces = [];
	const sizes = [];
	const uvs = [];
	for (let n = 0; n < count; n++) {
		const v = Math.floor(rand() * vertexCount);
		const p = new Vector([source[v * 3], source[v * 3 + 1], source[v * 3 + 2]]);
		// around the face, given as [x, z, radius] on the front, fur stops at the radius and
		// grows back to full length over the same distance again
		let near = 1;
		for (const [bx, bz, r] of bare) {
			if (p.y >= 0) continue;
			const d = Math.hypot(p.x - bx, p.z - bz);
			near = Math.min(near, (d - r) / r);
		}
		if (near <= 0) continue;
		const out = p.copy().sub(new Vector(centre)).normalized();
		// a little droop and randomness so it reads as fur, not spikes
		const tilt = new Vector([rand() - 0.5, rand() - 0.5, rand() - 0.5]).mul(0.7);
		const dir = out.copy().add(tilt).add(new Vector([0, 0, -0.25])).normalized();
		const len = length * (0.6 + rand() * 0.6) * Math.min(1, 0.25 + near);
		const tip = p.copy().add(dir.copy().mul(len));
		const side = dir.cross(new Vector([0, 0, 1])).normalized().mul(width);
		const side2 = dir.cross(side).normalized().mul(width);
		const base = positions.length / 3;
		for (const q of [p.copy().add(side), p.copy().sub(side), p.copy().add(side2), tip]) positions.push(q.x, q.y, q.z);
		faces.push(base, base + 1, base + 3, base + 1, base + 2, base + 3, base + 2, base, base + 3);
		sizes.push(3, 3, 3);
		// v runs from 0 at the root to 1 at the tip; u is a random value per strand
		const shade = rand();
		uvs.push(shade, 0, shade, 0, shade, 1, shade, 0, shade, 0, shade, 1, shade, 0, shade, 0, shade, 1);
	}
	const furMesh = D.meshes.new('Fur');
	const ob = D.objects.new('Fur', furMesh);
	C.scene.collection.objects.link(ob);
	await bulk.mesh_upload({
		object: ob.name,
		positions: new Float32Array(positions),
		face_vertices: new Int32Array(faces),
		face_sizes: new Int32Array(sizes),
		uvs: new Float32Array(uvs),
	});
	furMesh.materials.append(mat);
	return ob;
}
