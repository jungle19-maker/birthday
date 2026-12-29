export interface SongLyricCue {
  id: string;
  startSec: number;
  endSec: number;
  hinglish: string;
  english: string;
  accentColor: string;
}

export const BIRTHDAY_SONG_SRC = '/media/audio/birthday-song.mp3';
export const BIRTHDAY_SONG_DURATION = 148.66;

export const BIRTHDAY_SONG_LYRICS: SongLyricCue[] = [
  {
    id: 'cue-01',
    startSec: 0,
    endSec: 12,
    hinglish: '3 January • Swapnil Yadav Special Celebration',
    english: 'Cue the lights & music — today belongs to you!',
    accentColor: '#ff4d94',
  },
  {
    id: 'cue-02',
    startSec: 12,
    endSec: 23.5,
    hinglish: 'Feel the Beat • Celebrating Every Smile & Journey',
    english: 'Here come the birthday wishes from the heart...',
    accentColor: '#fbbf24',
  },
  {
    id: 'cue-03',
    startSec: 23.5,
    endSec: 29.8,
    hinglish: 'Saal bhar mein sabse pyara hota hai ek din',
    english: 'Out of the whole year, there is one most precious day',
    accentColor: '#38bdf8',
  },
  {
    id: 'cue-04',
    startSec: 29.8,
    endSec: 35.4,
    hinglish: 'Sau duayein de raha dil tumko aaj ke din',
    english: 'My heart sends you a hundred blessings on this day',
    accentColor: '#fb7185',
  },
  {
    id: 'cue-05',
    startSec: 35.4,
    endSec: 41.5,
    hinglish: 'I wish you Happy Happy Birthday to you!',
    english: 'Wishing you the brightest Happy Birthday, Swapnil!',
    accentColor: '#2dd4bf',
  },
  {
    id: 'cue-06',
    startSec: 41.5,
    endSec: 48.2,
    hinglish: 'Happy Birthday, Happy Happy Birthday to you!',
    english: 'Celebrate loudly — shine all year long!',
    accentColor: '#a855f7',
  },
  {
    id: 'cue-07',
    startSec: 48.2,
    endSec: 60.2,
    hinglish: 'Lights, Balloons & Fireworks!',
    english: 'Turn up the celebration energy across 3 January!',
    accentColor: '#fde047',
  },
  {
    id: 'cue-08',
    startSec: 60.2,
    endSec: 66.2,
    hinglish: 'Yeh rang laayein meri mannatein',
    english: 'May all my prayers for you bloom in vibrant colors',
    accentColor: '#ec4899',
  },
  {
    id: 'cue-09',
    startSec: 66.2,
    endSec: 72.5,
    hinglish: 'Poori ho teri sabhi hasratein',
    english: 'May every single wish and aspiration come true',
    accentColor: '#f59e0b',
  },
  {
    id: 'cue-10',
    startSec: 72.5,
    endSec: 78.8,
    hinglish: 'Saare jahan ki khushi ho teri',
    english: 'May all the happiness in the entire world be yours',
    accentColor: '#fb7185',
  },
  {
    id: 'cue-11',
    startSec: 78.8,
    endSec: 84.8,
    hinglish: 'Ab toh yahi aarzoo hai meri',
    english: 'This is my one true heartfelt wish for you',
    accentColor: '#38bdf8',
  },
  {
    id: 'cue-12',
    startSec: 84.8,
    endSec: 90.6,
    hinglish: 'Ek ishaare pe tere main jaan luta doonga',
    english: 'At a single sign from you, my support is always yours',
    accentColor: '#c084fc',
  },
  {
    id: 'cue-13',
    startSec: 90.6,
    endSec: 96.4,
    hinglish: 'Tere khwabon ko haqeeqat main bana doonga',
    english: 'I will help turn all your dreams into reality',
    accentColor: '#fbbf24',
  },
  {
    id: 'cue-14',
    startSec: 96.4,
    endSec: 102.4,
    hinglish: 'I wish you Happy Happy Birthday to you!',
    english: 'Forever young, bold & fearless!',
    accentColor: '#34d399',
  },
  {
    id: 'cue-15',
    startSec: 102.4,
    endSec: 108.6,
    hinglish: 'Happy Happy Birthday to you!',
    english: 'Endless laughter & pure joy!',
    accentColor: '#f43f5e',
  },
  {
    id: 'cue-16',
    startSec: 108.6,
    endSec: 114.8,
    hinglish: 'Happy Birthday, Happy Happy Birthday to you!',
    english: 'Unforgettable 3 January memories!',
    accentColor: '#fbbf24',
  },
  {
    id: 'cue-17',
    startSec: 114.8,
    endSec: 121.0,
    hinglish: 'I wish you Happy Happy Birthday to you!',
    english: '3 January Legend — keep shining!',
    accentColor: '#38bdf8',
  },
  {
    id: 'cue-18',
    startSec: 121.0,
    endSec: 129.6,
    hinglish: 'Grand Finale Beat Drop • Make Every Moment Shine!',
    english: 'Fireworks across the birthday sky!',
    accentColor: '#ff4d94',
  },
  {
    id: 'cue-19',
    startSec: 129.6,
    endSec: 136.6,
    hinglish: 'Happy Birthday... to you...',
    english: 'From the bottom of our hearts — Happy Birthday, Swapnil',
    accentColor: '#fde047',
  },
  {
    id: 'cue-20',
    startSec: 136.6,
    endSec: 142.4,
    hinglish: 'Sau duayein de raha dil tumko aaj ke din',
    english: 'A hundred heartfelt blessings for you today',
    accentColor: '#34d399',
  },
  {
    id: 'cue-21',
    startSec: 142.4,
    endSec: 149.0,
    hinglish: 'I wish you Happy Happy Birthday to you!',
    english: '3 January Forever — Keep Shining Bright!',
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
