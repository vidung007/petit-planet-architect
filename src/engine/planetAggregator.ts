import { PETIT_PLANET_PACK } from '../data/petitPlanetPack';
import type {
  BlueprintPlan,
  CraftingTotal,
  GamePack,
  PlanetDistrict,
  PlanetMasterPlan,
  ShoppingItem,
  ValidationReport,
} from '../types/blueprint';
import { expandBotanicalZone, validateBlueprint } from './validator';

export interface PlanetShoppingItem extends ShoppingItem {
  districts: string[];
}

export interface PlanetUniquenessCheck {
  catalogId: string;
  name: string;
  maxAllowed: number;
  actualCount: number;
  status: 'ok' | 'exceeded';
  placedInDistricts: { districtName: string; planId: string; count: number }[];
}

export interface DistrictSeamCheck {
  id: string;
  districtA: string;
  districtB: string;
  planIdA: string;
  planIdB: string;
  sharedEdge: 'east-west' | 'north-south' | 'declared-link';
  status: 'aligned' | 'needs_bridge' | 'linked_via_corridor';
  summary: string;
  suggestion: string;
}

export interface BuiltDistrictSummary {
  district: PlanetDistrict;
  plan: BlueprintPlan;
  validation: ValidationReport;
  neighborCount: number;
  flowerCount: number;
  woodlandTreeCount: number;
}

export interface PlanetWideReport {
  builtCount: number;
  totalDistricts: number;
  builtSummaries: BuiltDistrictSummary[];
  unbuiltDistricts: PlanetDistrict[];
  totalNeighborHouses: number;
  maxNeighborHouses: number;
  totalPlacedObjects: number;
  totalBotanicalFlowers: number;
  totalBotanicalTrees: number;
  totalAreaLoad: number;
  masterShoppingList: PlanetShoppingItem[];
  masterCraftingMaterials: CraftingTotal[];
  uniquenessChecks: PlanetUniquenessCheck[];
  seamChecks: DistrictSeamCheck[];
  hasPlanetErrors: boolean;
  planetScore: number;
}

/** Converts a local blueprint tile (x,y) to real 1:1 planet tile coordinates (0..159, 0..135) */
function localToWorldTile(plan: BlueprintPlan, x: number, y: number): { wx: number; wy: number } {
  const cs = plan.chunkSize || 16;
  const reg = plan.planetRegion;
  if (!reg) return { wx: x, wy: y };
  const wx = reg.startChunkX * cs + x;
  const wy =
    reg.startChunkY === 0
      ? y
      : 8 + (reg.startChunkY - 1) * cs + y;
  return { wx, wy };
}

function getWorldTileBounds(plan: BlueprintPlan): { x0: number; y0: number; x1: number; y1: number } {
  const topLeft = localToWorldTile(plan, 0, 0);
  return {
    x0: topLeft.wx,
    y0: topLeft.wy,
    x1: topLeft.wx + plan.gridWidth - 1,
    y1: topLeft.wy + plan.gridHeight - 1,
  };
}

/**
 * Deterministic planet-wide aggregator across all built districts of a PlanetMasterPlan:
 * - Master Shopping & Crafting List
 * - Planet-wide Neighbor House tally (X / 11) & unique 1-per-planet landmark audit
 * - Cross-district border road/river seam alignment check
 */
export function aggregatePlanetReport(
  masterPlan: PlanetMasterPlan,
  plans: BlueprintPlan[],
  options?: {
    pack?: GamePack;
    chunkSizeOverride?: number;
    safeLoadTargetOverride?: number;
  }
): PlanetWideReport {
  const pack = options?.pack ?? PETIT_PLANET_PACK;
  const catalogById = new Map(pack.catalog.map((c) => [c.id, c]));
  const plansById = new Map(plans.map((p) => [p.id, p]));

  const builtSummaries: BuiltDistrictSummary[] = [];
  const unbuiltDistricts: PlanetDistrict[] = [];

  for (const dist of masterPlan.districts) {
    const linked = dist.blueprintId ? plansById.get(dist.blueprintId) : undefined;
    if (!linked) {
      unbuiltDistricts.push(dist);
      continue;
    }
    const validation = validateBlueprint(linked, {
      pack,
      chunkSizeOverride: options?.chunkSizeOverride,
      safeLoadTargetOverride: options?.safeLoadTargetOverride,
    });
    const neighborCount = linked.layers.objects.filter(
      (o) => o.catalogId === 'neighbor_house'
    ).length;

    let flowerCount = 0;
    let woodlandTreeCount = 0;
    for (const z of linked.layers.botanicalZones ?? []) {
      const pts = expandBotanicalZone(z);
      if (z.kind === 'forest_grove') woodlandTreeCount += pts.length;
      else flowerCount += pts.length;
    }

    builtSummaries.push({
      district: dist,
      plan: linked,
      validation,
      neighborCount,
      flowerCount,
      woodlandTreeCount,
    });
  }

  // 1. Aggregate Master Shopping List & Crafting Materials
  const shopMap = new Map<string, PlanetShoppingItem>();
  const craftMap = new Map<string, { count: number; usedFor: Set<string> }>();

  let totalNeighborHouses = 0;
  let totalPlacedObjects = 0;
  let totalBotanicalFlowers = 0;
  let totalBotanicalTrees = 0;
  let totalAreaLoad = 0;

  // Track unique/capped catalog items across ALL built districts
  const globalCatalogPlacements = new Map<
    string,
    { total: number; byDistrict: { districtName: string; planId: string; count: number }[] }
  >();

  for (const summary of builtSummaries) {
    totalNeighborHouses += summary.neighborCount;
    totalPlacedObjects += summary.plan.layers.objects.length;
    totalBotanicalFlowers += summary.flowerCount;
    totalBotanicalTrees += summary.woodlandTreeCount;
    totalAreaLoad += summary.validation.totalLoadAcrossChunks;

    for (const item of summary.validation.shoppingList) {
      const existing = shopMap.get(item.catalogId);
      if (existing) {
        existing.count += item.count;
        existing.totalLoad = Number((existing.totalLoad + item.totalLoad).toFixed(2));
        if (!existing.districts.includes(summary.district.name)) {
          existing.districts.push(summary.district.name);
        }
      } else {
        shopMap.set(item.catalogId, {
          ...item,
          districts: [summary.district.name],
        });
      }
    }

    for (const mat of summary.validation.craftingMaterials) {
      const existing = craftMap.get(mat.material) ?? {
        count: 0,
        usedFor: new Set<string>(),
      };
      existing.count += mat.count;
      for (const u of mat.usedFor) existing.usedFor.add(u);
      craftMap.set(mat.material, existing);
    }

    // Count per-district occurrences for capped catalog items
    const districtCounts = new Map<string, number>();
    for (const obj of summary.plan.layers.objects) {
      districtCounts.set(obj.catalogId, (districtCounts.get(obj.catalogId) ?? 0) + 1);
    }
    for (const [catalogId, count] of districtCounts.entries()) {
      const cat = catalogById.get(catalogId);
      if (!cat || typeof cat.maxPerPlanet !== 'number') continue;
      const entry = globalCatalogPlacements.get(catalogId) ?? { total: 0, byDistrict: [] };
      entry.total += count;
      entry.byDistrict.push({
        districtName: summary.district.name,
        planId: summary.plan.id,
        count,
      });
      globalCatalogPlacements.set(catalogId, entry);
    }
  }

  // 2. Build Planet-Wide Uniqueness & Neighbor Capacity Audit
  const cappedCatalogItems = pack.catalog.filter(
    (c) => typeof c.maxPerPlanet === 'number'
  );
  const uniquenessChecks: PlanetUniquenessCheck[] = cappedCatalogItems.map((cat) => {
    const rec = globalCatalogPlacements.get(cat.id);
    const actualCount = rec?.total ?? 0;
    const maxAllowed = cat.maxPerPlanet ?? 1;
    return {
      catalogId: cat.id,
      name: cat.name,
      maxAllowed,
      actualCount,
      status: actualCount > maxAllowed ? 'exceeded' : 'ok',
      placedInDistricts: rec?.byDistrict ?? [],
    };
  });

  // 3. Cross-District Border & Road/River Seam Alignment Checker
  const seamChecks: DistrictSeamCheck[] = [];
  for (let i = 0; i < builtSummaries.length; i++) {
    for (let j = i + 1; j < builtSummaries.length; j++) {
      const a = builtSummaries[i];
      const b = builtSummaries[j];
      const boxA = getWorldTileBounds(a.plan);
      const boxB = getWorldTileBounds(b.plan);

      const touchesEastWest =
        (boxA.x1 + 1 === boxB.x0 || boxB.x1 + 1 === boxA.x0) &&
        Math.min(boxA.y1, boxB.y1) >= Math.max(boxA.y0, boxB.y0);

      const touchesNorthSouth =
        (boxA.y1 + 1 === boxB.y0 || boxB.y1 + 1 === boxA.y0) &&
        Math.min(boxA.x1, boxB.x1) >= Math.max(boxA.x0, boxB.x0);

      if (touchesEastWest || touchesNorthSouth) {
        const edgePathsA = a.plan.layers.paths
          .map((p) => localToWorldTile(a.plan, p.x, p.y))
          .filter((w) =>
            touchesEastWest
              ? Math.abs(w.wx - (boxA.x1 + 1 === boxB.x0 ? boxA.x1 : boxA.x0)) <= 2 &&
                w.wy >= Math.max(boxA.y0, boxB.y0) &&
                w.wy <= Math.min(boxA.y1, boxB.y1)
              : Math.abs(w.wy - (boxA.y1 + 1 === boxB.y0 ? boxA.y1 : boxA.y0)) <= 2 &&
                w.wx >= Math.max(boxA.x0, boxB.x0) &&
                w.wx <= Math.min(boxA.x1, boxB.x1)
          );

        const edgePathsB = b.plan.layers.paths
          .map((p) => localToWorldTile(b.plan, p.x, p.y))
          .filter((w) =>
            touchesEastWest
              ? Math.abs(w.wx - (boxA.x1 + 1 === boxB.x0 ? boxB.x0 : boxB.x1)) <= 2 &&
                w.wy >= Math.max(boxA.y0, boxB.y0) &&
                w.wy <= Math.min(boxA.y1, boxB.y1)
              : Math.abs(w.wy - (boxA.y1 + 1 === boxB.y0 ? boxB.y0 : boxB.y1)) <= 2 &&
                w.wx >= Math.max(boxA.x0, boxB.x0) &&
                w.wx <= Math.min(boxA.x1, boxB.x1)
          );

        let alignedMatch: { a: { wx: number; wy: number }; b: { wx: number; wy: number } } | null =
          null;
        for (const pa of edgePathsA) {
          for (const pb of edgePathsB) {
            const dist = Math.abs(pa.wx - pb.wx) + Math.abs(pa.wy - pb.wy);
            if (dist <= 4) {
              alignedMatch = { a: pa, b: pb };
              break;
            }
          }
          if (alignedMatch) break;
        }

        if (alignedMatch) {
          seamChecks.push({
            id: `seam-${a.district.id}-${b.district.id}`,
            districtA: a.district.name,
            districtB: b.district.name,
            planIdA: a.plan.id,
            planIdB: b.plan.id,
            sharedEdge: touchesEastWest ? 'east-west' : 'north-south',
            status: 'aligned',
            summary: `Direct path seam aligned near world tile (${alignedMatch.a.wx}, ${alignedMatch.a.wy})`,
            suggestion: 'Paint a continuous 1–2 tile connector right across the glowing chunk seam in Path Mode [2].',
          });
        } else {
          const midX = Math.floor((Math.max(boxA.x0, boxB.x0) + Math.min(boxA.x1, boxB.x1)) / 2);
          const midY = Math.floor((Math.max(boxA.y0, boxB.y0) + Math.min(boxA.y1, boxB.y1)) / 2);
          seamChecks.push({
            id: `seam-${a.district.id}-${b.district.id}`,
            districtA: a.district.name,
            districtB: b.district.name,
            planIdA: a.plan.id,
            planIdB: b.plan.id,
            sharedEdge: touchesEastWest ? 'east-west' : 'north-south',
            status: 'needs_bridge',
            summary: `Shared border has no matching path tiles within 2 tiles of the seam.`,
            suggestion: `Extend a curved trail from both districts toward shared border midpoint (${
              touchesEastWest ? (boxA.x1 + 1 === boxB.x0 ? boxA.x1 : boxA.x0) : midX
            }, ${touchesNorthSouth ? (boxA.y1 + 1 === boxB.y0 ? boxA.y1 : boxA.y0) : midY}) using Path Tool [1] Brush + [3] Refine Edges.`,
          });
        }
      }
    }
  }

  const masterShoppingList = Array.from(shopMap.values()).sort(
    (a, b) => b.totalLoad - a.totalLoad || b.count - a.count
  );
  const masterCraftingMaterials: CraftingTotal[] = Array.from(craftMap.entries())
    .map(([material, v]) => ({
      material,
      count: v.count,
      usedFor: Array.from(v.usedFor),
    }))
    .sort((a, b) => b.count - a.count);

  const uniqueErrors = uniquenessChecks.filter((u) => u.status === 'exceeded').length;
  const districtErrors = builtSummaries.filter((s) => !s.validation.valid).length;
  const unalignedSeams = seamChecks.filter((s) => s.status === 'needs_bridge').length;
  const avgDistrictScore =
    builtSummaries.length > 0
      ? builtSummaries.reduce((acc, s) => acc + s.validation.score, 0) / builtSummaries.length
      : 100;

  const planetScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(avgDistrictScore - uniqueErrors * 15 - unalignedSeams * 4)
    )
  );

  return {
    builtCount: builtSummaries.length,
    totalDistricts: masterPlan.districts.length,
    builtSummaries,
    unbuiltDistricts,
    totalNeighborHouses,
    maxNeighborHouses: pack.worldGrid.maxNeighborHousesEndgame,
    totalPlacedObjects,
    totalBotanicalFlowers,
    totalBotanicalTrees,
    totalAreaLoad: Number(totalAreaLoad.toFixed(2)),
    masterShoppingList,
    masterCraftingMaterials,
    uniquenessChecks,
    seamChecks,
    hasPlanetErrors: uniqueErrors > 0 || districtErrors > 0,
    planetScore,
  };
}

/** Formats the Full-Planet Master Shopping & Crafting List as clean Markdown for Obsidian / Notes */
export function formatPlanetShoppingMarkdown(
  masterPlan: PlanetMasterPlan,
  report: PlanetWideReport
): string {
  const lines: string[] = [
    `# ${masterPlan.name} — Full-Planet Shopping & Crafting Checklist`,
    `> Built Districts: ${report.builtCount}/${report.totalDistricts} · Neighbor Houses: ${report.totalNeighborHouses}/${report.maxNeighborHouses} · Botanicals: ${report.totalBotanicalFlowers} flowers + ${report.totalBotanicalTrees} woodland trees`,
    '',
    '## Crafting Materials',
  ];
  if (report.masterCraftingMaterials.length === 0) {
    lines.push('- None required yet');
  } else {
    for (const mat of report.masterCraftingMaterials) {
      lines.push(`- [ ] **${mat.count}× ${mat.material}** _(for ${mat.usedFor.join(', ')})_`);
    }
  }
  lines.push('', '## Items Across All Built Districts');
  for (const item of report.masterShoppingList) {
    lines.push(
      `- [ ] **${item.count}× ${item.name}** (${item.subtab} · ${item.source}) — _${item.districts.join(', ')}_`
    );
  }
  return lines.join('\n');
}
