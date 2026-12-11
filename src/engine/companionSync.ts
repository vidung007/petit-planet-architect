import type { BlueprintPlan, ManualChapter, ManualStep } from '../types/blueprint';

export interface FlattenedManualStep {
  chapter: ManualChapter;
  step: ManualStep;
  chapterIndex: number;
  stepIndex: number;
  globalIndex: number;
  totalSteps: number;
}

export interface CompanionChunkWindow {
  key: string; // 'full' | 'C(0,0)' | 'C(1,0)' | ...
  label: string;
  worldLabel: string;
  x0: number;
  y0: number;
  w: number;
  h: number;
}

export interface CompanionDistrictSummary {
  planId: string;
  name: string;
  regionLabel: string;
  accentHex: string;
  totalSteps: number;
  completedSteps: number;
}

export interface CompanionPlanetShopping {
  planetName: string;
  builtCount: number;
  totalDistricts: number;
  totalNeighbors: number;
  maxNeighbors: number;
  craftingMaterials: { material: string; count: number }[];
  items: { catalogId: string; name: string; count: number; subtab: string }[];
}

export interface CompanionSnapshot {
  plan: BlueprintPlan;
  activeStepId: string | null;
  completedStepIds: string[];
  focusedChunk: string; // 'auto' | 'full' | 'C(cx,cy)'
  season: 'meadow' | 'winter';
  availableDistricts?: CompanionDistrictSummary[];
  planetShopping?: CompanionPlanetShopping;
  updatedAt: number;
  source: 'studio' | 'companion';
}

export type CompanionAction =
  | { type: 'select_step'; stepId: string | null }
  | { type: 'step_delta'; delta: 1 | -1 }
  | { type: 'toggle_complete'; stepId: string; autoAdvance?: boolean }
  | { type: 'select_chunk'; focusedChunk: string }
  | { type: 'set_season'; season: 'meadow' | 'winter' }
  | { type: 'switch_plan'; planId: string };

export function flattenManualSteps(plan: BlueprintPlan): FlattenedManualStep[] {
  const raw: { chapter: ManualChapter; step: ManualStep; chapterIndex: number; stepIndex: number }[] = [];
  plan.chapters.forEach((chapter, chapterIndex) => {
    chapter.steps.forEach((step, stepIndex) => {
      raw.push({ chapter, step, chapterIndex, stepIndex });
    });
  });
  const totalSteps = raw.length;
  return raw.map((item, globalIndex) => ({
    ...item,
    globalIndex,
    totalSteps,
  }));
}

export function getPlanChunkWindows(plan: BlueprintPlan): CompanionChunkWindow[] {
  const cs = plan.chunkSize || 16;
  const cols = Math.max(1, Math.ceil(plan.gridWidth / cs));
  const startsAtTopHalf = plan.planetRegion?.startChunkY === 0;

  const rows: { y0: number; h: number; cy: number }[] = [];
  let yCursor = 0;
  let cy = 0;
  while (yCursor < plan.gridHeight) {
    const rowH = startsAtTopHalf && cy === 0 ? Math.min(8, plan.gridHeight - yCursor) : Math.min(cs, plan.gridHeight - yCursor);
    rows.push({ y0: yCursor, h: rowH, cy });
    yCursor += rowH;
    cy++;
  }

  const out: CompanionChunkWindow[] = [];
  for (const row of rows) {
    for (let cx = 0; cx < cols; cx++) {
      const x0 = cx * cs;
      const w = Math.min(cs, plan.gridWidth - x0);
      const key = `C(${cx},${row.cy})`;
      const worldLabel = plan.planetRegion
        ? `W(${plan.planetRegion.startChunkX + cx},${plan.planetRegion.startChunkY + row.cy})`
        : key;
      out.push({
        key,
        label: key,
        worldLabel,
        x0,
        y0: row.y0,
        w,
        h: row.h,
      });
    }
  }
  return out;
}

/** Finds the best 16×16 chunk window containing the active LEGO step */
export function resolveStepTargetChunk(
  plan: BlueprintPlan,
  step: ManualStep | null
): CompanionChunkWindow {
  const windows = getPlanChunkWindows(plan);
  if (windows.length <= 1) {
    return (
      windows[0] ?? {
        key: 'full',
        label: 'Full',
        worldLabel: plan.planetRegion?.label ?? 'Zone',
        x0: 0,
        y0: 0,
        w: plan.gridWidth,
        h: plan.gridHeight,
      }
    );
  }

  let focusX = plan.focalPoint.x;
  let focusY = plan.focalPoint.y;

  if (step?.tileRegion) {
    focusX = step.tileRegion.x + Math.floor(step.tileRegion.w / 2);
    focusY = step.tileRegion.y + Math.floor(step.tileRegion.h / 2);
  } else if (step?.highlightObjectIds?.length) {
    const firstObj = plan.layers.objects.find((o) =>
      step.highlightObjectIds?.includes(o.id)
    );
    if (firstObj) {
      focusX = firstObj.x + Math.floor(firstObj.w / 2);
      focusY = firstObj.y + Math.floor(firstObj.h / 2);
    }
  }

  const match = windows.find(
    (w) =>
      focusX >= w.x0 &&
      focusX < w.x0 + w.w &&
      focusY >= w.y0 &&
      focusY < w.y0 + w.h
  );
  return match ?? windows[0];
}

export function resolveCompanionViewport(
  plan: BlueprintPlan,
  step: ManualStep | null,
  focusedChunk: string
): CompanionChunkWindow {
  if (focusedChunk === 'full') {
    return {
      key: 'full',
      label: `Full (${plan.gridWidth}×${plan.gridHeight})`,
      worldLabel: plan.planetRegion?.label ?? 'Full District',
      x0: 0,
      y0: 0,
      w: plan.gridWidth,
      h: plan.gridHeight,
    };
  }
  const windows = getPlanChunkWindows(plan);
  if (focusedChunk !== 'auto') {
    const explicit = windows.find((w) => w.key === focusedChunk);
    if (explicit) return explicit;
  }
  return resolveStepTargetChunk(plan, step);
}

/** Deterministic reducer applied by the Companion SSE server and tested by Vitest */
export function applyCompanionAction(
  snapshot: CompanionSnapshot,
  action: CompanionAction
): CompanionSnapshot {
  const flat = flattenManualSteps(snapshot.plan);
  const now = Date.now();

  if (action.type === 'select_step') {
    return {
      ...snapshot,
      activeStepId: action.stepId,
      updatedAt: now,
      source: 'companion',
    };
  }

  if (action.type === 'step_delta') {
    if (flat.length === 0) return snapshot;
    const currentIdx = flat.findIndex((f) => f.step.id === snapshot.activeStepId);
    const nextIdx =
      currentIdx === -1
        ? action.delta > 0
          ? 0
          : flat.length - 1
        : Math.max(0, Math.min(flat.length - 1, currentIdx + action.delta));
    return {
      ...snapshot,
      activeStepId: flat[nextIdx].step.id,
      updatedAt: now,
      source: 'companion',
    };
  }

  if (action.type === 'toggle_complete') {
    const doneSet = new Set(snapshot.completedStepIds);
    const wasDone = doneSet.has(action.stepId);
    if (wasDone) doneSet.delete(action.stepId);
    else doneSet.add(action.stepId);

    let nextActiveId = snapshot.activeStepId;
    if (!wasDone && action.autoAdvance && flat.length > 0) {
      const idx = flat.findIndex((f) => f.step.id === action.stepId);
      if (idx >= 0 && idx + 1 < flat.length) {
        nextActiveId = flat[idx + 1].step.id;
      }
    }

    return {
      ...snapshot,
      activeStepId: nextActiveId,
      completedStepIds: Array.from(doneSet),
      updatedAt: now,
      source: 'companion',
    };
  }

  if (action.type === 'select_chunk') {
    return {
      ...snapshot,
      focusedChunk: action.focusedChunk,
      updatedAt: now,
      source: 'companion',
    };
  }

  if (action.type === 'set_season') {
    return {
      ...snapshot,
      season: action.season,
      updatedAt: now,
      source: 'companion',
    };
  }

  return snapshot;
}
