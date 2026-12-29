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
  aspect?: number;
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  cordLength?: number;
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

function createBeveledBarGeometry(w: number, h: number, d: number, bevel = 0.02): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const r = Math.min(bevel, w * 0.4, h * 0.4);
  shape.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5, false);
  shape.absarc(w / 2 - r, -h / 2 + r, r, Math.PI * 1.5, Math.PI * 2, false);
  shape.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI * 0.5, false);
  shape.absarc(-w / 2 + r, h / 2 - r, r, Math.PI * 0.5, Math.PI, false);

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, d - bevel * 2),
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 4,
  });
  geom.center();
  return geom;
}

function resolvePhotoNaturalAspect(item: FloatingPhotoFrameItem): number {
  if (item.aspect && Number.isFinite(item.aspect)) {
    return item.aspect;
  }
  const meta = GENERATED_PHOTOS.find(
    (p) => p.id === item.id || p.thumbSrc === item.photoSrc || p.src === item.photoSrc
  );
  if (meta) {
    const w = meta.origWidth || meta.width || 1;
    const h = meta.origHeight || meta.height || 1;
    return w / Math.max(1, h);
  }
  return 0.84;
}

function applyUndistortedCoverUV(tex: THREE.Texture, natAspect: number, targetAspect: number) {
  tex.center.set(0.5, 0.5);
  if (natAspect > targetAspect) {
    const repeatX = targetAspect / natAspect;
    tex.repeat.set(repeatX, 1);
    tex.offset.set((1 - repeatX) * 0.5, 0);
  } else if (natAspect < targetAspect) {
    const repeatY = natAspect / targetAspect;
    tex.repeat.set(1, repeatY);
    tex.offset.set(0, (1 - repeatY) * 0.5);
  } else {
    tex.repeat.set(1, 1);
    tex.offset.set(0, 0);
  }
}

export const FloatingPhotoFrames: React.FC<{
  items?: FloatingPhotoFrameItem[];
  reducedMotion?: boolean;
  gentleRotate?: boolean;
  focusedPhotoId?: string | null;
  onSelectPhoto?: (item: FloatingPhotoFrameItem) => void;
}> = ({ items, reducedMotion = false, gentleRotate = false, focusedPhotoId = null, onSelectPhoto }) => {
  const gltf = useGLTF(PROP_ASSETS.photoFrame.path, DRACO_DECODER_PATH);
  const groupRef = useRef<THREE.Group>(null);
  const disposableGeomsRef = useRef<THREE.BufferGeometry[]>([]);
  const disposableMatsRef = useRef<THREE.Material[]>([]);
  const disposableTexRef = useRef<THREE.Texture[]>([]);

  const resolvedItems = useMemo<FloatingPhotoFrameItem[]>(() => {
    if (items && items.length > 0) return items;
    return DEFAULT_FRAME_SLOTS.map((slot, idx) => ({
      ...slot,
      id: GENERATED_PHOTOS[idx]?.id,
      photoSrc: GENERATED_PHOTOS[idx]?.thumbSrc ?? '/media/ai-scenes/ai-intro-stage.webp',
    }));
  }, [items]);

  const frameObjects = useMemo(() => {
    const geoms: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];
    const loader = new THREE.TextureLoader();

    // Extract shared gold/matte materials authored in photo-frame.glb when present
    let goldMat: THREE.Material | null = null;
    let innerGoldMat: THREE.Material | null = null;
    let matteMat: THREE.Material | null = null;
    let backMat: THREE.Material | null = null;
    let glassMat: THREE.Material | null = null;

    gltf.scene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const m = obj as THREE.Mesh;
      const mat = Array.isArray(m.material) ? m.material[0] : m.material;
      if (m.name === 'Frame_Matte' && !matteMat) matteMat = mat;
      if (m.name === 'Frame_Back' && !backMat) backMat = mat;
      if (m.name === 'Frame_Glass' && !glassMat) glassMat = mat;
      if (m.name === 'Frame_HangingCordL' && !innerGoldMat) innerGoldMat = mat;
    });

    const fallbackGold = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.22,
      metalness: 0.80,
    });
    const fallbackInnerGold = new THREE.MeshStandardMaterial({
      color: '#fde68a',
      roughness: 0.18,
      metalness: 0.86,
    });
    const fallbackMatte = new THREE.MeshStandardMaterial({ color: '#fffbeb', roughness: 0.72 });
    const fallbackBack = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.82 });
    const fallbackGlass = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.05,
      metalness: 0.05,
      transparent: true,
      opacity: 0.11,
      clearcoat: 1.0,
    });
    mats.push(fallbackGold, fallbackInnerGold, fallbackMatte, fallbackBack, fallbackGlass);

    const frameGoldMat = goldMat ?? fallbackGold;
    const frameInnerGoldMat = innerGoldMat ?? fallbackInnerGold;
    const frameMatteMat = matteMat ?? fallbackMatte;
    const frameBackMat = backMat ?? fallbackBack;
    const frameGlassMat = glassMat ?? fallbackGlass;

    const entries = resolvedItems.map((item) => {
      const natAspect = resolvePhotoNaturalAspect(item);
      // Match the physical 3D frame silhouette cleanly to landscape, square, or portrait aspect ratio!
      const frameAspect = Math.min(1.52, Math.max(0.65, natAspect));
      const areaTarget = 1.08;
      const photoW = Math.sqrt(areaTarget * frameAspect);
      const photoH = Math.sqrt(areaTarget / frameAspect);

      const tex = loader.load(item.photoSrc, (loaded) => {
        const imgW = loaded.image?.width;
        const imgH = loaded.image?.height;
        const trueAspect = imgW && imgH ? imgW / imgH : natAspect;
        applyUndistortedCoverUV(loaded, trueAspect, frameAspect);
        loaded.needsUpdate = true;
      });
      tex.colorSpace = THREE.SRGBColorSpace;
      applyUndistortedCoverUV(tex, natAspect, frameAspect);
      textures.push(tex);

      const isFocused = focusedPhotoId !== null && item.id === focusedPhotoId;
      const photoMat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.30,
        metalness: 0.0,
        emissive: isFocused ? new THREE.Color('#fde68a') : new THREE.Color('#000000'),
        emissiveIntensity: isFocused ? 0.16 : 0,
      });
      mats.push(photoMat);

      const frameGroup = new THREE.Group();
      frameGroup.name = `AspectPhotoFrame_${item.id ?? 'custom'}`;

      const barT = 0.092;
      const barD = 0.11;
      const mattePad = 0.075;
      const outerW = photoW + mattePad * 2 + barT * 2;
      const outerH = photoH + mattePad * 2 + barT * 2;

      const topGeom = createBeveledBarGeometry(outerW, barT, barD, 0.02);
      const botGeom = createBeveledBarGeometry(outerW, barT * 1.25, barD, 0.02);
      const sideGeom = createBeveledBarGeometry(barT, outerH, barD, 0.02);
      const matteGeom = new THREE.BoxGeometry(outerW - barT * 1.2, outerH - barT * 1.2, 0.028);
      const backGeom = new THREE.BoxGeometry(outerW - 0.06, outerH - 0.06, 0.024);
      const photoGeom = new THREE.PlaneGeometry(photoW, photoH);
      const glassGeom = new THREE.PlaneGeometry(photoW + mattePad * 1.5, photoH + mattePad * 1.5);
      const cordLen = item.cordLength ?? 1.55;
      const cordGeom = new THREE.CylinderGeometry(0.009, 0.009, cordLen, 8);
      const ringGeom = new THREE.TorusGeometry(0.032, 0.008, 8, 16);

      geoms.push(topGeom, botGeom, sideGeom, matteGeom, backGeom, photoGeom, glassGeom, cordGeom, ringGeom);

      const topBar = new THREE.Mesh(topGeom, frameGoldMat);
      topBar.position.set(0, outerH / 2 - barT / 2, 0);
      const botBar = new THREE.Mesh(botGeom, frameGoldMat);
      botBar.position.set(0, -outerH / 2 + (barT * 1.25) / 2, 0);
      const leftBar = new THREE.Mesh(sideGeom, frameGoldMat);
      leftBar.position.set(-outerW / 2 + barT / 2, 0, 0);
      const rightBar = new THREE.Mesh(sideGeom, frameGoldMat);
      rightBar.position.set(outerW / 2 - barT / 2, 0, 0);

      // Stepped brass fillet accent around inner window
      const linerTop = new THREE.Mesh(new THREE.BoxGeometry(photoW + 0.04, 0.022, 0.055), frameInnerGoldMat);
      linerTop.position.set(0, photoH / 2 + 0.011, 0.012);
      const linerBot = new THREE.Mesh(new THREE.BoxGeometry(photoW + 0.04, 0.022, 0.055), frameInnerGoldMat);
      linerBot.position.set(0, -photoH / 2 - 0.011, 0.012);
      geoms.push(linerTop.geometry, linerBot.geometry);

      const matteMesh = new THREE.Mesh(matteGeom, frameMatteMat);
      matteMesh.position.z = -0.016;
      const backMesh = new THREE.Mesh(backGeom, frameBackMat);
      backMesh.position.z = -0.044;
      const photoMesh = new THREE.Mesh(photoGeom, photoMat);
      photoMesh.position.set(0, 0, 0.008);
      const glassMesh = new THREE.Mesh(glassGeom, frameGlassMat);
      glassMesh.position.set(0, 0, 0.036);

      // Hanging brass cords + eyelet rings anchored at top frame edge
      const xCord = outerW * 0.36;
      const cordL = new THREE.Mesh(cordGeom, frameInnerGoldMat);
      cordL.position.set(-xCord, outerH / 2 + cordLen / 2, -0.02);
      const cordR = new THREE.Mesh(cordGeom, frameInnerGoldMat);
      cordR.position.set(xCord, outerH / 2 + cordLen / 2, -0.02);
      const ringL = new THREE.Mesh(ringGeom, frameInnerGoldMat);
      ringL.position.set(-xCord, outerH / 2 + 0.02, -0.02);
      const ringR = new THREE.Mesh(ringGeom, frameInnerGoldMat);
      ringR.position.set(xCord, outerH / 2 + 0.02, -0.02);

      [topBar, botBar, leftBar, rightBar, backMesh].forEach((m) => {
        m.castShadow = true;
        m.receiveShadow = true;
      });
      photoMesh.receiveShadow = true;

      frameGroup.add(
        topBar, botBar, leftBar, rightBar,
        linerTop, linerBot,
        matteMesh, backMesh, photoMesh, glassMesh,
        cordL, cordR, ringL, ringR
      );

      return { object: frameGroup, item };
    });

    disposableGeomsRef.current = geoms;
    disposableMatsRef.current = mats;
    disposableTexRef.current = textures;

    return entries;
  }, [gltf.scene, resolvedItems, focusedPhotoId]);

  useEffect(() => {
    return () => {
      disposableGeomsRef.current.forEach((g) => g.dispose());
      disposableMatsRef.current.forEach((m) => m.dispose());
      disposableTexRef.current.forEach((t) => t.dispose());
    };
  }, [frameObjects]);

  useFrame((state) => {
    if (reducedMotion || !groupRef.current) return;
    const t = state.clock.elapsedTime;
    groupRef.current.children.forEach((child, idx) => {
      const base = resolvedItems[idx];
      if (!base) return;
      // Gentle suspended pendulum sway from its hanging chains
      child.position.y = base.position[1] + Math.sin(t * 0.85 + idx * 1.35) * 0.055;
      const baseRotZ = base.rotation?.[2] ?? 0;
      child.rotation.z = baseRotZ + Math.sin(t * 0.65 + idx * 1.1) * 0.022;
      if (gentleRotate) {
        const baseRotY = base.rotation?.[1] ?? 0;
        child.rotation.y = baseRotY + Math.sin(t * 0.55 + idx * 0.9) * 0.14;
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
