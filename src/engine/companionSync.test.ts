import { describe, expect, it } from 'vitest';
import { ENDGAME_SANCTUARY_PLAN } from '../data/curatedBlueprints';
import {
  applyCompanionAction,
  flattenManualSteps,
  getPlanChunkWindows,
  resolveCompanionViewport,
  resolveStepTargetChunk,
  type CompanionSnapshot,
} from './companionSync';

function makeSnapshot(): CompanionSnapshot {
  const flat = flattenManualSteps(ENDGAME_SANCTUARY_PLAN);
  return {
    plan: ENDGAME_SANCTUARY_PLAN,
    activeStepId: flat[0].step.id,
    completedStepIds: [],
    focusedChunk: 'auto',
    season: 'meadow',
    updatedAt: 1000,
    source: 'studio',
  };
}

describe('Phase 3A Companion live-sync engine', () => {
  it('flattens LEGO manual chapters into ordered sequential steps', () => {
    const flat = flattenManualSteps(ENDGAME_SANCTUARY_PLAN);
    expect(flat.length).toBeGreaterThanOrEqual(8);
    expect(flat[0].globalIndex).toBe(0);
    expect(flat[flat.length - 1].globalIndex).toBe(flat.length - 1);
    expect(flat[0].totalSteps).toBe(flat.length);
  });

  it('auto-focuses the exact 16x16 chunk containing the active LEGO step', () => {
    const windows = getPlanChunkWindows(ENDGAME_SANCTUARY_PLAN);
    expect(windows.length).toBe(4);

    // Step st-c-1 raises cliffs across (18,2)..(29,10) -> inside NE chunk C(1,0)
    const flat = flattenManualSteps(ENDGAME_SANCTUARY_PLAN);
    const cliffStep = flat.find((f) => f.step.id === 'st-c-1')!.step;
    const chunk = resolveStepTargetChunk(ENDGAME_SANCTUARY_PLAN, cliffStep);
    expect(chunk.key).toBe('C(1,0)');
    expect(chunk.x0).toBe(16);
    expect(chunk.y0).toBe(0);
    expect(chunk.w).toBe(16);
    expect(chunk.h).toBe(16);

    const full = resolveCompanionViewport(ENDGAME_SANCTUARY_PLAN, cliffStep, 'full');
    expect(full.w).toBe(32);
    expect(full.h).toBe(32);
  });

  it('handles Prev/Next navigation, Done & Auto-Advance, chunk zoom, and season actions', () => {
    const flat = flattenManualSteps(ENDGAME_SANCTUARY_PLAN);
    let snap = makeSnapshot();

    // Mark step 0 done with autoAdvance -> checks off step 0 & jumps to step 1!
    snap = applyCompanionAction(snap, {
      type: 'toggle_complete',
      stepId: flat[0].step.id,
      autoAdvance: true,
    });
    expect(snap.completedStepIds).toContain(flat[0].step.id);
    expect(snap.activeStepId).toBe(flat[1].step.id);
    expect(snap.source).toBe('companion');

    // Step Prev returns cleanly to step 0
    snap = applyCompanionAction(snap, { type: 'step_delta', delta: -1 });
    expect(snap.activeStepId).toBe(flat[0].step.id);

    // Explicit chunk focus & winter toggle
    snap = applyCompanionAction(snap, { type: 'select_chunk', focusedChunk: 'C(1,1)' });
    expect(snap.focusedChunk).toBe('C(1,1)');

    snap = applyCompanionAction(snap, { type: 'set_season', season: 'winter' });
    expect(snap.season).toBe('winter');
  });
});
