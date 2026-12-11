import { describe, expect, it } from 'vitest';
import {
  BOTANICAL_VILLAGE_PLAN,
  COASTAL_BEACH_PLAN,
  CURATED_BLUEPRINTS,
  ENDGAME_SANCTUARY_PLAN,
} from '../data/curatedBlueprints';
import { DEFAULT_PLANET_MASTER_PLAN } from '../data/planetStore';
import {
  aggregatePlanetReport,
  formatPlanetShoppingMarkdown,
} from './planetAggregator';
import type { BlueprintPlan, PlanetMasterPlan } from '../types/blueprint';

describe('Full-Planet aggregator, uniqueness audit & seam checker', () => {
  it('aggregates master shopping list, crafting materials, neighbor houses, and botanicals across built districts', () => {
    const report = aggregatePlanetReport(DEFAULT_PLANET_MASTER_PLAN, CURATED_BLUEPRINTS);

    // Default master plan ships with 3 linked built districts (Central, NW Botanical, South Beach)
    expect(report.builtCount).toBe(3);
    expect(report.totalDistricts).toBe(6);

    // 1 Neighbor House in Central + 5 in Botanical Village = 6 / 11
    expect(report.totalNeighborHouses).toBe(6);
    expect(report.maxNeighborHouses).toBe(11);
    expect(report.hasPlanetErrors).toBe(false);

    // Botanical flowers (66 + 60 = 126) & woodland trees (> 0)
    expect(report.totalBotanicalFlowers).toBe(126);
    expect(report.totalBotanicalTrees).toBeGreaterThan(0);

    // Crafting totals across all 3 districts: 1 Bridge + 3 Ramps = 40 Broken Wood, 20 Stone
    expect(
      report.masterCraftingMaterials.find((m) => m.material === 'Broken Wood')?.count
    ).toBeGreaterThanOrEqual(40);
    expect(
      report.masterCraftingMaterials.find((m) => m.material === 'Stone')?.count
    ).toBeGreaterThanOrEqual(20);

    const md = formatPlanetShoppingMarkdown(DEFAULT_PLANET_MASTER_PLAN, report);
    expect(md).toContain(DEFAULT_PLANET_MASTER_PLAN.name);
    expect(md).toContain('Broken Wood');
  });

  it('catches duplicate 1-per-planet landmarks placed across two separate districts', () => {
    // Accidentally put a second Planet Tender Cottage in Botanical Village!
    const dupBotanical: BlueprintPlan = {
      ...BOTANICAL_VILLAGE_PLAN,
      id: 'dup-botanical-test',
      layers: {
        ...BOTANICAL_VILLAGE_PLAN.layers,
        objects: [
          ...BOTANICAL_VILLAGE_PLAN.layers.objects,
          {
            id: 'extra-cottage',
            catalogId: 'player_cottage',
            name: 'Planet Tender Cottage',
            subtab: 'Outdoor',
            kind: 'structure',
            x: 1,
            y: 25,
            w: 4,
            h: 4,
            layer: 1,
            rotation: 0,
            areaLoad: 2450,
          },
        ],
      },
    };

    const master: PlanetMasterPlan = {
      ...DEFAULT_PLANET_MASTER_PLAN,
      districts: DEFAULT_PLANET_MASTER_PLAN.districts.map((d) =>
        d.id === 'dist-nw-botanical' ? { ...d, blueprintId: dupBotanical.id } : d
      ),
    };

    const report = aggregatePlanetReport(master, [
      ENDGAME_SANCTUARY_PLAN,
      dupBotanical,
      COASTAL_BEACH_PLAN,
    ]);
    expect(report.hasPlanetErrors).toBe(true);
    const cottageCheck = report.uniquenessChecks.find(
      (c) => c.catalogId === 'player_cottage'
    );
    expect(cottageCheck?.status).toBe('exceeded');
    expect(cottageCheck?.actualCount).toBe(2);
    expect(cottageCheck?.placedInDistricts.length).toBe(2);
  });

  it('detects aligned vs unaligned road seams across touching adjacent districts', () => {
    const eastDistrictPlan: BlueprintPlan = {
      ...COASTAL_BEACH_PLAN,
      id: 'east-adjacent-test',
      title: 'East Quarter',
      planetRegion: {
        startChunkX: 6,
        startChunkY: 4,
        chunksW: 2,
        chunksH: 2,
        label: 'East Adjacent',
      },
      layers: {
        water: [],
        elevation: [],
        // Path on west border (x=0, y=22) matches Central Plaza east path near (31,22) -> wait: Central path ends at (25,22)
        paths: [{ x: 0, y: 22, pathId: 'sandstone_cobble' }],
        objects: [],
      },
    };

    const centralWithEdgePath: BlueprintPlan = {
      ...ENDGAME_SANCTUARY_PLAN,
      id: 'central-edge-test',
      layers: {
        ...ENDGAME_SANCTUARY_PLAN.layers,
        paths: [
          ...ENDGAME_SANCTUARY_PLAN.layers.paths,
          { x: 31, y: 22, pathId: 'sandstone_cobble' },
        ],
      },
    };

    const master: PlanetMasterPlan = {
      ...DEFAULT_PLANET_MASTER_PLAN,
      districts: [
        {
          ...DEFAULT_PLANET_MASTER_PLAN.districts[0],
          blueprintId: centralWithEdgePath.id,
        },
        {
          ...DEFAULT_PLANET_MASTER_PLAN.districts[3],
          region: eastDistrictPlan.planetRegion!,
          blueprintId: eastDistrictPlan.id,
        },
      ],
    };

    const alignedReport = aggregatePlanetReport(master, [
      centralWithEdgePath,
      eastDistrictPlan,
    ]);
    expect(alignedReport.seamChecks.length).toBe(1);
    expect(alignedReport.seamChecks[0].status).toBe('aligned');

    // Remove the edge path -> should flag needs_bridge!
    const unalignedReport = aggregatePlanetReport(master, [
      centralWithEdgePath,
      { ...eastDistrictPlan, layers: { ...eastDistrictPlan.layers, paths: [] } },
    ]);
    expect(unalignedReport.seamChecks[0].status).toBe('needs_bridge');
  });
});
