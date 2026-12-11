import type {
  BlueprintPlan,
  ElevationTile,
  GamePack,
  PathTile,
  PlanetMasterPlan,
  WaterTile,
} from '../types/blueprint';
import { CURATED_BLUEPRINTS } from './curatedBlueprints';
import { PETIT_PLANET_PACK } from './petitPlanetPack';
import { DEFAULT_PLANET_MASTER_PLAN } from './planetStore';

function rectElev(x0: number, y0: number, w: number, h: number, layer: number): ElevationTile[] {
  const out: ElevationTile[] = [];
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      out.push({ x, y, layer });
    }
  }
  return out;
}

function mergeElev(...groups: ElevationTile[][]): ElevationTile[] {
  const m = new Map<string, ElevationTile>();
  for (const g of groups) for (const t of g) m.set(`${t.x},${t.y}`, t);
  return Array.from(m.values());
}

function waterBox(x0: number, y0: number, w: number, h: number, layer = 1): WaterTile[] {
  const out: WaterTile[] = [];
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      out.push({ x, y, kind: 'river', layer });
    }
  }
  return out;
}

function makePaths(
  coords: [number, number][],
  pathId: string,
  rounded: Record<string, ('NW' | 'NE' | 'SW' | 'SE')[]> = {},
  decals: Record<string, string> = {}
): PathTile[] {
  return coords.map(([x, y]) => {
    const k = `${x},${y}`;
    return {
      x,
      y,
      pathId,
      ...(rounded[k] ? { roundedCorners: rounded[k] } : {}),
      ...(decals[k] ? { decalId: decals[k] } : {}),
    };
  });
}

// ============================================================================
// 2. GENSHIN IMPACT — SERENITEA POT PACK
// ============================================================================
export const SERENITEA_POT_PACK: GamePack = {
  packId: 'serenitea-pot',
  name: 'Genshin Impact · Serenitea Pot',
  shortName: 'Serenitea Pot',
  accentHex: '#f59e0b',
  budgetLabel: 'Exterior Load',
  version: '1.0.0',
  calibrationNote:
    'Exterior island sector modeled on 16×16 buildable zones with 10,000 Exterior Load cap per realm sector, Sub-Space Boulder landforms (Layers 2–6), Companion Load awareness (1,200 each), and sinking/floating courtyard sightlines.',
  worldGrid: {
    baseElevationLayer: 1,
    maxHighlandDelta: 5,
    highlandShrinkEveryNLevels: 0,
    defaultChunkSize: 16,
    hasBeachPerimeter: false,
    planetChunksWide: 6,
    planetChunkRows: 6,
    topRowHalfHeightTiles: 0,
    totalPlanetWidthTiles: 96,
    totalPlanetHeightTiles: 96,
    maxNeighborHousesBase: 8,
    maxNeighborHousesEndgame: 8,
    chunkAreaLoadCap: 10000,
    safeLoadTarget: 8500,
    warningThreshold: 8000,
  },
  tiers: [
    {
      id: 'early',
      label: 'Trust Rank 1–4 · Starter Realm',
      lucaArborRange: 'Trust Rank 1–4',
      unlockedModes: ['prep', 'items'],
      summary: 'Mansion courtyard, basic furnishings, and load-conscious pine & lantern framing.',
    },
    {
      id: 'mid_lv14',
      label: 'Trust Rank 5–7 · Courtyards & Sets',
      lucaArborRange: 'Trust Rank 5–7',
      unlockedModes: ['prep', 'path', 'items'],
      summary: 'Unlocks Realm paving slabs, Gift Sets, and companion load balancing.',
    },
    {
      id: 'endgame_lv23',
      label: 'Trust Rank 8–10 · Full Landforms & Water',
      lucaArborRange: 'Trust Rank 8–10',
      unlockedModes: ['prep', 'terrain_water', 'terrain_cliff', 'path', 'items'],
      summary: 'Full Sub-Space Boulders, Floating Abode terraces, koi ponds, and multi-tier Liyue/Inazuma shrines.',
    },
  ],
  pathTools: PETIT_PLANET_PACK.pathTools,
  brushSizes: [1, 4, 9],
  itemSubtabs: PETIT_PLANET_PACK.itemSubtabs,
  paths: [
    { id: 'stone_slab', name: 'Liyue Courtyard Flagstone', color: '#cbd5e1', stroke: '#64748b', sproutCompatible: false, unlockTier: 'mid_lv14', source: 'Realm Depot' },
    { id: 'sandstone_cobble', name: 'Sub-Space Waystone', color: '#d6c19a', stroke: '#8c7651', sproutCompatible: false, unlockTier: 'mid_lv14', source: 'Realm Depot' },
    { id: 'wood_round', name: 'Inazuma Cedar Stepping', color: '#b78968', stroke: '#6e4d35', sproutCompatible: true, unlockTier: 'mid_lv14', source: 'Realm Depot' },
  ],
  decals: [
    { id: 'fallen_petals', name: 'Sakura Petals', color: '#f472b6', symbol: '✿', unlockTier: 'mid_lv14' },
    { id: 'moss_edge', name: 'Courtyard Moss', color: '#4ade80', symbol: '❖', unlockTier: 'mid_lv14' },
    { id: 'stepping_pebbles', name: 'Jade Pebbles', color: '#94a3b8', symbol: '•', unlockTier: 'mid_lv14' },
  ],
  catalog: [
    { id: 'sp_mansion', name: 'Liyue Estate Mansion', subtab: 'Outdoor', kind: 'structure', w: 5, h: 4, areaLoad: 1950, loadConfidence: 'verified', maxPerPlanet: 1, unlockTier: 'early', source: 'Realm Layout Default', color: '#d97706', description: 'Main Serenitea Pot manor (1 per realm).' },
    { id: 'sp_pavilion', name: 'Clear-Water Tea Pavilion', subtab: 'Outdoor', kind: 'structure', w: 3, h: 3, areaLoad: 640, loadConfidence: 'verified', unlockTier: 'mid_lv14', source: 'Realm Depot Blueprint', craftRecipe: [{ material: 'Sandbearer Wood', count: 18 }, { material: 'White Iron Chunk', count: 6 }], color: '#b45309', description: 'Open-sided carved Liyue lookout pavilion.' },
    { id: 'sp_companion', name: 'Companion Character Spot', subtab: 'Outdoor', kind: 'landmark', w: 1, h: 1, areaLoad: 1200, loadConfidence: 'verified', maxPerPlanet: 8, unlockTier: 'early', source: 'Companions Menu', color: '#38bdf8', description: 'Heavy 1,200 Load character anchor—spread across islands!' },
    { id: 'simple_wooden_bridge', name: 'Arched Bamboo Footbridge', subtab: 'Outdoor', kind: 'bridge', w: 4, h: 1, areaLoad: 290, loadConfidence: 'verified', unlockTier: 'endgame_lv23', source: 'Realm Depot', craftRecipe: [{ material: 'Bamboo Segment', count: 12 }], color: '#b45309', description: '4-tile arched bridge over koi pools.' },
    { id: 'simple_wooden_ramp', name: 'Carved Stone Landform Steps', subtab: 'Outdoor', kind: 'ramp', w: 3, h: 1, areaLoad: 240, loadConfidence: 'verified', unlockTier: 'endgame_lv23', source: 'Realm Depot', craftRecipe: [{ material: 'White Iron Chunk', count: 8 }], color: '#94a3b8', description: '3-tile stone stairway linking Sub-Space Boulder tiers.' },
    { id: 'sp_pine', name: 'Qingce Cypress & Pine', subtab: 'Greenery', kind: 'tree', w: 2, h: 2, areaLoad: 160, loadConfidence: 'verified', unlockTier: 'early', source: 'Realm Depot', color: '#15803d', description: 'Low-load vertical evergreen repeat—reusing identical trees saves Exterior Load!' },
    { id: 'sp_sakura', name: 'Narukami Sakura Tree', subtab: 'Greenery', kind: 'tree', w: 2, h: 2, areaLoad: 210, loadConfidence: 'verified', unlockTier: 'mid_lv14', source: 'Realm Depot', color: '#ec4899', description: 'Pink Inazuma focal canopy.' },
    { id: 'sp_lantern', name: 'Adeptus Stone Lantern', subtab: 'Decor', kind: 'lighting', w: 1, h: 1, areaLoad: 85, loadConfidence: 'verified', unlockTier: 'early', source: 'Tubby Blueprint', craftRecipe: [{ material: 'Iron Chunk', count: 4 }], color: '#fbbf24', description: 'Warm amber twilight focal light.' },
    { id: 'sp_tea_table', name: 'Pine Courtyard Tea Table', subtab: 'Basic Furniture', kind: 'furniture', w: 2, h: 2, areaLoad: 145, loadConfidence: 'verified', unlockTier: 'early', source: 'Tubby Blueprint', color: '#a16207', description: 'Social centerpiece for courtyard vignettes.' },
    { id: 'sp_boulder', name: 'Mossy Sub-Space Rock', subtab: 'Outdoor', kind: 'rock', w: 1, h: 1, areaLoad: 55, loadConfidence: 'verified', unlockTier: 'early', source: 'Realm Depot', color: '#64748b', description: 'Grounds pavilion steps and pond edges.' },
    { id: 'sp_shrub', name: 'Jade Leaf Courtyard Shrub', subtab: 'Greenery', kind: 'decor', w: 1, h: 1, areaLoad: 50, loadConfidence: 'verified', unlockTier: 'early', source: 'Realm Depot', color: '#22c55e', description: 'Softens straight courtyard seams.' },
  ],
  designHeuristics: [
    { id: 'sp_repeat', name: 'Duplicate-Tree Load Discount', rule: 'Repeat 2–3 core tree species rather than 10 unique ones—Genshin reduces Exterior Load on repeated identical furnishings.', whyItWorks: 'Maximizes lushness inside the strict 10,000 Load budget.' },
    { id: 'sp_companion_cap', name: 'Spread 1,200-Load Companions', rule: 'Place at most 1–2 Companions per sector so they do not starve architectural decor load.', whyItWorks: 'Companions consume massive Exterior Load.' },
    { id: 'sp_layers', name: 'Sub-Space Boulder Framing', rule: 'Frame courtyards with Layer 2–3 terraced boulder backdrops and warm amber stone lanterns.', whyItWorks: 'Creates classic Liyue/Inazuma vertical drama.' },
  ],
};

const SERENITEA_STARTER: BlueprintPlan = {
  id: 'pack-serenitea-liyue-courtyard',
  title: 'Liyue Emerald Courtyard & Koi Bridge',
  tagline: 'Trust Rank 10 Serenitea Pot layout with Sub-Space Boulder overlook, koi pool, and load-safe Companion framing',
  prompt: 'Tranquil Liyue emerald courtyard with a Sub-Space Boulder tea pavilion overlook, arched koi bridge, sakura & cypress groves, and warm stone lanterns.',
  gamePackId: 'serenitea-pot',
  gamePackVersion: '1.0.0',
  progressionTier: 'endgame_lv23',
  gridWidth: 32,
  gridHeight: 32,
  chunkSize: 16,
  chunkOriginOffset: { x: 0, y: 0 },
  baseLayer: 1,
  planetRegion: { startChunkX: 2, startChunkY: 2, chunksW: 2, chunksH: 2, label: 'Emerald Peak Sector' },
  themePalette: [
    { name: 'Adeptus Gold', hex: '#f59e0b', role: 'Lanterns & roofs' },
    { name: 'Jade Flagstone', hex: '#cbd5e1', role: 'Courtyard walks' },
    { name: 'Sakura Rose', hex: '#ec4899', role: 'Canopy accent' },
  ],
  focalPoint: { x: 22, y: 4, label: 'Clear-Water Tea Pavilion Terrace' },
  layers: {
    elevation: mergeElev(rectElev(18, 2, 12, 8, 2), rectElev(20, 3, 8, 4, 3)),
    water: waterBox(10, 6, 4, 7, 1),
    paths: makePaths(
      [
        [7, 9], [8, 9], [9, 9], [14, 9], [15, 9], [16, 9], [17, 9],
        [9, 10], [9, 11], [9, 12], [10, 13], [11, 13], [12, 13], [13, 13], [14, 13],
      ],
      'stone_slab',
      { '9,9': ['SE'], '9,12': ['SW'], '14,13': ['SE'] },
      { '9,10': 'fallen_petals', '15,9': 'moss_edge', '12,13': 'stepping_pebbles' }
    ),
    objects: [
      { id: 'sp-o1', catalogId: 'sp_mansion', name: 'Liyue Estate Mansion', subtab: 'Outdoor', kind: 'structure', x: 2, y: 3, w: 5, h: 4, layer: 1, rotation: 0, areaLoad: 1950 },
      { id: 'sp-o2', catalogId: 'simple_wooden_bridge', name: 'Arched Bamboo Footbridge', subtab: 'Outdoor', kind: 'bridge', x: 10, y: 9, w: 4, h: 1, layer: 1, rotation: 0, areaLoad: 290 },
      { id: 'sp-o3', catalogId: 'simple_wooden_ramp', name: 'Carved Stone Landform Steps', subtab: 'Outdoor', kind: 'ramp', x: 15, y: 7, w: 3, h: 1, layer: 1, rotation: 0, areaLoad: 240 },
      { id: 'sp-o4', catalogId: 'sp_pavilion', name: 'Clear-Water Tea Pavilion', subtab: 'Outdoor', kind: 'structure', x: 21, y: 3, w: 3, h: 3, layer: 3, rotation: 0, areaLoad: 640 },
      { id: 'sp-o5', catalogId: 'sp_companion', name: 'Companion Character Spot', subtab: 'Outdoor', kind: 'landmark', x: 25, y: 4, w: 1, h: 1, layer: 3, rotation: 0, areaLoad: 1200 },
      { id: 'sp-o6', catalogId: 'sp_tea_table', name: 'Pine Courtyard Tea Table', subtab: 'Basic Furniture', kind: 'furniture', x: 19, y: 18, w: 2, h: 2, layer: 1, rotation: 0, areaLoad: 145 },
      { id: 'sp-o7', catalogId: 'sp_pine', name: 'Qingce Cypress & Pine', subtab: 'Greenery', kind: 'tree', x: 2, y: 11, w: 2, h: 2, layer: 1, rotation: 0, areaLoad: 160 },
      { id: 'sp-o8', catalogId: 'sp_sakura', name: 'Narukami Sakura Tree', subtab: 'Greenery', kind: 'tree', x: 5, y: 13, w: 2, h: 2, layer: 1, rotation: 0, areaLoad: 210 },
      { id: 'sp-o9', catalogId: 'sp_pine', name: 'Qingce Cypress & Pine', subtab: 'Greenery', kind: 'tree', x: 27, y: 7, w: 2, h: 2, layer: 2, rotation: 0, areaLoad: 160 },
      { id: 'sp-o10', catalogId: 'sp_lantern', name: 'Adeptus Stone Lantern', subtab: 'Decor', kind: 'lighting', x: 9, y: 8, w: 1, h: 1, layer: 1, rotation: 0, areaLoad: 85 },
      { id: 'sp-o11', catalogId: 'sp_lantern', name: 'Adeptus Stone Lantern', subtab: 'Decor', kind: 'lighting', x: 14, y: 8, w: 1, h: 1, layer: 1, rotation: 0, areaLoad: 85 },
      { id: 'sp-o12', catalogId: 'sp_boulder', name: 'Mossy Sub-Space Rock', subtab: 'Outdoor', kind: 'rock', x: 19, y: 8, w: 1, h: 1, layer: 2, rotation: 0, areaLoad: 55 },
      { id: 'sp-o13', catalogId: 'sp_shrub', name: 'Jade Leaf Courtyard Shrub', subtab: 'Greenery', kind: 'decor', x: 7, y: 6, w: 1, h: 1, layer: 1, rotation: 0, areaLoad: 50 },
    ],
  },
  vignettes: [],
  chapters: [
    {
      id: 'sp-ch-1',
      mode: 'terrain_water',
      modeSlotLabel: 'Realm Water & Koi Pool',
      title: 'Frame the Central Koi Waterway',
      summary: 'Establish the 4-tile-wide koi pond separating the Mansion courtyard from the terraced boulder garden.',
      requiresTier: 'endgame_lv23',
      steps: [
        { id: 'sp-st-1', title: 'Place Koi Pool (10,6)–(13,12)', instruction: 'Keep the pool 4 tiles wide across x=10..13 so the Arched Bamboo Footbridge anchors cleanly on both banks.', layerTarget: 1, tileRegion: { x: 10, y: 6, w: 4, h: 7 } },
      ],
    },
    {
      id: 'sp-ch-2',
      mode: 'terrain_cliff',
      modeSlotLabel: 'Sub-Space Boulders',
      title: 'Stack the 2-Tier Tea Pavilion Overlook',
      summary: 'Layer Sub-Space Boulders up to Layer 3 in NE for vertical Liyue silhouette framing.',
      requiresTier: 'endgame_lv23',
      steps: [
        { id: 'sp-st-2', title: 'Build Layer 2 Base & Layer 3 Overlook', instruction: 'Set Layer 2 boulders across (18,2)–(29,9) and step inward to Layer 3 across (20,3)–(27,6).', layerTarget: 3, tileRegion: { x: 18, y: 2, w: 12, h: 8 } },
      ],
    },
    {
      id: 'sp-ch-3',
      mode: 'items',
      modeSlotLabel: 'Furnishings & Companion',
      title: 'Place Mansion, Pavilion, Bridge & Lanterns',
      summary: 'Keep Companions isolated on the upper terrace so Exterior Load stays green.',
      requiresTier: 'early',
      steps: [
        { id: 'sp-st-3', title: 'Anchor Estate Mansion, Bridge & Tea Pavilion', instruction: 'Place the Liyue Estate Mansion at (2,3), Bamboo Bridge at (10,9), Stone Steps at (15,7), and Tea Pavilion at (21,3) on Layer 3.', itemSubtab: 'Outdoor', highlightObjectIds: ['sp-o1', 'sp-o2', 'sp-o3', 'sp-o4', 'sp-o5'] },
      ],
    },
  ],
  designNotes: ['Uses repeated Qingce Cypress & Pine to maximize Genshin Exterior Load efficiency while framing the Liyue Pavilion.'],
  createdAt: '2026-12-11T13:00:00Z',
  source: 'curated',
};

// ============================================================================
// 3. ANIMAL CROSSING: NEW HORIZONS PACK
// ============================================================================
export const ANIMAL_CROSSING_PACK: GamePack = {
  packId: 'animal-crossing',
  name: 'Animal Crossing: New Horizons',
  shortName: 'Animal Crossing',
  accentHex: '#34d399',
  budgetLabel: 'Acre Density',
  version: '1.0.0',
  calibrationNote:
    '16×16 Acre grid with authentic ACNH Island Designer rules: Ground (Layer 1) + up to 3 cliff tiers (Layers 2–4), rounded custom paths, 10 max Villager Homes, and unique Museum / Nook’s Cranny landmarks.',
  worldGrid: {
    baseElevationLayer: 1,
    maxHighlandDelta: 3,
    highlandShrinkEveryNLevels: 0,
    defaultChunkSize: 16,
    hasBeachPerimeter: false,
    planetChunksWide: 7,
    planetChunkRows: 6,
    topRowHalfHeightTiles: 0,
    totalPlanetWidthTiles: 112,
    totalPlanetHeightTiles: 96,
    maxNeighborHousesBase: 10,
    maxNeighborHousesEndgame: 10,
    chunkAreaLoadCap: 10000,
    safeLoadTarget: 8500,
    warningThreshold: 8000,
  },
  tiers: [
    { id: 'early', label: 'Starter Tent & Shops', lucaArborRange: '0–1 Stars', unlockedModes: ['prep', 'items'], summary: 'Core island zoning before Island Designer unlocks.' },
    { id: 'mid_lv14', label: '3-Star · Pathing & Bridges', lucaArborRange: '3 Stars', unlockedModes: ['prep', 'path', 'items'], summary: 'Custom curved paths, hedges, and hybrid flower beds.' },
    { id: 'endgame_lv23', label: '5-Star · Full Waterscaping & Cliffs', lucaArborRange: '5 Stars', unlockedModes: ['prep', 'terrain_water', 'terrain_cliff', 'path', 'items'], summary: 'Full 3-tier cliff construction, waterfalls, inclines, and bridges.' },
  ],
  pathTools: PETIT_PLANET_PACK.pathTools,
  brushSizes: [1, 4, 9],
  itemSubtabs: PETIT_PLANET_PACK.itemSubtabs,
  paths: [
    { id: 'rustic_dirt', name: 'Custom Organic Dirt Path', color: '#c88c5c', stroke: '#7c4f2b', sproutCompatible: true, unlockTier: 'mid_lv14', source: 'Island Designer' },
    { id: 'sandstone_cobble', name: 'Terracotta Tile', color: '#d97757', stroke: '#9a3412', sproutCompatible: false, unlockTier: 'mid_lv14', source: 'Nook Miles' },
    { id: 'stone_slab', name: 'Arched Stone Path', color: '#cbd5e1', stroke: '#64748b', sproutCompatible: false, unlockTier: 'mid_lv14', source: 'Nook Miles' },
  ],
  decals: [
    { id: 'leaf_trail', name: 'Clover Patch', color: '#4ade80', symbol: '☘', unlockTier: 'mid_lv14' },
    { id: 'fallen_petals', name: 'Blossom Petals', color: '#f472b6', symbol: '✿', unlockTier: 'mid_lv14' },
    { id: 'stepping_pebbles', name: 'Pebble Scatter', color: '#94a3b8', symbol: '•', unlockTier: 'mid_lv14' },
  ],
  catalog: [
    { id: 'ac_museum', name: 'Island Museum', subtab: 'Outdoor', kind: 'structure', w: 4, h: 3, areaLoad: 1800, loadConfidence: 'verified', maxPerPlanet: 1, unlockTier: 'early', source: 'Blathers', color: '#94a3b8', description: 'Grand island museum centerpiece (1 per island).' },
    { id: 'ac_nooks', name: 'Nook’s Cranny', subtab: 'Outdoor', kind: 'structure', w: 4, h: 3, areaLoad: 1600, loadConfidence: 'verified', maxPerPlanet: 1, unlockTier: 'early', source: 'Timmy & Tommy', color: '#f59e0b', description: 'Cozy island general store (1 per island).' },
    { id: 'neighbor_house', name: 'Villager Home', subtab: 'Outdoor', kind: 'structure', w: 3, h: 3, areaLoad: 1400, loadConfidence: 'verified', maxPerPlanet: 10, unlockTier: 'early', source: 'Tom Nook Plots', color: '#fb7185', description: 'Up to 10 villager homes across your island.' },
    { id: 'simple_wooden_bridge', name: 'Zen Wooden Bridge', subtab: 'Outdoor', kind: 'bridge', w: 4, h: 1, areaLoad: 300, loadConfidence: 'verified', unlockTier: 'endgame_lv23', source: 'Tom Nook Infrastructure', craftRecipe: [{ material: 'Bells (k)', count: 228 }], color: '#b45309', description: '4-tile arched bridge over rivers.' },
    { id: 'simple_wooden_ramp', name: 'Natural Stone Incline', subtab: 'Outdoor', kind: 'ramp', w: 3, h: 1, areaLoad: 280, loadConfidence: 'verified', unlockTier: 'endgame_lv23', source: 'Tom Nook Infrastructure', craftRecipe: [{ material: 'Bells (k)', count: 168 }], color: '#94a3b8', description: '3-tile incline climbing into a cliff face.' },
    { id: 'ac_cedar', name: 'Cedar Tree', subtab: 'Greenery', kind: 'tree', w: 2, h: 2, areaLoad: 240, loadConfidence: 'verified', unlockTier: 'early', source: 'Nook’s Cranny', color: '#15803d', description: 'Tall northern evergreen silhouette.' },
    { id: 'ac_blossom', name: 'Hardwood / Cherry Tree', subtab: 'Greenery', kind: 'tree', w: 2, h: 2, areaLoad: 240, loadConfidence: 'verified', unlockTier: 'early', source: 'Nook’s Cranny', color: '#f472b6', description: 'Soft seasonal canopy.' },
    { id: 'ac_lamp', name: 'Curved Streetlamp', subtab: 'Decor', kind: 'lighting', w: 1, h: 1, areaLoad: 80, loadConfidence: 'verified', unlockTier: 'early', source: 'Nook Miles', color: '#fbbf24', description: 'Warm island dusk glow.' },
    { id: 'ac_shrub', name: 'Hydrangea Bush', subtab: 'Greenery', kind: 'decor', w: 1, h: 1, areaLoad: 55, loadConfidence: 'verified', unlockTier: 'early', source: 'Leif', color: '#38bdf8', description: 'Grounds villager fences and cliff bases.' },
  ],
  designHeuristics: [
    { id: 'ac_curves', name: 'Curved Cliff & Path Edges', rule: 'Round outer path corners and break up straight cliff walls with diagonal notches.', whyItWorks: 'Eliminates rigid grid blocks in ACNH’s top-down rolling-log camera.' },
    { id: 'ac_tiers', name: '3-Tier Cliff Framing', rule: 'Use Layer 2–3 cliffs behind the Museum and Villager neighborhoods with centered waterfalls.', whyItWorks: 'Creates natural sightline depth without blocking camera views.' },
  ],
};

const ACNH_STARTER: BlueprintPlan = {
  id: 'pack-acnh-crescent-falls',
  title: 'Crescent Falls Museum & Villager Acres',
  tagline: '5-Star ACNH 4-Acre layout with 3-tier waterfall backdrop, Zen Bridge, hybrid flower garden, and Villager hillside',
  prompt: 'Cozy 5-star Animal Crossing island hub with a tiered waterfall behind a hillside villager home, Zen wooden bridge, Museum courtyard, and hybrid flower garden.',
  gamePackId: 'animal-crossing',
  gamePackVersion: '1.0.0',
  progressionTier: 'endgame_lv23',
  gridWidth: 32,
  gridHeight: 32,
  chunkSize: 16,
  chunkOriginOffset: { x: 0, y: 0 },
  baseLayer: 1,
  planetRegion: { startChunkX: 2, startChunkY: 2, chunksW: 2, chunksH: 2, label: 'Central Acres B2–C3' },
  themePalette: [
    { name: 'Clover Green', hex: '#34d399', role: 'Natural island turf' },
    { name: 'Terracotta', hex: '#d97757', role: 'Curved plaza tile' },
    { name: 'Sakura Pink', hex: '#f472b6', role: 'Hybrid roses & trees' },
  ],
  focalPoint: { x: 24, y: 6, label: '3-Tier Crescent Waterfall' },
  layers: {
    elevation: mergeElev(rectElev(18, 2, 12, 8, 2), rectElev(20, 3, 8, 4, 3)),
    water: [
      { x: 24, y: 6, kind: 'waterfall', layer: 3, facing: 'S' },
      { x: 24, y: 7, kind: 'river', layer: 2 },
      { x: 24, y: 8, kind: 'river', layer: 2 },
      { x: 24, y: 9, kind: 'waterfall', layer: 2, facing: 'S' },
      ...waterBox(10, 6, 4, 7, 1),
    ],
    paths: makePaths(
      [
        [6, 9], [7, 9], [8, 9], [9, 9], [14, 9], [15, 9], [16, 9], [17, 9],
        [7, 10], [7, 11], [7, 12], [7, 13], [7, 14], [7, 15], [7, 16], [7, 17],
      ],
      'sandstone_cobble',
      { '7,9': ['NW'], '7,17': ['SW'] },
      { '7,11': 'leaf_trail', '15,9': 'fallen_petals' }
    ),
    botanicalZones: [
      { id: 'ac-bz-1', name: 'Hybrid Rose Garden', kind: 'flower_garden', pattern: 'rainbow_rows', x: 18, y: 22, w: 10, h: 5, layer: 1, palette: ['#f472b6', '#38bdf8', '#facc15', '#a78bfa'], density: 1.0, unitLoad: 20 },
    ],
    objects: [
      { id: 'ac-o1', catalogId: 'ac_museum', name: 'Island Museum', subtab: 'Outdoor', kind: 'structure', x: 2, y: 18, w: 4, h: 3, layer: 1, rotation: 0, areaLoad: 1800 },
      { id: 'ac-o2', catalogId: 'ac_nooks', name: 'Nook’s Cranny', subtab: 'Outdoor', kind: 'structure', x: 22, y: 16, w: 4, h: 3, layer: 1, rotation: 0, areaLoad: 1600 },
      { id: 'ac-o3', catalogId: 'neighbor_house', name: 'Villager Home', subtab: 'Outdoor', kind: 'structure', x: 2, y: 4, w: 3, h: 3, layer: 1, rotation: 0, areaLoad: 1400 },
      { id: 'ac-o4', catalogId: 'neighbor_house', name: 'Villager Home', subtab: 'Outdoor', kind: 'structure', x: 20, y: 3, w: 3, h: 3, layer: 3, rotation: 0, areaLoad: 1400 },
      { id: 'ac-o5', catalogId: 'simple_wooden_bridge', name: 'Zen Wooden Bridge', subtab: 'Outdoor', kind: 'bridge', x: 10, y: 9, w: 4, h: 1, layer: 1, rotation: 0, areaLoad: 300 },
      { id: 'ac-o6', catalogId: 'simple_wooden_ramp', name: 'Natural Stone Incline', subtab: 'Outdoor', kind: 'ramp', x: 15, y: 7, w: 3, h: 1, layer: 1, rotation: 0, areaLoad: 280 },
      { id: 'ac-o7', catalogId: 'ac_cedar', name: 'Cedar Tree', subtab: 'Greenery', kind: 'tree', x: 27, y: 2, w: 2, h: 2, layer: 2, rotation: 0, areaLoad: 240 },
      { id: 'ac-o8', catalogId: 'ac_blossom', name: 'Hardwood / Cherry Tree', subtab: 'Greenery', kind: 'tree', x: 6, y: 3, w: 2, h: 2, layer: 1, rotation: 0, areaLoad: 240 },
      { id: 'ac-o9', catalogId: 'ac_lamp', name: 'Curved Streetlamp', subtab: 'Decor', kind: 'lighting', x: 9, y: 8, w: 1, h: 1, layer: 1, rotation: 0, areaLoad: 80 },
      { id: 'ac-o10', catalogId: 'ac_shrub', name: 'Hydrangea Bush', subtab: 'Greenery', kind: 'decor', x: 6, y: 18, w: 1, h: 1, layer: 1, rotation: 0, areaLoad: 55 },
    ],
  },
  vignettes: [],
  chapters: [
    { id: 'ac-ch-1', mode: 'terrain_cliff', modeSlotLabel: 'Cliff Construction', title: 'Sculpt 2-Tier Villager Overlook & Falls', summary: 'Stay inside ACNH’s 3-tier cliff height cap (Layer 3 max here).', requiresTier: 'endgame_lv23', steps: [{ id: 'ac-st-1', title: 'Raise Layer 2–3 Cliff & Carve Waterfall', instruction: 'Build Layer 2 across (18,2)–(29,9), step inward to Layer 3 across (20,3)–(27,6), and cascade water down x=24.', layerTarget: 3, tileRegion: { x: 18, y: 2, w: 12, h: 8 } }] },
    { id: 'ac-ch-2', mode: 'items', modeSlotLabel: 'Buildings & Hybrids', title: 'Place Museum, Nook’s, Bridge & Hybrid Roses', summary: 'Anchor infrastructure first, then plant rainbow rose rows in SE.', requiresTier: 'early', steps: [{ id: 'ac-st-2', title: 'Anchor Infrastructure & Villagers', instruction: 'Place Museum (2,18), Nook’s Cranny (22,16), Zen Bridge (10,9), and Stone Incline (15,7).', itemSubtab: 'Outdoor', highlightObjectIds: ['ac-o1', 'ac-o2', 'ac-o5', 'ac-o6'] }] },
  ],
  designNotes: ['Strictly respects ACNH’s 3-tier cliff cap (maxHighlandDelta = 3) and 16×16 Acre grid.'],
  createdAt: '2026-12-11T13:02:00Z',
  source: 'curated',
};

// ============================================================================
// 4. STARDEW VALLEY — STANDARD FARM PACK
// ============================================================================
export const STARDEW_VALLEY_PACK: GamePack = {
  packId: 'stardew-valley',
  name: 'Stardew Valley · Standard Farm',
  shortName: 'Stardew Valley',
  accentHex: '#a3e635',
  budgetLabel: 'Farm Complexity',
  version: '1.0.0',
  calibrationNote:
    'Flat Layer 1 Farm layout (maxHighlandDelta = 0) built around 5×5 Iridium Sprinkler blocks, Deluxe Barn/Coop pasture zones, Artisan Sheds, Greenhouse, and Stepping Stone farm roads.',
  worldGrid: {
    baseElevationLayer: 1,
    maxHighlandDelta: 0,
    highlandShrinkEveryNLevels: 0,
    defaultChunkSize: 16,
    hasBeachPerimeter: false,
    planetChunksWide: 5,
    planetChunkRows: 4,
    topRowHalfHeightTiles: 0,
    totalPlanetWidthTiles: 80,
    totalPlanetHeightTiles: 64,
    maxNeighborHousesBase: 3,
    maxNeighborHousesEndgame: 3,
    chunkAreaLoadCap: 10000,
    safeLoadTarget: 8500,
    warningThreshold: 8000,
  },
  tiers: [
    { id: 'early', label: 'Year 1 · Starter Farm', lucaArborRange: 'Year 1', unlockedModes: ['prep', 'items'], summary: 'Basic crops, Coop, and tree-tapper planning.' },
    { id: 'mid_lv14', label: 'Year 2 · Quality Sprinklers & Paths', lucaArborRange: 'Year 2', unlockedModes: ['prep', 'path', 'items'], summary: 'Cobble roads, Barn/Coop paddocks, and Sheds.' },
    { id: 'endgame_lv23', label: 'Year 3+ · Iridium & Perfection', lucaArborRange: 'Year 3+', unlockedModes: ['prep', 'terrain_water', 'path', 'items'], summary: 'Full Iridium Sprinkler grids, Fish Ponds, Greenhouse, and Artisan hubs.' },
  ],
  pathTools: PETIT_PLANET_PACK.pathTools,
  brushSizes: [1, 4, 9],
  itemSubtabs: PETIT_PLANET_PACK.itemSubtabs,
  paths: [
    { id: 'stone_slab', name: 'Stepping Stone Path', color: '#94a3b8', stroke: '#475569', sproutCompatible: false, unlockTier: 'mid_lv14', source: 'Robin Recipe' },
    { id: 'wood_round', name: 'Weathered Floor', color: '#b78968', stroke: '#6e4d35', sproutCompatible: false, unlockTier: 'mid_lv14', source: 'Dwarf Recipe' },
    { id: 'sandstone_cobble', name: 'Brick Floor', color: '#c27858', stroke: '#7c2d12', sproutCompatible: false, unlockTier: 'mid_lv14', source: 'Robin Recipe' },
  ],
  decals: [
    { id: 'stepping_pebbles', name: 'Gravel Accent', color: '#cbd5e1', symbol: '•', unlockTier: 'mid_lv14' },
    { id: 'leaf_trail', name: 'Wild Grass Tuft', color: '#4ade80', symbol: '☘', unlockTier: 'mid_lv14' },
  ],
  catalog: [
    { id: 'sv_farmhouse', name: 'Player Farmhouse', subtab: 'Outdoor', kind: 'structure', w: 5, h: 4, areaLoad: 1500, loadConfidence: 'verified', maxPerPlanet: 1, unlockTier: 'early', source: 'Default Farm', color: '#d97706', description: 'Starting farmhouse (1 per farm).' },
    { id: 'sv_greenhouse', name: 'Restored Greenhouse', subtab: 'Outdoor', kind: 'structure', w: 5, h: 4, areaLoad: 1400, loadConfidence: 'verified', maxPerPlanet: 1, unlockTier: 'mid_lv14', source: 'Community Center Pantry', color: '#38bdf8', description: 'Year-round Ancient Fruit hub (1 per farm).' },
    { id: 'sv_barn', name: 'Deluxe Barn', subtab: 'Outdoor', kind: 'structure', w: 4, h: 3, areaLoad: 950, loadConfidence: 'verified', unlockTier: 'early', source: 'Robin Carpenter', craftRecipe: [{ material: 'Wood', count: 450 }, { material: 'Stone', count: 200 }], color: '#dc2626', description: 'Pigs & truffle pasture anchor.' },
    { id: 'sv_coop', name: 'Deluxe Coop', subtab: 'Outdoor', kind: 'structure', w: 4, h: 3, areaLoad: 850, loadConfidence: 'verified', unlockTier: 'early', source: 'Robin Carpenter', craftRecipe: [{ material: 'Wood', count: 400 }, { material: 'Stone', count: 150 }], color: '#f59e0b', description: 'Chickens, ducks & rabbits.' },
    { id: 'sv_shed', name: 'Big Artisan Shed', subtab: 'Outdoor', kind: 'structure', w: 4, h: 3, areaLoad: 900, loadConfidence: 'verified', unlockTier: 'mid_lv14', source: 'Robin Carpenter', craftRecipe: [{ material: 'Wood', count: 550 }, { material: 'Stone', count: 300 }], color: '#a16207', description: 'Houses 137 Kegs or Preserve Jars.' },
    { id: 'sv_iridium_plot', name: 'Iridium Sprinkler Plot (5×5)', subtab: 'Outdoor', kind: 'crop', w: 5, h: 5, areaLoad: 500, loadConfidence: 'verified', unlockTier: 'endgame_lv23', source: 'Farming Lv. 9', craftRecipe: [{ material: 'Iridium Bar', count: 1 }, { material: 'Gold Bar', count: 1 }], color: '#65a30d', description: '24 auto-watered crop tiles around 1 central Iridium Sprinkler.' },
    { id: 'sv_oak', name: 'Tapped Oak Tree', subtab: 'Greenery', kind: 'tree', w: 2, h: 2, areaLoad: 220, loadConfidence: 'verified', unlockTier: 'early', source: 'Acorn', color: '#15803d', description: 'Supplies Oak Resin for Keg empire.' },
    { id: 'sv_lamp', name: 'Iron Lamp Post', subtab: 'Decor', kind: 'lighting', w: 1, h: 1, areaLoad: 60, loadConfidence: 'verified', unlockTier: 'early', source: 'Robin Recipe', color: '#fbbf24', description: 'Illuminates midnight farm walks.' },
  ],
  designHeuristics: [
    { id: 'sv_walkways', name: 'Horse-Friendly 2-Tile Paths', rule: 'Keep main arteries 2 tiles wide so your horse rides smoothly between Farmhouse, Barn, and Greenhouse.', whyItWorks: 'Prevents snagging on fence corners during daily chores.' },
    { id: 'sv_sprinklers', name: 'Clean 5×5 Iridium Modules', rule: 'Group crops into tidy 5×5 Iridium blocks with Lamp Posts framing the paths.', whyItWorks: 'Maximizes harvest speed and aesthetic symmetry.' },
  ],
};

const STARDEW_STARTER: BlueprintPlan = {
  id: 'pack-stardew-iridium-homestead',
  title: 'Iridium Artisan Homestead (Standard Farm)',
  tagline: 'Flat Year 3 Stardew farm layout uniting 5×5 Iridium plots, Greenhouse, Big Shed, Barn/Coop pastures, and Oak Resin grove',
  prompt: 'Organized Stardew Valley Perfection farm with twin 5×5 Iridium Sprinkler crop beds, Greenhouse, Big Artisan Shed, Barn & Coop pasture south, and lit stepping-stone roads.',
  gamePackId: 'stardew-valley',
  gamePackVersion: '1.0.0',
  progressionTier: 'endgame_lv23',
  gridWidth: 32,
  gridHeight: 32,
  chunkSize: 16,
  chunkOriginOffset: { x: 0, y: 0 },
  baseLayer: 1,
  planetRegion: { startChunkX: 1, startChunkY: 1, chunksW: 2, chunksH: 2, label: 'Main Homestead Sector' },
  themePalette: [
    { name: 'Harvest Lime', hex: '#a3e635', role: 'Iridium crop beds' },
    { name: 'Barn Crimson', hex: '#dc2626', role: 'Livestock quarter' },
    { name: 'Lantern Amber', hex: '#fbbf24', role: 'Night farm walkways' },
  ],
  focalPoint: { x: 10, y: 11, label: 'Twin 5×5 Iridium Crop Plaza' },
  layers: {
    elevation: [],
    water: waterBox(22, 22, 5, 4, 1),
    paths: makePaths(
      [
        [8, 6], [9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6], [15, 6], [16, 6], [17, 6], [18, 6],
        [15, 7], [15, 8], [15, 9], [15, 10], [15, 11], [15, 12], [15, 13], [15, 14], [15, 15], [15, 16], [15, 17],
      ],
      'stone_slab',
      { '8,6': ['NW'], '15,6': ['NE'], '15,17': ['SE'] },
      { '11,6': 'stepping_pebbles', '15,12': 'leaf_trail' }
    ),
    objects: [
      { id: 'sv-o1', catalogId: 'sv_farmhouse', name: 'Player Farmhouse', subtab: 'Outdoor', kind: 'structure', x: 2, y: 2, w: 5, h: 4, layer: 1, rotation: 0, areaLoad: 1500 },
      { id: 'sv-o2', catalogId: 'sv_greenhouse', name: 'Restored Greenhouse', subtab: 'Outdoor', kind: 'structure', x: 19, y: 2, w: 5, h: 4, layer: 1, rotation: 0, areaLoad: 1400 },
      { id: 'sv-o3', catalogId: 'sv_shed', name: 'Big Artisan Shed', subtab: 'Outdoor', kind: 'structure', x: 19, y: 10, w: 4, h: 3, layer: 1, rotation: 0, areaLoad: 900 },
      { id: 'sv-o4', catalogId: 'sv_iridium_plot', name: 'Iridium Sprinkler Plot (5×5)', subtab: 'Outdoor', kind: 'crop', x: 2, y: 9, w: 5, h: 5, layer: 1, rotation: 0, areaLoad: 500 },
      { id: 'sv-o5', catalogId: 'sv_iridium_plot', name: 'Iridium Sprinkler Plot (5×5)', subtab: 'Outdoor', kind: 'crop', x: 8, y: 9, w: 5, h: 5, layer: 1, rotation: 0, areaLoad: 500 },
      { id: 'sv-o6', catalogId: 'sv_barn', name: 'Deluxe Barn', subtab: 'Outdoor', kind: 'structure', x: 2, y: 19, w: 4, h: 3, layer: 1, rotation: 0, areaLoad: 950 },
      { id: 'sv-o7', catalogId: 'sv_coop', name: 'Deluxe Coop', subtab: 'Outdoor', kind: 'structure', x: 8, y: 19, w: 4, h: 3, layer: 1, rotation: 0, areaLoad: 850 },
      { id: 'sv-o8', catalogId: 'sv_oak', name: 'Tapped Oak Tree', subtab: 'Greenery', kind: 'tree', x: 25, y: 9, w: 2, h: 2, layer: 1, rotation: 0, areaLoad: 220 },
      { id: 'sv-o9', catalogId: 'sv_oak', name: 'Tapped Oak Tree', subtab: 'Greenery', kind: 'tree', x: 28, y: 12, w: 2, h: 2, layer: 1, rotation: 0, areaLoad: 220 },
      { id: 'sv-o10', catalogId: 'sv_oak', name: 'Tapped Oak Tree', subtab: 'Greenery', kind: 'tree', x: 25, y: 15, w: 2, h: 2, layer: 1, rotation: 0, areaLoad: 220 },
      { id: 'sv-o11', catalogId: 'sv_lamp', name: 'Iron Lamp Post', subtab: 'Decor', kind: 'lighting', x: 14, y: 8, w: 1, h: 1, layer: 1, rotation: 0, areaLoad: 60 },
      { id: 'sv-o12', catalogId: 'sv_lamp', name: 'Iron Lamp Post', subtab: 'Decor', kind: 'lighting', x: 14, y: 16, w: 1, h: 1, layer: 1, rotation: 0, areaLoad: 60 },
    ],
  },
  vignettes: [],
  chapters: [
    { id: 'sv-ch-1', mode: 'path', modeSlotLabel: 'Farm Roads', title: 'Pave Main Stepping Stone Arteries', summary: 'Link Farmhouse, Greenhouse, Shed, and Barn cleanly before tilling soil.', requiresTier: 'mid_lv14', steps: [{ id: 'sv-st-1', title: 'Lay Central Cross-Roads', instruction: 'Run Stepping Stone Path east along y=6 and south along x=15 so your horse never snags.', layerTarget: 1, tileRegion: { x: 8, y: 6, w: 11, h: 12 } }] },
    { id: 'sv-ch-2', mode: 'items', modeSlotLabel: 'Buildings & Sprinklers', title: 'Place Barn, Coop, Shed & 5×5 Iridium Plots', summary: 'Keep Artisan Shed near the Greenhouse for rapid Ancient Fruit kegging.', requiresTier: 'early', steps: [{ id: 'sv-st-2', title: 'Anchor Farm Buildings & Twin 5×5 Plots', instruction: 'Place Twin Iridium Plots at (2,9) & (8,9), Big Shed at (19,10), and Barn/Coop south at (2,19) & (8,19).', itemSubtab: 'Outdoor', highlightObjectIds: ['sv-o3', 'sv-o4', 'sv-o5', 'sv-o6', 'sv-o7'] }] },
  ],
  designNotes: ['Strictly flat Layer 1 terrain (maxHighlandDelta = 0) with clean 5×5 Iridium crop grids.'],
  createdAt: '2026-12-11T13:04:00Z',
  source: 'curated',
};

// ============================================================================
// 5. MINECRAFT — VILLAGE & BASE CHUNK PACK
// ============================================================================
export const MINECRAFT_ZONE_PACK: GamePack = {
  packId: 'minecraft-zone',
  name: 'Minecraft · Base & Village Zone',
  shortName: 'Minecraft',
  accentHex: '#a78bfa',
  budgetLabel: 'Chunk Complexity',
  version: '1.0.0',
  calibrationNote:
    'Classic 16×16 Minecraft chunk grid (2×2 = 32×32 base compound) with up to 8 stepped terrain elevation tiers, Spruce/Deepslate material palettes, bridges, stairways, and Mob-Safe lantern spacing.',
  worldGrid: {
    baseElevationLayer: 1,
    maxHighlandDelta: 8,
    highlandShrinkEveryNLevels: 0,
    defaultChunkSize: 16,
    hasBeachPerimeter: false,
    planetChunksWide: 8,
    planetChunkRows: 8,
    topRowHalfHeightTiles: 0,
    totalPlanetWidthTiles: 128,
    totalPlanetHeightTiles: 128,
    maxNeighborHousesBase: 12,
    maxNeighborHousesEndgame: 20,
    chunkAreaLoadCap: 10000,
    safeLoadTarget: 8500,
    warningThreshold: 8000,
  },
  tiers: [
    { id: 'early', label: 'Day 1–5 · Starter Shelter', lucaArborRange: 'Early Survival', unlockedModes: ['prep', 'items'], summary: 'Timber starter house, wheat patch, and torch lighting.' },
    { id: 'mid_lv14', label: 'Iron Age · Roads & Trading Hall', lucaArborRange: 'Mid Survival', unlockedModes: ['prep', 'path', 'items'], summary: 'Textured cobble/gravel paths, Watchtower, and Villager Trading Hall.' },
    { id: 'endgame_lv23', label: 'Nether & Megabase Terraforming', lucaArborRange: 'Endgame / Creative', unlockedModes: ['prep', 'terrain_water', 'terrain_cliff', 'path', 'items'], summary: 'Multi-tier terraced ridges, river moats, Nether Portal Shrine, and custom pine forests.' },
  ],
  pathTools: PETIT_PLANET_PACK.pathTools,
  brushSizes: [1, 4, 9],
  itemSubtabs: PETIT_PLANET_PACK.itemSubtabs,
  paths: [
    { id: 'stone_slab', name: 'Cobblestone + Andesite Mix', color: '#94a3b8', stroke: '#475569', sproutCompatible: false, unlockTier: 'mid_lv14', source: 'Mining' },
    { id: 'rustic_dirt', name: 'Dirt Path + Coarse Dirt', color: '#b08968', stroke: '#6c4f37', sproutCompatible: true, unlockTier: 'mid_lv14', source: 'Shovel' },
  ],
  decals: [
    { id: 'moss_edge', name: 'Mossy Cobble Accent', color: '#4ade80', symbol: '❖', unlockTier: 'mid_lv14' },
    { id: 'stepping_pebbles', name: 'Stone Button Pebbles', color: '#cbd5e1', symbol: '•', unlockTier: 'mid_lv14' },
  ],
  catalog: [
    { id: 'mc_keep', name: 'Spruce & Deepslate Keep', subtab: 'Outdoor', kind: 'structure', w: 5, h: 4, areaLoad: 2200, loadConfidence: 'estimated', maxPerPlanet: 1, unlockTier: 'early', source: 'Build Blueprint', craftRecipe: [{ material: 'Spruce Logs', count: 128 }, { material: 'Cobbled Deepslate', count: 192 }], color: '#6366f1', description: 'Primary medieval survival keep.' },
    { id: 'mc_trading_hall', name: 'Villager Trading Hall', subtab: 'Outdoor', kind: 'structure', w: 4, h: 3, areaLoad: 1650, loadConfidence: 'estimated', unlockTier: 'mid_lv14', source: 'Build Blueprint', craftRecipe: [{ material: 'Oak Planks', count: 96 }, { material: 'Stone Bricks', count: 128 }], color: '#d97706', description: 'Organized librarian & armorer hall.' },
    { id: 'mc_tower', name: 'Stone Watchtower', subtab: 'Outdoor', kind: 'structure', w: 3, h: 3, areaLoad: 1100, loadConfidence: 'estimated', unlockTier: 'mid_lv14', source: 'Build Blueprint', craftRecipe: [{ material: 'Stone Bricks', count: 128 }], color: '#64748b', description: 'Vertical landmark framing chunk entrance.' },
    { id: 'mc_portal', name: 'Ruined Nether Portal Shrine', subtab: 'Outdoor', kind: 'landmark', w: 3, h: 2, areaLoad: 780, loadConfidence: 'estimated', maxPerPlanet: 1, unlockTier: 'endgame_lv23', source: 'Obsidian', craftRecipe: [{ material: 'Obsidian', count: 14 }, { material: 'Blackstone', count: 32 }], color: '#9333ea', description: 'Glowing purple focal shrine.' },
    { id: 'simple_wooden_bridge', name: 'Spruce Campfire Bridge', subtab: 'Outdoor', kind: 'bridge', w: 4, h: 1, areaLoad: 260, loadConfidence: 'estimated', unlockTier: 'endgame_lv23', source: 'Crafting', craftRecipe: [{ material: 'Spruce Planks', count: 32 }], color: '#92400e', description: '4-block-span medieval river bridge.' },
    { id: 'simple_wooden_ramp', name: 'Stone Brick Stairway', subtab: 'Outdoor', kind: 'ramp', w: 3, h: 1, areaLoad: 240, loadConfidence: 'estimated', unlockTier: 'endgame_lv23', source: 'Crafting', craftRecipe: [{ material: 'Stone Bricks', count: 24 }], color: '#94a3b8', description: 'Terraced hillside steps.' },
    { id: 'mc_spruce', name: 'Custom Tall Spruce', subtab: 'Greenery', kind: 'tree', w: 2, h: 2, areaLoad: 250, loadConfidence: 'estimated', unlockTier: 'early', source: 'Spruce Sapling', color: '#166534', description: 'Hand-shaped pine silhouette.' },
    { id: 'mc_wheat', name: 'Irrigated Wheat Plot (3×3)', subtab: 'Outdoor', kind: 'crop', w: 3, h: 3, areaLoad: 340, loadConfidence: 'estimated', unlockTier: 'early', source: 'Wheat Seeds', color: '#eab308', description: 'Golden wheat patchwork.' },
    { id: 'mc_lantern', name: 'Hanging Lantern Post', subtab: 'Decor', kind: 'lighting', w: 1, h: 1, areaLoad: 65, loadConfidence: 'estimated', unlockTier: 'early', source: 'Iron + Torch', color: '#fbbf24', description: 'Keeps hostile mob light level >= 1.' },
  ],
  designHeuristics: [
    { id: 'mc_texture', name: 'Block Palette Texturing', rule: 'Blend Cobblestone, Andesite, and Mossy Cobble along roads instead of single flat stone blocks.', whyItWorks: 'Adds instant Hermitcraft-style visual richness.' },
    { id: 'mc_lighting', name: 'Mob-Safe Lantern Rhythm', rule: 'Space Lantern Posts every 6–8 blocks along every path and keep terrace.', whyItWorks: 'Eliminates mob spawns without ugly torch spam.' },
  ],
};

const MINECRAFT_STARTER: BlueprintPlan = {
  id: 'pack-minecraft-timber-ridge',
  title: 'Timber Ridge Keep & Nether Shrine (4 Chunks)',
  tagline: '2×2 Minecraft chunk survival compound with terraced Deepslate Keep, river bridge, Trading Hall, and Nether Shrine',
  prompt: 'Medieval spruce and deepslate survival compound across 4 chunks with a hilltop keep, river moat bridge, villager trading hall, wheat fields, and ruined Nether portal shrine.',
  gamePackId: 'minecraft-zone',
  gamePackVersion: '1.0.0',
  progressionTier: 'endgame_lv23',
  gridWidth: 32,
  gridHeight: 32,
  chunkSize: 16,
  chunkOriginOffset: { x: 0, y: 0 },
  baseLayer: 1,
  planetRegion: { startChunkX: 3, startChunkY: 3, chunksW: 2, chunksH: 2, label: 'Spawn Chunks (0,0)–(1,1)' },
  themePalette: [
    { name: 'Nether Violet', hex: '#a78bfa', role: 'Portal focal glow' },
    { name: 'Spruce Timber', hex: '#92400e', role: 'Bridges & roofs' },
    { name: 'Lantern Gold', hex: '#fbbf24', role: 'Mob-safe lighting' },
  ],
  focalPoint: { x: 22, y: 5, label: 'Spruce & Deepslate Keep' },
  layers: {
    elevation: mergeElev(rectElev(18, 2, 12, 10, 2), rectElev(19, 3, 9, 6, 4)),
    water: waterBox(10, 4, 4, 10, 1),
    paths: makePaths(
      [
        [6, 8], [7, 8], [8, 8], [9, 8], [14, 8], [15, 8], [16, 8], [17, 8],
        [7, 9], [7, 10], [7, 11], [7, 12], [7, 13], [7, 14], [7, 15], [7, 16], [7, 17],
      ],
      'stone_slab',
      { '7,8': ['NW'], '7,17': ['SW'] },
      { '7,11': 'moss_edge', '15,8': 'stepping_pebbles' }
    ),
    objects: [
      { id: 'mc-o1', catalogId: 'mc_keep', name: 'Spruce & Deepslate Keep', subtab: 'Outdoor', kind: 'structure', x: 20, y: 3, w: 5, h: 4, layer: 4, rotation: 0, areaLoad: 2200 },
      { id: 'mc-o2', catalogId: 'mc_tower', name: 'Stone Watchtower', subtab: 'Outdoor', kind: 'structure', x: 2, y: 3, w: 3, h: 3, layer: 1, rotation: 0, areaLoad: 1100 },
      { id: 'mc-o3', catalogId: 'mc_trading_hall', name: 'Villager Trading Hall', subtab: 'Outdoor', kind: 'structure', x: 2, y: 19, w: 4, h: 3, layer: 1, rotation: 0, areaLoad: 1650 },
      { id: 'mc-o4', catalogId: 'mc_portal', name: 'Ruined Nether Portal Shrine', subtab: 'Outdoor', kind: 'landmark', x: 20, y: 20, w: 3, h: 2, layer: 1, rotation: 0, areaLoad: 780 },
      { id: 'mc-o5', catalogId: 'simple_wooden_bridge', name: 'Spruce Campfire Bridge', subtab: 'Outdoor', kind: 'bridge', x: 10, y: 8, w: 4, h: 1, layer: 1, rotation: 0, areaLoad: 260 },
      { id: 'mc-o6', catalogId: 'simple_wooden_ramp', name: 'Stone Brick Stairway', subtab: 'Outdoor', kind: 'ramp', x: 15, y: 7, w: 3, h: 1, layer: 1, rotation: 0, areaLoad: 240 },
      { id: 'mc-o7', catalogId: 'mc_wheat', name: 'Irrigated Wheat Plot (3×3)', subtab: 'Outdoor', kind: 'crop', x: 2, y: 11, w: 3, h: 3, layer: 1, rotation: 0, areaLoad: 340 },
      { id: 'mc-o8', catalogId: 'mc_spruce', name: 'Custom Tall Spruce', subtab: 'Greenery', kind: 'tree', x: 27, y: 9, w: 2, h: 2, layer: 2, rotation: 0, areaLoad: 250 },
      { id: 'mc-o9', catalogId: 'mc_spruce', name: 'Custom Tall Spruce', subtab: 'Greenery', kind: 'tree', x: 6, y: 2, w: 2, h: 2, layer: 1, rotation: 0, areaLoad: 250 },
      { id: 'mc-o10', catalogId: 'mc_lantern', name: 'Hanging Lantern Post', subtab: 'Decor', kind: 'lighting', x: 9, y: 7, w: 1, h: 1, layer: 1, rotation: 0, areaLoad: 65 },
      { id: 'mc-o11', catalogId: 'mc_lantern', name: 'Hanging Lantern Post', subtab: 'Decor', kind: 'lighting', x: 14, y: 7, w: 1, h: 1, layer: 1, rotation: 0, areaLoad: 65 },
    ],
  },
  vignettes: [],
  chapters: [
    { id: 'mc-ch-1', mode: 'terrain_cliff', modeSlotLabel: 'Ridge Terraforming', title: 'Raise the Deepslate Keep Ridge', summary: 'Terraform stepped Layer 2 & Layer 4 stone terraces overlooking the spawn river.', requiresTier: 'endgame_lv23', steps: [{ id: 'mc-st-1', title: 'Build Layer 2–4 Hillside Platform', instruction: 'Raise Layer 2 across (18,2)–(29,11) and top with Layer 4 at (19,3)–(27,8).', layerTarget: 4, tileRegion: { x: 18, y: 2, w: 12, h: 10 } }] },
    { id: 'mc-ch-2', mode: 'items', modeSlotLabel: 'Structures & Lighting', title: 'Build Keep, Trading Hall & Nether Shrine', summary: 'Finish with hanging lantern posts for mob-safe night walks.', requiresTier: 'early', steps: [{ id: 'mc-st-2', title: 'Construct Keep, Bridge, Hall & Portal', instruction: 'Anchor the Keep on Layer 4 at (20,3), Bridge at (10,8), Trading Hall at (2,19), and Nether Shrine at (20,20).', itemSubtab: 'Outdoor', highlightObjectIds: ['mc-o1', 'mc-o3', 'mc-o4', 'mc-o5'] }] },
  ],
  designNotes: ['Built on classic 16×16 Minecraft chunks with cobblestone/mossy texturing and mob-safe lanterns.'],
  createdAt: '2026-12-11T13:06:00Z',
  source: 'curated',
};

// ============================================================================
// REGISTRY + PACK BUNDLES + CUSTOM PACK STORAGE
// ============================================================================
export interface GamePackBundle {
  pack: GamePack;
  starterBlueprints: BlueprintPlan[];
  defaultMasterPlan: PlanetMasterPlan;
}

function makeSimpleMasterPlan(pack: GamePack, starter: BlueprintPlan): PlanetMasterPlan {
  return {
    id: `master-${pack.packId}`,
    name: `${pack.shortName ?? pack.name} World`,
    tagline: pack.calibrationNote.slice(0, 125),
    masterPrompt: starter.prompt,
    progressionTier: starter.progressionTier,
    totalNeighborHouses: Math.min(4, pack.worldGrid.maxNeighborHousesBase),
    themePalette: starter.themePalette,
    districts: [
      {
        id: `dist-${pack.packId}-core`,
        name: starter.title,
        role: 'Primary Sector',
        summary: starter.tagline,
        districtPrompt: starter.prompt,
        region: starter.planetRegion ?? {
          startChunkX: 2,
          startChunkY: 2,
          chunksW: 2,
          chunksH: 2,
          label: 'Core Zone',
        },
        assignedNeighbors: starter.layers.objects.filter((o) => o.catalogId === 'neighbor_house').length,
        accentHex: pack.accentHex ?? '#38bdf8',
        connections: [],
        blueprintId: starter.id,
      },
    ],
    createdAt: starter.createdAt,
  };
}

export const BUILTIN_GAME_PACKS: GamePackBundle[] = [
  {
    pack: PETIT_PLANET_PACK,
    starterBlueprints: CURATED_BLUEPRINTS,
    defaultMasterPlan: DEFAULT_PLANET_MASTER_PLAN,
  },
  {
    pack: SERENITEA_POT_PACK,
    starterBlueprints: [SERENITEA_STARTER],
    defaultMasterPlan: makeSimpleMasterPlan(SERENITEA_POT_PACK, SERENITEA_STARTER),
  },
  {
    pack: ANIMAL_CROSSING_PACK,
    starterBlueprints: [ACNH_STARTER],
    defaultMasterPlan: makeSimpleMasterPlan(ANIMAL_CROSSING_PACK, ACNH_STARTER),
  },
  {
    pack: STARDEW_VALLEY_PACK,
    starterBlueprints: [STARDEW_STARTER],
    defaultMasterPlan: makeSimpleMasterPlan(STARDEW_VALLEY_PACK, STARDEW_STARTER),
  },
  {
    pack: MINECRAFT_ZONE_PACK,
    starterBlueprints: [MINECRAFT_STARTER],
    defaultMasterPlan: makeSimpleMasterPlan(MINECRAFT_ZONE_PACK, MINECRAFT_STARTER),
  },
];

const ACTIVE_PACK_KEY = 'petit-planet-architect:active-pack-id:v1';
const CUSTOM_PACKS_KEY = 'petit-planet-architect:custom-packs:v1';

export function loadActivePackId(): string {
  try {
    return localStorage.getItem(ACTIVE_PACK_KEY) || 'petit-planet';
  } catch {
    return 'petit-planet';
  }
}

export function saveActivePackId(packId: string): void {
  try {
    localStorage.setItem(ACTIVE_PACK_KEY, packId);
  } catch {
    // ignore
  }
}

export function loadCustomGamePacks(): GamePack[] {
  try {
    const raw = localStorage.getItem(CUSTOM_PACKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as GamePack[];
    return Array.isArray(parsed) ? parsed.filter((p) => p && p.packId && p.worldGrid) : [];
  } catch {
    return [];
  }
}

export function saveCustomGamePacks(packs: GamePack[]): void {
  try {
    localStorage.setItem(CUSTOM_PACKS_KEY, JSON.stringify(packs));
  } catch {
    // ignore
  }
}

export function getAllPackBundles(customPacks: GamePack[]): GamePackBundle[] {
  const customBundles: GamePackBundle[] = customPacks.map((pack) => {
    const starter: BlueprintPlan = {
      id: `custom-starter-${pack.packId}`,
      title: `${pack.shortName ?? pack.name} Starter Zone`,
      tagline: `Custom Game Pack (${pack.version})`,
      prompt: `Design a balanced starter base for ${pack.name}.`,
      gamePackId: pack.packId,
      gamePackVersion: pack.version,
      progressionTier: 'endgame_lv23',
      gridWidth: pack.worldGrid.defaultChunkSize * 2,
      gridHeight: pack.worldGrid.defaultChunkSize * 2,
      chunkSize: pack.worldGrid.defaultChunkSize,
      chunkOriginOffset: { x: 0, y: 0 },
      baseLayer: pack.worldGrid.baseElevationLayer,
      planetRegion: { startChunkX: 1, startChunkY: 1, chunksW: 2, chunksH: 2, label: 'Core Zone' },
      themePalette: [{ name: 'Primary', hex: pack.accentHex ?? '#38bdf8', role: 'Theme' }],
      focalPoint: { x: 16, y: 16, label: 'Center' },
      layers: { water: [], elevation: [], paths: [], objects: [] },
      vignettes: [],
      chapters: [],
      designNotes: [],
      createdAt: new Date().toISOString(),
      source: 'curated',
    };
    return {
      pack,
      starterBlueprints: [starter],
      defaultMasterPlan: makeSimpleMasterPlan(pack, starter),
    };
  });
  return [...BUILTIN_GAME_PACKS, ...customBundles];
}
