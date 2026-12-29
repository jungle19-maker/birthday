import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';

const ROOT = process.cwd();
const TMP_BUNDLE = path.join(ROOT, 'node_modules/.cache/story-timeline-test.mjs');

async function loadTimelineModule() {
  await fs.mkdir(path.dirname(TMP_BUNDLE), { recursive: true });
  await build({
    entryPoints: [path.join(ROOT, 'src/scene/story/storyTimeline.ts')],
    outfile: TMP_BUNDLE,
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    external: ['three'],
  });
  return import(`file://${TMP_BUNDLE.replace(/\\/g, '/')}`);
}

async function main() {
  const mod = await loadTimelineModule();
  try {
    const { DESKTOP_KEYFRAMES, MOBILE_KEYFRAMES, STORY_SCENES, evaluateStoryFrame } = mod;

    assert.equal(STORY_SCENES.length, 7, 'Expected 7 continuous journey scenes');
    assert.equal(DESKTOP_KEYFRAMES.length, MOBILE_KEYFRAMES.length);

    // Verify monotonic progress in keyframes
    for (let i = 1; i < DESKTOP_KEYFRAMES.length; i++) {
      assert.ok(
        DESKTOP_KEYFRAMES[i].progress > DESKTOP_KEYFRAMES[i - 1].progress,
        `Non-monotonic progress at index ${i}`
      );
    }

    const seenAnimations = new Set();
    const seenScenes = new Set();

    // Sample 101 points across [0, 1] for both desktop and mobile camera compositions
    for (let step = 0; step <= 100; step++) {
      const p = step / 100;
      const desk = evaluateStoryFrame(p, false);
      const mob = evaluateStoryFrame(p, true);

      assert.ok(Number.isFinite(desk.camPos.x) && Number.isFinite(desk.camPos.y) && Number.isFinite(desk.camPos.z));
      assert.ok(Number.isFinite(mob.camPos.x) && Number.isFinite(mob.camPos.y) && Number.isFinite(mob.camPos.z));
      assert.ok(mob.fov > desk.fov, `Mobile FOV (${mob.fov}) must be wider than desktop (${desk.fov})`);
      assert.ok(mob.camPos.z > desk.camPos.z, `Mobile camera Z must pull further back at progress ${p}`);

      seenAnimations.add(desk.animation);
      seenScenes.add(desk.scene);
    }

    assert.deepEqual([...seenScenes].sort(), [1, 2, 3, 4, 5, 6, 7], 'All 7 scenes must be reachable');
    for (const reqAnim of [
      'idle_breathing',
      'walking',
      'running',
      'pointing',
      'looking_happy',
      'waving',
      'looking_surprised',
      'blowing_candles',
      'cake_cutting',
      'dancing',
      'clapping',
      'celebrating',
    ]) {
      assert.ok(seenAnimations.has(reqAnim), `Missing timeline animation beat: ${reqAnim}`);
    }

    // Verify Chapter 4 cake reveal & sequential 5-candle lighting
    const preCake = evaluateStoryFrame(0.39, false);
    const midCake = evaluateStoryFrame(0.49, false);
    const allLit = evaluateStoryFrame(0.525, false);
    const blown = evaluateStoryFrame(0.545, false);
    assert.equal(preCake.cakeReveal, 0);
    assert.ok(midCake.cakeReveal > 0.9 && midCake.litTargetCount >= 2 && midCake.litTargetCount < 5);
    assert.equal(allLit.litTargetCount, 5);
    assert.equal(allLit.autoBlowProgress, false);
    assert.equal(blown.autoBlowProgress, true);

    console.log('[TIMELINE OK] All 7 journey chapters, 12 skeletal animations, 101 desktop/mobile camera samples & sequential candles verified.');
  } finally {
    await fs.rm(TMP_BUNDLE, { force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
