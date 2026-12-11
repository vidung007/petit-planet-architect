import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileText,
  Image as ImageIcon,
  Lightbulb,
  Loader2,
  Plus,
  Trash2,
  Upload,
  Wand2,
  X,
  Youtube,
} from 'lucide-react';
import type { AISettings, ProTrick } from '../types/blueprint';

interface ProTrickLibraryPanelProps {
  proTricks: ProTrick[];
  settings: AISettings;
  onToggleTrick: (trickId: string) => void;
  onSetAllTricksEnabled: (enabled: boolean) => void;
  onAddTricksBatch: (tricks: Omit<ProTrick, 'id'>[]) => void;
  onDeleteTrick: (trickId: string) => void;
}

const CATEGORY_META: Record<ProTrick['category'], { label: string }> = {
  waterfall: { label: 'Waterfall' },
  grounding: { label: 'Grounding' },
  botanical: { label: 'Botanical' },
  pathing: { label: 'Pathing' },
  lighting: { label: 'Lighting' },
  chunk_load: { label: 'Load' },
};

function parseTimestamp(str: string): number {
  const clean = str.trim();
  if (!clean) return 0;
  if (/^\d+$/.test(clean)) return Number(clean);
  const parts = clean.split(':').map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n) || n < 0)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

export const ProTrickLibraryPanel: React.FC<ProTrickLibraryPanelProps> = ({
  proTricks,
  settings,
  onToggleTrick,
  onSetAllTricksEnabled,
  onAddTricksBatch,
  onDeleteTrick,
}) => {
  const [ingestMode, setIngestMode] = useState<'paste' | 'youtube' | 'screenshots'>('paste');
  const [filterCat, setFilterCat] = useState<ProTrick['category'] | 'all'>('all');

  // Manual / Bulk Paste state
  const [pasteText, setPasteText] = useState('');
  const [pasteCategory, setPasteCategory] = useState<ProTrick['category']>('grounding');
  const [sourceCreator, setSourceCreator] = useState('');

  // YouTube / Screenshot AI Extractor state
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [startStr, setStartStr] = useState('0:00');
  const [endStr, setEndStr] = useState('1:00');
  const [screenshots, setScreenshots] = useState<string[]>([]);

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const imgRef = useRef<HTMLInputElement | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  const activeCount = useMemo(
    () => proTricks.filter((t) => t.enabled).length,
    [proTricks]
  );

  const visibleTricks = useMemo(
    () =>
      filterCat === 'all'
        ? proTricks
        : proTricks.filter((t) => t.category === filterCat),
    [proTricks, filterCat]
  );

  const handleUploadScreenshots = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 4 - screenshots.length);
    for (const file of files) {
      const reader = new FileReader();
      reader.onload = () => {
        setScreenshots((prev) => [...prev, String(reader.result)].slice(0, 4));
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  /** Parses plain bulleted lines (or "Title: description") directly without needing an AI call */
  const handleQuickAddPastedLines = () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const lines = pasteText
      .split(/\r?\n/)
      .map((l) => l.replace(/^\s*([-*•]|\d+[.)])\s*/, '').trim())
      .filter((l) => l.length >= 6);

    if (lines.length === 0) {
      setErrorMsg('Paste at least one pro builder tip (1 tip per line, or "Title: rule").');
      return;
    }

    const creator = sourceCreator.trim() || 'My Pro Library';
    const batch: Omit<ProTrick, 'id'>[] = lines.map((line) => {
      const colonIdx = line.indexOf(':');
      if (colonIdx > 3 && colonIdx <= 60) {
        return {
          title: line.slice(0, colonIdx).trim(),
          description: line.slice(colonIdx + 1).trim() || line,
          category: pasteCategory,
          sourceCreator: creator,
          enabled: true,
        };
      }
      const words = line.split(/\s+/);
      const shortTitle =
        words.length > 6 ? `${words.slice(0, 6).join(' ')}…` : line.slice(0, 48);
      return {
        title: shortTitle,
        description: line,
        category: pasteCategory,
        sourceCreator: creator,
        enabled: true,
      };
    });

    onAddTricksBatch(batch);
    setPasteText('');
    setStatusMsg(`Added ${batch.length} active pro trick${batch.length === 1 ? '' : 's'} to your library!`);
  };

  /** Calls /api/ai/extract-tricks to distill YouTube videos, screenshots, or raw notes into structured ProTricks */
  const handleAiExtractTricks = async (useRawNotes: boolean) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const payload = {
        youtubeUrl: !useRawNotes && ingestMode === 'youtube' ? youtubeUrl : '',
        startSec: !useRawNotes && ingestMode === 'youtube' ? parseTimestamp(startStr) : undefined,
        endSec: !useRawNotes && ingestMode === 'youtube' ? parseTimestamp(endStr) : undefined,
        fps: 0.25,
        screenshots: !useRawNotes && ingestMode === 'screenshots' ? screenshots : [],
        rawNotes: useRawNotes ? pasteText : '',
        creatorName: sourceCreator.trim(),
        preferredProvider: settings.preferredProvider,
        geminiApiKey: settings.geminiApiKey,
        claudeApiKey: settings.claudeApiKey,
        geminiModel: settings.geminiModel,
        claudeModel: settings.claudeModel,
      };

      const resp = await fetch('/api/ai/extract-tricks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await resp.json()) as {
        tricks?: Omit<ProTrick, 'id'>[];
        providerUsed?: string;
        error?: string;
      };
      if (!resp.ok || !Array.isArray(data.tricks) || data.tricks.length === 0) {
        throw new Error(data.error || 'Could not extract pro builder tricks.');
      }

      onAddTricksBatch(data.tricks);
      if (useRawNotes) setPasteText('');
      if (ingestMode === 'youtube') setYoutubeUrl('');
      if (ingestMode === 'screenshots') setScreenshots([]);
      setStatusMsg(
        `Harvested ${data.tricks.length} structured pro tricks via ${data.providerUsed} — all toggled ON for your next build!`
      );
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleExportLibrary = () => {
    const blob = new Blob([JSON.stringify(proTricks, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'petit-planet-pro-builder-library.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportLibrary = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as unknown;
        const arr = Array.isArray(parsed)
          ? parsed
          : (parsed as { tricks?: unknown[] })?.tricks;
        if (!Array.isArray(arr)) {
          throw new Error('JSON must be an array of pro tricks (or { "tricks": [...] }).');
        }
        const validCats = new Set(Object.keys(CATEGORY_META));
        const normalized: Omit<ProTrick, 'id'>[] = arr
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item) => {
            const cat = String(item.category ?? 'grounding');
            return {
              title: String(item.title ?? 'Imported Trick').trim(),
              description: String(item.description ?? '').trim(),
              category: (validCats.has(cat) ? cat : 'grounding') as ProTrick['category'],
              sourceCreator: String(item.sourceCreator ?? 'Imported Library'),
              enabled: item.enabled !== false,
            };
          })
          .filter((t) => t.title && t.description);

        if (normalized.length === 0) {
          throw new Error('No valid tricks found in that JSON file.');
        }
        onAddTricksBatch(normalized);
        setStatusMsg(`Imported ${normalized.length} tricks into your Pro Builder Library!`);
        setErrorMsg(null);
      } catch (err) {
        setErrorMsg((err as Error).message);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      {/* Header Row */}
      <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/[0.06]">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-100">
            <Lightbulb className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            Builder playbook
            <span className="font-mono text-[11px] text-zinc-500 font-normal">
              {activeCount}/{proTricks.length}
            </span>
          </div>
          <p className="text-[11px] text-zinc-500 mt-1 leading-relaxed">
            Active rules are applied automatically to planet zoning, district generation, and detail passes.
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <input
            ref={importRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportLibrary}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-[#161619] hover:bg-[#222227] text-zinc-300 border border-white/[0.08] cursor-pointer"
            title="Import Playbook JSON"
          >
            <Upload className="w-3 h-3" /> Import
          </button>
          <button
            type="button"
            onClick={handleExportLibrary}
            className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-[#161619] hover:bg-[#222227] text-zinc-300 border border-white/[0.08] cursor-pointer"
            title="Export Playbook JSON"
          >
            <Download className="w-3 h-3" /> Export
          </button>
        </div>
      </div>

      {/* Add / Harvest Rules */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#161619] p-1 border border-white/[0.07]">
          <button
            type="button"
            onClick={() => setIngestMode('paste')}
            className={`flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-medium transition cursor-pointer ${
              ingestMode === 'paste'
                ? 'bg-[#26262b] text-white'
                : 'text-zinc-500 hover:text-zinc-200'
            }`}
          >
            <FileText className="w-3 h-3" /> Notes
          </button>
          <button
            type="button"
            onClick={() => setIngestMode('youtube')}
            className={`flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-medium transition cursor-pointer ${
              ingestMode === 'youtube'
                ? 'bg-[#26262b] text-white'
                : 'text-zinc-500 hover:text-zinc-200'
            }`}
          >
            <Youtube className="w-3 h-3" /> YouTube
          </button>
          <button
            type="button"
            onClick={() => setIngestMode('screenshots')}
            className={`flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-medium transition cursor-pointer ${
              ingestMode === 'screenshots'
                ? 'bg-[#26262b] text-white'
                : 'text-zinc-500 hover:text-zinc-200'
            }`}
          >
            <ImageIcon className="w-3 h-3" /> Images
          </button>
        </div>

        {ingestMode === 'paste' && (
          <div className="space-y-2">
            <textarea
              rows={3}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={`Paste tips (one per line, or "Title: rule"):\n• Sunken Pines: Place trees on Layer 1 behind Layer 2 cliffs for hedge depth`}
              className="w-full rounded-lg bg-[#141417] border border-white/[0.1] focus:border-white/30 focus:outline-none p-2.5 text-xs text-zinc-100 placeholder-zinc-500 resize-none leading-relaxed"
            />
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={pasteCategory}
                onChange={(e) => setPasteCategory(e.target.value as ProTrick['category'])}
                className="rounded-lg bg-[#141417] border border-white/[0.09] px-2.5 py-1.5 text-xs text-zinc-200"
              >
                {(Object.keys(CATEGORY_META) as ProTrick['category'][]).map((cat) => (
                  <option key={cat} value={cat} className="bg-[#111113]">
                    {CATEGORY_META[cat].label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={sourceCreator}
                onChange={(e) => setSourceCreator(e.target.value)}
                placeholder="Source (optional)"
                className="rounded-lg bg-[#141417] border border-white/[0.09] px-2.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={!pasteText.trim()}
                onClick={handleQuickAddPastedLines}
                className="flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold bg-white hover:bg-zinc-200 text-zinc-950 disabled:opacity-40 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Rules
              </button>
              <button
                type="button"
                disabled={busy || !pasteText.trim()}
                onClick={() => void handleAiExtractTricks(true)}
                className="flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium bg-[#161619] hover:bg-[#1f1f24] text-zinc-200 border border-white/[0.09] disabled:opacity-40 transition cursor-pointer"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5 text-zinc-400" />}
                Structure with AI
              </button>
            </div>
          </div>
        )}

        {ingestMode === 'youtube' && (
          <div className="space-y-2">
            <input
              type="url"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full rounded-lg bg-[#141417] border border-white/[0.1] px-2.5 py-2 text-xs font-mono text-zinc-100 placeholder-zinc-500 focus:border-white/30 focus:outline-none"
            />
            <div className="grid grid-cols-3 gap-1.5">
              <input
                type="text"
                value={startStr}
                onChange={(e) => setStartStr(e.target.value)}
                placeholder="Start 0:00"
                className="rounded-lg bg-[#141417] border border-white/[0.09] px-2.5 py-1.5 text-xs font-mono text-zinc-100"
              />
              <input
                type="text"
                value={endStr}
                onChange={(e) => setEndStr(e.target.value)}
                placeholder="End 1:00"
                className="rounded-lg bg-[#141417] border border-white/[0.09] px-2.5 py-1.5 text-xs font-mono text-zinc-100"
              />
              <input
                type="text"
                value={sourceCreator}
                onChange={(e) => setSourceCreator(e.target.value)}
                placeholder="@creator"
                className="rounded-lg bg-[#141417] border border-white/[0.09] px-2.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-500"
              />
            </div>
            <button
              type="button"
              disabled={busy || !youtubeUrl.trim()}
              onClick={() => void handleAiExtractTricks(false)}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold bg-white hover:bg-zinc-200 text-zinc-950 disabled:opacity-40 transition cursor-pointer"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
              {busy ? 'Extracting rules...' : 'Extract rules from video'}
            </button>
          </div>
        )}

        {ingestMode === 'screenshots' && (
          <div className="space-y-2">
            <input
              ref={imgRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleUploadScreenshots}
              className="hidden"
            />
            {screenshots.length > 0 && (
              <div className="grid grid-cols-2 gap-1.5">
                {screenshots.map((src, idx) => (
                  <div key={idx} className="relative rounded-lg overflow-hidden border border-white/[0.1]">
                    <img src={src} alt={`Reference ${idx + 1}`} className="w-full h-20 object-cover" />
                    <button
                      type="button"
                      onClick={() => setScreenshots((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-1 right-1 p-0.5 rounded-full bg-black/80 text-zinc-200 hover:text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex gap-1.5">
              {screenshots.length < 4 && (
                <button
                  type="button"
                  onClick={() => imgRef.current?.click()}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium bg-[#161619] hover:bg-[#1f1f24] text-zinc-200 border border-white/[0.09] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-zinc-400" />
                  Add images ({screenshots.length}/4)
                </button>
              )}
              <input
                type="text"
                value={sourceCreator}
                onChange={(e) => setSourceCreator(e.target.value)}
                placeholder="Source"
                className="w-28 rounded-lg bg-[#141417] border border-white/[0.09] px-2.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-500"
              />
            </div>
            <button
              type="button"
              disabled={busy || screenshots.length === 0}
              onClick={() => void handleAiExtractTricks(false)}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold bg-white hover:bg-zinc-200 text-zinc-950 disabled:opacity-40 transition cursor-pointer"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
              {busy ? 'Extracting...' : 'Extract rules from images'}
            </button>
          </div>
        )}

        {statusMsg && (
          <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/25 p-2 text-xs text-emerald-200">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 p-2 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-3 border-t border-white/[0.06]">
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setFilterCat('all')}
            className={`px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer transition ${
              filterCat === 'all'
                ? 'bg-white text-zinc-950'
                : 'bg-white/[0.05] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            All ({proTricks.length})
          </button>
          {(Object.keys(CATEGORY_META) as ProTrick['category'][]).map((cat) => {
            const count = proTricks.filter((t) => t.category === cat).length;
            if (count === 0) return null;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCat(cat)}
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer transition ${
                  filterCat === cat
                    ? 'bg-white text-zinc-950'
                    : 'bg-white/[0.05] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {CATEGORY_META[cat].label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          <button
            type="button"
            onClick={() => onSetAllTricksEnabled(true)}
            className="text-zinc-300 hover:text-white cursor-pointer"
          >
            All on
          </button>
          <button
            type="button"
            onClick={() => onSetAllTricksEnabled(false)}
            className="text-zinc-500 hover:text-zinc-300 cursor-pointer"
          >
            Mute
          </button>
        </div>
      </div>

      {/* Playbook Rules List */}
      <div className="rounded-lg border border-white/[0.07] bg-[#121215] divide-y divide-white/[0.05] overflow-hidden">
        {visibleTricks.map((trick) => {
          const meta = CATEGORY_META[trick.category] ?? CATEGORY_META.grounding;
          return (
            <div
              key={trick.id}
              className={`p-3 transition flex items-start gap-2.5 ${
                trick.enabled ? 'text-zinc-100' : 'text-zinc-500 opacity-60'
              }`}
            >
              <button
                type="button"
                onClick={() => onToggleTrick(trick.id)}
                className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 cursor-pointer transition ${
                  trick.enabled
                    ? 'bg-white border-white text-zinc-950'
                    : 'border-white/20 bg-transparent'
                }`}
                title={trick.enabled ? 'Disable rule' : 'Enable rule'}
              >
                {trick.enabled && <Check className="w-3 h-3" />}
              </button>

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-medium leading-snug">{trick.title}</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-white/[0.06] text-zinc-400">
                    {meta.label}
                  </span>
                  {trick.sourceCreator && (
                    <span className="text-[10px] text-zinc-500">· {trick.sourceCreator}</span>
                  )}
                </div>
                <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                  {trick.description}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onDeleteTrick(trick.id)}
                className="p-1 text-zinc-600 hover:text-rose-300 transition shrink-0 cursor-pointer"
                title="Delete rule"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
