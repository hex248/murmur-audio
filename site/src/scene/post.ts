import * as THREE from "three";

/**
 * Size of one "tape pixel" in drawing-buffer pixels. The VHS effects are measured
 * in these so they keep the scale they were tuned at, without pixelating the frame.
 */
const TAPE_PIXEL = 3;

/**
 * The post pass, in the order the VHS style guide gives: per-line wobble with a
 * rolling tracking band, sharp luma with smeared chroma, glow, tape tone, grain,
 * dropout streaks and a vignette. The glow is a golden-angle spiral of taps over a
 * disc, thresholded on luminance and keeping hue, so anything a material pushes
 * above 1.0 (the eye's glint, sound rings) glows in its own colour.
 */
export function postMaterial(): THREE.ShaderMaterial {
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

			const float TAPE_PIXEL = ${TAPE_PIXEL.toFixed(1)};
			const mat3 RGB_TO_YIQ = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312);
			const mat3 YIQ_TO_RGB = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703);

			float hash(vec2 p) {
				return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
			}

			// horizontal offset for this scanline: slow wobble, per-line jitter and a
			// tracking band that rolls up the screen
			float lineOffset(vec2 uv, float row, float t, out float band) {
				float offset = (sin(uv.y * 11.0 + t * 1.3) + 0.5 * sin(uv.y * 29.0 - t * 2.1)) * 0.0012;
				offset += (hash(vec2(row, floor(t * 24.0))) - 0.5) * 0.0025;
				band = smoothstep(0.05, 0.0, abs(uv.y - fract(t * 0.06)));
				offset += band * (hash(vec2(row, fract(t))) - 0.5) * 0.012;
				return offset;
			}

			// full-detail luma with chroma smeared and shifted right, the way tape
			// stores colour at a fraction of the luma bandwidth
			vec3 tapeSample(vec2 uv) {
				float px = TAPE_PIXEL / uResolution.x;
				float luma = (RGB_TO_YIQ * texture2D(tScene, uv).rgb).x;
				vec2 chroma = vec2(0.0);
				for (int i = 0; i < 4; i++) {
					chroma += (RGB_TO_YIQ * texture2D(tScene, uv - vec2((float(i) + 0.5) * px, 0.0)).rgb).yz;
				}
				return max(YIQ_TO_RGB * vec3(luma, chroma / 4.0), 0.0);
			}

			void main() {
				float t = uTime;
				float row = floor(vUv.y * uResolution.y / TAPE_PIXEL);
				float band;
				vec2 uv = vUv;
				uv.x += lineOffset(vUv, row, t, band);
				vec3 color = tapeSample(uv);

				// a random rotation per pixel turns sampling bands into fine grain
				vec3 glow = vec3(0.0);
				float total = 0.0;
				float spin = hash(gl_FragCoord.xy + fract(t)) * 6.2831;
				float radius = uResolution.y * 0.035;
				for (int i = 0; i < 24; i++) {
					float f = float(i) + 0.5;
					float r = sqrt(f / 24.0);
					float a = f * 2.39996 + spin;
					vec2 tap = uv + vec2(cos(a), sin(a)) * r * radius / uResolution;
					vec3 s = texture2D(tScene, tap).rgb;
					float lum = dot(s, vec3(0.299, 0.587, 0.114));
					float w = 1.0 - r * 0.75;
					glow += s * smoothstep(1.1, 2.0, lum) * w;
					total += w;
				}
				color += glow / total * 1.2;

				// washed-out tape tone: slightly desaturated, lifted blacks, cool shadows
				float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
				color = mix(vec3(luma), color, 0.85);
				color = color * 0.95 + vec3(0.0012, 0.0008, 0.002);

				// animated grain, stronger inside the tracking band
				float grain = hash(gl_FragCoord.xy + fract(t * 7.0) * 113.0) - 0.5;
				color += grain * (0.005 + band * 0.012);

				// rare white dropout streaks across a single line
				float dropout = step(0.9993, hash(vec2(row, floor(t * 15.0))));
				float streak = hash(vec2(floor(vUv.x * 12.0), row + floor(t * 15.0)));
				color += dropout * streak * 0.35;

				vec2 centred = vUv - 0.5;
				color *= 1.0 - dot(centred, centred) * 0.6;

				gl_FragColor = vec4(max(color, 0.0), 1.0);
			}
		`,
		depthTest: false,
		depthWrite: false,
	});
}
