import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const OUT_DIR = path.resolve('public/textures');

async function generateParticleGlow(size = 128) {
  const buf = Buffer.alloc(size * size * 4);
  const half = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half + 0.5) / half;
      const dy = (y - half + 0.5) / half;
      const r = Math.min(1, Math.hypot(dx, dy));
      const alpha = Math.pow(Math.max(0, 1 - r), 2.2);
      const idx = (y * size + x) * 4;
      buf[idx] = 255;
      buf[idx + 1] = 248;
      buf[idx + 2] = 230;
      buf[idx + 3] = Math.round(alpha * 255);
    }
  }
  await sharp(buf, { raw: { width: size, height: size, channels: 4 } })
    .webp({ quality: 90, lossless: false })
    .toFile(path.join(OUT_DIR, 'particle-glow.webp'));
}

async function generateBokehStar(size = 128) {
  const buf = Buffer.alloc(size * size * 4);
  const half = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half + 0.5) / half;
      const dy = (y - half + 0.5) / half;
      const r = Math.hypot(dx, dy);
      const core = Math.pow(Math.max(0, 1 - r * 1.4), 2.4);
      const crossH = Math.exp(-Math.abs(dy) * 14) * Math.max(0, 1 - Math.abs(dx));
      const crossV = Math.exp(-Math.abs(dx) * 14) * Math.max(0, 1 - Math.abs(dy));
      const intensity = Math.min(1, core + 0.65 * (crossH + crossV));
      const idx = (y * size + x) * 4;
      buf[idx] = 255;
      buf[idx + 1] = 242;
      buf[idx + 2] = 195;
      buf[idx + 3] = Math.round(intensity * 255);
    }
  }
  await sharp(buf, { raw: { width: size, height: size, channels: 4 } })
    .webp({ quality: 90 })
    .toFile(path.join(OUT_DIR, 'bokeh-star.webp'));
}

async function generateWoodFloor(size = 512) {
  const albedo = Buffer.alloc(size * size * 3);
  const rough = Buffer.alloc(size * size * 3);
  const plankWidth = size / 4;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const plankIdx = Math.floor(x / plankWidth);
      const localX = x % plankWidth;
      const offsetY = (y + plankIdx * 170) % size;
      const seamX = localX < 2 || localX > plankWidth - 2;
      const seamY = offsetY < 2;

      const wave =
        Math.sin(y * 0.055 + Math.sin(x * 0.14 + plankIdx) * 2.2) * 0.5 +
        Math.sin(x * 0.28 + plankIdx * 1.7) * 0.35;
      const tone = ((plankIdx * 37) % 18) - 9;

      let r = 176 + tone + wave * 14;
      let g = 122 + tone * 0.8 + wave * 10;
      let b = 86 + tone * 0.6 + wave * 7;
      let roughVal = 148 - wave * 24;

      if (seamX || seamY) {
        r *= 0.52;
        g *= 0.52;
        b *= 0.52;
        roughVal = 230;
      }

      const idx = (y * size + x) * 3;
      albedo[idx] = Math.max(0, Math.min(255, Math.round(r)));
      albedo[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      albedo[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));

      const rv = Math.max(40, Math.min(255, Math.round(roughVal)));
      rough[idx] = rv;
      rough[idx + 1] = rv;
      rough[idx + 2] = rv;
    }
  }

  await sharp(albedo, { raw: { width: size, height: size, channels: 3 } })
    .webp({ quality: 82 })
    .toFile(path.join(OUT_DIR, 'wood-floor-albedo.webp'));

  await sharp(rough, { raw: { width: size, height: size, channels: 3 } })
    .webp({ quality: 80 })
    .toFile(path.join(OUT_DIR, 'wood-floor-roughness.webp'));
}

async function generateFrostingAndFabric(size = 256) {
  const frosting = Buffer.alloc(size * size * 3);
  const fabric = Buffer.alloc(size * size * 3);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Soft whipped cream bump normal map (R, G, B tangent normal)
      const nx = Math.sin(x * 0.18 + Math.cos(y * 0.12) * 1.4) * 0.16;
      const ny = Math.cos(y * 0.18 + Math.sin(x * 0.12) * 1.4) * 0.16;
      const nz = Math.sqrt(Math.max(0.01, 1 - nx * nx - ny * ny));

      const idx = (y * size + x) * 3;
      frosting[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      frosting[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      frosting[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);

      // Subtle stylized fabric weave roughness/bump map
      const warp = Math.sin((x / 3) * Math.PI) * 0.5 + 0.5;
      const weft = Math.sin((y / 3) * Math.PI) * 0.5 + 0.5;
      const weave = Math.round(160 + (warp * 0.5 + weft * 0.5) * 65);
      fabric[idx] = weave;
      fabric[idx + 1] = weave;
      fabric[idx + 2] = weave;
    }
  }

  await sharp(frosting, { raw: { width: size, height: size, channels: 3 } })
    .webp({ quality: 82 })
    .toFile(path.join(OUT_DIR, 'frosting-normal.webp'));

  await sharp(fabric, { raw: { width: size, height: size, channels: 3 } })
    .webp({ quality: 80 })
    .toFile(path.join(OUT_DIR, 'fabric-weave.webp'));
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  await Promise.all([
    generateParticleGlow(),
    generateBokehStar(),
    generateWoodFloor(),
    generateFrostingAndFabric(),
  ]);
  const files = await fs.readdir(OUT_DIR);
  console.log('Generated textures:', files);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
