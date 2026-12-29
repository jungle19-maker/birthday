import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { DRACO_DECODER_PATH, PROP_ASSETS } from '../assets/assetManifest';
import { GENERATED_PHOTOS } from '../../data/generatedMedia';

export interface FloatingPhotoFrameItem {
  id?: string;
  photoSrc: string;
  fullSrc?: string;
  title?: string;
  caption?: string;
  dateLabel?: string;
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}

const DEFAULT_FRAME_SLOTS: Array<{
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
}> = [
  { position: [-2.8, 1.55, -2.2], rotation: [0, 0.35, -0.04], scale: 0.72 },
  { position: [2.8, 1.65, -2.1], rotation: [0, -0.35, 0.04], scale: 0.72 },
  { position: [-1.75, 2.25, -3.1], rotation: [0.05, 0.18, 0.02], scale: 0.65 },
  { position: [1.75, 2.2, -3.1], rotation: [0.05, -0.18, -0.02], scale: 0.65 },
];

export const FloatingPhotoFrames: React.FC<{
  items?: FloatingPhotoFrameItem[];
  reducedMotion?: boolean;
  gentleRotate?: boolean;
  onSelectPhoto?: (item: FloatingPhotoFrameItem) => void;
}> = ({ items, reducedMotion = false, gentleRotate = false, onSelectPhoto }) => {
  const gltf = useGLTF(PROP_ASSETS.photoFrame.path, DRACO_DECODER_PATH);
  const groupRef = useRef<THREE.Group>(null);
  const textureCacheRef = useRef<Map<string, THREE.Texture>>(new Map());
  const materialCacheRef = useRef<Map<string, THREE.MeshStandardMaterial>>(new Map());

  const resolvedItems = useMemo<FloatingPhotoFrameItem[]>(() => {
    if (items && items.length > 0) return items;
    return DEFAULT_FRAME_SLOTS.map((slot, idx) => ({
      ...slot,
      photoSrc: GENERATED_PHOTOS[idx]?.thumbSrc ?? '/media/ai-scenes/ai-intro-stage.webp',
    }));
  }, [items]);

  const frameObjects = useMemo(() => {
    const loader = new THREE.TextureLoader();

    return resolvedItems.map((item) => {
      let mat = materialCacheRef.current.get(item.photoSrc);
      if (!mat) {
        let tex = textureCacheRef.current.get(item.photoSrc);
        if (!tex) {
          tex = loader.load(item.photoSrc);
          tex.colorSpace = THREE.SRGBColorSpace;
          textureCacheRef.current.set(item.photoSrc, tex);
        }
        mat = new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.35,
          metalness: 0.0,
        });
        materialCacheRef.current.set(item.photoSrc, mat);
      }

      const clone = gltf.scene.clone(true);
      clone.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          if (mesh.name === 'PhotoSurface') {
            mesh.material = mat!;
          }
        }
      });
      return { object: clone, item };
    });
  }, [gltf.scene, resolvedItems]);

  useEffect(() => {
    const textures = textureCacheRef.current;
    const materials = materialCacheRef.current;
    return () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
      textures.clear();
      materials.clear();
    };
  }, []);

  useFrame((state) => {
    if (reducedMotion || !groupRef.current) return;
    const t = state.clock.elapsedTime;
    groupRef.current.children.forEach((child, idx) => {
      const base = resolvedItems[idx];
      if (!base) return;
      child.position.y = base.position[1] + Math.sin(t * 0.9 + idx * 1.3) * 0.1;
      if (gentleRotate) {
        const baseRotY = base.rotation?.[1] ?? 0;
        child.rotation.y = baseRotY + Math.sin(t * 0.65 + idx * 0.9) * 0.18;
      }
    });
  });

  return (
    <group ref={groupRef} name="FloatingPhotoFramesGroup">
      {frameObjects.map((entry, idx) => (
        <primitive
          key={entry.item.id ?? idx}
          object={entry.object}
          position={entry.item.position}
          rotation={entry.item.rotation ?? [0, 0, 0]}
          scale={entry.item.scale ?? 1}
          onClick={(e: { stopPropagation: () => void }) => {
            if (onSelectPhoto) {
              e.stopPropagation();
              onSelectPhoto(entry.item);
            }
          }}
        />
      ))}
    </group>
  );
};
