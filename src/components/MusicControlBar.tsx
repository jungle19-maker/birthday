import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { BIRTHDAY_SONG_TITLE } from '../data/birthdaySongLyrics';
import { soundEngine, type SoundState } from '../utils/soundEngine';

export interface MusicControlBarProps {
  soundState: SoundState;
  reducedMotion?: boolean;
}

export const MusicControlBar: React.FC<MusicControlBarProps> = ({
  soundState,
  reducedMotion = false,
}) => {
  const [mobileSliderOpen, setMobileSliderOpen] = useState(false);

  const isMusicActive = soundState.isPlaying && !soundState.isMuted && soundState.volume > 0;
  const volumePct = Math.round(soundState.volume * 100);
  const displayPct = soundState.isMuted ? 0 : volumePct;
  const sliderTrackBg = {
    background: `linear-gradient(90deg, #ff4d94 0%, #fbbf24 ${displayPct}%, rgba(255,255,255,0.18) ${displayPct}%, rgba(255,255,255,0.18) 100%)`,
  };

  return (
    <div className="relative flex items-center gap-1.5 sm:gap-2 touch-auto">
      {/* Stylish Icon-Only Music ON / OFF Toggle Pill (no MUSIC ON/OFF label text) */}
      <button
        type="button"
        onClick={() => soundEngine.toggleMusic()}
        aria-label={isMusicActive ? `Turn off ${BIRTHDAY_SONG_TITLE}` : `Turn on ${BIRTHDAY_SONG_TITLE}`}
        aria-pressed={isMusicActive}
        title={isMusicActive ? 'Turn music OFF' : 'Turn music ON'}
        className={`group inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border backdrop-blur-md transition active:scale-95 ${
          isMusicActive
            ? 'border-amber-300/65 bg-gradient-to-r from-pink-500/25 via-amber-400/25 to-sky-400/25 text-amber-200 shadow-[0_6px_22px_rgba(251,191,36,0.3)] hover:border-amber-300'
            : 'border-white/20 bg-slate-950/75 text-slate-400 hover:border-white/45 hover:text-white'
        }`}
      >
        <span className="flex items-end gap-[2.5px] h-3.5 w-4 justify-center" aria-hidden="true">
          {[0, 1, 2].map((bar) => (
            <motion.span
              key={bar}
              animate={
                !isMusicActive || reducedMotion
                  ? { height: '4px' }
                  : { height: ['4px', '13px', '6px', '12px', '4px'] }
              }
              transition={{
                duration: 0.72 + bar * 0.14,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              className={`w-[2.5px] rounded-full ${
                isMusicActive ? 'bg-amber-300' : 'bg-slate-400'
              }`}
            />
          ))}
        </span>
      </button>

      {/* Desktop / Tablet Inline Glassmorphic Volume Slider (no percentage text) */}
      <div className="hidden sm:flex h-10 items-center gap-2 rounded-full border border-white/20 bg-slate-950/75 px-3 backdrop-blur-md shadow-lg">
        <button
          type="button"
          onClick={() => soundEngine.setMuted(!soundState.isMuted)}
          aria-label={soundState.isMuted ? 'Unmute audio' : 'Mute audio'}
          className="flex h-6 w-6 items-center justify-center rounded-full text-amber-200 transition hover:text-white"
        >
          {soundState.isMuted || volumePct === 0 ? (
            <VolumeX className="h-3.5 w-3.5 text-slate-400" />
          ) : (
            <Volume2 className="h-3.5 w-3.5 text-amber-300" />
          )}
        </button>

        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={displayPct}
          onChange={(e) => soundEngine.setVolume(Number(e.target.value) / 100)}
          aria-label="Music volume control"
          style={sliderTrackBg}
          className="h-1.5 w-20 md:w-24 cursor-pointer appearance-none rounded-full accent-amber-300"
        />
      </div>

      {/* Compact Mobile Volume Toggle + Floating Popover Slider (no percentage text) */}
      <div className="relative sm:hidden">
        <button
          type="button"
          onClick={() => setMobileSliderOpen((v) => !v)}
          aria-label="Adjust music volume"
          aria-expanded={mobileSliderOpen}
          className={`flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md transition active:scale-95 ${
            mobileSliderOpen
              ? 'border-amber-300/70 bg-amber-400/20 text-amber-200'
              : 'border-white/20 bg-slate-950/75 text-amber-200'
          }`}
        >
          {soundState.isMuted || volumePct === 0 ? (
            <VolumeX className="h-4 w-4 text-slate-300" />
          ) : (
            <SlidersHorizontal className="h-4 w-4 text-amber-300" />
          )}
        </button>

        {mobileSliderOpen && (
          <div className="absolute right-0 top-11 z-40 flex items-center gap-2.5 rounded-2xl border border-amber-300/35 bg-slate-950/92 px-3.5 py-2.5 backdrop-blur-xl shadow-[0_14px_34px_rgba(0,0,0,0.65)]">
            <button
              type="button"
              onClick={() => soundEngine.setMuted(!soundState.isMuted)}
              aria-label={soundState.isMuted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-amber-200"
            >
              {soundState.isMuted || volumePct === 0 ? (
                <VolumeX className="h-3.5 w-3.5" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={displayPct}
              onChange={(e) => soundEngine.setVolume(Number(e.target.value) / 100)}
              aria-label="Mobile music volume slider"
              style={sliderTrackBg}
              className="h-2 w-28 cursor-pointer appearance-none rounded-full accent-amber-300"
            />
          </div>
        )}
      </div>
    </div>
  );
};
