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
    triangles: 15574,
    sizeBytes: 745608,
    license: 'Original Project Asset',
    namedNodes: ['Room_WoodFloor', 'Room_OuterSkirt', 'Room_Rug', 'Room_BackWall', 'Room_CakeTable', 'Room_NeonHalo'],
  },
  magicalArchStage: {
    id: 'magical-arch-stage',
    path: '/models/environments/magical-arch-stage.glb',
    status: 'ready',
    triangles: 4352,
    sizeBytes: 194452,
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
    triangles: 3752,
    sizeBytes: 40172,
    license: 'Original Project Asset',
    namedNodes: ['Balloon_Single', 'Balloon_Cluster'],
  },
  birthdayCake: {
    id: 'birthday-cake',
    path: '/models/props/birthday-cake.glb',
    status: 'ready',
    triangles: 13676,
    sizeBytes: 213384,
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
    triangles: 3200,
    sizeBytes: 118300,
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
    triangles: 3428,
    sizeBytes: 338188,
    license: 'Original Project Asset',
    namedNodes: ['Frame_Matte', 'Frame_Back', 'PhotoSurface'],
  },
  decorativeProps: {
    id: 'decorative-props',
    path: '/models/props/decorative-props.glb',
    status: 'ready',
    triangles: 4655,
    sizeBytes: 279932,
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
  woodFloorRoughness: '/textures/wood-floor-roughness.webp',
  frostingNormal: '/textures/frosting-normal.webp',
  fabricWeave: '/textures/fabric-weave.webp',
} as const;
