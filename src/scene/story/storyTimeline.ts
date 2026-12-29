import * as THREE from 'three';
import { type CharacterAnimationState } from '../character/animationStates';

export type StorySceneId = 1 | 2 | 3 | 4 | 5;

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
  cakeReveal: number; // 0..1 entrance scale/rise in Scene 3
  litTargetCount: number; // 0..5 individual candle lighting in Scene 3
  autoBlowProgress: boolean;
  confettiActive: boolean;
  partyIntensity: number; // 0..1 in Scene 4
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
    tag: 'SCENE 01 • THE ADVENTURE',
    title: 'Into the Birthday Wonderland',
    subtitle: 'Swapnil steps into a glowing 3 January celebration path.',
    startProgress: 0.0,
    endProgress: 0.2,
    previewProgress: 0.1,
  },
  {
    id: 2,
    tag: 'SCENE 02 • MEMORIES',
    title: 'Floating Moments in Time',
    subtitle: 'Tap any floating 3D frame to relive Swapnil’s favorite memories.',
    startProgress: 0.2,
    endProgress: 0.42,
    previewProgress: 0.31,
  },
  {
    id: 3,
    tag: 'SCENE 03 • BIRTHDAY CAKE',
    title: 'Make a 3 January Wish',
    subtitle: 'Watch the candles glow one by one—blow them out & cut the cake!',
    startProgress: 0.42,
    endProgress: 0.65,
    previewProgress: 0.54,
  },
  {
    id: 4,
    tag: 'SCENE 04 • DANCE PARTY',
    title: 'Celebrate & Groove!',
    subtitle: 'Balloons, confetti, and party lights swirl around the dance floor.',
    startProgress: 0.65,
    endProgress: 0.84,
    previewProgress: 0.74,
  },
  {
    id: 5,
    tag: 'SCENE 05 • FINAL SURPRISE',
    title: 'HAPPY BIRTHDAY SWAPNIL!',
    subtitle: 'Wishing you endless joy, bold adventures & unforgettable memories.',
    startProgress: 0.84,
    endProgress: 1.0,
    previewProgress: 0.96,
  },
];

// Desktop 16:9 / 16:10 wide cinematic keyframes along continuous +Z journey (-24 -> +6.4)
export const DESKTOP_KEYFRAMES: StoryKeyframe[] = [
  // Scene 1: Adventure entry (-24 -> -16)
  {
    progress: 0.0,
    scene: 1,
    camPos: [1.1, 1.85, -18.2],
    camLookAt: [0, 1.05, -22.6],
    fov: 44,
    charPos: [0, 0, -23.4],
    charRotY: 0,
    animation: 'walking',
  },
  {
    progress: 0.12,
    scene: 1,
    camPos: [-1.15, 1.82, -15.2],
    camLookAt: [0, 1.02, -20.0],
    fov: 44,
    charPos: [0, 0, -19.6],
    charRotY: 0.08,
    animation: 'walking',
  },
  {
    progress: 0.19,
    scene: 1,
    camPos: [-0.85, 1.78, -14.2],
    camLookAt: [0.2, 1.02, -18.2],
    fov: 43,
    charPos: [0, 0, -17.6],
    charRotY: 0.22,
    animation: 'pointing',
  },

  // Scene 2: Memories corridor (-12.2 -> -7.5) showing 4-6 rotating frames in layered parallax
  {
    progress: 0.24,
    scene: 2,
    camPos: [0.85, 1.85, -5.4],
    camLookAt: [-0.2, 1.45, -10.8],
    fov: 45,
    charPos: [0.1, 0, -11.6],
    charRotY: -0.22,
    animation: 'walking',
  },
  {
    progress: 0.32,
    scene: 2,
    camPos: [-0.85, 1.88, -4.6],
    camLookAt: [0.15, 1.48, -10.8],
    fov: 45,
    charPos: [-0.1, 0, -10.2],
    charRotY: 0.26,
    animation: 'looking_happy',
  },
  {
    progress: 0.4,
    scene: 2,
    camPos: [0.65, 1.78, -2.1],
    camLookAt: [0, 1.32, -8.2],
    fov: 43,
    charPos: [0, 0, -7.2],
    charRotY: -0.18,
    animation: 'waving',
  },

  // Scene 3: Birthday Cake terrace (boy at [-0.65, 0, -1.9], cake table at [0.85, 0, -1.55])
  // Keep camera Z >= 2.2 so Scene 2 -> 3 transition never clips the cake side and candles/smoke stay inside top frame
  {
    progress: 0.45,
    scene: 3,
    camPos: [-0.85, 1.86, 2.55],
    camLookAt: [0.12, 1.24, -1.65],
    fov: 43,
    charPos: [-0.65, 0, -2.1],
    charRotY: 0.36,
    animation: 'looking_surprised',
  },
  {
    progress: 0.53,
    scene: 3,
    camPos: [0.15, 1.82, 2.65],
    camLookAt: [0.18, 1.26, -1.65],
    fov: 43,
    charPos: [-0.65, 0, -1.9],
    charRotY: 0.45,
    animation: 'looking_happy',
  },
  {
    progress: 0.58,
    scene: 3,
    camPos: [0.42, 1.8, 2.55],
    camLookAt: [0.18, 1.28, -1.65],
    fov: 43,
    charPos: [-0.65, 0, -1.9],
    charRotY: 0.56,
    animation: 'blowing_candles',
  },
  {
    progress: 0.63,
    scene: 3,
    camPos: [-0.25, 1.82, 2.65],
    camLookAt: [0.2, 1.22, -1.65],
    fov: 43,
    charPos: [-0.65, 0, -1.9],
    charRotY: 0.52,
    animation: 'cake_cutting',
  },

  // Scene 4: Dance Party (+2.5) with smooth orbital sweep around the dancing boy
  {
    progress: 0.69,
    scene: 4,
    camPos: [2.4, 1.72, 5.9],
    camLookAt: [0, 1.0, 2.5],
    fov: 44,
    charPos: [0, 0, 2.5],
    charRotY: 0.25,
    animation: 'dancing',
  },
  {
    progress: 0.76,
    scene: 4,
    camPos: [-2.45, 1.78, 5.7],
    camLookAt: [0, 1.0, 2.5],
    fov: 44,
    charPos: [0, 0, 2.5],
    charRotY: -0.25,
    animation: 'dancing',
  },
  {
    progress: 0.82,
    scene: 4,
    camPos: [0.35, 1.65, 6.6],
    camLookAt: [0, 1.0, 2.5],
    fov: 42,
    charPos: [0, 0, 2.5],
    charRotY: 0,
    animation: 'clapping',
  },

  // Scene 5: Final Surprise (+2.5 -> +6.4 walking toward camera at +10.4)
  {
    progress: 0.89,
    scene: 5,
    camPos: [0, 1.5, 9.2],
    camLookAt: [0, 1.0, 4.8],
    fov: 41,
    charPos: [0, 0, 4.8],
    charRotY: 0,
    animation: 'walking',
  },
  {
    progress: 0.95,
    scene: 5,
    camPos: [0, 1.45, 10.3],
    camLookAt: [0, 1.06, 6.4],
    fov: 40,
    charPos: [0, 0, 6.4],
    charRotY: 0,
    animation: 'celebrating',
  },
  {
    progress: 1.0,
    scene: 5,
    camPos: [0, 1.45, 10.5],
    camLookAt: [0, 1.08, 6.4],
    fov: 40,
    charPos: [0, 0, 6.4],
    charRotY: 0,
    animation: 'waving',
  },
];

// Dedicated Mobile Portrait camera composition (wider FOV, centered framing, pulled back Z)
export const MOBILE_KEYFRAMES: StoryKeyframe[] = DESKTOP_KEYFRAMES.map((kf) => {
  const dx = kf.camPos[0] * 0.45;
  let extraZ = 1.65;
  let extraY = 0.2;
  let lookY = kf.camLookAt[1] + 0.14;

  if (kf.scene === 1) {
    extraZ = 1.2;
  } else if (kf.scene === 2) {
    extraZ = 1.95;
  } else if (kf.scene === 3) {
    // Frame boy, gifts, and cake vertically/centered on narrow portrait screens
    extraZ = 2.6;
    extraY = 0.48;
    lookY = 1.05;
  } else if (kf.scene === 4) {
    extraZ = 1.9;
  } else if (kf.scene === 5) {
    extraZ = 1.75;
    lookY = 1.15;
  }

  return {
    ...kf,
    camPos: [dx, kf.camPos[1] + extraY, kf.camPos[2] + extraZ],
    camLookAt: [kf.camLookAt[0] * 0.5, lookY, kf.camLookAt[2]],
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

  // Scene 3 synchronized cake reveal & sequential 5-candle lighting
  const cakeReveal = Math.min(1, Math.max(0, (progress - 0.41) / 0.06));
  const candleWindow = Math.min(1, Math.max(0, (progress - 0.47) / 0.07));
  const litTargetCount = Math.min(5, Math.floor(candleWindow * 5.4));
  const autoBlowProgress = progress >= 0.575;
  const partyIntensity =
    progress >= 0.65 && progress <= 0.85
      ? Math.sin(((progress - 0.65) / 0.2) * Math.PI)
      : 0;
  const confettiActive = progress >= 0.62;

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
