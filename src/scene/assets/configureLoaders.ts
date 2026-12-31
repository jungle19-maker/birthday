import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { KTX2Loader, type GLTFLoader } from 'three-stdlib';
import { BASIS_TRANSCODER_PATH, DRACO_DECODER_PATH } from './assetManifest';

// Configure self-hosted offline Draco decoder once for all useGLTF / preload calls
useGLTF.setDecoderPath(DRACO_DECODER_PATH);

let sharedKtx2Loader: KTX2Loader | null = null;
let ktx2Initialized = false;

export function getSharedKtx2Loader(): KTX2Loader {
  if (!sharedKtx2Loader) {
    sharedKtx2Loader = new KTX2Loader().setTranscoderPath(BASIS_TRANSCODER_PATH);
  }
  return sharedKtx2Loader;
}

export function initKtx2Support(gl: THREE.WebGLRenderer): void {
  if (ktx2Initialized) return;
  try {
    getSharedKtx2Loader().detectSupport(gl);
    ktx2Initialized = true;
  } catch {
    // Graceful fallback if WebGL context does not expose extension caps
  }
}

export function extendGLTFWithKTX2(loader: GLTFLoader): void {
  if (sharedKtx2Loader && ktx2Initialized) {
    loader.setKTX2Loader(sharedKtx2Loader);
  }
}

export function useOptimizedGLTF(path: string) {
  return useGLTF(path, DRACO_DECODER_PATH, true, extendGLTFWithKTX2);
}

export function preloadOptimizedGLTF(path: string) {
  useGLTF.preload(path, DRACO_DECODER_PATH, true, extendGLTFWithKTX2);
}

export function clearGLTF(path: string) {
  useGLTF.clear(path);
}

export interface LoadingSnapshot {
  active: boolean;
  progress: number;
  loaded: number;
  total: number;
}

class LoadingProgressTracker {
  private snapshot: LoadingSnapshot = {
    active: false,
    progress: 0,
    loaded: 0,
    total: 0,
  };
  private listeners = new Set<(s: LoadingSnapshot) => void>();
  private bound = false;

  bindDefaultManager() {
    if (this.bound) return;
    this.bound = true;

    THREE.DefaultLoadingManager.onStart = (_url, itemsLoaded, itemsTotal) => {
      const pct = itemsTotal > 0 ? Math.min(99, Math.round((itemsLoaded / itemsTotal) * 100)) : 5;
      this.update({
        active: true,
        progress: Math.max(this.snapshot.progress, pct),
        loaded: itemsLoaded,
        total: itemsTotal,
      });
    };

    THREE.DefaultLoadingManager.onProgress = (_url, itemsLoaded, itemsTotal) => {
      const pct = itemsTotal > 0 ? Math.min(99, Math.round((itemsLoaded / itemsTotal) * 100)) : 50;
      this.update({
        active: true,
        progress: Math.max(this.snapshot.progress, pct),
        loaded: itemsLoaded,
        total: itemsTotal,
      });
    };

    THREE.DefaultLoadingManager.onLoad = () => {
      this.update({
        active: false,
        progress: 100,
        loaded: Math.max(1, this.snapshot.total),
        total: Math.max(1, this.snapshot.total),
      });
    };
  }

  private update(next: LoadingSnapshot) {
    this.snapshot = next;
    this.listeners.forEach((fn) => fn(this.snapshot));
  }

  getSnapshot(): LoadingSnapshot {
    this.bindDefaultManager();
    return this.snapshot;
  }

  subscribe(listener: (s: LoadingSnapshot) => void): () => void {
    this.bindDefaultManager();
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const loadingTracker = new LoadingProgressTracker();
