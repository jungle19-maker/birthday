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
  // Plumper, movie-quality teardrop balloon silhouette with soft shoulder curve & pinched neck
  const pts = [
    new THREE.Vector2(0.001, -0.46),
    new THREE.Vector2(0.052, -0.45),
    new THREE.Vector2(0.028, -0.40),
    new THREE.Vector2(0.115, -0.34),
    new THREE.Vector2(0.26, -0.18),
    new THREE.Vector2(0.37, 0.03),
    new THREE.Vector2(0.395, 0.21),
    new THREE.Vector2(0.33, 0.36),
    new THREE.Vector2(0.19, 0.46),
    new THREE.Vector2(0.001, 0.49),
  ];
  return new THREE.LatheGeometry(pts, 32);
}

function buildRibbonCurve(len = 1.45, sway = 0.075) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.46, 0),
    new THREE.Vector3(sway, -0.46 - len * 0.22, sway * 0.45),
    new THREE.Vector3(-sway * 0.95, -0.46 - len * 0.50, -sway * 0.35),
    new THREE.Vector3(sway * 0.85, -0.46 - len * 0.76, sway * 0.48),
    new THREE.Vector3(-sway * 0.45, -0.46 - len, -sway * 0.12),
  ]);
  return new THREE.TubeGeometry(curve, 22, 0.0065, 6, false);
}

function buildBalloonsAsset() {
  const root = new THREE.Group();
  root.name = 'BalloonsCollection';

  const balloonGeom = buildBalloonGeometry();
  const knotGeom = new THREE.ConeGeometry(0.048, 0.068, 12);
  const collarGeom = new THREE.TorusGeometry(0.032, 0.009, 8, 16);
  const stringGeom = buildRibbonCurve(1.45, 0.072);
  const tasselGeom = new THREE.CylinderGeometry(0.012, 0.022, 0.045, 10);
  const stringMat = makeMat('BalloonStringMat', '#fef9c3', { roughness: 0.45, metalness: 0.25 });
  const tasselMat = makeMat('BalloonTasselMat', '#fbbf24', { roughness: 0.25, metalness: 0.75 });

  const single = new THREE.Group();
  single.name = 'Balloon_Single';
  const body = new THREE.Mesh(
    balloonGeom,
    makeMat('BalloonPrimaryMat', '#ff4d94', { roughness: 0.10, metalness: 0.08 })
  );
  body.name = 'Balloon_Body';
  const knot = new THREE.Mesh(knotGeom, body.material);
  knot.name = 'Balloon_Knot';
  knot.position.set(0, -0.47, 0);
  knot.rotation.x = Math.PI;
  const collar = new THREE.Mesh(collarGeom, tasselMat);
  collar.position.set(0, -0.43, 0);
  collar.rotation.x = Math.PI / 2;
  const ribbon = new THREE.Mesh(stringGeom, stringMat);
  ribbon.name = 'Balloon_Ribbon';
  const tassel = new THREE.Mesh(tasselGeom, tasselMat);
  tassel.name = 'Balloon_Tassel';
  tassel.position.set(-0.032, -1.91, -0.008);
  single.add(body, knot, collar, ribbon, tassel);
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
    const mat = makeMat(`ClusterBalloonMat_${idx}`, s.color, { roughness: 0.10, metalness: 0.08 });
    const bMesh = new THREE.Mesh(balloonGeom, mat);
    bMesh.name = `ClusterBody_${idx}`;
    const kMesh = new THREE.Mesh(knotGeom, mat);
    kMesh.position.set(0, -0.47, 0);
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

  const goldMat = makeMat('CakeStandGoldMat', '#f59e0b', { roughness: 0.20, metalness: 0.86 });
  const pinkFrostMat = makeMat('CakePinkFrostMat', '#ec4899', { roughness: 0.26, metalness: 0.03 });
  const skyFrostMat = makeMat('CakeSkyFrostMat', '#38bdf8', { roughness: 0.24, metalness: 0.03 });
  const creamMat = makeMat('CakeCreamMat', '#fffbeb', { roughness: 0.18, metalness: 0.02 });
  const spongeMat = makeMat('CakeSpongeMat', '#fde68a', { roughness: 0.68, metalness: 0.0 });
  const berryMat = makeMat('CakeBerryMat', '#e11d48', { roughness: 0.20, metalness: 0.05 });
  const macaronYellow = makeMat('CakeMacaronYellow', '#fbbf24', { roughness: 0.34 });
  const macaronMint = makeMat('CakeMacaronMint', '#34d399', { roughness: 0.34 });

  // Ornate Scalloped Gold Pedestal Cake Stand
  const stand = new THREE.Group();
  stand.name = 'CakeStand';
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.56, 0.08, 44), goldMat);
  plate.position.y = -0.04;
  const plateRim = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.035, 10, 44), goldMat);
  plateRim.rotation.x = Math.PI / 2;
  plateRim.position.y = -0.01;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.44, 0.36, 24), goldMat);
  stem.position.y = -0.25;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.78, 0.07, 28), goldMat);
  foot.position.y = -0.45;
  stand.add(plate, plateRim, stem, foot);
  root.add(stand);

  // Two-Tier Hero Silhouette:
  // 1) Large Pink Bottom Tier (with removable animated wedge CakeSlice)
  const sliceAngle = Math.PI / 5.5;
  const mainThetaStart = sliceAngle;
  const mainThetaLen = Math.PI * 2 - sliceAngle;

  const bottomTier = new THREE.Mesh(
    new THREE.CylinderGeometry(1.24, 1.27, 0.60, 44, 1, false, mainThetaStart, mainThetaLen),
    pinkFrostMat
  );
  bottomTier.name = 'Tier_Bottom';
  bottomTier.position.y = 0.30;
  root.add(bottomTier);

  // Thick glossy cream frosting drip collar on Pink Tier
  const bottomDrip = new THREE.Mesh(buildIcingDripRing(1.26, 0.16, 20), creamMat);
  bottomDrip.name = 'IcingDrip_Bottom';
  bottomDrip.position.y = 0.54;
  root.add(bottomDrip);

  // Whipped cream rosette belt connecting Pink & Blue tiers (preserves named node Tier_Middle)
  const midBelt = new THREE.Mesh(new THREE.TorusGeometry(0.89, 0.065, 12, 40), creamMat);
  midBelt.name = 'Tier_Middle';
  midBelt.rotation.x = Math.PI / 2;
  midBelt.position.y = 0.62;
  root.add(midBelt);

  // 2) Vibrant Sky-Blue Upper Second Tier
  const topTier = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.89, 0.52, 40), skyFrostMat);
  topTier.name = 'Tier_Top';
  topTier.position.y = 0.88;
  root.add(topTier);

  const topDrip = new THREE.Mesh(buildIcingDripRing(0.88, 0.14, 16), creamMat);
  topDrip.name = 'IcingDrip_Top';
  topDrip.position.y = 1.09;
  root.add(topDrip);

  // Creamy icing mirror glaze top disk
  const topGlaze = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.85, 0.04, 36), creamMat);
  topGlaze.position.y = 1.15;
  root.add(topGlaze);

  // Rich frost piping, sprinkles, berries & macarons
  const garnishGroup = new THREE.Group();
  garnishGroup.name = 'CakeGarnishes';
  const pearlGeom = new THREE.SphereGeometry(0.062, 12, 12);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    if (a < sliceAngle) continue;
    const pearl = new THREE.Mesh(pearlGeom, creamMat);
    pearl.position.set(Math.cos(a) * 1.26, 0.045, Math.sin(a) * 1.26);
    garnishGroup.add(pearl);
  }
  const berryGeom = new THREE.SphereGeometry(0.065, 12, 12);
  const sprinkleGeom = new THREE.BoxGeometry(0.022, 0.022, 0.075);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const mat = i % 3 === 0 ? berryMat : i % 3 === 1 ? macaronYellow : macaronMint;
    const dollop = new THREE.Mesh(berryGeom, mat);
    dollop.position.set(Math.cos(a) * 0.72, 1.19, Math.sin(a) * 0.72);
    garnishGroup.add(dollop);
  }
  // Decorative side sprinkles on both tiers
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2 + 0.12;
    const isLower = i % 2 === 0;
    if (isLower && a < sliceAngle + 0.08) continue;
    const r = isLower ? 1.255 : 0.88;
    const y = isLower ? 0.25 + ((i * 19) % 5) * 0.05 : 0.78 + ((i * 13) % 4) * 0.05;
    const sprMat = i % 3 === 0 ? macaronYellow : i % 3 === 1 ? creamMat : macaronMint;
    const spr = new THREE.Mesh(sprinkleGeom, sprMat);
    spr.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    spr.rotation.set(0.4 * i, -a, 0.35 * i);
    garnishGroup.add(spr);
  }
  root.add(garnishGroup);

  // Articulated CakeSlice node (slides outward when cut)
  const sliceGroup = new THREE.Group();
  sliceGroup.name = 'CakeSlice';
  const sliceOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(1.24, 1.27, 0.60, 12, 1, false, 0, sliceAngle),
    pinkFrostMat
  );
  sliceOuter.position.y = 0.30;
  const sliceInner = new THREE.Mesh(
    new THREE.CylinderGeometry(1.20, 1.22, 0.56, 10, 1, false, 0.02, sliceAngle - 0.04),
    spongeMat
  );
  sliceInner.position.y = 0.30;
  sliceGroup.add(sliceOuter, sliceInner);
  root.add(sliceGroup);

  // Golden Filigree Star Topper rising cleanly above all 5 candles
  const topper = new THREE.Group();
  topper.name = 'CakeTopper';
  const topperPost = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.56, 8), goldMat);
  topperPost.position.set(0, 1.44, 0);
  const topperRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.014, 8, 24), goldMat);
  topperRing.position.set(0, 1.76, 0);
  const topperStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.10, 0), goldMat);
  topperStar.name = 'TopperStar';
  topperStar.position.set(0, 1.76, 0);
  topperStar.scale.set(1, 1.15, 0.35);
  topper.add(topperPost, topperRing, topperStar);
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
  knife.position.set(1.12, 0.04, 1.02);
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

  // Seated flush into top glaze (Y = 1.16) of the two-tier blue upper cake tier
  const positions = [
    [0, 1.16, 0.48],
    [0.45, 1.16, 0.15],
    [0.28, 1.16, -0.39],
    [-0.28, 1.16, -0.39],
    [-0.45, 1.16, 0.15],
  ];

  positions.forEach((pos, idx) => {
    const anchor = new THREE.Group();
    anchor.name = `CandleAnchor_${idx}`;
    anchor.position.set(...pos);

    const waxMat = makeMat(`CandleWaxMat_${idx}`, colors[idx], { roughness: 0.30 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.36, 16), waxMat);
    body.name = `CandleBody_${idx}`;
    body.position.y = 0.18;

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 8, 18), stripeMat);
    ring.position.y = 0.22;
    ring.rotation.x = Math.PI / 2;

    const dripRim = new THREE.Mesh(new THREE.TorusGeometry(0.040, 0.011, 8, 16), waxMat);
    dripRim.position.y = 0.35;
    dripRim.rotation.x = Math.PI / 2;

    const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.055, 8), wickMat);
    wick.position.y = 0.38;

    const flameSocket = new THREE.Object3D();
    flameSocket.name = `FlameSocket_${idx}`;
    flameSocket.position.set(0, 0.43, 0);

    anchor.add(body, ring, dripRim, wick, flameSocket);
    root.add(anchor);
  });

  return root;
}

function buildPhotoFrameAsset() {
  const root = new THREE.Group();
  root.name = 'PhotoFrameRoot';

  const outerMat = makeMat('FrameGoldWoodMat', '#f59e0b', { roughness: 0.22, metalness: 0.78 });
  const innerFilletMat = makeMat('FrameGoldInnerMat', '#fde68a', { roughness: 0.18, metalness: 0.85 });
  const matteMat = makeMat('FrameMatteCreamMat', '#fffbeb', { roughness: 0.72, metalness: 0.02 });
  const photoMat = makeMat('FramePhotoMat', '#ffffff', { roughness: 0.32, metalness: 0.0 });
  const backMat = makeMat('FrameBackMat', '#1e293b', { roughness: 0.82 });
  const glassMat = makeMat('FrameGlassMat', '#ffffff', { roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.12 });

  // Deeper luxury 3D beveled molding (depth = 0.11m) + twin golden hanging cords
  const w = 1.28;
  const h = 1.56;
  const barT = 0.095;
  const barD = 0.11;

  const topBar = new THREE.Mesh(createRoundedBoxGeometry(w, barT, barD, 0.024, 3), outerMat);
  topBar.position.set(0, h / 2 - barT / 2, 0);
  const botBar = new THREE.Mesh(createRoundedBoxGeometry(w, barT * 1.35, barD, 0.024, 3), outerMat);
  botBar.position.set(0, -h / 2 + (barT * 1.35) / 2, 0);
  const leftBar = new THREE.Mesh(createRoundedBoxGeometry(barT, h, barD, 0.024, 3), outerMat);
  leftBar.position.set(-w / 2 + barT / 2, 0, 0);
  const rightBar = new THREE.Mesh(createRoundedBoxGeometry(barT, h, barD, 0.024, 3), outerMat);
  rightBar.position.set(w / 2 - barT / 2, 0, 0);

  // Inner stepped gold liner trim for true picture-frame recess depth
  const iw = w - barT * 1.5;
  const ih = h - barT * 1.8;
  const linerTop = new THREE.Mesh(new THREE.BoxGeometry(iw, 0.026, 0.065), innerFilletMat);
  linerTop.position.set(0, ih / 2 - 0.013, 0.012);
  const linerBot = new THREE.Mesh(new THREE.BoxGeometry(iw, 0.026, 0.065), innerFilletMat);
  linerBot.position.set(0, -ih / 2 + 0.013, 0.012);

  const matte = new THREE.Mesh(new THREE.BoxGeometry(w - 0.11, h - 0.13, 0.028), matteMat);
  matte.name = 'Frame_Matte';
  matte.position.z = -0.016;

  const backBoard = new THREE.Mesh(new THREE.BoxGeometry(w - 0.05, h - 0.05, 0.024), backMat);
  backBoard.name = 'Frame_Back';
  backBoard.position.z = -0.044;

  const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.14, h - 0.16), glassMat);
  glassPane.name = 'Frame_Glass';
  glassPane.position.set(0, 0.02, 0.036);

  // Hanging brass cords extending upward from frame top corners
  const cordLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.35, 8), innerFilletMat);
  cordLeft.name = 'Frame_HangingCordL';
  cordLeft.position.set(-w * 0.34, h / 2 + 0.65, -0.02);
  const cordRight = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.35, 8), innerFilletMat);
  cordRight.name = 'Frame_HangingCordR';
  cordRight.position.set(w * 0.34, h / 2 + 0.65, -0.02);

  // Clean UV-mapped 0..1 plane for Swapnil's photos
  const photoPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 1.18), photoMat);
  photoPlane.name = 'PhotoSurface';
  photoPlane.position.set(0, 0.03, 0.008);

  root.add(
    topBar, botBar, leftBar, rightBar,
    linerTop, linerBot,
    matte, backBoard, glassPane,
    cordLeft, cordRight,
    photoPlane
  );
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

  const floorMat = makeMat('RoomWoodFloorMat', '#a8744d', { roughness: 0.42, metalness: 0.06 });
  const wallMat = makeMat('RoomCozyWallMat', '#121b46', { roughness: 0.72, metalness: 0.05 });
  const panelMat = makeMat('RoomPanelNavyMat', '#1a275e', { roughness: 0.58, metalness: 0.10 });
  const trimMat = makeMat('RoomTrimCreamMat', '#e2e8f0', { roughness: 0.35, metalness: 0.15 });
  const goldTrimMat = makeMat('RoomGoldTrimMat', '#f59e0b', { roughness: 0.20, metalness: 0.85 });
  const rugMat = makeMat('RoomRugMat', '#311b6b', { roughness: 0.90 });
  const rugRingMat = makeMat('RoomRugRingMat', '#f472b6', { roughness: 0.78 });
  const walnutTableMat = makeMat('RoomTableWoodMat', '#6d3b1d', { roughness: 0.32, metalness: 0.08 });
  const darkWoodMat = makeMat('RoomTableDarkLegMat', '#4a2511', { roughness: 0.38, metalness: 0.08 });
  const runnerMat = makeMat('RoomTableRunnerMat', '#1e3a8a', { roughness: 0.65 });

  // Polished hardwood movie-set stage floor + seamless deep navy outer skirt
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.0, 0.24, 56), floorMat);
  floor.name = 'Room_WoodFloor';
  floor.position.y = -0.12;
  root.add(floor);

  const outerFloorSkirt = new THREE.Mesh(
    new THREE.CylinderGeometry(18, 18, 0.08, 48),
    makeMat('RoomOuterSkirtMat', '#0a0f2c', { roughness: 0.92 })
  );
  outerFloorSkirt.name = 'Room_OuterSkirt';
  outerFloorSkirt.position.y = -0.18;
  root.add(outerFloorSkirt);

  // Cozy circular celebration rug in center
  const rug = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.28, 0.024, 44), rugMat);
  rug.name = 'Room_Rug';
  rug.position.set(-0.25, 0.012, 0.15);
  const rugRing = new THREE.Mesh(new THREE.TorusGeometry(2.22, 0.042, 10, 48), rugRingMat);
  rugRing.rotation.x = Math.PI / 2;
  rugRing.position.set(-0.25, 0.022, 0.15);
  const rugGoldRing = new THREE.Mesh(new THREE.TorusGeometry(2.08, 0.022, 8, 48), goldTrimMat);
  rugGoldRing.rotation.x = Math.PI / 2;
  rugGoldRing.position.set(-0.25, 0.024, 0.15);
  root.add(rug, rugRing, rugGoldRing);

  // Architectural dark-navy curved backdrop room wall with wainscoting pilasters & cornice
  const wallGeom = new THREE.CylinderGeometry(6.2, 6.2, 4.9, 48, 1, true, Math.PI * 0.64, Math.PI * 0.72);
  wallGeom.scale(-1, 1, 1);
  const backWall = new THREE.Mesh(wallGeom, wallMat);
  backWall.name = 'Room_BackWall';
  backWall.position.y = 2.45;
  root.add(backWall);

  // Architectural fluted pilasters & framed wall panels for genuine depth
  const pilasterAngles = [-0.72, -0.44, -0.18, 0.18, 0.44, 0.72];
  pilasterAngles.forEach((ang, idx) => {
    const r = 6.08;
    const pil = new THREE.Mesh(createRoundedBoxGeometry(0.24, 4.7, 0.18, 0.02, 2), panelMat);
    pil.name = `Room_Pilaster_${idx}`;
    pil.position.set(Math.sin(ang) * r, 2.35, -Math.cos(ang) * r);
    pil.rotation.y = -ang;
    root.add(pil);

    // Warm wall sconce luminaire mounted on every second pilaster
    if (idx % 2 === 0 || idx === 3) {
      const sconceBulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 12, 12),
        makeMat(`WallSconceGlow_${idx}`, '#fef08a', {
          roughness: 0.15,
          emissive: '#f59e0b',
          emissiveIntensity: 1.6,
        })
      );
      sconceBulb.position.set(Math.sin(ang) * (r - 0.16), 2.55, -Math.cos(ang) * (r - 0.16));
      root.add(sconceBulb);
    }
  });

  // Baseboard + Crown Trim
  const baseboard = new THREE.Mesh(
    new THREE.TorusGeometry(6.1, 0.085, 10, 48, Math.PI * 0.72),
    panelMat
  );
  baseboard.rotation.x = Math.PI / 2;
  baseboard.rotation.z = Math.PI * 0.14;
  baseboard.position.y = 0.08;
  root.add(baseboard);

  // Illuminated Left-Back Entrance Alcove Archway (Swapnil literally enters through it!)
  const doorwayGroup = new THREE.Group();
  doorwayGroup.name = 'Room_EntranceArch';
  doorwayGroup.position.set(-2.35, 0, -4.35);
  doorwayGroup.rotation.y = 0.36;
  const doorVoid = new THREE.Mesh(
    new THREE.PlaneGeometry(1.55, 2.85),
    makeMat('DoorGlowPortalMat', '#0a0f2b', { roughness: 0.72, emissive: '#172052', emissiveIntensity: 0.25 })
  );
  doorVoid.position.y = 1.42;
  const doorArchTop = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.075, 10, 28, Math.PI), goldTrimMat);
  doorArchTop.position.set(0, 2.05, 0.06);
  const doorPillarL = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 2.05, 12), trimMat);
  doorPillarL.position.set(-0.84, 1.025, 0.06);
  const doorPillarR = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 2.05, 12), trimMat);
  doorPillarR.position.set(0.84, 1.025, 0.06);
  doorwayGroup.add(doorVoid, doorArchTop, doorPillarL, doorPillarR);
  root.add(doorwayGroup);

  // Overhead Movie-Set Wooden Pergola Beam supporting Hanging Golden Photo Frames
  const hangingBeam = new THREE.Mesh(
    createRoundedBoxGeometry(7.2, 0.14, 0.16, 0.02, 2),
    darkWoodMat
  );
  hangingBeam.name = 'Room_FrameBeam';
  hangingBeam.position.set(0, 3.85, -2.55);
  root.add(hangingBeam);

  // Grand Wooden Birthday Banquet Table (replaces tiny pedestal table so Swapnil walks around & interacts here!)
  const cakeTable = new THREE.Group();
  cakeTable.name = 'Room_CakeTable';
  // Rich bevel-edged polished wooden tabletop at Y = 0.72
  const tabletop = new THREE.Mesh(
    createRoundedBoxGeometry(1.92, 0.095, 1.08, 0.032, 3),
    walnutTableMat
  );
  tabletop.name = 'Room_WoodenTableTop';
  tabletop.position.y = 0.675;
  // Celebratory navy & gold fabric runner down center of wooden table
  const runner = new THREE.Mesh(
    createRoundedBoxGeometry(0.68, 0.012, 1.12, 0.004, 2),
    runnerMat
  );
  runner.position.set(-0.08, 0.728, 0);
  const runnerGoldTrim = new THREE.Mesh(
    createRoundedBoxGeometry(0.72, 0.008, 1.11, 0.003, 2),
    goldTrimMat
  );
  runnerGoldTrim.position.set(-0.08, 0.724, 0);
  // Table apron rails & 4 turned legs + horizontal stretcher
  const apron = new THREE.Mesh(
    createRoundedBoxGeometry(1.74, 0.09, 0.90, 0.015, 2),
    darkWoodMat
  );
  apron.position.y = 0.59;
  const legGeom = new THREE.CylinderGeometry(0.048, 0.034, 0.64, 14);
  [
    [-0.78, 0.32, -0.38],
    [0.78, 0.32, -0.38],
    [-0.78, 0.32, 0.38],
    [0.78, 0.32, 0.38],
  ].forEach(([lx, ly, lz]) => {
    const leg = new THREE.Mesh(legGeom, darkWoodMat);
    leg.position.set(lx, ly, lz);
    cakeTable.add(leg);
  });
  // Decorative dessert plates & gold rim cups on left end of wooden table
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.025, 22), trimMat);
  plate.position.set(-0.66, 0.735, 0.18);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.11, 16), goldTrimMat);
  cup.position.set(-0.68, 0.78, -0.18);
  cakeTable.add(tabletop, runner, runnerGoldTrim, apron, plate, cup);
  cakeTable.position.set(1.18, 0, -0.36);
  cakeTable.rotation.y = -0.22;
  root.add(cakeTable);

  // Ornate Golden Circular Celebration Decoration (Layered 3D Gold Filigree Halo & Starburst)
  const neonHaloGroup = new THREE.Group();
  neonHaloGroup.name = 'Room_NeonHalo';
  neonHaloGroup.position.set(0.04, 1.94, -5.25);
  const neonGlowMat = makeMat('RoomNeonGlowMat', '#fde047', {
    roughness: 0.18,
    metalness: 0.35,
    emissive: '#fbbf24',
    emissiveIntensity: 1.45,
  });
  const outerGoldRing = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.032, 12, 48), goldTrimMat);
  const glowInnerRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.020, 10, 48), neonGlowMat);
  const outerBeadGeom = new THREE.SphereGeometry(0.032, 10, 10);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const bead = new THREE.Mesh(outerBeadGeom, i % 2 === 0 ? neonGlowMat : goldTrimMat);
    bead.position.set(Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0.02);
    neonHaloGroup.add(bead);
  }
  const starCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), neonGlowMat);
  starCore.scale.set(1, 1.2, 0.25);
  neonHaloGroup.add(outerGoldRing, glowInnerRing, starCore);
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
