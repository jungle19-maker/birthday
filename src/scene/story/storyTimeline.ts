import * as THREE from 'three';
import { type CharacterAnimationState } from '../character/animationStates';

export type StorySceneId = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface StoryKeyframe {
  progress: number;
  scene: StorySceneId;
  camPos: [number, number, number];
  camLookAt: [number, number, number];
  fov: number;
  charPos: [number, number, number];
  charRotY: number;
  animation: CharacterAnimationState;
}

export interface EvaluatedStoryFrame {
  progress: number;
  scene: StorySceneId;
  camPos: THREE.Vector3;
  camLookAt: THREE.Vector3;
  fov: number;
  charPos: THREE.Vector3;
  charRotY: number;
  animation: CharacterAnimationState;
  cakeReveal: number; // 0..1 entrance scale/rise in Scene 4 (Cake Terrace)
  litTargetCount: number; // 0..5 individual candle lighting in Scene 4
  autoBlowProgress: boolean;
  confettiActive: boolean;
  partyIntensity: number; // 0..1 in Scene 5 (Dance Floor)
}

export interface SceneMetadata {
  id: StorySceneId;
  tag: string;
  title: string;
  subtitle: string;
  startProgress: number;
  endProgress: number;
  previewProgress: number;
}

export const STORY_SCENES: SceneMetadata[] = [
  {
    id: 1,
    tag: 'CHAPTER 01 • THE ARRIVAL',
    title: 'Into the Birthday Wonderland',
    subtitle: 'Swapnil steps through the glowing twilight archway to begin his 3 January journey.',
    startProgress: 0.0,
    endProgress: 0.13,
    previewProgress: 0.06,
  },
  {
    id: 2,
    tag: 'CHAPTER 02 • PLAYFUL RUN',
    title: 'Dashing Down Lantern Boulevard',
    subtitle: 'Full of excitement, Swapnil sprints past glowing gifts and floating balloons!',
    startProgress: 0.13,
    endProgress: 0.27,
    previewProgress: 0.2,
  },
  {
    id: 3,
    tag: 'CHAPTER 03 • PORTRAIT PROMENADE',
    title: 'Moments Along the Golden Walk',
    subtitle: 'Strolling beneath warm lanterns and curated snapshots from Swapnil’s favorite days.',
    startProgress: 0.27,
    endProgress: 0.42,
    previewProgress: 0.34,
  },
  {
    id: 4,
    tag: 'CHAPTER 04 • BIRTHDAY CAKE',
    title: 'Make a 3 January Wish',
    subtitle: 'Watch the five candles glow one by one — blow them out and cut the cake!',
    startProgress: 0.42,
    endProgress: 0.59,
    previewProgress: 0.51,
  },
  {
    id: 5,
    tag: 'CHAPTER 05 • DANCE FLOOR',
    title: 'Celebrate & Groove!',
    subtitle: 'Spinning party lights, dancing beats, and cheerful applause on the neon floor.',
    startProgress: 0.59,
    endProgress: 0.74,
    previewProgress: 0.665,
  },
  {
    id: 6,
    tag: 'CHAPTER 06 • STARLIGHT BRIDGE',
    title: 'Chasing Golden Skies',
    subtitle: 'Swapnil crosses the shimmering starlight bridge toward the grand finale stage.',
    startProgress: 0.74,
    endProgress: 0.87,
    previewProgress: 0.81,
  },
  {
    id: 7,
    tag: 'CHAPTER 07 • GRAND FINALE',
    title: 'HAPPY BIRTHDAY SWAP ❤️!',
    subtitle: 'Wishing you endless joy, bold adventures, and an unforgettable year ahead.',
    startProgress: 0.87,
    endProgress: 1.0,
    previewProgress: 0.96,
  },
];

// Desktop 16:9 / 16:10 wide cinematic keyframes along continuous +Z journey (-33.6 -> +13.0)
export const DESKTOP_KEYFRAMES: StoryKeyframe[] = [
  // Chapter 1: Arrival under Twilight Archway (-33.6 -> -29.4)
  {
    progress: 0.0,
    scene: 1,
    camPos: [1.05, 1.82, -28.4],
    camLookAt: [0, 1.04, -33.2],
    fov: 44,
    charPos: [0, 0, -33.6],
    charRotY: 0.06,
    animation: 'idle_breathing',
  },
  {
    progress: 0.055,
    scene: 1,
    camPos: [-0.95, 1.78, -26.8],
    camLookAt: [0, 1.06, -31.8],
    fov: 43,
    charPos: [0, 0, -31.8],
    charRotY: -0.14,
    animation: 'looking_surprised',
  },
  {
    progress: 0.11,
    scene: 1,
    camPos: [0.85, 1.76, -24.6],
    camLookAt: [0, 1.04, -29.6],
    fov: 43,
    charPos: [0, 0, -29.4],
    charRotY: 0.1,
    animation: 'waving',
  },

  // Chapter 2: Playful Run down Lantern & Balloon Boulevard (-29.4 -> -17.6)
  {
    progress: 0.155,
    scene: 2,
    camPos: [-1.25, 1.84, -21.6],
    camLookAt: [0, 1.02, -26.5],
    fov: 45,
    charPos: [0, 0, -26.4],
    charRotY: -0.05,
    animation: 'running',
  },
  {
    progress: 0.21,
    scene: 2,
    camPos: [1.3, 1.82, -17.2],
    camLookAt: [0, 1.02, -22.2],
    fov: 45,
    charPos: [0, 0, -22.0],
    charRotY: 0.08,
    animation: 'running',
  },
  {
    progress: 0.26,
    scene: 2,
    camPos: [-0.95, 1.76, -13.6],
    camLookAt: [0.18, 1.05, -18.0],
    fov: 43,
    charPos: [0, 0, -17.8],
    charRotY: 0.24,
    animation: 'pointing',
  },

  // Chapter 3: Portrait Promenade (-16.2 -> -7.5)
  {
    progress: 0.305,
    scene: 3,
    camPos: [0.9, 1.86, -8.8],
    camLookAt: [-0.2, 1.44, -14.4],
    fov: 45,
    charPos: [0.12, 0, -14.8],
    charRotY: -0.24,
    animation: 'walking',
  },
  {
    progress: 0.355,
    scene: 3,
    camPos: [-0.88, 1.88, -6.2],
    camLookAt: [0.15, 1.48, -11.6],
    fov: 45,
    charPos: [-0.1, 0, -11.4],
    charRotY: 0.28,
    animation: 'looking_happy',
  },
  {
    progress: 0.405,
    scene: 3,
    camPos: [0.65, 1.78, -2.8],
    camLookAt: [0, 1.3, -8.0],
    fov: 43,
    charPos: [0, 0, -7.8],
    charRotY: -0.16,
    animation: 'waving',
  },

  // Chapter 4: Birthday Cake Terrace (boy at [-0.65, 0, -1.9], cake pedestal at [0.85, 0, -1.55])
  {
    progress: 0.445,
    scene: 4,
    camPos: [-0.85, 1.86, 2.55],
    camLookAt: [0.12, 1.24, -1.65],
    fov: 43,
    charPos: [-0.65, 0, -2.1],
    charRotY: 0.36,
    animation: 'looking_surprised',
  },
  {
    progress: 0.495,
    scene: 4,
    camPos: [0.15, 1.82, 2.65],
    camLookAt: [0.18, 1.26, -1.65],
    fov: 43,
    charPos: [-0.65, 0, -1.9],
    charRotY: 0.45,
    animation: 'looking_happy',
  },
  {
    progress: 0.54,
    scene: 4,
    camPos: [0.42, 1.8, 2.55],
    camLookAt: [0.18, 1.28, -1.65],
    fov: 43,
    charPos: [-0.65, 0, -1.9],
    charRotY: 0.56,
    animation: 'blowing_candles',
  },
  {
    progress: 0.575,
    scene: 4,
    camPos: [-0.25, 1.82, 2.65],
    camLookAt: [0.2, 1.22, -1.65],
    fov: 43,
    charPos: [-0.65, 0, -1.9],
    charRotY: 0.52,
    animation: 'cake_cutting',
  },

  // Chapter 5: Neon Dance Floor (center z = +2.5)
  {
    progress: 0.625,
    scene: 5,
    camPos: [2.35, 1.72, 5.9],
    camLookAt: [0, 1.0, 2.5],
    fov: 44,
    charPos: [0, 0, 2.5],
    charRotY: 0.28,
    animation: 'dancing',
  },
  {
    progress: 0.68,
    scene: 5,
    camPos: [-2.4, 1.78, 5.75],
    camLookAt: [0, 1.0, 2.5],
    fov: 44,
    charPos: [0, 0, 2.5],
    charRotY: -0.28,
    animation: 'dancing',
  },
  {
    progress: 0.725,
    scene: 5,
    camPos: [0.35, 1.66, 6.6],
    camLookAt: [0, 1.0, 2.5],
    fov: 42,
    charPos: [0, 0, 2.5],
    charRotY: 0,
    animation: 'clapping',
  },

  // Chapter 6: Starlight Bridge (+4.4 -> +10.2)
  {
    progress: 0.765,
    scene: 6,
    camPos: [1.15, 1.82, 9.2],
    camLookAt: [0, 1.04, 4.8],
    fov: 44,
    charPos: [0, 0, 4.9],
    charRotY: 0.14,
    animation: 'walking',
  },
  {
    progress: 0.815,
    scene: 6,
    camPos: [-1.1, 1.78, 11.4],
    camLookAt: [0.15, 1.18, 7.2],
    fov: 44,
    charPos: [0, 0, 7.2],
    charRotY: -0.22,
    animation: 'pointing',
  },
  {
    progress: 0.855,
    scene: 6,
    camPos: [0.95, 1.76, 13.6],
    camLookAt: [0, 1.04, 9.5],
    fov: 44,
    charPos: [0, 0, 9.6],
    charRotY: 0.06,
    animation: 'running',
  },

  // Chapter 7: Grand Finale Terrace (center z = +13.0)
  {
    progress: 0.90,
    scene: 7,
    camPos: [0.2, 1.56, 15.8],
    camLookAt: [0, 1.02, 11.4],
    fov: 42,
    charPos: [0, 0, 11.5],
    charRotY: 0,
    animation: 'walking',
  },
  {
    progress: 0.945,
    scene: 7,
    camPos: [0, 1.48, 17.0],
    camLookAt: [0, 1.06, 13.0],
    fov: 40,
    charPos: [0, 0, 13.0],
    charRotY: 0,
    animation: 'celebrating',
  },
  {
    progress: 1.0,
    scene: 7,
    camPos: [0, 1.48, 17.2],
    camLookAt: [0, 1.08, 13.0],
    fov: 40,
    charPos: [0, 0, 13.0],
    charRotY: 0,
    animation: 'waving',
  },
];

// Dedicated Mobile Portrait camera composition (wider FOV, centered framing, pulled back Z)
export const MOBILE_KEYFRAMES: StoryKeyframe[] = DESKTOP_KEYFRAMES.map((kf) => {
  const dx = kf.camPos[0] * 0.45;
  let extraZ = 1.65;
  let extraY = 0.2;
  let lookX = kf.camLookAt[0] * 0.5;
  let lookY = kf.camLookAt[1] + 0.14;

  if (kf.scene === 1) {
    extraZ = 1.3;
  } else if (kf.scene === 2) {
    extraZ = 1.55;
    extraY = 0.24;
  } else if (kf.scene === 3) {
    extraZ = 2.0;
  } else if (kf.scene === 4) {
    // Pull back slightly & center horizontally between boy (-0.65) and cake table (+0.85) on portrait screens
    extraZ = 3.25;
    extraY = 0.52;
    lookX = 0.12;
    lookY = 1.04;
  } else if (kf.scene === 5) {
    extraZ = 1.9;
  } else if (kf.scene === 6) {
    extraZ = 1.65;
    extraY = 0.24;
  } else if (kf.scene === 7) {
    extraZ = 1.95;
    lookY = 1.12;
  }

  return {
    ...kf,
    camPos: [dx, kf.camPos[1] + extraY, kf.camPos[2] + extraZ],
    camLookAt: [lookX, lookY, kf.camLookAt[2]],
    fov: Math.min(54, kf.fov + 11),
  };
});

const _tmpCamPos = new THREE.Vector3();
const _tmpCamLook = new THREE.Vector3();
const _tmpCharPos = new THREE.Vector3();

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export function evaluateStoryFrame(
  rawProgress: number,
  isPortrait: boolean
): EvaluatedStoryFrame {
  const progress = Math.min(1, Math.max(0, rawProgress));
  const keyframes = isPortrait ? MOBILE_KEYFRAMES : DESKTOP_KEYFRAMES;

  let idx = 0;
  while (idx < keyframes.length - 2 && progress > keyframes[idx + 1].progress) {
    idx++;
  }
  const a = keyframes[idx];
  const b = keyframes[idx + 1];
  const span = Math.max(0.0001, b.progress - a.progress);
  const localT = Math.min(1, Math.max(0, (progress - a.progress) / span));
  const smoothT = localT * localT * (3 - 2 * localT);

  _tmpCamPos.set(
    THREE.MathUtils.lerp(a.camPos[0], b.camPos[0], smoothT),
    THREE.MathUtils.lerp(a.camPos[1], b.camPos[1], smoothT),
    THREE.MathUtils.lerp(a.camPos[2], b.camPos[2], smoothT)
  );
  _tmpCamLook.set(
    THREE.MathUtils.lerp(a.camLookAt[0], b.camLookAt[0], smoothT),
    THREE.MathUtils.lerp(a.camLookAt[1], b.camLookAt[1], smoothT),
    THREE.MathUtils.lerp(a.camLookAt[2], b.camLookAt[2], smoothT)
  );
  _tmpCharPos.set(
    THREE.MathUtils.lerp(a.charPos[0], b.charPos[0], smoothT),
    THREE.MathUtils.lerp(a.charPos[1], b.charPos[1], smoothT),
    THREE.MathUtils.lerp(a.charPos[2], b.charPos[2], smoothT)
  );

  const activeMeta =
    STORY_SCENES.find((s) => progress >= s.startProgress && progress < s.endProgress) ??
    STORY_SCENES[STORY_SCENES.length - 1];

  // Chapter 4 synchronized cake reveal & sequential 5-candle lighting
  const cakeReveal = Math.min(1, Math.max(0, (progress - 0.41) / 0.05));
  const candleWindow = Math.min(1, Math.max(0, (progress - 0.455) / 0.065));
  const litTargetCount = Math.min(5, Math.floor(candleWindow * 5.4));
  const autoBlowProgress = progress >= 0.535;
  const partyIntensity =
    progress >= 0.59 && progress <= 0.74
      ? Math.sin(((progress - 0.59) / 0.15) * Math.PI)
      : 0;
  const confettiActive = progress >= 0.57;

  return {
    progress,
    scene: activeMeta.id,
    camPos: _tmpCamPos.clone(),
    camLookAt: _tmpCamLook.clone(),
    fov: THREE.MathUtils.lerp(a.fov, b.fov, smoothT),
    charPos: _tmpCharPos.clone(),
    charRotY: lerpAngle(a.charRotY, b.charRotY, smoothT),
    animation: localT < 0.5 ? a.animation : b.animation,
    cakeReveal,
    litTargetCount,
    autoBlowProgress,
    confettiActive,
    partyIntensity,
  };
}
