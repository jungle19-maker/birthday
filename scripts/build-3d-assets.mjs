import fs from 'node:fs/promises';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

// Minimal Node FileReader polyfill for Three.js GLTFExporter binary (.glb) output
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
        .catch((err) => {
          this.onerror?.(err);
        });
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
        .catch((err) => {
          this.onerror?.(err);
        });
    }
  };
}

const ROOT = path.resolve('public/models');
const ENV_DIR = path.join(ROOT, 'environments');
const PROPS_DIR = path.join(ROOT, 'props');

function countTriangles(object) {
  let tris = 0;
  object.traverse((node) => {
    if (node.isMesh && node.geometry) {
      const geom = node.geometry;
      if (geom.index) {
        tris += geom.index.count / 3;
      } else if (geom.attributes.position) {
        tris += geom.attributes.position.count / 3;
      }
    }
  });
  return Math.round(tris);
}

async function exportGlb(object, outPath) {
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  const exporter = new GLTFExporter();
  const arrayBuffer = await new Promise((resolve, reject) => {
    exporter.parse(
      object,
      (res) => resolve(res),
      (err) => reject(err),
      { binary: true, onlyVisible: true }
    );
  });
  const buf = Buffer.from(arrayBuffer);
  await fs.writeFile(outPath, buf);
  const tris = countTriangles(object);
  console.log(`Exported ${path.relative(ROOT, outPath)} | ${tris} tris | ${(buf.byteLength / 1024).toFixed(1)} KB`);
  return { tris, bytes: buf.byteLength };
}

function makeMat(name, color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    name,
    color,
    roughness: opts.roughness ?? 0.5,
    metalness: opts.metalness ?? 0.05,
    emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
  });
}

function createRoundedBoxGeometry(w, h, d, radius = 0.05, smoothness = 3) {
  const shape = new THREE.Shape();
  const eps = 0.00001;
  const r = Math.min(radius, w / 2 - eps, h / 2 - eps);
  shape.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5, false);
  shape.absarc(w / 2 - r, -h / 2 + r, r, Math.PI * 1.5, Math.PI * 2, false);
  shape.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI * 0.5, false);
  shape.absarc(-w / 2 + r, h / 2 - r, r, Math.PI * 0.5, Math.PI, false);

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: d - r * 2,
    bevelEnabled: true,
    bevelSegments: smoothness,
    steps: 1,
    bevelSize: r,
    bevelThickness: r,
    curveSegments: smoothness * 2,
  });
  geom.center();
  return geom;
}

function buildBalloonGeometry() {
  // Realistic rounded teardrop balloon silhouette via LatheGeometry
  const pts = [
    new THREE.Vector2(0.001, -0.44),
    new THREE.Vector2(0.045, -0.43),
    new THREE.Vector2(0.03, -0.39),
    new THREE.Vector2(0.11, -0.34),
    new THREE.Vector2(0.24, -0.2),
    new THREE.Vector2(0.35, 0.02),
    new THREE.Vector2(0.37, 0.19),
    new THREE.Vector2(0.31, 0.34),
    new THREE.Vector2(0.18, 0.44),
    new THREE.Vector2(0.001, 0.47),
  ];
  return new THREE.LatheGeometry(pts, 28);
}

function buildRibbonCurve(len = 1.25, sway = 0.07) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.44, 0),
    new THREE.Vector3(sway, -0.44 - len * 0.25, sway * 0.4),
    new THREE.Vector3(-sway * 0.9, -0.44 - len * 0.55, -sway * 0.3),
    new THREE.Vector3(sway * 0.7, -0.44 - len * 0.82, sway * 0.5),
    new THREE.Vector3(-sway * 0.4, -0.44 - len, 0),
  ]);
  return new THREE.TubeGeometry(curve, 18, 0.0055, 6, false);
}

function buildBalloonsAsset() {
  const root = new THREE.Group();
  root.name = 'BalloonsCollection';

  const balloonGeom = buildBalloonGeometry();
  const knotGeom = new THREE.ConeGeometry(0.045, 0.065, 12);
  const stringGeom = buildRibbonCurve(1.25, 0.06);
  const stringMat = makeMat('BalloonStringMat', '#f8fafc', { roughness: 0.65 });

  const single = new THREE.Group();
  single.name = 'Balloon_Single';
  const body = new THREE.Mesh(
    balloonGeom,
    makeMat('BalloonPrimaryMat', '#ff4d94', { roughness: 0.14, metalness: 0.08 })
  );
  body.name = 'Balloon_Body';
  const knot = new THREE.Mesh(knotGeom, body.material);
  knot.name = 'Balloon_Knot';
  knot.position.set(0, -0.45, 0);
  knot.rotation.x = Math.PI;
  const ribbon = new THREE.Mesh(stringGeom, stringMat);
  ribbon.name = 'Balloon_Ribbon';
  single.add(body, knot, ribbon);
  root.add(single);

  const cluster = new THREE.Group();
  cluster.name = 'Balloon_Cluster';
  const clusterSpecs = [
    { pos: [0, 0.22, 0], rot: [0, 0, 0.04], color: '#38bdf8', scale: 0.92 },
    { pos: [-0.38, 0.02, 0.12], rot: [0.06, 0, 0.22], color: '#fbbf24', scale: 0.85 },
    { pos: [0.36, -0.04, -0.08], rot: [-0.05, 0, -0.2], color: '#a855f7', scale: 0.86 },
  ];
  clusterSpecs.forEach((s, idx) => {
    const bGroup = new THREE.Group();
    bGroup.name = `ClusterBalloon_${idx}`;
    bGroup.position.set(...s.pos);
    bGroup.rotation.set(...s.rot);
    bGroup.scale.setScalar(s.scale);
    const mat = makeMat(`ClusterBalloonMat_${idx}`, s.color, { roughness: 0.14, metalness: 0.08 });
    const bMesh = new THREE.Mesh(balloonGeom, mat);
    bMesh.name = `ClusterBody_${idx}`;
    const kMesh = new THREE.Mesh(knotGeom, mat);
    kMesh.position.set(0, -0.45, 0);
    kMesh.rotation.x = Math.PI;
    const rMesh = new THREE.Mesh(stringGeom, stringMat);
    bGroup.add(bMesh, kMesh, rMesh);
    cluster.add(bGroup);
  });
  cluster.position.set(1.6, 0, 0);
  root.add(cluster);

  return root;
}

function buildIcingDripRing(radius, height, dips = 16) {
  const geom = new THREE.CylinderGeometry(radius, radius * 1.01, height, dips * 3, 2, true);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < 0) {
      const angle = Math.atan2(pos.getZ(i), pos.getX(i));
      const wave = Math.sin(angle * dips) * 0.065 + Math.cos(angle * (dips * 0.5)) * 0.025;
      pos.setY(i, y - Math.abs(wave));
    }
  }
  geom.computeVertexNormals();
  return geom;
}

function buildBirthdayCakeAsset() {
  const root = new THREE.Group();
  root.name = 'BirthdayCakeRoot';

  const goldMat = makeMat('CakeStandGoldMat', '#f59e0b', { roughness: 0.22, metalness: 0.85 });
  const pinkFrostMat = makeMat('CakePinkFrostMat', '#f472b6', { roughness: 0.28, metalness: 0.04 });
  const skyFrostMat = makeMat('CakeSkyFrostMat', '#38bdf8', { roughness: 0.26, metalness: 0.04 });
  const creamMat = makeMat('CakeCreamMat', '#fffbeb', { roughness: 0.2, metalness: 0.02 });
  const spongeMat = makeMat('CakeSpongeMat', '#fde68a', { roughness: 0.68, metalness: 0.0 });
  const berryMat = makeMat('CakeBerryMat', '#e11d48', { roughness: 0.22, metalness: 0.05 });

  // Pedestal stand
  const stand = new THREE.Group();
  stand.name = 'CakeStand';
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.48, 0.08, 40), goldMat);
  plate.position.y = -0.04;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 0.34, 24), goldMat);
  stem.position.y = -0.24;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, 0.07, 28), goldMat);
  foot.position.y = -0.43;
  stand.add(plate, stem, foot);
  root.add(stand);

  // Bottom Tier (missing a 32-deg wedge that lives inside CakeSlice for cutting animation)
  const sliceAngle = Math.PI / 5.5;
  const mainThetaStart = sliceAngle;
  const mainThetaLen = Math.PI * 2 - sliceAngle;

  const bottomTier = new THREE.Mesh(
    new THREE.CylinderGeometry(1.16, 1.18, 0.54, 40, 1, false, mainThetaStart, mainThetaLen),
    pinkFrostMat
  );
  bottomTier.name = 'Tier_Bottom';
  bottomTier.position.y = 0.27;
  root.add(bottomTier);

  // Bottom cream drip collar
  const bottomDrip = new THREE.Mesh(buildIcingDripRing(1.175, 0.14, 18), creamMat);
  bottomDrip.name = 'IcingDrip_Bottom';
  bottomDrip.position.y = 0.48;
  root.add(bottomDrip);

  // Middle Tier
  const midTier = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.88, 0.46, 36), skyFrostMat);
  midTier.name = 'Tier_Middle';
  midTier.position.y = 0.77;
  root.add(midTier);

  const midDrip = new THREE.Mesh(buildIcingDripRing(0.875, 0.12, 14), creamMat);
  midDrip.name = 'IcingDrip_Middle';
  midDrip.position.y = 0.94;
  root.add(midDrip);

  // Top Tier
  const topTier = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.36, 32), creamMat);
  topTier.name = 'Tier_Top';
  topTier.position.y = 1.18;
  root.add(topTier);

  // Cream piped pearl ring + berries around middle & bottom
  const garnishGroup = new THREE.Group();
  garnishGroup.name = 'CakeGarnishes';
  const pearlGeom = new THREE.SphereGeometry(0.055, 12, 12);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    if (a < sliceAngle) continue;
    const pearl = new THREE.Mesh(pearlGeom, creamMat);
    pearl.position.set(Math.cos(a) * 1.18, 0.04, Math.sin(a) * 1.18);
    garnishGroup.add(pearl);
  }
  const berryGeom = new THREE.SphereGeometry(0.06, 12, 12);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const berry = new THREE.Mesh(berryGeom, berryMat);
    berry.position.set(Math.cos(a) * 0.76, 1.04, Math.sin(a) * 0.76);
    garnishGroup.add(berry);
  }
  root.add(garnishGroup);

  // Articulated CakeSlice node (slides outward when cut)
  const sliceGroup = new THREE.Group();
  sliceGroup.name = 'CakeSlice';
  const sliceOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(1.16, 1.18, 0.54, 12, 1, false, 0, sliceAngle),
    pinkFrostMat
  );
  sliceOuter.position.y = 0.27;
  const sliceInner = new THREE.Mesh(
    new THREE.CylinderGeometry(1.12, 1.14, 0.5, 10, 1, false, 0.02, sliceAngle - 0.04),
    spongeMat
  );
  sliceInner.position.y = 0.27;
  sliceGroup.add(sliceOuter, sliceInner);
  root.add(sliceGroup);

  // Golden star cake topper
  const topper = new THREE.Group();
  topper.name = 'CakeTopper';
  const topperPost = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.28, 8), goldMat);
  topperPost.position.set(0, 1.48, 0);
  const topperStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), goldMat);
  topperStar.name = 'TopperStar';
  topperStar.position.set(0, 1.66, 0);
  topperStar.scale.set(1, 1.15, 0.35);
  topper.add(topperPost, topperStar);
  root.add(topper);

  // Golden Cake Knife prop resting nearby
  const knife = new THREE.Group();
  knife.name = 'CakeKnife';
  const blade = new THREE.Mesh(
    createRoundedBoxGeometry(0.46, 0.018, 0.075, 0.006, 2),
    makeMat('KnifeBladeMat', '#e2e8f0', { roughness: 0.16, metalness: 0.92 })
  );
  blade.position.x = 0.23;
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.028, 0.22, 12),
    goldMat
  );
  handle.rotation.z = Math.PI / 2;
  handle.position.x = -0.1;
  knife.add(blade, handle);
  knife.position.set(1.05, 0.05, 0.95);
  knife.rotation.y = -0.6;
  root.add(knife);

  return root;
}

function buildCandlesAsset() {
  const root = new THREE.Group();
  root.name = 'BirthdayCandlesRoot';

  const colors = ['#ff4d94', '#38bdf8', '#fbbf24', '#a855f7', '#34d399'];
  const wickMat = makeMat('CandleWickMat', '#1e293b', { roughness: 0.9 });
  const stripeMat = makeMat('CandleStripeMat', '#ffffff', { roughness: 0.28 });

  const positions = [
    [0, 1.36, 0.36],
    [0.34, 1.36, 0.11],
    [0.21, 1.36, -0.29],
    [-0.21, 1.36, -0.29],
    [-0.34, 1.36, 0.11],
  ];

  positions.forEach((pos, idx) => {
    const anchor = new THREE.Group();
    anchor.name = `CandleAnchor_${idx}`;
    anchor.position.set(...pos);

    const waxMat = makeMat(`CandleWaxMat_${idx}`, colors[idx], { roughness: 0.32 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.32, 16), waxMat);
    body.name = `CandleBody_${idx}`;
    body.position.y = 0.16;

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.007, 8, 18), stripeMat);
    ring.position.y = 0.19;
    ring.rotation.x = Math.PI / 2;

    const dripRim = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.01, 8, 16), waxMat);
    dripRim.position.y = 0.31;
    dripRim.rotation.x = Math.PI / 2;

    const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.05, 8), wickMat);
    wick.position.y = 0.34;

    const flameSocket = new THREE.Object3D();
    flameSocket.name = `FlameSocket_${idx}`;
    flameSocket.position.set(0, 0.39, 0);

    anchor.add(body, ring, dripRim, wick, flameSocket);
    root.add(anchor);
  });

  return root;
}

function buildPhotoFrameAsset() {
  const root = new THREE.Group();
  root.name = 'PhotoFrameRoot';

  const outerMat = makeMat('FrameGoldWoodMat', '#f59e0b', { roughness: 0.28, metalness: 0.65 });
  const matteMat = makeMat('FrameMatteCreamMat', '#fffbeb', { roughness: 0.72, metalness: 0.02 });
  const photoMat = makeMat('FramePhotoMat', '#ffffff', { roughness: 0.35, metalness: 0.0 });
  const backMat = makeMat('FrameBackMat', '#334155', { roughness: 0.8 });

  // Outer beveled perimeter (4 frame bars so center stays recessed cleanly)
  const w = 1.24;
  const h = 1.54;
  const barT = 0.085;
  const barD = 0.075;

  const topBar = new THREE.Mesh(createRoundedBoxGeometry(w, barT, barD, 0.02, 2), outerMat);
  topBar.position.set(0, h / 2 - barT / 2, 0);
  const botBar = new THREE.Mesh(createRoundedBoxGeometry(w, barT * 1.4, barD, 0.02, 2), outerMat);
  botBar.position.set(0, -h / 2 + (barT * 1.4) / 2, 0);
  const leftBar = new THREE.Mesh(createRoundedBoxGeometry(barT, h, barD, 0.02, 2), outerMat);
  leftBar.position.set(-w / 2 + barT / 2, 0, 0);
  const rightBar = new THREE.Mesh(createRoundedBoxGeometry(barT, h, barD, 0.02, 2), outerMat);
  rightBar.position.set(w / 2 - barT / 2, 0, 0);

  const matte = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, h - 0.12, 0.025), matteMat);
  matte.name = 'Frame_Matte';
  matte.position.z = -0.01;

  const backBoard = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, h - 0.04, 0.018), backMat);
  backBoard.name = 'Frame_Back';
  backBoard.position.z = -0.03;

  // Clean UV-mapped 0..1 plane for Swapnil's .webp photos
  const photoPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 1.18), photoMat);
  photoPlane.name = 'PhotoSurface';
  photoPlane.position.set(0, 0.04, 0.008);

  root.add(topBar, botBar, leftBar, rightBar, matte, backBoard, photoPlane);
  return root;
}

function buildDecorativePropsAsset() {
  const root = new THREE.Group();
  root.name = 'DecorativePropsCollection';

  const brassMat = makeMat('LanternBrassMat', '#d97706', { roughness: 0.24, metalness: 0.85 });
  const glowCoreMat = makeMat('LanternGlowMat', '#fef08a', {
    roughness: 0.2,
    emissive: '#fbbf24',
    emissiveIntensity: 1.4,
  });

  // 1. Golden Brass Handheld Lantern (matching Reference Image 2!)
  const lantern = new THREE.Group();
  lantern.name = 'GoldenLantern';
  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.06, 8), brassMat);
  basePlate.position.y = 0.03;
  const glassCore = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.28, 12), glowCoreMat);
  glassCore.name = 'Lantern_Core';
  glassCore.position.y = 0.2;
  const topCrown = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.14, 8), brassMat);
  topCrown.position.y = 0.41;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 12), brassMat);
  finial.position.y = 0.5;
  lantern.add(basePlate, glassCore, topCrown, finial);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 8), brassMat);
    strut.position.set(Math.cos(a) * 0.16, 0.2, Math.sin(a) * 0.16);
    lantern.add(strut);
  }
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.14, 0.42, 0),
    new THREE.Vector3(-0.15, 0.62, 0),
    new THREE.Vector3(0, 0.69, 0),
    new THREE.Vector3(0.15, 0.62, 0),
    new THREE.Vector3(0.14, 0.42, 0),
  ]);
  const handleMesh = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 18, 0.01, 6, false), brassMat);
  lantern.add(handleMesh);
  root.add(lantern);

  // 2. Articulated Gift Box + Lid + Curved Satin Bow
  const gift = new THREE.Group();
  gift.name = 'GiftBox_Square';
  gift.position.set(1.5, 0, 0);
  const giftBodyMat = makeMat('GiftBodyMat', '#ec4899', { roughness: 0.35 });
  const ribbonMat = makeMat('GiftRibbonGoldMat', '#fbbf24', { roughness: 0.22, metalness: 0.72 });

  const boxMesh = new THREE.Mesh(createRoundedBoxGeometry(0.76, 0.62, 0.76, 0.04, 3), giftBodyMat);
  boxMesh.position.y = 0.31;
  const bandX = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.63, 0.13), ribbonMat);
  bandX.position.y = 0.31;
  const bandZ = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.63, 0.78), ribbonMat);
  bandZ.position.y = 0.31;
  gift.add(boxMesh, bandX, bandZ);

  const lidGroup = new THREE.Group();
  lidGroup.name = 'GiftLid_Square';
  lidGroup.position.set(0, 0.64, 0);
  const lidMesh = new THREE.Mesh(createRoundedBoxGeometry(0.84, 0.14, 0.84, 0.035, 3), giftBodyMat);
  const lidBandX = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.15, 0.14), ribbonMat);
  const lidBandZ = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, 0.86), ribbonMat);
  lidGroup.add(lidMesh, lidBandX, lidBandZ);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const loopCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.07, 0),
      new THREE.Vector3(Math.cos(a) * 0.14, 0.22, Math.sin(a) * 0.14),
      new THREE.Vector3(Math.cos(a) * 0.2, 0.14, Math.sin(a) * 0.2),
      new THREE.Vector3(0, 0.07, 0),
    ]);
    const bowLoop = new THREE.Mesh(new THREE.TubeGeometry(loopCurve, 14, 0.028, 8, false), ribbonMat);
    lidGroup.add(bowLoop);
  }
  gift.add(lidGroup);
  root.add(gift);

  // 3. Floating Paper Sky Lantern
  const paperLantern = new THREE.Group();
  paperLantern.name = 'PaperLantern';
  paperLantern.position.set(-1.5, 0, 0);
  const pBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.16, 0.44, 16),
    makeMat('PaperLanternMat', '#fb923c', {
      roughness: 0.55,
      emissive: '#f97316',
      emissiveIntensity: 0.85,
    })
  );
  pBody.position.y = 0.22;
  const pRimTop = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.015, 8, 20), brassMat);
  pRimTop.rotation.x = Math.PI / 2;
  pRimTop.position.y = 0.44;
  const pRimBot = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.015, 8, 20), brassMat);
  pRimBot.rotation.x = Math.PI / 2;
  paperLantern.add(pBody, pRimTop, pRimBot);
  root.add(paperLantern);

  // 4. Party Hat
  const hat = new THREE.Group();
  hat.name = 'PartyHat';
  hat.position.set(3.0, 0, 0);
  const hatCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.2, 0.46, 20),
    makeMat('PartyHatMat', '#38bdf8', { roughness: 0.35 })
  );
  hatCone.position.y = 0.23;
  const hatPom = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 12, 12),
    makeMat('PartyHatPomMat', '#fbbf24', { roughness: 0.8 })
  );
  hatPom.position.y = 0.47;
  hat.add(hatCone, hatPom);
  root.add(hat);

  // 5. Bunting Garland (curved rope + 7 pennant flags)
  const bunting = new THREE.Group();
  bunting.name = 'BuntingGarland';
  bunting.position.set(0, 1.5, -1.0);
  const ropeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.4, 0.3, 0),
    new THREE.Vector3(-1.2, 0.05, 0),
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(1.2, 0.05, 0),
    new THREE.Vector3(2.4, 0.3, 0),
  ]);
  const rope = new THREE.Mesh(new THREE.TubeGeometry(ropeCurve, 28, 0.012, 6, false), brassMat);
  bunting.add(rope);

  const flagCols = ['#ff4d94', '#38bdf8', '#fbbf24', '#a855f7', '#34d399', '#fb7185', '#f97316'];
  const flagShape = new THREE.Shape();
  flagShape.moveTo(-0.14, 0);
  flagShape.lineTo(0.14, 0);
  flagShape.lineTo(0, -0.28);
  flagShape.closePath();
  const flagGeom = new THREE.ShapeGeometry(flagShape);
  for (let i = 0; i < 7; i++) {
    const t = (i + 1) / 8;
    const pt = ropeCurve.getPoint(t);
    const flag = new THREE.Mesh(
      flagGeom,
      makeMat(`BuntingFlagMat_${i}`, flagCols[i], { roughness: 0.55, side: THREE.DoubleSide })
    );
    flag.position.copy(pt);
    bunting.add(flag);
  }
  root.add(bunting);

  return root;
}

function buildBirthdayRoomAsset() {
  const root = new THREE.Group();
  root.name = 'BirthdayRoomStage';

  const floorMat = makeMat('RoomWoodFloorMat', '#b8845d', { roughness: 0.55 });
  const wallMat = makeMat('RoomCozyWallMat', '#2a1b4e', { roughness: 0.78 });
  const trimMat = makeMat('RoomTrimCreamMat', '#f8fafc', { roughness: 0.4 });
  const rugMat = makeMat('RoomRugMat', '#4c1d95', { roughness: 0.92 });
  const rugRingMat = makeMat('RoomRugRingMat', '#f472b6', { roughness: 0.85 });
  const tableMat = makeMat('RoomTableMat', '#92400e', { roughness: 0.45 });

  // Rounded wood stage floor + seamless wider dark skirt so tall mobile portrait screens never see floor edge
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.8, 0.24, 48), floorMat);
  floor.name = 'Room_WoodFloor';
  floor.position.y = -0.12;
  root.add(floor);

  const outerFloorSkirt = new THREE.Mesh(
    new THREE.CylinderGeometry(16, 16, 0.08, 48),
    makeMat('RoomOuterSkirtMat', '#140928', { roughness: 0.92 })
  );
  outerFloorSkirt.name = 'Room_OuterSkirt';
  outerFloorSkirt.position.y = -0.18;
  root.add(outerFloorSkirt);

  // Cozy circular rug in center
  const rug = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.42, 0.025, 40), rugMat);
  rug.name = 'Room_Rug';
  rug.position.y = 0.012;
  const rugRing = new THREE.Mesh(new THREE.TorusGeometry(2.34, 0.045, 10, 48), rugRingMat);
  rugRing.rotation.x = Math.PI / 2;
  rugRing.position.y = 0.022;
  root.add(rug, rugRing);

  // Curved backdrop wall segment behind character/cake
  const wallGeom = new THREE.CylinderGeometry(5.55, 5.55, 4.2, 42, 1, true, Math.PI * 0.68, Math.PI * 0.64);
  wallGeom.scale(-1, 1, 1); // inward-facing normals
  const backWall = new THREE.Mesh(wallGeom, wallMat);
  backWall.name = 'Room_BackWall';
  backWall.position.y = 2.1;
  root.add(backWall);

  // Baseboard curved trim
  const baseboard = new THREE.Mesh(
    new THREE.TorusGeometry(5.48, 0.07, 10, 42, Math.PI * 0.64),
    trimMat
  );
  baseboard.rotation.x = Math.PI / 2;
  baseboard.rotation.z = Math.PI * 0.18;
  baseboard.position.y = 0.07;
  root.add(baseboard);

  // Round Side Display Pedestal Table (for Cake / Gift)
  const cakeTable = new THREE.Group();
  cakeTable.name = 'Room_CakeTable';
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.92, 0.08, 32), trimMat);
  top.position.y = 0.72;
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.7, 20), tableMat);
  leg.position.y = 0.35;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.52, 0.06, 24), tableMat);
  base.position.y = 0.03;
  cakeTable.add(top, leg, base);
  cakeTable.position.set(1.55, 0, -0.4);
  root.add(cakeTable);

  // Glowing Neon Star & Halo Wall Emblem (replaces bare empty hoop on back wall)
  const neonHaloGroup = new THREE.Group();
  neonHaloGroup.name = 'Room_NeonHalo';
  neonHaloGroup.position.set(0, 2.22, -4.95);
  const neonMat = makeMat('RoomNeonGlowMat', '#fde047', {
    roughness: 0.2,
    emissive: '#f59e0b',
    emissiveIntensity: 1.55,
  });
  const neonOuter = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.022, 10, 40), neonMat);
  const neonStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), neonMat);
  neonStar.scale.set(1, 1.15, 0.22);
  neonHaloGroup.add(neonOuter, neonStar);
  root.add(neonHaloGroup);

  return root;
}

function buildMagicalArchStageAsset() {
  const root = new THREE.Group();
  root.name = 'MagicalArchStage';

  const stoneMat = makeMat('MagicStoneMat', '#312e81', { roughness: 0.75 });
  const mossMat = makeMat('MagicMossDaisMat', '#0f766e', { roughness: 0.85 });
  const goldMat = makeMat('MagicArchGoldMat', '#fbbf24', {
    roughness: 0.22,
    metalness: 0.78,
    emissive: '#d97706',
    emissiveIntensity: 0.25,
  });
  const lanternPostMat = makeMat('MagicPostWoodMat', '#475569', { roughness: 0.55, metalness: 0.35 });

  // Stepped circular celebratory terrace dais
  const step1 = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.5, 0.26, 48), stoneMat);
  step1.name = 'Magic_GroundDisc';
  step1.position.y = -0.13;
  const step2 = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.0, 0.14, 42), mossMat);
  step2.name = 'Magic_InnerDais';
  step2.position.y = 0.07;
  const rimRing = new THREE.Mesh(new THREE.TorusGeometry(3.82, 0.04, 10, 48), goldMat);
  rimRing.rotation.x = Math.PI / 2;
  rimRing.position.y = 0.14;
  root.add(step1, step2, rimRing);

  // Curved starlight portal arch
  const arch = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.09, 14, 48, Math.PI), goldMat);
  arch.name = 'Magic_PortalArch';
  arch.position.set(0, 0.14, -2.5);
  root.add(arch);

  // Star finial on top of arch
  const starFinial = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), goldMat);
  starFinial.name = 'Magic_ArchStar';
  starFinial.position.set(0, 2.86, -2.5);
  starFinial.scale.set(1, 1.25, 0.35);
  root.add(starFinial);

  // Two twin lamp posts along terrace perimeter
  [-3.2, 3.2].forEach((xPos, idx) => {
    const post = new THREE.Group();
    post.name = `Magic_LampPost_${idx}`;
    post.position.set(xPos, 0.14, -1.35);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 2.35, 12), lanternPostMat);
    pole.position.y = 1.17;
    const arm = new THREE.Mesh(
      createRoundedBoxGeometry(0.36, 0.045, 0.045, 0.015, 2),
      lanternPostMat
    );
    arm.position.set(xPos < 0 ? 0.18 : -0.18, 2.32, 0);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 14, 14),
      makeMat(`MagicPostBulbMat_${idx}`, '#fef08a', {
        roughness: 0.2,
        emissive: '#fbbf24',
        emissiveIntensity: 1.5,
      })
    );
    bulb.position.set(xPos < 0 ? 0.32 : -0.32, 2.2, 0);
    post.add(pole, arm, bulb);
    root.add(post);
  });

  return root;
}

async function main() {
  const results = {};
  results.birthdayRoom = await exportGlb(buildBirthdayRoomAsset(), path.join(ENV_DIR, 'birthday-room.glb'));
  results.magicalArch = await exportGlb(buildMagicalArchStageAsset(), path.join(ENV_DIR, 'magical-arch-stage.glb'));
  results.balloons = await exportGlb(buildBalloonsAsset(), path.join(PROPS_DIR, 'balloons.glb'));
  results.birthdayCake = await exportGlb(buildBirthdayCakeAsset(), path.join(PROPS_DIR, 'birthday-cake.glb'));
  results.candles = await exportGlb(buildCandlesAsset(), path.join(PROPS_DIR, 'candles.glb'));
  results.photoFrame = await exportGlb(buildPhotoFrameAsset(), path.join(PROPS_DIR, 'photo-frame.glb'));
  results.decorativeProps = await exportGlb(buildDecorativePropsAsset(), path.join(PROPS_DIR, 'decorative-props.glb'));

  console.log('All GLB environment and prop models exported successfully.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
