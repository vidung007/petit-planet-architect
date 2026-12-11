import {
  BOTANICAL_VILLAGE_PLAN,
  COASTAL_BEACH_PLAN,
  ENDGAME_SANCTUARY_PLAN,
} from './curatedBlueprints';
import type { PlanetMasterPlan } from '../types/blueprint';

const MASTER_PLAN_STORAGE_KEY = 'petit-planet-architect:master-plan:v1';

export const DEFAULT_PLANET_MASTER_PLAN: PlanetMasterPlan = {
  id: 'planet-starlight-sanctuary',
  name: 'Starlight Sanctuary Planet',
  tagline: 'Cohesive 1:1 full-planet layout uniting Central Plaza waterfalls, Botanical Gardens, and South Beach Boardwalk',
  masterPrompt:
    'A cohesive storybook starlight world with a terraced Japanese waterfall sanctuary at the central Luca Arbor plaza, organized botanical flower gardens & a 5-neighbor village to the northwest, a quiet twilight forest ridge to the north, a cozy artisan village to the east, and a sunlit palm boardwalk along the south beach.',
  progressionTier: 'endgame_lv23',
  totalNeighborHouses: 7,
  themePalette: [
    { name: 'Luca Starlight', hex: '#38bdf8', role: 'Central plaza glow' },
    { name: 'Warm Cedar', hex: '#c88c5c', role: 'Trails, bridges & ramps' },
    { name: 'Sakura Rose', hex: '#f472b6', role: 'Botanical & blossom accents' },
    { name: 'Lantern Amber', hex: '#fbbf24', role: 'Twilight warmth' },
  ],
  districts: [
    {
      id: 'dist-central-plaza',
      name: 'Central Luca Plaza & Falls',
      role: 'Core Hub & Waterfall Sanctuary',
      summary: 'Glowing Luca Arbor anchor framed by a 3-tier waterfall sanctuary, wooden bridge, and lantern lounge.',
      districtPrompt:
        'Central Luca Arbor Plaza with a 3-tier Japanese waterfall sanctuary to the NE, curved wooden bridge, artisan market corner, and warm lanterns.',
      region: {
        startChunkX: 4,
        startChunkY: 4,
        chunksW: 2,
        chunksH: 2,
        label: 'Central Luca Arbor Plaza',
      },
      assignedNeighbors: 1,
      accentHex: '#38bdf8',
      connections: ['North Ridge', 'NW Botanical Village', 'South Beach Boardwalk'],
      blueprintId: ENDGAME_SANCTUARY_PLAN.id,
    },
    {
      id: 'dist-nw-botanical',
      name: 'Botanical Gardens & Village',
      role: 'High-Density Flora & 5 Neighbors',
      summary: '126+ rainbow & checkerboard botanical flowers, dense pine/blossom woodland, and 5 load-balanced neighbor homes.',
      districtPrompt:
        'Lush botanical conservatory with rainbow & checkerboard flower gardens, mixed woodland grove, and 5 neighbor houses spread across 4 inland chunks.',
      region: {
        startChunkX: 2,
        startChunkY: 2,
        chunksW: 2,
        chunksH: 2,
        label: 'NW Botanical District',
      },
      assignedNeighbors: 5,
      accentHex: '#f472b6',
      connections: ['Central Luca Plaza & Falls', 'West Coastal Cove'],
      blueprintId: BOTANICAL_VILLAGE_PLAN.id,
    },
    {
      id: 'dist-south-beach',
      name: 'Sunset South Beach Boardwalk',
      role: 'Items-Only Coastal Promenade',
      summary: 'Inland Layer 2 tea-pavilion bluff overlooking sandy South Beach stalls, campfire lounge, and coastal palms.',
      districtPrompt:
        'Coastal beach boardwalk with an inland Layer 2 sea-view pavilion bluff and sandy South Beach items-only palm & campfire promenade.',
      region: {
        startChunkX: 4,
        startChunkY: 7,
        chunksW: 2,
        chunksH: 2,
        label: 'South Coastal Beach',
      },
      assignedNeighbors: 0,
      accentHex: '#f59e0b',
      connections: ['Central Luca Plaza & Falls'],
      blueprintId: COASTAL_BEACH_PLAN.id,
    },
    {
      id: 'dist-east-highlands',
      name: 'Eastern Orchard & Craft Quarter',
      role: 'Orchards, Crafting & Neighbors',
      summary: 'Sunlit fruit orchards, neighbor hillside cottages, Glenn’s Shop square, and curving sandstone trails.',
      districtPrompt:
        'Eastern hillside artisan village with 1–2 neighbor houses, terraced fruit tree groves, stone lanterns, cozy café stalls, and curving paths connecting west toward the Central Plaza.',
      region: {
        startChunkX: 6,
        startChunkY: 3,
        chunksW: 2,
        chunksH: 2,
        label: 'East Artisan District',
      },
      assignedNeighbors: 1,
      accentHex: '#34d399',
      connections: ['Central Luca Plaza & Falls', 'East Beachfront'],
    },
    {
      id: 'dist-north-ridge',
      name: 'Northern Starlight Overlook',
      role: 'Half-Row Shore & Quiet Retreat',
      summary: 'Tranquil northern horizon ridge along the 16×8 shore with elevated viewing cliffs inland and stargazing lanterns.',
      districtPrompt:
        'Serene northern stargazing overlook along the 16×8 top shore (items only on row 0!) backed by Layer 2–3 inland pine groves, curved stone walkways, and warm lanterns.',
      region: {
        startChunkX: 4,
        startChunkY: 0,
        chunksW: 2,
        chunksH: 2,
        label: 'North Half-Row Overlook',
      },
      assignedNeighbors: 0,
      accentHex: '#a78bfa',
      connections: ['Central Luca Plaza & Falls'],
    },
    {
      id: 'dist-west-beach',
      name: 'Western Lantern Cove',
      role: 'Beachfront Café & Sea Garden',
      summary: 'Relaxed western sandy beach decorated with coastal palms, café tables, and inland wildflower meadows.',
      districtPrompt:
        'Cozy western beachfront cove with coastal palms, lantern café seating on the sandy Beach edge (no terrain sculpting on x=0..15!) and lush inland flower gardens on x=16..31.',
      region: {
        startChunkX: 0,
        startChunkY: 4,
        chunksW: 2,
        chunksH: 2,
        label: 'West Beach Cove',
      },
      assignedNeighbors: 0,
      accentHex: '#2dd4bf',
      connections: ['NW Botanical Gardens', 'Central Luca Plaza & Falls'],
    },
  ],
  createdAt: '2026-12-11T04:42:00Z',
};

export function loadPlanetMasterPlan(): PlanetMasterPlan {
  try {
    const raw = localStorage.getItem(MASTER_PLAN_STORAGE_KEY);
    if (!raw) return DEFAULT_PLANET_MASTER_PLAN;
    const parsed = JSON.parse(raw) as PlanetMasterPlan;
    if (!parsed || !Array.isArray(parsed.districts) || parsed.districts.length === 0) {
      return DEFAULT_PLANET_MASTER_PLAN;
    }
    if (parsed.id === DEFAULT_PLANET_MASTER_PLAN.id) {
      return {
        ...parsed,
        districts: parsed.districts.map((d) => ({
          ...d,
          summary: d.summary.replace(/Layer 11–12/g, 'Layer 2–3').replace(/Layer 11/g, 'Layer 2'),
          districtPrompt: d.districtPrompt
            .replace(/Layer 11–12/g, 'Layer 2–3')
            .replace(/Layer 11/g, 'Layer 2'),
        })),
      };
    }
    return parsed;
  } catch {
    return DEFAULT_PLANET_MASTER_PLAN;
  }
}

export function savePlanetMasterPlan(plan: PlanetMasterPlan): void {
  try {
    localStorage.setItem(MASTER_PLAN_STORAGE_KEY, JSON.stringify(plan));
  } catch {
    // ignore storage quota errors
  }
}
