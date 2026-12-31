import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const OUT_DIR = path.resolve('public/textures');

function clamp(v, lo = 0, hi = 255) {
  return Math.max(lo, Math.min(hi, v));
}

function heightMapToNormalBuffer(heights, width, height, strength = 2.0) {
  const normal = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const hL = heights[y * width + ((x - 1 + width) % width)];
      const hR = heights[y * width + ((x + 1) % width)];
      const hU = heights[((y - 1 + height) % height) * width + x];
      const hD = heights[((y + 1) % height) * width + x];
      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const idx = (y * width + x) * 3;
      normal[idx] = clamp(Math.round((dx * invLen * 0.5 + 0.5) * 255));
      normal[idx + 1] = clamp(Math.round((dy * invLen * 0.5 + 0.5) * 255));
      normal[idx + 2] = clamp(Math.round((invLen * 0.5 + 0.5) * 255));
    }
  }
  return normal;
}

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

async function generateWoodFloor(size = 1024) {
  const albedo = Buffer.alloc(size * size * 3);
  const rough = Buffer.alloc(size * size * 3);
  const heights = new Float32Array(size * size);
  const plankWidth = size / 6;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const plankIdx = Math.floor(x / plankWidth);
      const localX = x % plankWidth;
      const offsetY = (y + plankIdx * 280) % size;
      const bevelDistX = Math.min(localX, plankWidth - localX);
      const seamX = bevelDistX < 3.5;
      const seamY = offsetY < 3.5;

      const cathedral =
        Math.sin(y * 0.025 + Math.sin(x * 0.065 + plankIdx * 1.3) * 3.1) * 0.52 +
        Math.sin(x * 0.19 + plankIdx * 2.1 + Math.sin(y * 0.015) * 1.4) * 0.34 +
        Math.sin(x * 0.62 + y * 0.04) * 0.14;
      const fineFiber = Math.sin(x * 1.7 + Math.sin(y * 0.08) * 1.8) * 0.18;
      const tone = ((plankIdx * 41) % 22) - 11;

      let r = 152 + tone + cathedral * 18 + fineFiber * 6;
      let g = 96 + tone * 0.72 + cathedral * 12 + fineFiber * 4;
      let b = 60 + tone * 0.5 + cathedral * 8 + fineFiber * 3;
      let roughVal = 112 - cathedral * 20;
      let hVal = cathedral * 0.45 + fineFiber * 0.25;

      if (seamX || seamY) {
        r *= 0.46;
        g *= 0.46;
        b *= 0.46;
        roughVal = 228;
        hVal = -0.95;
      } else if (bevelDistX < 7) {
        const bev = (bevelDistX - 3.5) / 3.5;
        hVal -= (1 - bev) * 0.4;
      }

      const pIdx = y * size + x;
      heights[pIdx] = hVal;
      const idx = pIdx * 3;
      albedo[idx] = clamp(Math.round(r));
      albedo[idx + 1] = clamp(Math.round(g));
      albedo[idx + 2] = clamp(Math.round(b));

      const rv = clamp(Math.round(roughVal), 48, 240);
      rough[idx] = rv;
      rough[idx + 1] = rv;
      rough[idx + 2] = rv;
    }
  }

  const normal = heightMapToNormalBuffer(heights, size, size, 1.85);

  await Promise.all([
    sharp(albedo, { raw: { width: size, height: size, channels: 3 } })
      .webp({ quality: 86 })
      .toFile(path.join(OUT_DIR, 'wood-floor-albedo.webp')),
    sharp(rough, { raw: { width: size, height: size, channels: 3 } })
      .webp({ quality: 84 })
      .toFile(path.join(OUT_DIR, 'wood-floor-roughness.webp')),
    sharp(normal, { raw: { width: size, height: size, channels: 3 } })
      .webp({ quality: 86 })
      .toFile(path.join(OUT_DIR, 'wood-floor-normal.webp')),
  ]);
}

async function generateFrameWoodAndGold(size = 1024) {
  // 1. Luxury Polished Walnut Molding Grain (wood grain flows horizontally along U axis)
  const wAlbedo = Buffer.alloc(size * size * 3);
  const wRough = Buffer.alloc(size * size * 3);
  const wHeights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const warp = Math.sin(x * 0.012) * 3.8 + Math.cos(x * 0.028 + y * 0.008) * 1.4;
      const ring = Math.sin(y * 0.14 + warp) * 0.55 + Math.cos(y * 0.38 + warp * 0.6) * 0.25;
      const pore = Math.sin(x * 0.45 + y * 0.95) * 0.16;
      const cathedral = Math.exp(-Math.pow((y / size - 0.5) / 0.32, 2)) * 0.18;

      const r = 104 + ring * 22 + cathedral * 18 + pore * 6;
      const g = 55 + ring * 13 + cathedral * 10 + pore * 4;
      const b = 32 + ring * 8 + cathedral * 6 + pore * 2;
      const roughVal = 66 - ring * 14 - cathedral * 10;

      const pIdx = y * size + x;
      wHeights[pIdx] = ring * 0.5 + pore * 0.3;
      const idx = pIdx * 3;
      wAlbedo[idx] = clamp(Math.round(r));
      wAlbedo[idx + 1] = clamp(Math.round(g));
      wAlbedo[idx + 2] = clamp(Math.round(b));

      const rv = clamp(Math.round(roughVal), 36, 125);
      wRough[idx] = rv;
      wRough[idx + 1] = rv;
      wRough[idx + 2] = rv;
    }
  }
  const wNormal = heightMapToNormalBuffer(wHeights, size, size, 1.55);

  // 2. Brushed 24K Gold Leaf Micro-Normal & Roughness (512x512)
  const gSz = 512;
  const gRough = Buffer.alloc(gSz * gSz * 3);
  const gHeights = new Float32Array(gSz * gSz);
  for (let y = 0; y < gSz; y++) {
    for (let x = 0; x < gSz; x++) {
      const brush =
        Math.sin(y * 1.15 + Math.sin(x * 0.04) * 1.5) * 0.45 +
        Math.sin(y * 2.7 + x * 0.08) * 0.25 +
        Math.sin(x * 0.15 + y * 0.3) * 0.12;
      const pIdx = y * gSz + x;
      gHeights[pIdx] = brush * 0.35;
      const rv = clamp(Math.round(54 + brush * 14), 28, 92);
      const idx = pIdx * 3;
      gRough[idx] = rv;
      gRough[idx + 1] = rv;
      gRough[idx + 2] = rv;
    }
  }
  const gNormal = heightMapToNormalBuffer(gHeights, gSz, gSz, 0.85);

  // 3. Acid-Free Cream Archival Museum Linen Mat (512x512 with subtle outer AO border)
  const mSz = 512;
  const mAlbedo = Buffer.alloc(mSz * mSz * 3);
  for (let y = 0; y < mSz; y++) {
    const ny = Math.abs((y / (mSz - 1)) * 2 - 1);
    for (let x = 0; x < mSz; x++) {
      const nx = Math.abs((x / (mSz - 1)) * 2 - 1);
      const edgeAO = Math.max(0, Math.max(nx, ny) - 0.82) / 0.18;
      const linen =
        Math.sin(x * 1.3) * 0.5 +
        Math.sin(y * 1.3) * 0.5 +
        Math.sin((x + y) * 0.7) * 0.25;
      const shade = 1 - edgeAO * 0.12;
      const idx = (y * mSz + x) * 3;
      mAlbedo[idx] = clamp(Math.round((250 + linen * 3) * shade));
      mAlbedo[idx + 1] = clamp(Math.round((245 + linen * 3) * shade));
      mAlbedo[idx + 2] = clamp(Math.round((234 + linen * 3) * shade));
    }
  }

  await Promise.all([
    sharp(wAlbedo, { raw: { width: size, height: size, channels: 3 } })
      .webp({ quality: 88 })
      .toFile(path.join(OUT_DIR, 'frame-wood-albedo.webp')),
    sharp(wRough, { raw: { width: size, height: size, channels: 3 } })
      .webp({ quality: 86 })
      .toFile(path.join(OUT_DIR, 'frame-wood-roughness.webp')),
    sharp(wNormal, { raw: { width: size, height: size, channels: 3 } })
      .webp({ quality: 88 })
      .toFile(path.join(OUT_DIR, 'frame-wood-normal.webp')),
    sharp(gRough, { raw: { width: gSz, height: gSz, channels: 3 } })
      .webp({ quality: 85 })
      .toFile(path.join(OUT_DIR, 'frame-gold-roughness.webp')),
    sharp(gNormal, { raw: { width: gSz, height: gSz, channels: 3 } })
      .webp({ quality: 85 })
      .toFile(path.join(OUT_DIR, 'frame-gold-normal.webp')),
    sharp(mAlbedo, { raw: { width: mSz, height: mSz, channels: 3 } })
      .webp({ quality: 88 })
      .toFile(path.join(OUT_DIR, 'frame-mat-albedo.webp')),
  ]);
}

async function generateFrostingAndFabric(size = 256) {
  const frosting = Buffer.alloc(size * size * 3);
  const fabric = Buffer.alloc(size * size * 3);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = Math.sin(x * 0.18 + Math.cos(y * 0.12) * 1.4) * 0.16;
      const ny = Math.cos(y * 0.18 + Math.sin(x * 0.12) * 1.4) * 0.16;
      const nz = Math.sqrt(Math.max(0.01, 1 - nx * nx - ny * ny));

      const idx = (y * size + x) * 3;
      frosting[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      frosting[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      frosting[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);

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
    generateFrameWoodAndGold(),
    generateFrostingAndFabric(),
  ]);
  const files = await fs.readdir(OUT_DIR);
  console.log('Generated textures:', files);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
