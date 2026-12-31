import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { WebGLErrorBoundary } from '../../components/shared/WebGLErrorBoundary';
import { BoyCharacter } from '../character/BoyCharacter';
import { type CharacterAnimationState } from '../character/animationStates';
import { type FloatingPhotoFrameItem } from '../props/FloatingPhotoFrames';
import { Scene1Adventure } from './Scene1Adventure';
import { Scene2PlayfulRun } from './Scene2PlayfulRun';
import { Scene2Memories } from './Scene2Memories';
import { Scene3BirthdayCake } from './Scene3BirthdayCake';
import { Scene4DanceParty } from './Scene4DanceParty';
import { Scene6StarlightBridge } from './Scene6StarlightBridge';
import { Scene5FinalSurprise } from './Scene5FinalSurprise';
import { StoryLightingRig } from './StoryLightingRig';
import { evaluateStoryFrame, STORY_SCENES, type StorySceneId } from './storyTimeline';

function IndividualSceneStage({
  sceneId,
  isPortrait,
  cakeCut,
  candlesLit,
  overrideAnim,
  onSelectPhoto,
  onBlowCandle,
  onCutCake,
}: {
  sceneId: StorySceneId;
  isPortrait: boolean;
  cakeCut: boolean;
  candlesLit: boolean[];
  overrideAnim: CharacterAnimationState | null;
  onSelectPhoto: (item: FloatingPhotoFrameItem) => void;
  onBlowCandle: (idx: number) => void;
  onCutCake: () => void;
}) {
  const { camera } = useThree();
  const meta = STORY_SCENES.find((s) => s.id === sceneId) ?? STORY_SCENES[0];
  const progressRef = useRef(meta.previewProgress);
  progressRef.current = meta.previewProgress;

  const evaluated = evaluateStoryFrame(meta.previewProgress, isPortrait);
  const charRef = useRef<THREE.Group>(null);
  const lookTarget = useRef({ x: 0, y: 0 });
  const prevSceneRef = useRef<StorySceneId>(sceneId);

  useEffect(() => {
    if (prevSceneRef.current !== sceneId) {
      prevSceneRef.current = sceneId;
      camera.position.copy(evaluated.camPos);
      camera.lookAt(evaluated.camLookAt);
    }
  }, [sceneId, camera, evaluated.camPos, evaluated.camLookAt]);

  useFrame((state, delta) => {
    const damp = 1 - Math.exp(-5 * Math.min(delta, 0.05));
    let targetPos = evaluated.camPos;

    if (sceneId === 5) {
      const orbit = state.clock.elapsedTime * 0.45;
      const radius = isPortrait ? 5.2 : 3.6;
      targetPos = new THREE.Vector3(
        Math.sin(orbit) * radius,
        isPortrait ? 1.75 : 1.5,
        2.5 + Math.cos(orbit) * radius
      );
    }

    camera.position.lerp(targetPos, damp);
    camera.lookAt(evaluated.camLookAt);
    const pCam = camera as THREE.PerspectiveCamera;
    if (pCam.isPerspectiveCamera && Math.abs(pCam.fov - evaluated.fov) > 0.05) {
      pCam.fov = THREE.MathUtils.lerp(pCam.fov, evaluated.fov, damp);
      pCam.updateProjectionMatrix();
    }

    if (charRef.current) {
      charRef.current.position.copy(evaluated.charPos);
      charRef.current.rotation.y = evaluated.charRotY;
    }
  });

  const activeAnim = overrideAnim ?? evaluated.animation;

  return (
    <>
      <StoryLightingRig progressRef={progressRef} shadows shadowMapSize={1024} />

      <Suspense fallback={null}>
        <group ref={charRef} position={evaluated.charPos.toArray()} rotation={[0, evaluated.charRotY, 0]}>
          <BoyCharacter animationState={activeAnim} lookTarget={lookTarget.current} />
        </group>

        {sceneId === 1 && <Scene1Adventure />}
        {sceneId === 2 && <Scene2PlayfulRun />}
        {sceneId === 3 && <Scene2Memories isPortrait={isPortrait} onSelectPhoto={onSelectPhoto} />}
        {sceneId === 4 && (
          <Scene3BirthdayCake
            cakeReveal={1}
            litStates={candlesLit}
            cakeCut={cakeCut}
            onBlowCandle={onBlowCandle}
            onCutCake={onCutCake}
          />
        )}
        {sceneId === 5 && <Scene4DanceParty confettiActive />}
        {sceneId === 6 && <Scene6StarlightBridge />}
        {sceneId === 7 && <Scene5FinalSurprise confettiActive />}
      </Suspense>
    </>
  );
}

export const StorySceneTestHarness: React.FC = () => {
  const initialScene = (() => {
    const raw = Number(new URLSearchParams(window.location.search).get('scene'));
    return raw >= 1 && raw <= 7 ? (raw as StorySceneId) : 1;
  })();

  const [sceneId, setSceneId] = useState<StorySceneId>(initialScene);
  const [isPortrait, setIsPortrait] = useState(
    () => window.innerWidth / Math.max(1, window.innerHeight) < 0.95
  );
  const [candlesLit, setCandlesLit] = useState<boolean[]>([true, true, true, true, true]);
  const [cakeCut, setCakeCut] = useState(false);
  const [overrideAnim, setOverrideAnim] = useState<CharacterAnimationState | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<FloatingPhotoFrameItem | null>(null);

  useEffect(() => {
    const onResize = () => setIsPortrait(window.innerWidth / Math.max(1, window.innerHeight) < 0.95);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const meta = STORY_SCENES.find((s) => s.id === sceneId) ?? STORY_SCENES[0];

  return (
    <div className="relative h-[100dvh] w-full bg-[#090d26] text-white overflow-hidden font-poppins">
      <WebGLErrorBoundary
        fallback={<div className="flex h-full items-center justify-center">WebGL unavailable</div>}
      >
        <Canvas
          shadows="soft"
          dpr={[1, 1.5]}
          camera={{ position: [1.35, 1.55, -20.2], fov: 40 }}
          gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
        >
          <IndividualSceneStage
            sceneId={sceneId}
            isPortrait={isPortrait}
            cakeCut={cakeCut}
            candlesLit={candlesLit}
            overrideAnim={overrideAnim}
            onSelectPhoto={setSelectedPhoto}
            onBlowCandle={(idx) => setCandlesLit((prev) => prev.map((v, i) => (i === idx ? false : v)))}
            onCutCake={() => {
              setCakeCut(true);
              setOverrideAnim('cake_cutting');
            }}
          />
        </Canvas>
      </WebGLErrorBoundary>

      {/* Scene Switcher & Per-Scene Interactive Test Bar */}
      <div className="fixed top-3 left-3 right-3 z-30 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-950/80 p-3 border border-white/15 backdrop-blur-md text-xs">
        <div>
          <p className="font-baloo text-amber-300 font-bold tracking-wider">{meta.tag}</p>
          <p className="text-slate-200">{meta.title}</p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {STORY_SCENES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setSceneId(s.id);
                setOverrideAnim(null);
                setSelectedPhoto(null);
              }}
              className={`rounded-lg px-2.5 py-1 border transition ${
                sceneId === s.id
                  ? 'bg-amber-400 text-slate-950 border-amber-200 font-semibold'
                  : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/15'
              }`}
            >
              Scene {s.id}
            </button>
          ))}
        </div>

        {sceneId === 4 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                setCandlesLit([false, false, false, false, false]);
                setOverrideAnim('blowing_candles');
              }}
              className="rounded-lg bg-sky-500 px-3 py-1 font-semibold text-slate-950"
            >
              Blow Candles (Smoke)
            </button>
            <button
              type="button"
              onClick={() => {
                setCakeCut((c) => !c);
                setOverrideAnim('cake_cutting');
              }}
              className="rounded-lg bg-pink-500 px-3 py-1 font-semibold text-white"
            >
              {cakeCut ? 'Reset Cake' : 'CUT THE CAKE'}
            </button>
            <button
              type="button"
              onClick={() => {
                setCandlesLit([true, true, true, true, true]);
                setCakeCut(false);
                setOverrideAnim('looking_happy');
              }}
              className="rounded-lg bg-white/10 px-3 py-1 text-slate-200"
            >
              Relight
            </button>
          </div>
        )}
      </div>

      {sceneId === 7 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-10 z-20 px-4 text-center">
          <h1 className="font-fredoka text-3xl sm:text-5xl font-bold drop-shadow-lg">
            <span className="rainbow-text">HAPPY BIRTHDAY SWAP</span>{' '}
            <span aria-hidden="true">❤️</span>
            <span className="rainbow-text">!</span>
          </h1>
          <p className="mt-2 mx-auto max-w-xl text-xs sm:text-sm text-amber-100/90">
            Wishing you a 3 January filled with joy, bright dreams, and memories that shine forever.
          </p>
        </div>
      )}

      {selectedPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setSelectedPhoto(null)}
        >
          <div className="max-w-md rounded-2xl bg-slate-900 p-4 border border-white/20" onClick={(e) => e.stopPropagation()}>
            <img
              src={selectedPhoto.fullSrc ?? selectedPhoto.photoSrc}
              alt={selectedPhoto.title ?? 'Memory'}
              className="max-h-[60vh] w-full rounded-xl object-contain"
            />
            <p className="mt-2 font-semibold text-amber-200">{selectedPhoto.title}</p>
            <p className="text-xs text-slate-300">{selectedPhoto.caption}</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default StorySceneTestHarness;
