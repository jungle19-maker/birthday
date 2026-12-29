import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import {
  DRACO_DECODER_PATH,
  PROP_ASSETS,
  TEXTURE_ASSETS,
} from '../assets/assetManifest';

export interface BirthdayCakePropProps {
  position?: [number, number, number];
  scale?: number;
  cakeCut?: boolean;
  onClick?: () => void;
  children?: React.ReactNode;
}

export const BirthdayCakeProp: React.FC<BirthdayCakePropProps> = ({
  position = [0, 0, 0],
  scale = 1,
  cakeCut = false,
  onClick,
  children,
}) => {
  const gltf = useGLTF(PROP_ASSETS.birthdayCake.path, DRACO_DECODER_PATH);
  const frostingNormal = useTexture(TEXTURE_ASSETS.frostingNormal);

  const sliceRef = useRef<THREE.Object3D | null>(null);
  const knifeRef = useRef<THREE.Object3D | null>(null);
  const topperRef = useRef<THREE.Object3D | null>(null);
  const cutAnim = useRef(0);

  const cakeScene = useMemo(() => {
    frostingNormal.wrapS = frostingNormal.wrapT = THREE.RepeatWrapping;
    frostingNormal.repeat.set(3, 2);

    const cloned = gltf.scene.clone(true);
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (
          (mesh.name.startsWith('Tier_') || mesh.name.startsWith('IcingDrip_')) &&
          mesh.material instanceof THREE.MeshStandardMaterial
        ) {
          const mat = mesh.material.clone();
          mat.normalMap = frostingNormal;
          mat.normalScale = new THREE.Vector2(0.35, 0.35);
          mat.needsUpdate = true;
          mesh.material = mat;
        }
      }
      if (obj.name === 'CakeSlice') sliceRef.current = obj;
      if (obj.name === 'CakeKnife') knifeRef.current = obj;
      if (obj.name === 'TopperStar') topperRef.current = obj;
    });
    return cloned;
  }, [gltf.scene, frostingNormal]);

  useEffect(() => {
    return () => {
      cakeScene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (
            (mesh.name.startsWith('Tier_') || mesh.name.startsWith('IcingDrip_')) &&
            mesh.material instanceof THREE.Material
          ) {
            mesh.material.dispose();
          }
        }
      });
    };
  }, [cakeScene]);

  useFrame((state, delta) => {
    const targetCut = cakeCut ? 1 : 0;
    cutAnim.current = THREE.MathUtils.lerp(cutAnim.current, targetCut, 1 - Math.exp(-5 * delta));

    if (sliceRef.current) {
      // Wedge bisect angle is ~16.4 deg
      const midAngle = Math.PI / 11;
      const dist = cutAnim.current * 0.62;
      sliceRef.current.position.set(Math.sin(midAngle) * dist, cutAnim.current * 0.05, Math.cos(midAngle) * dist);
    }
    if (knifeRef.current) {
      knifeRef.current.position.y = 0.05 + cutAnim.current * 0.36;
      knifeRef.current.rotation.z = -cutAnim.current * 0.35;
    }
    if (topperRef.current) {
      topperRef.current.rotation.y = state.clock.elapsedTime * 0.85;
    }
  });

  return (
    <group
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
      {children}
    </group>
  );
};
