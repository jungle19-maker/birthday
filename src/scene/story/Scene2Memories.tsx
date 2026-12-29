import React, { useMemo } from 'react';
import { CURATED_PHOTOS } from '../../data/celebrationData';
import { FloatingPhotoFrames, type FloatingPhotoFrameItem } from '../props/FloatingPhotoFrames';
import { BalloonsProp } from '../props/BalloonsProp';
import { GoldenLanternProp } from '../props/DecorativeProps';

const MEMORY_IDS = [
  'photo-009',
  'photo-012',
  'photo-013',
  'photo-023',
  'photo-040',
  'photo-053',
  'photo-066',
  'photo-072',
];

const CORRIDOR_SLOTS: Array<{
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
}> = [
  { position: [-1.75, 1.55, -12.2], rotation: [0.02, 0.34, -0.02], scale: 0.72 },
  { position: [1.75, 1.62, -11.6], rotation: [0.02, -0.34, 0.02], scale: 0.72 },
  { position: [-0.95, 2.08, -10.8], rotation: [0.04, 0.18, 0.01], scale: 0.66 },
  { position: [0.98, 2.06, -10.2], rotation: [0.04, -0.18, -0.01], scale: 0.66 },
  { position: [-1.68, 1.48, -9.2], rotation: [0.02, 0.36, -0.02], scale: 0.72 },
  { position: [1.68, 1.56, -8.6], rotation: [0.02, -0.36, 0.02], scale: 0.72 },
  { position: [-1.35, 1.85, -7.8], rotation: [0.04, 0.28, 0], scale: 0.68 },
  { position: [1.38, 1.82, -7.5], rotation: [0.04, -0.28, 0], scale: 0.68 },
];

const SCENE2_BALLOONS = [
  { position: [-2.15, 2.45, -11.5] as [number, number, number], color: '#c084fc', scale: 0.76, phase: 0.7 },
  { position: [2.15, 2.4, -10.2] as [number, number, number], color: '#fb7185', scale: 0.78, phase: 1.9 },
];

export const Scene2Memories: React.FC<{
  reducedMotion?: boolean;
  isPortrait?: boolean;
  onSelectPhoto?: (item: FloatingPhotoFrameItem) => void;
}> = ({ reducedMotion = false, isPortrait = false, onSelectPhoto }) => {
  const frameItems = useMemo<FloatingPhotoFrameItem[]>(() => {
    const selected = MEMORY_IDS.map((id) => CURATED_PHOTOS.find((p) => p.id === id)).filter(
      (p): p is NonNullable<typeof p> => Boolean(p)
    );
    const list = selected.length >= 6 ? selected : CURATED_PHOTOS.slice(0, 8);
    const xTighten = isPortrait ? 0.68 : 1.0;

    return CORRIDOR_SLOTS.map((slot, idx) => {
      const photo = list[idx % list.length];
      return {
        id: photo.id,
        photoSrc: photo.thumbSrc,
        fullSrc: photo.src,
        title: photo.title,
        caption: photo.caption,
        dateLabel: photo.dateLabel,
        position: [slot.position[0] * xTighten, slot.position[1], slot.position[2]],
        rotation: slot.rotation,
        scale: isPortrait ? slot.scale * 0.86 : slot.scale,
      };
    });
  }, [isPortrait]);

  return (
    <group name="Scene2MemoriesGroup">
      {/* Memory corridor floor runner */}
      <mesh position={[0, 0.008, -9.8]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5.5, 11]} />
        <meshStandardMaterial color="#1e103c" roughness={0.85} />
      </mesh>

      <FloatingPhotoFrames
        items={frameItems}
        reducedMotion={reducedMotion}
        gentleRotate
        onSelectPhoto={onSelectPhoto}
      />

      <GoldenLanternProp position={[-1.15, 0, -10.6]} scale={0.85} />
      <GoldenLanternProp position={[1.15, 0, -9.2]} scale={0.85} />
      <BalloonsProp items={SCENE2_BALLOONS} reducedMotion={reducedMotion} />
    </group>
  );
};
