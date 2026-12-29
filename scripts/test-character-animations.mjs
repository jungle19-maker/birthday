import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRDracoMeshCompression } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';

if (typeof globalThis.self === 'undefined') {
  globalThis.self = globalThis;
}
if (typeof globalThis.createImageBitmap === 'undefined') {
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
}

const ROOT = process.cwd();
const MANIFEST_PATH = path.join(ROOT, 'public/models/asset-manifest.json');
const TMP_BUNDLE = path.join(ROOT, 'node_modules/.cache/boy-controller-test.mjs');

async function bundleController() {
  await fs.mkdir(path.dirname(TMP_BUNDLE), { recursive: true });
  await build({
    entryPoints: [path.join(ROOT, 'src/scene/character/BoyCharacterController.ts')],
    outfile: TMP_BUNDLE,
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    external: ['three'],
  });
  return import(`file://${TMP_BUNDLE.replace(/\\/g, '/')}`);
}

let cachedNodeIO = null;
async function getNodeIO() {
  if (!cachedNodeIO) {
    cachedNodeIO = new NodeIO()
      .registerExtensions(ALL_EXTENSIONS)
      .registerDependencies({
        'draco3d.decoder': await draco3d.createDecoderModule(),
      });
  }
  return cachedNodeIO;
}

async function parseGlb(filePath) {
  const loader = new GLTFLoader();
  const buf = await fs.readFile(filePath);
  const io = await getNodeIO();
  const doc = await io.readBinary(new Uint8Array(buf));
  const dracoExt = doc.getRoot().listExtensionsUsed().find((e) => e.extensionName === 'KHR_draco_mesh_compression');
  if (dracoExt) {
    dracoExt.dispose();
  }
  const plainBytes = await io.writeBinary(doc);
  const ab = plainBytes.buffer.slice(plainBytes.byteOffset, plainBytes.byteOffset + plainBytes.byteLength);
  return new Promise((resolve, reject) => {
    loader.parse(ab, '', resolve, reject);
  });
}

function buildRiggedTestCharacter(states) {
  // Build an in-memory SkinnedMesh + Skeleton + 12 keyframed AnimationClips + morph targets
  // solely for unit testing BoyCharacterController's state machine & skeletal updates.
  const hips = new THREE.Bone();
  hips.name = 'Hips';
  const spine = new THREE.Bone();
  spine.name = 'Spine';
  spine.position.y = 0.35;
  const neck = new THREE.Bone();
  neck.name = 'Neck';
  neck.position.y = 0.45;
  const head = new THREE.Bone();
  head.name = 'Head';
  head.position.y = 0.14;
  const armR = new THREE.Bone();
  armR.name = 'UpperArm_R';
  armR.position.set(0.22, 0.35, 0);
  const handSocketR = new THREE.Object3D();
  handSocketR.name = 'HandSocket_R';
  armR.add(handSocketR);

  hips.add(spine);
  spine.add(neck, armR);
  neck.add(head);

  const geom = new THREE.BufferGeometry();
  const pos = new Float32Array([
    0, 0, 0,
    0.2, 0, 0,
    0, 0.8, 0,
  ]);
  geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 0, 0, 1, 0, 0, 0, 3, 0, 0, 0], 4));
  geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));

  // 5 facial blendshape morph attributes matching CHARACTER_DESIGN_GUIDE.md
  const morphNames = ['blink', 'smile', 'surprised', 'cheekPuff', 'mouthFunnel'];
  geom.morphAttributes.position = morphNames.map((name) => {
    const attr = new THREE.BufferAttribute(new Float32Array(9), 3);
    attr.name = name;
    return attr;
  });

  const mat = new THREE.MeshStandardMaterial();
  const mesh = new THREE.SkinnedMesh(geom, mat);
  mesh.updateMorphTargets();

  const skeleton = new THREE.Skeleton([hips, spine, neck, head, armR]);
  mesh.add(hips);
  mesh.bind(skeleton);

  const root = new THREE.Group();
  root.name = 'TestRiggedSwapnilBoy';
  root.add(mesh);

  const clips = states.map((stateName, idx) => {
    const q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0));
    const q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2 + idx * 0.04, 0.15, 0.1));
    const track = new THREE.QuaternionKeyframeTrack(
      'UpperArm_R.quaternion',
      [0, 0.25, 0.5],
      [q0.x, q0.y, q0.z, q0.w, q1.x, q1.y, q1.z, q1.w, q0.x, q0.y, q0.z, q0.w]
    );
    const headTrack = new THREE.QuaternionKeyframeTrack(
      'Head.quaternion',
      [0, 0.5],
      [q0.x, q0.y, q0.z, q0.w, q0.x, q0.y, q0.z, q0.w]
    );
    return new THREE.AnimationClip(stateName, 0.5, [track, headTrack]);
  });

  return { root, clips, armR, head, mesh };
}

async function verifyAssetManifest() {
  const manifest = JSON.parse(await fs.readFile(MANIFEST_PATH, 'utf-8'));

  const entries = [...manifest.environments, ...manifest.props];
  for (const entry of entries) {
    const diskPath = path.join(ROOT, 'public', entry.path.replace(/^\//, ''));
    const stat = await fs.stat(diskPath);
    assert.equal(stat.size, entry.sizeBytes, `Byte mismatch for ${entry.path}`);

    const gltf = await parseGlb(diskPath);
    for (const nodeName of entry.namedNodes) {
      const found = gltf.scene.getObjectByName(nodeName);
      assert.ok(found, `Missing named node "${nodeName}" inside ${entry.path}`);
    }
    console.log(`[GLB OK] ${entry.path} (${entry.triangles} tris, ${entry.namedNodes.length} named nodes verified)`);
  }

  for (const tex of manifest.textures) {
    const diskPath = path.join(ROOT, 'public', tex.path.replace(/^\//, ''));
    const stat = await fs.stat(diskPath);
    assert.ok(stat.size > 0, `Empty texture ${tex.path}`);
  }
  console.log(`[TEXTURES OK] ${manifest.textures.length} WebP textures verified`);

  const charPath = path.join(ROOT, 'public', manifest.character.path.replace(/^\//, ''));
  let charExists = false;
  try {
    const st = await fs.stat(charPath);
    charExists = st.size > 100;
  } catch {
    charExists = false;
  }

  return { manifest, charExists, charPath };
}

async function verifyCharacterController(mod, states) {
  const { BoyCharacterController } = mod;
  const { root, clips, armR, head, mesh } = buildRiggedTestCharacter(states);
  const controller = new BoyCharacterController(root, clips);

  const report = controller.validateRig();
  assert.equal(report.hasSkeleton, true, 'Expected valid skeleton');
  assert.equal(report.boneCount, 5);
  assert.equal(report.foundClips.length, 12, 'Expected all 12 animation clips matched');
  assert.equal(report.missingClips.length, 0);
  assert.equal(report.isCompleteRig, true);
  assert.equal(report.headBoneName, 'Head');
  assert.equal(report.neckBoneName, 'Neck');
  assert.equal(report.handSocketRightName, 'HandSocket_R');
  assert.deepEqual(report.foundMorphTargets, ['blink', 'cheekPuff', 'mouthFunnel', 'smile', 'surprised']);

  // Cycle through all 12 animations and verify bones + morph targets update without errors
  let oneShotFired = false;
  for (const state of states) {
    const played = controller.play(state, {
      fadeDuration: 0.05,
      onComplete: () => {
        if (state === 'cake_cutting') oneShotFired = true;
      },
    });
    assert.equal(played, true, `Failed to play ${state}`);
    controller.setLookTarget(0.8, 0.3);
    for (let f = 0; f < 16; f++) {
      controller.update(0.04);
    }
    assert.ok(Number.isFinite(armR.rotation.x), `NaN bone rotation during ${state}`);
    assert.ok(Number.isFinite(head.rotation.y), `NaN head rotation during ${state}`);
  }

  // Trigger cake_cutting one-shot specifically and advance past 0.5s duration
  controller.play('cake_cutting', {
    forceRestart: true,
    onComplete: () => {
      oneShotFired = true;
    },
  });
  for (let f = 0; f < 20; f++) controller.update(0.04);
  assert.equal(oneShotFired, true, 'Expected LoopOnce onComplete callback to fire');

  // Verify blowing_candles morph targets activated
  controller.play('blowing_candles', { forceRestart: true });
  for (let f = 0; f < 15; f++) controller.update(0.04);
  const puffIdx = mesh.morphTargetDictionary.cheekPuff;
  assert.ok(mesh.morphTargetInfluences[puffIdx] > 0.5, 'Expected cheekPuff blendshape > 0.5 during blowing_candles');

  // Advance blink timer across 4s and confirm no errors
  for (let f = 0; f < 100; f++) controller.update(0.04);

  controller.dispose();
  console.log('[CONTROLLER OK] All 12 character animation states, crossfades, look-at, blink & morph targets passed');
}

async function main() {
  const { manifest, charExists, charPath } = await verifyAssetManifest();
  const states = manifest.character.requiredAnimations;
  const mod = await bundleController();
  try {
    await verifyCharacterController(mod, states);
  } finally {
    await fs.rm(TMP_BUNDLE, { force: true }).catch(() => {});
  }

  if (charExists) {
    const pathsToVerify = [charPath, ...(manifest.character.variants ?? []).map((v) => path.join(ROOT, 'public', v.path.replace(/^\//, '')))];
    const uniquePaths = Array.from(new Set(pathsToVerify));
    for (const p of uniquePaths) {
      const realGlb = await parseGlb(p);
      const ctrl = new mod.BoyCharacterController(realGlb.scene, realGlb.animations ?? []);
      const report = ctrl.validateRig();
      console.log(`[REAL CHARACTER GLB REPORT: ${path.basename(p)}]`, JSON.stringify(report, null, 2));
      assert.equal(report.isCompleteRig, true, `Expected complete rig in ${path.basename(p)}`);
      assert.equal(report.foundClips.length, 12, `Expected 12 clips in ${path.basename(p)}`);
      assert.deepEqual(report.foundMorphTargets, ['blink', 'cheekPuff', 'mouthFunnel', 'smile', 'surprised'], `Expected all 5 morph targets in ${path.basename(p)}`);

      // Verify smooth, anatomically clamped head & neck movement across extreme gaze changes & idle look-around
      const headBone = realGlb.scene.getObjectByName(report.headBoneName);
      const neckBone = realGlb.scene.getObjectByName(report.neckBoneName);
      assert.ok(headBone && neckBone, 'Missing Head or Neck bone on real GLB');
      ctrl.play('idle_breathing', { forceRestart: true });
      const headE = new THREE.Euler();
      const neckE = new THREE.Euler();
      let prevHeadY = 0;
      for (let i = 0; i < 180; i++) {
        ctrl.setLookTarget(i < 60 ? 0 : i < 120 ? 1 : -1, i < 120 ? 0.8 : -0.8);
        ctrl.update(0.03);
        headE.setFromQuaternion(headBone.quaternion, 'YXZ');
        neckE.setFromQuaternion(neckBone.quaternion, 'YXZ');
        assert.ok(Math.abs(headE.y) <= 0.53 && Math.abs(headE.x) <= 0.39, `Head angle exceeded safe clamp: ${headE.y.toFixed(3)}, ${headE.x.toFixed(3)}`);
        assert.ok(Math.abs(neckE.y) <= 0.37 && Math.abs(neckE.x) <= 0.35, `Neck angle exceeded safe clamp: ${neckE.y.toFixed(3)}, ${neckE.x.toFixed(3)}`);
        if (i > 2) {
          const stepDelta = Math.abs(headE.y - prevHeadY);
          assert.ok(stepDelta < 0.08, `Head snap detected (${stepDelta.toFixed(4)} rad at step ${i})`);
        }
        prevHeadY = headE.y;
      }
      ctrl.dispose();
    }
  } else {
    throw new Error(`Expected character GLB at ${charPath}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
