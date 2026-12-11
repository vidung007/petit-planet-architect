import { CURATED_BLUEPRINTS } from './curatedBlueprints';
import { PETIT_PLANET_PACK } from './petitPlanetPack';
import type { BlueprintPlan, CatalogItem, GamePack } from '../types/blueprint';

const CUSTOM_CATALOG_KEY = 'petit-planet-architect:catalog-overrides:v1';
const SAVED_PLANS_KEY = 'petit-planet-architect:saved-plans:v1';

export interface CatalogOverrides {
  /** Overrides by catalog item ID (e.g., verified real Area Load weights) */
  updatedItems: Record<string, Partial<CatalogItem>>;
  /** Newly added custom Petit Planet items */
  addedItems: CatalogItem[];
}

export function loadCatalogOverrides(): CatalogOverrides {
  try {
    const raw = localStorage.getItem(CUSTOM_CATALOG_KEY);
    if (!raw) return { updatedItems: {}, addedItems: [] };
    const parsed = JSON.parse(raw) as Partial<CatalogOverrides>;
    return {
      updatedItems: parsed.updatedItems ?? {},
      addedItems: Array.isArray(parsed.addedItems) ? parsed.addedItems : [],
    };
  } catch {
    return { updatedItems: {}, addedItems: [] };
  }
}

export function saveCatalogOverrides(overrides: CatalogOverrides): void {
  try {
    localStorage.setItem(CUSTOM_CATALOG_KEY, JSON.stringify(overrides));
  } catch {
    // ignore storage errors
  }
}

export function mergeGamePackWithOverrides(
  overrides: CatalogOverrides,
  basePack: GamePack = PETIT_PLANET_PACK
): GamePack {
  const mergedCatalog: CatalogItem[] = basePack.catalog.map((item) => {
    const patch = overrides.updatedItems[item.id];
    return patch ? { ...item, ...patch } : item;
  });

  for (const added of overrides.addedItems) {
    if (!mergedCatalog.some((c) => c.id === added.id)) {
      mergedCatalog.push(added);
    }
  }

  return {
    ...basePack,
    catalog: mergedCatalog,
  };
}

export function loadSavedPlansForPack(
  packId: string,
  curatedStarters: BlueprintPlan[]
): BlueprintPlan[] {
  if (packId === 'petit-planet') return loadSavedPlans();
  try {
    const raw = localStorage.getItem(`${SAVED_PLANS_KEY}:${packId}`);
    if (!raw) return curatedStarters;
    const saved = JSON.parse(raw) as BlueprintPlan[];
    if (!Array.isArray(saved) || saved.length === 0) return curatedStarters;
    const curatedIds = new Set(curatedStarters.map((c) => c.id));
    const customSaved = saved.filter((s) => !curatedIds.has(s.id));
    return [...customSaved, ...curatedStarters];
  } catch {
    return curatedStarters;
  }
}

export function savePlansForPack(packId: string, plans: BlueprintPlan[]): void {
  if (packId === 'petit-planet') {
    savePlansToStorage(plans);
    return;
  }
  try {
    localStorage.setItem(`${SAVED_PLANS_KEY}:${packId}`, JSON.stringify(plans));
  } catch {
    // ignore quota errors
  }
}

/** Automatically migrates any legacy saved plans from baseLayer 10 -> official baseLayer 1 (Layers 1–9) */
function migratePlanLayers(plan: BlueprintPlan): BlueprintPlan {
  if (plan.baseLayer !== 10) return plan;
  const shift = (layer: number) => Math.max(1, layer - 9);
  return {
    ...plan,
    baseLayer: 1,
    layers: {
      ...plan.layers,
      elevation: plan.layers.elevation.map((e) => ({ ...e, layer: shift(e.layer) })),
      water: plan.layers.water.map((w) => ({
        ...w,
        layer: w.kind === 'waterfall' ? shift(w.layer) : Math.max(1, w.layer === 9 ? 1 : shift(w.layer)),
      })),
      objects: plan.layers.objects.map((o) => ({ ...o, layer: shift(o.layer) })),
      botanicalZones: plan.layers.botanicalZones?.map((b) => ({ ...b, layer: shift(b.layer) })),
    },
    chapters: plan.chapters.map((ch) => ({
      ...ch,
      steps: ch.steps.map((st) => ({
        ...st,
        layerTarget: st.layerTarget !== undefined ? shift(st.layerTarget) : undefined,
      })),
    })),
  };
}

export function loadSavedPlans(): BlueprintPlan[] {
  try {
    const raw = localStorage.getItem(SAVED_PLANS_KEY);
    if (!raw) return CURATED_BLUEPRINTS;
    const savedRaw = JSON.parse(raw) as BlueprintPlan[];
    if (!Array.isArray(savedRaw) || savedRaw.length === 0) return CURATED_BLUEPRINTS;
    const curatedById = new Map(CURATED_BLUEPRINTS.map((c) => [c.id, c]));
    // Refresh curated blueprints to latest verified Layer 1-9 definitions while migrating custom user plans!
    const migrated = savedRaw.map((p) => curatedById.get(p.id) ?? migratePlanLayers(p));
    const savedIds = new Set(migrated.map((p) => p.id));
    const missingCurated = CURATED_BLUEPRINTS.filter((c) => !savedIds.has(c.id));
    return [...migrated, ...missingCurated];
  } catch {
    return CURATED_BLUEPRINTS;
  }
}

export function savePlansToStorage(plans: BlueprintPlan[]): void {
  try {
    localStorage.setItem(SAVED_PLANS_KEY, JSON.stringify(plans));
  } catch {
    // ignore quota errors
  }
}

export function resetSavedPlans(): BlueprintPlan[] {
  try {
    localStorage.removeItem(SAVED_PLANS_KEY);
  } catch {
    // ignore
  }
  return CURATED_BLUEPRINTS;
}
