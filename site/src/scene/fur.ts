import * as THREE from "three";
import { shared, threePointLight } from "./materials.ts";

const LAYERS = 24;

/**
 * Soft, short fur by shell texturing: the body is drawn again in thin layers,
 * each pushed a little further out along the surface. Every layer keeps only
 * small round dots from a per-strand pattern, and the dots shrink towards the
 * tips, so the stack reads as a dense, velvety coat.
 */
export function furShells(
	body: THREE.Mesh,
	options: { eye: THREE.Vector3; mouth: THREE.Vector3 },
): THREE.Mesh {
	const geometry = new THREE.InstancedBufferGeometry();
	geometry.index = body.geometry.index;
	geometry.setAttribute("position", body.geometry.getAttribute("position"));
	geometry.setAttribute("normal", body.geometry.getAttribute("normal"));
	geometry.setAttribute("inside", body.geometry.getAttribute("inside"));
	// the shells follow the head's morph targets, so the fur moves with the mouth
	geometry.morphAttributes = body.geometry.morphAttributes;
	geometry.morphTargetsRelative = body.geometry.morphTargetsRelative;
	const layers = new Float32Array(LAYERS);
	for (let i = 0; i < LAYERS; i++) layers[i] = (i + 1) / LAYERS;
	geometry.setAttribute("aLayer", new THREE.InstancedBufferAttribute(layers, 1));
	geometry.instanceCount = LAYERS;

	const material = new THREE.ShaderMaterial({
		uniforms: {
			...shared,
			uLength: { value: 0.075 },
			uDensity: { value: 75 },
			uEye: { value: options.eye },
			uMouth: { value: options.mouth },
			uColor: { value: new THREE.Color(0.4678, 1, 0.0437) },
			uTip: { value: new THREE.Color(0.75, 1, 0.42) },
		},
		vertexShader: /* glsl */ `
			#include <morphtarget_pars_vertex>
			attribute float aLayer;
			attribute vec4 inside;
			uniform float uLength;
			uniform float uTime;
			uniform float uLevel;
			uniform vec3 uEye;
			uniform vec3 uMouth;
			varying vec3 vBase;
			varying vec3 vNormal;
			varying vec3 vView;
			varying float vHeight;

			void main() {
				vec3 transformed = vec3(position);
				vec3 objectNormal = vec3(normal);
				#include <morphnormal_vertex>
				#include <morphtarget_vertex>
				vec3 world = (modelMatrix * vec4(transformed, 1.0)).xyz;
				// fur gets shorter near the eye and mouth but never stops, so there's no bare skin
				// around either; the mouth's zone is a wide, short oval that follows its shape
				float eyeFur = mix(0.35, 1.0, smoothstep(0.44, 0.66, distance(world, uEye)));
				vec3 fromMouth = (world - uMouth) * vec3(1.0, 2.2, 1.0);
				float mouthFur = mix(0.3, 1.0, smoothstep(0.3, 0.46, length(fromMouth)));
				float face = eyeFur * mouthFur;
				// and thins to nothing where the lips roll into the mouth
				float lip = inside.g;
				float len = uLength * face * (1.0 - lip) * (1.0 + uLevel * 0.35);
				vec3 p = transformed + objectNormal * aLayer * len;
				vec4 shell = modelMatrix * vec4(p, 1.0);
				// the outer layers droop under gravity and sway a little, so it moves like fur
				float bend = aLayer * aLayer;
				shell.y -= bend * len * 0.55;
				shell.x += sin(uTime * 1.4 + world.y * 3.0) * bend * 0.008;
				vec4 viewPos = viewMatrix * shell;
				vBase = position;
				vNormal = normalize(normalMatrix * objectNormal);
				vView = normalize(-viewPos.xyz);
				// none grows inside the mouth
				vHeight = face > 0.02 && lip < 0.95 && inside.r < 0.02 ? aLayer : 2.0;
				gl_Position = projectionMatrix * viewPos;
			}
		`,
		fragmentShader: /* glsl */ `
			uniform float uDensity;
			uniform vec3 uColor;
			uniform vec3 uTip;
			uniform float uLevel;
			uniform float uFlash;
			varying vec3 vBase;
			varying vec3 vNormal;
			varying vec3 vView;
			varying float vHeight;

			${threePointLight}

			vec3 hash3(vec3 p) {
				p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
				return fract(sin(p) * 43758.5453);
			}

			void main() {
				if (vHeight > 1.0) discard;
				// one strand per cell of a fine grid on the surface, jittered, each its own length
				vec3 q = vBase * uDensity;
				vec3 cell = floor(q);
				vec3 rnd = hash3(cell);
				float strandLength = 0.55 + 0.45 * rnd.x;
				vec3 centre = 0.5 + (rnd - 0.5) * 0.6;
				float radius = 0.62 * (1.0 - vHeight / strandLength);
				if (vHeight > strandLength || distance(fract(q), centre) > radius) discard;

				vec3 n = normalize(vNormal);
				vec2 light = threePointLight(n, normalize(vView));
				// dark down at the roots, lighter and softer at the tips
				float depth = mix(0.3, 1.0, vHeight);
				vec3 color = mix(uColor, uTip, vHeight * vHeight * 0.6) * light.x * depth;
				// the back light catches the fur tips around the outline
				color += uTip * light.y * vHeight * (0.45 + uLevel * 0.2);
				color += uColor * uFlash * 0.35;
				gl_FragColor = vec4(color, 1.0);
			}
		`,
		side: THREE.FrontSide,
	});

	const mesh = new THREE.Mesh(geometry, material);
	mesh.updateMorphTargets();
	mesh.frustumCulled = false;
	return mesh;
}
