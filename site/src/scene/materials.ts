import * as THREE from "three";

/** Uniforms every material shares, so one update per frame reaches them all. */
export const shared = {
	uTime: { value: 0 },
	uLevel: { value: 0 },
	uFlash: { value: 0 },
};

const LIME = new THREE.Color(0.4678, 1, 0.0437);

// wrapped diffuse from a fixed key light so nothing goes fully black, a rim term,
// and emission brightest at the silhouette, pushing past 1.0 so it glows in the post pass
const vertex = /* glsl */ `
	varying vec3 vNormal;
	varying vec3 vView;

	void main() {
		vec4 viewPos = modelViewMatrix * vec4(position, 1.0);
		vNormal = normalize(normalMatrix * normal);
		vView = normalize(-viewPos.xyz);
		gl_Position = projectionMatrix * viewPos;
	}
`;

const fragment = /* glsl */ `
	uniform vec3 uColor;
	uniform vec3 uRim;
	uniform float uRimStrength;
	uniform float uEmit;
	uniform float uLevel;
	uniform float uFlash;
	varying vec3 vNormal;
	varying vec3 vView;

	void main() {
		vec3 n = normalize(vNormal);
		if (!gl_FrontFacing) n = -n;
		vec3 key = normalize(vec3(-0.45, 0.65, 0.6));
		float wrap = 0.45;
		float diffuse = max(0.0, (dot(n, key) + wrap) / (1.0 + wrap));
		float rim = pow(1.0 - max(0.0, dot(n, normalize(vView))), 3.0);
		vec3 color = uColor * (0.32 + 0.8 * diffuse);
		color += uRim * rim * uRimStrength * (1.0 + uLevel * 0.5);
		color += uColor * uEmit;
		color += uColor * uFlash * 0.35;
		gl_FragColor = vec4(color, 1.0);
	}
`;

export interface ToonOptions {
	color: THREE.ColorRepresentation | THREE.Color;
	rim?: THREE.ColorRepresentation | THREE.Color;
	rimStrength?: number;
	emit?: number;
}

export function toon(options: ToonOptions): THREE.RawShaderMaterial {
	const color =
		options.color instanceof THREE.Color ? options.color : new THREE.Color(options.color);
	const rim =
		options.rim instanceof THREE.Color ? options.rim : new THREE.Color(options.rim ?? 0xe6ffb8);
	return new THREE.RawShaderMaterial({
		vertexShader: `precision highp float;\nuniform mat4 modelViewMatrix;\nuniform mat4 projectionMatrix;\nuniform mat3 normalMatrix;\nattribute vec3 position;\nattribute vec3 normal;\n${vertex}`,
		fragmentShader: `precision highp float;\n${fragment}`,
		uniforms: {
			...shared,
			uColor: { value: color },
			uRim: { value: rim },
			uRimStrength: { value: options.rimStrength ?? 1.4 },
			uEmit: { value: options.emit ?? 0 },
		},
		side: THREE.DoubleSide,
	});
}

/** Materials for each part of the model, keyed by the material names exported from Blender. */
export function monsterMaterials(): Record<string, THREE.Material> {
	return {
		// the skin under the fur: dark, so gaps between strands read as depth
		Body: toon({ color: LIME.clone().multiplyScalar(0.32), rimStrength: 0.2 }),
		// kept just under full white so the eye reads clean without blooming
		CWhite: toon({ color: 0xd9dccf, rim: 0xb6ff3b, rimStrength: 0.12 }),
		CPupil: toon({ color: 0x050505, rim: 0x3a4d1a, rimStrength: 0.1 }),
		CGlint: toon({ color: 0xffffff, emit: 0.6, rimStrength: 0 }),
		MCavity: toon({ color: 0x0b1503, rimStrength: 0 }),
		MTongue: toon({ color: 0xff5a7a, rim: 0xffb3c2, rimStrength: 0.1 }),
		MTooth: toon({ color: 0xd9dccf, rimStrength: 0.1 }),
	};
}
