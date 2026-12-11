import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Lightbulb,
  Loader2,
  Sparkles,
  Upload,
  Wand2,
  X,
  Youtube,
} from 'lucide-react';
import { PETIT_PLANET_PACK } from '../data/petitPlanetPack';
import type {
  AISettings,
  BlueprintPlan,
  CatalogItem,
  PlanetRegionPlacement,
  ProTrick,
  ProgressionTier,
  ValidationReport,
} from '../types/blueprint';

interface ReverseEngineerPanelProps {
  currentPlan: BlueprintPlan;
  settings: AISettings;
  customCatalog: CatalogItem[];
  targetRegion: PlanetRegionPlacement;
  proTricks: ProTrick[];
  onSaveTrickToLibrary: (trickText: string, creatorName?: string) => void;
  onPlanGenerated: (plan: BlueprintPlan) => void;
}

function extractYoutubeId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    let id = '';
    if (host === 'youtu.be') id = u.pathname.replace(/^\//, '').split('/')[0];
    else if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (u.pathname === '/watch') id = u.searchParams.get('v') ?? '';
      else if (u.pathname.startsWith('/shorts/') || u.pathname.startsWith('/embed/')) {
        id = u.pathname.split('/')[2] ?? '';
      }
    }
    return /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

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

const FPS_OPTIONS = [
  { fps: 0.2, label: '0.2 FPS', hint: '1 frame / 5s · Ultra-cheap' },
  { fps: 0.25, label: '0.25 FPS ★', hint: '1 frame / 4s · Best value' },
  { fps: 0.5, label: '0.5 FPS', hint: '1 frame / 2s · Detailed' },
  { fps: 1.0, label: '1.0 FPS', hint: '1 frame / 1s · Max detail' },
];

export const ReverseEngineerPanel: React.FC<ReverseEngineerPanelProps> = ({
  currentPlan,
  settings,
  customCatalog,
  targetRegion,
  proTricks,
  onSaveTrickToLibrary,
  onPlanGenerated,
}) => {
  const [savedTrickIndices, setSavedTrickIndices] = useState<Set<number>>(new Set());
  const [sourceTab, setSourceTab] = useState<'youtube' | 'screenshots'>('youtube');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [startStr, setStartStr] = useState('0:00');
  const [endStr, setEndStr] = useState('1:00');
  const [fps, setFps] = useState(0.25);
  const [screenshots, setScreenshots] = useState<string[]>([]);
  const [analysisMode, setAnalysisMode] = useState<'style_inspired' | 'exact_overhead'>(
    'style_inspired'
  );
  const [tier, setTier] = useState<ProgressionTier>(currentPlan.progressionTier);
  const [creatorName, setCreatorName] = useState('');
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const ytId = useMemo(() => extractYoutubeId(youtubeUrl), [youtubeUrl]);

  // Live Gemini video token estimator (approx ~258 tokens/frame + ~32 audio tokens/sec)
  const tokenEstimate = useMemo(() => {
    const startSec = parseTimestamp(startStr);
    const endSec = parseTimestamp(endStr);
    const duration = Math.max(0, endSec - startSec);
    const frames = Math.ceil(duration * fps);
    const estTokens = Math.round(frames * 258 + duration * 32);
    const level: 'low' | 'medium' | 'high' =
      estTokens <= 15000 ? 'low' : estTokens <= 60000 ? 'medium' : 'high';
    return { startSec, endSec, duration, frames, estTokens, level };
  }, [startStr, endStr, fps]);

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

  const handleRunReverseEngineer = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setLoading(true);

    try {
      const payload = {
        youtubeUrl: sourceTab === 'youtube' ? youtubeUrl : '',
        startSec: sourceTab === 'youtube' ? tokenEstimate.startSec : undefined,
        endSec: sourceTab === 'youtube' ? tokenEstimate.endSec : undefined,
        fps: sourceTab === 'youtube' ? fps : undefined,
        screenshots: sourceTab === 'screenshots' ? screenshots : [],
        analysisMode,
        tier,
        creatorName,
        notes,
        chunkSize: settings.chunkSizeOverride,
        safeLoadTarget: settings.safeLoadTarget,
        customCatalog,
        planetRegion: targetRegion,
        proTricks,
        preferredProvider: settings.preferredProvider,
        geminiApiKey: settings.geminiApiKey,
        claudeApiKey: settings.claudeApiKey,
        geminiModel: settings.geminiModel,
        geminiThinkingLevel: settings.geminiThinkingLevel,
        claudeModel: settings.claudeModel,
      };

      const resp = await fetch('/api/ai/reverse-engineer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await resp.json()) as {
        plan?: BlueprintPlan;
        providerUsed?: string;
        repaired?: boolean;
        validation?: ValidationReport;
        error?: string;
      };
      if (!resp.ok || !data.plan) {
        throw new Error(data.error || 'Reverse-engineering failed.');
      }

      setStatusMsg(
        `Reverse-engineered via ${data.providerUsed}${
          data.repaired ? ' · Auto-Repaired' : ''
        } (Score: ${data.validation?.score ?? '--'}/100)`
      );
      onPlanGenerated(data.plan);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const canSubmit =
    !loading &&
    ((sourceTab === 'youtube' && Boolean(ytId) && tokenEstimate.duration > 0) ||
      (sourceTab === 'screenshots' && screenshots.length > 0));

  return (
    <div className="space-y-4">
      {/* Header Explanation */}
      <div className="rounded-xl border border-sky-500/30 bg-sky-950/20 p-3.5">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
          <Film className="w-4 h-4 text-sky-400" />
          Steal This YouTuber’s Build (Video / Screenshot → Blueprint)
        </div>
        <p className="text-xs text-slate-400 mt-1 leading-relaxed">
          Paste a public YouTube tour link (natively read by Gemini with credit-saving clip trimming) or upload 1–4 screenshots to reverse-engineer a buildable blueprint, LEGO manual, and pro tricks.
        </p>
      </div>

      {/* Source Toggle: YouTube URL vs Screenshots */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/65 p-3.5 space-y-3">
        <div className="grid grid-cols-2 gap-1.5 bg-slate-950/70 p-1 rounded-xl border border-slate-800">
          <button
            type="button"
            onClick={() => setSourceTab('youtube')}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              sourceTab === 'youtube'
                ? 'bg-red-500/20 text-red-200 border border-red-400/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Youtube className="w-3.5 h-3.5" />
            YouTube URL (Gemini)
          </button>
          <button
            type="button"
            onClick={() => setSourceTab('screenshots')}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              sourceTab === 'screenshots'
                ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            Screenshots (1–4 · Cheap)
          </button>
        </div>

        {sourceTab === 'youtube' ? (
          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">
                Public YouTube URL (watch, youtu.be, or Shorts)
              </label>
              <input
                type="url"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="w-full rounded-lg bg-slate-950/80 border border-slate-700 px-3 py-2 text-xs font-mono text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </div>

            {ytId && (
              <div className="rounded-xl overflow-hidden border border-slate-700/80 bg-slate-950 flex items-center gap-3 p-2">
                <img
                  src={`https://img.youtube.com/vi/${ytId}/mqdefault.jpg`}
                  alt="YouTube preview thumbnail"
                  className="w-28 h-16 object-cover rounded-lg shrink-0"
                />
                <div className="min-w-0 text-xs">
                  <div className="text-emerald-300 font-semibold">Valid YouTube Video Detected</div>
                  <div className="font-mono text-[10px] text-slate-400 truncate">ID: {ytId}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Trim to just the showcase/tour window below to save ~95% of video tokens.
                  </div>
                </div>
              </div>
            )}

            {/* Credit-Saving Clip Trimmer & FPS Picker */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
                    Clip Start (MM:SS)
                  </label>
                  <input
                    type="text"
                    value={startStr}
                    onChange={(e) => setStartStr(e.target.value)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-100"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
                    Clip End (MM:SS)
                  </label>
                  <input
                    type="text"
                    value={endStr}
                    onChange={(e) => setEndStr(e.target.value)}
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-slate-100"
                  />
                </div>
              </div>

              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1">
                  Frame Sampling Rate (Controls Credit Cost)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {FPS_OPTIONS.map((opt) => (
                    <button
                      key={opt.fps}
                      type="button"
                      onClick={() => setFps(opt.fps)}
                      title={opt.hint}
                      className={`py-1.5 px-1.5 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                        fps === opt.fps
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Live Token Cost Estimator */}
              <div
                className={`rounded-lg border px-2.5 py-2 text-[11px] flex items-center justify-between gap-2 ${
                  tokenEstimate.level === 'low'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                    : tokenEstimate.level === 'medium'
                      ? 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                      : 'bg-red-500/15 border-red-500/40 text-red-200'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  {tokenEstimate.level === 'high' && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                  <span>
                    Est. video cost:{' '}
                    <strong className="font-mono">
                      ~{tokenEstimate.estTokens.toLocaleString()} tokens
                    </strong>{' '}
                    ({tokenEstimate.duration}s · ~{tokenEstimate.frames} frames)
                  </span>
                </div>
                <span className="font-mono text-[10px] uppercase font-bold">
                  {tokenEstimate.level === 'low'
                    ? 'Tiny'
                    : tokenEstimate.level === 'medium'
                      ? 'Moderate'
                      : 'Heavy — Trim!'}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleUploadScreenshots}
              className="hidden"
            />
            {screenshots.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {screenshots.map((src, idx) => (
                  <div
                    key={idx}
                    className="relative rounded-lg overflow-hidden border border-slate-700"
                  >
                    <img src={src} alt={`Reference ${idx + 1}`} className="w-full h-24 object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        setScreenshots((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="absolute top-1 right-1 p-1 rounded-full bg-slate-950/85 text-slate-200 hover:text-red-300 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {screenshots.length < 4 && (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full rounded-xl border-2 border-dashed border-slate-700 hover:border-sky-400/60 bg-slate-950/50 py-5 flex flex-col items-center justify-center gap-1 text-slate-400 hover:text-sky-300 transition cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span className="text-xs font-semibold">
                  Upload Creator Screenshots ({screenshots.length}/4)
                </span>
                <span className="text-[10px] text-slate-500">
                  ~258 tokens per screenshot · Works with both Gemini & Claude
                </span>
              </button>
            )}
          </div>
        )}

        {/* Analysis Mode + Target Tier + Attribution */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => setAnalysisMode('style_inspired')}
            className={`text-left p-2.5 rounded-xl border transition cursor-pointer ${
              analysisMode === 'style_inspired'
                ? 'bg-sky-500/15 border-sky-400/60 text-slate-100'
                : 'bg-slate-950/50 border-slate-800 text-slate-400'
            }`}
          >
            <div className="text-[11px] font-bold">Style-Inspired ★</div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              Best for angled tours or non-Petit Planet inspiration
            </div>
          </button>
          <button
            type="button"
            onClick={() => setAnalysisMode('exact_overhead')}
            className={`text-left p-2.5 rounded-xl border transition cursor-pointer ${
              analysisMode === 'exact_overhead'
                ? 'bg-sky-500/15 border-sky-400/60 text-slate-100'
                : 'bg-slate-950/50 border-slate-800 text-slate-400'
            }`}
          >
            <div className="text-[11px] font-bold">Exact Overhead Trace</div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              Best when clip shows Planet Maker top-down grid
            </div>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
              Creator Credit (Optional)
            </label>
            <input
              type="text"
              value={creatorName}
              onChange={(e) => setCreatorName(e.target.value)}
              placeholder="e.g., @CozyBuilderYT"
              className="w-full rounded-lg bg-slate-950/80 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
            />
          </div>
          <div>
            <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
              Target Progression Tier
            </label>
            <select
              value={tier}
              onChange={(e) => setTier(e.target.value as ProgressionTier)}
              className="w-full rounded-lg bg-slate-950/80 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
            >
              {PETIT_PLANET_PACK.tiers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="text-[10px] uppercase tracking-wider text-slate-400 block mb-1">
            Optional Focus / Twist
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Focus on the tiered waterfall entrance and adapt for winter snow"
            className="w-full rounded-lg bg-slate-950/80 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
          />
        </div>

        <button
          type="button"
          disabled={!canSubmit}
          onClick={handleRunReverseEngineer}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-sky-500 hover:bg-sky-400 text-slate-950 shadow-lg shadow-sky-500/20 disabled:opacity-45 transition cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Analyzing Build & Validating Rules…
            </>
          ) : (
            <>
              <Wand2 className="w-4 h-4" />
              Reverse-Engineer Into Buildable Blueprint
            </>
          )}
        </button>

        {statusMsg && (
          <div className="rounded-lg bg-emerald-500/15 border border-emerald-500/40 p-2.5 text-xs text-emerald-200 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 shrink-0 text-emerald-400" />
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-lg bg-red-950/50 border border-red-500/40 p-2.5 text-xs text-red-200">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Extracted Creator Attribution & Pro Tricks Card (if active plan was reverse-engineered) */}
      {currentPlan.creatorAttribution && (
        <div className="rounded-xl border border-amber-400/35 bg-amber-950/20 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono uppercase text-amber-300">
                Reverse-Engineered Attribution · {currentPlan.creatorAttribution.clipWindow}
              </div>
              <h4 className="text-xs font-bold text-slate-100">
                Inspired by {currentPlan.creatorAttribution.creatorName}
              </h4>
            </div>
            {currentPlan.creatorAttribution.sourceUrl && (
              <a
                href={currentPlan.creatorAttribution.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 text-[11px] font-semibold text-sky-300 hover:text-sky-200"
              >
                Source <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-200">
                <Lightbulb className="w-3.5 h-3.5" />
                Pro Tricks Extracted From This Build
              </div>
              <button
                type="button"
                onClick={() => {
                  const tricks = currentPlan.creatorAttribution?.reverseEngineeredTricks ?? [];
                  tricks.forEach((t, idx) => {
                    if (!savedTrickIndices.has(idx)) {
                      onSaveTrickToLibrary(t, currentPlan.creatorAttribution?.creatorName);
                    }
                  });
                  setSavedTrickIndices(new Set(tricks.map((_, idx) => idx)));
                }}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-200 cursor-pointer"
              >
                <BookmarkPlus className="w-3 h-3" /> Save All to Library
              </button>
            </div>
            <ul className="space-y-1.5 text-xs text-slate-300">
              {currentPlan.creatorAttribution.reverseEngineeredTricks.map((trick, idx) => {
                const isSaved = savedTrickIndices.has(idx);
                return (
                  <li key={idx} className="flex items-start justify-between gap-2">
                    <span>• {trick}</span>
                    <button
                      type="button"
                      disabled={isSaved}
                      onClick={() => {
                        onSaveTrickToLibrary(trick, currentPlan.creatorAttribution?.creatorName);
                        setSavedTrickIndices((prev) => new Set(prev).add(idx));
                      }}
                      className={`shrink-0 flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer ${
                        isSaved
                          ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                          : 'bg-slate-900 hover:bg-slate-800 border-amber-400/40 text-amber-200'
                      }`}
                      title="Save this human master builder trick to your permanent Pro Trick Library"
                    >
                      {isSaved ? <Check className="w-3 h-3" /> : <BookmarkPlus className="w-3 h-3" />}
                      {isSaved ? 'Saved' : 'Save Trick'}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
