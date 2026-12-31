import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import draco3d from 'draco3dgltf';

const require = createRequire(import.meta.url);
const { NodeIO } = require('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTTextureWebP, KHRDracoMeshCompression } = require('@gltf-transform/extensions');
const { dedup, draco, weld } = require('@gltf-transform/functions');
const sharpPath = require.resolve('sharp', {
  paths: [path.dirname(require.resolve('ndarray-pixels'))],
});
const sharp = require(sharpPath);

const ROOT = path.resolve('.');
const MANIFEST_JSON_PATH = path.join(ROOT, 'public/models/asset-manifest.json');
const MANIFEST_TS_PATH = path.join(ROOT, 'src/scene/assets/assetManifest.ts');

function countTriangles(doc) {
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      if (idx) {
        tris += Math.floor(idx.getCount() / 3);
      } else {
        const pos = prim.getAttribute('POSITION');
        if (pos) tris += Math.floor(pos.getCount() / 3);
      }
    }
  }
  return tris;
}

async function main() {
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'draco3d.decoder': await draco3d.createDecoderModule(),
      'draco3d.encoder': await draco3d.createEncoderModule(),
    });

  const manifestJson = JSON.parse(await fs.readFile(MANIFEST_JSON_PATH, 'utf8'));
  const updates = [];

  // 1. Optimize character GLB: convert internal PNG/JPEG textures -> sharp WebP, preserve morph targets via SEQUENTIAL Draco
  {
    const charRel = manifestJson.character.path.replace(/^\//, '');
    const charPath = path.join(ROOT, 'public', charRel);
    const beforeSize = (await fs.stat(charPath)).size;
    const doc = await io.read(charPath);

    const existingWebp = doc
      .getRoot()
      .listExtensionsUsed()
      .find((ext) => ext.extensionName === EXTTextureWebP.EXTENSION_NAME);
    if (existingWebp) existingWebp.dispose();

    for (const tex of doc.getRoot().listTextures()) {
      const img = tex.getImage();
      if (!img) continue;
      const name = tex.getName() || '';
      const isNormal = /normal/i.test(name);
      if (isNormal) {
        const pngBuf = await sharp(Buffer.from(img))
          .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
          .png({ compressionLevel: 9, adaptiveFiltering: true })
          .toBuffer();
        tex.setImage(pngBuf);
        tex.setMimeType('image/png');
      } else {
        const maxDim = /eye|face|hair/i.test(name) ? 768 : 512;
        const jpgBuf = await sharp(Buffer.from(img))
          .resize(maxDim, maxDim, { fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 86, mozjpeg: true })
          .toBuffer();
        tex.setImage(jpgBuf);
        tex.setMimeType('image/jpeg');
      }
    }

    doc
      .createExtension(KHRDracoMeshCompression)
      .setRequired(true)
      .setEncoderOptions({
        method: KHRDracoMeshCompression.EncoderMethod.SEQUENTIAL,
        encodeSpeed: 5,
        decodeSpeed: 7,
        quantizationBits: {
          POSITION: 15,
          NORMAL: 11,
          COLOR: 8,
          TEX_COORD: 14,
          GENERIC: 12,
        },
      });

    const outBuf = await io.writeBinary(doc);
    await fs.writeFile(charPath, outBuf);
    const afterSize = outBuf.byteLength;
    const tris = countTriangles(doc);
    manifestJson.character.sizeBytes = afterSize;
    manifestJson.character.triangles = tris;
    updates.push({
      id: manifestJson.character.id,
      path: manifestJson.character.path,
      beforeKB: (beforeSize / 1024).toFixed(1),
      afterKB: (afterSize / 1024).toFixed(1),
      tris,
    });
  }

  // 2. Optimize all static environment & prop GLBs with dedup + weld + Edgebreaker Draco (preserving all anchor nodes)
  const entries = [...manifestJson.environments, ...manifestJson.props];
  for (const entry of entries) {
    const absPath = path.join(ROOT, 'public', entry.path.replace(/^\//, ''));
    const beforeSize = (await fs.stat(absPath)).size;
    const doc = await io.read(absPath);

    const existingDraco = doc
      .getRoot()
      .listExtensionsUsed()
      .find((ext) => ext.extensionName === KHRDracoMeshCompression.EXTENSION_NAME);
    if (existingDraco) existingDraco.dispose();

    await doc.transform(
      dedup(),
      weld({ tolerance: 0.00015 }),
      draco({
        method: 'edgebreaker',
        encodeSpeed: 5,
        decodeSpeed: 8,
        quantizationPosition: 14,
        quantizationNormal: 10,
        quantizationTexcoord: 12,
      })
    );

    const outBuf = await io.writeBinary(doc);
    await fs.writeFile(absPath, outBuf);
    const afterSize = outBuf.byteLength;
    const tris = countTriangles(doc);
    entry.sizeBytes = afterSize;
    entry.triangles = tris;
    updates.push({
      id: entry.id,
      path: entry.path,
      beforeKB: (beforeSize / 1024).toFixed(1),
      afterKB: (afterSize / 1024).toFixed(1),
      tris,
    });
  }

  await fs.writeFile(MANIFEST_JSON_PATH, JSON.stringify(manifestJson, null, 2) + '\n', 'utf8');

  let tsSrc = await fs.readFile(MANIFEST_TS_PATH, 'utf8');
  for (const u of updates) {
    if (u.id === 'swapnil-boy') continue;
    const manifestEntry = [...manifestJson.environments, ...manifestJson.props].find((e) => e.id === u.id);
    if (!manifestEntry) continue;
    const re = new RegExp(`(id:\\s*'${u.id}'[\\s\\S]*?triangles:\\s*)\\d+(,\\s*\\r?\\n\\s*sizeBytes:\\s*)\\d+`, 'm');
    tsSrc = tsSrc.replace(re, `$1${manifestEntry.triangles}$2${manifestEntry.sizeBytes}`);
  }
  await fs.writeFile(MANIFEST_TS_PATH, tsSrc, 'utf8');

  console.log('[GLB OPTIMIZER OK] Summary:');
  let sumBefore = 0;
  let sumAfter = 0;
  for (const u of updates) {
    sumBefore += parseFloat(u.beforeKB);
    sumAfter += parseFloat(u.afterKB);
    console.log(`  - ${u.id}: ${u.beforeKB} KB -> ${u.afterKB} KB (${u.tris} tris)`);
  }
  console.log(
    `[TOTAL GLB PAYLOAD] ${sumBefore.toFixed(1)} KB -> ${sumAfter.toFixed(1)} KB (-${(((sumBefore - sumAfter) / sumBefore) * 100).toFixed(1)}%)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
