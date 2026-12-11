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
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-2xl border border-slate-700/80 bg-[#0b1224] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-900/85">
          <div className="flex items-center gap-2">
            <Gamepad2 className="w-4 h-4 text-sky-400" />
            <div>
              <h2 className="text-sm font-extrabold text-slate-100">
                Multi-Game Pack Switcher (Phase 3C)
              </h2>
              <p className="text-[11px] text-slate-400">
                Swap game rules, catalogs, cliff limits &amp; AI prompts — your Petit Planet saves stay untouched!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3 max-h-[76vh] overflow-y-auto">
          <div className="space-y-2">
            {bundles.map((b) => {
              const isSelected = b.pack.packId === activePackId;
              const accent = b.pack.accentHex ?? '#38bdf8';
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
                  className={`w-full text-left rounded-xl border p-3 transition cursor-pointer ${
                    isSelected
                      ? 'bg-sky-500/15 border-sky-400/60 shadow-md'
                      : 'bg-slate-900/60 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: accent }}
                      />
                      <span className="text-xs font-extrabold text-slate-100 truncate">
                        {b.pack.name}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">
                        v{b.pack.version}
                      </span>
                    </div>
                    {isSelected && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-400 text-slate-950 shrink-0">
                        <Check className="w-3 h-3" /> Active
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                    {b.pack.calibrationNote}
                  </p>

                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded bg-slate-950/80 border border-slate-800 text-sky-300">
                      <Layers className="w-2.5 h-2.5" />
                      {b.pack.worldGrid.maxHighlandDelta === 0
                        ? 'Flat Layer 1'
                        : `Layers 1–${maxLayer}${
                            b.pack.worldGrid.highlandShrinkEveryNLevels > 0
                              ? ` (recede /${b.pack.worldGrid.highlandShrinkEveryNLevels}L)`
                              : ''
                          }`}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-950/80 border border-slate-800 text-emerald-300">
                      {b.pack.worldGrid.defaultChunkSize}×{b.pack.worldGrid.defaultChunkSize} Grid ·{' '}
                      {b.pack.budgetLabel ?? 'Area Load'}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-950/80 border border-slate-800 text-slate-300">
                      {b.pack.catalog.length} Items
                    </span>
                    {b.pack.worldGrid.hasBeachPerimeter && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-200">
                        Beach Edge Rules
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {statusMsg && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 p-2 text-xs text-emerald-200">
              {statusMsg}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/40 p-2 text-xs text-red-200">
              {errorMsg}
            </div>
          )}

          {/* Custom Pack Import / Export */}
          <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Export any pack as a template to build custom game packs.</span>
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
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-sky-400" /> Import Pack
              </button>
              <button
                type="button"
                onClick={handleExportActivePack}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" /> Export Active
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
