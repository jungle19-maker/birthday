export interface SongLyricCue {
  id: string;
  startSec: number;
  endSec: number;
  hindi: string;
  accentColor: string;
}

export const BIRTHDAY_SONG_SRC = '/media/audio/birthday-song.mp3';
export const BIRTHDAY_SONG_DURATION = 148.66;

export const BIRTHDAY_SONG_LYRICS: SongLyricCue[] = [
  {
    id: 'cue-01',
    startSec: 0,
    endSec: 12,
    hindi: '३ जनवरी • स्वप्निल का ख़ास जन्मदिन ✨',
    accentColor: '#ff4d94',
  },
  {
    id: 'cue-02',
    startSec: 12,
    endSec: 23.5,
    hindi: 'दिल से दुआएँ और ख़ुशियों की प्यारी धुन 🎶',
    accentColor: '#fbbf24',
  },
  {
    id: 'cue-03',
    startSec: 23.5,
    endSec: 29.8,
    hindi: 'साल भर में सबसे प्यारा होता है एक दिन',
    accentColor: '#38bdf8',
  },
  {
    id: 'cue-04',
    startSec: 29.8,
    endSec: 35.4,
    hindi: 'सौ दुआएँ दे रहा दिल तुमको आज के दिन',
    accentColor: '#fb7185',
  },
  {
    id: 'cue-05',
    startSec: 35.4,
    endSec: 41.5,
    hindi: 'जन्मदिन की हार्दिक शुभकामनाएँ, स्वप्निल! 🎂',
    accentColor: '#2dd4bf',
  },
  {
    id: 'cue-06',
    startSec: 41.5,
    endSec: 48.2,
    hindi: 'बार-बार दिन ये आए, ख़ुशियाँ हज़ार लाए! 🥳',
    accentColor: '#a855f7',
  },
  {
    id: 'cue-07',
    startSec: 48.2,
    endSec: 60.2,
    hindi: 'जश्न, रौशनी और ख़ुशियों की बरसात! ✨',
    accentColor: '#fde047',
  },
  {
    id: 'cue-08',
    startSec: 60.2,
    endSec: 66.2,
    hindi: 'ये रंग लाएँ मेरी मन्नतें',
    accentColor: '#ec4899',
  },
  {
    id: 'cue-09',
    startSec: 66.2,
    endSec: 72.5,
    hindi: 'पूरी हों तेरी सभी हसरतें',
    accentColor: '#f59e0b',
  },
  {
    id: 'cue-10',
    startSec: 72.5,
    endSec: 78.8,
    hindi: 'सारे जहाँ की ख़ुशी हो तेरी',
    accentColor: '#fb7185',
  },
  {
    id: 'cue-11',
    startSec: 78.8,
    endSec: 84.8,
    hindi: 'अब तो यही आरज़ू है मेरी',
    accentColor: '#38bdf8',
  },
  {
    id: 'cue-12',
    startSec: 84.8,
    endSec: 90.6,
    hindi: 'एक इशारे पे तेरे मैं जाँ लुटा दूँगा',
    accentColor: '#c084fc',
  },
  {
    id: 'cue-13',
    startSec: 90.6,
    endSec: 96.4,
    hindi: 'तेरे ख़्वाबों को हक़ीक़त मैं बना दूँगा',
    accentColor: '#fbbf24',
  },
  {
    id: 'cue-14',
    startSec: 96.4,
    endSec: 102.4,
    hindi: 'तुम्हें जन्मदिन की ढेर सारी बधाइयाँ! 🎈',
    accentColor: '#34d399',
  },
  {
    id: 'cue-15',
    startSec: 102.4,
    endSec: 108.6,
    hindi: 'सदा मुस्कुराते रहो, स्वप्निल! ✨',
    accentColor: '#f43f5e',
  },
  {
    id: 'cue-16',
    startSec: 108.6,
    endSec: 114.8,
    hindi: 'दिल से जन्मदिन मुबारक हो! 💖',
    accentColor: '#fbbf24',
  },
  {
    id: 'cue-17',
    startSec: 114.8,
    endSec: 121.0,
    hindi: '३ जनवरी का ये जश्न सदा यादगार रहे! 🌟',
    accentColor: '#38bdf8',
  },
  {
    id: 'cue-18',
    startSec: 121.0,
    endSec: 129.6,
    hindi: 'ताली बजाओ, झूम उठो — ये दिन है तुम्हारा! 🎆',
    accentColor: '#ff4d94',
  },
  {
    id: 'cue-19',
    startSec: 129.6,
    endSec: 136.6,
    hindi: 'जन्मदिन की अनगिनत शुभकामनाएँ...',
    accentColor: '#fde047',
  },
  {
    id: 'cue-20',
    startSec: 136.6,
    endSec: 142.4,
    hindi: 'सौ दुआएँ दे रहा दिल तुमको आज के दिन',
    accentColor: '#34d399',
  },
  {
    id: 'cue-21',
    startSec: 142.4,
    endSec: 149.0,
    hindi: 'जन्मदिन बहुत-बहुत मुबारक हो, स्वप्निल! 🎂🎉',
    accentColor: '#ec4899',
  },
];

export function getLyricAtTime(seconds: number): SongLyricCue {
  const t = Math.max(0, seconds);
  for (let i = 0; i < BIRTHDAY_SONG_LYRICS.length; i++) {
    const cue = BIRTHDAY_SONG_LYRICS[i];
    if (t >= cue.startSec && t < cue.endSec) {
      return cue;
    }
  }
  return BIRTHDAY_SONG_LYRICS[BIRTHDAY_SONG_LYRICS.length - 1];
}
