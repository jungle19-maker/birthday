export interface GlbAssetEntry {
  id: string;
  path: string;
  status: 'ready' | 'missing_external';
  triangles: number;
  sizeBytes: number;
  license: string;
  namedNodes: string[];
}

export const DRACO_DECODER_PATH = '/draco/';
export const BASIS_TRANSCODER_PATH = '/basis/';

export const CHARACTER_ASSET_SPEC = {
  id: 'swapnil-boy',
  path: '/models/character/swapnil-boy.glb',
  status: 'ready' as const,
  maxTriangles: 40000,
  requiredAnimations: [
    'idle_breathing',
    'walking',
    'running',
    'waving',
    'looking_surprised',
    'looking_happy',
    'pointing',
    'dancing',
    'clapping',
    'cake_cutting',
    'celebrating',
    'blowing_candles',
  ] as const,
  requiredMorphTargets: ['blink', 'smile', 'surprised', 'cheekPuff', 'mouthFunnel'] as const,
};

export const ENVIRONMENT_ASSETS: Record<'birthdayRoom' | 'magicalArchStage', GlbAssetEntry> = {
  birthdayRoom: {
    id: 'birthday-room',
    path: '/models/environments/birthday-room.glb',
    status: 'ready',
    triangles: 9906,
    sizeBytes: 136620,
    license: 'Original Project Asset',
    namedNodes: ['Room_WoodFloor', 'Room_OuterSkirt', 'Room_Rug', 'Room_BackWall', 'Room_CakeTable', 'Room_NeonHalo'],
  },
  magicalArchStage: {
    id: 'magical-arch-stage',
    path: '/models/environments/magical-arch-stage.glb',
    status: 'ready',
    triangles: 3512,
    sizeBytes: 81400,
    license: 'Original Project Asset',
    namedNodes: [
      'Magic_GroundDisc',
      'Magic_InnerDais',
      'Magic_PortalArch',
      'Magic_ArchStar',
      'Magic_LampPost_0',
      'Magic_LampPost_1',
    ],
  },
};

export const PROP_ASSETS: Record<
  'balloons' | 'birthdayCake' | 'candles' | 'photoFrame' | 'decorativeProps',
  GlbAssetEntry
> = {
  balloons: {
    id: 'balloons',
    path: '/models/props/balloons.glb',
    status: 'ready',
    triangles: 2960,
    sizeBytes: 27396,
    license: 'Original Project Asset',
    namedNodes: ['Balloon_Single', 'Balloon_Cluster'],
  },
  birthdayCake: {
    id: 'birthday-cake',
    path: '/models/props/birthday-cake.glb',
    status: 'ready',
    triangles: 5216,
    sizeBytes: 59444,
    license: 'Original Project Asset',
    namedNodes: [
      'CakeStand',
      'Tier_Bottom',
      'Tier_Middle',
      'Tier_Top',
      'CakeSlice',
      'CakeTopper',
      'CakeKnife',
    ],
  },
  candles: {
    id: 'candles',
    path: '/models/props/candles.glb',
    status: 'ready',
    triangles: 1920,
    sizeBytes: 33604,
    license: 'Original Project Asset',
    namedNodes: [
      'CandleAnchor_0',
      'CandleAnchor_1',
      'CandleAnchor_2',
      'CandleAnchor_3',
      'CandleAnchor_4',
      'FlameSocket_0',
      'FlameSocket_1',
      'FlameSocket_2',
      'FlameSocket_3',
      'FlameSocket_4',
    ],
  },
  photoFrame: {
    id: 'photo-frame',
    path: '/models/props/photo-frame.glb',
    status: 'ready',
    triangles: 2556,
    sizeBytes: 115300,
    license: 'Original Project Asset',
    namedNodes: ['Frame_Matte', 'Frame_Back', 'PhotoSurface'],
  },
  decorativeProps: {
    id: 'decorative-props',
    path: '/models/props/decorative-props.glb',
    status: 'ready',
    triangles: 4559,
    sizeBytes: 62804,
    license: 'Original Project Asset',
    namedNodes: [
      'GoldenLantern',
      'GiftBox_Square',
      'GiftLid_Square',
      'PaperLantern',
      'PartyHat',
      'BuntingGarland',
    ],
  },
};

export const TEXTURE_ASSETS = {
  particleGlow: '/textures/particle-glow.webp',
  bokehStar: '/textures/bokeh-star.webp',
  woodFloorAlbedo: '/textures/wood-floor-albedo.webp',
  woodFloorNormal: '/textures/wood-floor-normal.webp',
  woodFloorRoughness: '/textures/wood-floor-roughness.webp',
  frameWoodAlbedo: '/textures/frame-wood-albedo.webp',
  frameWoodNormal: '/textures/frame-wood-normal.webp',
  frameWoodRoughness: '/textures/frame-wood-roughness.webp',
  frameGoldNormal: '/textures/frame-gold-normal.webp',
  frameGoldRoughness: '/textures/frame-gold-roughness.webp',
  frameMatAlbedo: '/textures/frame-mat-albedo.webp',
  frostingNormal: '/textures/frosting-normal.webp',
  fabricWeave: '/textures/fabric-weave.webp',
} as const;
