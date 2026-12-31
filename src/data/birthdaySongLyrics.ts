export interface SongLyricCue {
  id: string;
  startSec: number;
  endSec: number;
  english: string;
  accentColor: string;
}

export const BIRTHDAY_SONG_SRC = '/media/audio/birthday-song.mp3';
export const BIRTHDAY_SONG_TITLE = "Go Go Go (It's Your Birthday)";
export const BIRTHDAY_SONG_DURATION = 27.45;
export const BIRTHDAY_SONG_BPM = 90;
export const BIRTHDAY_BEAT_OFFSET_SEC = 0.33;

/**
 * Beat-synced English lyric cues for "Go Go Go (It's Your Birthday)"
 * (90 BPM, remastered 27.45s loop with family-friendly verse phrasing).
 */
export const BIRTHDAY_SONG_LYRICS: SongLyricCue[] = [
  {
    id: 'cue-01',
    startSec: 0,
    endSec: 5.25,
    english: 'Go, go, go, go, go, go, go shorty!',
    accentColor: '#ff4d94',
  },
  {
    id: 'cue-02',
    startSec: 5.25,
    endSec: 7.55,
    english: "It's your birthday!",
    accentColor: '#fbbf24',
  },
  {
    id: 'cue-03',
    startSec: 7.55,
    endSec: 10.1,
    english: "We gonna party like it's your birthday!",
    accentColor: '#38bdf8',
  },
  {
    id: 'cue-04',
    startSec: 10.1,
    endSec: 12.6,
    english: "We gonna toast and cheer like it's your birthday!",
    accentColor: '#2dd4bf',
  },
  {
    id: 'cue-05',
    startSec: 12.6,
    endSec: 15.45,
    english: "And you know we celebrate 'cause it's your birthday!",
    accentColor: '#a855f7',
  },
  {
    id: 'cue-06',
    startSec: 15.45,
    endSec: 18.05,
    english: 'Step in the party — lights shining bright!',
    accentColor: '#fde047',
  },
  {
    id: 'cue-07',
    startSec: 18.05,
    endSec: 20.65,
    english: 'Turn up the music for Swap ❤️ tonight!',
    accentColor: '#fb7185',
  },
  {
    id: 'cue-08',
    startSec: 20.65,
    endSec: 23.35,
    english: "Hands in the air — let's dance around the glow!",
    accentColor: '#34d399',
  },
  {
    id: 'cue-09',
    startSec: 23.35,
    endSec: 25.85,
    english: 'Everybody cheering — let the birthday magic flow!',
    accentColor: '#f59e0b',
  },
  {
    id: 'cue-10',
    startSec: 25.85,
    endSec: 27.6,
    english: "Go, go, go — Swap ❤️, it's your birthday!",
    accentColor: '#ec4899',
  },
];

export function getLyricAtTime(seconds: number): SongLyricCue {
  const safeDuration = BIRTHDAY_SONG_DURATION;
  const wrapped = ((Math.max(0, seconds) % safeDuration) + safeDuration) % safeDuration;
  for (let i = 0; i < BIRTHDAY_SONG_LYRICS.length; i++) {
    const cue = BIRTHDAY_SONG_LYRICS[i];
    if (wrapped >= cue.startSec && wrapped < cue.endSec) {
      return cue;
    }
  }
  return BIRTHDAY_SONG_LYRICS[0];
}

/**
 * Returns a snappy 0..1 pulse aligned with each 90 BPM beat kick/snare.
 */
export function getBeatPulse(seconds: number, bpm = BIRTHDAY_SONG_BPM): number {
  const beatPeriod = 60 / bpm;
  const shifted = Math.max(0, seconds - BIRTHDAY_BEAT_OFFSET_SEC);
  const phase = (shifted % beatPeriod) / beatPeriod;
  return Math.pow(Math.max(0, 1 - phase * 1.65), 2);
}
