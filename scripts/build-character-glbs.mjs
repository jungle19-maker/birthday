import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRDracoMeshCompression } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';

// Node FileReader polyfill for Three.js GLTFExporter binary (.glb) serialization
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class NodeFileReader {
    constructor() {
      this.result = null;
      this.onload = null;
      this.onloadend = null;
      this.onerror = null;
    }
    readAsArrayBuffer(blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          this.result = buf;
          const evt = { target: this };
          this.onload?.(evt);
          this.onloadend?.(evt);
        })
        .catch((err) => this.onerror?.(err));
    }
    readAsDataURL(blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          const b64 = Buffer.from(buf).toString('base64');
          const mime = blob.type || 'application/octet-stream';
          this.result = `data:${mime};base64,${b64}`;
          const evt = { target: this };
          this.onload?.(evt);
          this.onloadend?.(evt);
        })
        .catch((err) => this.onerror?.(err));
    }
  };
}

const OUT_DIR = path.resolve('public/models/character');
const TEX_OUT_DIR = path.resolve('scripts/.character-textures');

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function gaussian3(dx, dy, dz, sx, sy, sz) {
  const q = (dx * dx) / (sx * sx) + (dy * dy) / (sy * sy) + (dz * dz) / (sz * sz);
  return Math.exp(-q);
}

// ============================================================================
// 1. PROCEDURAL HIGH-RES PIXAR TEXTURES (saved to public/textures/character & embedded in GLB)
// ============================================================================

async function generateTextures() {
  await fs.mkdir(TEX_OUT_DIR, { recursive: true });

  // Simple deterministic spatial noise helper for organic skin micro-pores & weave grain
  function hashNoise(x, y, seed = 1) {
    const n = Math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453;
    return n - Math.floor(n);
  }

  function heightToNormalPng(heightFn, sz = 256, strength = 2.2) {
    const buf = Buffer.alloc(sz * sz * 4);
    for (let py = 0; py < sz; py++) {
      for (let px = 0; px < sz; px++) {
        const hL = heightFn((px - 1 + sz) % sz, py);
        const hR = heightFn((px + 1) % sz, py);
        const hU = heightFn(px, (py - 1 + sz) % sz);
        const hD = heightFn(px, (py + 1) % sz);
        const dx = (hL - hR) * strength;
        const dy = (hU - hD) * strength;
        const invLen = 1 / Math.sqrt(dx * dx + dy * dy + 1);
        const idx = (py * sz + px) * 4;
        buf[idx] = clamp(Math.round((dx * invLen * 0.5 + 0.5) * 255), 0, 255);
        buf[idx + 1] = clamp(Math.round((dy * invLen * 0.5 + 0.5) * 255), 0, 255);
        buf[idx + 2] = clamp(Math.round((invLen * 0.5 + 0.5) * 255), 0, 255);
        buf[idx + 3] = 255;
      }
    }
    return sharp(buf, { raw: { width: sz, height: sz, channels: 4 } })
      .png({ compressionLevel: 9 })
      .toBuffer();
  }

  // A. Stylized-Realistic Warm Youthful Face & Skin Albedo + Roughness + Micro-Pore Normal (1024x1024)
  const fW = 1024;
  const fH = 1024;
  const faceBuf = Buffer.alloc(fW * fH * 4);
  const skinRoughBuf = Buffer.alloc(fW * fH * 4);

  for (let py = 0; py < fH; py++) {
    const v = py / (fH - 1);
    const theta = v * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);

    for (let px = 0; px < fW; px++) {
      const u = px / (fW - 1);
      const phi = (u - 0.5) * Math.PI * 2;
      const nx = Math.sin(phi) * sinT;
      const ny = cosT;
      const nz = Math.cos(phi) * sinT;

      // Smooth youthful olive-golden skin undertone (#E0A07C) — silky SSS look without rough blotchy noise
      const pore = (hashNoise(px * 0.5, py * 0.5, 3) - 0.5) * 0.9;
      let r = 225 + pore;
      let g = 161 + pore * 0.8;
      let b = 126 + pore * 0.65;

      // Forehead, nasal bridge, cheekbone zygoma, cupid's bow & chin natural spec-warm lift
      const hi =
        gaussian3(nx, ny - 0.24, nz - 0.95, 0.28, 0.18, 0.32) * 0.72 +
        gaussian3(nx, ny + 0.01, nz - 0.98, 0.08, 0.16, 0.22) * 0.85 +
        gaussian3(Math.abs(nx) - 0.38, ny + 0.07, nz - 0.86, 0.16, 0.10, 0.25) * 0.65 +
        gaussian3(nx, ny + 0.60, nz - 0.74, 0.18, 0.12, 0.28) * 0.52;
      r += hi * 15;
      g += hi * 12;
      b += hi * 9;

      // Soft warm subsurface peach-coral scatter (cheeks, ears, nose tip, inner orbital blush)
      const blushL = gaussian3(nx - 0.43, ny + 0.13, nz - 0.85, 0.21, 0.12, 0.30);
      const blushR = gaussian3(nx + 0.43, ny + 0.13, nz - 0.85, 0.21, 0.12, 0.30);
      const noseBlush = gaussian3(nx, ny + 0.15, nz - 0.98, 0.10, 0.068, 0.20);
      const earWarmL = gaussian3(nx - 0.97, ny + 0.05, nz, 0.16, 0.18, 0.16);
      const earWarmR = gaussian3(nx + 0.97, ny + 0.05, nz, 0.16, 0.18, 0.16);
      const blush = Math.min(1, blushL + blushR + noseBlush * 0.55 + (earWarmL + earWarmR) * 0.45);
      r = r * (1 - blush * 0.30) + 242 * (blush * 0.30);
      g = g * (1 - blush * 0.30) + 128 * (blush * 0.30);
      b = b * (1 - blush * 0.30) + 114 * (blush * 0.30);

      // Clean orbital depth & medial canthus warmth framing eyes cleanly
      const orbitL = gaussian3(nx - 0.34, ny - 0.04, nz - 0.92, 0.18, 0.12, 0.24);
      const orbitR = gaussian3(nx + 0.34, ny - 0.04, nz - 0.92, 0.18, 0.12, 0.24);
      const nostrilShadow =
        gaussian3(nx - 0.08, ny + 0.20, nz - 0.96, 0.04, 0.025, 0.15) +
        gaussian3(nx + 0.08, ny + 0.20, nz - 0.96, 0.04, 0.025, 0.15);
      const underChinAO = smoothstep(-0.72, -0.96, ny) * 0.12;
      const ao = Math.min(0.24, (orbitL + orbitR) * 0.08 + nostrilShadow * 0.15 + underChinAO);
      r *= 1 - ao;
      g *= 1 - ao * 1.06;
      b *= 1 - ao * 1.10;

      // Soft sculpted lips aligned at golden ratio between nose & chin (-0.355)
      const smileY = -0.355 + Math.min(0.050, nx * nx * 0.52);
      const upperLipMask = gaussian3(nx, ny - (smileY + 0.025), nz - 0.91, 0.152, 0.025, 0.16);
      const lowerLipMask = gaussian3(nx, ny - (smileY - 0.028), nz - 0.90, 0.136, 0.030, 0.16);
      const lipPartLine = gaussian3(nx, ny - smileY, nz - 0.90, 0.158, 0.0082, 0.15);
      const lipTint = Math.min(1, upperLipMask * 0.88 + lowerLipMask);
      r = r * (1 - lipTint * 0.40) + 206 * (lipTint * 0.40) - lipPartLine * 48;
      g = g * (1 - lipTint * 0.50) + 104 * (lipTint * 0.50) - lipPartLine * 44;
      b = b * (1 - lipTint * 0.48) + 100 * (lipTint * 0.48) - lipPartLine * 40;

      // Regional roughness map: T-zone & lower lip smoother (~0.38..0.42), cheeks/jaw soft satin matte (~0.52)
      const tZoneGloss = Math.min(1, hi * 0.72 + lowerLipMask * 0.9);
      const rVal = clamp(Math.round((0.52 - tZoneGloss * 0.14) * 255), 85, 170);

      const idx = (py * fW + px) * 4;
      faceBuf[idx] = clamp(Math.round(r), 0, 255);
      faceBuf[idx + 1] = clamp(Math.round(g), 0, 255);
      faceBuf[idx + 2] = clamp(Math.round(b), 0, 255);
      faceBuf[idx + 3] = 255;

      // glTF metallicRoughnessTexture stores G = roughness, B = metalness
      skinRoughBuf[idx] = rVal;
      skinRoughBuf[idx + 1] = rVal;
      skinRoughBuf[idx + 2] = 0;
      skinRoughBuf[idx + 3] = 255;
    }
  }
  const facePng = await sharp(faceBuf, { raw: { width: fW, height: fH, channels: 4 } }).png({ compressionLevel: 9 }).toBuffer();
  await fs.writeFile(path.join(TEX_OUT_DIR, 'skin-face.png'), facePng);
  const faceJpg = await sharp(faceBuf, { raw: { width: fW, height: fH, channels: 4 } }).jpeg({ quality: 94, mozjpeg: true }).toBuffer();
  const skinRoughJpg = await sharp(skinRoughBuf, { raw: { width: fW, height: fH, channels: 4 } }).jpeg({ quality: 92, mozjpeg: true }).toBuffer();
  const skinNormalPng = await heightToNormalPng(
    (x, y) => Math.sin(x * 0.35) * Math.cos(y * 0.35) * 0.18 + hashNoise(x, y, 7) * 0.10,
    256,
    0.22
  );

  // B. Ultra-Sharp Radial Iris Fiber Texture (1024x1024 dedicated purely to Iris Ring [0..1] — ZERO pixelation!)
  const eSize = 1024;
  const eyeBuf = Buffer.alloc(eSize * eSize * 4);
  for (let py = 0; py < eSize; py++) {
    for (let px = 0; px < eSize; px++) {
      const dx = (px / (eSize - 1) - 0.5) * 2;
      const dy = (py / (eSize - 1) - 0.5) * 2;
      const rDist = Math.min(1.0, Math.hypot(dx, dy));
      const ang = Math.atan2(dy, dx);

      // High-frequency radial iris crypts & collagen spokes (warm rich honey-walnut-espresso)
      const fiberA = Math.sin(ang * 44 + Math.sin(rDist * 10) * 1.4);
      const fiberB = Math.cos(ang * 82 - Math.cos(rDist * 14) * 1.1);
      const fiberC = Math.sin(ang * 140 + rDist * 9);
      const fiber = 0.54 + 0.25 * fiberA + 0.14 * fiberB + 0.08 * fiberC;

      const limbal = smoothstep(0.76, 0.99, rDist);
      const collaretteGlow = Math.exp(-Math.pow((rDist - 0.52) / 0.18, 2));
      const pupilCore = 1 - smoothstep(0.32, 0.38, rDist);

      let r = (76 + fiber * 44 + collaretteGlow * 66) * (1 - limbal * 0.72);
      let g = (44 + fiber * 27 + collaretteGlow * 40) * (1 - limbal * 0.72);
      let b = (26 + fiber * 16 + collaretteGlow * 18) * (1 - limbal * 0.72);

      // Soft dark pupil edge underneath geometric 3D pupil cap
      r = r * (1 - pupilCore) + 8 * pupilCore;
      g = g * (1 - pupilCore) + 6 * pupilCore;
      b = b * (1 - pupilCore) + 6 * pupilCore;

      const idx = (py * eSize + px) * 4;
      eyeBuf[idx] = clamp(Math.round(r), 0, 255);
      eyeBuf[idx + 1] = clamp(Math.round(g), 0, 255);
      eyeBuf[idx + 2] = clamp(Math.round(b), 0, 255);
      eyeBuf[idx + 3] = 255;
    }
  }
  const eyePng = await sharp(eyeBuf, { raw: { width: eSize, height: eSize, channels: 4 } }).png({ compressionLevel: 9 }).toBuffer();
  await fs.writeFile(path.join(TEX_OUT_DIR, 'eye-iris.png'), eyePng);
  const eyeJpg = await sharp(eyeBuf, { raw: { width: eSize, height: eSize, channels: 4 } }).jpeg({ quality: 95, mozjpeg: true }).toBuffer();

  // Clean Warm Sclera Texture (512x512 subtle orbital edge softness)
  const sSize = 512;
  const scleraBuf = Buffer.alloc(sSize * sSize * 4);
  for (let py = 0; py < sSize; py++) {
    for (let px = 0; px < sSize; px++) {
      const dx = (px / (sSize - 1) - 0.5) * 2;
      const dy = (py / (sSize - 1) - 0.5) * 2;
      const edgeTint = smoothstep(0.52, 0.99, Math.hypot(dx, dy));
      const idx = (py * sSize + px) * 4;
      scleraBuf[idx] = clamp(Math.round(248 - edgeTint * 18), 0, 255);
      scleraBuf[idx + 1] = clamp(Math.round(245 - edgeTint * 28), 0, 255);
      scleraBuf[idx + 2] = clamp(Math.round(243 - edgeTint * 28), 0, 255);
      scleraBuf[idx + 3] = 255;
    }
  }
  const scleraJpg = await sharp(scleraBuf, { raw: { width: sSize, height: sSize, channels: 4 } }).jpeg({ quality: 92, mozjpeg: true }).toBuffer();

  // C. Deep Espresso-Walnut Silk Hair Strand Albedo + Subtle Strand Normal Map (1024x1024)
  const hSize = 1024;
  const hairBuf = Buffer.alloc(hSize * hSize * 4);
  const hairHeight = (x, y) =>
    Math.sin(x * 0.55 + Math.sin(y * 0.035) * 2.2) * 0.42 +
    Math.sin(x * 1.45) * 0.22 +
    hashNoise(x * 0.6, y * 0.12, 11) * 0.12;

  for (let py = 0; py < hSize; py++) {
    for (let px = 0; px < hSize; px++) {
      const h = hairHeight(px, py);
      const crownHi = Math.exp(-Math.pow((py / hSize - 0.34) / 0.28, 2)) * 0.13;
      const shade = 0.88 + h * 0.14 + crownHi;
      const idx = (py * hSize + px) * 4;
      hairBuf[idx] = clamp(Math.round(74 * shade), 0, 255);
      hairBuf[idx + 1] = clamp(Math.round(44 * shade), 0, 255);
      hairBuf[idx + 2] = clamp(Math.round(28 * shade), 0, 255);
      hairBuf[idx + 3] = 255;
    }
  }
  const hairPng = await sharp(hairBuf, { raw: { width: hSize, height: hSize, channels: 4 } }).png({ compressionLevel: 9 }).toBuffer();
  await fs.writeFile(path.join(TEX_OUT_DIR, 'hair-strand.png'), hairPng);
  const hairJpg = await sharp(hairBuf, { raw: { width: hSize, height: hSize, channels: 4 } }).jpeg({ quality: 92, mozjpeg: true }).toBuffer();
  const hairNormalPng = await heightToNormalPng(
    (x, y) => Math.sin(x * 0.65 + Math.sin(y * 0.04) * 2.0) * 0.45 + Math.sin(x * 1.5) * 0.25,
    256,
    1.25
  );

  async function makeFabricPbr(baseRgb, weaveStrength = 4.5, twill = false, fileName = null) {
    const sz = 512;
    const buf = Buffer.alloc(sz * sz * 4);
    const heightAt = (px, py) => {
      if (twill) {
        return (
          Math.sin(((px + py) / 5.0) * Math.PI) * 0.48 +
          Math.sin(((px - py) / 9.0) * Math.PI) * 0.20 +
          hashNoise(px, py, 21) * 0.12
        );
      }
      return (
        Math.sin((px / 6.5) * Math.PI) * Math.cos((py / 6.5) * Math.PI) * 0.42 +
        Math.sin(((px + py) / 10.0) * Math.PI) * 0.20 +
        hashNoise(px, py, 19) * 0.14
      );
    };
    for (let py = 0; py < sz; py++) {
      for (let px = 0; px < sz; px++) {
        const delta = heightAt(px, py) * weaveStrength;
        const idx = (py * sz + px) * 4;
        buf[idx] = clamp(Math.round(baseRgb[0] + delta), 0, 255);
        buf[idx + 1] = clamp(Math.round(baseRgb[1] + delta), 0, 255);
        buf[idx + 2] = clamp(Math.round(baseRgb[2] + delta), 0, 255);
        buf[idx + 3] = 255;
      }
    }
    const png = await sharp(buf, { raw: { width: sz, height: sz, channels: 4 } }).png({ compressionLevel: 9 }).toBuffer();
    if (fileName) await fs.writeFile(path.join(TEX_OUT_DIR, fileName), png);
    const jpg = await sharp(buf, { raw: { width: sz, height: sz, channels: 4 } }).jpeg({ quality: 92, mozjpeg: true }).toBuffer();
    const normPng = await heightToNormalPng(heightAt, 256, twill ? 0.95 : 0.72);
    return { jpg, normPng };
  }

  const hoodieTex = await makeFabricPbr([32, 86, 224], 4.5, false, 'hoodie-weave.png');
  const khakiTex = await makeFabricPbr([198, 168, 125], 5.5, true, 'khaki-twill.png');

  return {
    faceJpg,
    skinRoughJpg,
    skinNormalPng,
    eyeJpg,
    scleraJpg,
    hairJpg,
    hairNormalPng,
    hoodieJpg: hoodieTex.jpg,
    hoodieNormPng: hoodieTex.normPng,
    khakiJpg: khakiTex.jpg,
    khakiNormPng: khakiTex.normPng,
  };
}

// ============================================================================
// 2. HUMANOID SKELETON & SMOOTH SKINNING HELPERS
// ============================================================================

function createHumanoidSkeleton() {
  const bones = [];
  const byName = {};
  const restQuat = {};

  function addBone(name, parent, pos, rotEuler = [0, 0, 0]) {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(pos[0], pos[1], pos[2]);
    b.rotation.set(rotEuler[0], rotEuler[1], rotEuler[2]);
    if (parent) parent.add(b);
    bones.push(b);
    byName[name] = bones.length - 1;
    restQuat[name] = b.quaternion.clone();
    return b;
  }

  // Cute Pixar boy proportions (~1.28 m total height, large expressive head sitting snugly on neck)
  const Hips = addBone('Hips', null, [0, 0.48, 0]);
  const Spine = addBone('Spine', Hips, [0, 0.10, 0]);
  const Chest = addBone('Chest', Spine, [0, 0.13, 0]);
  const Neck = addBone('Neck', Chest, [0, 0.15, 0]);
  const Head = addBone('Head', Neck, [0, 0.06, 0.008]);
  // Exact match to anatomical eyeball sphere centers (worldPos: [±0.056, 1.088, 0.130]) -> 0mm pivot drift!
  addBone('Eye_L', Head, [0.056, 0.168, 0.122]);
  addBone('Eye_R', Head, [-0.056, 0.168, 0.122]);

  const armAngle = 0.59;
  const Shoulder_L = addBone('Shoulder_L', Chest, [0.068, 0.115, 0]);
  const UpperArm_L = addBone('UpperArm_L', Shoulder_L, [0.075, 0, 0], [0, 0, -armAngle]);
  const LowerArm_L = addBone('LowerArm_L', UpperArm_L, [0.152, 0, 0]);
  addBone('Hand_L', LowerArm_L, [0.138, 0, 0]);

  const Shoulder_R = addBone('Shoulder_R', Chest, [-0.068, 0.115, 0]);
  const UpperArm_R = addBone('UpperArm_R', Shoulder_R, [-0.075, 0, 0], [0, 0, armAngle]);
  const LowerArm_R = addBone('LowerArm_R', UpperArm_R, [-0.152, 0, 0]);
  const Hand_R = addBone('Hand_R', LowerArm_R, [-0.138, 0, 0]);

  const HandSocket_R = new THREE.Object3D();
  HandSocket_R.name = 'HandSocket_R';
  HandSocket_R.position.set(-0.042, -0.025, 0.025);
  Hand_R.add(HandSocket_R);

  const Thigh_L = addBone('Thigh_L', Hips, [0.078, -0.03, 0]);
  const Shin_L = addBone('Shin_L', Thigh_L, [0, -0.190, 0]);
  const Foot_L = addBone('Foot_L', Shin_L, [0, -0.180, 0]);
  addBone('Toe_L', Foot_L, [0, -0.05, 0.085]);

  const Thigh_R = addBone('Thigh_R', Hips, [-0.078, -0.03, 0]);
  const Shin_R = addBone('Shin_R', Thigh_R, [0, -0.190, 0]);
  const Foot_R = addBone('Foot_R', Shin_R, [0, -0.180, 0]);
  addBone('Toe_R', Foot_R, [0, -0.05, 0.085]);

  Hips.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  skeleton.calculateInverses();

  const worldPos = {};
  for (const b of bones) {
    const v = new THREE.Vector3();
    b.getWorldPosition(v);
    worldPos[b.name] = v;
  }

  return { Hips, HandSocket_R, bones, byName, restQuat, worldPos, skeleton };
}

function attachSingleBoneSkinning(geom, boneIdx) {
  const count = geom.attributes.position.count;
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    skinIndex[i * 4] = boneIdx;
    skinWeight[i * 4] = 1;
  }
  geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
  return geom;
}

function attachWeightedSkinning(geom, weightFn) {
  const pos = geom.attributes.position;
  const count = pos.count;
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);

  for (let i = 0; i < count; i++) {
    const pairs = weightFn(pos.getX(i), pos.getY(i), pos.getZ(i))
      .filter((p) => p[1] > 0.001)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);

    const sum = pairs.reduce((acc, p) => acc + p[1], 0);
    if (sum <= 0.0001) {
      skinIndex[i * 4] = 0;
      skinWeight[i * 4] = 1;
      continue;
    }
    for (let j = 0; j < pairs.length; j++) {
      skinIndex[i * 4 + j] = pairs[j][0];
      skinWeight[i * 4 + j] = pairs[j][1] / sum;
    }
  }
  geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
  return geom;
}

function finalizeSkinnedMesh(name, geom, mat, skeleton) {
  geom.computeVertexNormals();
  const mesh = new THREE.SkinnedMesh(geom, mat);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.bind(skeleton);
  if (geom.morphAttributes.position && geom.morphAttributes.position.length > 0) {
    mesh.updateMorphTargets();
  }
  return mesh;
}

function mergeGeometriesWithUvs(geoms) {
  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of geoms) {
    totalVerts += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : g.attributes.position.count;
  }

  const pos = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const idx = new Uint32Array(totalIndices);

  let vOff = 0;
  let iOff = 0;
  for (const g of geoms) {
    const gPos = g.attributes.position;
    const gUv = g.attributes.uv;
    for (let i = 0; i < gPos.count; i++) {
      pos[(vOff + i) * 3] = gPos.getX(i);
      pos[(vOff + i) * 3 + 1] = gPos.getY(i);
      pos[(vOff + i) * 3 + 2] = gPos.getZ(i);
      if (gUv) {
        uv[(vOff + i) * 2] = gUv.getX(i);
        uv[(vOff + i) * 2 + 1] = gUv.getY(i);
      }
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) {
        idx[iOff + i] = g.index.getX(i) + vOff;
      }
      iOff += g.index.count;
    } else {
      for (let i = 0; i < gPos.count; i++) {
        idx[iOff + i] = vOff + i;
      }
      iOff += gPos.count;
    }
    vOff += gPos.count;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeVertexNormals();
  return out;
}

// ============================================================================
// 3. CUTE PIXAR HEAD, LARGE SPARKLING EYES, EYELIDS, EYEBROWS & VOLUMETRIC HAIR
// ============================================================================

function buildSculptedHeadMesh(rig, faceMat) {
  const segU = 76;
  const segV = 56;
  // Stylized-realistic youthful male head proportions sitting cleanly above collar
  const headCenterY = 1.078;
  const headCenterZ = 0.014;
  const rx = 0.162;
  const ry = 0.168;
  const rz = 0.156;

  const vertCount = (segU + 1) * (segV + 1);
  const basePos = new Float32Array(vertCount * 3);
  const uvArr = new Float32Array(vertCount * 2);

  const morphNames = ['blink', 'smile', 'surprised', 'cheekPuff', 'mouthFunnel'];
  const morphPositions = morphNames.map(() => new Float32Array(vertCount * 3));

  let ptr = 0;
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const theta = v * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const phi = (u - 0.5) * Math.PI * 2;
      const nx = Math.sin(phi) * sinT;
      const ny = cosT;
      const nz = Math.cos(phi) * sinT;

      let x = nx * rx;
      let y = headCenterY + ny * ry;
      let z = headCenterZ + nz * rz;

      // Youthful contoured cheeks, zygoma prominence & balanced warm jawline
      const lowerFace = smoothstep(0.08, -0.64, ny);
      const cheekZygoma = gaussian3(Math.abs(nx) - 0.44, ny + 0.08, nz - 0.80, 0.22, 0.16, 0.36);
      const softLowerCheek = gaussian3(Math.abs(nx) - 0.46, ny + 0.26, nz - 0.72, 0.26, 0.22, 0.40);
      x += Math.sign(nx) * (cheekZygoma * 0.011 + softLowerCheek * 0.011);
      z += cheekZygoma * 0.013 + softLowerCheek * 0.010;
      x *= 1 - lowerFace * 0.095;

      // Sculpted youthful chin & submental taper
      const chin = gaussian3(nx, ny + 0.71, nz - 0.65, 0.24, 0.16, 0.36);
      z += chin * 0.016;
      y -= chin * 0.005;

      // Deep symmetrical almond eye sockets + natural lower-eyelid cradle + brow crease
      const sockL = gaussian3(nx - 0.35, ny - 0.055, nz - 0.92, 0.21, 0.135, 0.26);
      const sockR = gaussian3(nx + 0.35, ny - 0.055, nz - 0.92, 0.21, 0.135, 0.26);
      z -= Math.max(sockL, sockR) * 0.029;

      const lowerLidRollL = gaussian3(nx - 0.35, ny + 0.095, nz - 0.91, 0.15, 0.042, 0.22);
      const lowerLidRollR = gaussian3(nx + 0.35, ny + 0.095, nz - 0.91, 0.15, 0.042, 0.22);
      z += Math.max(lowerLidRollL, lowerLidRollR) * 0.009;

      // Defined supraorbital brow arch
      const browL = gaussian3(nx - 0.35, ny - 0.25, nz - 0.94, 0.20, 0.065, 0.24);
      const browR = gaussian3(nx + 0.35, ny - 0.25, nz - 0.94, 0.20, 0.065, 0.24);
      z += Math.max(browL, browR) * 0.013;

      // Refined sculpted nose: narrow nasal bridge + soft rounded tip + defined nostril wings + philtrum
      const bridge = gaussian3(nx, ny - 0.01, nz - 0.98, 0.075, 0.13, 0.24);
      const noseTip = gaussian3(nx, ny + 0.160, nz - 0.97, 0.095, 0.075, 0.25);
      const wingL = gaussian3(nx - 0.088, ny + 0.190, nz - 0.96, 0.048, 0.040, 0.18);
      const wingR = gaussian3(nx + 0.088, ny + 0.190, nz - 0.96, 0.048, 0.040, 0.18);
      const philtrum = gaussian3(nx, ny + 0.26, nz - 0.94, 0.042, 0.050, 0.15);
      z += bridge * 0.015 + noseTip * 0.028 + (wingL + wingR) * 0.010 - philtrum * 0.003;
      y -= noseTip * 0.004;

      // Stylized-realistic friendly mouth positioned cleanly at -0.355 (soft blend, zero corner pinch)
      const smileCurveY = -0.355 + Math.min(0.044, nx * nx * 0.45);
      const mouthGroove = gaussian3(nx, ny - smileCurveY, nz - 0.90, 0.155, 0.016, 0.18);
      const upperLip = gaussian3(nx, ny - (smileCurveY + 0.024), nz - 0.91, 0.128, 0.024, 0.18);
      const lowerLip = gaussian3(nx, ny - (smileCurveY - 0.027), nz - 0.90, 0.118, 0.028, 0.18);
      z += upperLip * 0.0075 + lowerLip * 0.009 - mouthGroove * 0.0035;

      // Anatomically contoured ears (outer helix rim + inner concha bowl + lobe)
      const earL = gaussian3(nx - 0.98, ny + 0.04, nz + 0.06, 0.17, 0.21, 0.17);
      const earR = gaussian3(nx + 0.98, ny + 0.04, nz + 0.06, 0.17, 0.21, 0.17);
      const earBowlL = gaussian3(nx - 0.99, ny + 0.04, nz - 0.02, 0.095, 0.12, 0.095);
      const earBowlR = gaussian3(nx + 0.99, ny + 0.04, nz - 0.02, 0.095, 0.12, 0.095);
      x += (earL - earBowlL * 0.5) * 0.026 - (earR - earBowlR * 0.5) * 0.026;
      z -= (earL + earR) * 0.005;

      basePos[ptr * 3] = x;
      basePos[ptr * 3 + 1] = y;
      basePos[ptr * 3 + 2] = z;

      uvArr[ptr * 2] = u;
      uvArr[ptr * 2 + 1] = v;

      // Morph 0: blink (soft upper-lid follow + tiny cheek squeeze)
      const eyeRim = Math.max(
        gaussian3(nx - 0.35, ny - 0.11, nz - 0.92, 0.15, 0.06, 0.2),
        gaussian3(nx + 0.35, ny - 0.11, nz - 0.92, 0.15, 0.06, 0.2)
      );
      morphPositions[0][ptr * 3] = x;
      morphPositions[0][ptr * 3 + 1] = y - eyeRim * 0.006;
      morphPositions[0][ptr * 3 + 2] = z + eyeRim * 0.002;

      // Morph 1: smile (warm cheerful smile lifting mouth corners & upper cheeks naturally)
      const cornerLift =
        gaussian3(nx - 0.17, ny + 0.33, nz - 0.90, 0.11, 0.075, 0.22) +
        gaussian3(nx + 0.17, ny + 0.33, nz - 0.90, 0.11, 0.075, 0.22);
      const upperCheek =
        gaussian3(nx - 0.40, ny + 0.11, nz - 0.86, 0.20, 0.13, 0.25) +
        gaussian3(nx + 0.40, ny + 0.11, nz - 0.86, 0.20, 0.13, 0.25);
      morphPositions[1][ptr * 3] = x + Math.sign(nx) * cornerLift * 0.014;
      morphPositions[1][ptr * 3 + 1] = y + cornerLift * 0.018 + upperCheek * 0.010;
      morphPositions[1][ptr * 3 + 2] = z - cornerLift * 0.002 + upperCheek * 0.011;

      // Morph 2: surprised
      const jawDrop = nz > 0.25 ? smoothstep(-0.40, -0.74, ny) * smoothstep(0.65, 0.1, Math.abs(nx)) : 0;
      const mouthOpenO = gaussian3(nx, ny + 0.39, nz - 0.90, 0.14, 0.08, 0.2);
      morphPositions[2][ptr * 3] = x;
      morphPositions[2][ptr * 3 + 1] = y + Math.max(browL, browR) * 0.014 - jawDrop * 0.017 - mouthOpenO * 0.008;
      morphPositions[2][ptr * 3 + 2] = z - mouthOpenO * 0.015;

      // Morph 3: cheekPuff
      const puff =
        gaussian3(nx - 0.42, ny + 0.20, nz - 0.86, 0.25, 0.19, 0.31) +
        gaussian3(nx + 0.42, ny + 0.20, nz - 0.86, 0.25, 0.19, 0.31);
      morphPositions[3][ptr * 3] = x + Math.sign(nx) * puff * 0.026;
      morphPositions[3][ptr * 3 + 1] = y + puff * 0.004;
      morphPositions[3][ptr * 3 + 2] = z + puff * 0.024;

      // Morph 4: mouthFunnel
      const purse = gaussian3(nx, ny + 0.36, nz - 0.90, 0.15, 0.08, 0.22);
      morphPositions[4][ptr * 3] = x - Math.sign(nx) * purse * 0.009;
      morphPositions[4][ptr * 3 + 1] = y;
      morphPositions[4][ptr * 3 + 2] = z + purse * 0.016;

      ptr++;
    }
  }

  const indices = [];
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = (iv + 1) * (segU + 1) + iu;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(basePos, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  geom.setIndex(indices);

  geom.morphAttributes.position = morphNames.map((name, idx) => {
    const attr = new THREE.BufferAttribute(morphPositions[idx], 3);
    attr.name = name;
    return attr;
  });

  // Full chin, jawline, cheeks, and skull stay 100% anchored to Head bone so head turns never twist jaw
  attachWeightedSkinning(geom, (_, y) => {
    const headW = smoothstep(0.885, 0.922, y);
    return [
      [rig.byName.Head, headW],
      [rig.byName.Neck, 1 - headW],
    ];
  });

  return finalizeSkinnedMesh('Head_Mesh', geom, faceMat, rig.skeleton);
}

function buildPixarEyesAndLids(rig, scleraMat, irisMat, pupilMat, corneaMat, skinMat, lashMat) {
  // Exact anatomical symmetry & zero yaw so both Eye_L and Eye_R point cleanly forward around their true centers
  const eyeCenters = [
    { x: 0.056, y: 1.088, z: 0.130 },
    { x: -0.056, y: 1.088, z: 0.130 },
  ];

  const scleraGeoms = [];
  const irisGeoms = [];
  const pupilGeoms = [];
  const corneaGeoms = [];
  const lashGeoms = [];

  for (const ec of eyeCenters) {
    // 1. High-res Warm Porcelain Sclera Globe (recessed gently beneath iris so zero z-fighting ever occurs)
    const sg = new THREE.SphereGeometry(0.0365, 32, 24);
    sg.scale(0.98, 0.96, 0.88);
    const sPos = sg.attributes.position;
    const sUv = sg.attributes.uv;
    for (let i = 0; i < sPos.count; i++) {
      const vx = sPos.getX(i);
      const vy = sPos.getY(i);
      const vz = sPos.getZ(i);
      const rFront = Math.hypot(vx, vy);
      if (vz > 0) {
        sUv.setXY(i, clamp(0.5 + vx / 0.072, 0.02, 0.98), clamp(0.5 - vy / 0.072, 0.02, 0.98));
        if (rFront < 0.0225) {
          // Gently dish sclera behind concave iris & pupil
          sPos.setZ(i, Math.min(vz, 0.0252));
        }
      } else {
        sUv.setXY(i, 0.05, 0.05);
      }
    }
    sg.computeVertexNormals();
    sg.translate(ec.x, ec.y, ec.z);
    scleraGeoms.push(sg);

    // 2. Concave Forward-Facing RingGeometry Iris (+Z normals GUARANTEED! Zero backface culling!)
    const rInner = 0.0078;
    const rOuter = 0.0216;
    const ig = new THREE.RingGeometry(rInner, rOuter, 52, 5);
    const iPos = ig.attributes.position;
    const iUv = ig.attributes.uv;
    for (let i = 0; i < iPos.count; i++) {
      const vx = iPos.getX(i);
      const vy = iPos.getY(i);
      const radT = clamp((Math.hypot(vx, vy) - rInner) / (rOuter - rInner), 0, 1);
      // Slight concave lens-bowl curvature behind clear cornea (center deeper than outer limbal ring)
      const iz = 0.0292 + radT * 0.0018 - radT * radT * 0.0022;
      iPos.setZ(i, iz);
      iUv.setXY(i, clamp(0.5 + vx / (rOuter * 2.02), 0.005, 0.995), clamp(0.5 - vy / (rOuter * 2.02), 0.005, 0.995));
    }
    ig.computeVertexNormals();
    // Assert iris vertex normals point outward (+Z)
    for (let i = 0; i < ig.attributes.normal.count; i++) {
      if (ig.attributes.normal.getZ(i) <= 0.3) {
        throw new Error(`Invalid iris vertex normal z=${ig.attributes.normal.getZ(i)} at vertex ${i}`);
      }
    }
    ig.translate(ec.x, ec.y, ec.z);
    irisGeoms.push(ig);

    // 3. Dedicated Geometric 3D Jet-Black Circular Pupil (crisp silhouette at any zoom!)
    const pg = new THREE.SphereGeometry(0.0094, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.58);
    pg.rotateX(Math.PI / 2);
    pg.scale(1.0, 1.0, 0.24);
    pg.translate(ec.x, ec.y, ec.z + 0.0308);
    pupilGeoms.push(pg);

    // 4. Curved Crystal Clearcoat Cornea Bulge (+3mm proud of iris for crisp natural studio catchlights!)
    const cg = new THREE.SphereGeometry(0.0385, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.44);
    cg.rotateX(Math.PI / 2);
    cg.scale(0.96, 0.96, 0.95);
    cg.translate(ec.x, ec.y, ec.z);
    corneaGeoms.push(cg);

    // Delicate espresso upper lash rim kissing top of resting upper eyelid (warm resting gaze, never wide-staring!)
    const lashCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.032, 0.007, 0.025),
      new THREE.Vector3(-0.015, 0.016, 0.034),
      new THREE.Vector3(0, 0.0185, 0.0368),
      new THREE.Vector3(0.015, 0.016, 0.034),
      new THREE.Vector3(0.032, 0.007, 0.025),
    ]);
    const lashG = new THREE.TubeGeometry(lashCurve, 18, 0.0019, 6, false);
    lashG.translate(ec.x, ec.y, ec.z);
    lashGeoms.push(lashG);
  }

  const skinEyeBone = (geom) =>
    attachWeightedSkinning(geom, (x) => [[x >= 0 ? rig.byName.Eye_L : rig.byName.Eye_R, 1]]);

  const scleraMesh = finalizeSkinnedMesh('Eyes_Mesh', skinEyeBone(mergeGeometriesWithUvs(scleraGeoms)), scleraMat, rig.skeleton);
  const irisMesh = finalizeSkinnedMesh('Eyes_Iris_Mesh', skinEyeBone(mergeGeometriesWithUvs(irisGeoms)), irisMat, rig.skeleton);
  const pupilMesh = finalizeSkinnedMesh('Eyes_Pupil_Mesh', skinEyeBone(mergeGeometriesWithUvs(pupilGeoms)), pupilMat, rig.skeleton);
  const corneaMesh = finalizeSkinnedMesh('Cornea_Mesh', skinEyeBone(mergeGeometriesWithUvs(corneaGeoms)), corneaMat, rig.skeleton);
  scleraMesh.castShadow = false;
  irisMesh.castShadow = false;
  pupilMesh.castShadow = false;
  corneaMesh.castShadow = false;

  const mergedLash = mergeGeometriesWithUvs(lashGeoms);
  attachSingleBoneSkinning(mergedLash, rig.byName.Head);
  const lashesMesh = finalizeSkinnedMesh('Eyelashes_Mesh', mergedLash, lashMat, rig.skeleton);
  lashesMesh.castShadow = false;

  // Fitted Almond Upper Eyelids gently kissing top ~15% of iris at rest (morphs: blink = full shut, surprised = wide lift)
  const lidOpen = [];
  const lidClosed = [];
  const lidSurprised = [];
  for (const ec of eyeCenters) {
    const buildLid = (thetaLen) => {
      const g = new THREE.SphereGeometry(0.0402, 28, 16, 0.14, Math.PI - 0.28, 0.02, thetaLen);
      g.scale(0.98, 0.99, 0.94);
      g.rotateX(0.065);
      g.translate(ec.x, ec.y, ec.z);
      return g;
    };
    lidOpen.push(buildLid(Math.PI * 0.34));
    lidClosed.push(buildLid(Math.PI * 0.88));
    lidSurprised.push(buildLid(Math.PI * 0.20));
  }
  const lidBase = mergeGeometriesWithUvs(lidOpen);
  const lidBlinkGeom = mergeGeometriesWithUvs(lidClosed);
  const lidSurpGeom = mergeGeometriesWithUvs(lidSurprised);

  const mkLidAttr = (name, src) => {
    const a = new THREE.BufferAttribute(new Float32Array(src.attributes.position.array), 3);
    a.name = name;
    return a;
  };
  lidBase.morphAttributes.position = [
    mkLidAttr('blink', lidBlinkGeom),
    mkLidAttr('surprised', lidSurpGeom),
  ];
  attachSingleBoneSkinning(lidBase, rig.byName.Head);
  const lidsMesh = finalizeSkinnedMesh('Eyelids_Mesh', lidBase, skinMat, rig.skeleton);

  return { scleraMesh, irisMesh, pupilMesh, corneaMesh, lidsMesh, lashesMesh };
}

function buildEyebrowsMesh(rig, browMat) {
  const geoms = [];
  const browClosed = [];
  const browSurprised = [];
  const browSmile = [];

  for (const side of [1, -1]) {
    const makeBrow = (liftInner, liftOuter) => {
      const pts = [
        new THREE.Vector3(side * 0.026, 1.135 + liftInner, 0.156),
        new THREE.Vector3(side * 0.056, 1.145 + (liftInner + liftOuter) * 0.5, 0.158),
        new THREE.Vector3(side * 0.086, 1.140 + liftOuter, 0.146),
        new THREE.Vector3(side * 0.108, 1.128 + liftOuter * 0.6, 0.128),
      ];
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.0074, 8, false);
    };
    geoms.push(makeBrow(0, 0));
    browClosed.push(makeBrow(-0.006, -0.004));
    browSurprised.push(makeBrow(0.018, 0.015));
    browSmile.push(makeBrow(0.008, 0.010));
  }

  const base = mergeGeometriesWithUvs(geoms);
  const gBlink = mergeGeometriesWithUvs(browClosed);
  const gSurp = mergeGeometriesWithUvs(browSurprised);
  const gSmile = mergeGeometriesWithUvs(browSmile);

  const mkAttr = (name, src) => {
    const a = new THREE.BufferAttribute(new Float32Array(src.attributes.position.array), 3);
    a.name = name;
    return a;
  };
  base.morphAttributes.position = [
    mkAttr('blink', gBlink),
    mkAttr('smile', gSmile),
    mkAttr('surprised', gSurp),
  ];
  attachSingleBoneSkinning(base, rig.byName.Head);
  return finalizeSkinnedMesh('Eyebrows_Mesh', base, browMat, rig.skeleton);
}

function buildTaperedHairStrand(pts, baseRadius, tipRadius, squashZ = 0.65) {
  const segs = 12;
  const radSegs = 8;
  const curve = new THREE.CatmullRomCurve3(pts);
  const frames = curve.computeFrenetFrames(segs, false);
  const pos = [];
  const uv = [];
  const idx = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const pt = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = baseRadius * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.5) * (1 - t * 0.92) + tipRadius * t;

    for (let j = 0; j <= radSegs; j++) {
      const a = (j / radSegs) * Math.PI * 2;
      const ca = Math.cos(a) * r;
      const sa = Math.sin(a) * r * squashZ;
      pos.push(pt.x + N.x * ca + B.x * sa, pt.y + N.y * ca + B.y * sa, pt.z + N.z * ca + B.z * sa);
      uv.push(j / radSegs, t);
    }
  }

  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * (radSegs + 1) + j;
      const b = a + 1;
      const c = (i + 1) * (radSegs + 1) + j;
      const d = c + 1;
      idx.push(a, c, b);
      idx.push(b, c, d);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function buildPixarHairMesh(rig, hairMat) {
  const geoms = [];

  const capSegU = 40;
  const capSegV = 28;
  const capPos = [];
  const capUv = [];
  const capIdx = [];
  const headCy = 1.084;
  const headCz = 0.011;

  for (let iv = 0; iv <= capSegV; iv++) {
    const v = iv / capSegV;
    const theta = v * Math.PI * 0.66;
    for (let iu = 0; iu <= capSegU; iu++) {
      const u = iu / capSegU;
      const phi = (u - 0.5) * Math.PI * 2;
      const nx = Math.sin(phi) * Math.sin(theta);
      const ny = Math.cos(theta);
      const nz = Math.cos(phi) * Math.sin(theta);

      // Lift front hairline cleanly above forehead & eyebrows with softly scalloped organic transition
      const frontLift = nz > 0.08 ? smoothstep(0.08, 0.82, nz) * 0.50 : 0;
      const hairlineWave = v > 0.72 && nz > 0.1 ? Math.sin(phi * 10 + 0.6) * 0.024 * smoothstep(0.72, 1.0, v) : 0;
      const adjTheta = theta * (1 - frontLift + hairlineWave);
      const ax = Math.sin(phi) * Math.sin(adjTheta);
      const ay = Math.cos(adjTheta);
      const az = Math.cos(phi) * Math.sin(adjTheta);

      const rimBevel = smoothstep(0.84, 1.0, v);
      const thickness = (0.018 + Math.max(0, ay) * 0.022 + Math.max(0, az) * 0.010) * (1 - rimBevel * 0.82);
      const x = ax * (0.163 + thickness);
      const y = headCy + ay * (0.169 + thickness);
      const z = headCz + az * (0.155 + thickness);

      capPos.push(x, y, z);
      capUv.push(u, v);
    }
  }
  for (let iv = 0; iv < capSegV; iv++) {
    for (let iu = 0; iu < capSegU; iu++) {
      const a = iv * (capSegU + 1) + iu;
      const b = a + 1;
      const c = (iv + 1) * (capSegU + 1) + iu;
      const d = c + 1;
      capIdx.push(a, c, b);
      capIdx.push(b, c, d);
    }
  }
  const capGeom = new THREE.BufferGeometry();
  capGeom.setAttribute('position', new THREE.Float32BufferAttribute(capPos, 3));
  capGeom.setAttribute('uv', new THREE.Float32BufferAttribute(capUv, 2));
  capGeom.setIndex(capIdx);
  geoms.push(capGeom);

  // Seamless overlapping swept-up pompadour waves rooted cleanly ABOVE the cap hairline (zero picket-fence spikes!)
  const frontTufts = [
    [[-0.122, 1.196, 0.095], [-0.095, 1.250, 0.136], [-0.045, 1.292, 0.112], [0.014, 1.300, 0.062]],
    [[-0.088, 1.202, 0.114], [-0.060, 1.264, 0.150], [-0.008, 1.302, 0.120], [0.048, 1.302, 0.062]],
    [[-0.054, 1.206, 0.126], [-0.026, 1.274, 0.160], [0.026, 1.312, 0.122], [0.080, 1.300, 0.056]],
    [[-0.020, 1.208, 0.130], [0.006, 1.280, 0.164], [0.054, 1.316, 0.120], [0.104, 1.292, 0.046]],
    [[0.014, 1.206, 0.126], [0.038, 1.274, 0.156], [0.082, 1.308, 0.110], [0.126, 1.276, 0.038]],
    [[0.046, 1.202, 0.118], [0.070, 1.262, 0.144], [0.110, 1.290, 0.096], [0.144, 1.254, 0.026]],
    [[0.076, 1.196, 0.106], [0.098, 1.246, 0.126], [0.132, 1.264, 0.076], [0.154, 1.224, 0.016]],
    [[0.104, 1.188, 0.090], [0.126, 1.226, 0.104], [0.148, 1.236, 0.056], [0.162, 1.200, 0.004]],
    // Crown & mid-head smooth flow merging front wave into back silhouette
    [[-0.096, 1.226, 0.044], [-0.058, 1.290, 0.058], [0.000, 1.318, 0.032], [0.060, 1.298, -0.016]],
    [[-0.050, 1.232, 0.038], [-0.012, 1.300, 0.050], [0.046, 1.320, 0.018], [0.098, 1.284, -0.034]],
    [[0.002, 1.236, 0.036], [0.036, 1.306, 0.044], [0.088, 1.314, 0.006], [0.128, 1.266, -0.048]],
    [[0.048, 1.230, 0.022], [0.078, 1.294, 0.026], [0.118, 1.290, -0.022], [0.146, 1.236, -0.072]],
    [[-0.060, 1.234, -0.024], [-0.024, 1.304, -0.020], [0.034, 1.298, -0.052], [0.082, 1.254, -0.096]],
    [[0.010, 1.236, -0.028], [0.042, 1.302, -0.028], [0.094, 1.284, -0.066], [0.132, 1.234, -0.106]],
  ];
  for (let i = 0; i < frontTufts.length; i++) {
    const pts = frontTufts[i];
    const rBase = i < 8 ? 0.048 : 0.044;
    geoms.push(
      buildTaperedHairStrand(
        pts.map((p) => new THREE.Vector3(...p)),
        rBase,
        0.018,
        0.48
      )
    );
  }

  // Neat tapered temple side-fade blending smoothly into side cap above ears
  for (const side of [1, -1]) {
    geoms.push(
      buildTaperedHairStrand(
        [
          new THREE.Vector3(side * 0.142, 1.174, 0.034),
          new THREE.Vector3(side * 0.154, 1.148, 0.012),
          new THREE.Vector3(side * 0.150, 1.116, -0.004),
        ],
        0.026,
        0.009,
        0.52
      )
    );
    geoms.push(
      buildTaperedHairStrand(
        [
          new THREE.Vector3(side * 0.135, 1.202, 0.014),
          new THREE.Vector3(side * 0.168, 1.180, -0.024),
          new THREE.Vector3(side * 0.166, 1.132, -0.056),
        ],
        0.036,
        0.011,
        0.58
      )
    );
  }

  for (let i = -3; i <= 3; i++) {
    const x = i * 0.042;
    geoms.push(
      buildTaperedHairStrand(
        [
          new THREE.Vector3(x, 1.216, -0.092),
          new THREE.Vector3(x * 1.10, 1.150, -0.152),
          new THREE.Vector3(x * 1.04, 1.062, -0.162),
          new THREE.Vector3(x * 0.90, 0.975, -0.130),
        ],
        0.042,
        0.012,
        0.58
      )
    );
  }

  const merged = mergeGeometriesWithUvs(geoms);
  attachSingleBoneSkinning(merged, rig.byName.Head);
  return finalizeSkinnedMesh('Hair_Mesh', merged, hairMat, rig.skeleton);
}

function buildRoundedRectCurve(cx, cy, cz, w, h, r) {
  const hw = w / 2;
  const hh = h / 2;
  const pts = [];
  const corners = [
    [cx + hw - r, cy + hh - r, 0, Math.PI / 2],
    [cx - hw + r, cy + hh - r, Math.PI / 2, Math.PI],
    [cx - hw + r, cy - hh + r, Math.PI, Math.PI * 1.5],
    [cx + hw - r, cy - hh + r, Math.PI * 1.5, Math.PI * 2],
  ];
  for (let c = 0; c < corners.length; c++) {
    const [ox, oy, a0, a1] = corners[c];
    for (let s = 0; s <= 4; s++) {
      const a = a0 + (a1 - a0) * (s / 4);
      pts.push(new THREE.Vector3(ox + Math.cos(a) * r, oy + Math.sin(a) * r, cz));
    }
    // Insert midpoint along straight rim edge so centripetal Catmull-Rom never kinks corners
    if (c === 0) pts.push(new THREE.Vector3(cx, cy + hh, cz));
    if (c === 1) pts.push(new THREE.Vector3(cx - hw, cy, cz));
    if (c === 2) pts.push(new THREE.Vector3(cx, cy - hh, cz));
    if (c === 3) pts.push(new THREE.Vector3(cx + hw, cy, cz));
  }
  return new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.25);
}

function buildClearEyeglasses(rig, frameMat, lensMat) {
  const frameGeoms = [];
  const lensGeoms = [];
  const lensZ = 0.178;
  const lensY = 1.088;
  const lensX = 0.062;

  for (const side of [1, -1]) {
    const rimCurve = buildRoundedRectCurve(side * lensX, lensY, lensZ, 0.088, 0.062, 0.017);
    frameGeoms.push(new THREE.TubeGeometry(rimCurve, 44, 0.0027, 8, true));

    const lensShape = new THREE.Shape();
    const lw = 0.041;
    const lh = 0.0285;
    const lr = 0.015;
    lensShape.absarc(-lw + lr, -lh + lr, lr, Math.PI, Math.PI * 1.5, false);
    lensShape.absarc(lw - lr, -lh + lr, lr, Math.PI * 1.5, Math.PI * 2, false);
    lensShape.absarc(lw - lr, lh - lr, lr, 0, Math.PI * 0.5, false);
    lensShape.absarc(-lw + lr, lh - lr, lr, Math.PI * 0.5, Math.PI, false);
    const lensGeom = new THREE.ShapeGeometry(lensShape, 10);
    lensGeom.translate(side * lensX, lensY, lensZ - 0.001);
    lensGeoms.push(lensGeom);

    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * (lensX + 0.044), lensY + 0.015, lensZ - 0.002),
      new THREE.Vector3(side * 0.152, lensY + 0.014, 0.086),
      new THREE.Vector3(side * 0.164, lensY + 0.010, 0.01),
      new THREE.Vector3(side * 0.160, lensY - 0.012, -0.045),
    ]);
    frameGeoms.push(new THREE.TubeGeometry(armCurve, 18, 0.0024, 7, false));
  }

  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.018, lensY + 0.006, lensZ - 0.003),
    new THREE.Vector3(0, lensY + 0.010, lensZ - 0.002),
    new THREE.Vector3(0.018, lensY + 0.006, lensZ - 0.003),
  ]);
  frameGeoms.push(new THREE.TubeGeometry(bridgeCurve, 12, 0.0027, 8, false));

  const mergedFrame = mergeGeometriesWithUvs(frameGeoms);
  attachSingleBoneSkinning(mergedFrame, rig.byName.Head);
  const glassesMesh = finalizeSkinnedMesh('Glasses_Mesh', mergedFrame, frameMat, rig.skeleton);
  glassesMesh.castShadow = false;

  const mergedLenses = mergeGeometriesWithUvs(lensGeoms);
  attachSingleBoneSkinning(mergedLenses, rig.byName.Head);
  const lensesMesh = finalizeSkinnedMesh('Glasses_Lenses_Mesh', mergedLenses, lensMat, rig.skeleton);
  lensesMesh.castShadow = false;

  return { glassesMesh, lensesMesh };
}

// ============================================================================
// 4. SMOOTH LOFTED & SKINNED BODY, HANDS, OUTFITS & SNEAKERS
// ============================================================================

function buildTorsoLoft(slices, radialSegs = 28) {
  const pos = [];
  const uv = [];
  const idx = [];

  for (let i = 0; i < slices.length; i++) {
    const s = slices[i];
    const v = i / (slices.length - 1);
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const a = u * Math.PI * 2;
      const x = Math.cos(a) * s.rx;
      const z = (s.zOffset ?? 0) + Math.sin(a) * s.rz;
      pos.push(x, s.y, z);
      uv.push(u * 2, v * 2);
    }
  }
  for (let i = 0; i < slices.length - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * (radialSegs + 1) + j;
      const b = a + 1;
      const c = (i + 1) * (radialSegs + 1) + j;
      const d = c + 1;
      idx.push(a, b, c);
      idx.push(b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function createSmoothPocketGeometry() {
  // Tailored curved kangaroo pocket conforming cleanly to lower hoodie chest without protruding outward
  const shape = new THREE.Shape();
  shape.moveTo(-0.072, -0.040);
  shape.lineTo(0.072, -0.040);
  shape.quadraticCurveTo(0.082, -0.040, 0.082, -0.022);
  shape.lineTo(0.062, 0.036);
  shape.quadraticCurveTo(0.058, 0.044, 0.048, 0.044);
  shape.lineTo(-0.048, 0.044);
  shape.quadraticCurveTo(-0.058, 0.044, -0.062, 0.036);
  shape.lineTo(-0.082, -0.022);
  shape.quadraticCurveTo(-0.082, -0.040, -0.072, -0.040);

  const g = new THREE.ExtrudeGeometry(shape, {
    depth: 0.004,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.003,
    bevelThickness: 0.003,
  });
  g.center();
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    // Curve flush along front torso ellipse
    p.setZ(i, p.getZ(i) - (x * x) * 3.5);
  }
  g.translate(0, 0.562, 0.104);
  // Normalize UVs to match torso cylindrical cotton knit density cleanly
  for (let i = 0; i < p.count; i++) {
    uv.setXY(i, p.getX(i) / 0.34 + 0.5, (p.getY(i) - 0.44) * 1.85);
  }
  return g;
}

function buildContinuousArmGeometry(rig, side, profileFn) {
  const pShoulder = rig.worldPos[side > 0 ? 'UpperArm_L' : 'UpperArm_R'];
  const pElbow = rig.worldPos[side > 0 ? 'LowerArm_L' : 'LowerArm_R'];
  const pWrist = rig.worldPos[side > 0 ? 'Hand_L' : 'Hand_R'];

  const pRoot = pShoulder.clone().lerp(new THREE.Vector3(0, 0.83, 0), 0.38);
  const curve = new THREE.CatmullRomCurve3([pRoot, pShoulder, pElbow, pWrist]);

  const segs = 22;
  const radSegs = 16;
  const pos = [];
  const uv = [];
  const idx = [];
  const frames = curve.computeFrenetFrames(segs, false);

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const pt = curve.getPointAt(t);
    const { rx, ry } = profileFn(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radSegs; j++) {
      const u = j / radSegs;
      const a = u * Math.PI * 2;
      const ca = Math.cos(a) * rx;
      const sa = Math.sin(a) * ry;
      pos.push(pt.x + N.x * ca + B.x * sa, pt.y + N.y * ca + B.y * sa, pt.z + N.z * ca + B.z * sa);
      uv.push(u, t * 2);
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * (radSegs + 1) + j;
      const b = a + 1;
      const c = (i + 1) * (radSegs + 1) + j;
      const d = c + 1;
      idx.push(a, c, b);
      idx.push(b, c, d);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function attachArmSkinning(geom, rig, side) {
  const bChest = rig.byName.Chest;
  const bShld = rig.byName[side > 0 ? 'Shoulder_L' : 'Shoulder_R'];
  const bUp = rig.byName[side > 0 ? 'UpperArm_L' : 'UpperArm_R'];
  const bLow = rig.byName[side > 0 ? 'LowerArm_L' : 'LowerArm_R'];
  const bHand = rig.byName[side > 0 ? 'Hand_L' : 'Hand_R'];

  const xShld = Math.abs(rig.worldPos[side > 0 ? 'UpperArm_L' : 'UpperArm_R'].x);
  const xElbow = Math.abs(rig.worldPos[side > 0 ? 'LowerArm_L' : 'LowerArm_R'].x);
  const xWrist = Math.abs(rig.worldPos[side > 0 ? 'Hand_L' : 'Hand_R'].x);

  return attachWeightedSkinning(geom, (x) => {
    const ax = Math.abs(x);
    if (ax < xShld) {
      const t = smoothstep(0.075, xShld, ax);
      return [
        [bChest, 1 - t],
        [bShld, t * 0.5],
        [bUp, t * 0.5],
      ];
    }
    if (ax < xElbow) {
      const wLow = smoothstep(xElbow - 0.045, xElbow + 0.035, ax);
      return [
        [bUp, 1 - wLow],
        [bLow, wLow],
      ];
    }
    const wHand = smoothstep(xWrist - 0.03, xWrist + 0.02, ax);
    return [
      [bLow, 1 - wHand],
      [bHand, wHand],
    ];
  });
}

function buildSculptedHandsMesh(rig, skinMat, curledRightHand = false) {
  const geoms = [];
  for (const side of [1, -1]) {
    const wrist = rig.worldPos[side > 0 ? 'Hand_L' : 'Hand_R'];
    const dir = new THREE.Vector3(side * Math.cos(0.59), -Math.sin(0.59), 0).normalize();
    const palmCenter = wrist.clone().addScaledVector(dir, 0.035);

    const palm = new THREE.SphereGeometry(0.034, 16, 14);
    palm.scale(1.15, 0.68, 0.96);
    palm.rotateZ(side > 0 ? -0.59 : 0.59);
    palm.translate(palmCenter.x, palmCenter.y, palmCenter.z);
    geoms.push(palm);

    const curl = side < 0 && curledRightHand ? 0.55 : 0.14;
    for (let f = 0; f < 4; f++) {
      const fZ = (f - 1.5) * 0.0135;
      const fLen = f === 1 || f === 2 ? 0.038 : f === 0 ? 0.034 : 0.028;
      const p0 = palmCenter.clone().add(new THREE.Vector3(dir.x * 0.020, dir.y * 0.020, fZ));
      const p1 = p0.clone().add(new THREE.Vector3(dir.x * fLen * 0.6, dir.y * fLen * 0.6 - curl * 0.012, fZ * 0.15 + curl * 0.012));
      const p2 = p1.clone().add(new THREE.Vector3(dir.x * fLen * 0.4 - curl * side * 0.014, dir.y * fLen * 0.4 - curl * 0.020, curl * 0.014));
      geoms.push(buildTaperedHairStrand([p0, p1, p2], 0.009, 0.0055, 0.92));
    }

    const t0 = palmCenter.clone().add(new THREE.Vector3(0, 0.006, 0.022));
    const t1 = t0.clone().add(new THREE.Vector3(dir.x * 0.022, dir.y * 0.016, 0.015));
    const t2 = t1.clone().add(new THREE.Vector3(dir.x * 0.014, dir.y * 0.006, 0.007));
    geoms.push(buildTaperedHairStrand([t0, t1, t2], 0.010, 0.006, 0.92));
  }

  const merged = mergeGeometriesWithUvs(geoms);
  attachWeightedSkinning(merged, (x) => [[x >= 0 ? rig.byName.Hand_L : rig.byName.Hand_R, 1]]);
  return finalizeSkinnedMesh('Hands_Mesh', merged, skinMat, rig.skeleton);
}

function buildNeckMesh(rig, skinMat) {
  const neck = buildTorsoLoft(
    [
      { y: 0.82, rx: 0.062, rz: 0.058 },
      { y: 0.86, rx: 0.054, rz: 0.052 },
      { y: 0.90, rx: 0.051, rz: 0.049 },
      { y: 0.94, rx: 0.056, rz: 0.054 },
    ],
    22
  );
  attachWeightedSkinning(neck, (_, y) => {
    if (y < 0.86) {
      const wNeck = smoothstep(0.82, 0.86, y);
      return [
        [rig.byName.Chest, 1 - wNeck],
        [rig.byName.Neck, wNeck],
      ];
    }
    const wHead = smoothstep(0.885, 0.93, y);
    return [
      [rig.byName.Neck, 1 - wHead],
      [rig.byName.Head, wHead],
    ];
  });
  return finalizeSkinnedMesh('Neck_Mesh', neck, skinMat, rig.skeleton);
}

function buildTrousersGeometry(rig, { cargoPockets = false, rolledCuffs = true } = {}) {
  const geoms = [];

  geoms.push(
    buildTorsoLoft(
      [
        { y: 0.41, rx: 0.136, rz: 0.098 },
        { y: 0.46, rx: 0.138, rz: 0.100 },
        { y: 0.51, rx: 0.130, rz: 0.094 },
      ],
      24
    )
  );

  for (const side of [1, -1]) {
    const cx = side * 0.078;
    const legSlices = [
      { y: 0.47, rx: 0.076, rz: 0.078 },
      { y: 0.37, rx: 0.072, rz: 0.074 },
      { y: 0.27, rx: 0.063, rz: 0.064 },
      { y: 0.17, rx: 0.058, rz: 0.060 },
      { y: 0.105, rx: 0.054, rz: 0.056 },
    ];
    const leg = buildTorsoLoft(legSlices, 20);
    leg.translate(cx, 0, 0);
    geoms.push(leg);

    if (rolledCuffs) {
      const cuff = buildTorsoLoft(
        [
          { y: 0.088, rx: 0.056, rz: 0.058 },
          { y: 0.104, rx: 0.066, rz: 0.068 },
          { y: 0.122, rx: 0.065, rz: 0.067 },
          { y: 0.132, rx: 0.056, rz: 0.058 },
        ],
        20
      );
      cuff.translate(cx, 0, 0);
      geoms.push(cuff);
    }

    if (cargoPockets) {
      const pkt = new THREE.BoxGeometry(0.024, 0.095, 0.078);
      pkt.translate(cx + side * 0.066, 0.33, 0.005);
      geoms.push(pkt);
      const flap = new THREE.BoxGeometry(0.028, 0.022, 0.082);
      flap.translate(cx + side * 0.067, 0.372, 0.005);
      geoms.push(flap);
    }
  }

  const merged = mergeGeometriesWithUvs(geoms);
  attachWeightedSkinning(merged, (x, y) => {
    if (y >= 0.46) {
      return [[rig.byName.Hips, 1]];
    }
    const isLeft = x >= 0;
    const bThigh = rig.byName[isLeft ? 'Thigh_L' : 'Thigh_R'];
    const bShin = rig.byName[isLeft ? 'Shin_L' : 'Shin_R'];
    const bFoot = rig.byName[isLeft ? 'Foot_L' : 'Foot_R'];

    if (y >= 0.41) {
      const wThigh = smoothstep(0.47, 0.41, y);
      return [
        [rig.byName.Hips, 1 - wThigh],
        [bThigh, wThigh],
      ];
    }
    if (y >= 0.22) {
      const wShin = smoothstep(0.30, 0.22, y);
      return [
        [bThigh, 1 - wShin],
        [bShin, wShin],
      ];
    }
    const wFoot = smoothstep(0.11, 0.07, y);
    return [
      [bShin, 1 - wFoot],
      [bFoot, wFoot],
    ];
  });

  return merged;
}

function buildFootwearMeshes(rig, upperMainMat, accentMat) {
  const upperGeoms = [];
  const soleAndTrimGeoms = [];

  for (const side of [1, -1]) {
    const cx = side * 0.078;

    // Sculpted layered sneaker outsole with bevel & heel cushion wedge
    const sole = new THREE.BoxGeometry(0.108, 0.030, 0.212, 3, 2, 6);
    const sPos = sole.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      const vz = sPos.getZ(i);
      const vx = sPos.getX(i);
      const vy = sPos.getY(i);
      if (vz > 0.05) sPos.setX(i, vx * (1 - smoothstep(0.05, 0.108, vz) * 0.28));
      if (vz < -0.05) sPos.setX(i, vx * (1 - smoothstep(-0.05, -0.108, vz) * 0.20));
      if (vy > 0 && vz < -0.02) sPos.setY(i, vy + 0.004);
    }
    sole.translate(cx, 0.015, 0.032);
    upperGeoms.push(sole);

    // Clean stitched white leather toe cap & vamp upper
    const toeCap = new THREE.SphereGeometry(0.051, 20, 14);
    toeCap.scale(0.96, 0.60, 1.15);
    toeCap.translate(cx, 0.042, 0.100);
    upperGeoms.push(toeCap);

    const upper = new THREE.SphereGeometry(0.057, 22, 16);
    upper.scale(0.94, 0.86, 1.65);
    upper.translate(cx, 0.062, 0.018);
    upperGeoms.push(upper);

    // Padded sneaker tongue
    const tongue = new THREE.BoxGeometry(0.048, 0.042, 0.014);
    tongue.rotateX(-0.42);
    tongue.translate(cx, 0.095, 0.042);
    upperGeoms.push(tongue);

    // Signature cobalt-blue padded ankle collar & heel tab accent on crisp white sneakers!
    const collar = new THREE.CylinderGeometry(0.053, 0.057, 0.046, 18);
    collar.translate(cx, 0.092, -0.022);
    soleAndTrimGeoms.push(collar);

    const heelTab = new THREE.BoxGeometry(0.042, 0.044, 0.018);
    heelTab.translate(cx, 0.066, -0.068);
    soleAndTrimGeoms.push(heelTab);

    for (const sSide of [-1, 1]) {
      const stripe = new THREE.BoxGeometry(0.007, 0.022, 0.070);
      stripe.rotateX(0.32);
      stripe.translate(cx + sSide * 0.050, 0.058, 0.012);
      soleAndTrimGeoms.push(stripe);
    }

    // Crisp crossed white sneaker laces across vamp
    for (let l = 0; l < 4; l++) {
      const lace = new THREE.CylinderGeometry(0.0036, 0.0036, 0.046, 8);
      lace.rotateZ(Math.PI / 2 + (l % 2 === 0 ? 0.14 : -0.14));
      lace.translate(cx, 0.088 - l * 0.011, 0.036 + l * 0.019);
      upperGeoms.push(lace);
    }
  }

  const skinShoe = (g) =>
    attachWeightedSkinning(g, (x, _, z) => {
      const isL = x >= 0;
      const bFoot = rig.byName[isL ? 'Foot_L' : 'Foot_R'];
      const bToe = rig.byName[isL ? 'Toe_L' : 'Toe_R'];
      const wToe = smoothstep(0.05, 0.095, z);
      return [
        [bFoot, 1 - wToe],
        [bToe, wToe],
      ];
    });

  return {
    upperMesh: finalizeSkinnedMesh('Sneakers_Upper_Mesh', skinShoe(mergeGeometriesWithUvs(upperGeoms)), upperMainMat, rig.skeleton),
    soleMesh: finalizeSkinnedMesh('Sneakers_Sole_Mesh', skinShoe(mergeGeometriesWithUvs(soleAndTrimGeoms)), accentMat, rig.skeleton),
  };
}

// ============================================================================
// 5. THREE CHARACTER VARIANTS (BOY, LANTERN, FESTIVE)
// ============================================================================

async function buildCharacterVariant(variant, texMats) {
  const rig = createHumanoidSkeleton();
  const root = new THREE.Group();
  root.name = `Swapnil_${variant}`;
  root.add(rig.Hips);

  const headMesh = buildSculptedHeadMesh(rig, texMats.faceMat);
  const { scleraMesh, irisMesh, pupilMesh, corneaMesh, lidsMesh, lashesMesh } = buildPixarEyesAndLids(
    rig,
    texMats.scleraMat,
    texMats.eyeMat,
    texMats.pupilMat,
    texMats.corneaMat,
    texMats.skinMat,
    texMats.browMat
  );
  const browsMesh = buildEyebrowsMesh(rig, texMats.browMat);
  const hairMesh = buildPixarHairMesh(rig, texMats.hairMat);
  const { glassesMesh, lensesMesh } = buildClearEyeglasses(rig, texMats.glassesFrameMat, texMats.corneaMat);
  const neckMesh = buildNeckMesh(rig, texMats.skinMat);
  const handsMesh = buildSculptedHandsMesh(rig, texMats.skinMat, variant === 'lantern');

  root.add(headMesh, scleraMesh, irisMesh, pupilMesh, corneaMesh, lidsMesh, lashesMesh, browsMesh, hairMesh, glassesMesh, lensesMesh, neckMesh, handsMesh);

  if (variant === 'boy') {
    const torso = buildTorsoLoft([
      { y: 0.46, rx: 0.146, rz: 0.106 },
      { y: 0.48, rx: 0.153, rz: 0.113 },
      { y: 0.56, rx: 0.156, rz: 0.116 },
      { y: 0.67, rx: 0.160, rz: 0.118 },
      { y: 0.79, rx: 0.165, rz: 0.120 },
      { y: 0.86, rx: 0.148, rz: 0.108 },
      { y: 0.89, rx: 0.086, rz: 0.076 },
    ]);
    const hemCuff = buildTorsoLoft([
      { y: 0.448, rx: 0.147, rz: 0.107 },
      { y: 0.478, rx: 0.154, rz: 0.114 },
    ]);
    const pocket = createSmoothPocketGeometry();
    const hoodCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.074, 0.86, 0.064),
      new THREE.Vector3(-0.108, 0.88, -0.02),
      new THREE.Vector3(0, 0.89, -0.115),
      new THREE.Vector3(0.108, 0.88, -0.02),
      new THREE.Vector3(0.074, 0.86, 0.064),
    ]);
    const hood = new THREE.TubeGeometry(hoodCurve, 24, 0.032, 12, false);

    const armL = buildContinuousArmGeometry(rig, 1, (t) => ({
      rx: THREE.MathUtils.lerp(0.058, 0.041, t),
      ry: THREE.MathUtils.lerp(0.058, 0.041, t),
    }));
    const armR = buildContinuousArmGeometry(rig, -1, (t) => ({
      rx: THREE.MathUtils.lerp(0.058, 0.041, t),
      ry: THREE.MathUtils.lerp(0.058, 0.041, t),
    }));

    const hoodieTorso = mergeGeometriesWithUvs([torso, hemCuff, pocket, hood]);
    attachWeightedSkinning(hoodieTorso, (_, y) => {
      if (y < 0.57) {
        const w = smoothstep(0.48, 0.57, y);
        return [[rig.byName.Hips, 1 - w], [rig.byName.Spine, w]];
      }
      if (y < 0.71) {
        const w = smoothstep(0.57, 0.71, y);
        return [[rig.byName.Spine, 1 - w], [rig.byName.Chest, w]];
      }
      const w = smoothstep(0.83, 0.90, y);
      return [[rig.byName.Chest, 1 - w * 0.5], [rig.byName.Neck, w * 0.5]];
    });
    attachArmSkinning(armL, rig, 1);
    attachArmSkinning(armR, rig, -1);

    root.add(
      finalizeSkinnedMesh('Hoodie_Torso_Mesh', hoodieTorso, texMats.hoodieMat, rig.skeleton),
      finalizeSkinnedMesh('Hoodie_ArmL_Mesh', armL, texMats.hoodieMat, rig.skeleton),
      finalizeSkinnedMesh('Hoodie_ArmR_Mesh', armR, texMats.hoodieMat, rig.skeleton)
    );

    const stringGeoms = [];
    for (const s of [-1, 1]) {
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.036, 0.86, 0.090),
        new THREE.Vector3(s * 0.040, 0.79, 0.123),
        new THREE.Vector3(s * 0.038, 0.72, 0.124),
      ]);
      stringGeoms.push(new THREE.TubeGeometry(c, 12, 0.0052, 6, false));
      const aglet = new THREE.CylinderGeometry(0.0068, 0.0068, 0.015, 8);
      aglet.translate(s * 0.038, 0.714, 0.124);
      stringGeoms.push(aglet);
    }
    const stringsMerged = mergeGeometriesWithUvs(stringGeoms);
    attachSingleBoneSkinning(stringsMerged, rig.byName.Chest);
    root.add(finalizeSkinnedMesh('Hoodie_Strings_Mesh', stringsMerged, texMats.whiteMat, rig.skeleton));

    const pantsGeom = buildTrousersGeometry(rig, { cargoPockets: true, rolledCuffs: true });
    root.add(finalizeSkinnedMesh('Pants_Mesh', pantsGeom, texMats.khakiMat, rig.skeleton));

    const shoes = buildFootwearMeshes(rig, texMats.whiteMat, texMats.sneakerBlueMat);
    root.add(shoes.upperMesh, shoes.soleMesh);
  } else if (variant === 'lantern') {
    const innerSweater = buildTorsoLoft([
      { y: 0.73, rx: 0.095, rz: 0.09 },
      { y: 0.87, rx: 0.082, rz: 0.078 },
    ]);
    attachSingleBoneSkinning(innerSweater, rig.byName.Chest);
    root.add(finalizeSkinnedMesh('Sweater_Inner_Mesh', innerSweater, texMats.charcoalMat, rig.skeleton));

    const coatTorso = buildTorsoLoft([
      { y: 0.34, rx: 0.168, rz: 0.122 },
      { y: 0.46, rx: 0.164, rz: 0.120 },
      { y: 0.60, rx: 0.162, rz: 0.118 },
      { y: 0.75, rx: 0.170, rz: 0.124 },
      { y: 0.86, rx: 0.152, rz: 0.112 },
      { y: 0.89, rx: 0.092, rz: 0.080 },
    ]);
    const hoodCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.078, 0.865, 0.066),
      new THREE.Vector3(-0.116, 0.885, -0.02),
      new THREE.Vector3(0, 0.895, -0.122),
      new THREE.Vector3(0.116, 0.885, -0.02),
      new THREE.Vector3(0.078, 0.865, 0.066),
    ]);
    const coatHood = new THREE.TubeGeometry(hoodCurve, 22, 0.035, 10, false);

    const armL = buildContinuousArmGeometry(rig, 1, (t) => ({
      rx: THREE.MathUtils.lerp(0.062, 0.045, t),
      ry: THREE.MathUtils.lerp(0.062, 0.045, t),
    }));
    const armR = buildContinuousArmGeometry(rig, -1, (t) => ({
      rx: THREE.MathUtils.lerp(0.062, 0.045, t),
      ry: THREE.MathUtils.lerp(0.062, 0.045, t),
    }));

    const coatBody = mergeGeometriesWithUvs([coatTorso, coatHood]);
    attachWeightedSkinning(coatBody, (x, y) => {
      if (y < 0.44) {
        const isL = x >= 0;
        const w = smoothstep(0.44, 0.34, y);
        return [[rig.byName.Hips, 1 - w * 0.55], [rig.byName[isL ? 'Thigh_L' : 'Thigh_R'], w * 0.55]];
      }
      if (y < 0.58) {
        const w = smoothstep(0.44, 0.58, y);
        return [[rig.byName.Hips, 1 - w], [rig.byName.Spine, w]];
      }
      if (y < 0.73) {
        const w = smoothstep(0.58, 0.73, y);
        return [[rig.byName.Spine, 1 - w], [rig.byName.Chest, w]];
      }
      return [[rig.byName.Chest, 1]];
    });
    attachArmSkinning(armL, rig, 1);
    attachArmSkinning(armR, rig, -1);

    root.add(
      finalizeSkinnedMesh('Coat_Torso_Mesh', coatBody, texMats.crimsonMat, rig.skeleton),
      finalizeSkinnedMesh('Coat_ArmL_Mesh', armL, texMats.crimsonMat, rig.skeleton),
      finalizeSkinnedMesh('Coat_ArmR_Mesh', armR, texMats.crimsonMat, rig.skeleton)
    );

    const leatherGeoms = [];
    const woodGeoms = [];
    for (let i = 0; i < 3; i++) {
      const ty = 0.75 - i * 0.11;
      for (const side of [-1, 1]) {
        const patch = new THREE.CylinderGeometry(0.014, 0.014, 0.008, 10);
        patch.rotateX(Math.PI / 2);
        patch.scale(1.3, 0.85, 1);
        patch.translate(side * 0.036, ty, 0.120);
        leatherGeoms.push(patch);
      }
      const toggle = new THREE.CylinderGeometry(0.007, 0.005, 0.034, 8);
      toggle.rotateZ(Math.PI / 2);
      toggle.translate(0, ty, 0.126);
      woodGeoms.push(toggle);
    }
    const leatherMerged = mergeGeometriesWithUvs(leatherGeoms);
    const woodMerged = mergeGeometriesWithUvs(woodGeoms);
    attachWeightedSkinning(leatherMerged, (_, y) => [[y > 0.64 ? rig.byName.Chest : rig.byName.Spine, 1]]);
    attachWeightedSkinning(woodMerged, (_, y) => [[y > 0.64 ? rig.byName.Chest : rig.byName.Spine, 1]]);
    root.add(
      finalizeSkinnedMesh('Coat_Patches_Mesh', leatherMerged, texMats.leatherMat, rig.skeleton),
      finalizeSkinnedMesh('Coat_Toggles_Mesh', woodMerged, texMats.woodToggleMat, rig.skeleton)
    );

    const pantsGeom = buildTrousersGeometry(rig, { cargoPockets: false, rolledCuffs: false });
    root.add(finalizeSkinnedMesh('Pants_Mesh', pantsGeom, texMats.charcoalMat, rig.skeleton));
    const shoes = buildFootwearMeshes(rig, texMats.charcoalMat, texMats.slateSoleMat);
    root.add(shoes.upperMesh, shoes.soleMesh);

    const lanternGroup = new THREE.Group();
    lanternGroup.name = 'GoldenLantern_Held';
    lanternGroup.rotation.z = -0.59;
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.048, -0.045, 0),
      new THREE.Vector3(-0.052, 0.015, 0),
      new THREE.Vector3(0, 0.036, 0),
      new THREE.Vector3(0.052, 0.015, 0),
      new THREE.Vector3(0.048, -0.045, 0),
    ]);
    const lHandle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 16, 0.0042, 6, false), texMats.brassMat);
    const lCrown = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.052, 8), texMats.brassMat);
    lCrown.position.y = -0.062;
    const lCore = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.040, 0.10, 12), texMats.lanternGlowMat);
    lCore.position.y = -0.132;
    const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.072, 0.024, 8), texMats.brassMat);
    lBase.position.y = -0.192;
    lanternGroup.add(lHandle, lCrown, lCore, lBase);
    for (let s = 0; s < 4; s++) {
      const a = (s / 4) * Math.PI * 2 + Math.PI / 4;
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.115, 6), texMats.brassMat);
      strut.position.set(Math.cos(a) * 0.056, -0.132, Math.sin(a) * 0.056);
      lanternGroup.add(strut);
    }
    rig.HandSocket_R.add(lanternGroup);
  } else {
    const armL = buildContinuousArmGeometry(rig, 1, (t) => ({
      rx: THREE.MathUtils.lerp(0.054, 0.036, t),
      ry: THREE.MathUtils.lerp(0.054, 0.036, t),
    }));
    const armR = buildContinuousArmGeometry(rig, -1, (t) => ({
      rx: THREE.MathUtils.lerp(0.054, 0.036, t),
      ry: THREE.MathUtils.lerp(0.054, 0.036, t),
    }));
    const collar = buildTorsoLoft([
      { y: 0.86, rx: 0.068, rz: 0.066 },
      { y: 0.90, rx: 0.064, rz: 0.062 },
    ]);
    const kurtaHem = buildTorsoLoft([
      { y: 0.39, rx: 0.154, rz: 0.112 },
      { y: 0.48, rx: 0.152, rz: 0.112 },
    ]);
    const shirtMerged = mergeGeometriesWithUvs([collar, kurtaHem]);
    attachWeightedSkinning(shirtMerged, (_, y) => [
      [y > 0.69 ? rig.byName.Chest : rig.byName.Hips, 1],
    ]);
    attachArmSkinning(armL, rig, 1);
    attachArmSkinning(armR, rig, -1);

    root.add(
      finalizeSkinnedMesh('Kurta_Body_Mesh', shirtMerged, texMats.whiteMat, rig.skeleton),
      finalizeSkinnedMesh('Kurta_ArmL_Mesh', armL, texMats.whiteMat, rig.skeleton),
      finalizeSkinnedMesh('Kurta_ArmR_Mesh', armR, texMats.whiteMat, rig.skeleton)
    );

    const vestGeom = buildTorsoLoft([
      { y: 0.475, rx: 0.156, rz: 0.116 },
      { y: 0.56, rx: 0.156, rz: 0.116 },
      { y: 0.69, rx: 0.160, rz: 0.120 },
      { y: 0.81, rx: 0.164, rz: 0.120 },
      { y: 0.875, rx: 0.138, rz: 0.102 },
      { y: 0.895, rx: 0.074, rz: 0.070 },
    ]);
    const pkt = new THREE.BoxGeometry(0.052, 0.012, 0.014);
    pkt.translate(0.066, 0.75, 0.120);
    const vestMerged = mergeGeometriesWithUvs([vestGeom, pkt]);
    attachWeightedSkinning(vestMerged, (_, y) => {
      if (y < 0.56) {
        const w = smoothstep(0.48, 0.56, y);
        return [[rig.byName.Hips, 1 - w], [rig.byName.Spine, w]];
      }
      const w = smoothstep(0.56, 0.71, y);
      return [[rig.byName.Spine, 1 - w], [rig.byName.Chest, w]];
    });
    root.add(finalizeSkinnedMesh('NehruVest_Mesh', vestMerged, texMats.mintBrocadeMat, rig.skeleton));

    const btnGeoms = [];
    for (let b = 0; b < 5; b++) {
      const btn = new THREE.CylinderGeometry(0.0085, 0.0085, 0.007, 12);
      btn.rotateX(Math.PI / 2);
      btn.translate(0, 0.825 - b * 0.065, 0.122);
      btnGeoms.push(btn);
    }
    const btnsMerged = mergeGeometriesWithUvs(btnGeoms);
    attachWeightedSkinning(btnsMerged, (_, y) => [[y > 0.64 ? rig.byName.Chest : rig.byName.Spine, 1]]);
    root.add(finalizeSkinnedMesh('Vest_Buttons_Mesh', btnsMerged, texMats.brassMat, rig.skeleton));

    const wristPt = rig.worldPos.Hand_L.clone().lerp(rig.worldPos.LowerArm_L, 0.2);
    const strap = new THREE.CylinderGeometry(0.039, 0.039, 0.022, 16);
    strap.rotateZ(Math.PI / 2 - 0.59);
    strap.translate(wristPt.x, wristPt.y, wristPt.z);
    attachSingleBoneSkinning(strap, rig.byName.LowerArm_L);
    root.add(finalizeSkinnedMesh('WristWatch_Mesh', strap, texMats.charcoalMat, rig.skeleton));

    const pantsGeom = buildTrousersGeometry(rig, { cargoPockets: false, rolledCuffs: false });
    root.add(finalizeSkinnedMesh('Pants_Mesh', pantsGeom, texMats.whiteMat, rig.skeleton));
    const shoes = buildFootwearMeshes(rig, texMats.woodToggleMat, texMats.slateSoleMat);
    root.add(shoes.upperMesh, shoes.soleMesh);
  }

  const clips = buildAll12AnimationClips(rig, variant === 'lantern');
  return { root, clips };
}

// ============================================================================
// 6. 12 KEYFRAMED SKELETAL ANIMATION CLIPS
// ============================================================================

function buildAll12AnimationClips(rig, hasHeldLantern) {
  const boneNames = Object.keys(rig.restQuat);

  function makeClip(name, duration, sampleTimes, sampleFn) {
    const tracks = [];
    const perBoneQuats = {};
    for (const bName of boneNames) {
      perBoneQuats[bName] = [];
    }
    const hipsPosValues = [];
    const baseHipsY = 0.48;

    for (const t of sampleTimes) {
      const u = duration > 0 ? t / duration : 0;
      const pose = sampleFn(u, t);

      const hOff = pose.hipsOffset ?? [0, 0, 0];
      hipsPosValues.push(hOff[0], baseHipsY + hOff[1], hOff[2]);

      for (const bName of boneNames) {
        const euler = pose[bName] ?? [0, 0, 0];
        const deltaQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(euler[0], euler[1], euler[2], 'XYZ'));
        const finalQ = rig.restQuat[bName].clone().multiply(deltaQ);
        perBoneQuats[bName].push(finalQ.x, finalQ.y, finalQ.z, finalQ.w);
      }
    }

    tracks.push(new THREE.VectorKeyframeTrack('Hips.position', sampleTimes, hipsPosValues));
    for (const bName of boneNames) {
      tracks.push(new THREE.QuaternionKeyframeTrack(`${bName}.quaternion`, sampleTimes, perBoneQuats[bName]));
    }
    return new THREE.AnimationClip(name, duration, tracks);
  }

  function linTimes(n, dur) {
    return Array.from({ length: n + 1 }, (_, i) => (i / n) * dur);
  }

  const L_RELAX = -0.84;
  const R_RELAX = hasHeldLantern ? 0.42 : 0.84;
  const R_LANTERN_FWD = hasHeldLantern ? 0.44 : 0;

  const idleClip = makeClip('idle_breathing', 4.0, linTimes(24, 4.0), (u) => {
    const p = u * Math.PI * 2;
    const breath = Math.sin(p);
    const sway = Math.sin(p * 0.5);
    const gazeCycle = Math.sin(p) * 0.055 + Math.sin(p * 2) * 0.015;
    return {
      hipsOffset: [sway * 0.008, breath * 0.005, 0],
      Hips: [0, sway * 0.026, sway * 0.014],
      Spine: [breath * 0.018, -sway * 0.018, 0],
      Chest: [breath * 0.028, 0, 0],
      Neck: [-breath * 0.012, gazeCycle * 0.35, sway * 0.012],
      Head: [-breath * 0.016, gazeCycle * 0.65, sway * 0.022],
      Shoulder_L: [0, breath * 0.015, breath * 0.024],
      Shoulder_R: [0, -breath * 0.015, -breath * 0.024],
      UpperArm_L: [0, -0.05 + breath * 0.03, L_RELAX - breath * 0.02],
      LowerArm_L: [0, -0.24 - breath * 0.025, 0],
      Hand_L: [0, 0, breath * 0.045],
      UpperArm_R: [0, 0.05 + R_LANTERN_FWD - breath * 0.03, R_RELAX + breath * 0.02],
      LowerArm_R: [0, hasHeldLantern ? 0.52 : 0.24 + breath * 0.025, 0],
      Hand_R: [0, 0, hasHeldLantern ? -0.32 : -breath * 0.045],
    };
  });

  const walkClip = makeClip('walking', 1.0, linTimes(24, 1.0), (u) => {
    const p = u * Math.PI * 2;
    const s = Math.sin(p);
    const c = Math.cos(p);
    const bounce = Math.abs(Math.sin(p)) * 0.032;
    return {
      hipsOffset: [s * 0.014, bounce - 0.012, 0],
      Hips: [0.03, s * 0.08, -s * 0.04],
      Spine: [0.04, -s * 0.06, s * 0.03],
      Chest: [0.03, -s * 0.08, 0],
      Neck: [-0.018, s * 0.018, -s * 0.012],
      Head: [-0.025, s * 0.026, -s * 0.015],
      Shoulder_L: [0, -s * 0.04, 0.02],
      Shoulder_R: [0, -s * 0.04, -0.02],
      Thigh_L: [-s * 0.48, 0, 0],
      Shin_L: [Math.max(0, c) * 0.65 + 0.08, 0, 0],
      Foot_L: [s * 0.22 - Math.max(0, c) * 0.25, 0, 0],
      Thigh_R: [s * 0.48, 0, 0],
      Shin_R: [Math.max(0, -c) * 0.65 + 0.08, 0, 0],
      Foot_R: [-s * 0.22 - Math.max(0, -c) * 0.25, 0, 0],
      UpperArm_L: [0, -s * 0.52 - 0.08, L_RELAX + 0.06],
      LowerArm_L: [0, -0.35 - Math.max(0, s) * 0.28, 0],
      UpperArm_R: [0, hasHeldLantern ? 0.48 - s * 0.14 : -s * 0.52 + 0.08, R_RELAX - 0.06],
      LowerArm_R: [0, hasHeldLantern ? 0.58 : 0.35 + Math.max(0, -s) * 0.28, 0],
    };
  });

  const runClip = makeClip('running', 0.7, linTimes(20, 0.7), (u) => {
    const p = u * Math.PI * 2;
    const s = Math.sin(p);
    const c = Math.cos(p);
    const bounce = Math.abs(Math.sin(p)) * 0.055;
    return {
      hipsOffset: [s * 0.014, bounce - 0.02, 0],
      Hips: [0.10, s * 0.12, -s * 0.05],
      Spine: [0.12, -s * 0.12, 0],
      Chest: [0.08, -s * 0.12, 0],
      Neck: [-0.06, s * 0.03, 0],
      Head: [-0.09, s * 0.04, 0],
      Shoulder_L: [0, -s * 0.06, 0.04],
      Shoulder_R: [0, -s * 0.06, -0.04],
      Thigh_L: [-s * 0.80 - 0.15, 0, 0],
      Shin_L: [Math.max(0, c) * 1.15 + 0.22, 0, 0],
      Foot_L: [s * 0.35, 0, 0],
      Thigh_R: [s * 0.80 - 0.15, 0, 0],
      Shin_R: [Math.max(0, -c) * 1.15 + 0.22, 0, 0],
      Foot_R: [-s * 0.35, 0, 0],
      UpperArm_L: [0, -s * 0.88 - 0.15, L_RELAX + 0.22],
      LowerArm_L: [0, -1.08, 0],
      UpperArm_R: [0, -s * 0.88 + 0.15, R_RELAX - 0.22],
      LowerArm_R: [0, 1.08, 0],
    };
  });

  const waveClip = makeClip('waving', 1.6, linTimes(24, 1.6), (u) => {
    const raise = smoothstep(0, 0.22, u) * (1 - smoothstep(0.78, 1.0, u));
    const waveOsc = Math.sin(clamp((u - 0.18) / 0.62, 0, 1) * Math.PI * 4) * raise;
    return {
      hipsOffset: [0, raise * 0.014, 0],
      Spine: [0, -raise * 0.07, raise * 0.05],
      Chest: [-raise * 0.04, -raise * 0.05, raise * 0.04],
      Neck: [-raise * 0.02, raise * 0.03, -raise * 0.04],
      Head: [-raise * 0.03, raise * 0.05, -raise * 0.06],
      Shoulder_L: [0, 0, 0.02 * raise],
      Shoulder_R: [0, raise * 0.06, -raise * 0.10],
      UpperArm_L: [0, -0.08, L_RELAX],
      LowerArm_L: [0, -0.24, 0],
      UpperArm_R: [0, raise * 0.42 + R_LANTERN_FWD * (1 - raise), R_RELAX - raise * 2.10],
      LowerArm_R: [waveOsc * 0.28, raise * 0.28, -raise * 0.30 + waveOsc * 0.38],
      Hand_R: [0, 0, waveOsc * 0.36],
    };
  });

  const surprisedClip = makeClip('looking_surprised', 1.5, linTimes(20, 1.5), (u) => {
    const env = smoothstep(0, 0.20, u) * (1 - smoothstep(0.75, 1.0, u));
    const look = Math.sin(clamp((u - 0.15) / 0.7, 0, 1) * Math.PI * 2) * env;
    return {
      hipsOffset: [0, env * 0.022, -env * 0.032],
      Spine: [-env * 0.10, 0, 0],
      Chest: [-env * 0.06, 0, 0],
      Neck: [-env * 0.03, look * 0.13, look * 0.03],
      Head: [-env * 0.05, look * 0.22, look * 0.05],
      Shoulder_L: [0, 0, -env * 0.08],
      Shoulder_R: [0, 0, env * 0.08],
      UpperArm_L: [0, -env * 0.42, L_RELAX + env * 1.15],
      LowerArm_L: [0, -env * 0.92, 0],
      UpperArm_R: [0, env * 0.42, R_RELAX - env * 1.15],
      LowerArm_R: [0, env * 0.92, 0],
      Thigh_L: [-env * 0.12, 0, 0],
      Shin_L: [env * 0.22, 0, 0],
      Thigh_R: [env * 0.08, 0, 0],
      Shin_R: [env * 0.15, 0, 0],
    };
  });

  const happyClip = makeClip('looking_happy', 2.4, linTimes(24, 2.4), (u) => {
    const p = u * Math.PI * 2;
    const bob = Math.abs(Math.sin(p)) * 0.018;
    const sway = Math.sin(p);
    return {
      hipsOffset: [sway * 0.012, bob, 0],
      Hips: [0, sway * 0.04, sway * 0.025],
      Spine: [-0.02, -sway * 0.03, 0],
      Chest: [-0.03 + Math.sin(p) * 0.024, 0, 0],
      Neck: [-0.012, sway * 0.03, -sway * 0.022],
      Head: [-0.018, sway * 0.05, -sway * 0.035],
      Shoulder_L: [0, 0, Math.sin(p) * 0.025],
      Shoulder_R: [0, 0, -Math.sin(p) * 0.025],
      Thigh_L: [-bob * 2.2, 0, 0],
      Shin_L: [bob * 4.4, 0, 0],
      Thigh_R: [-bob * 2.2, 0, 0],
      Shin_R: [bob * 4.4, 0, 0],
      UpperArm_L: [0, -0.14 + Math.sin(p) * 0.06, L_RELAX + 0.12],
      LowerArm_L: [0, -0.38, 0],
      UpperArm_R: [0, 0.14 + R_LANTERN_FWD - Math.sin(p) * 0.06, R_RELAX - 0.12],
      LowerArm_R: [0, hasHeldLantern ? 0.54 : 0.38, 0],
    };
  });

  const pointingClip = makeClip('pointing', 1.4, linTimes(20, 1.4), (u) => {
    const env = smoothstep(0, 0.24, u) * (1 - smoothstep(0.76, 1.0, u));
    return {
      hipsOffset: [0, env * 0.01, 0],
      Hips: [0, -env * 0.15, 0],
      Spine: [env * 0.05, -env * 0.13, 0],
      Chest: [env * 0.04, -env * 0.10, 0],
      Neck: [-env * 0.015, env * 0.08, -env * 0.02],
      Head: [-env * 0.025, env * 0.15, -env * 0.03],
      Shoulder_R: [0, env * 0.06, -env * 0.08],
      UpperArm_L: [0, -0.10, L_RELAX],
      LowerArm_L: [0, -0.25, 0],
      UpperArm_R: [0, env * 0.98, R_RELAX - env * 0.92],
      LowerArm_R: [0, env * 0.12, 0],
    };
  });

  const danceClip = makeClip('dancing', 2.4, linTimes(28, 2.4), (u) => {
    const p = u * Math.PI * 2;
    const beat = Math.sin(p * 2);
    const step = Math.sin(p);
    const bounce = Math.abs(Math.sin(p * 2)) * 0.036;
    return {
      hipsOffset: [step * 0.042, bounce - 0.014, 0],
      Hips: [0.04, step * 0.16, beat * 0.05],
      Spine: [0.04, -step * 0.10, -beat * 0.07],
      Chest: [-0.04, -step * 0.12, beat * 0.05],
      Neck: [beat * 0.02, step * 0.04, -step * 0.03],
      Head: [beat * 0.03, step * 0.07, -step * 0.04],
      Shoulder_L: [0, beat * 0.04, beat * 0.06],
      Shoulder_R: [0, -beat * 0.04, -beat * 0.06],
      Thigh_L: [-0.18 + Math.max(0, step) * 0.28, 0, 0.06],
      Shin_L: [0.35 + Math.max(0, step) * 0.35, 0, 0],
      Thigh_R: [-0.18 + Math.max(0, -step) * 0.28, 0, -0.06],
      Shin_R: [0.35 + Math.max(0, -step) * 0.35, 0, 0],
      UpperArm_L: [0, -0.45 + beat * 0.3, L_RELAX + 1.15 + step * 0.55],
      LowerArm_L: [0, -0.95 - beat * 0.25, 0],
      UpperArm_R: [0, 0.45 - beat * 0.3, R_RELAX - 1.15 + step * 0.55],
      LowerArm_R: [0, 0.95 + beat * 0.25, 0],
    };
  });

  const clapClip = makeClip('clapping', 1.2, linTimes(20, 1.2), (u) => {
    const p = u * Math.PI * 6;
    const clapOpen = (Math.sin(p) * 0.5 + 0.5) * 0.24;
    const bob = Math.abs(Math.sin(u * Math.PI * 4)) * 0.016;
    return {
      hipsOffset: [0, bob, 0],
      Chest: [0.035, 0, 0],
      Neck: [-0.01 + bob * 0.6, Math.sin(u * Math.PI * 2) * 0.025, 0],
      Head: [-0.015 + bob * 0.8, Math.sin(u * Math.PI * 2) * 0.04, 0],
      Shoulder_L: [0, -0.05, 0.03],
      Shoulder_R: [0, 0.05, -0.03],
      UpperArm_L: [0, -0.88 + clapOpen, L_RELAX + 0.48],
      LowerArm_L: [0, -1.02 + clapOpen * 0.85, 0],
      UpperArm_R: [0, 0.88 - clapOpen, R_RELAX - 0.48],
      LowerArm_R: [0, 1.02 - clapOpen * 0.85, 0],
    };
  });

  const cakeCutClip = makeClip('cake_cutting', 2.2, linTimes(22, 2.2), (u) => {
    const lean = smoothstep(0, 0.25, u) * (1 - smoothstep(0.82, 1.0, u));
    const raiseKnife = smoothstep(0.12, 0.38, u) * (1 - smoothstep(0.38, 0.65, u));
    const sliceDown = smoothstep(0.38, 0.68, u) * (1 - smoothstep(0.82, 1.0, u));
    return {
      hipsOffset: [0, -lean * 0.02, lean * 0.03],
      Spine: [lean * 0.20, -lean * 0.14, 0],
      Chest: [lean * 0.12, -lean * 0.12, 0],
      Neck: [-lean * 0.05, -lean * 0.03, 0],
      Head: [-lean * 0.07, -lean * 0.05, 0],
      Shoulder_R: [0, lean * 0.08, -raiseKnife * 0.08],
      Thigh_L: [-lean * 0.14, 0, 0],
      Shin_L: [lean * 0.26, 0, 0],
      Thigh_R: [-lean * 0.14, 0, 0],
      Shin_R: [lean * 0.26, 0, 0],
      UpperArm_L: [0, -lean * 0.3, L_RELAX + lean * 0.2],
      LowerArm_L: [0, -lean * 0.5, 0],
      UpperArm_R: [0, lean * 0.88, R_RELAX - raiseKnife * 1.1 - sliceDown * 0.4],
      LowerArm_R: [0, lean * 0.55 + sliceDown * 0.38, 0],
    };
  });

  const celebrateClip = makeClip('celebrating', 2.0, linTimes(24, 2.0), (u) => {
    const p = u * Math.PI * 2;
    const jump = Math.max(0, Math.sin(p * 2)) * 0.062;
    const pump = Math.sin(p * 2) * 0.24;
    return {
      hipsOffset: [0, jump - 0.01, 0],
      Spine: [-0.07, 0, Math.sin(p) * 0.04],
      Chest: [-0.05, 0, 0],
      Neck: [-0.03, Math.sin(p) * 0.03, 0],
      Head: [-0.06, Math.sin(p) * 0.05, 0],
      Shoulder_L: [0, 0, -0.09],
      Shoulder_R: [0, 0, 0.09],
      Thigh_L: [-0.18 + jump * 2.5, 0, 0.05],
      Shin_L: [0.32 - jump * 3.5, 0, 0],
      Thigh_R: [-0.18 + jump * 2.5, 0, -0.05],
      Shin_R: [0.32 - jump * 3.5, 0, 0],
      UpperArm_L: [0, -0.35, L_RELAX + 2.25 + pump],
      LowerArm_L: [0, -0.25 + pump * 0.3, 0],
      UpperArm_R: [0, 0.35, R_RELAX - 2.25 - pump],
      LowerArm_R: [0, 0.25 - pump * 0.3, 0],
    };
  });

  const blowClip = makeClip('blowing_candles', 2.4, linTimes(22, 2.4), (u) => {
    const inhale = smoothstep(0, 0.25, u) * (1 - smoothstep(0.25, 0.45, u));
    const blowLean = smoothstep(0.35, 0.55, u) * (1 - smoothstep(0.85, 1.0, u));
    return {
      hipsOffset: [0, inhale * 0.014 - blowLean * 0.02, blowLean * 0.05],
      Spine: [-inhale * 0.12 + blowLean * 0.25, -blowLean * 0.10, 0],
      Chest: [-inhale * 0.08 + blowLean * 0.12, -blowLean * 0.08, 0],
      Neck: [inhale * 0.02 - blowLean * 0.03, -blowLean * 0.03, 0],
      Head: [inhale * 0.04 - blowLean * 0.05, -blowLean * 0.05, 0],
      Thigh_L: [-blowLean * 0.12, 0, 0],
      Shin_L: [blowLean * 0.22, 0, 0],
      Thigh_R: [-blowLean * 0.12, 0, 0],
      Shin_R: [blowLean * 0.22, 0, 0],
      UpperArm_L: [0, -0.2 - blowLean * 0.25, L_RELAX + inhale * 0.2 + blowLean * 0.15],
      LowerArm_L: [0, -0.45 - blowLean * 0.35, 0],
      UpperArm_R: [0, 0.2 + R_LANTERN_FWD + blowLean * 0.25, R_RELAX - inhale * 0.2 - blowLean * 0.15],
      LowerArm_R: [0, 0.45 + blowLean * 0.35, 0],
    };
  });

  return [
    idleClip,
    walkClip,
    runClip,
    waveClip,
    surprisedClip,
    happyClip,
    pointingClip,
    danceClip,
    clapClip,
    cakeCutClip,
    celebrateClip,
    blowClip,
  ];
}

// ============================================================================
// 7. EXPORT WITH GLTFEXPORTER + GLTF-TRANSFORM TEXTURE BINDING & DRACO COMPRESSION
// ============================================================================

async function exportAndOptimizeCharacter(variant, textures) {
  const texMats = {
    faceMat: new THREE.MeshStandardMaterial({ name: 'FaceSkinMat', color: '#ffffff', roughness: 0.48, metalness: 0.0 }),
    skinMat: new THREE.MeshStandardMaterial({ name: 'SkinBaseMat', color: '#DF9E7B', roughness: 0.50, metalness: 0.0 }),
    scleraMat: new THREE.MeshStandardMaterial({ name: 'EyeScleraMat', color: '#ffffff', roughness: 0.16, metalness: 0.0 }),
    eyeMat: new THREE.MeshStandardMaterial({ name: 'EyeIrisMat', color: '#ffffff', roughness: 0.12, metalness: 0.0 }),
    pupilMat: new THREE.MeshStandardMaterial({ name: 'EyePupilMat', color: '#050404', roughness: 0.06, metalness: 0.0 }),
    corneaMat: new THREE.MeshPhysicalMaterial({
      name: 'EyeCorneaMat',
      color: '#ffffff',
      roughness: 0.015,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.015,
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
    }),
    browMat: new THREE.MeshStandardMaterial({ name: 'EyebrowMat', color: '#2F1B12', roughness: 0.58, metalness: 0.0 }),
    hairMat: new THREE.MeshStandardMaterial({ name: 'HairEspressoMat', color: '#ffffff', roughness: 0.42, metalness: 0.04 }),
    glassesFrameMat: new THREE.MeshPhysicalMaterial({
      name: 'GlassesClearFrameMat',
      color: '#F1F5F9',
      roughness: 0.08,
      metalness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
    hoodieMat: new THREE.MeshStandardMaterial({ name: 'CobaltHoodieMat', color: '#ffffff', roughness: 0.78, metalness: 0.0 }),
    khakiMat: new THREE.MeshStandardMaterial({ name: 'KhakiCargoMat', color: '#ffffff', roughness: 0.78, metalness: 0.0 }),
    sneakerBlueMat: new THREE.MeshStandardMaterial({ name: 'SneakerBlueMat', color: '#2563EB', roughness: 0.34, metalness: 0.04 }),
    whiteMat: new THREE.MeshStandardMaterial({ name: 'CrispWhiteMat', color: '#F8FAFC', roughness: 0.54, metalness: 0.02 }),
    crimsonMat: new THREE.MeshStandardMaterial({ name: 'CrimsonCoatMat', color: '#ffffff', roughness: 0.80, metalness: 0.0 }),
    charcoalMat: new THREE.MeshStandardMaterial({ name: 'CharcoalKnitMat', color: '#ffffff', roughness: 0.76, metalness: 0.02 }),
    leatherMat: new THREE.MeshStandardMaterial({ name: 'DarkLeatherMat', color: '#3F271E', roughness: 0.45, metalness: 0.08 }),
    woodToggleMat: new THREE.MeshStandardMaterial({ name: 'WarmTanLeatherMat', color: '#92400E', roughness: 0.42, metalness: 0.05 }),
    slateSoleMat: new THREE.MeshStandardMaterial({ name: 'DarkSoleMat', color: '#1E293B', roughness: 0.68, metalness: 0.02 }),
    brassMat: new THREE.MeshStandardMaterial({ name: 'GoldenBrassMat', color: '#D97706', roughness: 0.22, metalness: 0.85 }),
    lanternGlowMat: new THREE.MeshStandardMaterial({
      name: 'LanternCoreGlowMat',
      color: '#FEF08A',
      emissive: '#FBBF24',
      emissiveIntensity: 1.8,
      roughness: 0.2,
    }),
    mintBrocadeMat: new THREE.MeshStandardMaterial({ name: 'MintBrocadeMat', color: '#ffffff', roughness: 0.65, metalness: 0.04 }),
  };

  const { root, clips } = await buildCharacterVariant(variant, texMats);

  const exporter = new GLTFExporter();
  const rawBuffer = await new Promise((resolve, reject) => {
    exporter.parse(
      root,
      (res) => resolve(Buffer.from(res)),
      (err) => reject(err),
      { binary: true, animations: clips, onlyVisible: true }
    );
  });

  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'draco3d.decoder': await draco3d.createDecoderModule(),
      'draco3d.encoder': await draco3d.createEncoderModule(),
    });

  const doc = await io.readBinary(new Uint8Array(rawBuffer));
  const gltfRoot = doc.getRoot();

  const texMapping = {
    FaceSkinMat: { base: textures.faceJpg, baseMime: 'image/jpeg', norm: textures.skinNormalPng, rough: textures.skinRoughJpg, roughMime: 'image/jpeg' },
    EyeScleraMat: { base: textures.scleraJpg, baseMime: 'image/jpeg' },
    EyeIrisMat: { base: textures.eyeJpg, baseMime: 'image/jpeg' },
    HairEspressoMat: { base: textures.hairJpg, baseMime: 'image/jpeg', norm: textures.hairNormalPng },
    CobaltHoodieMat: { base: textures.hoodieJpg, baseMime: 'image/jpeg', norm: textures.hoodieNormPng },
    KhakiCargoMat: { base: textures.khakiJpg, baseMime: 'image/jpeg', norm: textures.khakiNormPng },
  };

  for (const mat of gltfRoot.listMaterials()) {
    const entry = texMapping[mat.getName()];
    if (!entry) continue;
    if (entry.base) {
      const t = doc
        .createTexture(`${mat.getName()}_BaseColor`)
        .setImage(new Uint8Array(entry.base))
        .setMimeType(entry.baseMime ?? 'image/png');
      mat.setBaseColorTexture(t);
    }
    if (entry.norm) {
      const n = doc
        .createTexture(`${mat.getName()}_Normal`)
        .setImage(new Uint8Array(entry.norm))
        .setMimeType('image/png');
      const nScale =
        mat.getName() === 'FaceSkinMat'
          ? 0.04
          : mat.getName() === 'HairEspressoMat'
            ? 0.32
            : 0.22;
      mat.setNormalTexture(n).setNormalScale(nScale);
    }
    if (entry.rough) {
      const r = doc
        .createTexture(`${mat.getName()}_Roughness`)
        .setImage(new Uint8Array(entry.rough))
        .setMimeType(entry.roughMime ?? 'image/png');
      mat.setMetallicRoughnessTexture(r).setRoughnessFactor(1.0).setMetallicFactor(0.0);
    }
  }

  doc
    .createExtension(KHRDracoMeshCompression)
    .setRequired(true)
    .setEncoderOptions({
      method: KHRDracoMeshCompression.EncoderMethod.SEQUENTIAL,
      encodeSpeed: 5,
      decodeSpeed: 5,
      quantizationBits: {
        POSITION: 15,
        NORMAL: 11,
        COLOR: 8,
        TEX_COORD: 14,
        GENERIC: 12,
      },
    });

  const fileName =
    variant === 'boy'
      ? 'swapnil-boy.glb'
      : variant === 'lantern'
        ? 'swapnil-lantern.glb'
        : 'swapnil-festive.glb';
  const outPath = path.join(OUT_DIR, fileName);
  await fs.mkdir(OUT_DIR, { recursive: true });
  const finalBytes = await io.writeBinary(doc);
  await fs.writeFile(outPath, finalBytes);

  let tris = 0;
  root.traverse((n) => {
    if (n.isMesh && n.geometry) {
      tris += n.geometry.index ? n.geometry.index.count / 3 : n.geometry.attributes.position.count / 3;
    }
  });

  console.log(
    `[CHAR GLB] ${fileName} | ${Math.round(tris)} tris | ${(finalBytes.byteLength / 1024).toFixed(1)} KB | ${clips.length} clips`
  );
  return { fileName, triangles: Math.round(tris), sizeBytes: finalBytes.byteLength };
}

async function main() {
  const textures = await generateTextures();
  await exportAndOptimizeCharacter('boy', textures);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
