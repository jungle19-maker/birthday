import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CHARACTER_ASSET_SPEC, DRACO_DECODER_PATH } from '../assets/assetManifest';
import { type CharacterAnimationState } from './animationStates';
import { BoyCharacterController, type CharacterRigReport } from './BoyCharacterController';

export interface BoyCharacterProps {
  modelUrl?: string;
  animationState?: CharacterAnimationState;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  lookTarget?: { x: number; y: number };
  castShadow?: boolean;
  onAnimationComplete?: (state: CharacterAnimationState) => void;
  onRigReport?: (report: CharacterRigReport) => void;
  onMissingAsset?: (expectedPath: string) => void;
}

/**
 * Subtle stage spot marker shown only when the external swapnil-boy.glb asset is absent.
 * Never substitutes a primitive geometric character.
 */
function MissingCharacterSpotMarker({
  position = [0, 0, 0],
}: {
  position?: [number, number, number];
}) {
  const ringRef = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (ringRef.current) {
      ringRef.current.rotation.z = state.clock.elapsedTime * 0.35;
    }
  });
  return (
    <group position={position} name="MissingCharacterSpotMarker">
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[0.38, 0.44, 36]} />
        <meshBasicMaterial color="#fbbf24" transparent opacity={0.75} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function LoadedBoyModel({
  url,
  animationState = 'idle_breathing',
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  lookTarget,
  castShadow = true,
  onAnimationComplete,
  onRigReport,
}: Required<Pick<BoyCharacterProps, 'animationState' | 'position' | 'rotation' | 'scale' | 'castShadow'>> & {
  url: string;
  lookTarget?: { x: number; y: number };
  onAnimationComplete?: (state: CharacterAnimationState) => void;
  onRigReport?: (report: CharacterRigReport) => void;
}) {
  const gltf = useGLTF(url, DRACO_DECODER_PATH);

  const clonedScene = useMemo(() => {
    const cloned = cloneSkinned(gltf.scene);
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = castShadow;
        mesh.receiveShadow = true;
      }
    });
    return cloned;
  }, [gltf.scene, castShadow]);

  const controller = useMemo(
    () => new BoyCharacterController(clonedScene, gltf.animations ?? []),
    [clonedScene, gltf.animations]
  );

  useEffect(() => {
    const report = controller.validateRig();
    onRigReport?.(report);
    return () => {
      controller.dispose();
    };
  }, [controller, onRigReport]);

  useEffect(() => {
    controller.play(animationState, {
      onComplete: () => onAnimationComplete?.(animationState),
    });
  }, [controller, animationState, onAnimationComplete]);

  useFrame((_, delta) => {
    if (lookTarget) {
      controller.setLookTarget(lookTarget.x, lookTarget.y);
    }
    controller.update(delta);
  });

  return (
    <primitive
      object={clonedScene}
      position={position}
      rotation={rotation}
      scale={scale}
    />
  );
}

class CharacterModelErrorBoundary extends React.Component<
  { fallback: React.ReactNode; onError?: () => void; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onError?.();
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

const KNOWN_READY_CHARACTER_URLS = new Set<string>([CHARACTER_ASSET_SPEC.path]);

// Preload primary character GLB so Intro & Story render immediately
useGLTF.preload(CHARACTER_ASSET_SPEC.path, DRACO_DECODER_PATH);

export const BoyCharacter: React.FC<BoyCharacterProps> = ({
  modelUrl = CHARACTER_ASSET_SPEC.path,
  animationState = 'idle_breathing',
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  lookTarget,
  castShadow = true,
  onAnimationComplete,
  onRigReport,
  onMissingAsset,
}) => {
  const [availability, setAvailability] = useState<'checking' | 'available' | 'missing'>(() =>
    modelUrl.startsWith('blob:') || KNOWN_READY_CHARACTER_URLS.has(modelUrl) ? 'available' : 'checking'
  );

  useEffect(() => {
    let active = true;
    if (modelUrl.startsWith('blob:') || KNOWN_READY_CHARACTER_URLS.has(modelUrl)) {
      setAvailability('available');
      return () => {
        active = false;
      };
    }

    setAvailability('checking');
    fetch(modelUrl, { method: 'HEAD' })
      .then((res) => {
        if (!active) return;
        const contentType = res.headers.get('content-type') || '';
        // Vite dev server returns 200 text/html SPA fallback for missing files under /public!
        const isGlb =
          res.ok &&
          !contentType.includes('text/html') &&
          Number(res.headers.get('content-length') || '1') > 16;
        if (isGlb) {
          setAvailability('available');
        } else {
          setAvailability('missing');
          onMissingAsset?.(modelUrl);
        }
      })
      .catch(() => {
        if (!active) return;
        setAvailability('missing');
        onMissingAsset?.(modelUrl);
      });

    return () => {
      active = false;
    };
  }, [modelUrl, onMissingAsset]);

  if (availability !== 'available') {
    return <MissingCharacterSpotMarker position={position} />;
  }

  return (
    <CharacterModelErrorBoundary
      fallback={<MissingCharacterSpotMarker position={position} />}
      onError={() => {
        setAvailability('missing');
        onMissingAsset?.(modelUrl);
      }}
    >
      <Suspense fallback={<MissingCharacterSpotMarker position={position} />}>
        <LoadedBoyModel
          url={modelUrl}
          animationState={animationState}
          position={position}
          rotation={rotation}
          scale={scale}
          lookTarget={lookTarget}
          castShadow={castShadow}
          onAnimationComplete={onAnimationComplete}
          onRigReport={onRigReport}
        />
      </Suspense>
    </CharacterModelErrorBoundary>
  );
};
