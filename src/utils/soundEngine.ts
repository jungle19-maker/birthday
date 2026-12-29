// Celebration Music & SFX Engine:
// - Plays the uploaded Hindi/English Happy Birthday song (/media/audio/birthday-song.mp3)
//   by default, with seamless toggle/fallback to the synthesized Celesta Birthday melody.
// - Broadcasts playback time so live synced lyrics & HUD stay locked to the beat.

import { BIRTHDAY_SONG_DURATION, BIRTHDAY_SONG_SRC } from '../data/birthdaySongLyrics';

export const VOICE_INTRO_SRC = '/media/audio/palace-intro-voice.mp3';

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
  isDucked: boolean;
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
  private voiceEl: HTMLAudioElement | null = null;
  private songTime = 0;
  private songDuration = BIRTHDAY_SONG_DURATION;
  private lastNotifyTime = 0;

  private isPlaying = false;
  private isMuted = false;
  private isDucked = false;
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
        if (now - this.lastNotifyTime > 220) {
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
    return this.isDucked ? 0.08 : 0.42;
  }

  private targetSongVolume(): number {
    if (this.isMuted || this.externalPaused) return 0;
    return this.isDucked ? 0.16 : 0.78;
  }

  private syncGain() {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.targetGainValue(), this.ctx.currentTime, 0.08);
    }
    if (this.audioEl) {
      this.audioEl.muted = this.isMuted;
      this.audioEl.volume = this.targetSongVolume();
    }
    if (this.voiceEl) {
      this.voiceEl.muted = this.isMuted;
      this.voiceEl.volume = this.isMuted ? 0 : 0.96;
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
    if (this.voiceEl && !this.voiceEl.paused) {
      this.voiceEl.pause();
    }
  }

  private resumeActiveOutput() {
    if (!this.isPlaying || this.externalPaused) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

    if (this.trackMode === 'song') {
      const audio = this.ensureSongElement();
      if (audio) {
        this.syncGain();
        if (!this.isMuted && audio.paused) {
          void audio.play().catch(() => {
            // Fallback to celesta if browser blocks media playback
            this.trackMode = 'celesta';
            this.scheduleNextNote();
            this.notify();
          });
        }
        return;
      }
    }

    if (!this.musicTimer) {
      this.scheduleNextNote();
    }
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
      isDucked: this.isDucked,
      trackMode: this.trackMode,
      songTime: this.songTime,
      songDuration: this.songDuration,
    };
  }

  setMuted(muted: boolean) {
    this.isMuted = muted;
    this.syncGain();
    if (this.isPlaying && !muted && !this.externalPaused) {
      this.resumeActiveOutput();
    } else if (muted && this.audioEl && !this.audioEl.paused) {
      this.audioEl.pause();
    }
    this.notify();
  }

  setDucked(ducked: boolean) {
    if (this.isDucked === ducked) return;
    this.isDucked = ducked;
    this.syncGain();
    this.notify();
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

  startMusic() {
    this.ensureContext();
    this.isPlaying = true;
    this.syncGain();
    if (!this.isMuted && !this.externalPaused) {
      this.resumeActiveOutput();
    }
    this.notify();
  }

  /**
   * Plays the deep male palace narrator introduction (/media/audio/palace-intro-voice.mp3).
   * Returns true if browser permitted immediate playback, false if waiting for user tap gesture.
   */
  async playVoiceIntro(): Promise<boolean> {
    if (typeof Audio === 'undefined') return false;
    this.ensureContext();
    if (!this.voiceEl) {
      const voice = new Audio(VOICE_INTRO_SRC);
      voice.preload = 'auto';
      voice.addEventListener('ended', () => {
        this.setDucked(false);
      });
      this.voiceEl = voice;
    }
    this.voiceEl.muted = this.isMuted;
    this.voiceEl.volume = this.isMuted ? 0 : 0.96;
    try {
      if (this.voiceEl.ended) {
        this.voiceEl.currentTime = 0;
      }
      this.setDucked(true);
      await this.voiceEl.play();
      return true;
    } catch {
      this.setDucked(false);
      return false;
    }
  }

  stopVoiceIntro() {
    if (this.voiceEl) {
      this.voiceEl.pause();
      this.voiceEl.currentTime = 0;
    }
    this.setDucked(false);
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
