import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Database,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react';
import { PETIT_PLANET_PACK } from '../data/petitPlanetPack';
import type {
  CatalogItem,
  ItemSubtab,
  ObjectKind,
  ProgressionTier,
} from '../types/blueprint';

interface CatalogManagerPanelProps {
  catalog: CatalogItem[];
  onUpdateItem: (itemId: string, patch: Partial<CatalogItem>) => void;
  onAddItem: (item: CatalogItem) => void;
  onResetCatalog: () => void;
}

export const CatalogManagerPanel: React.FC<CatalogManagerPanelProps> = ({
  catalog,
  onUpdateItem,
  onAddItem,
  onResetCatalog,
}) => {
  const [query, setQuery] = useState('');
  const [subtabFilter, setSubtabFilter] = useState<ItemSubtab>('All');
  const [showAddForm, setShowAddForm] = useState(false);

  // Add item form state
  const [newName, setNewName] = useState('');
  const [newSubtab, setNewSubtab] = useState<ItemSubtab>('Outdoor');
  const [newKind, setNewKind] = useState<ObjectKind>('decor');
  const [newW, setNewW] = useState(1);
  const [newH, setNewH] = useState(1);
  const [newLoad, setNewLoad] = useState(120);
  const [newTier, setNewTier] = useState<ProgressionTier>('early');
  const [newSource, setNewSource] = useState('Glenn’s Shop / Crafting');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((item) => {
      if (subtabFilter !== 'All' && item.subtab !== subtabFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.source.toLowerCase().includes(q) ||
        item.kind.toLowerCase().includes(q)
      );
    });
  }, [catalog, query, subtabFilter]);

  const verifiedCount = catalog.filter((c) => c.loadConfidence === 'verified').length;

  const handleCreateItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const slug =
      newName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '') || `custom_${Date.now()}`;
    const item: CatalogItem = {
      id: `custom_${slug}_${Date.now().toString().slice(-3)}`,
      name: newName.trim(),
      subtab: newSubtab,
      kind: newKind,
      w: Math.max(1, Math.min(8, Number(newW) || 1)),
      h: Math.max(1, Math.min(8, Number(newH) || 1)),
      areaLoad: Math.max(0, Number(newLoad) || 0),
      loadConfidence: 'verified',
      unlockTier: newTier,
      source: newSource.trim() || 'Custom Unlocked Item',
      color: '#38bdf8',
      description: 'Added to your Living Petit Planet Catalog.',
    };
    onAddItem(item);
    setNewName('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-4">
      {/* Header Summary */}
      <div className="rounded-lg border border-white/[0.08] bg-[#121215] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-100">
              <Database className="w-3.5 h-3.5 text-zinc-400" />
              Item &amp; Area Load catalog
            </div>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              {catalog.length} items ({verifiedCount} verified) · Updates chunk meters, map stamping, and AI prompts live.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((s) => !s)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-zinc-200 text-zinc-950 shrink-0 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add item
          </button>
        </div>
      </div>

      {/* Add Custom Item Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateItem}
          className="rounded-lg border border-white/[0.12] bg-[#121215] p-3.5 space-y-2.5"
        >
          <div className="text-xs font-medium text-zinc-200">New catalog item</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Item name (e.g., Starlight Fountain)"
              className="rounded-lg bg-[#09090b] border border-white/[0.1] px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-white/30 focus:outline-none"
            />
            <input
              type="text"
              value={newSource}
              onChange={(e) => setNewSource(e.target.value)}
              placeholder="Shop / unlock source"
              className="rounded-lg bg-[#09090b] border border-white/[0.1] px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-white/30 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <select
              value={newSubtab}
              onChange={(e) => setNewSubtab(e.target.value as ItemSubtab)}
              className="rounded-lg bg-[#09090b] border border-white/[0.1] px-2 py-1.5 text-[11px] text-zinc-200 focus:border-white/30 focus:outline-none"
            >
              {PETIT_PLANET_PACK.itemSubtabs
                .filter((s) => s !== 'All')
                .map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
            </select>
            <select
              value={newKind}
              onChange={(e) => setNewKind(e.target.value as ObjectKind)}
              className="rounded-lg bg-[#09090b] border border-white/[0.1] px-2 py-1.5 text-[11px] text-zinc-200 focus:border-white/30 focus:outline-none"
            >
              {(['structure', 'furniture', 'tree', 'lighting', 'decor', 'crop', 'bridge', 'ramp'] as const).map(
                (k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                )
              )}
            </select>
            <input
              type="number"
              min={1}
              max={8}
              value={newW}
              onChange={(e) => setNewW(Number(e.target.value))}
              placeholder="W"
              title="Width in tiles"
              className="rounded-lg bg-[#09090b] border border-white/[0.1] px-2 py-1.5 text-xs font-mono tabular-nums text-zinc-100 focus:border-white/30 focus:outline-none"
            />
            <input
              type="number"
              min={1}
              max={8}
              value={newH}
              onChange={(e) => setNewH(Number(e.target.value))}
              placeholder="H"
              title="Height in tiles"
              className="rounded-lg bg-[#09090b] border border-white/[0.1] px-2 py-1.5 text-xs font-mono tabular-nums text-zinc-100 focus:border-white/30 focus:outline-none"
            />
            <input
              type="number"
              step="0.01"
              min={0}
              value={newLoad}
              onChange={(e) => setNewLoad(Number(e.target.value))}
              placeholder="Load"
              title="Exact Area Load weight"
              className="rounded-lg bg-[#09090b] border border-white/[0.1] px-2 py-1.5 text-xs font-mono tabular-nums text-zinc-100 focus:border-white/30 focus:outline-none"
            />
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <select
              value={newTier}
              onChange={(e) => setNewTier(e.target.value as ProgressionTier)}
              className="rounded-lg bg-[#09090b] border border-white/[0.1] px-2.5 py-1 text-[11px] text-zinc-200 focus:border-white/30 focus:outline-none"
            >
              <option value="early">Tier 1 · Early</option>
              <option value="mid_lv14">Tier 2 · Lv. 14</option>
              <option value="endgame_lv23">Tier 3 · Endgame Lv. 23+</option>
            </select>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-2.5 py-1 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-zinc-200 text-zinc-950 transition cursor-pointer"
              >
                Save item
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Subtab Filter */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search furniture, trees, bridges, or shops…"
            className="w-full rounded-lg bg-[#121215] border border-white/[0.08] pl-8 pr-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-white/25 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {PETIT_PLANET_PACK.itemSubtabs.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setSubtabFilter(tab)}
              className={`px-2 py-1 rounded-md text-[10px] font-medium border transition cursor-pointer ${
                subtabFilter === tab
                  ? 'bg-[#26262b] border-white/[0.16] text-white'
                  : 'bg-[#121215] border-white/[0.06] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Inline Editable Catalog List */}
      <div className="rounded-lg border border-white/[0.08] bg-[#121215] divide-y divide-white/[0.06]">
        {filtered.map((item) => (
          <div key={item.id} className="p-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span className="text-xs font-medium text-zinc-100 truncate">{item.name}</span>
                <span className="font-mono tabular-nums text-[10px] text-zinc-500 shrink-0">
                  {item.w}×{item.h}
                </span>
              </div>
              <div className="text-[10px] text-zinc-500 mt-0.5 truncate">
                {item.subtab} · {item.source}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <input
                type="number"
                step="0.01"
                min={0}
                aria-label={`Area Load for ${item.name}`}
                value={item.areaLoad}
                onChange={(e) =>
                  onUpdateItem(item.id, {
                    areaLoad: Math.max(0, Number(e.target.value) || 0),
                    loadConfidence: 'verified',
                  })
                }
                className="w-20 rounded-md bg-[#09090b] border border-white/[0.1] px-2 py-1 text-[11px] font-mono tabular-nums text-right text-zinc-100 focus:border-white/30 focus:outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  onUpdateItem(item.id, {
                    loadConfidence:
                      item.loadConfidence === 'verified' ? 'estimated' : 'verified',
                  })
                }
                title={
                  item.loadConfidence === 'verified'
                    ? 'Verified from in-game measurement'
                    : 'Estimated weight — click after confirming in-game'
                }
                className={`p-1.5 rounded-md border transition cursor-pointer ${
                  item.loadConfidence === 'verified'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                    : 'bg-[#161619] border-white/[0.08] text-zinc-600 hover:text-zinc-300'
                }`}
              >
                <BadgeCheck className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Reset Catalog Footer */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={onResetCatalog}
          className="flex items-center gap-1.5 text-[11px] text-zinc-400 hover:text-zinc-200 px-2.5 py-1.5 rounded-lg bg-[#161619] border border-white/[0.08] hover:border-white/[0.16] transition cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" /> Reset catalog defaults
        </button>
      </div>
    </div>
  );
};
