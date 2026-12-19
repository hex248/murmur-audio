// chunk: a rounded body with little curled horns, stubby legs, a belly patch and a toothy shout
import { blob, eyeOn, horn, LIME, material, mouthOn, PALE, sphere, stage, surface, toMesh } from './lib.js';

await ba.session.reset({ width: 1024, height: 1024 });
stage({ samples: 64 });
const body = material('Body', LIME, { rough: 0.45, coat: 0.3 });
const belly = material('Belly', PALE, { rough: 0.5 });
const hornMat = material('Horn', [0.08, 0.3, 0.01], { rough: 0.35, coat: 0.6 });

const shape = toMesh(
	blob('Body', [
		{ type: 'ELLIPSOID', co: [0, 0, 1.05], radius: 1.1, size: [0.85, 0.75, 1] },
		{ co: [-0.38, 0, 0.2], radius: 0.4 },
		{ co: [0.38, 0, 0.2], radius: 0.4 },
		{ co: [-0.95, -0.05, 0.95], radius: 0.35 },
		{ co: [0.95, -0.05, 0.95], radius: 0.35 },
	], body),
);
const patch = surface(shape, 0, 0.62);
sphere('Belly', [patch.at.x, patch.at.y + 0.12, patch.at.z], [0.5, 0.18, 0.38], belly);
horn('HornL', [-0.5, 0, 1.95], 0.14, 0.55, hornMat, [0.1, -0.5, 0.2], -1.2);
horn('HornR', [0.5, 0, 1.95], 0.14, 0.55, hornMat, [0.1, 0.5, -0.2], 1.2);
eyeOn(shape, 'L', -0.3, 1.5, 0.21, [0.1, -1, 0]);
eyeOn(shape, 'R', 0.3, 1.5, 0.21, [-0.1, -1, 0]);
mouthOn(shape, 'M', 0, 1.08, 0.55, 0.34, { teeth: 2, fangs: true });

return await ba.render.frame({ path: params.out, attach: 'none' });
