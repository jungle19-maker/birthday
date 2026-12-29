import {
  GENERATED_PERSONAL_VIDEOS,
  GENERATED_PHOTOS,
  type GeneratedPhoto,
} from './generatedMedia';

export type PhotoChapter = 'adventures' | 'portraits' | 'festive';

export interface CuratedPhoto extends GeneratedPhoto {
  title: string;
  caption: string;
  dateLabel: string;
  chapter: PhotoChapter;
}

const FEATURED_DETAILS: Record<
  string,
  { title: string; caption: string; dateLabel: string; chapter: PhotoChapter }
> = {
  'photo-002': {
    title: 'Floral Stage Celebration',
    caption: 'Dressed sharp in traditional mint-green ethnic wear beneath glowing blossoms.',
    dateLabel: 'Festive Night • Collection',
    chapter: 'festive',
  },
  'photo-003': {
    title: 'Bright Smiles & Lights',
    caption: 'Candid celebration portrait framed by vibrant party lights.',
    dateLabel: 'Celebration • Collection',
    chapter: 'festive',
  },
  'photo-009': {
    title: 'Rishikesh White-Water Rafting',
    caption: 'Paddle in hand by the emerald river rapids — pure adventure energy.',
    dateLabel: 'Adventure Log • River Trail',
    chapter: 'adventures',
  },
  'photo-012': {
    title: 'Mint Sherwani Glow',
    caption: 'Effortless style under marigold and rose garlands.',
    dateLabel: 'Festive Night • Collection',
    chapter: 'festive',
  },
  'photo-013': {
    title: 'Diwan-i-Khas, Red Fort',
    caption: 'Standing beside timeless Mughal marble arches in Old Delhi.',
    dateLabel: 'Heritage Tour • Delhi',
    chapter: 'adventures',
  },
  'photo-015': {
    title: 'Studio Glow Portrait',
    caption: 'Clean square-frame portrait capturing calm confidence.',
    dateLabel: 'Portrait Series',
    chapter: 'portraits',
  },
  'photo-023': {
    title: 'Cool Shades & Lounge Vibes',
    caption: 'Relaxed studio portrait with retro sunglasses and chill energy.',
    dateLabel: 'Lifestyle • Portraits',
    chapter: 'portraits',
  },
  'photo-029': {
    title: 'Cinema Premiere Night',
    caption: 'Cozy black hoodie vibes waiting for the big screen showtime.',
    dateLabel: 'Weekend Outing',
    chapter: 'festive',
  },
  'photo-032': {
    title: '1942 Heritage Museum Mural',
    caption: 'At the historic "Karo Ya Maro" exhibition hall in New Delhi.',
    dateLabel: 'Museum Trail • Delhi',
    chapter: 'adventures',
  },
  'photo-040': {
    title: 'Bikaner Heritage Platform',
    caption: 'Rail museum stopover — classic white shirt & denim under leafy shade.',
    dateLabel: 'Rail Heritage • Bikaner',
    chapter: 'adventures',
  },
  'photo-041': {
    title: 'I ♥ Delhi Zoo',
    caption: 'Lush palm avenues and weekend wanderlust across Delhi.',
    dateLabel: 'City Explorer • Delhi',
    chapter: 'adventures',
  },
  'photo-042': {
    title: 'Prayagraj Road Cruise',
    caption: 'Cruising the tree-lined avenues with a bright morning smile.',
    dateLabel: 'Street Chronicles',
    chapter: 'adventures',
  },
  'photo-050': {
    title: 'Hanging Petals Promenade',
    caption: 'Contemporary atrium walk framed by cascading crimson blooms.',
    dateLabel: 'City Lights • Portraits',
    chapter: 'portraits',
  },
  'photo-053': {
    title: 'Riverfront Stone Pavilion',
    caption: 'Deep maroon kurta beside ancient carved stone and monsoon waters.',
    dateLabel: 'Monsoon Trail',
    chapter: 'adventures',
  },
  'photo-059': {
    title: 'Garden Blossoms',
    caption: 'Surrounded by tropical frangipani and sunlit greenery.',
    dateLabel: 'Nature Walk',
    chapter: 'portraits',
  },
  'photo-066': {
    title: 'Lotus Temple, New Delhi',
    caption: 'Facing the iconic white marble petals and tranquil reflecting pool.',
    dateLabel: 'Landmark • New Delhi',
    chapter: 'adventures',
  },
  'photo-072': {
    title: 'Bougainvillea Archway',
    caption: 'Teal shirt under a canopy of pink bougainvillea blooms.',
    dateLabel: 'Botanical Trail',
    chapter: 'portraits',
  },
  'photo-086': {
    title: 'Golden Portrait Frame',
    caption: 'Warm natural light and easygoing charm.',
    dateLabel: 'Signature Series',
    chapter: 'portraits',
  },
  'photo-087': {
    title: 'Noir Fedora Portrait',
    caption: 'Timeless monochrome side-profile in a classic wide-brim hat.',
    dateLabel: 'Editorial B&W',
    chapter: 'portraits',
  },
};

const CHAPTER_TEMPLATES: Record<
  PhotoChapter,
  { titlePrefix: string; captions: string[]; dateLabel: string }
> = {
  adventures: {
    titlePrefix: 'Journey Snapshot',
    captions: [
      'Exploring new horizons with fearless curiosity and great company.',
      'Another unforgettable stop along the road — captured in full color.',
      'Sunlit trails, scenic stops, and stories worth retelling.',
    ],
    dateLabel: 'Travel & Trails',
  },
  portraits: {
    titlePrefix: 'Signature Portrait',
    captions: [
      'Calm confidence, sharp style, and an unmistakable smile.',
      'A candid frame celebrating Swapnil’s authentic spirit.',
      'Golden light and timeless portrait poise.',
    ],
    dateLabel: 'Portrait Archive',
  },
  festive: {
    titlePrefix: 'Celebration Vibe',
    captions: [
      'Vibrant energy, laughter, and festive memories on repeat.',
      'Moments filled with warmth, lights, and good cheer.',
      'Dressed up for joy — making every gathering memorable.',
    ],
    dateLabel: 'Festive Moments',
  },
};

export const CURATED_PHOTOS: CuratedPhoto[] = GENERATED_PHOTOS.map((photo, index) => {
  const featured = FEATURED_DETAILS[photo.id];
  const fallbackChapters: PhotoChapter[] = ['adventures', 'portraits', 'festive'];
  const chapter = featured?.chapter ?? fallbackChapters[index % fallbackChapters.length];
  const tmpl = CHAPTER_TEMPLATES[chapter];

  return {
    ...photo,
    title: featured?.title ?? `${tmpl.titlePrefix} #${index + 1}`,
    caption: featured?.caption ?? tmpl.captions[index % tmpl.captions.length],
    dateLabel: featured?.dateLabel ?? tmpl.dateLabel,
    chapter,
  };
});

export interface PersonalVideoReel {
  id: string;
  title: string;
  subtitle: string;
  src: string;
  posterPhoto?: string;
}

const PERSONAL_TITLES = [
  { title: 'Midnight Riders Crew', subtitle: 'Winter night bike ride with the squad' },
  { title: 'City Night Lights Ride', subtitle: 'Cruising brightly lit streets together' },
  { title: 'Headlights & Laughter', subtitle: 'Evening highway vibes & good company' },
  { title: 'Evening Cruise Memories', subtitle: 'Friends on the road — unforgettable night' },
  { title: 'Campus Walk Smile', subtitle: 'Golden hour stroll & candid turn-back smile' },
];

export const PERSONAL_VIDEO_REELS: PersonalVideoReel[] = GENERATED_PERSONAL_VIDEOS.map((clip, i) => ({
  id: clip.id,
  title: PERSONAL_TITLES[i]?.title ?? `Swapnil Moment #${i + 1}`,
  subtitle: PERSONAL_TITLES[i]?.subtitle ?? 'Genuine personal video memory',
  src: clip.src,
  posterPhoto: CURATED_PHOTOS[(i * 11 + 2) % CURATED_PHOTOS.length]?.thumbSrc,
}));
