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
  private handSocketRight: THREE.Object3D | null = null;
  private skeletonBones = 0;
  private hasSkinnedMesh = false;
  private triangleCount = 0;

  private lookEnabled = true;
  private lookTarget = { x: 0, y: 0 };
  private lookCurrent = { x: 0, y: 0 };
  private baseHeadRot = new THREE.Euler();
  private baseNeckRot = new THREE.Euler();
  private headTrackBones = new Set<string>();

  private blinkTimer = 2.4;
  private blinkProgress = -1; // -1 = idle, 0..1 = active blink curve
  private exprCurrent: ExpressionTarget = { smile: 0.25, surprised: 0, cheekPuff: 0, mouthFunnel: 0 };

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
    if (this.headBone) this.baseHeadRot.copy(this.headBone.rotation);
    if (this.neckBone) this.baseNeckRot.copy(this.neckBone.rotation);
  }

  private bindAnimationClips(): void {
    for (const state of CHARACTER_ANIMATION_STATES) {
      const { clip, usedFallback } = resolveClipForState(state, this.rawClips);
      if (!clip) continue;
      for (const track of clip.tracks) {
        const boneName = track.name.split('.')[0];
        if (boneName) this.headTrackBones.add(boneName);
      }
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

  public update(rawDelta: number): void {
    const delta = Math.min(rawDelta, 0.05);
    this.mixer.update(delta);

    // Smooth facial expression blending
    const spec = this.currentState ? ANIMATION_SPECS[this.currentState] : ANIMATION_SPECS.idle_breathing;
    const damp = 1 - Math.exp(-8 * delta);
    this.exprCurrent.smile = THREE.MathUtils.lerp(this.exprCurrent.smile, spec.expression.smile, damp);
    this.exprCurrent.surprised = THREE.MathUtils.lerp(
      this.exprCurrent.surprised,
      spec.expression.surprised,
      damp
    );
    this.exprCurrent.cheekPuff = THREE.MathUtils.lerp(
      this.exprCurrent.cheekPuff,
      spec.expression.cheekPuff,
      damp
    );
    this.exprCurrent.mouthFunnel = THREE.MathUtils.lerp(
      this.exprCurrent.mouthFunnel,
      spec.expression.mouthFunnel,
      damp
    );

    // Natural eye-blink envelope every 2.8–5.2 seconds
    let blinkWeight = 0;
    if (this.blinkProgress >= 0) {
      this.blinkProgress += delta / 0.16;
      if (this.blinkProgress >= 1) {
        this.blinkProgress = -1;
        this.blinkTimer = 2.8 + Math.random() * 2.4;
      } else {
        blinkWeight = Math.sin(this.blinkProgress * Math.PI);
      }
    } else {
      this.blinkTimer -= delta;
      if (this.blinkTimer <= 0) {
        this.blinkProgress = 0;
      }
    }
    this.applyMorphWeights(blinkWeight);

    // Clamped head/neck pointer look-at layered gently over idle/happy/waving clips
    const allowTrack = this.lookEnabled && spec.allowHeadTracking;
    const tx = allowTrack ? this.lookTarget.x : 0;
    const ty = allowTrack ? this.lookTarget.y : 0;
    const headDamp = 1 - Math.exp(-6 * delta);
    this.lookCurrent.x = THREE.MathUtils.lerp(this.lookCurrent.x, tx, headDamp);
    this.lookCurrent.y = THREE.MathUtils.lerp(this.lookCurrent.y, ty, headDamp);

    if (this.neckBone) {
      const baseY = this.headTrackBones.has(this.neckBone.name)
        ? this.neckBone.rotation.y
        : this.baseNeckRot.y;
      const baseX = this.headTrackBones.has(this.neckBone.name)
        ? this.neckBone.rotation.x
        : this.baseNeckRot.x;
      this.neckBone.rotation.y = baseY + this.lookCurrent.x * 0.14;
      this.neckBone.rotation.x = baseX - this.lookCurrent.y * 0.08;
    }
    if (this.headBone) {
      const baseY = this.headTrackBones.has(this.headBone.name)
        ? this.headBone.rotation.y
        : this.baseHeadRot.y;
      const baseX = this.headTrackBones.has(this.headBone.name)
        ? this.headBone.rotation.x
        : this.baseHeadRot.x;
      this.headBone.rotation.y = baseY + this.lookCurrent.x * 0.24;
      this.headBone.rotation.x = baseX - this.lookCurrent.y * 0.14;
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
