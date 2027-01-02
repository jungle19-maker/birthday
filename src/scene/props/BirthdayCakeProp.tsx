import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { PROP_ASSETS, TEXTURE_ASSETS } from '../assets/assetManifest';
import { useOptimizedGLTF } from '../assets/configureLoaders';

export interface BirthdayCakePropProps {
  position?: [number, number, number];
  scale?: number;
  cakeCut?: boolean;
  reducedMotion?: boolean;
  isLowPower?: boolean;
  onClick?: () => void;
  children?: React.ReactNode;
}

const SPARKLE_COLORS = ['#fde047', '#ff4d94', '#ffffff', '#fbcfe8'];

export const BirthdayCakeProp: React.FC<BirthdayCakePropProps> = ({
  position = [0, 0, 0],
  scale = 1,
  cakeCut = false,
  reducedMotion = false,
  isLowPower = false,
  onClick,
  children,
}) => {
  const gltf = useOptimizedGLTF(PROP_ASSETS.birthdayCake.path);
  const frostingNormal = useTexture(TEXTURE_ASSETS.frostingNormal);

  const rootGroupRef = useRef<THREE.Group>(null);
  const sliceRef = useRef<THREE.Object3D | null>(null);
  const knifeRef = useRef<THREE.Object3D | null>(null);
  const topperRef = useRef<THREE.Object3D | null>(null);
  const sparklesInstRef = useRef<THREE.InstancedMesh>(null);
  const cutAnim = useRef(0);
  const revealAnim = useRef(0.86);

  const sparkleCount = isLowPower ? 12 : 24;
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const sparkleSeeds = useMemo(
    () =>
      Array.from({ length: sparkleCount }).map((_, i) => ({
        angle: (i / sparkleCount) * Math.PI * 2,
        radius: 1.05 + ((i * 37) % 100) / 100 * 0.58,
        baseY: 0.1 + ((i * 53) % 100) / 100 * 1.65,
        phase: i * 0.8,
        size: 0.72 + ((i * 29) % 10) * 0.06,
      })),
    [sparkleCount]
  );

  useEffect(() => {
    const inst = sparklesInstRef.current;
    if (!inst) return;
    const c = new THREE.Color();
    for (let i = 0; i < sparkleCount; i++) {
      c.set(SPARKLE_COLORS[i % SPARKLE_COLORS.length]);
      inst.setColorAt(i, c);
    }
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  }, [sparkleCount]);

  const { cakeScene, disposableMats } = useMemo(() => {
    frostingNormal.wrapS = frostingNormal.wrapT = THREE.RepeatWrapping;
    frostingNormal.repeat.set(3, 2);

    const cloned = gltf.scene.clone(true);
    const mats: THREE.Material[] = [];

    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = !isLowPower;
        mesh.receiveShadow = true;

        const origMat = mesh.material;
        if (origMat instanceof THREE.MeshStandardMaterial) {
          const matName = origMat.name || '';
          const phys = new THREE.MeshPhysicalMaterial();
          THREE.MeshStandardMaterial.prototype.copy.call(phys, origMat);

          if (matName.includes('Gold') || mesh.name.startsWith('CakeStand') || mesh.name.startsWith('Topper')) {
            phys.color.set('#fbbf24');
            phys.metalness = 0.94;
            phys.roughness = 0.16;
            phys.clearcoat = isLowPower ? 0.25 : 0.65;
            phys.clearcoatRoughness = 0.12;
            phys.envMapIntensity = 2.0;
          } else if (matName.includes('Berry') || matName.includes('Macaron')) {
            phys.roughness = 0.14;
            phys.metalness = 0.02;
            phys.clearcoat = 1.0;
            phys.clearcoatRoughness = 0.06;
            phys.envMapIntensity = 1.65;
          } else if (matName.includes('KnifeBlade')) {
            phys.metalness = 0.96;
            phys.roughness = 0.10;
            phys.envMapIntensity = 2.0;
          } else if (
            mesh.name.startsWith('Tier_') ||
            mesh.name.startsWith('IcingDrip_') ||
            matName.includes('Frost') ||
            matName.includes('Cream')
          ) {
            phys.normalMap = frostingNormal;
            phys.normalScale = new THREE.Vector2(0.32, 0.32);
            phys.roughness = matName.includes('Cream') ? 0.18 : 0.28;
            phys.metalness = 0.02;
            phys.clearcoat = isLowPower ? 0.2 : matName.includes('Cream') ? 0.56 : 0.42;
            phys.clearcoatRoughness = 0.22;
            phys.sheen = isLowPower ? 0 : 0.38;
            phys.sheenRoughness = 0.48;
            phys.sheenColor = new THREE.Color('#fff7ed');
            phys.envMapIntensity = 1.15;
          }

          phys.needsUpdate = true;
          mesh.material = phys;
          mats.push(phys);
        }
      }
      if (obj.name === 'CakeSlice') sliceRef.current = obj;
      if (obj.name === 'CakeKnife') knifeRef.current = obj;
      if (obj.name === 'TopperStar') topperRef.current = obj;
    });
    return { cakeScene: cloned, disposableMats: mats };
  }, [gltf.scene, frostingNormal, isLowPower]);

  useEffect(() => {
    return () => {
      disposableMats.forEach((m) => m.dispose());
    };
  }, [disposableMats]);

  useEffect(() => {
    const inst = sparklesInstRef.current;
    return () => {
      inst?.geometry?.dispose();
      if (inst?.material && !Array.isArray(inst.material)) {
        inst.material.dispose();
      }
    };
  }, []);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const targetCut = cakeCut ? 1 : 0;
    cutAnim.current = THREE.MathUtils.lerp(cutAnim.current, targetCut, 1 - Math.exp(-5.2 * delta));

    if (!reducedMotion && revealAnim.current < 0.999) {
      revealAnim.current = THREE.MathUtils.lerp(revealAnim.current, 1.0, 1 - Math.exp(-3.4 * delta));
      if (rootGroupRef.current) {
        rootGroupRef.current.scale.setScalar(scale * revealAnim.current);
      }
    }

    if (sliceRef.current) {
      const midAngle = Math.PI / 11;
      const dist = cutAnim.current * 0.64;
      sliceRef.current.position.set(
        Math.sin(midAngle) * dist,
        cutAnim.current * 0.06,
        Math.cos(midAngle) * dist
      );
    }
    if (knifeRef.current) {
      const sliceArc = Math.sin(cutAnim.current * Math.PI) * 0.16;
      knifeRef.current.position.y = 0.05 + cutAnim.current * 0.34 + sliceArc;
      knifeRef.current.rotation.z = -cutAnim.current * 0.38 - sliceArc * 0.6;
    }
    if (topperRef.current && !reducedMotion) {
      topperRef.current.rotation.y = state.clock.elapsedTime * 0.85;
    }

    const inst = sparklesInstRef.current;
    if (inst && !reducedMotion) {
      const t = state.clock.elapsedTime;
      for (let i = 0; i < sparkleSeeds.length; i++) {
        const s = sparkleSeeds[i];
        const a = s.angle + t * 0.28;
        const pulse = s.size * (0.72 + Math.sin(t * 2.8 + s.phase) * 0.38);
        dummy.position.set(
          Math.cos(a) * s.radius,
          s.baseY + Math.sin(t * 1.4 + s.phase) * 0.08,
          Math.sin(a) * s.radius
        );
        dummy.rotation.set(t * 1.2 + s.phase, t * 1.6, 0);
        dummy.scale.setScalar(pulse);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group
      ref={rootGroupRef}
      position={position}
      scale={scale}
      onClick={(e) => {
        if (onClick) {
          e.stopPropagation();
          onClick();
        }
      }}
    >
      <primitive object={cakeScene} />

      {/* Instanced orbiting magical gem sparkles (1 single draw call) */}
      {!reducedMotion && (
        <instancedMesh ref={sparklesInstRef} args={[undefined, undefined, sparkleCount]} frustumCulled={false}>
          <octahedronGeometry args={[0.036, 0]} />
          <meshBasicMaterial toneMapped={false} />
        </instancedMesh>
      )}

      {children}
    </group>
  );
};
