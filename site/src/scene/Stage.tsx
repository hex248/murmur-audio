import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Engine } from "../useEngine.ts";
import { Monster } from "./Monster.tsx";
import { postMaterial } from "./post.ts";
import { Rings } from "./Rings.tsx";

/**
 * Renders the scene into a half-float target (so values above 1.0 survive for
 * the glow), then draws it to the canvas through the vhs post pass.
 */
function PostPass() {
	const { gl, scene, camera, size, viewport } = useThree();
	const target = useMemo(
		() =>
			new THREE.WebGLRenderTarget(1, 1, {
				type: THREE.HalfFloatType,
				depthBuffer: true,
				samples: 4,
			}),
		[],
	);
	const post = useMemo(() => {
		const material = postMaterial();
		const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
		quad.frustumCulled = false;
		const postScene = new THREE.Scene();
		postScene.add(quad);
		return { material, postScene, postCamera: new THREE.Camera() };
	}, []);

	useEffect(() => {
		const width = Math.max(1, Math.floor(size.width * viewport.dpr));
		const height = Math.max(1, Math.floor(size.height * viewport.dpr));
		target.setSize(width, height);
		post.material.uniforms.uResolution.value.set(width, height);
	}, [size, viewport.dpr, target, post]);

	useEffect(() => () => target.dispose(), [target]);

	// a priority above zero takes over rendering from react three fiber
	useFrame((state) => {
		post.material.uniforms.uTime.value = state.clock.elapsedTime;
		post.material.uniforms.tScene.value = target.texture;
		gl.setRenderTarget(target);
		gl.clear();
		gl.render(scene, camera);
		gl.setRenderTarget(null);
		gl.render(post.postScene, post.postCamera);
	}, 1);

	return null;
}

export function Stage({ engine }: { engine: Engine }) {
	// stop drawing when the stage is scrolled out of view
	const container = useRef<HTMLDivElement>(null);
	const [visible, setVisible] = useState(true);
	useEffect(() => {
		const element = container.current;
		if (!element) return;
		const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
		observer.observe(element);
		return () => observer.disconnect();
	}, []);

	return (
		<div ref={container} className="absolute inset-0">
			<Canvas
				frameloop={visible ? "always" : "never"}
				dpr={[1, 1.5]}
				flat
				linear
				gl={{ antialias: false, alpha: false }}
				camera={{ position: [0, 1.0, 6.2], fov: 32, near: 0.1, far: 50 }}
				onCreated={({ gl, camera }) => {
					gl.setClearColor(0x000000, 1);
					camera.lookAt(0, 0.95, 0);
				}}
			>
				<Suspense fallback={null}>
					<Monster />
					<Rings />
				</Suspense>
				<PostPass />
			</Canvas>
			{!engine.unlocked ? (
				<button
					type="button"
					onClick={engine.play}
					className="absolute inset-x-0 bottom-3 mx-auto w-fit text-xs uppercase tracking-[0.3em] text-lime hover:text-paper animate-pulse"
				>
					click to wake him up
				</button>
			) : null}
		</div>
	);
}
