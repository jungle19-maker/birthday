// Celebration Music & SFX Engine:
// - Plays the remastered "Go Go Go (It's Your Birthday)" track (/media/audio/birthday-song.mp3)
//   with volume control, smooth fade ramps, mobile unlock handling, and celesta SFX feedback.
// - Broadcasts live playback time so English lyrics & 90 BPM 3D animations stay beat-locked.

import {
  BIRTHDAY_SONG_DURATION,
  BIRTHDAY_SONG_SRC,
  getBeatPulse,
} from '../data/birthdaySongLyrics';

const NOTE_FREQ: Record<string, number> = {
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  Bb4: 466.16,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
};

interface MelodyNote {
  note: string;
  beats: number;
  bass?: string;
}

const BIRTHDAY_MELODY: MelodyNote[] = [
  { note: 'C4', beats: 0.75, bass: 'C4' },
  { note: 'C4', beats: 0.25 },
  { note: 'D4', beats: 1.0, bass: 'G4' },
  { note: 'C4', beats: 1.0 },
  { note: 'F4', beats: 1.0, bass: 'F4' },
  { note: 'E4', beats: 2.0, bass: 'C4' },

  { note: 'C4', beats: 0.75, bass: 'C4' },
  { note: 'C4', beats: 0.25 },
  { note: 'D4', beats: 1.0, bass: 'G4' },
  { note: 'C4', beats: 1.0 },
  { note: 'G4', beats: 1.0, bass: 'G4' },
  { note: 'F4', beats: 2.0, bass: 'F4' },

  { note: 'C4', beats: 0.75, bass: 'C4' },
  { note: 'C4', beats: 0.25 },
  { note: 'C5', beats: 1.0, bass: 'A4' },
  { note: 'A4', beats: 1.0 },
  { note: 'F4', beats: 1.0, bass: 'F4' },
  { note: 'E4', beats: 1.0, bass: 'C4' },
  { note: 'D4', beats: 1.5, bass: 'G4' },

  { note: 'Bb4', beats: 0.75, bass: 'F4' },
  { note: 'Bb4', beats: 0.25 },
  { note: 'A4', beats: 1.0, bass: 'F4' },
  { note: 'F4', beats: 1.0, bass: 'C4' },
  { note: 'G4', beats: 1.0, bass: 'G4' },
  { note: 'F4', beats: 2.4, bass: 'F4' },
];

export type TrackMode = 'song' | 'celesta';

export interface SoundState {
  isPlaying: boolean;
  isMuted: boolean;
  volume: number;
  trackMode: TrackMode;
  songTime: number;
  songDuration: number;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private stepIndex = 0;

  private audioEl: HTMLAudioElement | null = null;
  private songTime = 0;
  private songDuration = BIRTHDAY_SONG_DURATION;
  private lastNotifyTime = 0;

  private isPlaying = false;
  private isMuted = false;
  private userTurnedOff = false;
  private unlockBound = false;
  private volume = 0.8;
  private displayVolume = 0.8;
  private fadeRaf: number | null = null;
  private externalPaused = false;
  private trackMode: TrackMode = 'song';

  private listeners = new Set<(state: SoundState) => void>();

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          this.pauseActiveOutput();
        } else if (this.isPlaying && !this.externalPaused) {
          this.resumeActiveOutput();
        }
      });
    }
  }

  private ensureSongElement(): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    if (!this.audioEl) {
      const audio = new Audio(BIRTHDAY_SONG_SRC);
      audio.loop = true;
      // Lazy-load audio so hero 3D scene streams uncontested on first paint
      audio.preload = 'metadata';
      audio.addEventListener('loadedmetadata', () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          this.songDuration = audio.duration;
          this.notify();
        }
      });
      audio.addEventListener('timeupdate', () => {
        this.songTime = audio.currentTime;
        const now = performance.now();
        if (now - this.lastNotifyTime > 110) {
          this.lastNotifyTime = now;
          this.notify();
        }
      });
      audio.addEventListener('error', () => {
        if (this.trackMode === 'song') {
          this.trackMode = 'celesta';
          if (this.isPlaying && !this.externalPaused && !this.musicTimer) {
            this.scheduleNextNote();
          }
          this.notify();
        }
      });
      this.audioEl = audio;
    }
    return this.audioEl;
  }

  private targetGainValue(): number {
    if (this.isMuted || this.externalPaused) return 0;
    return 0.48 * this.volume;
  }

  private targetSongVolume(): number {
    if (this.isMuted || this.externalPaused || !this.isPlaying) return 0;
    return Math.min(1, Math.max(0, this.volume));
  }

  private rampSongVolume(target: number, durationMs = 260) {
    if (typeof window === 'undefined' || !this.audioEl) return;
    if (this.fadeRaf !== null) {
      window.cancelAnimationFrame(this.fadeRaf);
      this.fadeRaf = null;
    }
    const startVol = this.displayVolume;
    if (Math.abs(startVol - target) < 0.015 || durationMs <= 0) {
      this.displayVolume = target;
      this.audioEl.volume = target;
      return;
    }
    const startMs = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - startMs) / durationMs);
      const ease = 1 - Math.pow(1 - t, 3);
      const v = startVol + (target - startVol) * ease;
      this.displayVolume = v;
      if (this.audioEl) {
        this.audioEl.volume = Math.min(1, Math.max(0, v));
      }
      if (t < 1) {
        this.fadeRaf = window.requestAnimationFrame(step);
      } else {
        this.fadeRaf = null;
      }
    };
    this.fadeRaf = window.requestAnimationFrame(step);
  }

  private syncGain(immediate = false) {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.targetGainValue(), this.ctx.currentTime, 0.08);
    }
    if (this.audioEl) {
      this.audioEl.muted = this.isMuted;
      const target = this.targetSongVolume();
      if (immediate) {
        this.displayVolume = target;
        this.audioEl.volume = target;
      } else {
        this.rampSongVolume(target, 280);
      }
    }
  }

  private ensureContext() {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.targetGainValue();
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private pauseActiveOutput() {
    if (this.musicTimer) {
      clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.audioEl && !this.audioEl.paused) {
      this.audioEl.pause();
    }
  }

  private bindMobileUnlock() {
    if (typeof window === 'undefined' || this.unlockBound) return;
    this.unlockBound = true;
    const onUnlock = () => {
      this.unlockBound = false;
      window.removeEventListener('pointerdown', onUnlock);
      window.removeEventListener('touchstart', onUnlock);
      window.removeEventListener('keydown', onUnlock);
      if (this.isPlaying && !this.isMuted && !this.userTurnedOff && !this.externalPaused) {
        this.resumeActiveOutput();
      }
    };
    window.addEventListener('pointerdown', onUnlock, { passive: true });
    window.addEventListener('touchstart', onUnlock, { passive: true });
    window.addEventListener('keydown', onUnlock, { passive: true });
  }

  private resumeActiveOutput() {
    if (!this.isPlaying || this.externalPaused) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

    if (this.trackMode === 'song') {
      const audio = this.ensureSongElement();
      if (audio) {
        if (audio.preload !== 'auto') {
          audio.preload = 'auto';
        }
        this.syncGain();
        if (!this.isMuted && audio.paused) {
          void audio.play().catch(() => {
            // Keep 'song' mode intact and retry cleanly on the user's next tap/click
            this.bindMobileUnlock();
          });
        }
        return;
      }
    }

    if (!this.musicTimer) {
      this.scheduleNextNote();
    }
  }

  /**
   * High-frequency song time getter for 60fps 3D beat-synced animations.
   */
  getLiveSongTime(): number {
    if (this.audioEl && this.isPlaying && !this.isMuted) {
      return this.audioEl.currentTime;
    }
    return this.songTime;
  }

  /**
   * Returns 0..1 rhythmic pulse synced to the active track's 90 BPM beat.
   */
  getBeatPulse(): number {
    if (!this.isPlaying || this.isMuted) return 0;
    return getBeatPulse(this.getLiveSongTime());
  }

  subscribe(cb: (state: SoundState) => void) {
    this.listeners.add(cb);
    cb(this.getState());
    return () => {
      this.listeners.delete(cb);
    };
  }

  private notify() {
    const snapshot = this.getState();
    for (const cb of this.listeners) {
      cb(snapshot);
    }
  }

  getState(): SoundState {
    return {
      isPlaying: this.isPlaying,
      isMuted: this.isMuted,
      volume: this.volume,
      trackMode: this.trackMode,
      songTime: this.songTime,
      songDuration: this.songDuration,
    };
  }

  setVolume(vol: number) {
    const next = Math.min(1, Math.max(0, Number.isFinite(vol) ? vol : 0.8));
    this.volume = next;
    if (next > 0 && this.isMuted) {
      this.isMuted = false;
      this.userTurnedOff = false;
      if (!this.isPlaying) {
        this.isPlaying = true;
      }
      this.resumeActiveOutput();
    }
    this.syncGain(true);
    this.notify();
  }

  setMuted(muted: boolean) {
    this.isMuted = muted;
    this.userTurnedOff = muted;
    this.syncGain();
    if (this.isPlaying && !muted && !this.externalPaused) {
      this.resumeActiveOutput();
    } else if (muted && this.audioEl && !this.audioEl.paused) {
      this.audioEl.pause();
    }
    this.notify();
  }

  toggleMusic() {
    this.ensureContext();
    if (this.isPlaying && !this.isMuted) {
      this.userTurnedOff = true;
      this.isPlaying = false;
      this.pauseActiveOutput();
      this.syncGain(true);
      this.notify();
      return;
    }
    this.userTurnedOff = false;
    this.isMuted = false;
    if (this.volume <= 0.02) {
      this.volume = 0.8;
    }
    this.startMusic();
  }

  setExternalPaused(paused: boolean) {
    if (this.externalPaused === paused) return;
    this.externalPaused = paused;
    if (paused) {
      this.pauseActiveOutput();
    } else if (this.isPlaying && !this.isMuted) {
      this.resumeActiveOutput();
    }
    this.syncGain();
    this.notify();
  }

  setTrackMode(mode: TrackMode) {
    if (this.trackMode === mode) return;
    this.pauseActiveOutput();
    this.trackMode = mode;
    if (this.isPlaying && !this.isMuted && !this.externalPaused) {
      this.resumeActiveOutput();
    }
    this.notify();
  }

  toggleTrackMode() {
    this.setTrackMode(this.trackMode === 'song' ? 'celesta' : 'song');
  }

  seekSong(seconds: number) {
    const audio = this.ensureSongElement();
    if (audio && Number.isFinite(seconds)) {
      audio.currentTime = Math.max(0, Math.min(this.songDuration, seconds));
      this.songTime = audio.currentTime;
      this.notify();
    }
  }

  startMusic(force = false) {
    if (this.userTurnedOff && !force) return;
    if (this.trackMode === 'celesta') {
      this.ensureContext();
    }
    this.isPlaying = true;
    this.syncGain();
    if (!this.isMuted && !this.externalPaused) {
      this.resumeActiveOutput();
    }
    this.notify();
  }

  private scheduleNextNote() {
    if (!this.isPlaying || this.trackMode !== 'celesta' || this.externalPaused) return;
    if (!this.ctx || !this.masterGain) {
      this.ensureContext();
    }
    if (!this.ctx || !this.masterGain) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      this.musicTimer = null;
      return;
    }

    const item = BIRTHDAY_MELODY[this.stepIndex % BIRTHDAY_MELODY.length];
    const beatMs = 460;
    const durationSec = (item.beats * beatMs) / 1000;

    if (!this.isMuted) {
      this.playCelestaTone(NOTE_FREQ[item.note] * 2, durationSec * 0.92, 0.16);
      if (item.bass) {
        this.playWarmPad(NOTE_FREQ[item.bass] * 0.5, durationSec * 1.15, 0.08);
      }
    }

    this.stepIndex = (this.stepIndex + 1) % BIRTHDAY_MELODY.length;
    const pauseExtra = this.stepIndex === 0 ? 900 : 0;
    this.musicTimer = window.setTimeout(() => {
      this.scheduleNextNote();
    }, item.beats * beatMs + pauseExtra);
  }

  private playCelestaTone(freq: number, duration: number, peak: number) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, now);

    const overGain = this.ctx.createGain();
    overGain.gain.setValueAtTime(0.22, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + Math.max(0.2, duration));

    osc.connect(gain);
    overtone.connect(overGain);
    overGain.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + Math.max(0.25, duration + 0.05));
    overtone.stop(now + Math.max(0.25, duration + 0.05));
  }

  private playWarmPad(freq: number, duration: number, peak: number) {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  toggleMute() {
    this.ensureContext();
    if (!this.isPlaying) {
      this.isMuted = false;
      this.startMusic();
      return;
    }
    this.setMuted(!this.isMuted);
  }

  playPop() {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.09);

    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playSparkle(pitchOffset = 0) {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const base = 780 + pitchOffset * 90;
    [base, base * 1.25, base * 1.5].forEach((freq, idx) => {
      setTimeout(() => {
        this.playCelestaTone(freq, 0.28, 0.11);
      }, idx * 45);
    });
  }

  playUnwrap() {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    chord.forEach((freq, idx) => {
      setTimeout(() => {
        this.playCelestaTone(freq, 0.45, 0.14);
      }, idx * 65);
    });
  }

  playShutter() {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    this.playCelestaTone(1174.66, 0.15, 0.15);
    setTimeout(() => this.playCelestaTone(1567.98, 0.22, 0.13), 70);
  }

  playBlowOut() {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.45);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(650, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now);
  }

  destroy() {
    this.pauseActiveOutput();
    this.isPlaying = false;
  }
}

export const soundEngine = new SoundEngine();
