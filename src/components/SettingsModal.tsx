import React, { useState } from 'react';
import { Brain, KeyRound, Loader2, RefreshCw, SlidersHorizontal, X } from 'lucide-react';
import type { AISettings, GeminiThinkingLevel } from '../types/blueprint';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AISettings;
  onChange: (next: AISettings) => void;
  envStatus: { hasEnvGemini: boolean; hasEnvClaude: boolean };
}

const GEMINI_PRESETS = [
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon', note: 'Best spatial planning · supports xhigh' },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', note: 'Frontier reasoning · supports xhigh' },
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', note: 'Fast workhorse · low/med/high' },
  { id: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro', note: 'Strong vision & critique' },
];

const THINKING_LEVELS: { value: GeminiThinkingLevel; label: string; hint: string }[] = [
  { value: 'default', label: 'Default', hint: 'Model native default' },
  { value: 'low', label: 'Low', hint: 'Fastest & lowest cost' },
  { value: 'medium', label: 'Medium', hint: 'Great for quick tweaks & critique' },
  { value: 'high', label: 'High ★', hint: 'Best everyday balance for blueprints' },
  { value: 'xhigh', label: 'Extra High', hint: 'Max depth for Gemini 4 Neon/Hydrogen' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  settings,
  onChange,
  envStatus,
}) => {
  const [fetchingModels, setFetchingModels] = useState(false);
  const [fetchedModels, setFetchedModels] = useState<{ id: string; displayName: string }[]>([]);
  const [fetchErr, setFetchErr] = useState<string | null>(null);

  if (!open) return null;

  const handleFetchModels = async () => {
    setFetchingModels(true);
    setFetchErr(null);
    try {
      const resp = await fetch('/api/ai/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ geminiApiKey: settings.geminiApiKey }),
      });
      const data = (await resp.json()) as {
        models?: { id: string; displayName: string }[];
        error?: string;
      };
      if (!resp.ok || !data.models) {
        throw new Error(data.error || 'Could not fetch models.');
      }
      setFetchedModels(data.models);
    } catch (err) {
      setFetchErr((err as Error).message);
    } finally {
      setFetchingModels(false);
    }
  };

  const activeLevelInfo =
    THINKING_LEVELS.find((l) => l.value === settings.geminiThinkingLevel) ?? THINKING_LEVELS[3];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-700/80 bg-slate-900 shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-bold text-slate-100">
              AI Providers & Game Pack Calibration
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onClose();
          }}
        >
        <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Provider Routing */}
          <div className="space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-sky-400" />
              AI Provider Routing (Dual Gemini + Claude)
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['auto', 'Auto Fallback'],
                  ['gemini', 'Gemini First'],
                  ['claude', 'Claude First'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onChange({ ...settings, preferredProvider: val })}
                  className={`py-2 px-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    settings.preferredProvider === val
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400">
              Keys stay locally in your browser (or local <code className="text-sky-300">.env</code>) and proxy through your local Vite server—never sent to any third-party host except Google / Anthropic.
            </p>
          </div>

          {/* Gemini Key, Model Presets, Live Model Fetcher & Thinking Level */}
          <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/50 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="gemini-api-key" className="text-xs font-bold text-slate-200">
                Google Gemini API
              </label>
              <div className="flex items-center gap-2">
                {envStatus.hasEnvGemini && (
                  <span className="text-[10px] font-mono text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded">
                    .env detected
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleFetchModels}
                  disabled={fetchingModels || (!settings.geminiApiKey && !envStatus.hasEnvGemini)}
                  className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 disabled:opacity-45 cursor-pointer"
                  title="Query Google API for the exact models enabled on your key"
                >
                  {fetchingModels ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3 h-3" />
                  )}
                  Fetch My Models
                </button>
              </div>
            </div>

            <input
              id="gemini-api-key"
              name="geminiApiKey"
              type="password"
              autoComplete="off"
              value={settings.geminiApiKey}
              onChange={(e) => onChange({ ...settings, geminiApiKey: e.target.value })}
              placeholder="AIza... (optional if GEMINI_API_KEY is in .env)"
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-slate-100 font-mono focus:border-sky-400 focus:outline-none"
            />

            {/* Quick Model Preset Chips */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap gap-1.5">
                {GEMINI_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onChange({ ...settings, geminiModel: preset.id })}
                    title={preset.note}
                    className={`text-[10px] font-semibold px-2 py-1 rounded-md border transition cursor-pointer ${
                      settings.geminiModel === preset.id
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-slate-900 border-slate-700/80 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {fetchedModels.length > 0 && (
                <select
                  aria-label="Available models on your Gemini API key"
                  value={settings.geminiModel}
                  onChange={(e) => onChange({ ...settings, geminiModel: e.target.value })}
                  className="w-full rounded-lg bg-slate-900 border border-emerald-500/40 px-2.5 py-1.5 text-xs font-mono text-emerald-200"
                >
                  <option value={settings.geminiModel}>
                    Select from {fetchedModels.length} models enabled on your key…
                  </option>
                  {fetchedModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id} — {m.displayName}
                    </option>
                  ))}
                </select>
              )}

              {fetchErr && <div className="text-[11px] text-red-300">{fetchErr}</div>}

              <div className="flex items-center gap-2">
                <label htmlFor="gemini-model" className="text-[11px] text-slate-400 shrink-0">
                  Model ID:
                </label>
                <input
                  id="gemini-model"
                  name="geminiModel"
                  type="text"
                  value={settings.geminiModel}
                  onChange={(e) => onChange({ ...settings, geminiModel: e.target.value })}
                  className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1 text-xs text-slate-200 font-mono"
                />
              </div>
            </div>

            {/* Thinking Effort Selector */}
            <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                  <Brain className="w-3.5 h-3.5 text-sky-400" />
                  Thinking Effort
                </span>
                <span className="text-[10px] text-sky-300/90">{activeLevelInfo.hint}</span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {THINKING_LEVELS.map((lvl) => (
                  <button
                    key={lvl.value}
                    type="button"
                    onClick={() => onChange({ ...settings, geminiThinkingLevel: lvl.value })}
                    className={`py-1.5 px-1 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                      settings.geminiThinkingLevel === lvl.value
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Claude Key & Model */}
          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/50 p-3.5">
            <div className="flex items-center justify-between">
              <label htmlFor="claude-api-key" className="text-xs font-bold text-slate-200">
                Anthropic Claude API
              </label>
              {envStatus.hasEnvClaude && (
                <span className="text-[10px] font-mono text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded">
                  .env detected
                </span>
              )}
            </div>
            <input
              id="claude-api-key"
              name="claudeApiKey"
              type="password"
              autoComplete="off"
              value={settings.claudeApiKey}
              onChange={(e) => onChange({ ...settings, claudeApiKey: e.target.value })}
              placeholder="sk-ant-... (optional if ANTHROPIC_API_KEY is in .env)"
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-slate-100 font-mono focus:border-sky-400 focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <label htmlFor="claude-model" className="text-[11px] text-slate-400 shrink-0">
                Model ID:
              </label>
              <input
                id="claude-model"
                name="claudeModel"
                type="text"
                value={settings.claudeModel}
                onChange={(e) => onChange({ ...settings, claudeModel: e.target.value })}
                className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1 text-xs text-slate-200 font-mono"
              />
            </div>
          </div>

          {/* Live Game Pack Calibration Overrides */}
          <div className="space-y-3 rounded-xl border border-indigo-500/30 bg-indigo-950/20 p-3.5">
            <div>
              <span className="text-xs font-bold text-indigo-200">
                Petit Planet Pack Calibration (v0.1.0)
              </span>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Tweak live if you measure a different chunk tile span or prefer a tighter Area Load buffer.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="chunk-size-select" className="text-[11px] text-slate-300 block mb-1">
                  Chunk Size (tiles)
                </label>
                <select
                  id="chunk-size-select"
                  name="chunkSizeOverride"
                  value={settings.chunkSizeOverride}
                  onChange={(e) =>
                    onChange({ ...settings, chunkSizeOverride: Number(e.target.value) })
                  }
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-100"
                >
                  <option value={16}>16 × 16 (Default)</option>
                  <option value={18}>18 × 18</option>
                  <option value={20}>20 × 20</option>
                </select>
              </div>
              <div>
                <label htmlFor="safe-load-input" className="text-[11px] text-slate-300 block mb-1">
                  Safe Load Target (of 10,000)
                </label>
                <input
                  id="safe-load-input"
                  name="safeLoadTarget"
                  type="number"
                  min={5000}
                  max={9800}
                  step={250}
                  value={settings.safeLoadTarget}
                  onChange={(e) =>
                    onChange({ ...settings, safeLoadTarget: Number(e.target.value) })
                  }
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-100"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-800 flex justify-end">
          <button
            type="submit"
            className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-500 hover:bg-sky-400 text-slate-950 cursor-pointer"
          >
            Done
          </button>
        </div>
        </form>
      </div>
    </div>
  );
};

