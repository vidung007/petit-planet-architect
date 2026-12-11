import { PETIT_PLANET_PACK, tierRank } from '../data/petitPlanetPack';
import type {
  BlueprintPlan,
  BotanicalZone,
  ChunkLoadSummary,
  CraftingTotal,
  GamePack,
  PlacedObject,
  ShoppingItem,
  ValidationIssue,
  ValidationReport,
} from '../types/blueprint';

export interface ValidateOptions {
  pack?: GamePack;
  chunkSizeOverride?: number;
  safeLoadTargetOverride?: number;
}

export interface ExpandedBotanicalPoint {
  x: number;
  y: number;
  layer: number;
  color: string;
  speciesId: string;
  kind: BotanicalZone['kind'];
  zoneName: string;
  unitLoad: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** True if world chunk coordinate (worldCx in 0..9, worldCy in 0..8) is an outer Beach edge chunk */
export function isWorldBeachChunk(
  worldCx: number,
  worldCy: number,
  pack: GamePack = PETIT_PLANET_PACK
): boolean {
  return (
    worldCx <= 0 ||
    worldCx >= pack.worldGrid.planetChunksWide - 1 ||
    worldCy <= 0 ||
    worldCy >= pack.worldGrid.planetChunkRows - 1
  );
}

/**
 * Maps a local tile (x, y) inside a plan to its local chunk index (cx, cy)
 * AND its real 1:1 planet chunk index (worldCx, worldCy), accounting for row 0's 8-tile half-chunk height!
 */
export function getLocalAndWorldChunk(
  plan: BlueprintPlan,
  tileX: number,
  tileY: number,
  chunkSize: number,
  pack: GamePack = PETIT_PLANET_PACK
): {
  cx: number;
  cy: number;
  chunkId: string;
  worldCx: number | null;
  worldCy: number | null;
  isBeach: boolean;
} {
  const offset = plan.chunkOriginOffset;
  const cx = Math.floor((tileX - offset.x) / chunkSize);

  const startsAtTopHalfRow = plan.planetRegion?.startChunkY === 0;
  const halfH = pack.worldGrid.topRowHalfHeightTiles;

  let cy: number;
  if (startsAtTopHalfRow) {
    cy = tileY < halfH ? 0 : 1 + Math.floor((tileY - halfH) / chunkSize);
  } else {
    cy = Math.floor((tileY - offset.y) / chunkSize);
  }

  const worldCx = plan.planetRegion ? plan.planetRegion.startChunkX + cx : null;
  const worldCy = plan.planetRegion ? plan.planetRegion.startChunkY + cy : null;
  const isBeach =
    worldCx !== null && worldCy !== null ? isWorldBeachChunk(worldCx, worldCy, pack) : false;

  const chunkId =
    worldCx !== null && worldCy !== null ? `W(${worldCx},${worldCy})` : `C(${cx},${cy})`;

  return { cx, cy, chunkId, worldCx, worldCy, isBeach };
}

export function getChunkCoords(
  tileX: number,
  tileY: number,
  chunkSize: number,
  offset: { x: number; y: number }
): { cx: number; cy: number; chunkId: string } {
  const cx = Math.floor((tileX - offset.x) / chunkSize);
  const cy = Math.floor((tileY - offset.y) / chunkSize);
  return { cx, cy, chunkId: `C(${cx},${cy})` };
}

/**
 * Deterministically expands compact BotanicalZone regions into planted flower/tree coordinates.
 * Used identically by the Validator (Area Load), 2D Map, and Three.js InstancedMesh 3D Diorama.
 */
export function expandBotanicalZone(zone: BotanicalZone): ExpandedBotanicalPoint[] {
  const points: ExpandedBotanicalPoint[] = [];
  const palette = zone.palette.length > 0 ? zone.palette : ['#f472b6', '#38bdf8', '#facc15'];
  const species =
    zone.speciesIds && zone.speciesIds.length > 0
      ? zone.speciesIds
      : zone.kind === 'forest_grove'
        ? ['pine_tree', 'blossom_tree', 'fruit_tree']
        : zone.kind === 'shrub_border'
          ? ['cliff_shrub']
          : ['flower_bed'];

  const step = zone.kind === 'forest_grove' ? 2 : 1;

  for (let dy = 0; dy < zone.h; dy += step) {
    for (let dx = 0; dx < zone.w; dx += step) {
      const x = zone.x + dx;
      const y = zone.y + dy;

      // Deterministic pseudo-random hash in [0, 1)
      const hash = (((x * 73856093) ^ (y * 19349663) ^ (zone.id.length * 83492791)) >>> 0) % 1000 / 1000;

      if (zone.pattern === 'checkerboard' && (dx + dy) % 2 === 1 && zone.density < 0.95) {
        continue;
      }
      if (zone.pattern === 'organic_meadow' || zone.pattern === 'forest_canopy') {
        if (hash > zone.density) continue;
      } else if (hash > Math.max(zone.density, 0.99)) {
        continue;
      }

      let colorIdx = 0;
      if (zone.pattern === 'color_stripes') {
        colorIdx = dx % palette.length;
      } else if (zone.pattern === 'rainbow_rows') {
        colorIdx = dy % palette.length;
      } else if (zone.pattern === 'checkerboard') {
        colorIdx = (dx + dy) % palette.length;
      } else if (zone.pattern === 'orchard_grid') {
        colorIdx = Math.floor(dx / step) % palette.length;
      } else {
        colorIdx = Math.floor(hash * palette.length) % palette.length;
      }

      const speciesId = species[colorIdx % species.length];
      points.push({
        x,
        y,
        layer: zone.layer,
        color: palette[colorIdx],
        speciesId,
        kind: zone.kind,
        zoneName: zone.name,
        unitLoad: zone.unitLoad,
      });
    }
  }
  return points;
}

export function validateBlueprint(
  plan: BlueprintPlan,
  options: ValidateOptions = {}
): ValidationReport {
  const pack = options.pack ?? PETIT_PLANET_PACK;
  const chunkSize = options.chunkSizeOverride ?? plan.chunkSize ?? pack.worldGrid.defaultChunkSize;
  const cap = pack.worldGrid.chunkAreaLoadCap;
  const safeTarget = options.safeLoadTargetOverride ?? pack.worldGrid.safeLoadTarget;
  const warningThreshold = pack.worldGrid.warningThreshold;
  const baseLayer = plan.baseLayer ?? pack.worldGrid.baseElevationLayer;

  const issues: ValidationIssue[] = [];
  let issueCounter = 1;
  const addIssue = (issue: Omit<ValidationIssue, 'id'>) => {
    issues.push({ id: `iss-${issueCounter++}`, ...issue });
  };

  const catalogById = new Map(pack.catalog.map((c) => [c.id, c]));
  const planTierRank = tierRank(plan.progressionTier);

  const elevMap = new Map<string, number>();
  for (const e of plan.layers.elevation) {
    elevMap.set(`${e.x},${e.y}`, e.layer);
  }
  const waterMap = new Map<string, (typeof plan.layers.water)[number]>();
  for (const w of plan.layers.water) {
    waterMap.set(`${w.x},${w.y}`, w);
  }
  const elevAt = (x: number, y: number) => elevMap.get(`${x},${y}`) ?? baseLayer;

  // 1. Discover all chunks intersecting the plan grid (supporting top half-chunk row 0 = 8 tiles tall!)
  const chunkMap = new Map<
    string,
    {
      cx: number;
      cy: number;
      bounds: { x: number; y: number; w: number; h: number };
      usedLoad: number;
      objectCount: number;
      contrib: Map<string, { name: string; load: number; count: number }>;
    }
  >();

  const startsAtTopHalfRow = plan.planetRegion?.startChunkY === 0;
  const halfH = pack.worldGrid.topRowHalfHeightTiles;

  const yBands: { cy: number; y: number; h: number }[] = [];
  if (startsAtTopHalfRow) {
    yBands.push({ cy: 0, y: 0, h: Math.min(halfH, plan.gridHeight) });
    let curY = halfH;
    let cyIdx = 1;
    while (curY < plan.gridHeight) {
      yBands.push({ cy: cyIdx, y: curY, h: Math.min(chunkSize, plan.gridHeight - curY) });
      curY += chunkSize;
      cyIdx++;
    }
  } else {
    let curY = 0;
    let cyIdx = 0;
    while (curY < plan.gridHeight) {
      yBands.push({ cy: cyIdx, y: curY, h: Math.min(chunkSize, plan.gridHeight - curY) });
      curY += chunkSize;
      cyIdx++;
    }
  }

  const xBands: { cx: number; x: number; w: number }[] = [];
  {
    let curX = 0;
    let cxIdx = 0;
    while (curX < plan.gridWidth) {
      xBands.push({ cx: cxIdx, x: curX, w: Math.min(chunkSize, plan.gridWidth - curX) });
      curX += chunkSize;
      cxIdx++;
    }
  }

  for (const yb of yBands) {
    for (const xb of xBands) {
      const info = getLocalAndWorldChunk(plan, xb.x, yb.y, chunkSize, pack);
      chunkMap.set(info.chunkId, {
        cx: xb.cx,
        cy: yb.cy,
        bounds: { x: xb.x, y: yb.y, w: xb.w, h: yb.h },
        usedLoad: 0,
        objectCount: 0,
        contrib: new Map(),
      });
    }
  }

  const addLoadToChunk = (tileX: number, tileY: number, itemName: string, load: number) => {
    const info = getLocalAndWorldChunk(plan, tileX, tileY, chunkSize, pack);
    let bucket = chunkMap.get(info.chunkId);
    if (!bucket) {
      bucket = {
        cx: info.cx,
        cy: info.cy,
        bounds: { x: info.cx * chunkSize, y: info.cy * chunkSize, w: chunkSize, h: chunkSize },
        usedLoad: 0,
        objectCount: 0,
        contrib: new Map(),
      };
      chunkMap.set(info.chunkId, bucket);
    }
    bucket.usedLoad = round2(bucket.usedLoad + load);
    bucket.objectCount += 1;
    const existing = bucket.contrib.get(itemName);
    if (existing) {
      existing.load = round2(existing.load + load);
      existing.count += 1;
    } else {
      bucket.contrib.set(itemName, { name: itemName, load: round2(load), count: 1 });
    }
  };

  // Attribute object load to chunks
  for (const obj of plan.layers.objects) {
    const centerX = Math.floor(obj.x + obj.w / 2);
    const centerY = Math.floor(obj.y + obj.h / 2);
    addLoadToChunk(centerX, centerY, obj.name, obj.areaLoad);
  }

  // Attribute high-density BotanicalZone flora load to chunks
  const allBotanicalPoints: ExpandedBotanicalPoint[] = [];
  for (const bz of plan.layers.botanicalZones ?? []) {
    const pts = expandBotanicalZone(bz);
    for (const p of pts) {
      allBotanicalPoints.push(p);
      addLoadToChunk(p.x, p.y, bz.name, p.unitLoad);
    }
  }

  // Build chunk summaries
  const chunks: ChunkLoadSummary[] = Array.from(chunkMap.entries())
    .map(([chunkId, data]) => {
      const percent = round2((data.usedLoad / cap) * 100);
      const status: ChunkLoadSummary['status'] =
        data.usedLoad > cap
          ? 'exceeded'
          : data.usedLoad >= warningThreshold
            ? 'warning'
            : 'safe';
      const topContributors = Array.from(data.contrib.values())
        .sort((a, b) => b.load - a.load)
        .slice(0, 4);

      return {
        chunkId,
        chunkX: data.cx,
        chunkY: data.cy,
        tileBounds: data.bounds,
        usedLoad: round2(data.usedLoad),
        cap,
        percent,
        status,
        objectCount: data.objectCount,
        topContributors,
      };
    })
    .sort((a, b) => (a.chunkY === b.chunkY ? a.chunkX - b.chunkX : a.chunkY - b.chunkY));

  const lowestChunk = [...chunks].sort((a, b) => a.usedLoad - b.usedLoad)[0];

  for (const chunk of chunks) {
    if (chunk.usedLoad > cap) {
      const heaviest = chunk.topContributors[0];
      addIssue({
        severity: 'error',
        category: 'area_load',
        chunkId: chunk.chunkId,
        message: `Chunk ${chunk.chunkId} exceeds the 10,000 Area Load cap (${chunk.usedLoad.toFixed(2)} / ${cap}). Placement will fail and crops cannot grow here.`,
        suggestion:
          heaviest && lowestChunk && lowestChunk.chunkId !== chunk.chunkId
            ? `Shift "${heaviest.name}" (~${heaviest.load.toFixed(0)} load) across the seam into ${lowestChunk.chunkId} (${lowestChunk.usedLoad.toFixed(0)} / ${cap}).`
            : `Relocate heavy houses, trees, or botanical beds across a neighboring chunk seam.`,
      });
    } else if (chunk.usedLoad > safeTarget) {
      addIssue({
        severity: 'warning',
        category: 'area_load',
        chunkId: chunk.chunkId,
        message: `Chunk ${chunk.chunkId} is in the orange load zone (${chunk.usedLoad.toFixed(2)} / ${cap}, ${chunk.percent}%).`,
        suggestion:
          lowestChunk && lowestChunk.chunkId !== chunk.chunkId
            ? `Consider shifting 1–2 trees or props toward ${lowestChunk.chunkId} (${lowestChunk.usedLoad.toFixed(0)} / ${cap}) to keep an ${safeTarget.toLocaleString()} safety buffer.`
            : `Leave at least 1,500 load headroom for crop growth and seasonal decor.`,
      });
    }
  }

  // 2. REAL 1:1 BEACH EDGE NO-TERRAFORMING RULE (when enabled by Game Pack)
  if (plan.planetRegion && pack.worldGrid.hasBeachPerimeter !== false) {
    let beachElevViolations = 0;
    let beachWaterViolations = 0;
    let firstBeachTile: { x: number; y: number } | undefined;

    for (const e of plan.layers.elevation) {
      if (e.layer !== baseLayer) {
        const info = getLocalAndWorldChunk(plan, e.x, e.y, chunkSize, pack);
        if (info.isBeach) {
          beachElevViolations++;
          if (!firstBeachTile) firstBeachTile = { x: e.x, y: e.y };
        }
      }
    }
    for (const w of plan.layers.water) {
      const info = getLocalAndWorldChunk(plan, w.x, w.y, chunkSize, pack);
      if (info.isBeach && w.kind !== 'coast') {
        beachWaterViolations++;
        if (!firstBeachTile) firstBeachTile = { x: w.x, y: w.y };
      }
    }

    if (beachElevViolations > 0 || beachWaterViolations > 0) {
      addIssue({
        severity: 'error',
        category: 'beach_terrain',
        tile: firstBeachTile,
        message: `Beach edge chunks cannot be terraformed (${beachElevViolations} raised cliff tiles, ${beachWaterViolations} carved river/waterfall tiles in outer coastal boxes).`,
        suggestion:
          'Keep outer Beach chunks flat at Layer 1 and decorate them with Items (palms, stalls, seating, lanterns), or move cliffs/rivers inward to inland chunks.',
      });
    }
  }

  // 3. UNIQUENESS & MAX-PER-PLANET RULES (Luca Arbor = 1, Cottage = 1, Neighbor Houses <= 11)
  const countsByCatalog = new Map<string, number>();
  for (const obj of plan.layers.objects) {
    countsByCatalog.set(obj.catalogId, (countsByCatalog.get(obj.catalogId) ?? 0) + 1);
  }
  for (const [catalogId, count] of countsByCatalog.entries()) {
    const cat = catalogById.get(catalogId);
    if (cat && typeof cat.maxPerPlanet === 'number' && count > cat.maxPerPlanet) {
      addIssue({
        severity: 'error',
        category: 'uniqueness',
        message: `"${cat.name}" is placed ${count} times, but Petit Planet allows at most ${cat.maxPerPlanet} per planet.`,
        suggestion:
          cat.maxPerPlanet === 1
            ? `Remove extra copies of "${cat.name}" (only 1 exists per planet).`
            : `Reduce "${cat.name}" count to ${cat.maxPerPlanet} or fewer (max resident capacity at Lv. 31).`,
      });
    }
  }

  // 4. Progression Tier Gating
  if (planTierRank < tierRank('endgame_lv23')) {
    if (plan.layers.water.length > 0) {
      addIssue({
        severity: 'error',
        category: 'progression',
        message: `Plan includes ${plan.layers.water.length} water/waterfall tiles, but Water Mode (Slot 4) unlocks at Luca Arbor Lv. 23+.`,
        suggestion: `Switch target tier to Endgame (Lv. 23+) or replace sculpted waterways with blue wildflower/pebble dry-stream paths for now.`,
      });
    }
    const raised = plan.layers.elevation.filter((e) => e.layer !== baseLayer);
    if (raised.length > 0) {
      addIssue({
        severity: 'error',
        category: 'progression',
        message: `Plan modifies terrain elevation on ${raised.length} tiles (outside Layer ${baseLayer}), but Cliff Mode (Slot 3) unlocks at Lv. 23+.`,
        suggestion: `Switch target tier to Endgame (Lv. 23+) or flatten terrain to Layer ${baseLayer} and frame zones with tall trees instead.`,
      });
    }
  }

  if (planTierRank < tierRank('mid_lv14') && plan.layers.paths.length > 0) {
    addIssue({
      severity: 'error',
      category: 'progression',
      message: `Plan paints ${plan.layers.paths.length} Path/Decal tiles, which require Planet Maker Path Mode (Tier 2 · Lv. 10–14).`,
      suggestion: `Upgrade to Tier 2 (Mid) or use furniture/fences to outline zones in Tier 1.`,
    });
  }

  for (const obj of plan.layers.objects) {
    const cat = catalogById.get(obj.catalogId);
    if (cat && tierRank(cat.unlockTier) > planTierRank) {
      addIssue({
        severity: 'error',
        category: 'progression',
        tile: { x: obj.x, y: obj.y },
        message: `"${obj.name}" requires ${cat.unlockTier} tier, which is locked for ${plan.progressionTier}.`,
        suggestion: `Swap "${obj.name}" for an unlocked item or raise the target progression tier.`,
      });
    }
  }

  // 5. Highland Geometry (adapts dynamically to active Game Pack's maxHighlandDelta & recession rules!)
  const maxLayer = baseLayer + pack.worldGrid.maxHighlandDelta;
  const shrinkStep = pack.worldGrid.highlandShrinkEveryNLevels;
  let taperViolations = 0;
  for (const e of plan.layers.elevation) {
    if (e.layer > maxLayer) {
      addIssue({
        severity: 'error',
        category: 'highland_geometry',
        tile: { x: e.x, y: e.y },
        message: `Tile (${e.x},${e.y}) is at Layer ${e.layer}, exceeding ${pack.shortName ?? pack.name}'s max of ${pack.worldGrid.maxHighlandDelta} cliff layers above ground (Layer ${maxLayer}).`,
        suggestion:
          pack.worldGrid.maxHighlandDelta === 0
            ? `Keep terrain flat at Layer ${baseLayer} in ${pack.shortName ?? pack.name}.`
            : `Lower this plateau to Layer ${maxLayer} or below.`,
      });
    }
    const cliffDelta = e.layer - baseLayer;
    if (shrinkStep > 0 && cliffDelta > shrinkStep) {
      const requiredBandFloor = baseLayer + Math.floor((cliffDelta - 1) / shrinkStep) * shrinkStep;
      const fourSides = [
        elevAt(e.x - 1, e.y),
        elevAt(e.x + 1, e.y),
        elevAt(e.x, e.y - 1),
        elevAt(e.x, e.y + 1),
      ];
      if (fourSides.some((nl) => nl < requiredBandFloor)) {
        taperViolations += 1;
      }
    }
  }
  if (taperViolations > 0) {
    addIssue({
      severity: 'error',
      category: 'highland_geometry',
      message: `${taperViolations} upper cliff tiles violate the official recession rule (must recede inward by 1 tile on all 4 sides every ${shrinkStep} cliff layers added).`,
      suggestion: `Widen the lower ${shrinkStep}-layer cliff base by at least 1 tile on N, S, E, and W around any Layer ${baseLayer + shrinkStep + 1}+ plateau.`,
    });
  }

  // 6. Waterfalls, Bridges, Ramps Placement Validation
  const waterfalls = plan.layers.water.filter((w) => w.kind === 'waterfall');
  for (const w of waterfalls) {
    const tileElev = elevAt(w.x, w.y);
    if (tileElev <= baseLayer) {
      addIssue({
        severity: 'error',
        category: 'placement',
        tile: { x: w.x, y: w.y },
        message: `Waterfall at (${w.x},${w.y}) sits on flat Layer ${tileElev}; waterfalls require an elevated highland platform.`,
        suggestion: `Raise the platform under (${w.x},${w.y}) to at least Layer ${baseLayer + 1}.`,
      });
    } else {
      const leftHigh = elevAt(w.x - 1, w.y) >= tileElev;
      const rightHigh = elevAt(w.x + 1, w.y) >= tileElev;
      const upHigh = elevAt(w.x, w.y - 1) >= tileElev;
      const downHigh = elevAt(w.x, w.y + 1) >= tileElev;
      if (!(leftHigh && rightHigh) && !(upHigh && downHigh)) {
        addIssue({
          severity: 'error',
          category: 'placement',
          tile: { x: w.x, y: w.y },
          message: `Waterfall at (${w.x},${w.y}) isn't centered on a highland platform (missing cliff shoulders on both sides).`,
          suggestion: `Widen the Layer ${tileElev} highland by at least 1 tile on both flanks of the waterfall.`,
        });
      }
    }
  }

  for (const obj of plan.layers.objects) {
    if (
      obj.x < 0 ||
      obj.y < 0 ||
      obj.x + obj.w > plan.gridWidth ||
      obj.y + obj.h > plan.gridHeight
    ) {
      addIssue({
        severity: 'error',
        category: 'placement',
        tile: { x: obj.x, y: obj.y },
        message: `"${obj.name}" at (${obj.x},${obj.y}) extends outside the ${plan.gridWidth}×${plan.gridHeight} zone grid.`,
        suggestion: `Shift "${obj.name}" inside valid coordinates.`,
      });
    }

    if (obj.kind === 'bridge') {
      const horizontal = obj.w >= obj.h;
      const startAnchor = horizontal
        ? !waterMap.has(`${obj.x - 1},${obj.y}`)
        : !waterMap.has(`${obj.x},${obj.y - 1}`);
      const endAnchor = horizontal
        ? !waterMap.has(`${obj.x + obj.w},${obj.y}`)
        : !waterMap.has(`${obj.x},${obj.y + obj.h}`);

      if (!startAnchor || !endAnchor) {
        addIssue({
          severity: 'error',
          category: 'placement',
          tile: { x: obj.x, y: obj.y },
          message: `Bridge "${obj.name}" at (${obj.x},${obj.y}) does not anchor both ends onto a riverbank or cliff.`,
          suggestion: `Adjust bridge span or widen riverbanks so both ends rest cleanly on dry terrain.`,
        });
      }
    }

    if (obj.kind === 'ramp') {
      const perimeterTiles: [number, number][] = [];
      for (let dx = 0; dx < obj.w; dx++) {
        perimeterTiles.push([obj.x + dx, obj.y - 1], [obj.x + dx, obj.y + obj.h]);
      }
      for (let dy = 0; dy < obj.h; dy++) {
        perimeterTiles.push([obj.x - 1, obj.y + dy], [obj.x + obj.w, obj.y + dy]);
      }
      const touchesHigherCliff = perimeterTiles.some(([px, py]) => elevAt(px, py) > obj.layer);
      if (!touchesHigherCliff && planTierRank >= tierRank('endgame_lv23')) {
        addIssue({
          severity: 'error',
          category: 'placement',
          tile: { x: obj.x, y: obj.y },
          message: `Ramp "${obj.name}" at (${obj.x},${obj.y}) isn't seated against an elevated cliff face.`,
          suggestion: `Place a Layer ${obj.layer + 1}+ cliff directly against the ramp's upper end.`,
        });
      }
    }
  }

  // 7. Footprint Overlap Check
  const occupied = new Map<string, PlacedObject>();
  for (const obj of plan.layers.objects) {
    for (let dy = 0; dy < obj.h; dy++) {
      for (let dx = 0; dx < obj.w; dx++) {
        const key = `${obj.x + dx},${obj.y + dy},${obj.layer}`;
        const prev = occupied.get(key);
        if (prev && prev.id !== obj.id) {
          addIssue({
            severity: 'error',
            category: 'overlap',
            tile: { x: obj.x + dx, y: obj.y + dy },
            message: `Overlap at (${obj.x + dx},${obj.y + dy}): "${obj.name}" collides with "${prev.name}".`,
            suggestion: `Shift "${obj.name}" to an open tile so neither object has to be relocated mid-build.`,
          });
        } else {
          occupied.set(key, obj);
        }
      }
    }
  }

  // 8. Pro Design-Rule & Master Finishing Heuristics
  if (waterfalls.length > 0) {
    const hasWaterfallWeight = plan.layers.objects.some(
      (o) =>
        (o.kind === 'rock' || o.catalogId === 'cliff_shrub' || o.catalogId === 'potted_fern') &&
        waterfalls.some((wf) => Math.hypot(o.x - wf.x, o.y - wf.y) <= 4.5)
    );
    if (!hasWaterfallWeight) {
      addIssue({
        severity: 'tip',
        category: 'design_heuristic',
        message: 'Waterfall flanks have room for extra "visual weight" (mossy boulders & layered shrubs).',
        suggestion:
          'Run the "Add Finishing Touches ✨" detailer pass to frame waterfall shoulders with mossy boulders, cliff shrubs, and mist lighting.',
      });
    }
  }

  if (plan.layers.paths.length >= 6) {
    const roundedCount = plan.layers.paths.filter(
      (p) => (p.roundedCorners && p.roundedCorners.length > 0) || p.decalId
    ).length;
    if (roundedCount === 0) {
      addIssue({
        severity: 'tip',
        category: 'design_heuristic',
        message: 'Paths have no Refine Edges [3] corners or Decal accents yet.',
        suggestion:
          'Use Path Tool [3] Refine Edges (Scissors) on outer turns and sprinkle Leaf Trail or Blossom Petals decals over seams (or press T with the Paint Roller on foot).',
      });
    }
  }

  const lightingCount = plan.layers.objects.filter((o) => o.kind === 'lighting').length;
  if (lightingCount === 0) {
    addIssue({
      severity: 'tip',
      category: 'design_heuristic',
      message: 'No warm twilight lighting anchors placed yet.',
      suggestion:
        'Add 3–5 Warm Paper & Stone Lanterns or a Gathering Campfire for dramatic twilight contrast.',
    });
  }

  // 9. Shopping List & Crafting Totals (including Botanical Zones!)
  const shoppingMap = new Map<string, ShoppingItem>();
  const craftMap = new Map<string, { count: number; usedFor: Set<string> }>();

  for (const obj of plan.layers.objects) {
    if (obj.lockedAnchor) continue;
    const cat = catalogById.get(obj.catalogId);
    const existing = shoppingMap.get(obj.catalogId);
    if (existing) {
      existing.count += 1;
      existing.totalLoad = round2(existing.totalLoad + obj.areaLoad);
    } else {
      shoppingMap.set(obj.catalogId, {
        catalogId: obj.catalogId,
        name: obj.name,
        subtab: obj.subtab,
        count: 1,
        unitLoad: obj.areaLoad,
        totalLoad: round2(obj.areaLoad),
        source: cat?.source ?? 'Planet Catalog / Crafting',
        unlockTier: cat?.unlockTier ?? 'early',
      });
    }
    if (cat?.craftRecipe) {
      for (const ing of cat.craftRecipe) {
        const c = craftMap.get(ing.material) ?? { count: 0, usedFor: new Set<string>() };
        c.count += ing.count;
        c.usedFor.add(obj.name);
        craftMap.set(ing.material, c);
      }
    }
  }

  // Aggregate BotanicalZone counts into Shopping List
  const bzCounts = new Map<string, { count: number; totalLoad: number; unitLoad: number; speciesId: string }>();
  for (const p of allBotanicalPoints) {
    const key = `bz:${p.zoneName}:${p.speciesId}`;
    const cur = bzCounts.get(key) ?? { count: 0, totalLoad: 0, unitLoad: p.unitLoad, speciesId: p.speciesId };
    cur.count += 1;
    cur.totalLoad = round2(cur.totalLoad + p.unitLoad);
    bzCounts.set(key, cur);
  }
  for (const [key, data] of bzCounts.entries()) {
    const cat = catalogById.get(data.speciesId);
    const label = key.split(':')[1];
    shoppingMap.set(key, {
      catalogId: key,
      name: `${cat?.name ?? 'Botanical Flora'} (${label})`,
      subtab: 'Greenery',
      count: data.count,
      unitLoad: data.unitLoad,
      totalLoad: data.totalLoad,
      source: cat?.source ?? 'Seeds / Botanical Nursery',
      unlockTier: 'early',
    });
  }

  const shoppingList = Array.from(shoppingMap.values()).sort((a, b) => b.totalLoad - a.totalLoad);
  const craftingMaterials: CraftingTotal[] = Array.from(craftMap.entries())
    .map(([material, data]) => ({
      material,
      count: data.count,
      usedFor: Array.from(data.usedFor),
    }))
    .sort((a, b) => b.count - a.count);

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const tipCount = issues.filter((i) => i.severity === 'tip').length;
  const score = Math.max(0, Math.min(100, 100 - errorCount * 18 - warningCount * 6 - tipCount * 2));

  const totalLoadAcrossChunks = round2(chunks.reduce((acc, c) => acc + c.usedLoad, 0));

  return {
    valid: errorCount === 0,
    score,
    chunks,
    totalLoadAcrossChunks,
    effectiveCombinedCap: chunks.length * cap,
    issues,
    shoppingList,
    craftingMaterials,
  };
}
