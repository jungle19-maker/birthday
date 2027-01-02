import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { PROP_ASSETS, TEXTURE_ASSETS } from '../assets/assetManifest';
import { useOptimizedGLTF } from '../assets/configureLoaders';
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

const HD_ENHANCED_PHOTO_IDS = new Set([
  '001',
  '002',
  '003',
  '004',
  '009',
  '012',
  '013',
  '015',
  '023',
  '040',
  '041',
  '042',
  '050',
  '053',
  '059',
  '066',
  '072',
  '086',
  '087',
]);

function resolveGalleryPrintUrl(item: FloatingPhotoFrameItem, isLowPower = false): string {
  const candidate = item.fullSrc || item.photoSrc;
  const match = candidate.match(/swapnil-(\d{3})\.webp$/i);
  if (match) {
    if (isLowPower) {
      return `/media/photos-sm/swapnil-${match[1]}.webp`;
    }
    if (HD_ENHANCED_PHOTO_IDS.has(match[1])) {
      return `/media/photos-hd/swapnil-${match[1]}.webp`;
    }
  }
  return candidate;
}

function createBeveledBarGeometry(
  w: number,
  h: number,
  d: number,
  bevel = 0.022,
  verticalGrain = false
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const r = Math.min(bevel, w * 0.4, h * 0.4);
  shape.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5, false);
  shape.absarc(w / 2 - r, -h / 2 + r, r, Math.PI * 1.5, Math.PI * 2, false);
  shape.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI * 0.5, false);
  shape.absarc(-w / 2 + r, h / 2 - r, r, Math.PI * 0.5, Math.PI, false);

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, d - bevel * 2),
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 5,
  });
  geom.center();

  // Normalize & orient UVs so polished walnut wood grain always runs cleanly along each molding bar's length
  const uv = geom.attributes.uv;
  const pos = geom.attributes.position;
  if (uv && pos) {
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const pz = pos.getZ(i);
      if (verticalGrain) {
        uv.setXY(i, (py + h * 0.5) * 0.85, (px + pz * 0.6 + w * 0.5) * 2.4);
      } else {
        uv.setXY(i, (px + w * 0.5) * 0.85, (py + pz * 0.6 + h * 0.5) * 2.4);
      }
    }
    uv.needsUpdate = true;
  }

  return geom;
}

/**
 * Generates an inner ambient-occlusion vignette overlay simulating the 45-degree archival mat bevel
 * casting soft gallery shadow onto the perimeter of the photograph.
 */
function createMatInnerAoTexture(size = 256): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ny = Math.abs((y / (size - 1)) * 2 - 1);
    // Slightly stronger top bevel shadow from overhead gallery lighting
    const topBias = y / (size - 1) > 0.5 ? 1.25 : 0.85;
    for (let x = 0; x < size; x++) {
      const nx = Math.abs((x / (size - 1)) * 2 - 1);
      const edge = Math.max(nx, ny);
      const aoT = Math.max(0, (edge - 0.84) / 0.16);
      const alpha = Math.pow(aoT, 1.8) * 0.42 * (edge === ny ? topBias : 1.0);
      const idx = (y * size + x) * 4;
      data[idx] = 16;
      data[idx + 1] = 10;
      data[idx + 2] = 6;
      data[idx + 3] = Math.min(255, Math.round(alpha * 255));
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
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
  isLowPower?: boolean;
  gentleRotate?: boolean;
  focusedPhotoId?: string | null;
  onSelectPhoto?: (item: FloatingPhotoFrameItem) => void;
}> = ({
  items,
  reducedMotion = false,
  isLowPower = false,
  gentleRotate = false,
  focusedPhotoId = null,
  onSelectPhoto,
}) => {
  const { gl } = useThree();
  // Keep photo-frame GLB bound via Draco + KTX2 loader pipeline
  useOptimizedGLTF(PROP_ASSETS.photoFrame.path);

  const [
    woodAlbedo,
    woodNormal,
    woodRoughness,
    goldNormal,
    goldRoughness,
    matAlbedo,
    glowTex,
  ] = useTexture([
    TEXTURE_ASSETS.frameWoodAlbedo,
    TEXTURE_ASSETS.frameWoodNormal,
    TEXTURE_ASSETS.frameWoodRoughness,
    TEXTURE_ASSETS.frameGoldNormal,
    TEXTURE_ASSETS.frameGoldRoughness,
    TEXTURE_ASSETS.frameMatAlbedo,
    TEXTURE_ASSETS.particleGlow,
  ]);

  const groupRef = useRef<THREE.Group>(null);

  const resolvedItems = useMemo<FloatingPhotoFrameItem[]>(() => {
    if (items && items.length > 0) return items;
    return DEFAULT_FRAME_SLOTS.map((slot, idx) => ({
      ...slot,
      id: GENERATED_PHOTOS[idx]?.id,
      photoSrc: GENERATED_PHOTOS[idx]?.src ?? '/media/photos/swapnil-001.webp',
      fullSrc: GENERATED_PHOTOS[idx]?.src,
    }));
  }, [items]);

  const builtGallery = useMemo(() => {
    const geoms: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];
    const loader = new THREE.TextureLoader();
    const maxAniso = Math.min(isLowPower ? 2 : 8, gl.capabilities.getMaxAnisotropy?.() ?? 4);

    // Configure PBR wood, brushed gold & archival museum linen textures
    woodAlbedo.colorSpace = THREE.SRGBColorSpace;
    woodAlbedo.wrapS = woodAlbedo.wrapT = THREE.RepeatWrapping;
    woodNormal.wrapS = woodNormal.wrapT = THREE.RepeatWrapping;
    woodRoughness.wrapS = woodRoughness.wrapT = THREE.RepeatWrapping;
    goldNormal.wrapS = goldNormal.wrapT = THREE.RepeatWrapping;
    goldRoughness.wrapS = goldRoughness.wrapT = THREE.RepeatWrapping;
    matAlbedo.colorSpace = THREE.SRGBColorSpace;

    [woodAlbedo, woodNormal, woodRoughness, goldNormal, goldRoughness, matAlbedo].forEach((t) => {
      t.anisotropy = maxAniso;
    });

    const aoMaskTex = createMatInnerAoTexture(isLowPower ? 128 : 256);
    textures.push(aoMaskTex);

    // 1. Luxury Polished Walnut Molding Material (rich satin wood luster)
    const polishedWoodMat = new THREE.MeshPhysicalMaterial({
      map: woodAlbedo,
      normalMap: woodNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: woodRoughness,
      roughness: 0.42,
      metalness: 0.04,
      clearcoat: isLowPower ? 0.35 : 0.85,
      clearcoatRoughness: 0.12,
      reflectivity: 0.9,
      envMapIntensity: 1.55,
    });

    // 2. Sculpted Brushed 24K Gold Border & Brass Rosettes
    const brushedGoldMat = new THREE.MeshPhysicalMaterial({
      color: '#f5be41',
      normalMap: goldNormal,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: goldRoughness,
      roughness: 0.22,
      metalness: 0.90,
      clearcoat: isLowPower ? 0.2 : 0.55,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.95,
    });

    const bronzeBevelMat = new THREE.MeshStandardMaterial({
      color: '#4a3319',
      roughness: 0.48,
      metalness: 0.45,
    });

    const museumMatteMat = new THREE.MeshPhysicalMaterial({
      map: matAlbedo,
      color: '#fdfaf0',
      roughness: 0.80,
      metalness: 0.01,
      sheen: isLowPower ? 0 : 0.14,
      sheenRoughness: 0.85,
      sheenColor: new THREE.Color('#fffbeb'),
    });

    const frameBackMat = new THREE.MeshStandardMaterial({
      color: '#171c2b',
      roughness: 0.84,
      metalness: 0.08,
    });

    const crystalGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#050814',
      roughness: 0.02,
      metalness: 0.02,
      transparent: true,
      opacity: 0.05,
      ior: 1.52,
      reflectivity: 0.96,
      clearcoat: isLowPower ? 0.5 : 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 2.3,
      depthWrite: false,
    });

    const innerAoMat = new THREE.MeshBasicMaterial({
      map: aoMaskTex,
      transparent: true,
      depthWrite: false,
    });

    // Shared small hardware & trim geometries reused across ALL hanging frames
    const barT = 0.094;
    const barD = 0.115;
    const sharedCornerPlateGeom = createBeveledBarGeometry(barT * 1.03, barT * 1.03, barD + 0.004, 0.008, false);
    const sharedRivetGeom = new THREE.SphereGeometry(0.010, 8, 8);
    const sharedRingGeom = new THREE.TorusGeometry(0.032, 0.008, 8, 16);
    geoms.push(sharedCornerPlateGeom, sharedRivetGeom, sharedRingGeom);

    mats.push(
      polishedWoodMat,
      brushedGoldMat,
      bronzeBevelMat,
      museumMatteMat,
      frameBackMat,
      crystalGlassMat,
      innerAoMat
    );

    let isDisposed = false;
    const entries = resolvedItems.map((item) => {
      const natAspect = resolvePhotoNaturalAspect(item);
      const frameAspect = Math.min(1.52, Math.max(0.65, natAspect));
      const areaTarget = 1.08;
      const photoW = Math.sqrt(areaTarget * frameAspect);
      const photoH = Math.sqrt(areaTarget / frameAspect);

      const printUrl = resolveGalleryPrintUrl(item, isLowPower);
      const fallbackUrl = item.photoSrc;
      const tex = loader.load(
        printUrl,
        (loaded) => {
          if (isDisposed) return;
          const imgW = loaded.image?.width;
          const imgH = loaded.image?.height;
          const trueAspect = imgW && imgH ? imgW / imgH : natAspect;
          applyUndistortedCoverUV(loaded, trueAspect, frameAspect);
          loaded.needsUpdate = true;
        },
        undefined,
        () => {
          if (isDisposed || fallbackUrl === printUrl) return;
          loader.load(fallbackUrl, (fb) => {
            if (isDisposed) {
              fb.dispose();
              return;
            }
            applyUndistortedCoverUV(fb, natAspect, frameAspect);
            photoMat.map = fb;
            photoMat.needsUpdate = true;
            textures.push(fb);
          });
        }
      );
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAniso;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;
      applyUndistortedCoverUV(tex, natAspect, frameAspect);
      textures.push(tex);

      const photoMat = new THREE.MeshPhysicalMaterial({
        map: tex,
        roughness: 0.36,
        metalness: 0.0,
        clearcoat: isLowPower ? 0 : 0.04,
        clearcoatRoughness: 0.36,
        sheen: isLowPower ? 0 : 0.05,
        sheenColor: new THREE.Color('#fffbeb'),
        envMapIntensity: 0.42,
        emissive: new THREE.Color('#000000'),
        emissiveIntensity: 0,
      });
      mats.push(photoMat);

      const frameGroup = new THREE.Group();
      frameGroup.name = `AspectPhotoFrame_${item.id ?? 'custom'}`;

      const mattePad = 0.075;
      const outerW = photoW + mattePad * 2 + barT * 2;
      const outerH = photoH + mattePad * 2 + barT * 2;
      const innerSpanW = outerW - barT * 2 + 0.01;
      const innerSpanH = outerH - barT * 2 + 0.01;

      const topGeom = createBeveledBarGeometry(outerW, barT, barD, 0.022, false);
      const botGeom = createBeveledBarGeometry(outerW, barT * 1.24, barD, 0.022, false);
      const sideGeom = createBeveledBarGeometry(barT, outerH, barD, 0.022, true);
      const matteGeom = new THREE.BoxGeometry(outerW - barT * 1.15, outerH - barT * 1.15, 0.028);
      const backGeom = new THREE.BoxGeometry(outerW - 0.055, outerH - 0.055, 0.024);
      const photoGeom = new THREE.PlaneGeometry(photoW, photoH);
      const aoGeom = new THREE.PlaneGeometry(photoW, photoH);
      const glassGeom = new THREE.PlaneGeometry(photoW + mattePad * 1.55, photoH + mattePad * 1.55);
      const cordLen = item.cordLength ?? 1.55;
      const cordGeom = new THREE.CylinderGeometry(0.0085, 0.0085, cordLen, 8);

      const filletThick = 0.020;
      const filletDepth = 0.054;
      const hFilletGeom = new THREE.BoxGeometry(photoW + mattePad * 2, filletThick, filletDepth);
      const vFilletGeom = new THREE.BoxGeometry(filletThick, photoH + mattePad * 2, filletDepth);
      const hOuterTrimGeom = new THREE.BoxGeometry(outerW + 0.014, 0.014, 0.050);
      const vOuterTrimGeom = new THREE.BoxGeometry(0.014, outerH + 0.014, 0.050);
      const hLipGeom = new THREE.BoxGeometry(photoW + 0.018, 0.012, 0.020);
      const vLipGeom = new THREE.BoxGeometry(0.012, photoH + 0.018, 0.020);

      geoms.push(
        topGeom,
        botGeom,
        sideGeom,
        matteGeom,
        backGeom,
        photoGeom,
        aoGeom,
        glassGeom,
        cordGeom,
        hFilletGeom,
        vFilletGeom,
        hOuterTrimGeom,
        vOuterTrimGeom,
        hLipGeom,
        vLipGeom
      );

      const topBar = new THREE.Mesh(topGeom, polishedWoodMat);
      topBar.position.set(0, outerH / 2 - barT / 2, 0);
      const botBar = new THREE.Mesh(botGeom, polishedWoodMat);
      botBar.position.set(0, -outerH / 2 + (barT * 1.24) / 2, 0);
      const leftBar = new THREE.Mesh(sideGeom, polishedWoodMat);
      leftBar.position.set(-outerW / 2 + barT / 2, 0, 0);
      const rightBar = new THREE.Mesh(sideGeom, polishedWoodMat);
      rightBar.position.set(outerW / 2 - barT / 2, 0, 0);

      const outerGoldTop = new THREE.Mesh(hOuterTrimGeom, brushedGoldMat);
      outerGoldTop.position.set(0, outerH / 2 + 0.001, 0.018);
      const outerGoldBot = new THREE.Mesh(hOuterTrimGeom, brushedGoldMat);
      outerGoldBot.position.set(0, -outerH / 2 - 0.001, 0.018);
      const outerGoldLeft = new THREE.Mesh(vOuterTrimGeom, brushedGoldMat);
      outerGoldLeft.position.set(-outerW / 2 - 0.001, 0, 0.018);
      const outerGoldRight = new THREE.Mesh(vOuterTrimGeom, brushedGoldMat);
      outerGoldRight.position.set(outerW / 2 + 0.001, 0, 0.018);

      const innerGoldTop = new THREE.Mesh(hFilletGeom, brushedGoldMat);
      innerGoldTop.position.set(0, innerSpanH / 2 - filletThick * 0.4, 0.014);
      const innerGoldBot = new THREE.Mesh(hFilletGeom, brushedGoldMat);
      innerGoldBot.position.set(0, -innerSpanH / 2 + filletThick * 0.4, 0.014);
      const innerGoldLeft = new THREE.Mesh(vFilletGeom, brushedGoldMat);
      innerGoldLeft.position.set(-innerSpanW / 2 + filletThick * 0.4, 0, 0.014);
      const innerGoldRight = new THREE.Mesh(vFilletGeom, brushedGoldMat);
      innerGoldRight.position.set(innerSpanW / 2 - filletThick * 0.4, 0, 0.014);

      const cornerCoords: Array<[number, number]> = [
        [-outerW / 2 + barT / 2, outerH / 2 - barT / 2],
        [outerW / 2 - barT / 2, outerH / 2 - barT / 2],
        [-outerW / 2 + barT / 2, -outerH / 2 + barT / 2],
        [outerW / 2 - barT / 2, -outerH / 2 + barT / 2],
      ];
      cornerCoords.forEach(([cx, cy]) => {
        const cap = new THREE.Mesh(sharedCornerPlateGeom, brushedGoldMat);
        cap.position.set(cx, cy, 0);
        cap.castShadow = !isLowPower;
        const stud = new THREE.Mesh(sharedRivetGeom, brushedGoldMat);
        stud.position.set(cx, cy, barD / 2 + 0.004);
        frameGroup.add(cap, stud);
      });

      const lipTop = new THREE.Mesh(hLipGeom, bronzeBevelMat);
      lipTop.position.set(0, photoH / 2 + 0.005, 0.009);
      const lipBot = new THREE.Mesh(hLipGeom, bronzeBevelMat);
      lipBot.position.set(0, -photoH / 2 - 0.005, 0.009);
      const lipLeft = new THREE.Mesh(vLipGeom, bronzeBevelMat);
      lipLeft.position.set(-photoW / 2 - 0.005, 0, 0.009);
      const lipRight = new THREE.Mesh(vLipGeom, bronzeBevelMat);
      lipRight.position.set(photoW / 2 + 0.005, 0, 0.009);

      const matteMesh = new THREE.Mesh(matteGeom, museumMatteMat);
      matteMesh.position.z = -0.015;
      const backMesh = new THREE.Mesh(backGeom, frameBackMat);
      backMesh.position.z = -0.046;
      const photoMesh = new THREE.Mesh(photoGeom, photoMat);
      photoMesh.position.set(0, 0, 0.008);
      const aoMesh = new THREE.Mesh(aoGeom, innerAoMat);
      aoMesh.position.set(0, 0, 0.0098);
      const glassMesh = new THREE.Mesh(glassGeom, crystalGlassMat);
      glassMesh.position.set(0, 0, 0.040);

      const wallGlowMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: '#f59e0b',
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      mats.push(wallGlowMat);
      const wallWashSprite = new THREE.Sprite(wallGlowMat);
      wallWashSprite.position.set(0, 0, -0.10);
      wallWashSprite.scale.set(outerW * 1.45, outerH * 1.45, 1);

      const xCord = outerW * 0.36;
      const cordL = new THREE.Mesh(cordGeom, brushedGoldMat);
      cordL.position.set(-xCord, outerH / 2 + cordLen / 2, -0.02);
      const cordR = new THREE.Mesh(cordGeom, brushedGoldMat);
      cordR.position.set(xCord, outerH / 2 + cordLen / 2, -0.02);
      const ringL = new THREE.Mesh(sharedRingGeom, brushedGoldMat);
      ringL.position.set(-xCord, outerH / 2 + 0.02, -0.02);
      const ringR = new THREE.Mesh(sharedRingGeom, brushedGoldMat);
      ringR.position.set(xCord, outerH / 2 + 0.02, -0.02);

      [topBar, botBar, leftBar, rightBar, backMesh].forEach((m) => {
        m.castShadow = !isLowPower;
        m.receiveShadow = true;
      });
      matteMesh.receiveShadow = true;
      photoMesh.receiveShadow = true;

      frameGroup.add(
        wallWashSprite,
        topBar,
        botBar,
        leftBar,
        rightBar,
        outerGoldTop,
        outerGoldBot,
        outerGoldLeft,
        outerGoldRight,
        innerGoldTop,
        innerGoldBot,
        innerGoldLeft,
        innerGoldRight,
        lipTop,
        lipBot,
        lipLeft,
        lipRight,
        matteMesh,
        backMesh,
        photoMesh,
        aoMesh,
        glassMesh,
        cordL,
        cordR,
        ringL,
        ringR
      );

      return { object: frameGroup, item, photoMat, wallGlowMat };
    });

    return {
      entries,
      geoms,
      mats,
      textures,
      markDisposed: () => {
        isDisposed = true;
      },
    };
  }, [
    gl,
    woodAlbedo,
    woodNormal,
    woodRoughness,
    goldNormal,
    goldRoughness,
    matAlbedo,
    glowTex,
    resolvedItems,
    isLowPower,
  ]);

  // Update focus state cleanly without rebuilding geometry or reloading textures
  useEffect(() => {
    for (const entry of builtGallery.entries) {
      const focused = focusedPhotoId !== null && entry.item.id === focusedPhotoId;
      entry.photoMat.emissive.set(focused ? '#fef3c7' : '#000000');
      entry.photoMat.emissiveIntensity = focused ? 0.10 : 0;
      entry.wallGlowMat.color.set(focused ? '#fde047' : '#f59e0b');
      entry.wallGlowMat.opacity = focused ? 0.50 : 0.24;
    }
  }, [builtGallery, focusedPhotoId]);

  useEffect(() => {
    return () => {
      builtGallery.markDisposed();
      builtGallery.geoms.forEach((g) => g.dispose());
      builtGallery.mats.forEach((m) => m.dispose());
      builtGallery.textures.forEach((t) => t.dispose());
    };
  }, [builtGallery]);

  useFrame((state) => {
    if (reducedMotion || !groupRef.current) return;
    const t = state.clock.elapsedTime;
    groupRef.current.children.forEach((child, idx) => {
      const base = resolvedItems[idx];
      if (!base) return;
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
      {builtGallery.entries.map((entry, idx) => (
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
