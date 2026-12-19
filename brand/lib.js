import bpy from 'bpy';
import { Vector } from 'mathutils';

const D = bpy.data;
const C = bpy.context;

// square render on the gpu with cycles. graphic marks show colours exactly as set
export function setup({ samples = 96, graphic = false } = {}) {
	const scene = C.scene;
	scene.render.engine = 'CYCLES';
	scene.cycles.device = 'GPU';
	scene.cycles.samples = samples;
	scene.cycles.use_denoising = true;
	scene.render.film_transparent = true;
	if (graphic) {
		scene.view_settings.view_transform = 'Standard';
		scene.view_settings.look = 'None';
	} else {
		scene.view_settings.view_transform = 'AgX';
		scene.view_settings.look = 'AgX - Medium High Contrast';
	}
}

export function camera({ location = [0, -10, 0], target = [0, 0, 0], lens = 85, ortho = 0 } = {}) {
	const data = D.cameras.new('Cam');
	data.lens = lens;
	if (ortho) {
		data.type = 'ORTHO';
		data.ortho_scale = ortho;
	}
	const cam = D.objects.new('Cam', data);
	C.scene.collection.objects.link(cam);
	cam.location = location;
	cam.rotation_euler = new Vector(target).sub(new Vector(location)).to_track_quat('-Z', 'Y').to_euler();
	C.scene.camera = cam;
	return cam;
}

export function assign(ob, mat) {
	ob.data.materials.clear();
	ob.data.materials.append(mat);
	return ob;
}

// a flat, unlit colour filling the whole frame behind the mark
export function backdrop(color, { y = 1, size = 40 } = {}) {
	const mat = D.materials.new('Backdrop');
	mat.use_nodes = true;
	const tree = mat.node_tree;
	tree.nodes.clear();
	const emit = tree.nodes.new('ShaderNodeEmission');
	emit.inputs.get('Color').default_value = [...color, 1];
	emit.inputs.get('Strength').default_value = 1;
	const out = tree.nodes.new('ShaderNodeOutputMaterial');
	tree.links.new(emit.outputs.get('Emission'), out.inputs.get('Surface'));
	bpy.ops.mesh.primitive_plane_add({ size, location: [0, y, 0], rotation: [Math.PI / 2, 0, 0] });
	const ob = C.object;
	ob.name = 'Backdrop';
	return assign(ob, mat);
}
