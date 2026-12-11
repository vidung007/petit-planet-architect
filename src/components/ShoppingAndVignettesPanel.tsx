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
      <div className="grid grid-cols-2 gap-0.5 rounded-lg bg-[#161619] p-0.5 border border-white/[0.07]">
        <button
          type="button"
          onClick={() => setScope('district')}
          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
            scope === 'district'
              ? 'bg-[#26262b] text-white shadow-sm'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          This district
        </button>
        <button
          type="button"
          onClick={() => setScope('planet')}
          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
            scope === 'planet'
              ? 'bg-[#26262b] text-white shadow-sm'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          Entire planet ({planetReport.builtCount}/{planetReport.totalDistricts})
        </button>
      </div>

      {/* Entire-Planet Overview Banner */}
      {scope === 'planet' && (
        <div className="rounded-lg border border-white/[0.08] bg-[#121215] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-medium text-zinc-100 truncate">
                {masterPlan.name} — Master supply list
              </div>
              <div className="text-[11px] text-zinc-500 mt-0.5">
                Across {planetReport.builtCount} built district
                {planetReport.builtCount === 1 ? '' : 's'} · {planetReport.totalPlacedObjects} placed items
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyMarkdown()}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#161619] hover:bg-[#1f1f24] text-zinc-200 border border-white/[0.08] shrink-0 transition cursor-pointer"
              title="Copy full planet checklist as Markdown for Obsidian or Apple Notes"
            >
              {copiedMd ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-zinc-400" />}
              {copiedMd ? 'Copied' : 'Copy MD'}
            </button>
          </div>

          {(planetReport.totalBotanicalFlowers > 0 || planetReport.totalBotanicalTrees > 0) && (
            <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-white/[0.06]">
              <div className="rounded-md bg-[#161619] border border-white/[0.06] px-2.5 py-1.5 flex items-center gap-2 text-xs">
                <Flower2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <div>
                  <div className="font-mono tabular-nums font-medium text-zinc-100">
                    {planetReport.totalBotanicalFlowers}
                  </div>
                  <div className="text-[10px] text-zinc-500">Botanical flowers</div>
                </div>
              </div>
              <div className="rounded-md bg-[#161619] border border-white/[0.06] px-2.5 py-1.5 flex items-center gap-2 text-xs">
                <Trees className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <div>
                  <div className="font-mono tabular-nums font-medium text-zinc-100">
                    {planetReport.totalBotanicalTrees}
                  </div>
                  <div className="text-[10px] text-zinc-500">Woodland grove trees</div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Crafting Materials Summary */}
      <div className="rounded-lg border border-white/[0.08] bg-[#121215] p-3.5">
        <div className="flex items-center gap-1.5 mb-2.5">
          <Hammer className="w-3.5 h-3.5 text-zinc-400" />
          <h3 className="text-xs font-medium text-zinc-200">
            {scope === 'planet'
              ? 'Planet-wide crafting materials'
              : 'Crafting materials to gather first'}
          </h3>
        </div>
        {activeCrafting.length === 0 ? (
          <p className="text-xs text-zinc-500">
            No extra crafting materials required—uses starter and shop items only.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {activeCrafting.map((mat) => (
              <div
                key={mat.material}
                className="rounded-md border border-white/[0.06] bg-[#161619] p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-100 truncate">{mat.material}</span>
                  <span className="font-mono tabular-nums text-xs font-semibold text-zinc-200 shrink-0">
                    ×{mat.count}
                  </span>
                </div>
                <div className="text-[10px] text-zinc-500 mt-1 truncate">
                  For: {mat.usedFor.join(', ')}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Reusable In-Game Custom Blueprint Vignettes (District scope) */}
      {scope === 'district' && plan.vignettes.length > 0 && (
        <div className="rounded-lg border border-white/[0.08] bg-[#121215] p-3.5">
          <div className="flex items-center gap-1.5 mb-1.5">
            <Layers className="w-3.5 h-3.5 text-zinc-400" />
            <h3 className="text-xs font-medium text-zinc-200">
              Vignette stamp cards
            </h3>
          </div>
          <p className="text-[11px] text-zinc-500 mb-3 leading-relaxed">
            Build each vignette once, multi-select it inside Planet Maker, and save as a reusable Custom Blueprint to stamp across other sectors.
          </p>
          <div className="space-y-2">
            {plan.vignettes.map((vig) => (
              <div
                key={vig.id}
                className="rounded-md border border-white/[0.06] bg-[#161619] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-100">{vig.name}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded bg-white/[0.06] text-zinc-300">
                      {vig.footprint}
                    </span>
                    <span className="font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded bg-white/[0.06] text-zinc-400">
                      ~{vig.estimatedLoad} load
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">{vig.description}</p>
                <div className="flex flex-wrap gap-1 mt-2">
                  {vig.items.map((it) => (
                    <span
                      key={it.name}
                      className="text-[10px] px-1.5 py-0.5 rounded bg-[#121215] text-zinc-300 border border-white/[0.07]"
                    >
                      {it.count}× {it.name}
                    </span>
                  ))}
                </div>
                <div className="text-[11px] text-zinc-400 mt-2 pt-2 border-t border-white/[0.05]">
                  <span className="text-zinc-500">Tip:</span> {vig.designTip}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full Upfront Shopping List */}
      <div className="rounded-lg border border-white/[0.08] bg-[#121215] p-3.5">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-1.5">
            <Package className="w-3.5 h-3.5 text-zinc-400" />
            <h3 className="text-xs font-medium text-zinc-200">
              {scope === 'planet' ? 'Master planet shopping list' : 'District shopping list'} ({activeItems.length})
            </h3>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-zinc-500">
            {readyCount}/{activeItems.length} ready
          </span>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {activeItems.map((item) => {
            const checked = ownedIds.has(item.catalogId);
            return (
              <div
                key={item.catalogId}
                onClick={() => toggleOwned(item.catalogId)}
                className="py-2 flex items-center justify-between gap-2 cursor-pointer hover:bg-white/[0.03] px-1.5 -mx-1.5 rounded-md transition"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {checked ? (
                    <CheckSquare className="w-4 h-4 text-white shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-zinc-600 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div
                      className={`text-xs font-medium truncate ${
                        checked ? 'line-through text-zinc-500' : 'text-zinc-100'
                      }`}
                    >
                      <span className="font-mono tabular-nums text-zinc-400 mr-1.5">×{item.count}</span>
                      {item.name}
                    </div>
                    <div className="text-[10px] text-zinc-500 truncate">
                      {item.subtab} · {item.source}
                    </div>
                    {scope === 'planet' && item.districts.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {item.districts.map((dName) => (
                          <span
                            key={dName}
                            className="text-[9px] px-1.5 py-0.5 rounded bg-white/[0.05] text-zinc-400 border border-white/[0.06] truncate max-w-[140px]"
                          >
                            {dName}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono tabular-nums text-xs text-zinc-300">
                    {item.totalLoad.toFixed(1)}
                  </div>
                  <div className="text-[10px] text-zinc-600">load</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
