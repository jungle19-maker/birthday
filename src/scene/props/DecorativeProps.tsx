import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PROP_ASSETS } from '../assets/assetManifest';
import { useOptimizedGLTF } from '../assets/configureLoaders';

function useExtractedProp(nodeName: string, isLowPower = false) {
  const gltf = useOptimizedGLTF(PROP_ASSETS.decorativeProps.path);
  return useMemo(() => {
    const found = gltf.scene.getObjectByName(nodeName);
    if (!found) return null;
    const clone = found.clone(true);
    clone.position.set(0, 0, 0);
    clone.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = !isLowPower;
        obj.receiveShadow = true;
      }
    });
    return clone;
  }, [gltf.scene, nodeName, isLowPower]);
}

export const GoldenLanternProp: React.FC<{
  position?: [number, number, number];
  scale?: number;
  glowLight?: boolean;
  isLowPower?: boolean;
}> = ({ position = [0, 0, 0], scale = 1, glowLight = false, isLowPower = false }) => {
  const obj = useExtractedProp('GoldenLantern', isLowPower);
  if (!obj) return null;
  return (
    <group position={position} scale={scale}>
      <primitive object={obj} />
      {glowLight && <pointLight position={[0, 0.22, 0]} color="#fbbf24" intensity={1.8} distance={4.5} />}
    </group>
  );
};

export const GiftBoxProp: React.FC<{
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  opened?: boolean;
  onClick?: () => void;
}> = ({ position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, opened = false, onClick }) => {
  const obj = useExtractedProp('GiftBox_Square');
  const lidRef = useRef<THREE.Object3D | null>(null);
  const openAmt = useRef(0);

  const giftWithLid = useMemo(() => {
    if (!obj) return null;
    lidRef.current = obj.getObjectByName('GiftLid_Square') ?? null;
    return obj;
  }, [obj]);

  useFrame((_, delta) => {
    if (!lidRef.current) return;
    openAmt.current = THREE.MathUtils.lerp(openAmt.current, opened ? 1 : 0, 1 - Math.exp(-6 * delta));
    lidRef.current.position.y = 0.64 + openAmt.current * 0.55;
    lidRef.current.position.z = -openAmt.current * 0.38;
    lidRef.current.rotation.x = -openAmt.current * 0.72;
  });

  if (!giftWithLid) return null;
  return (
    <group
      position={position}
      rotation={rotation}
      scale={scale}
      onClick={(e) => {
        if (onClick) {
          e.stopPropagation();
          onClick();
        }
      }}
    >
      <primitive object={giftWithLid} />
    </group>
  );
};

export const PartyHatProp: React.FC<{
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}> = ({ position = [0, 0, 0], rotation = [0, 0, 0], scale = 1 }) => {
  const obj = useExtractedProp('PartyHat');
  if (!obj) return null;
  return <primitive object={obj} position={position} rotation={rotation} scale={scale} />;
};

export const BuntingGarlandProp: React.FC<{
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}> = ({ position = [0, 2.8, -2.5], rotation = [0, 0, 0], scale = 1 }) => {
  const obj = useExtractedProp('BuntingGarland');
  if (!obj) return null;
  return <primitive object={obj} position={position} rotation={rotation} scale={scale} />;
};
