import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { shared } from "./materials.ts";

const COUNT = 6;

/**
 * Rings of sound that leave the mouth on loud moments, grow and fade, drawn
 * bright enough to glow in the post pass.
 */
export function Rings() {
	const group = useRef<THREE.Group>(null);
	const state = useRef({ next: 0, cooldown: 0, last: 0 });

	const rings = useMemo(
		() =>
			Array.from({ length: COUNT }, () => {
				const material = new THREE.MeshBasicMaterial({
					color: new THREE.Color(0.7, 1.6, 0.2),
					transparent: true,
					opacity: 0,
					depthWrite: false,
					side: THREE.DoubleSide,
				});
				const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.016, 6, 64), material);
				mesh.userData.age = Infinity;
				return mesh;
			}),
		[],
	);

	useFrame((_, delta) => {
		// the monster samples the level once per frame; reuse it rather than sampling again
		const level = shared.uLevel.value;
		const s = state.current;
		s.cooldown -= delta;
		// a new ring on each rising peak
		if (level > 0.45 && level > s.last + 0.03 && s.cooldown <= 0) {
			const ring = rings[s.next % COUNT];
			ring.userData.age = 0;
			ring.userData.strength = Math.min(1, level * 1.3);
			s.next++;
			s.cooldown = 0.12;
		}
		s.last = level;

		for (const ring of rings) {
			ring.userData.age += delta;
			const age = ring.userData.age;
			const material = ring.material as THREE.MeshBasicMaterial;
			if (age > 1.4) {
				material.opacity = 0;
				continue;
			}
			const scale = 1 + age * 2;
			ring.scale.setScalar(scale);
			ring.position.z = 0.75 + age * 0.9;
			material.opacity = (1 - age / 1.4) ** 2 * ring.userData.strength;
		}
	});

	return (
		<group ref={group} position={[0.02, 0.74, 0]}>
			{rings.map((ring) => (
				<primitive key={ring.uuid} object={ring} />
			))}
		</group>
	);
}
