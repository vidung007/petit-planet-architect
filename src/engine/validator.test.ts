import { describe, expect, it } from 'vitest';
import { expandBotanicalZone, validateBlueprint } from './validator';
import {
  adjustElevationTile,
  moveObject,
  rotateObject,
  togglePathTile,
} from './planEditor';
import { CURATED_BLUEPRINTS, ENDGAME_SANCTUARY_PLAN } from '../data/curatedBlueprints';
import { DEFAULT_PLANET_MASTER_PLAN } from '../data/planetStore';
import type { BlueprintPlan } from '../types/blueprint';

function makeBasePlan(overrides: Partial<BlueprintPlan> = {}): BlueprintPlan {
  return {
    id: 'test-plan',
    title: 'Test Zone',
    tagline: 'Unit test blueprint',
    prompt: 'Test prompt',
    gamePackId: 'petit-planet',
    gamePackVersion: '0.3.0-lifeguide-verified',
    progressionTier: 'endgame_lv23',
    gridWidth: 32,
    gridHeight: 32,
    chunkSize: 16,
    chunkOriginOffset: { x: 0, y: 0 },
    baseLayer: 1,
    themePalette: [],
    focalPoint: { x: 16, y: 16, label: 'Center' },
    layers: {
      water: [],
      elevation: [],
      paths: [],
      objects: [],
    },
    vignettes: [],
    chapters: [],
    designNotes: [],
    createdAt: '2026-12-09T00:00:00Z',
    source: 'curated',
    ...overrides,
  };
}

describe('Petit Planet deterministic validator', () => {
  it('flags chunk Area Load exceeding 10,000 and suggests straddling into a quieter chunk', () => {
    const plan = makeBasePlan({
      layers: {
        water: [],
        elevation: [],
        paths: [],
        objects: [
          { id: 'h1', catalogId: 'player_cottage', name: 'Cottage 1', subtab: 'Outdoor', kind: 'structure', x: 1, y: 1, w: 4, h: 4, layer: 1, rotation: 0, areaLoad: 4000 },
          { id: 'h2', catalogId: 'neighbor_house', name: 'House 2', subtab: 'Outdoor', kind: 'structure', x: 6, y: 1, w: 4, h: 3, layer: 1, rotation: 0, areaLoad: 3500 },
          { id: 'h3', catalogId: 'neighbor_house', name: 'House 3', subtab: 'Outdoor', kind: 'structure', x: 1, y: 6, w: 4, h: 3, layer: 1, rotation: 0, areaLoad: 3200 },
        ],
      },
    });
    const report = validateBlueprint(plan);
    expect(report.valid).toBe(false);
    const loadErr = report.issues.find((i) => i.category === 'area_load' && i.severity === 'error');
    expect(loadErr).toBeDefined();
    expect(loadErr?.chunkId).toBe('C(0,0)');
    expect(report.chunks.find((c) => c.chunkId === 'C(0,0)')?.status).toBe('exceeded');
  });

  it('blocks water and raised cliffs on Tier 2 (mid_lv14) plans', () => {
    const plan = makeBasePlan({
      progressionTier: 'mid_lv14',
      layers: {
        water: [{ x: 4, y: 4, kind: 'river', layer: 1 }],
        elevation: [{ x: 8, y: 8, layer: 3 }],
        paths: [],
        objects: [],
      },
    });
    const report = validateBlueprint(plan);
    expect(report.valid).toBe(false);
    const progErrors = report.issues.filter((i) => i.category === 'progression' && i.severity === 'error');
    expect(progErrors.length).toBeGreaterThanOrEqual(2);
  });

  it('enforces max 8 cliff layers (Layer 9), 4-side inward recession every 3 layers, and waterfall mid-cliff centering', () => {
    const plan = makeBasePlan({
      layers: {
        elevation: [
          { x: 5, y: 5, layer: 10 }, // illegal: > Layer 9 (8 cliff layers above Layer 1)
          { x: 10, y: 10, layer: 3 }, // isolated spire without flanking cliff shoulders
        ],
        water: [{ x: 10, y: 10, kind: 'waterfall', layer: 3, facing: 'S' }],
        paths: [],
        objects: [],
      },
    });
    const report = validateBlueprint(plan);
    expect(report.valid).toBe(false);
    expect(report.issues.some((i) => i.category === 'highland_geometry' && i.severity === 'error')).toBe(true);
    expect(report.issues.some((i) => i.category === 'placement' && i.message.includes('Waterfall'))).toBe(true);

    // Official Life Guide rule: every 3 cliff layers added, cliff recedes inward 1 tile on ALL 4 sides
    // A Layer 5 tile (cliffDelta = 4) dropping directly to Layer 1 on any side must fail!
    const sheerBand2Plan = makeBasePlan({
      layers: {
        elevation: [
          { x: 10, y: 10, layer: 5 },
          { x: 9, y: 10, layer: 4 },
          { x: 11, y: 10, layer: 4 },
          { x: 10, y: 9, layer: 4 },
          // South side (10,11) missing -> sheer 4-layer cliff drop violates 3-layer recession!
        ],
        water: [],
        paths: [],
        objects: [],
      },
    });
    const sheerReport = validateBlueprint(sheerBand2Plan);
    expect(sheerReport.valid).toBe(false);
    expect(sheerReport.issues.some((i) => i.category === 'highland_geometry' && i.message.includes('recede inward'))).toBe(true);

    // Adding the 4th side (10,11) at Layer 4 completes the 4-side recession shelf -> valid!
    const steppedBand2Plan = makeBasePlan({
      layers: {
        elevation: [
          { x: 10, y: 10, layer: 5 },
          { x: 9, y: 10, layer: 4 },
          { x: 11, y: 10, layer: 4 },
          { x: 10, y: 9, layer: 4 },
          { x: 10, y: 11, layer: 4 },
        ],
        water: [],
        paths: [],
        objects: [],
      },
    });
    expect(validateBlueprint(steppedBand2Plan).valid).toBe(true);
  });

  it('validates bridge bank anchors and ramp cliff attachment', () => {
    const plan = makeBasePlan({
      layers: {
        elevation: [
          { x: 12, y: 5, layer: 2 },
          { x: 13, y: 5, layer: 2 },
        ],
        water: [
          { x: 3, y: 5, kind: 'river', layer: 1 },
          { x: 4, y: 5, kind: 'river', layer: 1 },
          { x: 5, y: 5, kind: 'river', layer: 1 },
          { x: 6, y: 5, kind: 'river', layer: 1 },
        ],
        paths: [],
        objects: [
          { id: 'b1', catalogId: 'simple_wooden_bridge', name: 'Simple Wooden Bridge', subtab: 'Outdoor', kind: 'bridge', x: 3, y: 5, w: 4, h: 1, layer: 1, rotation: 0, areaLoad: 320 },
          { id: 'r1', catalogId: 'simple_wooden_ramp', name: 'Simple Wooden Ramp', subtab: 'Outdoor', kind: 'ramp', x: 9, y: 5, w: 3, h: 1, layer: 1, rotation: 0, areaLoad: 280 },
        ],
      },
    });
    const report = validateBlueprint(plan);
    expect(report.valid).toBe(true);
    expect(report.craftingMaterials.find((m) => m.material === 'Broken Wood')?.count).toBe(20);
    expect(report.craftingMaterials.find((m) => m.material === 'Stone')?.count).toBe(10);
  });

  it('confirms all 3 curated starter blueprints pass deterministic validation cleanly', () => {
    for (const bp of CURATED_BLUEPRINTS) {
      const report = validateBlueprint(bp);
      expect(report.valid, `${bp.title} had errors: ${JSON.stringify(report.issues)}`).toBe(true);
      expect(report.score).toBeGreaterThanOrEqual(92);
      for (const chunk of report.chunks) {
        expect(chunk.status).toBe('safe');
      }
    }
  });

  it('supports direct plan editing (move across chunk seam, rotate, path & cliff adjustments)', () => {
    const moved = moveObject(ENDGAME_SANCTUARY_PLAN, 'obj-cottage', 17, 17);
    const movedCottage = moved.layers.objects.find((o) => o.id === 'obj-cottage');
    expect(movedCottage?.x).toBe(17);
    expect(movedCottage?.y).toBe(17);

    const rotated = rotateObject(ENDGAME_SANCTUARY_PLAN, 'obj-workbench');
    const wb = rotated.layers.objects.find((o) => o.id === 'obj-workbench');
    expect(wb?.w).toBe(2);
    expect(wb?.h).toBe(1);

    const pathed = togglePathTile(ENDGAME_SANCTUARY_PLAN, 1, 1, 'rustic_dirt', true);
    expect(pathed.layers.paths.some((p) => p.x === 1 && p.y === 1 && p.roundedCorners?.length)).toBe(true);

    const raised = adjustElevationTile(ENDGAME_SANCTUARY_PLAN, 2, 2, 1);
    expect(raised.layers.elevation.find((e) => e.x === 2 && e.y === 2)?.layer).toBe(2);
  });

  it('enforces 1:1 Beach Edge no-terraforming rule while allowing Beach items', () => {
    const beachPlan = makeBasePlan({
      planetRegion: {
        startChunkX: 4,
        startChunkY: 7,
        chunksW: 2,
        chunksH: 2,
        label: 'South Beach Test',
      },
      layers: {
        water: [],
        // Raising a cliff at y=20 lands inside outer South Beach row W(4,8) -> ILLEGAL!
        elevation: [{ x: 4, y: 20, layer: 2 }],
        paths: [],
        // Placing a palm tree on Beach row W(4,8) -> LEGAL!
        objects: [
          {
            id: 'p1',
            catalogId: 'palm_beach_tree',
            name: 'Coastal Palm Tree',
            subtab: 'Greenery',
            kind: 'tree',
            x: 8,
            y: 22,
            w: 2,
            h: 2,
            layer: 1,
            rotation: 0,
            areaLoad: 315,
          },
        ],
      },
    });
    const invalidReport = validateBlueprint(beachPlan);
    expect(invalidReport.valid).toBe(false);
    expect(invalidReport.issues.some((i) => i.category === 'beach_terrain')).toBe(true);

    const validBeachPlan = {
      ...beachPlan,
      layers: { ...beachPlan.layers, elevation: [] },
    };
    const validReport = validateBlueprint(validBeachPlan);
    expect(validReport.valid).toBe(true);
  });

  it('enforces maxPerPlanet uniqueness (1 cottage max) and top half-chunk (16x8) geometry', () => {
    const plan = makeBasePlan({
      gridWidth: 16,
      gridHeight: 24,
      planetRegion: {
        startChunkX: 4,
        startChunkY: 0,
        chunksW: 1,
        chunksH: 2,
        label: 'North Half-Row Test',
      },
      layers: {
        water: [],
        elevation: [],
        paths: [],
        objects: [
          { id: 'c1', catalogId: 'player_cottage', name: 'Planet Tender Cottage', subtab: 'Outdoor', kind: 'structure', x: 1, y: 10, w: 4, h: 4, layer: 1, rotation: 0, areaLoad: 2450 },
          { id: 'c2', catalogId: 'player_cottage', name: 'Planet Tender Cottage', subtab: 'Outdoor', kind: 'structure', x: 7, y: 10, w: 4, h: 4, layer: 1, rotation: 0, areaLoad: 2450 },
        ],
      },
    });
    const report = validateBlueprint(plan);
    expect(report.valid).toBe(false);
    expect(report.issues.some((i) => i.category === 'uniqueness')).toBe(true);
    // Verify Row 0 top half-chunk is exactly 8 tiles tall and Row 1 starts at y=8
    const topHalf = report.chunks.find((c) => c.chunkId === 'W(4,0)');
    const inlandRow1 = report.chunks.find((c) => c.chunkId === 'W(4,1)');
    expect(topHalf?.tileBounds.h).toBe(8);
    expect(inlandRow1?.tileBounds.y).toBe(8);
    expect(inlandRow1?.tileBounds.h).toBe(16);
  });

  it('expands compact BotanicalZones deterministically and counts their Area Load', () => {
    const pts = expandBotanicalZone({
      id: 'bz-test',
      name: 'Tulip Garden',
      kind: 'flower_garden',
      pattern: 'rainbow_rows',
      x: 2,
      y: 2,
      w: 10,
      h: 6,
      layer: 1,
      palette: ['#f472b6', '#38bdf8', '#facc15'],
      density: 1.0,
      unitLoad: 25,
    });
    expect(pts.length).toBe(60);

    const plan = makeBasePlan({
      layers: {
        water: [],
        elevation: [],
        paths: [],
        objects: [],
        botanicalZones: [
          {
            id: 'bz-test',
            name: 'Tulip Garden',
            kind: 'flower_garden',
            pattern: 'rainbow_rows',
            x: 2,
            y: 2,
            w: 10,
            h: 6,
            layer: 10,
            palette: ['#f472b6', '#38bdf8', '#facc15'],
            density: 1.0,
            unitLoad: 25,
          },
        ],
      },
    });
    const report = validateBlueprint(plan);
    expect(report.valid).toBe(true);
    expect(report.chunks.find((c) => c.chunkId === 'C(0,0)')?.usedLoad).toBe(1500);
  });

  it('verifies the 6-district Full-Planet Master Plan stays strictly inside 10x8.5 with zero chunk overlap', () => {
    const occupiedChunks = new Set<string>();
    for (const d of DEFAULT_PLANET_MASTER_PLAN.districts) {
      expect(d.region.startChunkX).toBeGreaterThanOrEqual(0);
      expect(d.region.startChunkY).toBeGreaterThanOrEqual(0);
      expect(d.region.startChunkX + d.region.chunksW).toBeLessThanOrEqual(10);
      expect(d.region.startChunkY + d.region.chunksH).toBeLessThanOrEqual(9);
      for (let dy = 0; dy < d.region.chunksH; dy++) {
        for (let dx = 0; dx < d.region.chunksW; dx++) {
          const key = `${d.region.startChunkX + dx},${d.region.startChunkY + dy}`;
          expect(occupiedChunks.has(key), `Chunk ${key} overlapped in ${d.name}`).toBe(false);
          occupiedChunks.add(key);
        }
      }
    }
    expect(DEFAULT_PLANET_MASTER_PLAN.districts.length).toBe(6);
  });
});
