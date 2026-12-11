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
  { fps: 0.2, label: '0.2 fps', hint: '1 frame / 5s · Lowest cost' },
  { fps: 0.25, label: '0.25 fps', hint: '1 frame / 4s · Recommended' },
  { fps: 0.5, label: '0.5 fps', hint: '1 frame / 2s · Detailed' },
  { fps: 1.0, label: '1.0 fps', hint: '1 frame / 1s · Maximum detail' },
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
      <div className="pb-3 border-b border-white/[0.06]">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-100">
          <Film className="w-3.5 h-3.5 text-zinc-400" />
          Reverse-engineer from reference
        </div>
        <p className="text-[11px] text-zinc-500 mt-1 leading-relaxed">
          Convert a public YouTube showcase clip or 1–4 screenshots into a buildable blueprint and extract reusable techniques.
        </p>
      </div>

      {/* Source Toggle */}
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-1 bg-[#161619] p-1 rounded-lg border border-white/[0.07]">
          <button
            type="button"
            onClick={() => setSourceTab('youtube')}
            className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
              sourceTab === 'youtube'
                ? 'bg-[#26262b] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Youtube className="w-3.5 h-3.5" />
            YouTube URL
          </button>
          <button
            type="button"
            onClick={() => setSourceTab('screenshots')}
            className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
              sourceTab === 'screenshots'
                ? 'bg-[#26262b] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            Screenshots (1–4)
          </button>
        </div>

        {sourceTab === 'youtube' ? (
          <div className="space-y-2.5">
            <div>
              <label className="text-[11px] font-medium text-zinc-400 block mb-1">
                Video link
              </label>
              <input
                type="url"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="w-full rounded-lg bg-[#141417] border border-white/[0.1] px-3 py-2 text-xs font-mono text-zinc-100 placeholder-zinc-500 focus:border-white/30 focus:outline-none"
              />
            </div>

            {ytId && (
              <div className="rounded-lg overflow-hidden border border-white/[0.08] bg-[#141417] flex items-center gap-3 p-2">
                <img
                  src={`https://img.youtube.com/vi/${ytId}/mqdefault.jpg`}
                  alt="YouTube preview"
                  className="w-24 h-14 object-cover rounded shrink-0"
                />
                <div className="min-w-0 text-xs">
                  <div className="text-zinc-100 font-medium">Video detected</div>
                  <div className="font-mono text-[10px] text-zinc-500 truncate">{ytId}</div>
                </div>
              </div>
            )}

            <div className="rounded-lg border border-white/[0.07] bg-[#121215] p-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-zinc-500 block mb-1">Start (MM:SS)</label>
                  <input
                    type="text"
                    value={startStr}
                    onChange={(e) => setStartStr(e.target.value)}
                    className="w-full rounded-md bg-[#18181c] border border-white/[0.09] px-2.5 py-1.5 text-xs font-mono text-zinc-100"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-zinc-500 block mb-1">End (MM:SS)</label>
                  <input
                    type="text"
                    value={endStr}
                    onChange={(e) => setEndStr(e.target.value)}
                    className="w-full rounded-md bg-[#18181c] border border-white/[0.09] px-2.5 py-1.5 text-xs font-mono text-zinc-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1">
                {FPS_OPTIONS.map((opt) => (
                  <button
                    key={opt.fps}
                    type="button"
                    onClick={() => setFps(opt.fps)}
                    title={opt.hint}
                    className={`py-1 rounded-md text-[10px] font-mono font-medium border transition cursor-pointer ${
                      fps === opt.fps
                        ? 'bg-white text-zinc-950 border-white'
                        : 'bg-[#18181c] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between text-[11px] text-zinc-400 pt-1 border-t border-white/[0.06]">
                <span className="flex items-center gap-1.5">
                  {tokenEstimate.level === 'high' && <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                  Est. <span className="font-mono text-zinc-200">~{tokenEstimate.estTokens.toLocaleString()}</span> tokens ({tokenEstimate.duration}s)
                </span>
                <span
                  className={`font-mono text-[10px] ${
                    tokenEstimate.level === 'high' ? 'text-amber-400' : 'text-zinc-500'
                  }`}
                >
                  {tokenEstimate.level === 'low' ? 'Light' : tokenEstimate.level === 'medium' ? 'Medium' : 'Trim clip'}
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
                  <div key={idx} className="relative rounded-lg overflow-hidden border border-white/[0.1]">
                    <img src={src} alt={`Reference ${idx + 1}`} className="w-full h-24 object-cover" />
                    <button
                      type="button"
                      onClick={() => setScreenshots((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-1 right-1 p-1 rounded-full bg-black/80 text-zinc-200 hover:text-white cursor-pointer"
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
                className="w-full rounded-lg border border-dashed border-white/[0.15] hover:border-white/35 bg-[#121215] py-5 flex flex-col items-center justify-center gap-1 text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span className="text-xs font-medium">Upload screenshots ({screenshots.length}/4)</span>
                <span className="text-[10px] text-zinc-500">Works with Gemini and Claude</span>
              </button>
            )}
          </div>
        )}

        {/* Analysis Mode */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setAnalysisMode('style_inspired')}
            className={`text-left p-2.5 rounded-lg border transition cursor-pointer ${
              analysisMode === 'style_inspired'
                ? 'bg-[#18181c] border-white/25 text-white'
                : 'bg-[#121215] border-white/[0.07] text-zinc-400'
            }`}
          >
            <div className="text-xs font-medium">Style adaptation</div>
            <div className="text-[10px] text-zinc-500 mt-0.5">Angled tours &amp; inspiration</div>
          </button>
          <button
            type="button"
            onClick={() => setAnalysisMode('exact_overhead')}
            className={`text-left p-2.5 rounded-lg border transition cursor-pointer ${
              analysisMode === 'exact_overhead'
                ? 'bg-[#18181c] border-white/25 text-white'
                : 'bg-[#121215] border-white/[0.07] text-zinc-400'
            }`}
          >
            <div className="text-xs font-medium">Overhead trace</div>
            <div className="text-[10px] text-zinc-500 mt-0.5">Top-down grid shots</div>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] text-zinc-500 block mb-1">Creator credit</label>
            <input
              type="text"
              value={creatorName}
              onChange={(e) => setCreatorName(e.target.value)}
              placeholder="@creator"
              className="w-full rounded-lg bg-[#141417] border border-white/[0.09] px-2.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-500"
            />
          </div>
          <div>
            <label className="text-[10px] text-zinc-500 block mb-1">Target tier</label>
            <select
              value={tier}
              onChange={(e) => setTier(e.target.value as ProgressionTier)}
              className="w-full rounded-lg bg-[#141417] border border-white/[0.09] px-2.5 py-1.5 text-xs text-zinc-100"
            >
              {PETIT_PLANET_PACK.tiers.map((t) => (
                <option key={t.id} value={t.id} className="bg-[#111113]">
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="text-[10px] text-zinc-500 block mb-1">Optional focus or twist</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Focus on the tiered waterfall entrance"
            className="w-full rounded-lg bg-[#141417] border border-white/[0.09] px-2.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-500"
          />
        </div>

        <button
          type="button"
          disabled={!canSubmit}
          onClick={handleRunReverseEngineer}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-white hover:bg-zinc-200 text-zinc-950 disabled:opacity-40 transition cursor-pointer"
        >
          {loading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Analyzing reference...
            </>
          ) : (
            <>
              <Wand2 className="w-3.5 h-3.5" />
              Convert to blueprint
            </>
          )}
        </button>

        {statusMsg && (
          <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/25 p-2.5 text-xs text-emerald-200">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-lg bg-rose-500/10 border border-rose-500/25 p-2.5 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Extracted Attribution & Techniques */}
      {currentPlan.creatorAttribution && (
        <div className="rounded-lg border border-white/[0.09] bg-[#121215] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono text-zinc-500">
                {currentPlan.creatorAttribution.clipWindow}
              </div>
              <h4 className="text-xs font-semibold text-zinc-100">
                Inspired by {currentPlan.creatorAttribution.creatorName}
              </h4>
            </div>
            {currentPlan.creatorAttribution.sourceUrl && (
              <a
                href={currentPlan.creatorAttribution.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 text-[11px] font-medium text-zinc-300 hover:text-white"
              >
                Source <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
          <div className="space-y-2 pt-2 border-t border-white/[0.06]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
                <Lightbulb className="w-3.5 h-3.5 text-zinc-400" />
                Extracted techniques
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
                className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-white/[0.08] hover:bg-white/[0.14] text-zinc-100 cursor-pointer"
              >
                <BookmarkPlus className="w-3 h-3" /> Save all
              </button>
            </div>
            <ul className="space-y-1.5 text-xs text-zinc-400">
              {currentPlan.creatorAttribution.reverseEngineeredTricks.map((trick, idx) => {
                const isSaved = savedTrickIndices.has(idx);
                return (
                  <li key={idx} className="flex items-start justify-between gap-2">
                    <span className="leading-relaxed">— {trick}</span>
                    <button
                      type="button"
                      disabled={isSaved}
                      onClick={() => {
                        onSaveTrickToLibrary(trick, currentPlan.creatorAttribution?.creatorName);
                        setSavedTrickIndices((prev) => new Set(prev).add(idx));
                      }}
                      className={`shrink-0 flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium border cursor-pointer ${
                        isSaved
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                          : 'bg-[#18181c] hover:bg-[#222227] border-white/[0.09] text-zinc-200'
                      }`}
                    >
                      {isSaved ? <Check className="w-3 h-3" /> : <BookmarkPlus className="w-3 h-3" />}
                      {isSaved ? 'Saved' : 'Save'}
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
