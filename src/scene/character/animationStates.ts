import * as THREE from 'three';

export const CHARACTER_ANIMATION_STATES = [
  'idle_breathing',
  'walking',
  'running',
  'waving',
  'looking_surprised',
  'looking_happy',
  'pointing',
  'dancing',
  'clapping',
  'cake_cutting',
  'celebrating',
  'blowing_candles',
] as const;

export type CharacterAnimationState = (typeof CHARACTER_ANIMATION_STATES)[number];

export interface ExpressionTarget {
  smile: number;
  surprised: number;
  cheekPuff: number;
  mouthFunnel: number;
}

export interface AnimationStateSpec {
  state: CharacterAnimationState;
  label: string;
  clipAliases: readonly string[];
  loop: THREE.AnimationActionLoopStyles;
  repetitions: number;
  fadeDuration: number;
  timeScale: number;
  allowHeadTracking: boolean;
  expression: ExpressionTarget;
  fallbackClipState?: CharacterAnimationState;
}

export const ANIMATION_SPECS: Record<CharacterAnimationState, AnimationStateSpec> = {
  idle_breathing: {
    state: 'idle_breathing',
    label: 'Idle Breathing',
    clipAliases: ['idle_breathing', 'Idle', 'idle', 'Breathing Idle', 'Armature|Idle'],
    loop: THREE.LoopRepeat,
    repetitions: Infinity,
    fadeDuration: 0.3,
    timeScale: 1.0,
    allowHeadTracking: true,
    expression: { smile: 0.44, surprised: 0, cheekPuff: 0, mouthFunnel: 0 },
  },
  walking: {
    state: 'walking',
    label: 'Walking',
    clipAliases: ['walking', 'Walk', 'walk', 'Happy Walk', 'Armature|Walk'],
    loop: THREE.LoopRepeat,
    repetitions: Infinity,
    fadeDuration: 0.22,
    timeScale: 1.0,
    allowHeadTracking: true,
    expression: { smile: 0.35, surprised: 0, cheekPuff: 0, mouthFunnel: 0 },
  },
  running: {
    state: 'running',
    label: 'Running',
    clipAliases: ['running', 'Run', 'run', 'Jog', 'Armature|Run'],
    loop: THREE.LoopRepeat,
    repetitions: Infinity,
    fadeDuration: 0.18,
    timeScale: 1.05,
    allowHeadTracking: false,
    expression: { smile: 0.45, surprised: 0, cheekPuff: 0, mouthFunnel: 0 },
  },
  waving: {
    state: 'waving',
    label: 'Waving',
    clipAliases: ['waving', 'Wave', 'wave', 'Hello Wave', 'Armature|Wave'],
    loop: THREE.LoopOnce,
    repetitions: 1,
    fadeDuration: 0.22,
    timeScale: 1.0,
    allowHeadTracking: true,
    expression: { smile: 0.78, surprised: 0, cheekPuff: 0, mouthFunnel: 0 },
    fallbackClipState: 'idle_breathing',
  },
  looking_surprised: {
    state: 'looking_surprised',
    label: 'Looking Surprised',
    clipAliases: ['looking_surprised', 'Surprised', 'surprised', 'Gasp', 'Armature|Surprised'],
    loop: THREE.LoopOnce,
    repetitions: 1,
    fadeDuration: 0.16,
    timeScale: 1.0,
    allowHeadTracking: true,
    expression: { smile: 0.05, surprised: 0.95, cheekPuff: 0, mouthFunnel: 0 },
    fallbackClipState: 'idle_breathing',
  },
  looking_happy: {
    state: 'looking_happy',
    label: 'Looking Happy',
    clipAliases: ['looking_happy', 'Happy', 'happy', 'Joy', 'Armature|Happy'],
    loop: THREE.LoopRepeat,
    repetitions: Infinity,
    fadeDuration: 0.26,
    timeScale: 1.0,
    allowHeadTracking: true,
    expression: { smile: 0.92, surprised: 0, cheekPuff: 0, mouthFunnel: 0 },
    fallbackClipState: 'idle_breathing',
  },
  pointing: {
    state: 'pointing',
    label: 'Pointing',
    clipAliases: ['pointing', 'Point', 'point', 'Pointing', 'Armature|Point'],
    loop: THREE.LoopOnce,
    repetitions: 1,
    fadeDuration: 0.2,
    timeScale: 1.0,
    allowHeadTracking: true,
    expression: { smile: 0.55, surprised: 0.15, cheekPuff: 0, mouthFunnel: 0 },
    fallbackClipState: 'idle_breathing',
  },
  dancing: {
    state: 'dancing',
    label: 'Dancing',
    clipAliases: ['dancing', 'Dance', 'dance', 'Happy Dance', 'Armature|Dance'],
    loop: THREE.LoopRepeat,
    repetitions: Infinity,
    fadeDuration: 0.25,
    timeScale: 0.9,
    allowHeadTracking: false,
    expression: { smile: 0.85, surprised: 0, cheekPuff: 0, mouthFunnel: 0 },
  },
  clapping: {
    state: 'clapping',
    label: 'Clapping',
    clipAliases: ['clapping', 'Clap', 'clap', 'Clapping', 'Armature|Clap'],
    loop: THREE.LoopRepeat,
    repetitions: Infinity,
    fadeDuration: 0.2,
    timeScale: 0.9,
    allowHeadTracking: true,
    expression: { smile: 0.88, surprised: 0, cheekPuff: 0, mouthFunnel: 0 },
  },
  cake_cutting: {
    state: 'cake_cutting',
    label: 'Cake Cutting',
    clipAliases: ['cake_cutting', 'CutCake', 'CakeCut', 'cake_cut', 'Armature|CakeCutting'],
    loop: THREE.LoopOnce,
    repetitions: 1,
    fadeDuration: 0.24,
    timeScale: 1.0,
    allowHeadTracking: false,
    expression: { smile: 0.72, surprised: 0.1, cheekPuff: 0, mouthFunnel: 0 },
  },
  celebrating: {
    state: 'celebrating',
    label: 'Celebrating',
    clipAliases: ['celebrating', 'Celebrate', 'celebrate', 'Victory', 'Cheer', 'Armature|Celebrate'],
    loop: THREE.LoopRepeat,
    repetitions: Infinity,
    fadeDuration: 0.22,
    timeScale: 0.75,
    allowHeadTracking: false,
    expression: { smile: 1.0, surprised: 0.2, cheekPuff: 0, mouthFunnel: 0 },
  },
  blowing_candles: {
    state: 'blowing_candles',
    label: 'Blowing Candles',
    clipAliases: ['blowing_candles', 'BlowCandles', 'Blow', 'blow_candles', 'Armature|BlowCandles'],
    loop: THREE.LoopOnce,
    repetitions: 1,
    fadeDuration: 0.22,
    timeScale: 1.0,
    allowHeadTracking: false,
    expression: { smile: 0.1, surprised: 0, cheekPuff: 0.9, mouthFunnel: 0.85 },
  },
};

export function resolveClipForState(
  state: CharacterAnimationState,
  clips: THREE.AnimationClip[]
): { clip: THREE.AnimationClip | null; usedFallback: boolean } {
  const normalize = (name: string) => name.trim().toLowerCase();
  const findByAliases = (aliases: readonly string[]): THREE.AnimationClip | null => {
    for (const alias of aliases) {
      const target = normalize(alias);
      const exact = clips.find((c) => normalize(c.name) === target);
      if (exact) return exact;
    }
    for (const alias of aliases) {
      const target = normalize(alias);
      const partial = clips.find((c) => normalize(c.name).includes(target));
      if (partial) return partial;
    }
    return null;
  };

  const spec = ANIMATION_SPECS[state];
  const direct = findByAliases(spec.clipAliases);
  if (direct) return { clip: direct, usedFallback: false };

  if (spec.fallbackClipState) {
    const fb = findByAliases(ANIMATION_SPECS[spec.fallbackClipState].clipAliases);
    if (fb) return { clip: fb, usedFallback: true };
  }
  return { clip: null, usedFallback: false };
}
