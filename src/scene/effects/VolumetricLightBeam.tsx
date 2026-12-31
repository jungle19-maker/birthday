import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export interface VolumetricLightBeamProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
  topRadius?: number;
  bottomRadius?: number;
  height?: number;
  color?: string;
  opacity?: number;
  reducedMotion?: boolean;
  isLowPower?: boolean;
}

const BEAM_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const BEAM_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    // Smooth vertical fade: completely dissolves before hitting floor (vUv.y = 0) & blends near apex (vUv.y = 1)
    float bottomFade = smoothstep(0.02, 0.42, vUv.y);
    float topFade = smoothstep(1.0, 0.72, vUv.y);
    float vertical = bottomFade * topFade * (0.45 + 0.55 * vUv.y);

    // Smooth view-space fresnel rim fade so cone silhouette edges are completely seamless
    float ndotv = abs(dot(normalize(vNormalView), normalize(vViewPos)));
    float rimFade = pow(ndotv, 2.35);

    float alpha = vertical * rimFade * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

/**
 * Lightweight GPU-feathered volumetric light shaft with seamless edge & floor falloff.
 */
export const VolumetricLightBeam: React.FC<VolumetricLightBeamProps> = ({
  position = [0, 2.2, 0],
  rotation = [0, 0, 0],
  topRadius = 0.22,
  bottomRadius = 1.45,
  height = 4.2,
  color = '#fde68a',
  opacity = 0.085,
  reducedMotion = false,
  isLowPower = false,
}) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const shaderArgs = useMemo(
    () => ({
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uOpacity: { value: opacity },
      },
      vertexShader: BEAM_VERTEX_SHADER,
      fragmentShader: BEAM_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
    [color, opacity]
  );

  useEffect(() => {
    return () => {
      matRef.current?.dispose();
    };
  }, []);

  useFrame((state) => {
    if (reducedMotion || !matRef.current) return;
    matRef.current.uniforms.uOpacity.value =
      opacity * (0.88 + Math.sin(state.clock.elapsedTime * 1.35) * 0.12);
  });

  if (isLowPower) {
    return null;
  }

  return (
    <mesh position={position} rotation={rotation}>
      <cylinderGeometry args={[topRadius, bottomRadius, height, 24, 1, true]} />
      <shaderMaterial ref={matRef} args={[shaderArgs]} />
    </mesh>
  );
};
