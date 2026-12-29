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
const TEX_OUT_DIR = path.resolve('public/textures/character');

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

  // A. Cute Youthful Pixar Face & Skin Albedo (1024x1024, glTF flipY=false: py=0 is crown, py=fH-1 is chin)
  const fW = 1024;
  const fH = 1024;
  const faceBuf = Buffer.alloc(fW * fH * 4);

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

      // Clean warm sunlit Pixar skin (#E3A886)
      let r = 227;
      let g = 168;
      let b = 134;

      // Soft forehead, bridge & chin highlight
      const hi =
        gaussian3(nx, ny - 0.16, nz - 0.96, 0.30, 0.24, 0.35) * 0.8 +
        gaussian3(nx, ny + 0.64, nz - 0.72, 0.20, 0.14, 0.30) * 0.6;
      r += hi * 14;
      g += hi * 12;
      b += hi * 10;

      // Rosy peach Pixar cheek & nose blush (#F08A78)
      const blushL = gaussian3(nx - 0.45, ny + 0.16, nz - 0.84, 0.22, 0.13, 0.32);
      const blushR = gaussian3(nx + 0.45, ny + 0.16, nz - 0.84, 0.22, 0.13, 0.32);
      const noseBlush = gaussian3(nx, ny + 0.14, nz - 0.98, 0.11, 0.075, 0.22);
      const earWarmL = gaussian3(nx - 0.97, ny + 0.05, nz, 0.16, 0.18, 0.16);
      const earWarmR = gaussian3(nx + 0.97, ny + 0.05, nz, 0.16, 0.18, 0.16);
      const blush = Math.min(1, blushL + blushR + noseBlush * 0.5 + (earWarmL + earWarmR) * 0.35);
      r = r * (1 - blush * 0.34) + 244 * (blush * 0.34);
      g = g * (1 - blush * 0.34) + 132 * (blush * 0.34);
      b = b * (1 - blush * 0.34) + 118 * (blush * 0.34);

      // Gentle subtle upper-orbit warmth (very soft, clean)
      const orbitL = gaussian3(nx - 0.37, ny - 0.06, nz - 0.92, 0.16, 0.10, 0.24);
      const orbitR = gaussian3(nx + 0.37, ny - 0.06, nz - 0.92, 0.16, 0.10, 0.24);
      const orbitShadow = (orbitL + orbitR) * 0.06;
      r *= 1 - orbitShadow;
      g *= 1 - orbitShadow * 1.04;
      b *= 1 - orbitShadow * 1.04;

      // Cute friendly upturned Pixar smile curve & warm rosy lips
      const smileY = -0.42 + Math.min(0.068, nx * nx * 0.56);
      const mouthMask = gaussian3(nx, ny - smileY, nz - 0.89, 0.195, 0.050, 0.18);
      const mouthCrease = gaussian3(nx, ny - smileY, nz - 0.89, 0.178, 0.013, 0.16);
      r = r * (1 - mouthMask * 0.42) + 206 * (mouthMask * 0.42) - mouthCrease * 78;
      g = g * (1 - mouthMask * 0.52) + 106 * (mouthMask * 0.52) - mouthCrease * 66;
      b = b * (1 - mouthMask * 0.50) + 100 * (mouthMask * 0.50) - mouthCrease * 54;

      const idx = (py * fW + px) * 4;
      faceBuf[idx] = clamp(Math.round(r), 0, 255);
      faceBuf[idx + 1] = clamp(Math.round(g), 0, 255);
      faceBuf[idx + 2] = clamp(Math.round(b), 0, 255);
      faceBuf[idx + 3] = 255;
    }
  }
  const facePng = await sharp(faceBuf, { raw: { width: fW, height: fH, channels: 4 } }).png().toBuffer();
  await fs.writeFile(path.join(TEX_OUT_DIR, 'skin-face.png'), facePng);

  // B. Large Expressive Pixar Eyes (512x512, large warm chestnut-espresso iris + bright sparkle glints)
  const eSize = 512;
  const eyeBuf = Buffer.alloc(eSize * eSize * 4);
  for (let py = 0; py < eSize; py++) {
    for (let px = 0; px < eSize; px++) {
      const dx = (px / (eSize - 1) - 0.5) * 2;
      const dy = (py / (eSize - 1) - 0.5) * 2; // negative = TOP
      const rDist = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);

      // Clean bright off-white sclera with delicate top shadow
      let r = 254 - smoothstep(0.62, 0.96, rDist) * 18;
      let g = 252 - smoothstep(0.62, 0.96, rDist) * 20;
      let b = 251 - smoothstep(0.62, 0.96, rDist) * 12;

      const topShade = smoothstep(-0.22, -0.68, dy) * 0.10;
      r *= 1 - topShade;
      g *= 1 - topShade;
      b *= 1 - topShade * 0.6;

      // Oversized appealing Pixar iris!
      const irisRadius = 0.54;
      const pupilRadius = 0.25;

      if (rDist < irisRadius) {
        const irisT = rDist / irisRadius;
        const fiber =
          0.55 +
          0.30 * Math.sin(ang * 28 + Math.sin(irisT * 9) * 1.4) +
          0.15 * Math.cos(ang * 44);
        // Warm glowing amber-chestnut lower crescent + rich dark espresso outer iris
        const lowerGlow = smoothstep(-0.1, 0.75, dy) * Math.exp(-Math.pow((irisT - 0.65) / 0.24, 2));
        const limbal = smoothstep(0.84, 1.0, irisT);

        r = (66 + fiber * 30 + lowerGlow * 76) * (1 - limbal * 0.64);
        g = (38 + fiber * 18 + lowerGlow * 48) * (1 - limbal * 0.64);
        b = (24 + fiber * 12 + lowerGlow * 22) * (1 - limbal * 0.64);

        if (rDist < pupilRadius) {
          const pupEdge = smoothstep(pupilRadius * 0.88, pupilRadius, rDist);
          r = r * pupEdge + 12 * (1 - pupEdge);
          g = g * pupEdge + 8 * (1 - pupEdge);
          b = b * pupEdge + 8 * (1 - pupEdge);
        }

        // Large primary + crisp secondary Pixar eye catchlights!
        const glint1 = smoothstep(0.125, 0.07, Math.hypot(dx - 0.14, dy + 0.15));
        const glint2 = smoothstep(0.07, 0.035, Math.hypot(dx + 0.13, dy - 0.16)) * 0.80;
        const glint = Math.min(1, glint1 + glint2);
        r = r * (1 - glint) + 255 * glint;
        g = g * (1 - glint) + 254 * glint;
        b = b * (1 - glint) + 252 * glint;
      }

      const idx = (py * eSize + px) * 4;
      eyeBuf[idx] = clamp(Math.round(r), 0, 255);
      eyeBuf[idx + 1] = clamp(Math.round(g), 0, 255);
      eyeBuf[idx + 2] = clamp(Math.round(b), 0, 255);
      eyeBuf[idx + 3] = 255;
    }
  }
  const eyePng = await sharp(eyeBuf, { raw: { width: eSize, height: eSize, channels: 4 } }).png().toBuffer();
  await fs.writeFile(path.join(TEX_OUT_DIR, 'eye-iris.png'), eyePng);

  // C. Warm Chestnut-Espresso Hair Strand Texture (512x512 — reads clearly against dark backdrops!)
  const hSize = 512;
  const hairBuf = Buffer.alloc(hSize * hSize * 4);
  for (let py = 0; py < hSize; py++) {
    for (let px = 0; px < hSize; px++) {
      const strand =
        Math.sin(px * 0.24 + Math.sin(py * 0.05) * 2.2) * 0.5 +
        Math.sin(px * 0.58) * 0.3 +
        Math.cos(py * 0.04) * 0.2;
      const shade = 0.88 + strand * 0.24;
      const idx = (py * hSize + px) * 4;
      hairBuf[idx] = clamp(Math.round(92 * shade), 0, 255);
      hairBuf[idx + 1] = clamp(Math.round(54 * shade), 0, 255);
      hairBuf[idx + 2] = clamp(Math.round(35 * shade), 0, 255);
      hairBuf[idx + 3] = 255;
    }
  }
  const hairPng = await sharp(hairBuf, { raw: { width: hSize, height: hSize, channels: 4 } }).png().toBuffer();
  await fs.writeFile(path.join(TEX_OUT_DIR, 'hair-strand.png'), hairPng);

  async function makeFabricPng(baseRgb, weaveStrength = 12, fileName = null) {
    const sz = 512;
    const buf = Buffer.alloc(sz * sz * 4);
    for (let py = 0; py < sz; py++) {
      for (let px = 0; px < sz; px++) {
        const w1 = Math.sin((px / 3.5) * Math.PI) * Math.cos((py / 3.5) * Math.PI);
        const w2 = Math.sin(((px + py) / 6) * Math.PI) * 0.4;
        const delta = (w1 + w2) * weaveStrength;
        const idx = (py * sz + px) * 4;
        buf[idx] = clamp(Math.round(baseRgb[0] + delta), 0, 255);
        buf[idx + 1] = clamp(Math.round(baseRgb[1] + delta), 0, 255);
        buf[idx + 2] = clamp(Math.round(baseRgb[2] + delta), 0, 255);
        buf[idx + 3] = 255;
      }
    }
    const png = await sharp(buf, { raw: { width: sz, height: sz, channels: 4 } }).png().toBuffer();
    if (fileName) await fs.writeFile(path.join(TEX_OUT_DIR, fileName), png);
    return png;
  }

  return {
    facePng,
    eyePng,
    hairPng,
    hoodiePng: await makeFabricPng([32, 86, 224], 10, 'hoodie-weave.png'),
    khakiPng: await makeFabricPng([198, 168, 125], 8, 'khaki-twill.png'),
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
  addBone('Eye_L', Head, [0.062, 0.135, 0.128]);
  addBone('Eye_R', Head, [-0.062, 0.135, 0.128]);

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
  const segU = 64;
  const segV = 48;
  // Soft rounded Pixar boy head sitting snugly above collar
  const headCenterY = 1.078;
  const headCenterZ = 0.014;
  const rx = 0.166;
  const ry = 0.168;
  const rz = 0.158;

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

      // Soft round chubby Pixar cheeks + gentle chin taper
      const lowerFace = smoothstep(0.05, -0.55, ny);
      const cheekRound = gaussian3(Math.abs(nx) - 0.48, ny + 0.16, nz - 0.78, 0.28, 0.24, 0.42);
      x += Math.sign(nx) * cheekRound * 0.016;
      z += cheekRound * 0.014;
      x *= 1 - lowerFace * 0.12;

      const chin = gaussian3(nx, ny + 0.74, nz - 0.62, 0.25, 0.18, 0.35);
      z += chin * 0.014;
      y -= chin * 0.006;

      // Recessed eye orbits so large eyes nestle organically
      const sockL = gaussian3(nx - 0.37, ny - 0.05, nz - 0.92, 0.22, 0.16, 0.28);
      const sockR = gaussian3(nx + 0.37, ny - 0.05, nz - 0.92, 0.22, 0.16, 0.28);
      z -= Math.max(sockL, sockR) * 0.024;

      // Soft brow arch
      const browL = gaussian3(nx - 0.37, ny - 0.25, nz - 0.94, 0.21, 0.075, 0.24);
      const browR = gaussian3(nx + 0.37, ny - 0.25, nz - 0.94, 0.21, 0.075, 0.24);
      z += Math.max(browL, browR) * 0.011;

      // Cute rounded Pixar button nose
      const bridge = gaussian3(nx, ny - 0.02, nz - 0.98, 0.085, 0.11, 0.24);
      const noseTip = gaussian3(nx, ny + 0.16, nz - 0.97, 0.11, 0.085, 0.25);
      const wingL = gaussian3(nx - 0.095, ny + 0.19, nz - 0.96, 0.055, 0.048, 0.18);
      const wingR = gaussian3(nx + 0.095, ny + 0.19, nz - 0.96, 0.055, 0.048, 0.18);
      z += bridge * 0.012 + noseTip * 0.028 + (wingL + wingR) * 0.010;
      y -= noseTip * 0.004;

      // Warm upturned smiling mouth & soft lips
      const smileCurveY = -0.43 + Math.min(0.055, nx * nx * 0.48);
      const mouthGroove = gaussian3(nx, ny - smileCurveY, nz - 0.89, 0.20, 0.024, 0.18);
      const upperLip = gaussian3(nx, ny - (smileCurveY + 0.034), nz - 0.91, 0.14, 0.026, 0.18);
      const lowerLip = gaussian3(nx, ny - (smileCurveY - 0.040), nz - 0.89, 0.13, 0.030, 0.18);
      z += upperLip * 0.008 + lowerLip * 0.009 - mouthGroove * 0.007;

      // Cute rounded cartoon ears
      const earL = gaussian3(nx - 0.98, ny + 0.05, nz + 0.06, 0.17, 0.20, 0.17);
      const earR = gaussian3(nx + 0.98, ny + 0.05, nz + 0.06, 0.17, 0.20, 0.17);
      const earBowlL = gaussian3(nx - 0.99, ny + 0.05, nz - 0.02, 0.09, 0.11, 0.09);
      const earBowlR = gaussian3(nx + 0.99, ny + 0.05, nz - 0.02, 0.09, 0.11, 0.09);
      x += (earL - earBowlL * 0.45) * 0.026 - (earR - earBowlR * 0.45) * 0.026;
      z -= (earL + earR) * 0.004;

      basePos[ptr * 3] = x;
      basePos[ptr * 3 + 1] = y;
      basePos[ptr * 3 + 2] = z;

      uvArr[ptr * 2] = u;
      uvArr[ptr * 2 + 1] = v;

      // Morph 0: blink
      const eyeRim = Math.max(
        gaussian3(nx - 0.37, ny - 0.11, nz - 0.92, 0.16, 0.07, 0.2),
        gaussian3(nx + 0.37, ny - 0.11, nz - 0.92, 0.16, 0.07, 0.2)
      );
      morphPositions[0][ptr * 3] = x;
      morphPositions[0][ptr * 3 + 1] = y - eyeRim * 0.007;
      morphPositions[0][ptr * 3 + 2] = z + eyeRim * 0.003;

      // Morph 1: smile (warm happy cheek lift & upturned mouth corners)
      const cornerLift =
        gaussian3(nx - 0.21, ny + 0.40, nz - 0.88, 0.12, 0.09, 0.22) +
        gaussian3(nx + 0.21, ny + 0.40, nz - 0.88, 0.12, 0.09, 0.22);
      const upperCheek =
        gaussian3(nx - 0.43, ny + 0.12, nz - 0.86, 0.21, 0.14, 0.25) +
        gaussian3(nx + 0.43, ny + 0.12, nz - 0.86, 0.21, 0.14, 0.25);
      morphPositions[1][ptr * 3] = x + Math.sign(nx) * cornerLift * 0.012;
      morphPositions[1][ptr * 3 + 1] = y + cornerLift * 0.015 + upperCheek * 0.009;
      morphPositions[1][ptr * 3 + 2] = z - cornerLift * 0.004 + upperCheek * 0.010;

      // Morph 2: surprised
      const jawDrop = nz > 0.25 ? smoothstep(-0.46, -0.78, ny) * smoothstep(0.65, 0.1, Math.abs(nx)) : 0;
      const mouthOpenO = gaussian3(nx, ny + 0.46, nz - 0.88, 0.14, 0.08, 0.2);
      morphPositions[2][ptr * 3] = x;
      morphPositions[2][ptr * 3 + 1] = y + Math.max(browL, browR) * 0.014 - jawDrop * 0.018 - mouthOpenO * 0.009;
      morphPositions[2][ptr * 3 + 2] = z - mouthOpenO * 0.016;

      // Morph 3: cheekPuff
      const puff =
        gaussian3(nx - 0.43, ny + 0.24, nz - 0.85, 0.26, 0.2, 0.32) +
        gaussian3(nx + 0.43, ny + 0.24, nz - 0.85, 0.26, 0.2, 0.32);
      morphPositions[3][ptr * 3] = x + Math.sign(nx) * puff * 0.028;
      morphPositions[3][ptr * 3 + 1] = y + puff * 0.004;
      morphPositions[3][ptr * 3 + 2] = z + puff * 0.026;

      // Morph 4: mouthFunnel
      const purse = gaussian3(nx, ny + 0.43, nz - 0.89, 0.16, 0.08, 0.22);
      morphPositions[4][ptr * 3] = x - Math.sign(nx) * purse * 0.009;
      morphPositions[4][ptr * 3 + 1] = y;
      morphPositions[4][ptr * 3 + 2] = z + purse * 0.018;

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

  attachWeightedSkinning(geom, (_, y) => {
    const headW = smoothstep(0.89, 0.96, y);
    return [
      [rig.byName.Head, headW],
      [rig.byName.Neck, 1 - headW],
    ];
  });

  return finalizeSkinnedMesh('Head_Mesh', geom, faceMat, rig.skeleton);
}

function buildPixarEyesAndLids(rig, eyeMat, corneaMat, skinMat, lashMat) {
  const eyeCenters = [
    { x: 0.062, y: 1.088, z: 0.132, yaw: 0.10 },
    { x: -0.062, y: 1.088, z: 0.132, yaw: -0.10 },
  ];

  const eyeGeoms = [];
  const corneaGeoms = [];
  const lashGeoms = [];
  for (const ec of eyeCenters) {
    const g = new THREE.SphereGeometry(0.043, 28, 22);
    g.scale(0.98, 1.08, 0.90);
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      if (vz >= -0.005) {
        uv.setXY(i, clamp(0.5 + vx / 0.084, 0.02, 0.98), clamp(0.5 - vy / 0.092, 0.02, 0.98));
      } else {
        uv.setXY(i, 0.02, 0.02);
      }
    }
    g.rotateY(ec.yaw);
    g.translate(ec.x, ec.y, ec.z);
    eyeGeoms.push(g);

    const cg = new THREE.SphereGeometry(0.0442, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.55);
    cg.rotateX(Math.PI / 2);
    cg.scale(0.98, 1.08, 0.92);
    cg.rotateY(ec.yaw);
    cg.translate(ec.x, ec.y, ec.z);
    corneaGeoms.push(cg);

    // Subtle dark upper eyelash rim curving across upper lid so eyes look warm & friendly!
    const lashCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.036, 0.016, 0.028),
      new THREE.Vector3(0, 0.027, 0.040),
      new THREE.Vector3(0.036, 0.016, 0.028),
    ]);
    const lashG = new THREE.TubeGeometry(lashCurve, 14, 0.0026, 6, false);
    lashG.rotateY(ec.yaw);
    lashG.translate(ec.x, ec.y, ec.z);
    lashGeoms.push(lashG);
  }

  const mergedEyes = mergeGeometriesWithUvs(eyeGeoms);
  attachWeightedSkinning(mergedEyes, (x) => [[x >= 0 ? rig.byName.Eye_L : rig.byName.Eye_R, 1]]);
  const eyesMesh = finalizeSkinnedMesh('Eyes_Mesh', mergedEyes, eyeMat, rig.skeleton);

  const mergedCornea = mergeGeometriesWithUvs(corneaGeoms);
  attachWeightedSkinning(mergedCornea, (x) => [[x >= 0 ? rig.byName.Eye_L : rig.byName.Eye_R, 1]]);
  const corneaMesh = finalizeSkinnedMesh('Cornea_Mesh', mergedCornea, corneaMat, rig.skeleton);
  corneaMesh.castShadow = false;

  const mergedLash = mergeGeometriesWithUvs(lashGeoms);
  attachSingleBoneSkinning(mergedLash, rig.byName.Head);
  const lashesMesh = finalizeSkinnedMesh('Eyelashes_Mesh', mergedLash, lashMat, rig.skeleton);
  lashesMesh.castShadow = false;

  // Sculpted upper eyelids (resting gently over top 28% of eyeball, closing smoothly on blink!)
  const lidGeomsOpen = [];
  const lidGeomsClosed = [];
  for (const ec of eyeCenters) {
    const buildLid = (thetaLen) => {
      const g = new THREE.SphereGeometry(0.045, 22, 12, 0.08, Math.PI - 0.16, 0.04, thetaLen);
      g.scale(1.0, 1.10, 0.93);
      g.rotateY(ec.yaw);
      g.translate(ec.x, ec.y, ec.z);
      return g;
    };
    lidGeomsOpen.push(buildLid(Math.PI * 0.34));
    lidGeomsClosed.push(buildLid(Math.PI * 0.88));
  }
  const lidBase = mergeGeometriesWithUvs(lidGeomsOpen);
  const lidClosed = mergeGeometriesWithUvs(lidGeomsClosed);
  const blinkAttr = new THREE.BufferAttribute(new Float32Array(lidClosed.attributes.position.array), 3);
  blinkAttr.name = 'blink';
  lidBase.morphAttributes.position = [blinkAttr];
  attachSingleBoneSkinning(lidBase, rig.byName.Head);
  const lidsMesh = finalizeSkinnedMesh('Eyelids_Mesh', lidBase, skinMat, rig.skeleton);

  return { eyesMesh, corneaMesh, lidsMesh, lashesMesh };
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
    const theta = v * Math.PI * 0.68;
    for (let iu = 0; iu <= capSegU; iu++) {
      const u = iu / capSegU;
      const phi = (u - 0.5) * Math.PI * 2;
      const nx = Math.sin(phi) * Math.sin(theta);
      const ny = Math.cos(theta);
      const nz = Math.cos(phi) * Math.sin(theta);

      const frontLift = nz > 0.25 ? smoothstep(0.25, 0.90, nz) * 0.34 : 0;
      const adjTheta = theta * (1 - frontLift);
      const ax = Math.sin(phi) * Math.sin(adjTheta);
      const ay = Math.cos(adjTheta);
      const az = Math.cos(phi) * Math.sin(adjTheta);

      const thickness = 0.022 + Math.max(0, ay) * 0.018 + Math.max(0, az) * 0.016;
      const x = ax * (0.166 + thickness);
      const y = headCy + ay * (0.170 + thickness);
      const z = headCz + az * (0.158 + thickness);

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

  // Lush sculpted sweeping Pixar tousled tufts matching Ref 3 & Ref 1!
  const frontTufts = [
    [[-0.115, 1.18, 0.11], [-0.095, 1.26, 0.165], [-0.048, 1.31, 0.135], [0.008, 1.32, 0.08]],
    [[-0.062, 1.185, 0.13], [-0.036, 1.278, 0.188], [0.018, 1.33, 0.145], [0.072, 1.32, 0.075]],
    [[0.00, 1.188, 0.135], [0.024, 1.292, 0.194], [0.074, 1.338, 0.14], [0.118, 1.31, 0.06]],
    [[0.055, 1.185, 0.128], [0.082, 1.276, 0.174], [0.122, 1.308, 0.122], [0.148, 1.27, 0.045]],
    [[0.098, 1.175, 0.11], [0.13, 1.245, 0.138], [0.156, 1.26, 0.085], [0.168, 1.222, 0.02]],
    // Soft side-fringe framing tufts
    [[-0.09, 1.19, 0.11], [-0.12, 1.215, 0.145], [-0.155, 1.20, 0.115], [-0.175, 1.165, 0.06]],
    // Mid-crown layered Pixar volume
    [[-0.085, 1.24, 0.045], [-0.048, 1.315, 0.06], [0.016, 1.344, 0.03], [0.076, 1.315, -0.02]],
    [[0.0, 1.25, 0.05], [0.03, 1.33, 0.055], [0.09, 1.338, 0.01], [0.132, 1.285, -0.045]],
    [[-0.045, 1.25, -0.025], [-0.016, 1.326, -0.02], [0.045, 1.316, -0.055], [0.092, 1.265, -0.098]],
    [[0.055, 1.245, -0.025], [0.082, 1.31, -0.03], [0.128, 1.285, -0.072], [0.15, 1.235, -0.11]],
  ];
  for (const pts of frontTufts) {
    geoms.push(
      buildTaperedHairStrand(
        pts.map((p) => new THREE.Vector3(...p)),
        0.052,
        0.011,
        0.66
      )
    );
  }

  for (const side of [1, -1]) {
    geoms.push(
      buildTaperedHairStrand(
        [
          new THREE.Vector3(side * 0.148, 1.165, 0.055),
          new THREE.Vector3(side * 0.166, 1.125, 0.040),
          new THREE.Vector3(side * 0.160, 1.075, 0.035),
          new THREE.Vector3(side * 0.154, 1.035, 0.038),
        ],
        0.026,
        0.006,
        0.55
      )
    );
    geoms.push(
      buildTaperedHairStrand(
        [
          new THREE.Vector3(side * 0.135, 1.21, 0.02),
          new THREE.Vector3(side * 0.174, 1.19, -0.022),
          new THREE.Vector3(side * 0.174, 1.135, -0.058),
        ],
        0.036,
        0.008,
        0.62
      )
    );
  }

  for (let i = -3; i <= 3; i++) {
    const x = i * 0.044;
    geoms.push(
      buildTaperedHairStrand(
        [
          new THREE.Vector3(x, 1.225, -0.095),
          new THREE.Vector3(x * 1.12, 1.155, -0.155),
          new THREE.Vector3(x * 1.05, 1.06, -0.165),
          new THREE.Vector3(x * 0.9, 0.965, -0.132),
        ],
        0.040,
        0.011,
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
  for (const [ox, oy, a0, a1] of corners) {
    for (let s = 0; s <= 4; s++) {
      const a = a0 + (a1 - a0) * (s / 4);
      pts.push(new THREE.Vector3(ox + Math.cos(a) * r, oy + Math.sin(a) * r, cz));
    }
  }
  return new THREE.CatmullRomCurve3(pts, true);
}

function buildClearEyeglasses(rig, frameMat) {
  const frameGeoms = [];
  const lensZ = 0.180;
  const lensY = 1.086;
  const lensX = 0.062;

  for (const side of [1, -1]) {
    const rimCurve = buildRoundedRectCurve(side * lensX, lensY, lensZ, 0.092, 0.070, 0.018);
    frameGeoms.push(new THREE.TubeGeometry(rimCurve, 36, 0.0030, 8, true));

    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * (lensX + 0.046), lensY + 0.018, lensZ - 0.002),
      new THREE.Vector3(side * 0.156, lensY + 0.016, 0.085),
      new THREE.Vector3(side * 0.168, lensY + 0.012, 0.01),
      new THREE.Vector3(side * 0.164, lensY - 0.012, -0.045),
    ]);
    frameGeoms.push(new THREE.TubeGeometry(armCurve, 18, 0.0028, 7, false));
  }

  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.016, lensY + 0.012, lensZ + 0.001),
    new THREE.Vector3(0, lensY + 0.018, lensZ + 0.005),
    new THREE.Vector3(0.016, lensY + 0.012, lensZ + 0.001),
  ]);
  frameGeoms.push(new THREE.TubeGeometry(bridgeCurve, 10, 0.0030, 8, false));

  const mergedFrame = mergeGeometriesWithUvs(frameGeoms);
  attachSingleBoneSkinning(mergedFrame, rig.byName.Head);
  const glassesMesh = finalizeSkinnedMesh('Glasses_Mesh', mergedFrame, frameMat, rig.skeleton);
  glassesMesh.castShadow = false;
  return glassesMesh;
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
  const shape = new THREE.Shape();
  shape.moveTo(-0.072, -0.042);
  shape.lineTo(0.072, -0.042);
  shape.quadraticCurveTo(0.084, -0.042, 0.084, -0.022);
  shape.lineTo(0.065, 0.040);
  shape.quadraticCurveTo(0.061, 0.048, 0.050, 0.048);
  shape.lineTo(-0.050, 0.048);
  shape.quadraticCurveTo(-0.061, 0.048, -0.065, 0.040);
  shape.lineTo(-0.084, -0.022);
  shape.quadraticCurveTo(-0.084, -0.042, -0.072, -0.042);

  const g = new THREE.ExtrudeGeometry(shape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.007,
    bevelThickness: 0.007,
  });
  g.center();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    p.setZ(i, p.getZ(i) - (x * x) * 2.2);
  }
  g.translate(0, 0.565, 0.110);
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
      { y: 0.84, rx: 0.056, rz: 0.054 },
      { y: 0.88, rx: 0.049, rz: 0.048 },
      { y: 0.93, rx: 0.052, rz: 0.051 },
    ],
    18
  );
  attachWeightedSkinning(neck, (_, y) => {
    const hw = smoothstep(0.89, 0.94, y);
    return [
      [rig.byName.Head, hw],
      [rig.byName.Neck, 1 - hw],
    ];
  });
  return finalizeSkinnedMesh('Neck_Mesh', neck, skinMat, rig.skeleton);
}

function buildTrousersGeometry(rig, { cargoPockets = false, rolledCuffs = true } = {}) {
  const geoms = [];

  geoms.push(
    buildTorsoLoft(
      [
        { y: 0.41, rx: 0.142, rz: 0.104 },
        { y: 0.47, rx: 0.150, rz: 0.110 },
        { y: 0.52, rx: 0.144, rz: 0.104 },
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

function buildFootwearMeshes(rig, upperMat, soleMat) {
  const upperGeoms = [];
  const soleGeoms = [];

  for (const side of [1, -1]) {
    const cx = side * 0.078;

    const sole = new THREE.BoxGeometry(0.108, 0.028, 0.21, 2, 1, 4);
    const sPos = sole.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      const vz = sPos.getZ(i);
      const vx = sPos.getX(i);
      if (vz > 0.05) sPos.setX(i, vx * (1 - smoothstep(0.05, 0.108, vz) * 0.26));
      if (vz < -0.05) sPos.setX(i, vx * (1 - smoothstep(-0.05, -0.108, vz) * 0.18));
    }
    sole.translate(cx, 0.014, 0.032);
    soleGeoms.push(sole);

    const toeCap = new THREE.SphereGeometry(0.050, 16, 12);
    toeCap.scale(0.95, 0.62, 1.12);
    toeCap.translate(cx, 0.040, 0.102);
    soleGeoms.push(toeCap);

    const upper = new THREE.SphereGeometry(0.056, 18, 14);
    upper.scale(0.94, 0.88, 1.65);
    upper.translate(cx, 0.062, 0.02);
    upperGeoms.push(upper);

    const collar = new THREE.CylinderGeometry(0.052, 0.056, 0.048, 16);
    collar.translate(cx, 0.092, -0.02);
    upperGeoms.push(collar);

    for (const sSide of [-1, 1]) {
      const stripe = new THREE.BoxGeometry(0.008, 0.024, 0.068);
      stripe.rotateX(0.32);
      stripe.translate(cx + sSide * 0.050, 0.056, 0.015);
      soleGeoms.push(stripe);
    }
    for (let l = 0; l < 3; l++) {
      const lace = new THREE.CylinderGeometry(0.0038, 0.0038, 0.044, 6);
      lace.rotateZ(Math.PI / 2);
      lace.translate(cx, 0.085 - l * 0.012, 0.04 + l * 0.021);
      soleGeoms.push(lace);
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
    upperMesh: finalizeSkinnedMesh('Sneakers_Upper_Mesh', skinShoe(mergeGeometriesWithUvs(upperGeoms)), upperMat, rig.skeleton),
    soleMesh: finalizeSkinnedMesh('Sneakers_Sole_Mesh', skinShoe(mergeGeometriesWithUvs(soleGeoms)), soleMat, rig.skeleton),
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
  const { eyesMesh, corneaMesh, lidsMesh, lashesMesh } = buildPixarEyesAndLids(
    rig,
    texMats.eyeMat,
    texMats.corneaMat,
    texMats.skinMat,
    texMats.browMat
  );
  const browsMesh = buildEyebrowsMesh(rig, texMats.browMat);
  const hairMesh = buildPixarHairMesh(rig, texMats.hairMat);
  const glassesMesh = buildClearEyeglasses(rig, texMats.glassesFrameMat);
  const neckMesh = buildNeckMesh(rig, texMats.skinMat);
  const handsMesh = buildSculptedHandsMesh(rig, texMats.skinMat, variant === 'lantern');

  root.add(headMesh, eyesMesh, corneaMesh, lidsMesh, lashesMesh, browsMesh, hairMesh, glassesMesh, neckMesh, handsMesh);

  if (variant === 'boy') {
    const torso = buildTorsoLoft([
      { y: 0.47, rx: 0.152, rz: 0.112 },
      { y: 0.55, rx: 0.154, rz: 0.114 },
      { y: 0.66, rx: 0.158, rz: 0.118 },
      { y: 0.78, rx: 0.164, rz: 0.120 },
      { y: 0.86, rx: 0.148, rz: 0.108 },
      { y: 0.89, rx: 0.086, rz: 0.076 },
    ]);
    const pocket = createSmoothPocketGeometry();
    const hoodCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.074, 0.86, 0.064),
      new THREE.Vector3(-0.108, 0.88, -0.02),
      new THREE.Vector3(0, 0.89, -0.115),
      new THREE.Vector3(0.108, 0.88, -0.02),
      new THREE.Vector3(0.074, 0.86, 0.064),
    ]);
    const hood = new THREE.TubeGeometry(hoodCurve, 22, 0.032, 10, false);

    const armL = buildContinuousArmGeometry(rig, 1, (t) => ({
      rx: THREE.MathUtils.lerp(0.058, 0.041, t),
      ry: THREE.MathUtils.lerp(0.058, 0.041, t),
    }));
    const armR = buildContinuousArmGeometry(rig, -1, (t) => ({
      rx: THREE.MathUtils.lerp(0.058, 0.041, t),
      ry: THREE.MathUtils.lerp(0.058, 0.041, t),
    }));

    const hoodieTorso = mergeGeometriesWithUvs([torso, pocket, hood]);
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

    const shoes = buildFootwearMeshes(rig, texMats.sneakerBlueMat, texMats.whiteMat);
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

  const idleClip = makeClip('idle_breathing', 3.0, linTimes(12, 3.0), (u) => {
    const breath = Math.sin(u * Math.PI * 2);
    const sway = Math.sin(u * Math.PI * 2);
    return {
      hipsOffset: [sway * 0.008, breath * 0.006, 0],
      Hips: [0, sway * 0.03, sway * 0.015],
      Spine: [breath * 0.02, -sway * 0.02, 0],
      Chest: [breath * 0.03, 0, 0],
      Neck: [-breath * 0.015, 0, 0],
      Head: [-breath * 0.02, Math.sin(u * Math.PI * 2) * 0.04, sway * 0.02],
      UpperArm_L: [0, -0.06 + breath * 0.03, L_RELAX - breath * 0.02],
      LowerArm_L: [0, -0.22, 0],
      UpperArm_R: [0, 0.06 + R_LANTERN_FWD - breath * 0.03, R_RELAX + breath * 0.02],
      LowerArm_R: [0, hasHeldLantern ? 0.52 : 0.22, 0],
      Hand_R: [0, 0, hasHeldLantern ? -0.32 : 0],
    };
  });

  const walkClip = makeClip('walking', 1.0, linTimes(16, 1.0), (u) => {
    const p = u * Math.PI * 2;
    const s = Math.sin(p);
    const c = Math.cos(p);
    const bounce = Math.abs(Math.sin(p)) * 0.032;
    return {
      hipsOffset: [s * 0.014, bounce - 0.012, 0],
      Hips: [0.03, s * 0.08, -s * 0.04],
      Spine: [0.04, -s * 0.06, s * 0.03],
      Chest: [0.03, -s * 0.08, 0],
      Head: [-0.04, s * 0.04, 0],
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

  const runClip = makeClip('running', 0.7, linTimes(14, 0.7), (u) => {
    const p = u * Math.PI * 2;
    const s = Math.sin(p);
    const c = Math.cos(p);
    const bounce = Math.abs(Math.sin(p)) * 0.055;
    return {
      hipsOffset: [s * 0.014, bounce - 0.02, 0],
      Hips: [0.10, s * 0.12, -s * 0.05],
      Spine: [0.12, -s * 0.12, 0],
      Chest: [0.08, -s * 0.12, 0],
      Head: [-0.14, s * 0.08, 0],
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

  const waveClip = makeClip('waving', 1.6, linTimes(18, 1.6), (u) => {
    const raise = smoothstep(0, 0.20, u) * (1 - smoothstep(0.80, 1.0, u));
    const waveOsc = Math.sin(clamp((u - 0.18) / 0.64, 0, 1) * Math.PI * 5) * raise;
    return {
      hipsOffset: [0, raise * 0.015, 0],
      Spine: [0, -raise * 0.08, raise * 0.06],
      Chest: [-raise * 0.05, -raise * 0.06, raise * 0.05],
      Head: [-raise * 0.05, raise * 0.08, -raise * 0.11],
      UpperArm_L: [0, -0.08, L_RELAX],
      LowerArm_L: [0, -0.24, 0],
      UpperArm_R: [0, raise * 0.42 + R_LANTERN_FWD * (1 - raise), R_RELAX - raise * 2.15],
      LowerArm_R: [waveOsc * 0.32, raise * 0.28, -raise * 0.32 + waveOsc * 0.42],
      Hand_R: [0, 0, waveOsc * 0.40],
    };
  });

  const surprisedClip = makeClip('looking_surprised', 1.5, linTimes(15, 1.5), (u) => {
    const env = smoothstep(0, 0.18, u) * (1 - smoothstep(0.75, 1.0, u));
    const look = Math.sin(clamp((u - 0.15) / 0.7, 0, 1) * Math.PI * 2) * env;
    return {
      hipsOffset: [0, env * 0.025, -env * 0.035],
      Spine: [-env * 0.12, 0, 0],
      Chest: [-env * 0.08, 0, 0],
      Head: [-env * 0.08, look * 0.36, look * 0.08],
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

  const happyClip = makeClip('looking_happy', 2.2, linTimes(16, 2.2), (u) => {
    const p = u * Math.PI * 2;
    const bob = Math.abs(Math.sin(p)) * 0.022;
    const sway = Math.sin(p * 0.5);
    return {
      hipsOffset: [sway * 0.014, bob, 0],
      Hips: [0, sway * 0.05, sway * 0.03],
      Spine: [-0.03, -sway * 0.04, 0],
      Chest: [-0.04 + Math.sin(p) * 0.03, 0, 0],
      Head: [-0.03, sway * 0.08, -sway * 0.06],
      Thigh_L: [-bob * 2.5, 0, 0],
      Shin_L: [bob * 5, 0, 0],
      Thigh_R: [-bob * 2.5, 0, 0],
      Shin_R: [bob * 5, 0, 0],
      UpperArm_L: [0, -0.14 + Math.sin(p) * 0.08, L_RELAX + 0.14],
      LowerArm_L: [0, -0.42, 0],
      UpperArm_R: [0, 0.14 + R_LANTERN_FWD - Math.sin(p) * 0.08, R_RELAX - 0.14],
      LowerArm_R: [0, hasHeldLantern ? 0.55 : 0.42, 0],
    };
  });

  const pointingClip = makeClip('pointing', 1.4, linTimes(14, 1.4), (u) => {
    const env = smoothstep(0, 0.24, u) * (1 - smoothstep(0.76, 1.0, u));
    return {
      hipsOffset: [0, env * 0.01, 0],
      Hips: [0, -env * 0.16, 0],
      Spine: [env * 0.05, -env * 0.14, 0],
      Chest: [env * 0.04, -env * 0.12, 0],
      Head: [-env * 0.04, env * 0.24, -env * 0.05],
      UpperArm_L: [0, -0.10, L_RELAX],
      LowerArm_L: [0, -0.25, 0],
      UpperArm_R: [0, env * 0.98, R_RELAX - env * 0.92],
      LowerArm_R: [0, env * 0.12, 0],
    };
  });

  const danceClip = makeClip('dancing', 2.4, linTimes(24, 2.4), (u) => {
    const p = u * Math.PI * 2;
    const beat = Math.sin(p * 2);
    const step = Math.sin(p);
    const bounce = Math.abs(Math.sin(p * 2)) * 0.038;
    return {
      hipsOffset: [step * 0.045, bounce - 0.015, 0],
      Hips: [0.04, step * 0.18, beat * 0.06],
      Spine: [0.05, -step * 0.12, -beat * 0.08],
      Chest: [-0.04, -step * 0.14, beat * 0.06],
      Head: [beat * 0.06, step * 0.12, -step * 0.08],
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

  const clapClip = makeClip('clapping', 1.2, linTimes(16, 1.2), (u) => {
    const p = u * Math.PI * 6;
    const clapOpen = (Math.sin(p) * 0.5 + 0.5) * 0.24;
    const bob = Math.abs(Math.sin(u * Math.PI * 4)) * 0.018;
    return {
      hipsOffset: [0, bob, 0],
      Chest: [0.04, 0, 0],
      Head: [-0.03 + bob * 1.5, Math.sin(u * Math.PI * 2) * 0.06, 0],
      UpperArm_L: [0, -0.88 + clapOpen, L_RELAX + 0.48],
      LowerArm_L: [0, -1.02 + clapOpen * 0.85, 0],
      UpperArm_R: [0, 0.88 - clapOpen, R_RELAX - 0.48],
      LowerArm_R: [0, 1.02 - clapOpen * 0.85, 0],
    };
  });

  const cakeCutClip = makeClip('cake_cutting', 2.2, linTimes(18, 2.2), (u) => {
    const lean = smoothstep(0, 0.25, u) * (1 - smoothstep(0.82, 1.0, u));
    const raiseKnife = smoothstep(0.12, 0.38, u) * (1 - smoothstep(0.38, 0.65, u));
    const sliceDown = smoothstep(0.38, 0.68, u) * (1 - smoothstep(0.82, 1.0, u));
    return {
      hipsOffset: [0, -lean * 0.02, lean * 0.03],
      Spine: [lean * 0.22, -lean * 0.14, 0],
      Chest: [lean * 0.14, -lean * 0.12, 0],
      Head: [-lean * 0.12, -lean * 0.08, 0],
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

  const celebrateClip = makeClip('celebrating', 2.0, linTimes(20, 2.0), (u) => {
    const p = u * Math.PI * 2;
    const jump = Math.max(0, Math.sin(p * 2)) * 0.065;
    const pump = Math.sin(p * 2) * 0.24;
    return {
      hipsOffset: [0, jump - 0.01, 0],
      Spine: [-0.08, 0, Math.sin(p) * 0.04],
      Chest: [-0.06, 0, 0],
      Head: [-0.10, Math.sin(p) * 0.08, 0],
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

  const blowClip = makeClip('blowing_candles', 2.4, linTimes(18, 2.4), (u) => {
    const inhale = smoothstep(0, 0.25, u) * (1 - smoothstep(0.25, 0.45, u));
    const blowLean = smoothstep(0.35, 0.55, u) * (1 - smoothstep(0.85, 1.0, u));
    return {
      hipsOffset: [0, inhale * 0.015 - blowLean * 0.02, blowLean * 0.05],
      Spine: [-inhale * 0.14 + blowLean * 0.28, -blowLean * 0.12, 0],
      Chest: [-inhale * 0.10 + blowLean * 0.14, -blowLean * 0.08, 0],
      Head: [inhale * 0.06 - blowLean * 0.08, -blowLean * 0.08, 0],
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
    faceMat: new THREE.MeshStandardMaterial({ name: 'FaceSkinMat', color: '#ffffff', roughness: 0.50, metalness: 0.0 }),
    skinMat: new THREE.MeshStandardMaterial({ name: 'SkinBaseMat', color: '#E3A886', roughness: 0.52, metalness: 0.0 }),
    eyeMat: new THREE.MeshStandardMaterial({ name: 'EyeIrisMat', color: '#ffffff', roughness: 0.10, metalness: 0.0 }),
    corneaMat: new THREE.MeshPhysicalMaterial({
      name: 'EyeCorneaMat',
      color: '#ffffff',
      roughness: 0.02,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      transparent: true,
      opacity: 0.10,
      depthWrite: false,
    }),
    browMat: new THREE.MeshStandardMaterial({ name: 'EyebrowMat', color: '#2F1B12', roughness: 0.58, metalness: 0.0 }),
    hairMat: new THREE.MeshStandardMaterial({ name: 'HairEspressoMat', color: '#ffffff', roughness: 0.42, metalness: 0.04 }),
    glassesFrameMat: new THREE.MeshPhysicalMaterial({
      name: 'GlassesClearFrameMat',
      color: '#E2E8F0',
      roughness: 0.08,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.46,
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
    FaceSkinMat: textures.facePng,
    EyeIrisMat: textures.eyePng,
    HairEspressoMat: textures.hairPng,
    CobaltHoodieMat: textures.hoodiePng,
    KhakiCargoMat: textures.khakiPng,
    CrimsonCoatMat: textures.crimsonCoatPng,
    CharcoalKnitMat: textures.charcoalKnitPng,
    MintBrocadeMat: textures.brocadePng,
  };

  const createdTextures = new Map();
  for (const mat of gltfRoot.listMaterials()) {
    const pngBuf = texMapping[mat.getName()];
    if (!pngBuf) continue;
    let tex = createdTextures.get(mat.getName());
    if (!tex) {
      tex = doc
        .createTexture(`${mat.getName()}_BaseColor`)
        .setImage(new Uint8Array(pngBuf))
        .setMimeType('image/png');
      createdTextures.set(mat.getName(), tex);
    }
    mat.setBaseColorTexture(tex);
  }

  doc
    .createExtension(KHRDracoMeshCompression)
    .setRequired(true)
    .setEncoderOptions({
      method: KHRDracoMeshCompression.EncoderMethod.SEQUENTIAL,
      encodeSpeed: 5,
      decodeSpeed: 5,
      quantizationBits: {
        POSITION: 14,
        NORMAL: 10,
        COLOR: 8,
        TEX_COORD: 12,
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
