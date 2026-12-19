import * as THREE from "three";

/**
 * The post pass: a single-pass glow. A golden-angle spiral of taps over a disc,
 * thresholded on luminance and keeping hue, so anything a material pushes above
 * 1.0 (rims, the eye's glint, sound rings) glows in its own colour.
 */
export function glowMaterial(): THREE.ShaderMaterial {
	return new THREE.ShaderMaterial({
		uniforms: {
			tScene: { value: null },
			uResolution: { value: new THREE.Vector2(1, 1) },
			uTime: { value: 0 },
		},
		vertexShader: /* glsl */ `
			varying vec2 vUv;
			void main() {
				vUv = uv;
				gl_Position = vec4(position.xy, 0.0, 1.0);
			}
		`,
		fragmentShader: /* glsl */ `
			precision highp float;
			uniform sampler2D tScene;
			uniform vec2 uResolution;
			uniform float uTime;
			varying vec2 vUv;

			float hash(vec2 p) {
				return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
			}

			void main() {
				vec3 color = texture2D(tScene, vUv).rgb;

				// a random rotation per pixel turns sampling bands into fine grain
				vec3 glow = vec3(0.0);
				float total = 0.0;
				float spin = hash(gl_FragCoord.xy + fract(uTime)) * 6.2831;
				float radius = uResolution.y * 0.035;
				for (int i = 0; i < 24; i++) {
					float f = float(i) + 0.5;
					float r = sqrt(f / 24.0);
					float a = f * 2.39996 + spin;
					vec2 tap = vUv + vec2(cos(a), sin(a)) * r * radius / uResolution;
					vec3 s = texture2D(tScene, tap).rgb;
					float lum = dot(s, vec3(0.299, 0.587, 0.114));
					float w = 1.0 - r * 0.75;
					glow += s * smoothstep(1.1, 2.0, lum) * w;
					total += w;
				}
				color += glow / total * 1.2;

				gl_FragColor = vec4(max(color, 0.0), 1.0);
			}
		`,
		depthTest: false,
		depthWrite: false,
	});
}
