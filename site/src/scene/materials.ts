import * as THREE from "three";

/** Uniforms every material shares, so one update per frame reaches them all. */
export const shared = {
	uTime: { value: 0 },
	uLevel: { value: 0 },
	uFlash: { value: 0 },
};

const LIME = new THREE.Color(0.4678, 1, 0.0437);

/**
 * Classic three-point lighting, in view space so it stays fixed to the camera:
 * a key light front-left at about eye level, a softer fill from the front-right
 * that lifts the key's shadows, and a back light from behind and above that
 * edges the silhouette against the black. `light.x` is the front lighting,
 * `light.y` the back light; both include a little wrap so nothing goes black.
 */
export const threePointLight = /* glsl */ `
	vec2 threePointLight(vec3 n, vec3 view) {
		vec3 key = normalize(vec3(-0.55, 0.2, 0.8));
		vec3 fill = normalize(vec3(0.7, -0.05, 0.7));
		vec3 back = normalize(vec3(0.25, 0.55, -0.8));
		float keyLight = max(0.0, (dot(n, key) + 0.35) / 1.35);
		float fillLight = max(0.0, (dot(n, fill) + 0.5) / 1.5);
		// the back light only reaches surfaces turning away from the camera, so it reads as an edge
		float edge = pow(1.0 - max(0.0, dot(n, view)), 2.0);
		float backLight = max(0.0, dot(n, back) + 0.35) * edge;
		return vec2(0.14 + keyLight * 0.75 + fillLight * 0.32, backLight);
	}
`;

// three-point lighting, a back-light edge, and optional emission. follows morph targets
// (the head's open mouth), and darkens towards uInside by the model's `inside` attribute
const vertex = /* glsl */ `
	#include <morphtarget_pars_vertex>
	attribute vec4 inside;
	varying vec3 vNormal;
	varying vec3 vView;
	varying float vInside;

	void main() {
		vec3 transformed = vec3(position);
		vec3 objectNormal = vec3(normal);
		#include <morphnormal_vertex>
		#include <morphtarget_vertex>
		vec4 viewPos = modelViewMatrix * vec4(transformed, 1.0);
		vNormal = normalize(normalMatrix * objectNormal);
		vView = normalize(-viewPos.xyz);
		vInside = inside.r;
		gl_Position = projectionMatrix * viewPos;
	}
`;

const fragment = /* glsl */ `
	uniform vec3 uColor;
	uniform vec3 uInside;
	uniform vec3 uRim;
	uniform float uRimStrength;
	uniform float uEmit;
	uniform float uLevel;
	uniform float uFlash;
	varying vec3 vNormal;
	varying vec3 vView;
	varying float vInside;

	void main() {
		vec3 n = normalize(vNormal);
		if (!gl_FrontFacing) n = -n;
		vec2 light = threePointLight(n, normalize(vView));
		vec3 color = mix(uColor, uInside, vInside) * light.x;
		color += uRim * light.y * uRimStrength * (1.0 - vInside) * (1.0 + uLevel * 0.5);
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
	/** colour where the model's `inside` attribute is 1, such as the inside of the mouth */
	inside?: THREE.ColorRepresentation;
}

export function toon(options: ToonOptions): THREE.ShaderMaterial {
	const color =
		options.color instanceof THREE.Color ? options.color : new THREE.Color(options.color);
	const rim =
		options.rim instanceof THREE.Color ? options.rim : new THREE.Color(options.rim ?? 0xe6ffb8);
	return new THREE.ShaderMaterial({
		vertexShader: vertex,
		fragmentShader: `${threePointLight}\n${fragment}`,
		uniforms: {
			...shared,
			uColor: { value: color },
			uInside: { value: new THREE.Color(options.inside ?? 0x000000) },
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
		Body: toon({ color: LIME.clone().multiplyScalar(0.55), rimStrength: 0.2, inside: 0x1c0306 }),
		// kept just under full white so the eye reads clean without blooming
		CWhite: toon({ color: 0xd9dccf, rim: 0xb6ff3b, rimStrength: 0.12 }),
		CPupil: toon({ color: 0x050505, rim: 0x3a4d1a, rimStrength: 0.1 }),
		CGlint: toon({ color: 0xffffff, emit: 0.6, rimStrength: 0 }),
		MTongue: toon({ color: 0xff5a7a, rim: 0xffb3c2, rimStrength: 0.1 }),
		MTooth: toon({ color: 0xd9dccf, rimStrength: 0.1 }),
	};
}
