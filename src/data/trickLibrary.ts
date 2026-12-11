import type { ProTrick } from '../types/blueprint';

const TRICK_STORAGE_KEY = 'petit-planet-architect:pro-tricks:v1';

export const DEFAULT_PRO_TRICKS: ProTrick[] = [
  {
    id: 'trick-waterfall-weight',
    title: 'Waterfall Visual Weight & Shoulder Framing',
    category: 'waterfall',
    description:
      'Never leave a waterfall on bare cliff edges: anchor both flanks with Mossy Waterfall Boulders, Layered Evergreen Shrubs, mossy catch-pool decals, and a warm Stone Lantern near the mist.',
    sourceCreator: 'Master Builder Core',
    enabled: true,
  },
  {
    id: 'trick-house-grounding',
    title: 'Structure Foundation Grounding Skirt',
    category: 'grounding',
    description:
      'Root cottages, neighbor houses, and pavilions into the terrain using 1×1 Cliff Shrubs, Wildflower patches, and a curved entry path apron rather than dropping them onto empty flat turf.',
    sourceCreator: 'Master Builder Core',
    enabled: true,
  },
  {
    id: 'trick-botanical-ribbons',
    title: 'Organized Botanical Ribbons & Checkerboards',
    category: 'botanical',
    description:
      'Use compact BotanicalZone patterns (rainbow_rows, color_stripes, checkerboard) for dense 50–150+ flower gardens and forest_grove zones for lush woodland backdrops without exploding load.',
    sourceCreator: 'Master Builder Core',
    enabled: true,
  },
  {
    id: 'trick-twilight-rhythm',
    title: 'Twilight Lantern Sightline Rhythm',
    category: 'lighting',
    description:
      'Space warm Stone Lanterns and Campfires at bridge ends, ramp bases, and path bends every 6–9 tiles so twilight and winter snow views glow like a storybook village.',
    sourceCreator: 'Master Builder Core',
    enabled: true,
  },
  {
    id: 'trick-beach-framing',
    title: 'Beachfront Edge Respect & Palm Framing',
    category: 'chunk_load',
    description:
      'On outer Beach chunks (items only, zero terrain edits), create depth using inland Layer 2 bluffs behind the shoreline and Coastal Palm clusters + striped Market Stalls along the sand.',
    sourceCreator: '1:1 Planet Calibration',
    enabled: true,
  },
];

export function loadProTricks(): ProTrick[] {
  try {
    const raw = localStorage.getItem(TRICK_STORAGE_KEY);
    if (!raw) return DEFAULT_PRO_TRICKS;
    const parsed = JSON.parse(raw) as ProTrick[];
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_PRO_TRICKS;
    return parsed.map((t) =>
      t.id === 'trick-beach-framing'
        ? { ...t, description: t.description.replace(/Layer 11/g, 'Layer 2') }
        : t
    );
  } catch {
    return DEFAULT_PRO_TRICKS;
  }
}

export function saveProTricks(tricks: ProTrick[]): void {
  try {
    localStorage.setItem(TRICK_STORAGE_KEY, JSON.stringify(tricks));
  } catch {
    // ignore
  }
}
