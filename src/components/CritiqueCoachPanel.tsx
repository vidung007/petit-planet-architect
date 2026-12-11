import React, { useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Loader2,
  ScanEye,
  Target,
  Upload,
} from 'lucide-react';
import type { AISettings, BlueprintPlan, CritiqueReport } from '../types/blueprint';

interface CritiqueCoachPanelProps {
  plan: BlueprintPlan;
  settings: AISettings;
}

const SAMPLE_COACH_REPORT: CritiqueReport = {
  provider: 'Offline Architect Coach Demo (calibrated from your PC screenshots)',
  overallScore: 76,
  summary:
    'Strong cozy foundation around the glowing Luca Arbor Plaza with lovely winter lighting, but two residential chunks are sitting at 83–86% Area Load and the leaf path runs in a rigid 90° L-angle.',
  heuristicScores: [
    { name: 'Organic Flow', score: 62, note: 'Leaf stepping trail runs straight along the plaza edge with a sharp 90° bend.' },
    { name: 'Vertical Layering', score: 70, note: 'Good pine/blossom silhouettes near the river; center-east stays flat.' },
    { name: 'Focal Point', score: 85, note: 'Luca Arbor and warm cottage glow anchor the sightline clearly.' },
    { name: 'Area Load Balance', score: 58, note: 'House chunks hit 8,333.33 & 8,582.18/10,000 while the plaza chunk is mostly green.' },
    { name: 'Lighting & Decals', score: 86, note: 'Campfire and snow contrast feel warm and inviting.' },
  ],
  strengths: [
    'Great warm-vs-cool contrast between the glowing blue Luca Arbor, snowy turf, and warm cottage/campfire light.',
    'Placing the sofa, outdoor stove, and potted plant directly on the concrete plaza rim maximizes usable turf.',
  ],
  zeroTeardownFixes: [
    {
      title: 'Relieve the 85.8% Orange Chunk Without Moving Houses',
      priority: 'high',
      instruction:
        'Use Planet Maker Multi-Select to move your 3×3 crop bed and 2 fruit trees across the glowing chunk seam into the green SW plaza quadrant so crops never stall at 10,000 load.',
      ruleRef: 'Chunk-Aware Area Load Balancing',
    },
    {
      title: 'Break Up the 90° Leaf Path Corner',
      priority: 'medium',
      instruction:
        'Open Path Mode [2], lay a 1-tile Rustic Dirt base under the trail with Brush [1], press [3] Refine Edges (Scissors) on the mailbox corner to curve it diagonally, and drop 1 Warm Paper & Stone Lantern at the bend.',
      ruleRef: 'Organic Flow',
    },
    {
      title: 'Add a 3-Piece Staggered Foliage Pocket by the Wildflowers',
      priority: 'polish',
      instruction:
        'Frame the wildflower patch near the plaza edge with 1 Pink Blossom Tree + 2 low shrubs/potted ferns (Rule of Odds) to soften the straight concrete curb.',
      ruleRef: 'Rule of Odds & Height Layering',
    },
  ],
  nextBestAction:
    'Move the 3×3 crop plot across the chunk seam into the green SW plaza chunk—takes 20 seconds and frees ~450+ load immediately.',
};

export const CritiqueCoachPanel: React.FC<CritiqueCoachPanelProps> = ({
  plan,
  settings,
}) => {
  const [shotUrl, setShotUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [report, setReport] = useState<CritiqueReport | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setShotUrl(String(reader.result));
      setErrorMsg(null);
    };
    reader.readAsDataURL(file);
  };

  const handleRunLiveCritique = async () => {
    if (!shotUrl) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const resp = await fetch('/api/ai/critique', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          screenshotDataUrl: shotUrl,
          planTitle: plan.title,
          tier: plan.progressionTier,
          preferredProvider: settings.preferredProvider,
          geminiApiKey: settings.geminiApiKey,
          claudeApiKey: settings.claudeApiKey,
          geminiModel: settings.geminiModel,
          geminiThinkingLevel: settings.geminiThinkingLevel,
          claudeModel: settings.claudeModel,
        }),
      });
      const data = (await resp.json()) as { report?: CritiqueReport; error?: string };
      if (!resp.ok || !data.report) {
        throw new Error(data.error || 'Critique failed.');
      }
      setReport(data.report);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-white/[0.08] bg-[#121215] p-3.5 space-y-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-100">
            <Camera className="w-3.5 h-3.5 text-zinc-400" />
            Screenshot critique
          </div>
          <p className="text-[11px] text-zinc-500 mt-1 leading-relaxed">
            Upload a Planet Maker or UI-free preview shot after any session for zero-teardown adjustments scored against pro builder rules.
          </p>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          onChange={handleUpload}
          className="hidden"
        />

        {shotUrl ? (
          <div className="rounded-lg overflow-hidden border border-white/[0.1] relative bg-[#09090b]">
            <img src={shotUrl} alt="Progress screenshot" className="w-full max-h-48 object-cover" />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="absolute top-2 right-2 text-[11px] font-medium bg-[#111113]/90 hover:bg-[#1f1f24] text-zinc-100 px-2.5 py-1 rounded-md border border-white/[0.12] transition cursor-pointer"
            >
              Change shot
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="w-full rounded-lg border border-dashed border-white/[0.14] hover:border-white/30 bg-[#0e0e11] py-6 flex flex-col items-center justify-center gap-1.5 text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span className="text-xs font-medium">Upload progress screenshot</span>
            <span className="text-[10px] text-zinc-500">PC 16:9 or mobile screenshots supported</span>
          </button>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!shotUrl || loading}
            onClick={handleRunLiveCritique}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white hover:bg-zinc-200 text-zinc-950 disabled:opacity-40 transition cursor-pointer"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ScanEye className="w-3.5 h-3.5" />}
            Analyze screenshot
          </button>
          <button
            type="button"
            onClick={() => {
              setReport(SAMPLE_COACH_REPORT);
              setErrorMsg(null);
            }}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#161619] hover:bg-[#1f1f24] text-zinc-200 border border-white/[0.08] transition cursor-pointer"
          >
            Sample critique
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-2.5 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Critique Output */}
      {report && (
        <div className="space-y-3">
          <div className="rounded-lg border border-white/[0.1] bg-[#121215] p-3.5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="min-w-0">
                <div className="text-[10px] font-mono text-zinc-500 truncate">
                  {report.provider}
                </div>
                <h4 className="text-xs font-semibold text-zinc-100 mt-0.5">Critique report</h4>
              </div>
              <div className="font-mono tabular-nums text-xl font-semibold text-white shrink-0">
                {report.overallScore}
                <span className="text-xs text-zinc-500">/100</span>
              </div>
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed">{report.summary}</p>

            {/* Next Best Action */}
            {report.nextBestAction && (
              <div className="mt-3 rounded-md bg-[#161619] border border-white/[0.08] p-2.5 flex items-start gap-2 text-xs text-zinc-200">
                <Target className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-medium text-white">Next 2-minute win: </span>
                  <span className="text-zinc-300">{report.nextBestAction}</span>
                </div>
              </div>
            )}
          </div>

          {/* Pro Heuristic Scorecard */}
          <div className="rounded-lg border border-white/[0.08] bg-[#121215] p-3.5 space-y-2.5">
            <h4 className="text-xs font-medium text-zinc-200">
              Design-rule scorecard
            </h4>
            {report.heuristicScores.map((h) => (
              <div key={h.name} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-200">{h.name}</span>
                  <span className="font-mono tabular-nums text-zinc-300">{h.score}/100</span>
                </div>
                <div className="w-full h-1 rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className={`h-full ${
                      h.score >= 80
                        ? 'bg-emerald-400'
                        : h.score >= 65
                          ? 'bg-zinc-200'
                          : 'bg-amber-400'
                    }`}
                    style={{ width: `${h.score}%` }}
                  />
                </div>
                <div className="text-[11px] text-zinc-500">{h.note}</div>
              </div>
            ))}
          </div>

          {/* Zero-Teardown Fixes */}
          <div className="rounded-lg border border-white/[0.08] bg-[#121215] p-3.5 space-y-2">
            <h4 className="text-xs font-medium text-zinc-200">
              Zero-teardown fixes
            </h4>
            {report.zeroTeardownFixes.map((fix, i) => (
              <div
                key={i}
                className="rounded-md border border-white/[0.06] bg-[#161619] p-2.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-100">{fix.title}</span>
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-mono text-zinc-400 shrink-0">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        fix.priority === 'high'
                          ? 'bg-rose-400'
                          : fix.priority === 'medium'
                            ? 'bg-amber-400'
                            : 'bg-zinc-500'
                      }`}
                    />
                    {fix.priority}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">{fix.instruction}</p>
                <div className="text-[10px] text-zinc-500 font-mono">Rule: {fix.ruleRef}</div>
              </div>
            ))}
          </div>

          {/* Strengths */}
          {report.strengths.length > 0 && (
            <div className="rounded-lg border border-white/[0.08] bg-[#121215] p-3.5 space-y-1.5">
              <h4 className="text-xs font-medium text-zinc-200">
                What’s working well
              </h4>
              {report.strengths.map((s, idx) => (
                <div key={idx} className="flex items-start gap-2 text-xs text-zinc-300">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{s}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
