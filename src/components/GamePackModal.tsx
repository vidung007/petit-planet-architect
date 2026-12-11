import React, { useRef, useState } from 'react';
import {
  Check,
  Download,
  Gamepad2,
  Layers,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import type { GamePackBundle } from '../data/gamePacks';
import type { GamePack } from '../types/blueprint';

interface GamePackModalProps {
  open: boolean;
  onClose: () => void;
  bundles: GamePackBundle[];
  activePackId: string;
  activePack: GamePack;
  onSelectPack: (packId: string) => void;
  onImportCustomPack: (pack: GamePack) => void;
}

export const GamePackModal: React.FC<GamePackModalProps> = ({
  open,
  onClose,
  bundles,
  activePackId,
  activePack,
  onSelectPack,
  onImportCustomPack,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleExportActivePack = () => {
    const blob = new Blob([JSON.stringify(activePack, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activePack.packId}.pack.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportPack = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as GamePack;
        if (
          !parsed ||
          !parsed.packId ||
          !parsed.name ||
          !parsed.worldGrid ||
          !Array.isArray(parsed.catalog)
        ) {
          throw new Error(
            'Invalid Game Pack JSON. Must include packId, name, worldGrid, and catalog array.'
          );
        }
        onImportCustomPack(parsed);
        setStatusMsg(`Imported & activated custom pack "${parsed.name}"!`);
        setErrorMsg(null);
      } catch (err) {
        setErrorMsg((err as Error).message);
        setStatusMsg(null);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-xl border border-white/[0.1] bg-[#111113] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Gamepad2 className="w-4 h-4 text-zinc-400 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Game Packs
              </h2>
              <p className="text-[11px] text-zinc-500">
                Swap grid rules, item catalogs, cliff caps, and AI prompts—your saves stay isolated per pack.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-3 max-h-[76vh] overflow-y-auto">
          <div className="space-y-2">
            {bundles.map((b) => {
              const isSelected = b.pack.packId === activePackId;
              const accent = b.pack.accentHex ?? '#a1a1aa';
              const maxLayer =
                b.pack.worldGrid.baseElevationLayer + b.pack.worldGrid.maxHighlandDelta;

              return (
                <button
                  key={b.pack.packId}
                  type="button"
                  onClick={() => {
                    onSelectPack(b.pack.packId);
                    onClose();
                  }}
                  className={`w-full text-left rounded-lg border p-3 transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#18181c] border-white/25'
                      : 'bg-[#141417] border-white/[0.07] hover:border-white/[0.16]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: accent }}
                      />
                      <span className="text-xs font-semibold text-zinc-100 truncate">
                        {b.pack.name}
                      </span>
                      <span className="text-[10px] font-mono text-zinc-500">
                        v{b.pack.version}
                      </span>
                    </div>
                    {isSelected && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-white text-zinc-950 shrink-0">
                        <Check className="w-3 h-3" /> Active
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] text-zinc-400 mt-1.5 line-clamp-2 leading-relaxed">
                    {b.pack.calibrationNote}
                  </p>

                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded bg-[#0e0e11] border border-white/[0.07] text-zinc-300">
                      <Layers className="w-2.5 h-2.5 text-zinc-500" />
                      {b.pack.worldGrid.maxHighlandDelta === 0
                        ? 'Flat Layer 1'
                        : `Layers 1–${maxLayer}${
                            b.pack.worldGrid.highlandShrinkEveryNLevels > 0
                              ? ` (recede /${b.pack.worldGrid.highlandShrinkEveryNLevels}L)`
                              : ''
                          }`}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#0e0e11] border border-white/[0.07] text-zinc-300">
                      {b.pack.worldGrid.defaultChunkSize}×{b.pack.worldGrid.defaultChunkSize} Grid ·{' '}
                      {b.pack.budgetLabel ?? 'Area Load'}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#0e0e11] border border-white/[0.07] text-zinc-400">
                      {b.pack.catalog.length} items
                    </span>
                    {b.pack.worldGrid.hasBeachPerimeter && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#0e0e11] border border-white/[0.07] text-zinc-400">
                        Beach perimeter
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {statusMsg && (
            <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-2.5 text-xs text-emerald-200">
              {statusMsg}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* Custom Pack Import / Export */}
          <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Export any pack as JSON to create custom packs.</span>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                ref={fileRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportPack}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#161619] hover:bg-[#1f1f24] text-zinc-200 border border-white/[0.08] transition cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-zinc-400" /> Import
              </button>
              <button
                type="button"
                onClick={handleExportActivePack}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#161619] hover:bg-[#1f1f24] text-zinc-200 border border-white/[0.08] transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-zinc-400" /> Export active
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
