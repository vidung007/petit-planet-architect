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
  { value: 'high', label: 'High', hint: 'Recommended balance for blueprints' },
  { value: 'xhigh', label: 'Extra High', hint: 'Max depth for Gemini 4 Neon / Hydrogen' },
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-xl border border-white/[0.1] bg-[#111113] shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-zinc-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
              Settings &amp; AI Providers
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer"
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
            <span className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-zinc-400" />
              Provider routing
            </span>
            <div className="grid grid-cols-3 gap-0.5 rounded-lg bg-[#161619] p-0.5 border border-white/[0.07]">
              {(
                [
                  ['auto', 'Auto fallback'],
                  ['gemini', 'Gemini first'],
                  ['claude', 'Claude first'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onChange({ ...settings, preferredProvider: val })}
                  className={`py-1.5 px-2 rounded-md text-xs font-medium transition cursor-pointer ${
                    settings.preferredProvider === val
                      ? 'bg-[#26262b] text-white shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-zinc-500 leading-relaxed">
              Keys stay locally in your browser (or local <code className="text-zinc-300">.env</code>) and proxy through your local Vite server—never sent to any third-party host except Google / Anthropic.
            </p>
          </div>

          {/* Gemini Key, Model Presets, Live Model Fetcher & Thinking Level */}
          <div className="space-y-3 rounded-lg border border-white/[0.08] bg-[#141417] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="gemini-api-key" className="text-xs font-medium text-zinc-200">
                Google Gemini API
              </label>
              <div className="flex items-center gap-2">
                {envStatus.hasEnvGemini && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono text-zinc-300 bg-white/[0.05] border border-white/[0.08] px-2 py-0.5 rounded">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    .env
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleFetchModels}
                  disabled={fetchingModels || (!settings.geminiApiKey && !envStatus.hasEnvGemini)}
                  className="flex items-center gap-1 text-[10px] font-medium px-2 py-1 rounded-md bg-[#161619] hover:bg-[#1f1f24] text-zinc-200 border border-white/[0.08] disabled:opacity-40 transition cursor-pointer"
                  title="Query Google API for the exact models enabled on your key"
                >
                  {fetchingModels ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3 h-3 text-zinc-400" />
                  )}
                  Fetch models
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
              className="w-full rounded-lg bg-[#09090b] border border-white/[0.1] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 font-mono focus:border-white/30 focus:outline-none"
            />

            {/* Quick Model Preset Chips */}
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1">
                {GEMINI_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onChange({ ...settings, geminiModel: preset.id })}
                    title={preset.note}
                    className={`text-[10px] font-medium px-2 py-1 rounded-md border transition cursor-pointer ${
                      settings.geminiModel === preset.id
                        ? 'bg-[#26262b] border-white/[0.18] text-white'
                        : 'bg-[#0e0e11] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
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
                  className="w-full rounded-lg bg-[#09090b] border border-emerald-500/35 px-2.5 py-1.5 text-xs font-mono text-emerald-200 focus:outline-none"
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

              {fetchErr && <div className="text-[11px] text-rose-300">{fetchErr}</div>}

              <div className="flex items-center gap-2">
                <label htmlFor="gemini-model" className="text-[11px] text-zinc-500 shrink-0">
                  Model ID
                </label>
                <input
                  id="gemini-model"
                  name="geminiModel"
                  type="text"
                  value={settings.geminiModel}
                  onChange={(e) => onChange({ ...settings, geminiModel: e.target.value })}
                  className="flex-1 rounded-lg bg-[#09090b] border border-white/[0.1] px-2.5 py-1.5 text-xs text-zinc-200 font-mono focus:border-white/30 focus:outline-none"
                />
              </div>
            </div>

            {/* Thinking Effort Selector */}
            <div className="pt-2.5 border-t border-white/[0.06] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-zinc-300 flex items-center gap-1.5">
                  <Brain className="w-3.5 h-3.5 text-zinc-400" />
                  Thinking effort
                </span>
                <span className="text-[10px] text-zinc-500">{activeLevelInfo.hint}</span>
              </div>
              <div className="grid grid-cols-5 gap-0.5 rounded-lg bg-[#0e0e11] p-0.5 border border-white/[0.07]">
                {THINKING_LEVELS.map((lvl) => (
                  <button
                    key={lvl.value}
                    type="button"
                    onClick={() => onChange({ ...settings, geminiThinkingLevel: lvl.value })}
                    className={`py-1.5 px-1 rounded-md text-[10px] font-medium transition cursor-pointer ${
                      settings.geminiThinkingLevel === lvl.value
                        ? 'bg-[#26262b] text-white shadow-sm'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Claude Key & Model */}
          <div className="space-y-2.5 rounded-lg border border-white/[0.08] bg-[#141417] p-3.5">
            <div className="flex items-center justify-between">
              <label htmlFor="claude-api-key" className="text-xs font-medium text-zinc-200">
                Anthropic Claude API
              </label>
              {envStatus.hasEnvClaude && (
                <span className="inline-flex items-center gap-1 text-[10px] font-mono text-zinc-300 bg-white/[0.05] border border-white/[0.08] px-2 py-0.5 rounded">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  .env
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
              className="w-full rounded-lg bg-[#09090b] border border-white/[0.1] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 font-mono focus:border-white/30 focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <label htmlFor="claude-model" className="text-[11px] text-zinc-500 shrink-0">
                Model ID
              </label>
              <input
                id="claude-model"
                name="claudeModel"
                type="text"
                value={settings.claudeModel}
                onChange={(e) => onChange({ ...settings, claudeModel: e.target.value })}
                className="flex-1 rounded-lg bg-[#09090b] border border-white/[0.1] px-2.5 py-1.5 text-xs text-zinc-200 font-mono focus:border-white/30 focus:outline-none"
              />
            </div>
          </div>

          {/* Live Game Pack Calibration Overrides */}
          <div className="space-y-3 rounded-lg border border-white/[0.08] bg-[#141417] p-3.5">
            <div>
              <span className="text-xs font-medium text-zinc-200">
                Pack calibration overrides
              </span>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Adjust chunk tile span or your preferred Area Load headroom buffer.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="chunk-size-select" className="text-[11px] text-zinc-400 block mb-1">
                  Chunk size (tiles)
                </label>
                <select
                  id="chunk-size-select"
                  name="chunkSizeOverride"
                  value={settings.chunkSizeOverride}
                  onChange={(e) =>
                    onChange({ ...settings, chunkSizeOverride: Number(e.target.value) })
                  }
                  className="w-full rounded-lg bg-[#09090b] border border-white/[0.1] px-2.5 py-1.5 text-xs font-mono text-zinc-100 focus:border-white/30 focus:outline-none"
                >
                  <option value={16}>16 × 16 (Default)</option>
                  <option value={18}>18 × 18</option>
                  <option value={20}>20 × 20</option>
                </select>
              </div>
              <div>
                <label htmlFor="safe-load-input" className="text-[11px] text-zinc-400 block mb-1">
                  Safe load target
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
                  className="w-full rounded-lg bg-[#09090b] border border-white/[0.1] px-2.5 py-1.5 text-xs font-mono tabular-nums text-zinc-100 focus:border-white/30 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-white/[0.08] bg-[#0e0e11] flex justify-end">
          <button
            type="submit"
            className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-zinc-200 text-zinc-950 transition cursor-pointer"
          >
            Done
          </button>
        </div>
        </form>
      </div>
    </div>
  );
};

