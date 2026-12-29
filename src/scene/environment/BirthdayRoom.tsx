import React, { useEffect, useMemo } from 'react';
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
}

export const BirthdayRoom: React.FC<BirthdayRoomProps> = ({
  position = [0, 0, 0],
  scale = 1,
  receiveShadow = true,
}) => {
  const gltf = useGLTF(ENVIRONMENT_ASSETS.birthdayRoom.path, DRACO_DECODER_PATH);
  const [woodAlbedo, woodRoughness] = useTexture([
    TEXTURE_ASSETS.woodFloorAlbedo,
    TEXTURE_ASSETS.woodFloorRoughness,
  ]);

  const roomScene = useMemo(() => {
    woodAlbedo.colorSpace = THREE.SRGBColorSpace;
    woodAlbedo.wrapS = woodAlbedo.wrapT = THREE.RepeatWrapping;
    woodAlbedo.repeat.set(4, 4);

    woodRoughness.colorSpace = THREE.NoColorSpace;
    woodRoughness.wrapS = woodRoughness.wrapT = THREE.RepeatWrapping;
    woodRoughness.repeat.set(4, 4);

    const cloned = gltf.scene.clone(true);
    cloned.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      mesh.receiveShadow = receiveShadow;
      mesh.castShadow = mesh.name !== 'Room_WoodFloor' && mesh.name !== 'Room_Rug';

      if (mesh.name === 'Room_WoodFloor' && mesh.material instanceof THREE.MeshStandardMaterial) {
        const mat = mesh.material.clone();
        mat.map = woodAlbedo;
        mat.roughnessMap = woodRoughness;
        mat.roughness = 0.72;
        mat.needsUpdate = true;
        mesh.material = mat;
      }
    });
    return cloned;
  }, [gltf.scene, woodAlbedo, woodRoughness, receiveShadow]);

  useEffect(() => {
    return () => {
      roomScene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (mesh.name === 'Room_WoodFloor' && mesh.material instanceof THREE.Material) {
            mesh.material.dispose();
          }
        }
      });
    };
  }, [roomScene]);

  return <primitive object={roomScene} position={position} scale={scale} />;
};
