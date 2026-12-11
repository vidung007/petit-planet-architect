import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Gauge,
  Globe,
  Home,
  Info,
  Link2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { PlanetWideReport } from '../engine/planetAggregator';
import type { ValidationReport } from '../types/blueprint';

interface LoadAndValidatorPanelProps {
  validation: ValidationReport;
  safeLoadTarget: number;
  planetReport: PlanetWideReport;
  initialScope?: 'district' | 'planet';
  onJumpToPlan: (planId: string) => void;
}

export const LoadAndValidatorPanel: React.FC<LoadAndValidatorPanelProps> = ({
  validation,
  safeLoadTarget,
  planetReport,
  initialScope = 'district',
  onJumpToPlan,
}) => {
  const [scope, setScope] = useState<'district' | 'planet'>(initialScope);
  const errorCount = validation.issues.filter((i) => i.severity === 'error').length;
  const warningCount = validation.issues.filter((i) => i.severity === 'warning').length;

  return (
    <div className="space-y-4">
      {/* Scope Switch: This District vs Entire Planet Audit */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-900/90 p-1 border border-slate-800">
        <button
          type="button"
          onClick={() => setScope('district')}
          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
            scope === 'district'
              ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Gauge className="w-3.5 h-3.5" />
          This District
        </button>
        <button
          type="button"
          onClick={() => setScope('planet')}
          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
            scope === 'planet'
              ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/45'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          Planet Audit ({planetReport.planetScore})
        </button>
      </div>

      {scope === 'planet' ? (
        <div className="space-y-4">
          {/* Planet-Wide Health & Neighbor Tally */}
          <div
            className={`rounded-xl border p-3.5 ${
              !planetReport.hasPlanetErrors
                ? 'bg-emerald-950/35 border-emerald-500/40'
                : 'bg-red-950/35 border-red-500/40'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {!planetReport.hasPlanetErrors ? (
                  <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                ) : (
                  <ShieldAlert className="w-5 h-5 text-red-400 shrink-0" />
                )}
                <div>
                  <div className="text-sm font-bold text-slate-100">
                    {!planetReport.hasPlanetErrors
                      ? 'Full Planet Passes All Global Caps'
                      : 'Planet-Wide Conflict Detected'}
                  </div>
                  <div className="text-xs text-slate-400">
                    {planetReport.builtCount}/{planetReport.totalDistricts} districts built · Total Load{' '}
                    <span className="font-mono text-slate-200">
                      {planetReport.totalAreaLoad.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="font-mono text-xl font-extrabold text-sky-300">
                  {planetReport.planetScore}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Planet
                </div>
              </div>
            </div>
          </div>

          {/* Neighbor Tally + Unique 1-Per-Planet Landmarks */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Home className="w-4 h-4 text-amber-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Neighbors &amp; Unique Landmarks (Whole Planet)
                </h3>
              </div>
              <span
                className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded border ${
                  planetReport.totalNeighborHouses <= planetReport.maxNeighborHouses
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                    : 'bg-red-500/15 text-red-300 border-red-500/40'
                }`}
              >
                Houses: {planetReport.totalNeighborHouses}/{planetReport.maxNeighborHouses}
              </span>
            </div>

            <div className="space-y-1.5">
              {planetReport.uniquenessChecks.map((chk) => (
                <div
                  key={chk.catalogId}
                  className={`rounded-lg border p-2.5 text-xs ${
                    chk.status === 'exceeded'
                      ? 'border-red-500/45 bg-red-950/30 text-red-200'
                      : 'border-slate-800 bg-slate-950/60 text-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">{chk.name}</span>
                    <span
                      className={`font-mono text-[11px] font-bold ${
                        chk.status === 'exceeded' ? 'text-red-300' : 'text-emerald-300'
                      }`}
                    >
                      {chk.actualCount} / {chk.maxAllowed} max
                    </span>
                  </div>
                  {chk.placedInDistricts.length > 0 ? (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {chk.placedInDistricts.map((loc) => (
                        <button
                          key={loc.planId}
                          type="button"
                          onClick={() => onJumpToPlan(loc.planId)}
                          className="text-[10px] px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 cursor-pointer"
                        >
                          {loc.districtName} ({loc.count}×)
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="text-[10px] text-slate-500 mt-0.5">Not placed yet</div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Cross-District Road & Border Seam Checker */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-2.5">
            <div className="flex items-center gap-1.5">
              <Link2 className="w-4 h-4 text-sky-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                Cross-District Border &amp; Road Seam Check
              </h3>
            </div>
            {planetReport.seamChecks.length === 0 ? (
              <p className="text-xs text-slate-400">
                No touching built districts share a direct chunk border yet—build adjacent districts on the 1:1 map to inspect shared road seams!
              </p>
            ) : (
              <div className="space-y-2">
                {planetReport.seamChecks.map((seam) => (
                  <div
                    key={seam.id}
                    className={`rounded-lg border p-2.5 text-xs ${
                      seam.status === 'aligned'
                        ? 'border-emerald-500/35 bg-emerald-950/20 text-emerald-100'
                        : 'border-amber-500/40 bg-amber-950/25 text-amber-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">
                        {seam.districtA} ↔ {seam.districtB}
                      </span>
                      <span
                        className={`text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded ${
                          seam.status === 'aligned'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {seam.status === 'aligned' ? 'Aligned' : 'Connect Seam'}
                      </span>
                    </div>
                    <p className="text-[11px] opacity-90 mt-1">{seam.summary}</p>
                    <p className="text-[11px] opacity-80 mt-0.5">Tip: {seam.suggestion}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Built Districts Scorecard */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
              District Scorecards ({planetReport.builtCount}/{planetReport.totalDistricts})
            </h3>
            <div className="space-y-1.5">
              {planetReport.builtSummaries.map((s) => (
                <button
                  key={s.plan.id}
                  type="button"
                  onClick={() => onJumpToPlan(s.plan.id)}
                  className="w-full text-left rounded-lg border border-slate-800 hover:border-sky-400/50 bg-slate-950/60 px-3 py-2 flex items-center justify-between gap-2 transition cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-100 truncate">
                      {s.district.name}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {s.district.region.label} · {s.neighborCount} house(s) ·{' '}
                      {s.validation.totalLoadAcrossChunks.toFixed(0)} load
                    </div>
                  </div>
                  <span
                    className={`font-mono text-xs font-extrabold px-2 py-0.5 rounded border shrink-0 ${
                      s.validation.valid
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                        : 'bg-red-500/15 text-red-300 border-red-500/40'
                    }`}
                  >
                    {s.validation.score}/100
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Overall Buildability Banner */}
          <div
            className={`rounded-xl border p-3.5 ${
              validation.valid
                ? 'bg-emerald-950/35 border-emerald-500/40'
                : 'bg-red-950/35 border-red-500/40'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {validation.valid ? (
                  <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                ) : (
                  <ShieldAlert className="w-5 h-5 text-red-400 shrink-0" />
                )}
                <div>
                  <div className="text-sm font-bold text-slate-100">
                    {validation.valid
                      ? '100% Buildable — Passes All Game Rules'
                      : `${errorCount} Buildability Error${errorCount > 1 ? 's' : ''} Detected`}
                  </div>
                  <div className="text-xs text-slate-400">
                    {warningCount > 0 ? `${warningCount} warning(s) · ` : ''}
                    Effective straddled capacity:{' '}
                    <span className="font-mono text-slate-200">
                      {validation.totalLoadAcrossChunks.toFixed(2)} /{' '}
                      {validation.effectiveCombinedCap.toLocaleString()}
                    </span>{' '}
                    across {validation.chunks.length} chunks
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="font-mono text-xl font-extrabold text-sky-300">
                  {validation.score}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Score
                </div>
              </div>
            </div>
          </div>

          {/* Per-Chunk Area Load Meters (Matches Planet Maker's 10,000 cap!) */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5">
                <Gauge className="w-4 h-4 text-sky-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Per-Chunk Area Load (Cap: 10,000.00)
                </h3>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                Target ≤ {safeLoadTarget.toLocaleString()}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {validation.chunks.map((chunk) => {
                const barColor =
                  chunk.status === 'exceeded'
                    ? 'bg-red-500'
                    : chunk.status === 'warning'
                      ? 'bg-orange-400'
                      : 'bg-emerald-400';
                const badgeCls =
                  chunk.status === 'exceeded'
                    ? 'text-red-300 bg-red-500/15 border-red-500/40'
                    : chunk.status === 'warning'
                      ? 'text-orange-300 bg-orange-500/15 border-orange-500/40'
                      : 'text-emerald-300 bg-emerald-500/15 border-emerald-500/40';

                return (
                  <div
                    key={chunk.chunkId}
                    className="rounded-xl border border-slate-800/90 bg-slate-950/60 p-3"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="font-mono text-xs font-bold text-slate-100">
                        {chunk.chunkId}
                      </span>
                      <span
                        className={`font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md border ${badgeCls}`}
                      >
                        {chunk.usedLoad.toFixed(2)} / {chunk.cap}
                      </span>
                    </div>

                    <div className="relative w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full ${barColor} transition-all duration-300`}
                        style={{ width: `${Math.min(100, chunk.percent)}%` }}
                      />
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-slate-200/50"
                        style={{ left: `${(safeLoadTarget / chunk.cap) * 100}%` }}
                        title={`Safe target: ${safeLoadTarget}`}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1.5">
                      <span>{chunk.objectCount} placed items</span>
                      <span className="font-mono">{chunk.percent.toFixed(1)}%</span>
                    </div>

                    {chunk.topContributors.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-slate-800/80 space-y-1">
                        {chunk.topContributors.slice(0, 3).map((item) => (
                          <div
                            key={item.name}
                            className="flex items-center justify-between text-[11px] text-slate-400"
                          >
                            <span className="truncate pr-2">
                              {item.count > 1 ? `${item.count}× ` : ''}
                              {item.name}
                            </span>
                            <span className="font-mono text-slate-300 shrink-0">
                              {item.load.toFixed(1)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Deterministic Validator Findings */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-2.5">
              Deterministic Rule Checks
            </h3>
            {validation.issues.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-lg p-3">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Zero rule violations—Area Load chunks, progression unlocks, Layer 1–9 highland geometry (4-side recession every 3 layers), bridges, ramps, waterfalls, and footprints all passed!
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                {validation.issues.map((iss) => {
                  const style =
                    iss.severity === 'error'
                      ? 'border-red-500/40 bg-red-950/30 text-red-200'
                      : iss.severity === 'warning'
                        ? 'border-orange-500/40 bg-orange-950/30 text-orange-200'
                        : 'border-sky-500/30 bg-sky-950/25 text-sky-200';
                  const Icon =
                    iss.severity === 'error'
                      ? ShieldAlert
                      : iss.severity === 'warning'
                        ? AlertTriangle
                        : Info;

                  return (
                    <div key={iss.id} className={`rounded-lg border p-2.5 text-xs ${style}`}>
                      <div className="flex items-start gap-2">
                        <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                        <div className="flex-1">
                          <div className="font-semibold leading-snug">{iss.message}</div>
                          <div className="opacity-85 mt-1 leading-relaxed">
                            Fix: {iss.suggestion}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
