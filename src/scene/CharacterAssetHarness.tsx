import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { WebGLErrorBoundary } from '../components/shared/WebGLErrorBoundary';
import { CHARACTER_ASSET_SPEC } from './assets/assetManifest';
import {
  ANIMATION_SPECS,
  CHARACTER_ANIMATION_STATES,
  type CharacterAnimationState,
} from './character/animationStates';
import { BoyCharacter } from './character/BoyCharacter';
import { type CharacterRigReport } from './character/BoyCharacterController';
import {
  LIGHTING_PRESETS,
  LightingPresets,
  type LightingPresetName,
} from './environment/LightingPresets';
import { BirthdayRoom } from './environment/BirthdayRoom';
import { MagicalEnvironment } from './environment/MagicalEnvironment';
import { BalloonsProp } from './props/BalloonsProp';
import { BirthdayCakeProp } from './props/BirthdayCakeProp';
import { CandlesProp } from './props/CandlesProp';
import { ConfettiProp } from './props/ConfettiProp';
import { FloatingPhotoFrames } from './props/FloatingPhotoFrames';
import {
  BuntingGarlandProp,
  GiftBoxProp,
  GoldenLanternProp,
  PartyHatProp,
} from './props/DecorativeProps';

export const CharacterAssetHarness: React.FC = () => {
  const initialAnim = (() => {
    const raw = new URLSearchParams(window.location.search).get('anim');
    return CHARACTER_ANIMATION_STATES.includes(raw as CharacterAnimationState)
      ? (raw as CharacterAnimationState)
      : 'idle_breathing';
  })();

  const [envMode, setEnvMode] = useState<'room' | 'magical'>('room');
  const [lighting, setLighting] = useState<LightingPresetName>('pixarWarmIntro');
  const [animState, setAnimState] = useState<CharacterAnimationState>(initialAnim);
  const [modelUrl, setModelUrl] = useState<string>(CHARACTER_ASSET_SPEC.path);
  const [missingPath, setMissingPath] = useState<string | null>(null);
  const [rigReport, setRigReport] = useState<CharacterRigReport | null>(null);
  const [lastCompleted, setLastCompleted] = useState<string | null>(null);
  const [lookTarget, setLookTarget] = useState({ x: 0, y: 0 });

  // Reusable asset toggles
  const [showCake, setShowCake] = useState(true);
  const [cakeCut, setCakeCut] = useState(false);
  const [litCandles, setLitCandles] = useState([true, true, true, true, true]);
  const [showBalloons, setShowBalloons] = useState(true);
  const [showFrames, setShowFrames] = useState(true);
  const [showConfetti, setShowConfetti] = useState(false);
  const [giftOpened, setGiftOpened] = useState(false);

  useEffect(() => {
    return () => {
      if (modelUrl.startsWith('blob:')) {
        URL.revokeObjectURL(modelUrl);
      }
    };
  }, [modelUrl]);

  const handleLocalGlb = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (modelUrl.startsWith('blob:')) URL.revokeObjectURL(modelUrl);
    setMissingPath(null);
    setRigReport(null);
    setModelUrl(URL.createObjectURL(file));
  };

  const handleRigReport = useCallback((report: CharacterRigReport) => {
    setRigReport(report);
    setMissingPath(null);
  }, []);

  const handleMissing = useCallback((expected: string) => {
    setMissingPath(expected);
    setRigReport(null);
  }, []);

  const handleAnimComplete = useCallback((state: CharacterAnimationState) => {
    setLastCompleted(`${state} completed`);
  }, []);

  const handleSelectVariant = (path: string) => {
    if (modelUrl.startsWith('blob:')) URL.revokeObjectURL(modelUrl);
    setMissingPath(null);
    setRigReport(null);
    setModelUrl(path);
  };

  return (
    <div className="flex h-[100dvh] w-screen flex-col lg:flex-row bg-[#0d071b] text-white overflow-hidden font-poppins">
      {/* 3D Viewport */}
      <div
        className="relative flex-1 h-[52dvh] lg:h-full"
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
          setLookTarget({ x: nx, y: ny });
        }}
      >
        <WebGLErrorBoundary
          fallback={
            <div className="flex h-full items-center justify-center p-6 text-center text-rose-300">
              WebGL context could not initialize in this browser.
            </div>
          }
        >
          <Canvas
            shadows="soft"
            dpr={[1, 1.5]}
            camera={{ position: [0, 1.8, 5.4], fov: 42 }}
            gl={{
              antialias: true,
              powerPreference: 'high-performance',
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.05,
            }}
          >
            <LightingPresets preset={lighting} shadows shadowMapSize={1024} />

            <Suspense fallback={null}>
              {envMode === 'room' ? <BirthdayRoom /> : <MagicalEnvironment />}

              <BoyCharacter
                modelUrl={modelUrl}
                animationState={animState}
                position={[0, 0, 0.35]}
                lookTarget={lookTarget}
                onRigReport={handleRigReport}
                onMissingAsset={handleMissing}
                onAnimationComplete={handleAnimComplete}
              />

              {showBalloons && <BalloonsProp />}

              {showCake && (
                <BirthdayCakeProp
                  position={[1.55, 0.76, -0.4]}
                  scale={0.46}
                  cakeCut={cakeCut}
                  onClick={() => setCakeCut((v) => !v)}
                >
                  <CandlesProp
                    litStates={litCandles}
                    onBlowCandle={(idx) =>
                      setLitCandles((prev) => prev.map((v, i) => (i === idx ? false : v)))
                    }
                  />
                </BirthdayCakeProp>
              )}

              {showFrames && <FloatingPhotoFrames />}

              <GoldenLanternProp position={[-1.45, 0, 0.65]} scale={0.95} />
              <GiftBoxProp
                position={[-2.1, 0, -0.45]}
                rotation={[0, 0.4, 0]}
                opened={giftOpened}
                onClick={() => setGiftOpened((v) => !v)}
              />
              <PartyHatProp position={[-1.1, 0, -0.85]} scale={0.8} />
              <BuntingGarlandProp position={[0, 3.0, -3.2]} scale={1.1} />

              <ConfettiProp active={showConfetti} count={140} />
            </Suspense>

            <OrbitControls
              target={[0, 0.85, 0]}
              enableDamping
              dampingFactor={0.08}
              minDistance={2.2}
              maxDistance={10}
              maxPolarAngle={Math.PI / 2 - 0.03}
            />
          </Canvas>
        </WebGLErrorBoundary>

        {/* Top-left Status Badge */}
        <div className="pointer-events-none absolute left-4 top-4 rounded-xl bg-slate-950/80 px-4 py-2.5 text-xs border border-white/15 backdrop-blur-md">
          <p className="font-semibold text-amber-300">Swapnil 3D Asset &amp; Character Harness</p>
          <p className="text-slate-300 mt-0.5">
            {missingPath
              ? `Awaiting external character GLB: ${missingPath}`
              : rigReport
                ? `Loaded: ${rigReport.boneCount} bones • ${rigReport.foundClips.length}/12 clips • ${rigReport.triangleCount.toLocaleString()} tris`
                : 'Checking character asset...'}
          </p>
        </div>
      </div>

      {/* Control Sidebar */}
      <aside className="h-[48dvh] lg:h-full w-full lg:w-[390px] overflow-y-auto border-t lg:border-t-0 lg:border-l border-white/15 bg-slate-950/95 p-4 space-y-5 text-xs">
        {/* Missing Asset / Rig Diagnostic Card */}
        <section className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-amber-200">1. Character Asset (.glb)</h2>
            <label className="cursor-pointer rounded-md bg-amber-400 px-2.5 py-1 font-semibold text-slate-950 hover:bg-amber-300">
              Load Local .glb
              <input type="file" accept=".glb,.gltf" onChange={handleLocalGlb} className="hidden" />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {[
              { label: 'Hero Hoodie', path: CHARACTER_ASSET_SPEC.variants.boy },
              { label: 'Lantern Coat', path: CHARACTER_ASSET_SPEC.variants.lantern },
              { label: 'Festive Vest', path: CHARACTER_ASSET_SPEC.variants.festive },
            ].map((v) => (
              <button
                key={v.path}
                type="button"
                onClick={() => handleSelectVariant(v.path)}
                className={`rounded-lg px-2 py-1.5 text-[11px] border transition ${
                  modelUrl === v.path
                    ? 'bg-amber-400 text-slate-950 border-amber-200 font-semibold'
                    : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>

          {missingPath && (
            <p className="text-amber-100/90 leading-relaxed">
              Missing required rigged character at <code>{missingPath}</code>. No primitive geometric substitute is shown. Place <code>swapnil-boy.glb</code> in <code>public/models/character/</code> or load a local <code>.glb</code> above.
            </p>
          )}

          {rigReport && (
            <div className="space-y-1 text-slate-200">
              <p>Skeleton: {rigReport.hasSkeleton ? `Yes (${rigReport.boneCount} bones)` : 'No skeleton found'}</p>
              <p>Exact clips: {rigReport.foundClips.length}/12 • Missing: {rigReport.missingClips.length}</p>
              <p>Morph targets: {rigReport.foundMorphTargets.length > 0 ? rigReport.foundMorphTargets.join(', ') : 'None'}</p>
            </div>
          )}
        </section>

        {/* 12 Character Animation State Buttons */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-sky-300">2. Character Animations (12)</h2>
            {lastCompleted && <span className="text-[11px] text-emerald-300">{lastCompleted}</span>}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {CHARACTER_ANIMATION_STATES.map((stateKey) => {
              const active = animState === stateKey;
              return (
                <button
                  key={stateKey}
                  type="button"
                  onClick={() => {
                    setLastCompleted(null);
                    setAnimState(stateKey);
                  }}
                  className={`rounded-lg px-2.5 py-1.5 text-left transition border ${
                    active
                      ? 'bg-sky-500 text-slate-950 border-sky-300 font-semibold'
                      : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
                  }`}
                >
                  {ANIMATION_SPECS[stateKey].label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Environment & Lighting */}
        <section className="space-y-2">
          <h2 className="font-semibold text-pink-300">3. Environment &amp; Lighting Presets</h2>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setEnvMode('room')}
              className={`rounded-lg py-1.5 border ${envMode === 'room' ? 'bg-pink-500 border-pink-300 font-semibold' : 'bg-white/5 border-white/10'}`}
            >
              Birthday Room
            </button>
            <button
              type="button"
              onClick={() => setEnvMode('magical')}
              className={`rounded-lg py-1.5 border ${envMode === 'magical' ? 'bg-pink-500 border-pink-300 font-semibold' : 'bg-white/5 border-white/10'}`}
            >
              Magical Twilight
            </button>
          </div>
          <select
            value={lighting}
            onChange={(e) => setLighting(e.target.value as LightingPresetName)}
            className="w-full rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 text-slate-100"
          >
            {(Object.keys(LIGHTING_PRESETS) as LightingPresetName[]).map((key) => (
              <option key={key} value={key}>
                {LIGHTING_PRESETS[key].label}
              </option>
            ))}
          </select>
        </section>

        {/* Interactive Reusable Props */}
        <section className="space-y-2">
          <h2 className="font-semibold text-emerald-300">4. Reusable Celebration Props</h2>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setCakeCut((v) => !v)}
              className="rounded-lg bg-white/5 border border-white/10 py-1.5 hover:bg-white/10"
            >
              {cakeCut ? 'Reset Cake Slice' : 'Cut Cake Slice'}
            </button>
            <button
              type="button"
              onClick={() => setLitCandles((prev) => (prev.some(Boolean) ? [false, false, false, false, false] : [true, true, true, true, true]))}
              className="rounded-lg bg-white/5 border border-white/10 py-1.5 hover:bg-white/10"
            >
              {litCandles.some(Boolean) ? 'Blow Out Candles' : 'Relight Candles'}
            </button>
            <button
              type="button"
              onClick={() => setGiftOpened((v) => !v)}
              className="rounded-lg bg-white/5 border border-white/10 py-1.5 hover:bg-white/10"
            >
              {giftOpened ? 'Close Gift Lid' : 'Open Gift Box'}
            </button>
            <button
              type="button"
              onClick={() => setShowConfetti((v) => !v)}
              className="rounded-lg bg-white/5 border border-white/10 py-1.5 hover:bg-white/10"
            >
              {showConfetti ? 'Hide Confetti' : 'Launch Confetti'}
            </button>
            <button
              type="button"
              onClick={() => setShowBalloons((v) => !v)}
              className="rounded-lg bg-white/5 border border-white/10 py-1.5 hover:bg-white/10"
            >
              {showBalloons ? 'Hide Balloons' : 'Show Balloons'}
            </button>
            <button
              type="button"
              onClick={() => setShowFrames((v) => !v)}
              className="rounded-lg bg-white/5 border border-white/10 py-1.5 hover:bg-white/10"
            >
              {showFrames ? 'Hide Photo Frames' : 'Show Photo Frames'}
            </button>
            <button
              type="button"
              onClick={() => setShowCake((v) => !v)}
              className="col-span-2 rounded-lg bg-white/5 border border-white/10 py-1.5 hover:bg-white/10"
            >
              {showCake ? 'Hide Cake & Candles' : 'Show Cake & Candles'}
            </button>
          </div>
        </section>
      </aside>
    </div>
  );
};

export default CharacterAssetHarness;
