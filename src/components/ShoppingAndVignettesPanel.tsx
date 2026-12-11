import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckSquare,
  Copy,
  Flower2,
  Globe,
  Hammer,
  Layers,
  Package,
  Square,
  Trees,
} from 'lucide-react';
import {
  formatPlanetShoppingMarkdown,
  type PlanetWideReport,
} from '../engine/planetAggregator';
import type { BlueprintPlan, PlanetMasterPlan, ValidationReport } from '../types/blueprint';

interface ShoppingAndVignettesPanelProps {
  plan: BlueprintPlan;
  validation: ValidationReport;
  masterPlan: PlanetMasterPlan;
  planetReport: PlanetWideReport;
}

const OWNED_STORAGE_KEY = 'petit-planet-architect:shopping-owned:v1';

function loadOwnedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(OWNED_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as string[];
    return Array.isArray(arr) ? new Set(arr) : new Set();
  } catch {
    return new Set();
  }
}

export const ShoppingAndVignettesPanel: React.FC<ShoppingAndVignettesPanelProps> = ({
  plan,
  validation,
  masterPlan,
  planetReport,
}) => {
  const [scope, setScope] = useState<'district' | 'planet'>('district');
  const [ownedIds, setOwnedIds] = useState<Set<string>>(loadOwnedIds);
  const [copiedMd, setCopiedMd] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(OWNED_STORAGE_KEY, JSON.stringify(Array.from(ownedIds)));
    } catch {
      // ignore storage errors
    }
  }, [ownedIds]);

  const toggleOwned = (catalogId: string) => {
    setOwnedIds((prev) => {
      const next = new Set(prev);
      if (next.has(catalogId)) next.delete(catalogId);
      else next.add(catalogId);
      return next;
    });
  };

  const handleCopyMarkdown = async () => {
    try {
      const md = formatPlanetShoppingMarkdown(masterPlan, planetReport);
      await navigator.clipboard.writeText(md);
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const activeCrafting =
    scope === 'planet' ? planetReport.masterCraftingMaterials : validation.craftingMaterials;

  const activeItems =
    scope === 'planet'
      ? planetReport.masterShoppingList
      : validation.shoppingList.map((it) => ({ ...it, districts: [] as string[] }));

  const readyCount = activeItems.filter((it) => ownedIds.has(it.catalogId)).length;

  return (
    <div className="space-y-4">
      {/* Scope Switch: This District vs Entire Planet */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-900/90 p-1 border border-slate-800">
        <button
          type="button"
          onClick={() => setScope('district')}
          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
            scope === 'district'
              ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          This District
        </button>
        <button
          type="button"
          onClick={() => setScope('planet')}
          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
            scope === 'planet'
              ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/45'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          Entire Planet ({planetReport.builtCount}/{planetReport.totalDistricts})
        </button>
      </div>

      {/* Entire-Planet Overview Banner */}
      {scope === 'planet' && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-emerald-200 truncate">
                {masterPlan.name} — Master Supply List
              </div>
              <div className="text-[11px] text-slate-400">
                Aggregated across {planetReport.builtCount} built district
                {planetReport.builtCount === 1 ? '' : 's'} ({planetReport.totalPlacedObjects} placed items)
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyMarkdown()}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-900 hover:bg-slate-800 text-sky-300 border border-slate-700 shrink-0 cursor-pointer"
              title="Copy full planet checklist as Markdown for Obsidian or Apple Notes"
            >
              {copiedMd ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedMd ? 'Copied!' : 'Copy MD'}
            </button>
          </div>

          {(planetReport.totalBotanicalFlowers > 0 || planetReport.totalBotanicalTrees > 0) && (
            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-emerald-500/20">
              <div className="rounded-lg bg-slate-950/60 border border-slate-800 px-2.5 py-1.5 flex items-center gap-2 text-xs">
                <Flower2 className="w-4 h-4 text-pink-400 shrink-0" />
                <div>
                  <div className="font-mono font-bold text-slate-100">
                    {planetReport.totalBotanicalFlowers}
                  </div>
                  <div className="text-[10px] text-slate-400">Botanical Flowers</div>
                </div>
              </div>
              <div className="rounded-lg bg-slate-950/60 border border-slate-800 px-2.5 py-1.5 flex items-center gap-2 text-xs">
                <Trees className="w-4 h-4 text-emerald-400 shrink-0" />
                <div>
                  <div className="font-mono font-bold text-slate-100">
                    {planetReport.totalBotanicalTrees}
                  </div>
                  <div className="text-[10px] text-slate-400">Woodland Grove Trees</div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Crafting Materials Summary */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
        <div className="flex items-center gap-1.5 mb-2.5">
          <Hammer className="w-4 h-4 text-amber-400" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            {scope === 'planet'
              ? 'Planet-Wide Crafting Materials'
              : 'Crafting Materials to Gather First'}
          </h3>
        </div>
        {activeCrafting.length === 0 ? (
          <p className="text-xs text-slate-400">
            No extra crafting materials required—uses starter/shop items only.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {activeCrafting.map((mat) => (
              <div
                key={mat.material}
                className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-100">{mat.material}</span>
                  <span className="font-mono text-xs font-bold text-amber-300">
                    ×{mat.count}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1 truncate">
                  For: {mat.usedFor.join(', ')}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Reusable In-Game Custom Blueprint Vignettes (District scope) */}
      {scope === 'district' && plan.vignettes.length > 0 && (
        <div className="rounded-xl border border-sky-500/30 bg-sky-950/20 p-3.5">
          <div className="flex items-center gap-1.5 mb-2">
            <Layers className="w-4 h-4 text-sky-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-sky-200">
              Vignette Stamp Cards (In-Game Custom Blueprints)
            </h3>
          </div>
          <p className="text-[11px] text-slate-400 mb-3">
            Build each vignette once, multi-select it inside Planet Maker, and save as a reusable Custom Blueprint to stamp across other sectors!
          </p>
          <div className="space-y-2.5">
            {plan.vignettes.map((vig) => (
              <div
                key={vig.id}
                className="rounded-lg border border-slate-700/70 bg-slate-900/80 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-100">{vig.name}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-sky-300">
                      {vig.footprint}
                    </span>
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                      ~{vig.estimatedLoad} load
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">{vig.description}</p>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {vig.items.map((it) => (
                    <span
                      key={it.name}
                      className="text-[10px] px-2 py-0.5 rounded-md bg-slate-800/90 text-slate-300 border border-slate-700/60"
                    >
                      {it.count}× {it.name}
                    </span>
                  ))}
                </div>
                <div className="text-[11px] text-sky-300/90 mt-2">
                  Tip: {vig.designTip}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full Upfront Shopping List */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-1.5">
            <Package className="w-4 h-4 text-emerald-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
              {scope === 'planet' ? 'Master Planet Shopping List' : 'District Shopping List'} (
              {activeItems.length} unique)
            </h3>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            {readyCount}/{activeItems.length} ready
          </span>
        </div>

        <div className="divide-y divide-slate-800/70">
          {activeItems.map((item) => {
            const checked = ownedIds.has(item.catalogId);
            return (
              <div
                key={item.catalogId}
                onClick={() => toggleOwned(item.catalogId)}
                className="py-2 flex items-center justify-between gap-2 cursor-pointer hover:bg-slate-800/35 px-1.5 rounded-lg transition"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {checked ? (
                    <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-500 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div
                      className={`text-xs font-semibold truncate ${
                        checked ? 'line-through text-slate-500' : 'text-slate-100'
                      }`}
                    >
                      <span className="font-mono text-sky-300 mr-1.5">×{item.count}</span>
                      {item.name}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      Tab: {item.subtab} · {item.source}
                    </div>
                    {scope === 'planet' && item.districts.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {item.districts.map((dName) => (
                          <span
                            key={dName}
                            className="text-[9px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 border border-slate-700/70 truncate max-w-[140px]"
                          >
                            {dName}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono text-xs text-slate-200">
                    {item.totalLoad.toFixed(1)}
                  </div>
                  <div className="text-[10px] text-slate-500">load</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
