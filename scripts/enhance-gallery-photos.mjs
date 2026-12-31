import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const SRC_DIR = path.resolve('public/media/photos');
const OUT_DIR = path.resolve('public/media/photos-hd');

const GALLERY_PHOTO_IDS = [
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
];

async function enhancePhoto(id) {
  const fileName = `swapnil-${id}.webp`;
  const srcPath = path.join(SRC_DIR, fileName);
  const outPath = path.join(OUT_DIR, fileName);

  const meta = await sharp(srcPath).metadata();
  const w = meta.width || 1024;
  const h = meta.height || 1024;
  const longEdge = Math.max(w, h);
  const targetLong = 1024;

  const pipeline = sharp(srcPath)
    .rotate()
    .resize({
      width: w >= h ? targetLong : undefined,
      height: h > w ? targetLong : undefined,
      fit: 'inside',
      kernel: sharp.kernel.lanczos3,
      withoutEnlargement: false,
    })
    // Natural darkroom optical sharpening preserving deep shadow richness, authentic faces & vivid tones
    .modulate({ brightness: 1.01, saturation: 1.07 })
    .sharpen({
      sigma: longEdge < 850 ? 0.78 : 0.60,
      m1: 0.45,
      m2: 1.35,
      x1: 2.0,
      y2: 8.0,
      y3: 16.0,
    })
    .webp({ quality: 84, effort: 6, smartSubsample: true });

  await pipeline.toFile(outPath);
  const outMeta = await sharp(outPath).metadata();
  const st = await fs.stat(outPath);
  return { fileName, from: `${w}x${h}`, to: `${outMeta.width}x${outMeta.height}`, kb: (st.size / 1024).toFixed(1) };
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const results = [];
  for (const id of GALLERY_PHOTO_IDS) {
    results.push(await enhancePhoto(id));
  }
  console.log(`[HD PHOTOS OK] Enhanced ${results.length} gallery photographs to 1024px sharp WebP:`);
  for (const r of results) {
    console.log(`  - ${r.fileName}: ${r.from} -> ${r.to} (${r.kb} KB)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
