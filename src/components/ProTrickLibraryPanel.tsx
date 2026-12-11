import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileText,
  Image as ImageIcon,
  Lightbulb,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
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

const CATEGORY_META: Record<
  ProTrick['category'],
  { label: string; badgeCls: string }
> = {
  waterfall: {
    label: 'Waterfall',
    badgeCls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
  },
  grounding: {
    label: 'Grounding',
    badgeCls: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  },
  botanical: {
    label: 'Botanical',
    badgeCls: 'bg-pink-500/15 text-pink-300 border-pink-500/35',
  },
  pathing: {
    label: 'Pathing',
    badgeCls: 'bg-orange-500/15 text-orange-300 border-orange-500/35',
  },
  lighting: {
    label: 'Lighting',
    badgeCls: 'bg-yellow-500/15 text-yellow-200 border-yellow-500/35',
  },
  chunk_load: {
    label: 'Load / Edge',
    badgeCls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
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
    <div className="space-y-3.5">
      {/* Header Explanation */}
      <div className="rounded-xl border border-amber-400/35 bg-amber-950/20 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
            <Lightbulb className="w-4 h-4 text-amber-400 shrink-0" />
            Pro Builder Playbook ({activeCount}/{proTricks.length} Active)
          </div>
          <div className="flex items-center gap-1.5">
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
              className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 cursor-pointer"
              title="Import Pro Library JSON"
            >
              <Upload className="w-3 h-3 text-sky-400" /> Import
            </button>
            <button
              type="button"
              onClick={handleExportLibrary}
              className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 cursor-pointer"
              title="Export Pro Library JSON"
            >
              <Download className="w-3 h-3 text-emerald-400" /> Export
            </button>
          </div>
        </div>
        <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
          Every checked trick below is automatically woven into <strong>Entire Planet ★</strong> zoning, every generated district, and <strong>Add Visual Weight ✨</strong> polish passes.
        </p>
      </div>

      {/* Add / Harvest Your Own Pro Builder Material */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/65 p-3 space-y-2.5">
        <div className="text-[11px] font-bold text-slate-200">
          Add or Harvest Your Pro Builder Tricks
        </div>

        <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-950/75 p-1 border border-slate-800">
          <button
            type="button"
            onClick={() => setIngestMode('paste')}
            className={`flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-bold transition cursor-pointer ${
              ingestMode === 'paste'
                ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileText className="w-3 h-3" /> Paste Tips
          </button>
          <button
            type="button"
            onClick={() => setIngestMode('youtube')}
            className={`flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-bold transition cursor-pointer ${
              ingestMode === 'youtube'
                ? 'bg-red-500/20 text-red-200 border border-red-400/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Youtube className="w-3 h-3" /> YouTube
          </button>
          <button
            type="button"
            onClick={() => setIngestMode('screenshots')}
            className={`flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-bold transition cursor-pointer ${
              ingestMode === 'screenshots'
                ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                : 'text-slate-400 hover:text-slate-200'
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
              placeholder={`Paste 1 or many pro tips (one per line, or "Title: rule"), or paste raw notes/transcript to auto-structure with AI:\n• Sunken Pines: Place trees on Layer 1 behind Layer 2 cliffs so crowns look like lush hedges\n• Cliff Stepping: Wrap waterfall flanks with mossy boulders + lanterns`}
              className="w-full rounded-lg bg-slate-950/85 border border-slate-700 focus:border-sky-400 focus:outline-none p-2 text-xs text-slate-100 placeholder-slate-500 resize-none leading-relaxed"
            />
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={pasteCategory}
                onChange={(e) => setPasteCategory(e.target.value as ProTrick['category'])}
                className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-[11px] text-slate-200"
              >
                {(Object.keys(CATEGORY_META) as ProTrick['category'][]).map((cat) => (
                  <option key={cat} value={cat}>
                    Category: {CATEGORY_META[cat].label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={sourceCreator}
                onChange={(e) => setSourceCreator(e.target.value)}
                placeholder="Creator / Source (optional)"
                className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-[11px] text-slate-100"
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={!pasteText.trim()}
                onClick={handleQuickAddPastedLines}
                className="flex items-center justify-center gap-1.5 py-2 rounded-lg text-[11px] font-bold bg-sky-500 hover:bg-sky-400 text-slate-950 disabled:opacity-45 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Lines Instantly
              </button>
              <button
                type="button"
                disabled={busy || !pasteText.trim()}
                onClick={() => void handleAiExtractTricks(true)}
                className="flex items-center justify-center gap-1.5 py-2 rounded-lg text-[11px] font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/40 disabled:opacity-45 transition cursor-pointer"
                title="Use AI to parse messy notes or video transcripts into clean categorized rules"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                AI Clean & Categorize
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
              placeholder="https://www.youtube.com/watch?v=... (Learns tricks without changing your map!)"
              className="w-full rounded-lg bg-slate-950/85 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:border-sky-400 focus:outline-none"
            />
            <div className="grid grid-cols-3 gap-1.5">
              <input
                type="text"
                value={startStr}
                onChange={(e) => setStartStr(e.target.value)}
                placeholder="Start 0:00"
                className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs font-mono text-slate-100"
              />
              <input
                type="text"
                value={endStr}
                onChange={(e) => setEndStr(e.target.value)}
                placeholder="End 1:00"
                className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs font-mono text-slate-100"
              />
              <input
                type="text"
                value={sourceCreator}
                onChange={(e) => setSourceCreator(e.target.value)}
                placeholder="@Creator"
                className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs text-slate-100"
              />
            </div>
            <button
              type="button"
              disabled={busy || !youtubeUrl.trim()}
              onClick={() => void handleAiExtractTricks(false)}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold bg-sky-500 hover:bg-sky-400 text-slate-950 disabled:opacity-45 transition cursor-pointer"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              {busy ? 'Harvesting Pro Tricks…' : 'Harvest Pro Tricks From Video (~10s)'}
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
                  <div key={idx} className="relative rounded-lg overflow-hidden border border-slate-700">
                    <img src={src} alt={`Pro ref ${idx + 1}`} className="w-full h-20 object-cover" />
                    <button
                      type="button"
                      onClick={() => setScreenshots((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-1 right-1 p-0.5 rounded-full bg-slate-950/85 text-slate-200 hover:text-red-300 cursor-pointer"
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
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-sky-400" />
                  Add Images ({screenshots.length}/4)
                </button>
              )}
              <input
                type="text"
                value={sourceCreator}
                onChange={(e) => setSourceCreator(e.target.value)}
                placeholder="Creator / Source"
                className="w-32 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs text-slate-100"
              />
            </div>
            <button
              type="button"
              disabled={busy || screenshots.length === 0}
              onClick={() => void handleAiExtractTricks(false)}
              className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold bg-sky-500 hover:bg-sky-400 text-slate-950 disabled:opacity-45 transition cursor-pointer"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              {busy ? 'Extracting Techniques…' : 'Harvest Pro Tricks From Screenshots'}
            </button>
          </div>
        )}

        {statusMsg && (
          <div className="rounded-lg bg-emerald-500/15 border border-emerald-500/40 p-2 text-[11px] text-emerald-200">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-lg bg-red-950/50 border border-red-500/40 p-2 text-[11px] text-red-200">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Category Filter + Enable All / None Controls */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setFilterCat('all')}
            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
              filterCat === 'all'
                ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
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
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                  filterCat === cat
                    ? CATEGORY_META[cat].badgeCls
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                {CATEGORY_META[cat].label} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 text-[10px]">
          <button
            type="button"
            onClick={() => onSetAllTricksEnabled(true)}
            className="text-sky-300 hover:underline cursor-pointer"
          >
            Enable All
          </button>
          <span className="text-slate-600">·</span>
          <button
            type="button"
            onClick={() => onSetAllTricksEnabled(false)}
            className="text-slate-400 hover:underline cursor-pointer"
          >
            Mute All
          </button>
        </div>
      </div>

      {/* Active Trick Cards */}
      <div className="space-y-1.5">
        {visibleTricks.map((trick) => {
          const meta = CATEGORY_META[trick.category] ?? CATEGORY_META.grounding;
          return (
            <div
              key={trick.id}
              className={`rounded-xl border p-2.5 transition flex items-start gap-2.5 ${
                trick.enabled
                  ? 'bg-sky-500/10 border-sky-500/35 text-slate-100'
                  : 'bg-slate-950/45 border-slate-800/80 text-slate-500'
              }`}
            >
              <button
                type="button"
                onClick={() => onToggleTrick(trick.id)}
                className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 cursor-pointer ${
                  trick.enabled
                    ? 'bg-sky-400 border-sky-300 text-slate-950'
                    : 'border-slate-700 bg-slate-900'
                }`}
                title={trick.enabled ? 'Disable trick' : 'Enable trick'}
              >
                {trick.enabled && <Check className="w-3 h-3" />}
              </button>

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-bold leading-snug">{trick.title}</span>
                  <span
                    className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border ${meta.badgeCls}`}
                  >
                    {meta.label}
                  </span>
                  {trick.sourceCreator && (
                    <span className="text-[10px] text-slate-400">
                      · {trick.sourceCreator}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-300/90 mt-1 leading-relaxed">
                  {trick.description}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onDeleteTrick(trick.id)}
                className="p-1 text-slate-500 hover:text-red-300 transition shrink-0 cursor-pointer"
                title="Remove trick from library"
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
