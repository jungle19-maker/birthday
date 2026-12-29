import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import {
  DRACO_DECODER_PATH,
  ENVIRONMENT_ASSETS,
  TEXTURE_ASSETS,
} from '../assets/assetManifest';

export interface BirthdayRoomProps {
  position?: [number, number, number];
  scale?: number;
  receiveShadow?: boolean;
  reducedMotion?: boolean;
}

const FAIRY_BULB_COUNT = 16;

function FairyLightSwag({
  yStart = 3.55,
  z = -3.85,
  span = 7.4,
  sag = 0.55,
  glowTex,
  reducedMotion,
}: {
  yStart?: number;
  z?: number;
  span?: number;
  sag?: number;
  glowTex: THREE.Texture;
  reducedMotion: boolean;
}) {
  const bulbsRef = useRef<THREE.Group>(null);

  const bulbs = useMemo(() => {
    const pts: Array<{ pos: [number, number, number]; phase: number; color: string }> = [];
    const palette = ['#fef08a', '#fed7aa', '#fde047', '#fef3c7'];
    for (let i = 0; i < FAIRY_BULB_COUNT; i++) {
      const t = i / (FAIRY_BULB_COUNT - 1);
      const x = (t - 0.5) * span;
      const drop = Math.sin(t * Math.PI) * sag;
      pts.push({
        pos: [x, yStart - drop, z + Math.sin(t * Math.PI) * 0.32],
        phase: i * 0.75,
        color: palette[i % palette.length],
      });
    }
    return pts;
  }, [yStart, z, span, sag]);

  const cordGeom = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(
      bulbs.map((b) => new THREE.Vector3(b.pos[0], b.pos[1] + 0.045, b.pos[2]))
    );
    return new THREE.TubeGeometry(curve, 32, 0.009, 6, false);
  }, [bulbs]);

  useEffect(() => () => cordGeom.dispose(), [cordGeom]);

  useFrame((state) => {
    if (reducedMotion || !bulbsRef.current) return;
    const t = state.clock.elapsedTime;
    bulbsRef.current.children.forEach((child, idx) => {
      const s = 0.9 + Math.sin(t * 2.8 + idx * 0.85) * 0.14;
      child.scale.setScalar(s);
    });
  });

  return (
    <group>
      <mesh geometry={cordGeom}>
        <meshStandardMaterial color="#1e293b" roughness={0.8} />
      </mesh>
      <group ref={bulbsRef}>
        {bulbs.map((b, idx) => (
          <group key={idx} position={b.pos}>
            <mesh>
              <sphereGeometry args={[0.048, 12, 12]} />
              <meshBasicMaterial color={b.color} />
            </mesh>
            <sprite scale={[0.38, 0.38, 1]}>
              <spriteMaterial
                map={glowTex}
                color={b.color}
                transparent
                opacity={0.55}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
              />
            </sprite>
          </group>
        ))}
      </group>
    </group>
  );
}

export const BirthdayRoom: React.FC<BirthdayRoomProps> = ({
  position = [0, 0, 0],
  scale = 1,
  receiveShadow = true,
  reducedMotion = false,
}) => {
  const gltf = useGLTF(ENVIRONMENT_ASSETS.birthdayRoom.path, DRACO_DECODER_PATH);
  const [woodAlbedo, woodRoughness, glowTex] = useTexture([
    TEXTURE_ASSETS.woodFloorAlbedo,
    TEXTURE_ASSETS.woodFloorRoughness,
    TEXTURE_ASSETS.particleGlow,
  ]);
  const haloRef = useRef<THREE.Object3D | null>(null);

  const roomScene = useMemo(() => {
    woodAlbedo.colorSpace = THREE.SRGBColorSpace;
    woodAlbedo.wrapS = woodAlbedo.wrapT = THREE.RepeatWrapping;
    woodAlbedo.repeat.set(4.5, 4.5);

    woodRoughness.colorSpace = THREE.NoColorSpace;
    woodRoughness.wrapS = woodRoughness.wrapT = THREE.RepeatWrapping;
    woodRoughness.repeat.set(4.5, 4.5);

    const tableWoodAlbedo = woodAlbedo.clone();
    tableWoodAlbedo.repeat.set(2.2, 1.3);
    tableWoodAlbedo.needsUpdate = true;

    const tableWoodRough = woodRoughness.clone();
    tableWoodRough.repeat.set(2.2, 1.3);
    tableWoodRough.needsUpdate = true;

    const cloned = gltf.scene.clone(true);
    haloRef.current = cloned.getObjectByName('Room_NeonHalo') ?? null;

    cloned.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      mesh.receiveShadow = receiveShadow;
      mesh.castShadow =
        mesh.name !== 'Room_WoodFloor' &&
        mesh.name !== 'Room_OuterSkirt' &&
        mesh.name !== 'Room_Rug';

      if (mesh.name === 'Room_WoodFloor' && mesh.material instanceof THREE.MeshStandardMaterial) {
        const mat = mesh.material.clone();
        mat.map = woodAlbedo;
        mat.roughnessMap = woodRoughness;
        mat.roughness = 0.56;
        mat.metalness = 0.06;
        mat.needsUpdate = true;
        mesh.material = mat;
      }

      if (mesh.name === 'Room_WoodenTableTop' && mesh.material instanceof THREE.MeshStandardMaterial) {
        const mat = mesh.material.clone();
        mat.map = tableWoodAlbedo;
        mat.roughnessMap = tableWoodRough;
        mat.color.set('#b77b52');
        mat.roughness = 0.34;
        mat.metalness = 0.08;
        mat.needsUpdate = true;
        mesh.material = mat;
      }
    });
    return { cloned, tableWoodAlbedo, tableWoodRough };
  }, [gltf.scene, woodAlbedo, woodRoughness, receiveShadow]);

  useEffect(() => {
    return () => {
      roomScene.tableWoodAlbedo.dispose();
      roomScene.tableWoodRough.dispose();
      roomScene.cloned.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (
            (mesh.name === 'Room_WoodFloor' || mesh.name === 'Room_WoodenTableTop') &&
            mesh.material instanceof THREE.Material
          ) {
            mesh.material.dispose();
          }
        }
      });
    };
  }, [roomScene]);

  useFrame((state) => {
    if (reducedMotion || !haloRef.current) return;
    const pulse = 1 + Math.sin(state.clock.elapsedTime * 1.4) * 0.025;
    haloRef.current.scale.setScalar(pulse);
  });

  return (
    <group position={position} scale={scale}>
      <primitive object={roomScene.cloned} />

      {/* Warm golden halo wash behind circular backdrop crest */}
      <sprite position={[0.04, 1.94, -5.05]} scale={[3.0, 3.0, 1]}>
        <spriteMaterial
          map={glowTex}
          color="#fbbf24"
          transparent
          opacity={0.34}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </sprite>

      {/* Soft warm entrance doorway glow pool */}
      <sprite position={[-2.25, 1.5, -4.15]} scale={[2.4, 3.0, 1]}>
        <spriteMaterial
          map={glowTex}
          color="#6366f1"
          transparent
          opacity={0.22}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </sprite>

      {/* Multi-depth overhead fairy light strands framing background & midground */}
      <FairyLightSwag yStart={3.92} z={-4.4} span={8.6} sag={0.52} glowTex={glowTex} reducedMotion={reducedMotion} />
      <FairyLightSwag yStart={4.08} z={-2.1} span={7.4} sag={0.40} glowTex={glowTex} reducedMotion={reducedMotion} />
    </group>
  );
};
