export type ProgressionTier = 'early' | 'mid_lv14' | 'endgame_lv23';

export type PlanetMakerModeId =
  | 'prep'
  | 'terrain_water'
  | 'terrain_cliff'
  | 'path'
  | 'items';

export type PathToolHotkey = '1' | '2' | '3' | '4';
export type BrushSize = 1 | 4 | 9;

export type ItemSubtab =
  | 'All'
  | 'Basic Furniture'
  | 'Functional'
  | 'Interior Fixtures'
  | 'Decor'
  | 'Greenery'
  | 'Outdoor';

export type ObjectKind =
  | 'landmark'
  | 'structure'
  | 'bridge'
  | 'ramp'
  | 'tree'
  | 'crop'
  | 'furniture'
  | 'lighting'
  | 'decor'
  | 'rock';

export type BotanicalPattern =
  | 'color_stripes'
  | 'checkerboard'
  | 'rainbow_rows'
  | 'organic_meadow'
  | 'orchard_grid'
  | 'forest_canopy';

export interface BotanicalZone {
  id: string;
  name: string;
  kind: 'flower_garden' | 'forest_grove' | 'shrub_border';
  pattern: BotanicalPattern;
  x: number;
  y: number;
  w: number;
  h: number;
  layer: number;
  /** Primary flower hex colors or tree species IDs */
  palette: string[];
  /** Species catalog IDs for groves (e.g., ['pine_tree', 'blossom_tree']) */
  speciesIds?: string[];
  /** Density 0.3..1.0 (e.g., 1.0 = full organized botanical bed, 0.55 = airy forest) */
  density: number;
  /** Estimated Area Load per planted cell/tree */
  unitLoad: number;
  notes?: string;
}

export interface PlanetRegionPlacement {
  /** Starting chunk column on the real 10-wide planet (0..9) */
  startChunkX: number;
  /** Starting chunk row on the real 8.5-tall planet (0 = top 8-tile half-row, 1..8 = full 16-tile rows) */
  startChunkY: number;
  /** Width in chunks (e.g. 1, 2, 3) */
  chunksW: number;
  /** Height in chunks (e.g. 1, 2) */
  chunksH: number;
  label: string;
}

export interface ProTrick {
  id: string;
  title: string;
  category: 'waterfall' | 'grounding' | 'botanical' | 'pathing' | 'lighting' | 'chunk_load';
  description: string;
  sourceCreator?: string;
  enabled: boolean;
}

export interface PlanetDistrict {
  id: string;
  name: string;
  role: string;
  summary: string;
  /** Tailored architect prompt automatically derived from the single Master Planet Prompt */
  districtPrompt: string;
  region: PlanetRegionPlacement;
  assignedNeighbors: number;
  accentHex: string;
  /** Connects cleanly to neighboring districts along shared edges */
  connections: string[];
  blueprintId?: string;
}

export interface PlanetMasterPlan {
  id: string;
  name: string;
  tagline: string;
  masterPrompt: string;
  progressionTier: ProgressionTier;
  totalNeighborHouses: number;
  themePalette: { name: string; hex: string; role: string }[];
  districts: PlanetDistrict[];
  createdAt: string;
}

export interface WaterTile {
  x: number;
  y: number;
  kind: 'river' | 'pond' | 'coast' | 'waterfall';
  layer: number;
  facing?: 'N' | 'S' | 'E' | 'W';
}

export interface ElevationTile {
  x: number;
  y: number;
  /** In-game elevation layer (1 = ground level, 2..9 = up to 8 cliff layers high; HUD Layer 1–10 slider) */
  layer: number;
}

export interface PathTile {
  x: number;
  y: number;
  pathId: string;
  roundedCorners?: ('NW' | 'NE' | 'SW' | 'SE')[];
  decalId?: string;
}

export interface PlacedObject {
  id: string;
  catalogId: string;
  name: string;
  subtab: ItemSubtab;
  kind: ObjectKind;
  x: number;
  y: number;
  w: number;
  h: number;
  layer: number;
  rotation: 0 | 90 | 180 | 270;
  /** Area Load weight in Petit Planet floating-point units (out of 10,000 per chunk) */
  areaLoad: number;
  color?: string;
  lockedAnchor?: boolean;
  vignetteGroupId?: string;
  notes?: string;
}

export interface VignetteBlueprint {
  id: string;
  name: string;
  footprint: string;
  description: string;
  items: { name: string; count: number }[];
  estimatedLoad: number;
  designTip: string;
}

export interface ManualStep {
  id: string;
  title: string;
  instruction: string;
  layerTarget?: number;
  pathTool?: PathToolHotkey;
  brushSize?: BrushSize;
  itemSubtab?: ItemSubtab;
  controlsHint?: string;
  tileRegion?: { x: number; y: number; w: number; h: number };
  highlightObjectIds?: string[];
  proTip?: string;
}

export interface ManualChapter {
  id: string;
  mode: PlanetMakerModeId;
  modeSlotLabel: string;
  title: string;
  summary: string;
  requiresTier: ProgressionTier;
  steps: ManualStep[];
}

export interface CreatorAttribution {
  creatorName?: string;
  sourceUrl?: string;
  sourceType: 'youtube' | 'screenshot';
  analysisMode: 'exact_overhead' | 'style_inspired';
  clipWindow?: string;
  reverseEngineeredTricks: string[];
}

export interface BlueprintPlan {
  id: string;
  title: string;
  tagline: string;
  prompt: string;
  gamePackId: string;
  gamePackVersion: string;
  progressionTier: ProgressionTier;
  gridWidth: number;
  gridHeight: number;
  chunkSize: number;
  chunkOriginOffset: { x: number; y: number };
  baseLayer: number;
  themePalette: { name: string; hex: string; role: string }[];
  focalPoint: { x: number; y: number; label: string };
  fixedPlazaRect?: { x: number; y: number; w: number; h: number };
  /** Exact 1:1 location on the real 10 × 8.5 chunk (160 × 136 tile) Petit Planet map */
  planetRegion?: PlanetRegionPlacement;
  layers: {
    water: WaterTile[];
    elevation: ElevationTile[];
    paths: PathTile[];
    objects: PlacedObject[];
    /** Compact high-density organized flower gardens & 50-200+ tree forest groves */
    botanicalZones?: BotanicalZone[];
  };
  vignettes: VignetteBlueprint[];
  chapters: ManualChapter[];
  futureUpgradeHooks?: string[];
  designNotes: string[];
  creatorAttribution?: CreatorAttribution;
  createdAt: string;
  source: 'curated' | 'ai-gemini' | 'ai-claude' | 'imported' | 'reverse-engineered';
}

export interface CatalogItem {
  id: string;
  name: string;
  subtab: ItemSubtab;
  kind: ObjectKind;
  w: number;
  h: number;
  areaLoad: number;
  loadConfidence: 'verified' | 'estimated';
  /** Maximum count allowed on an entire planet (1 = unique landmark, 11 = max neighbors, null/undefined = unlimited) */
  maxPerPlanet?: number | null;
  unlockTier: ProgressionTier;
  source: string;
  craftRecipe?: { material: string; count: number }[];
  color: string;
  description: string;
}

export interface PathStyle {
  id: string;
  name: string;
  color: string;
  stroke: string;
  sproutCompatible: boolean;
  unlockTier: ProgressionTier;
  source: string;
}

export interface DecalStyle {
  id: string;
  name: string;
  color: string;
  symbol: string;
  unlockTier: ProgressionTier;
}

export interface DesignHeuristic {
  id: string;
  name: string;
  rule: string;
  whyItWorks: string;
}

export interface GamePack {
  packId: string;
  name: string;
  shortName?: string;
  accentHex?: string;
  budgetLabel?: string;
  version: string;
  calibrationNote: string;
  worldGrid: {
    baseElevationLayer: number;
    maxHighlandDelta: number;
    highlandShrinkEveryNLevels: number;
    defaultChunkSize: number;
    /** Whether outer perimeter chunks are non-terraformable Beach edges (true for Petit Planet) */
    hasBeachPerimeter?: boolean;
    /** Verified full world chunk dimensions (e.g. Petit Planet: 10 wide × 8.5 tall) */
    planetChunksWide: number;
    planetChunkRows: number;
    topRowHalfHeightTiles: number;
    totalPlanetWidthTiles: number;
    totalPlanetHeightTiles: number;
    maxNeighborHousesBase: number;
    maxNeighborHousesEndgame: number;
    chunkAreaLoadCap: number;
    safeLoadTarget: number;
    warningThreshold: number;
  };
  tiers: {
    id: ProgressionTier;
    label: string;
    lucaArborRange: string;
    unlockedModes: PlanetMakerModeId[];
    summary: string;
  }[];
  pathTools: {
    hotkey: PathToolHotkey;
    id: string;
    label: string;
    description: string;
  }[];
  brushSizes: BrushSize[];
  itemSubtabs: ItemSubtab[];
  paths: PathStyle[];
  decals: DecalStyle[];
  catalog: CatalogItem[];
  designHeuristics: DesignHeuristic[];
}

export interface ChunkLoadSummary {
  chunkId: string;
  chunkX: number;
  chunkY: number;
  tileBounds: { x: number; y: number; w: number; h: number };
  usedLoad: number;
  cap: number;
  percent: number;
  status: 'safe' | 'warning' | 'exceeded';
  objectCount: number;
  topContributors: { name: string; load: number; count: number }[];
}

export interface ValidationIssue {
  id: string;
  severity: 'error' | 'warning' | 'tip';
  category:
    | 'area_load'
    | 'progression'
    | 'highland_geometry'
    | 'placement'
    | 'beach_terrain'
    | 'uniqueness'
    | 'overlap'
    | 'design_heuristic';
  message: string;
  suggestion: string;
  tile?: { x: number; y: number };
  chunkId?: string;
}

export interface ShoppingItem {
  catalogId: string;
  name: string;
  subtab: ItemSubtab;
  count: number;
  unitLoad: number;
  totalLoad: number;
  source: string;
  unlockTier: ProgressionTier;
}

export interface CraftingTotal {
  material: string;
  count: number;
  usedFor: string[];
}

export interface ValidationReport {
  valid: boolean;
  score: number;
  chunks: ChunkLoadSummary[];
  totalLoadAcrossChunks: number;
  effectiveCombinedCap: number;
  issues: ValidationIssue[];
  shoppingList: ShoppingItem[];
  craftingMaterials: CraftingTotal[];
}

export interface CritiqueReport {
  provider: string;
  overallScore: number;
  summary: string;
  heuristicScores: { name: string; score: number; note: string }[];
  strengths: string[];
  zeroTeardownFixes: {
    title: string;
    priority: 'high' | 'medium' | 'polish';
    instruction: string;
    ruleRef: string;
  }[];
  nextBestAction: string;
}

export type GeminiThinkingLevel = 'default' | 'low' | 'medium' | 'high' | 'xhigh';

export interface AISettings {
  preferredProvider: 'auto' | 'gemini' | 'claude';
  geminiApiKey: string;
  claudeApiKey: string;
  geminiModel: string;
  geminiThinkingLevel: GeminiThinkingLevel;
  claudeModel: string;
  chunkSizeOverride: number;
  safeLoadTarget: number;
}
