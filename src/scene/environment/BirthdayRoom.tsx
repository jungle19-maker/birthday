import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { ENVIRONMENT_ASSETS, TEXTURE_ASSETS } from '../assets/assetManifest';
import { useOptimizedGLTF } from '../assets/configureLoaders';

export interface BirthdayRoomProps {
  position?: [number, number, number];
  scale?: number;
  receiveShadow?: boolean;
  reducedMotion?: boolean;
  isLowPower?: boolean;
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
  const bulbsInstRef = useRef<THREE.InstancedMesh>(null);
  const halosInstRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const bulbs = useMemo(() => {
    const pts: Array<{ pos: [number, number, number]; phase: number; color: string }> = [];
    const palette = ['#fef08a', '#fed7aa', '#fde047', '#fef3c7'];
    for (let i = 0; i < FAIRY_BULB_COUNT; i++) {
      const t = i / (FAIRY_BULB_COUNT - 1);
      const x = (t - 0.5) * span;
      const drop = Math.sin(t * Math.PI) * sag;
      pts.push({
        pos: [x, yStart - drop, z + Math.sin(t * Math.PI) * 0.32],
        phase: i * 0.85,
        color: palette[i % palette.length],
      });
    }
    return pts;
  }, [yStart, z, span, sag]);

  const cordGeom = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(
      bulbs.map((b) => new THREE.Vector3(b.pos[0], b.pos[1] + 0.045, b.pos[2]))
    );
    return new THREE.TubeGeometry(curve, 24, 0.009, 6, false);
  }, [bulbs]);

  useEffect(() => {
    const bInst = bulbsInstRef.current;
    const hInst = halosInstRef.current;
    const c = new THREE.Color();
    bulbs.forEach((b, idx) => {
      c.set(b.color);
      dummy.position.set(b.pos[0], b.pos[1], b.pos[2]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      if (bInst) {
        bInst.setMatrixAt(idx, dummy.matrix);
        bInst.setColorAt(idx, c);
      }
      if (hInst) {
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        hInst.setMatrixAt(idx, dummy.matrix);
        hInst.setColorAt(idx, c);
      }
    });
    if (bInst) {
      bInst.instanceMatrix.needsUpdate = true;
      if (bInst.instanceColor) bInst.instanceColor.needsUpdate = true;
    }
    if (hInst) {
      hInst.instanceMatrix.needsUpdate = true;
      if (hInst.instanceColor) hInst.instanceColor.needsUpdate = true;
    }
  }, [bulbs, dummy]);

  useEffect(() => {
    return () => {
      cordGeom.dispose();
    };
  }, [cordGeom]);

  useEffect(() => {
    const bInst = bulbsInstRef.current;
    const hInst = halosInstRef.current;
    return () => {
      bInst?.geometry?.dispose();
      if (bInst?.material && !Array.isArray(bInst.material)) bInst.material.dispose();
      hInst?.geometry?.dispose();
      if (hInst?.material && !Array.isArray(hInst.material)) hInst.material.dispose();
    };
  }, []);

  useFrame((state) => {
    if (reducedMotion || !bulbsInstRef.current || !halosInstRef.current) return;
    const t = state.clock.elapsedTime;
    for (let idx = 0; idx < bulbs.length; idx++) {
      const b = bulbs[idx];
      const s = 0.9 + Math.sin(t * 2.8 + b.phase) * 0.14;
      dummy.position.set(b.pos[0], b.pos[1], b.pos[2]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      bulbsInstRef.current.setMatrixAt(idx, dummy.matrix);
      halosInstRef.current.setMatrixAt(idx, dummy.matrix);
    }
    bulbsInstRef.current.instanceMatrix.needsUpdate = true;
    halosInstRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <mesh geometry={cordGeom}>
        <meshStandardMaterial color="#1e293b" roughness={0.8} />
      </mesh>
      <instancedMesh ref={bulbsInstRef} args={[undefined, undefined, FAIRY_BULB_COUNT]}>
        <sphereGeometry args={[0.048, 10, 10]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={halosInstRef} args={[undefined, undefined, FAIRY_BULB_COUNT]}>
        <planeGeometry args={[0.38, 0.38]} />
        <meshBasicMaterial
          map={glowTex}
          transparent
          opacity={0.55}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </instancedMesh>
    </group>
  );
}

export const BirthdayRoom: React.FC<BirthdayRoomProps> = ({
  position = [0, 0, 0],
  scale = 1,
  receiveShadow = true,
  reducedMotion = false,
  isLowPower = false,
}) => {
  const gltf = useOptimizedGLTF(ENVIRONMENT_ASSETS.birthdayRoom.path);
  const [woodAlbedo, woodNormal, woodRoughness, glowTex] = useTexture([
    TEXTURE_ASSETS.woodFloorAlbedo,
    TEXTURE_ASSETS.woodFloorNormal,
    TEXTURE_ASSETS.woodFloorRoughness,
    TEXTURE_ASSETS.particleGlow,
  ]);
  const haloRef = useRef<THREE.Object3D | null>(null);

  const roomScene = useMemo(() => {
    woodAlbedo.colorSpace = THREE.SRGBColorSpace;
    woodAlbedo.wrapS = woodAlbedo.wrapT = THREE.RepeatWrapping;
    woodAlbedo.repeat.set(4.5, 4.5);

    woodNormal.colorSpace = THREE.NoColorSpace;
    woodNormal.wrapS = woodNormal.wrapT = THREE.RepeatWrapping;
    woodNormal.repeat.set(4.5, 4.5);

    woodRoughness.colorSpace = THREE.NoColorSpace;
    woodRoughness.wrapS = woodRoughness.wrapT = THREE.RepeatWrapping;
    woodRoughness.repeat.set(4.5, 4.5);

    const tableWoodAlbedo = woodAlbedo.clone();
    tableWoodAlbedo.repeat.set(2.2, 1.3);
    tableWoodAlbedo.needsUpdate = true;

    const tableWoodNormal = woodNormal.clone();
    tableWoodNormal.repeat.set(2.2, 1.3);
    tableWoodNormal.needsUpdate = true;

    const tableWoodRough = woodRoughness.clone();
    tableWoodRough.repeat.set(2.2, 1.3);
    tableWoodRough.needsUpdate = true;

    const cloned = gltf.scene.clone(true);
    haloRef.current = cloned.getObjectByName('Room_NeonHalo') ?? null;

    const disposables: THREE.Material[] = [];

    cloned.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      mesh.receiveShadow = receiveShadow;
      mesh.castShadow =
        !isLowPower &&
        mesh.name !== 'Room_WoodFloor' &&
        mesh.name !== 'Room_OuterSkirt' &&
        mesh.name !== 'Room_Rug';

      if (mesh.name === 'Room_WoodFloor' && mesh.material instanceof THREE.MeshStandardMaterial) {
        const phys = new THREE.MeshPhysicalMaterial();
        THREE.MeshStandardMaterial.prototype.copy.call(phys, mesh.material);
        phys.map = woodAlbedo;
        phys.normalMap = woodNormal;
        phys.normalScale = new THREE.Vector2(0.45, 0.45);
        phys.roughnessMap = woodRoughness;
        phys.roughness = 0.44;
        phys.metalness = 0.06;
        phys.clearcoat = isLowPower ? 0.12 : 0.42;
        phys.clearcoatRoughness = 0.24;
        phys.envMapIntensity = 1.25;
        phys.needsUpdate = true;
        mesh.material = phys;
        disposables.push(phys);
      }

      if (mesh.name === 'Room_WoodenTableTop' && mesh.material instanceof THREE.MeshStandardMaterial) {
        const phys = new THREE.MeshPhysicalMaterial();
        THREE.MeshStandardMaterial.prototype.copy.call(phys, mesh.material);
        phys.map = tableWoodAlbedo;
        phys.normalMap = tableWoodNormal;
        phys.normalScale = new THREE.Vector2(0.38, 0.38);
        phys.roughnessMap = tableWoodRough;
        phys.color.set('#b7774a');
        phys.roughness = 0.30;
        phys.metalness = 0.08;
        phys.clearcoat = isLowPower ? 0.18 : 0.58;
        phys.clearcoatRoughness = 0.18;
        phys.envMapIntensity = 1.35;
        phys.needsUpdate = true;
        mesh.material = phys;
        disposables.push(phys);
      }

      if (mesh.name === 'Room_BackWall' && mesh.material instanceof THREE.MeshStandardMaterial) {
        const mat = mesh.material.clone();
        mat.color.set('#0e153c');
        mat.roughness = 0.66;
        mat.metalness = 0.08;
        mat.envMapIntensity = 0.9;
        mat.needsUpdate = true;
        mesh.material = mat;
        disposables.push(mat);
      }
    });
    return { cloned, tableWoodAlbedo, tableWoodNormal, tableWoodRough, disposables };
  }, [gltf.scene, woodAlbedo, woodNormal, woodRoughness, receiveShadow, isLowPower]);

  useEffect(() => {
    return () => {
      roomScene.tableWoodAlbedo.dispose();
      roomScene.tableWoodNormal.dispose();
      roomScene.tableWoodRough.dispose();
      roomScene.disposables.forEach((m) => m.dispose());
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
