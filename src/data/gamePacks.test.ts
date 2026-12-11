import { describe, expect, it } from 'vitest';
import {
  ANIMAL_CROSSING_PACK,
  BUILTIN_GAME_PACKS,
  STARDEW_VALLEY_PACK,
} from './gamePacks';
import { validateBlueprint } from '../engine/validator';

describe('Phase 3C Multi-Game Pack Architecture', () => {
  it('validates every built-in Game Pack starter blueprint cleanly under its own rules', () => {
    expect(BUILTIN_GAME_PACKS.length).toBe(5);
    for (const bundle of BUILTIN_GAME_PACKS) {
      for (const bp of bundle.starterBlueprints) {
        const report = validateBlueprint(bp, { pack: bundle.pack });
        expect(
          report.valid,
          `[${bundle.pack.packId}] ${bp.title} had errors: ${JSON.stringify(report.issues)}`
        ).toBe(true);
        expect(report.score).toBeGreaterThanOrEqual(90);
      }
    }
  });

  it('enforces pack-specific elevation limits (ACNH 3-tier cliff max vs Stardew flat-only terrain)', () => {
    const acnhStarter = BUILTIN_GAME_PACKS.find(
      (b) => b.pack.packId === 'animal-crossing'
    )!.starterBlueprints[0];
    // ACNH max is Layer 4 (baseLayer 1 + maxHighlandDelta 3) -> Layer 5 must fail!
    const illegalAcnh = {
      ...acnhStarter,
      layers: {
        ...acnhStarter.layers,
        elevation: [...acnhStarter.layers.elevation, { x: 22, y: 4, layer: 5 }],
      },
    };
    const acnhReport = validateBlueprint(illegalAcnh, { pack: ANIMAL_CROSSING_PACK });
    expect(acnhReport.valid).toBe(false);
    expect(acnhReport.issues.some((i) => i.category === 'highland_geometry')).toBe(true);

    // Stardew Valley is flat Layer 1 only (maxHighlandDelta = 0) -> Layer 2 must fail!
    const stardewStarter = BUILTIN_GAME_PACKS.find(
      (b) => b.pack.packId === 'stardew-valley'
    )!.starterBlueprints[0];
    const illegalStardew = {
      ...stardewStarter,
      layers: {
        ...stardewStarter.layers,
        elevation: [{ x: 10, y: 10, layer: 2 }],
      },
    };
    const stardewReport = validateBlueprint(illegalStardew, { pack: STARDEW_VALLEY_PACK });
    expect(stardewReport.valid).toBe(false);
    expect(stardewReport.issues.some((i) => i.category === 'highland_geometry')).toBe(true);
  });
});
