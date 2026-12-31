import React, { useEffect, useState } from 'react';
import { loadingTracker, type LoadingSnapshot } from '../scene/assets/configureLoaders';

export interface LoadingScreenProps {
  ready?: boolean;
  label?: string;
}

/**
 * Lightweight progressive 3D asset loading indicator synced to THREE.DefaultLoadingManager.
 * Remains non-blocking once ready and adds zero external assets.
 */
export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  ready = false,
  label = '3 JANUARY • LOADING 3D MAGIC',
}) => {
  const [snap, setSnap] = useState<LoadingSnapshot>(() => loadingTracker.getSnapshot());
  const [dismissed, setDismissed] = useState(ready);

  useEffect(() => {
    return loadingTracker.subscribe(setSnap);
  }, []);

  useEffect(() => {
    if (!ready) {
      setDismissed(false);
      return;
    }
    const id = window.setTimeout(() => setDismissed(true), 260);
    return () => window.clearTimeout(id);
  }, [ready]);

  if (dismissed) return null;

  const pct = ready ? 100 : Math.max(8, snap.progress);

  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center px-4 transition-opacity duration-300 ${
        ready ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <div className="flex w-full max-w-xs flex-col items-center gap-1.5 rounded-2xl border border-amber-300/30 bg-[#120826]/85 px-4 py-2.5 text-center backdrop-blur-md shadow-xl">
        <div className="flex w-full items-center justify-between text-[10px] sm:text-[11px] font-baloo font-bold tracking-[0.18em] text-amber-200">
          <span>{label}</span>
          <span>{pct}%</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full rounded-full bg-gradient-to-r from-pink-500 via-amber-400 to-sky-400 transition-[width] duration-200"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </div>
  );
};
