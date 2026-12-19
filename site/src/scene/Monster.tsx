import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { player } from "../audio/player.ts";
import { furShells } from "./fur.ts";
import { monsterMaterials, shared } from "./materials.ts";

const MODEL = "/models/fuzzball.glb";

/**
 * The fuzzball. His mouth opens with the output level, his body squashes on
 * loud sounds, his eye follows the pointer, and he blinks now and then.
 */
export function Monster() {
	const gltf = useLoader(GLTFLoader, MODEL, (loader) => {
		loader.setMeshoptDecoder(MeshoptDecoder);
	});
	const root = useRef<THREE.Group>(null);
	const pointer = useRef(new THREE.Vector2());
	const blink = useRef({ next: 2.5, until: 0 });
	const opening = useRef(0);

	const { scene, jaw, eye } = useMemo(() => {
		const model = gltf.scene.clone(true);
		const materials = monsterMaterials();
		model.traverse((object) => {
			if (object instanceof THREE.Mesh) {
				const name = (object.material as THREE.Material).name;
				object.material = materials[name] ?? materials.Body;
				object.frustumCulled = false;
				// the head's vertex colour marks the inside of the mouth; the exporter gives the
				// tongue a meaningless white one, which would darken it to black
				const color = object.geometry.getAttribute("color");
				if (color) {
					if (object.material === materials.Body) object.geometry.setAttribute("inside", color);
					object.geometry.deleteAttribute("color");
				}
			}
		});
		// soft shell fur grows from the body, kept clear of the face
		model.updateMatrixWorld(true);
		const eyeAt = new THREE.Vector3();
		const mouthAt = new THREE.Vector3();
		model.getObjectByName("Eye")?.getWorldPosition(eyeAt);
		model.getObjectByName("Mouth")?.getWorldPosition(mouthAt);
		model.traverse((object) => {
			if (object instanceof THREE.Mesh && object.material === materials.Body) {
				object.add(furShells(object, { eye: eyeAt, mouth: mouthAt }));
			}
		});
		// everything carrying the head's "Open" morph target: the head, its tongue and the fur
		const jaw: THREE.Mesh[] = [];
		model.traverse((object) => {
			if (object instanceof THREE.Mesh && object.morphTargetInfluences?.length) jaw.push(object);
		});
		return { scene: model, jaw, eye: model.getObjectByName("Eye") as THREE.Object3D };
	}, [gltf]);

	const baseEye = useMemo(() => eye.quaternion.clone(), [eye]);

	useEffect(() => {
		const onMove = (event: PointerEvent) => {
			pointer.current.set(
				(event.clientX / window.innerWidth) * 2 - 1,
				-(event.clientY / window.innerHeight) * 2 + 1,
			);
		};
		window.addEventListener("pointermove", onMove);
		return () => window.removeEventListener("pointermove", onMove);
	}, []);

	useFrame((state, delta) => {
		const t = state.clock.elapsedTime;
		const level = player.level();
		shared.uTime.value = t;
		shared.uLevel.value = level;
		shared.uFlash.value = Math.max(0, shared.uFlash.value - delta * 3);
		if (level > 0.9) shared.uFlash.value = Math.min(1, shared.uFlash.value + 0.15);

		// the jaw drops with the sound: lips just parted when quiet, wide open when loud
		opening.current += (Math.min(1, level * 1.1) - opening.current) * 0.5;
		for (const mesh of jaw)
			if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[0] = opening.current;

		// breathing bob, plus a squash and stretch that follows the sound
		const group = root.current;
		if (group) {
			const breathe = Math.sin(t * 1.6) * 0.025;
			group.position.y = breathe + level * 0.08;
			group.scale.set(1 + level * 0.05, 1 - level * 0.05 + breathe * 0.4, 1 + level * 0.05);
			group.rotation.z =
				Math.sin(t * 0.9) * 0.04 + (level > 0.3 ? Math.sin(t * 17) * level * 0.025 : 0);
			group.rotation.y = Math.sin(t * 0.5) * 0.12;
		}

		// the eye turns toward the pointer
		const look = new THREE.Euler(-pointer.current.y * 0.35, pointer.current.x * 0.55, 0);
		const target = baseEye.clone().multiply(new THREE.Quaternion().setFromEuler(look));
		eye.quaternion.slerp(target, 0.15);

		// blink: squash the eye shut for a moment every few seconds
		const b = blink.current;
		if (t > b.next) {
			b.until = t + 0.12;
			b.next = t + 2 + Math.random() * 4;
		}
		const shut = t < b.until ? 0.12 : 1;
		eye.scale.y += (shut - eye.scale.y) * 0.6;
	});

	return (
		<group ref={root}>
			<primitive object={scene} />
		</group>
	);
}
