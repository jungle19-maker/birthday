import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CHARACTER_ASSET_SPEC, TEXTURE_ASSETS } from '../assets/assetManifest';
import { preloadOptimizedGLTF, useOptimizedGLTF } from '../assets/configureLoaders';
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
  const gltf = useOptimizedGLTF(url);
  const contactGlowTex = useTexture(TEXTURE_ASSETS.particleGlow);

  const contactShadowMat = useMemo(() => {
    return new THREE.MeshBasicMaterial({
      map: contactGlowTex,
      color: '#040510',
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
  }, [contactGlowTex]);

  useEffect(() => () => contactShadowMat.dispose(), [contactShadowMat]);

  const { clonedScene, disposableMats } = useMemo(() => {
    const cloned = cloneSkinned(gltf.scene);
    const mats: THREE.Material[] = [];
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const noCast =
          mesh.name === 'Glasses_Lenses_Mesh' ||
          mesh.name === 'Cornea_Mesh' ||
          mesh.name === 'Eyes_Mesh' ||
          mesh.name === 'Eyes_Iris_Mesh' ||
          mesh.name === 'Eyes_Pupil_Mesh' ||
          mesh.name === 'Eyelashes_Mesh';
        mesh.castShadow = castShadow && !noCast;
        mesh.receiveShadow = !noCast;

        const mat = mesh.material;
        if (mat instanceof THREE.MeshStandardMaterial) {
          const phys = new THREE.MeshPhysicalMaterial();
          THREE.MeshStandardMaterial.prototype.copy.call(phys, mat);
          if (mesh.name.includes('Hoodie') || mesh.name.includes('Pants')) {
            phys.sheen = 0.50;
            phys.sheenRoughness = 0.68;
            phys.sheenColor = new THREE.Color('#ffffff');
            phys.envMapIntensity = 0.85;
          } else if (mesh.name.includes('Head') || mesh.name.includes('Hands') || mesh.name.includes('Neck') || mesh.name === 'Eyelids_Mesh') {
            phys.sheen = 0.36;
            phys.sheenRoughness = 0.52;
            phys.sheenColor = new THREE.Color('#ff9675');
            phys.clearcoat = 0.06;
            phys.clearcoatRoughness = 0.65;
            phys.envMapIntensity = 0.92;
          } else if (mesh.name === 'Hair_Mesh') {
            phys.sheen = 0.48;
            phys.sheenRoughness = 0.36;
            phys.sheenColor = new THREE.Color('#9c6644');
            phys.clearcoat = 0.14;
            phys.clearcoatRoughness = 0.42;
            phys.roughness = 0.38;
            phys.envMapIntensity = 1.05;
          } else if (mesh.name === 'Eyes_Mesh') {
            phys.roughness = 0.18;
            phys.clearcoat = 0.45;
            phys.clearcoatRoughness = 0.10;
            phys.envMapIntensity = 1.05;
          } else if (mesh.name === 'Eyes_Iris_Mesh') {
            phys.roughness = 0.12;
            phys.sheen = 0.30;
            phys.sheenColor = new THREE.Color('#d97706');
            phys.emissive = new THREE.Color('#221107');
            phys.emissiveIntensity = 0.14;
            phys.envMapIntensity = 1.4;
          } else if (mesh.name === 'Eyes_Pupil_Mesh') {
            phys.roughness = 0.04;
            phys.clearcoat = 0.85;
            phys.envMapIntensity = 1.1;
          } else if (mesh.name.includes('Sneakers')) {
            phys.roughness = mesh.name.includes('Sole') ? 0.32 : 0.44;
            phys.clearcoat = 0.18;
            phys.clearcoatRoughness = 0.35;
            phys.envMapIntensity = 1.0;
          }
          phys.needsUpdate = true;
          mesh.material = phys;
          mats.push(phys);
        }
      }
    });
    return { clonedScene: cloned, disposableMats: mats };
  }, [gltf.scene, castShadow]);

  useEffect(() => {
    return () => {
      disposableMats.forEach((m) => m.dispose());
    };
  }, [disposableMats]);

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
    <group position={position} rotation={rotation} scale={scale}>
      <primitive object={clonedScene} />
      {/* Soft feathered ground Contact Shadow anchoring feet to any rug/wood/dais surface */}
      <mesh position={[0, 0.006, 0.02]} rotation={[-Math.PI / 2, 0, 0]} material={contactShadowMat}>
        <planeGeometry args={[0.56, 0.44]} />
      </mesh>
    </group>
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
preloadOptimizedGLTF(CHARACTER_ASSET_SPEC.path);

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

    const ctrl = new AbortController();
    setAvailability('checking');
    fetch(modelUrl, { method: 'HEAD', signal: ctrl.signal })
      .then((res) => {
        if (!active) return;
        const contentType = res.headers.get('content-type') || '';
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
      .catch((err) => {
        if (!active || err?.name === 'AbortError') return;
        setAvailability('missing');
        onMissingAsset?.(modelUrl);
      });

    return () => {
      active = false;
      ctrl.abort();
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
