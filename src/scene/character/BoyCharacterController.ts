import * as THREE from 'three';
import {
  ANIMATION_SPECS,
  CHARACTER_ANIMATION_STATES,
  resolveClipForState,
  type CharacterAnimationState,
  type ExpressionTarget,
} from './animationStates';

export interface CharacterRigReport {
  hasSkeleton: boolean;
  boneCount: number;
  triangleCount: number;
  foundClips: CharacterAnimationState[];
  missingClips: CharacterAnimationState[];
  fallbackClips: CharacterAnimationState[];
  rawClipNames: string[];
  foundMorphTargets: string[];
  headBoneName: string | null;
  neckBoneName: string | null;
  handSocketRightName: string | null;
  isCompleteRig: boolean;
}

interface MorphBinding {
  mesh: THREE.Mesh;
  indices: Record<string, number>;
}

const MORPH_ALIASES: Record<keyof ExpressionTarget | 'blink', readonly string[]> = {
  blink: ['blink', 'eyeBlink', 'eye_blink', 'eyeBlinkLeft', 'eyeBlinkRight', 'eyesClosed'],
  smile: ['smile', 'mouthSmile', 'happy', 'mouth_smile'],
  surprised: ['surprised', 'browInnerUp', 'jawOpen', 'shock'],
  cheekPuff: ['cheekPuff', 'cheek_puff', 'puff'],
  mouthFunnel: ['mouthFunnel', 'mouth_funnel', 'blow', 'pucker'],
};

const HEAD_BONE_ALIASES = ['Head', 'head', 'mixamorigHead', 'DEF-spine.006', 'Bip01_Head'];
const NECK_BONE_ALIASES = ['Neck', 'neck', 'mixamorigNeck', 'DEF-spine.005', 'Bip01_Neck'];
const HAND_SOCKET_ALIASES = ['HandSocket_R', 'RightHandSocket', 'Hand_R', 'mixamorigRightHand'];

function quinticEase(t: number): number {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

export class BoyCharacterController {
  public readonly root: THREE.Object3D;
  public readonly mixer: THREE.AnimationMixer;

  private readonly actions = new Map<CharacterAnimationState, THREE.AnimationAction>();
  private readonly fallbackStates = new Set<CharacterAnimationState>();
  private readonly rawClips: THREE.AnimationClip[];
  private readonly morphBindings: MorphBinding[] = [];

  private currentState: CharacterAnimationState | null = null;
  private currentAction: THREE.AnimationAction | null = null;
  private onOnceComplete: (() => void) | null = null;

  private headBone: THREE.Bone | null = null;
  private neckBone: THREE.Bone | null = null;
  private chestBone: THREE.Bone | null = null;
  private hipsBone: THREE.Bone | null = null;
  private shoulderLBone: THREE.Bone | null = null;
  private shoulderRBone: THREE.Bone | null = null;
  private eyeLBone: THREE.Bone | null = null;
  private eyeRBone: THREE.Bone | null = null;
  private handSocketRight: THREE.Object3D | null = null;
  private skeletonBones = 0;
  private hasSkinnedMesh = false;
  private triangleCount = 0;

  private lookEnabled = true;
  private lookTarget = { x: 0, y: 0 };
  private neckLook = { yaw: 0, pitch: 0, roll: 0 };
  private headLook = { yaw: 0, pitch: 0, roll: 0 };
  private eyeLook = { yaw: 0, pitch: 0 };

  // Autonomous organic look-around cadence for idle / happy moments
  private elapsedClock = 0;
  private idleGazePhase = 0;
  private idleGazeDuration = 4.6;
  private idleGazeFrom = { x: 0, y: 0.04, tilt: 0 };
  private idleGazeTo = { x: 0.14, y: 0.08, tilt: 0.03 };

  // Blinking with realistic fast-close / feathered-open envelope and occasional double-blink
  private blinkTimer = 2.6;
  private blinkProgress = -1;
  private blinkDoubleQueued = false;

  private exprCurrent: ExpressionTarget = { smile: 0.35, surprised: 0, cheekPuff: 0, mouthFunnel: 0 };

  // Reusable math scratch objects (zero per-frame allocations)
  private readonly tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly neckRestEuler = new THREE.Euler();
  private readonly headRestEuler = new THREE.Euler();

  private readonly finishedHandler: (evt: { action: THREE.AnimationAction }) => void;

  constructor(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.root = root;
    this.rawClips = clips;
    this.mixer = new THREE.AnimationMixer(root);

    this.scanSkeletonAndMorphs();
    this.bindAnimationClips();

    this.finishedHandler = (evt) => {
      if (evt.action === this.currentAction && this.onOnceComplete) {
        const cb = this.onOnceComplete;
        this.onOnceComplete = null;
        cb();
      }
    };
    this.mixer.addEventListener('finished', this.finishedHandler);
  }

  private scanSkeletonAndMorphs(): void {
    const bonesByName = new Map<string, THREE.Bone>();

    this.root.traverse((obj) => {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
        this.hasSkinnedMesh = true;
        const skinned = obj as THREE.SkinnedMesh;
        if (skinned.skeleton) {
          this.skeletonBones = Math.max(this.skeletonBones, skinned.skeleton.bones.length);
        }
      }
      if ((obj as THREE.Bone).isBone) {
        bonesByName.set(obj.name.toLowerCase(), obj as THREE.Bone);
      }
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const geom = mesh.geometry;
        if (geom) {
          this.triangleCount += geom.index
            ? Math.round(geom.index.count / 3)
            : geom.attributes.position
              ? Math.round(geom.attributes.position.count / 3)
              : 0;
        }
        if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
          this.morphBindings.push({
            mesh,
            indices: { ...mesh.morphTargetDictionary },
          });
        }
      }
      const lowerName = obj.name.toLowerCase();
      if (lowerName === 'handsocket_r' || lowerName === 'righthandsocket') {
        this.handSocketRight = obj;
      } else if (!this.handSocketRight && HAND_SOCKET_ALIASES.some((a) => lowerName === a.toLowerCase())) {
        this.handSocketRight = obj;
      }
    });

    const findBone = (aliases: string[]): THREE.Bone | null => {
      for (const a of aliases) {
        const exact = bonesByName.get(a.toLowerCase());
        if (exact) return exact;
      }
      for (const a of aliases) {
        const low = a.toLowerCase();
        for (const [k, b] of bonesByName.entries()) {
          if (k.includes(low)) return b;
        }
      }
      return null;
    };

    this.headBone = findBone(HEAD_BONE_ALIASES);
    this.neckBone = findBone(NECK_BONE_ALIASES);
    this.chestBone = findBone(['Chest', 'chest', 'UpperChest']);
    this.hipsBone = findBone(['Hips', 'hips', 'pelvis', 'root']);
    this.shoulderLBone = findBone(['Shoulder_L', 'leftShoulder', 'clavicle_l']);
    this.shoulderRBone = findBone(['Shoulder_R', 'rightShoulder', 'clavicle_r']);
    this.eyeLBone = findBone(['Eye_L', 'eye_l', 'leftEye']);
    this.eyeRBone = findBone(['Eye_R', 'eye_r', 'rightEye']);
  }

  private bindAnimationClips(): void {
    for (const state of CHARACTER_ANIMATION_STATES) {
      const { clip, usedFallback } = resolveClipForState(state, this.rawClips);
      if (!clip) continue;
      const spec = ANIMATION_SPECS[state];
      const action = this.mixer.clipAction(clip);
      action.setLoop(spec.loop, spec.repetitions);
      action.clampWhenFinished = spec.loop === THREE.LoopOnce;
      action.timeScale = spec.timeScale;
      this.actions.set(state, action);
      if (usedFallback) {
        this.fallbackStates.add(state);
      }
    }
  }

  public getState(): CharacterAnimationState | null {
    return this.currentState;
  }

  public getHandSocketRight(): THREE.Object3D | null {
    return this.handSocketRight;
  }

  public validateRig(): CharacterRigReport {
    const foundClips: CharacterAnimationState[] = [];
    const missingClips: CharacterAnimationState[] = [];
    const fallbackClips: CharacterAnimationState[] = [];

    for (const state of CHARACTER_ANIMATION_STATES) {
      if (this.actions.has(state)) {
        if (this.fallbackStates.has(state)) {
          fallbackClips.push(state);
        } else {
          foundClips.push(state);
        }
      } else {
        missingClips.push(state);
      }
    }

    const morphSet = new Set<string>();
    for (const b of this.morphBindings) {
      for (const name of Object.keys(b.indices)) {
        morphSet.add(name);
      }
    }

    return {
      hasSkeleton: this.hasSkinnedMesh && this.skeletonBones > 0,
      boneCount: this.skeletonBones,
      triangleCount: this.triangleCount,
      foundClips,
      missingClips,
      fallbackClips,
      rawClipNames: this.rawClips.map((c) => c.name),
      foundMorphTargets: Array.from(morphSet).sort(),
      headBoneName: this.headBone?.name ?? null,
      neckBoneName: this.neckBone?.name ?? null,
      handSocketRightName: this.handSocketRight?.name ?? null,
      isCompleteRig:
        this.hasSkinnedMesh &&
        this.skeletonBones > 0 &&
        missingClips.length === 0 &&
        fallbackClips.length === 0,
    };
  }

  public play(
    state: CharacterAnimationState,
    options?: {
      fadeDuration?: number;
      forceRestart?: boolean;
      onComplete?: () => void;
    }
  ): boolean {
    const nextAction = this.actions.get(state);
    if (!nextAction) {
      return false;
    }

    if (this.currentState === state && !options?.forceRestart) {
      return true;
    }

    const spec = ANIMATION_SPECS[state];
    const fade = options?.fadeDuration ?? spec.fadeDuration;
    this.onOnceComplete = options?.onComplete ?? null;

    nextAction.enabled = true;
    nextAction.reset();
    nextAction.setLoop(spec.loop, spec.repetitions);
    nextAction.clampWhenFinished = spec.loop === THREE.LoopOnce;
    nextAction.timeScale = spec.timeScale;

    if (this.currentAction && this.currentAction !== nextAction) {
      nextAction.play();
      this.currentAction.crossFadeTo(nextAction, fade, true);
    } else {
      nextAction.fadeIn(fade).play();
    }

    this.currentAction = nextAction;
    this.currentState = state;
    return true;
  }

  public setLookTarget(ndcX: number, ndcY: number): void {
    this.lookTarget.x = THREE.MathUtils.clamp(ndcX, -1, 1);
    this.lookTarget.y = THREE.MathUtils.clamp(ndcY, -1, 1);
  }

  public setLookEnabled(enabled: boolean): void {
    this.lookEnabled = enabled;
  }

  private applyMorphWeights(blinkWeight: number): void {
    if (this.morphBindings.length === 0) return;

    const targets: Record<keyof ExpressionTarget | 'blink', number> = {
      blink: blinkWeight,
      smile: this.exprCurrent.smile,
      surprised: this.exprCurrent.surprised,
      cheekPuff: this.exprCurrent.cheekPuff,
      mouthFunnel: this.exprCurrent.mouthFunnel,
    };

    for (const binding of this.morphBindings) {
      const influences = binding.mesh.morphTargetInfluences;
      if (!influences) continue;
      for (const [key, weight] of Object.entries(targets) as Array<
        [keyof ExpressionTarget | 'blink', number]
      >) {
        for (const alias of MORPH_ALIASES[key]) {
          const idx = binding.indices[alias];
          if (idx !== undefined) {
            influences[idx] = THREE.MathUtils.clamp(weight, 0, 1);
          }
        }
      }
    }
  }

  private advanceIdleGaze(delta: number): { x: number; y: number; tilt: number } {
    this.idleGazePhase += delta / this.idleGazeDuration;
    if (this.idleGazePhase >= 1) {
      this.idleGazePhase = 0;
      this.idleGazeFrom = { ...this.idleGazeTo };
      // Curated gentle Pixar attention points (friendly front, warm table/cake peek, photo glance)
      const seq = [
        { x: 0.0, y: 0.04, tilt: 0.01 },
        { x: 0.24, y: 0.09, tilt: -0.04 },
        { x: -0.04, y: 0.05, tilt: 0.03 },
        { x: -0.22, y: 0.12, tilt: 0.04 },
        { x: 0.08, y: 0.02, tilt: -0.02 },
      ];
      const nextIdx = Math.floor((this.elapsedClock * 0.61 + 1.3) * 1.7) % seq.length;
      this.idleGazeTo = seq[nextIdx];
      this.idleGazeDuration = 3.8 + (nextIdx % 3) * 0.9;
    }
    // Spend first 42% transitioning smoothly via quintic ease, remaining 58% gently resting
    const moveT = quinticEase(Math.min(1, this.idleGazePhase / 0.42));
    return {
      x: THREE.MathUtils.lerp(this.idleGazeFrom.x, this.idleGazeTo.x, moveT),
      y: THREE.MathUtils.lerp(this.idleGazeFrom.y, this.idleGazeTo.y, moveT),
      tilt: THREE.MathUtils.lerp(this.idleGazeFrom.tilt, this.idleGazeTo.tilt, moveT),
    };
  }

  public update(rawDelta: number): void {
    const delta = Math.min(rawDelta, 0.05);
    this.elapsedClock += delta;
    this.mixer.update(delta);

    const stateKey = this.currentState ?? 'idle_breathing';
    const spec = ANIMATION_SPECS[stateKey];

    // 1. Silky-smooth facial expression morph blending
    const exprDamp = 1 - Math.exp(-6.5 * delta);
    this.exprCurrent.smile = THREE.MathUtils.lerp(this.exprCurrent.smile, spec.expression.smile, exprDamp);
    this.exprCurrent.surprised = THREE.MathUtils.lerp(
      this.exprCurrent.surprised,
      spec.expression.surprised,
      exprDamp
    );
    this.exprCurrent.cheekPuff = THREE.MathUtils.lerp(
      this.exprCurrent.cheekPuff,
      spec.expression.cheekPuff,
      exprDamp
    );
    this.exprCurrent.mouthFunnel = THREE.MathUtils.lerp(
      this.exprCurrent.mouthFunnel,
      spec.expression.mouthFunnel,
      exprDamp
    );

    // 2. Natural eyelid blink envelope (fast smooth close, brief hold, feathered open + occasional double-blink)
    let blinkWeight = 0;
    if (this.blinkProgress >= 0) {
      this.blinkProgress += delta / 0.22;
      if (this.blinkProgress >= 1) {
        this.blinkProgress = -1;
        if (this.blinkDoubleQueued) {
          this.blinkDoubleQueued = false;
          this.blinkTimer = 0.14;
        } else {
          this.blinkTimer = 3.1 + Math.random() * 2.6;
          this.blinkDoubleQueued = Math.random() < 0.2;
        }
      } else {
        const p = this.blinkProgress;
        if (p < 0.36) {
          blinkWeight = quinticEase(p / 0.36);
        } else if (p < 0.48) {
          blinkWeight = 1;
        } else {
          blinkWeight = 1 - quinticEase((p - 0.48) / 0.52);
        }
      }
    } else {
      this.blinkTimer -= delta;
      if (this.blinkTimer <= 0) {
        this.blinkProgress = 0;
      }
    }
    this.applyMorphWeights(blinkWeight);

    // 3. Unified, quaternion-safe hierarchical Neck + Head + Shoulder + Eye animation
    const idleMode = stateKey === 'idle_breathing' || stateKey === 'looking_happy';
    const idleSample = this.advanceIdleGaze(delta);
    const hasActiveTarget = Math.hypot(this.lookTarget.x, this.lookTarget.y) > 0.03;

    const allowTrack = this.lookEnabled && spec.allowHeadTracking;
    let desiredX = 0;
    let desiredY = 0;
    let desiredTilt = 0;

    if (allowTrack) {
      if (idleMode && !hasActiveTarget) {
        desiredX = idleSample.x;
        desiredY = idleSample.y;
        desiredTilt = idleSample.tilt;
      } else {
        // Blend subtle organic micro-interest with active target look
        const subtleAmbient = idleMode ? idleSample.x * 0.2 : 0;
        desiredX = THREE.MathUtils.clamp(this.lookTarget.x + subtleAmbient, -1, 1);
        desiredY = THREE.MathUtils.clamp(this.lookTarget.y + (idleMode ? idleSample.y * 0.25 : 0), -1, 1);
        desiredTilt = -desiredX * 0.075;
      }
    }

    // Two-stage hierarchical damping: Head/Eyes lead smoothly, Neck supports calmly (zero snapping)
    const neckDamp = 1 - Math.exp(-3.4 * delta);
    const headDamp = 1 - Math.exp(-4.8 * delta);
    const eyeDamp = 1 - Math.exp(-9.0 * delta);

    const targetNeckYaw = THREE.MathUtils.clamp(desiredX * 0.14, -0.16, 0.16);
    const targetNeckPitch = THREE.MathUtils.clamp(-desiredY * 0.08, -0.10, 0.10);
    const targetNeckRoll = THREE.MathUtils.clamp(desiredTilt * 0.4, -0.05, 0.05);

    this.neckLook.yaw = THREE.MathUtils.lerp(this.neckLook.yaw, targetNeckYaw, neckDamp);
    this.neckLook.pitch = THREE.MathUtils.lerp(this.neckLook.pitch, targetNeckPitch, neckDamp);
    this.neckLook.roll = THREE.MathUtils.lerp(this.neckLook.roll, targetNeckRoll, neckDamp);

    const breathPitch = Math.sin(this.elapsedClock * 1.65) * 0.012;
    const targetHeadYaw = THREE.MathUtils.clamp(desiredX * 0.23, -0.28, 0.28);
    const targetHeadPitch = THREE.MathUtils.clamp(-desiredY * 0.13 + breathPitch, -0.15, 0.14);
    const targetHeadRoll = THREE.MathUtils.clamp(desiredTilt * 0.75, -0.10, 0.10);

    this.headLook.yaw = THREE.MathUtils.lerp(this.headLook.yaw, targetHeadYaw, headDamp);
    this.headLook.pitch = THREE.MathUtils.lerp(this.headLook.pitch, targetHeadPitch, headDamp);
    this.headLook.roll = THREE.MathUtils.lerp(this.headLook.roll, targetHeadRoll, headDamp);

    this.eyeLook.yaw = THREE.MathUtils.lerp(
      this.eyeLook.yaw,
      THREE.MathUtils.clamp(desiredX * 0.095, -0.11, 0.11),
      eyeDamp
    );
    this.eyeLook.pitch = THREE.MathUtils.lerp(
      this.eyeLook.pitch,
      THREE.MathUtils.clamp(-desiredY * 0.065, -0.075, 0.075),
      eyeDamp
    );

    // Apply additive offsets cleanly via quaternion multiplication (preserving clip base motion without gimbal jump)
    if (this.neckBone) {
      this.tmpEuler.set(this.neckLook.pitch, this.neckLook.yaw, this.neckLook.roll, 'YXZ');
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.neckBone.quaternion.multiply(this.tmpQuat);

      // Final hard safety clamp on total Neck Euler angles so neck never twists excessively
      this.neckRestEuler.setFromQuaternion(this.neckBone.quaternion, 'YXZ');
      this.neckRestEuler.x = THREE.MathUtils.clamp(this.neckRestEuler.x, -0.32, 0.34);
      this.neckRestEuler.y = THREE.MathUtils.clamp(this.neckRestEuler.y, -0.36, 0.36);
      this.neckRestEuler.z = THREE.MathUtils.clamp(this.neckRestEuler.z, -0.22, 0.22);
      this.neckBone.quaternion.setFromEuler(this.neckRestEuler);
    }

    if (this.headBone) {
      this.tmpEuler.set(this.headLook.pitch, this.headLook.yaw, this.headLook.roll, 'YXZ');
      this.tmpQuat.setFromEuler(this.tmpEuler);
      this.headBone.quaternion.multiply(this.tmpQuat);

      // Hard anatomical clamp so Head always stays naturally seated atop Neck without weird snapping
      this.headRestEuler.setFromQuaternion(this.headBone.quaternion, 'YXZ');
      this.headRestEuler.x = THREE.MathUtils.clamp(this.headRestEuler.x, -0.38, 0.36);
      this.headRestEuler.y = THREE.MathUtils.clamp(this.headRestEuler.y, -0.52, 0.52);
      this.headRestEuler.z = THREE.MathUtils.clamp(this.headRestEuler.z, -0.28, 0.28);
      this.headBone.quaternion.setFromEuler(this.headRestEuler);
    }

    // Subtle organic breathing & weight shift on Hips, Chest & Shoulders synced smoothly with head
    if (idleMode) {
      const shBreath = Math.sin(this.elapsedClock * 1.65 - 0.35) * 0.018;
      const weightShift = Math.sin(this.elapsedClock * 0.72) * 0.016;
      if (this.hipsBone) {
        this.tmpEuler.set(0, weightShift * 0.55, weightShift, 'YXZ');
        this.tmpQuat.setFromEuler(this.tmpEuler);
        this.hipsBone.quaternion.multiply(this.tmpQuat);
      }
      if (this.chestBone) {
        this.tmpEuler.set(shBreath * 0.55, -weightShift * 0.45, -weightShift * 0.65, 'YXZ');
        this.tmpQuat.setFromEuler(this.tmpEuler);
        this.chestBone.quaternion.multiply(this.tmpQuat);
      }
      if (this.shoulderLBone) {
        this.tmpEuler.set(0, 0, shBreath, 'YXZ');
        this.tmpQuat.setFromEuler(this.tmpEuler);
        this.shoulderLBone.quaternion.multiply(this.tmpQuat);
      }
      if (this.shoulderRBone) {
        this.tmpEuler.set(0, 0, -shBreath, 'YXZ');
        this.tmpQuat.setFromEuler(this.tmpEuler);
        this.shoulderRBone.quaternion.multiply(this.tmpQuat);
      }
    }

    // Symmetrical, jitter-free parallel eye gaze anchored at true eyeball pivot centers
    this.tmpEuler.set(this.eyeLook.pitch, this.eyeLook.yaw, 0, 'YXZ');
    for (const eyeBone of [this.eyeLBone, this.eyeRBone]) {
      if (!eyeBone) continue;
      eyeBone.quaternion.setFromEuler(this.tmpEuler);
    }
  }

  public dispose(): void {
    this.mixer.removeEventListener('finished', this.finishedHandler);
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    this.actions.clear();
    this.onOnceComplete = null;
  }
}
