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
      <div className="grid grid-cols-2 gap-0.5 rounded-lg bg-[#161619] p-0.5 border border-white/[0.07]">
        <button
          type="button"
          onClick={() => setScope('district')}
          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
            scope === 'district'
              ? 'bg-[#26262b] text-white shadow-sm'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Gauge className="w-3.5 h-3.5" />
          This district
        </button>
        <button
          type="button"
          onClick={() => setScope('planet')}
          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
            scope === 'planet'
              ? 'bg-[#26262b] text-white shadow-sm'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          Planet audit ({planetReport.planetScore})
        </button>
      </div>

      {scope === 'planet' ? (
        <div className="space-y-4">
          {/* Planet-Wide Health & Neighbor Tally */}
          <div className="rounded-lg border border-white/[0.08] bg-[#121215] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {!planetReport.hasPlanetErrors ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-100">
                    {!planetReport.hasPlanetErrors
                      ? 'Planet passes all global caps'
                      : 'Planet-wide conflict detected'}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    {planetReport.builtCount}/{planetReport.totalDistricts} built · Total load{' '}
                    <span className="font-mono tabular-nums text-zinc-300">
                      {planetReport.totalAreaLoad.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono tabular-nums text-lg font-semibold text-white">
                  {planetReport.planetScore}
                </div>
                <div className="text-[10px] text-zinc-500">score</div>
              </div>
            </div>
          </div>

          {/* Neighbor Tally + Unique 1-Per-Planet Landmarks */}
          <div className="rounded-lg border border-white/[0.08] bg-[#121215] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Home className="w-3.5 h-3.5 text-zinc-400" />
                <h3 className="text-xs font-medium text-zinc-200">
                  Neighbors &amp; unique landmarks
                </h3>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 font-mono tabular-nums text-[11px] px-2 py-0.5 rounded-md border ${
                  planetReport.totalNeighborHouses <= planetReport.maxNeighborHouses
                    ? 'bg-white/[0.04] text-zinc-200 border-white/[0.08]'
                    : 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    planetReport.totalNeighborHouses <= planetReport.maxNeighborHouses
                      ? 'bg-emerald-400'
                      : 'bg-rose-400'
                  }`}
                />
                {planetReport.totalNeighborHouses}/{planetReport.maxNeighborHouses} houses
              </span>
            </div>

            <div className="space-y-1.5">
              {planetReport.uniquenessChecks.map((chk) => (
                <div
                  key={chk.catalogId}
                  className={`rounded-md border p-2.5 text-xs ${
                    chk.status === 'exceeded'
                      ? 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                      : 'border-white/[0.06] bg-[#161619] text-zinc-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{chk.name}</span>
                    <span
                      className={`font-mono tabular-nums text-[11px] ${
                        chk.status === 'exceeded' ? 'text-rose-300' : 'text-zinc-400'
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
                          className="text-[10px] px-2 py-0.5 rounded bg-[#121215] hover:bg-[#26262b] text-zinc-300 hover:text-white border border-white/[0.08] transition cursor-pointer"
                        >
                          {loc.districtName} ({loc.count}×)
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="text-[10px] text-zinc-500 mt-0.5">Not placed yet</div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Cross-District Road & Border Seam Checker */}
          <div className="rounded-lg border border-white/[0.08] bg-[#121215] p-3.5 space-y-2.5">
            <div className="flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-zinc-400" />
              <h3 className="text-xs font-medium text-zinc-200">
                Cross-district road seams
              </h3>
            </div>
            {planetReport.seamChecks.length === 0 ? (
              <p className="text-xs text-zinc-500 leading-relaxed">
                No touching built districts share a direct chunk border yet. Build adjacent districts on the Atlas to inspect shared seams.
              </p>
            ) : (
              <div className="space-y-2">
                {planetReport.seamChecks.map((seam) => (
                  <div
                    key={seam.id}
                    className={`rounded-md border p-2.5 text-xs ${
                      seam.status === 'aligned'
                        ? 'border-white/[0.07] bg-[#161619] text-zinc-200'
                        : 'border-amber-500/25 bg-amber-500/10 text-amber-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">
                        {seam.districtA} ↔ {seam.districtB}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-mono text-zinc-300">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            seam.status === 'aligned' ? 'bg-emerald-400' : 'bg-amber-400'
                          }`}
                        />
                        {seam.status === 'aligned' ? 'Aligned' : 'Connect seam'}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-1">{seam.summary}</p>
                    <p className="text-[11px] text-zinc-500 mt-0.5">Tip: {seam.suggestion}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Built Districts Scorecard */}
          <div className="rounded-lg border border-white/[0.08] bg-[#121215] p-3.5 space-y-2">
            <h3 className="text-xs font-medium text-zinc-200">
              District scorecards ({planetReport.builtCount}/{planetReport.totalDistricts})
            </h3>
            <div className="space-y-1.5">
              {planetReport.builtSummaries.map((s) => (
                <button
                  key={s.plan.id}
                  type="button"
                  onClick={() => onJumpToPlan(s.plan.id)}
                  className="w-full text-left rounded-md border border-white/[0.06] hover:border-white/[0.16] bg-[#161619] px-3 py-2 flex items-center justify-between gap-2 transition cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-zinc-100 truncate">
                      {s.district.name}
                    </div>
                    <div className="text-[10px] font-mono tabular-nums text-zinc-500">
                      {s.district.region.label} · {s.neighborCount} house(s) ·{' '}
                      {s.validation.totalLoadAcrossChunks.toFixed(0)} load
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-xs text-zinc-200 shrink-0">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        s.validation.valid ? 'bg-emerald-400' : 'bg-rose-400'
                      }`}
                    />
                    {s.validation.score}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Overall Buildability Banner */}
          <div className="rounded-lg border border-white/[0.08] bg-[#121215] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {validation.valid ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-100">
                    {validation.valid
                      ? 'Buildable — passes all game rules'
                      : `${errorCount} buildability error${errorCount > 1 ? 's' : ''} detected`}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    {warningCount > 0 ? `${warningCount} warning(s) · ` : ''}
                    Load:{' '}
                    <span className="font-mono tabular-nums text-zinc-300">
                      {validation.totalLoadAcrossChunks.toFixed(1)} /{' '}
                      {validation.effectiveCombinedCap.toLocaleString()}
                    </span>{' '}
                    ({validation.chunks.length} chunks)
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono tabular-nums text-lg font-semibold text-white">
                  {validation.score}
                </div>
                <div className="text-[10px] text-zinc-500">score</div>
              </div>
            </div>
          </div>

          {/* Per-Chunk Area Load Meters (Matches Planet Maker's 10,000 cap!) */}
          <div className="rounded-lg border border-white/[0.08] bg-[#121215] p-3.5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-zinc-400" />
                <h3 className="text-xs font-medium text-zinc-200">
                  Per-chunk Area Load
                </h3>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-zinc-500">
                Target ≤ {safeLoadTarget.toLocaleString()}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {validation.chunks.map((chunk) => {
                const barColor =
                  chunk.status === 'exceeded'
                    ? 'bg-rose-400'
                    : chunk.status === 'warning'
                      ? 'bg-amber-400'
                      : 'bg-emerald-400';
                const dotColor =
                  chunk.status === 'exceeded'
                    ? 'bg-rose-400'
                    : chunk.status === 'warning'
                      ? 'bg-amber-400'
                      : 'bg-emerald-400';

                return (
                  <div
                    key={chunk.chunkId}
                    className="rounded-md border border-white/[0.06] bg-[#161619] p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-zinc-100">
                        <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                        {chunk.chunkId}
                      </span>
                      <span className="font-mono tabular-nums text-[10px] text-zinc-400">
                        {chunk.usedLoad.toFixed(0)} / {chunk.cap}
                      </span>
                    </div>

                    <div className="relative w-full h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                      <div
                        className={`h-full ${barColor} transition-all duration-300`}
                        style={{ width: `${Math.min(100, chunk.percent)}%` }}
                      />
                      <div
                        className="absolute top-0 bottom-0 w-px bg-white/50"
                        style={{ left: `${(safeLoadTarget / chunk.cap) * 100}%` }}
                        title={`Safe target: ${safeLoadTarget}`}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-zinc-500 mt-1.5">
                      <span>{chunk.objectCount} items</span>
                      <span className="font-mono tabular-nums">{chunk.percent.toFixed(1)}%</span>
                    </div>

                    {chunk.topContributors.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-white/[0.06] space-y-1">
                        {chunk.topContributors.slice(0, 3).map((item) => (
                          <div
                            key={item.name}
                            className="flex items-center justify-between text-[10px] text-zinc-400"
                          >
                            <span className="truncate pr-2">
                              {item.count > 1 ? `${item.count}× ` : ''}
                              {item.name}
                            </span>
                            <span className="font-mono tabular-nums text-zinc-300 shrink-0">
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
          <div className="rounded-lg border border-white/[0.08] bg-[#121215] p-3.5">
            <h3 className="text-xs font-medium text-zinc-200 mb-2.5">
              Rule checks
            </h3>
            {validation.issues.length === 0 ? (
              <div className="flex items-start gap-2 text-xs text-zinc-300 bg-white/[0.03] border border-white/[0.07] rounded-md p-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">
                  Zero violations—Area Load chunks, progression unlocks, Layer 1–9 highland recession, bridges, ramps, waterfalls, and footprints all passed.
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                {validation.issues.map((iss) => {
                  const style =
                    iss.severity === 'error'
                      ? 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                      : iss.severity === 'warning'
                        ? 'border-amber-500/25 bg-amber-500/10 text-amber-100'
                        : 'border-white/[0.08] bg-[#161619] text-zinc-200';
                  const iconColor =
                    iss.severity === 'error'
                      ? 'text-rose-400'
                      : iss.severity === 'warning'
                        ? 'text-amber-400'
                        : 'text-zinc-400';
                  const Icon =
                    iss.severity === 'error'
                      ? ShieldAlert
                      : iss.severity === 'warning'
                        ? AlertTriangle
                        : Info;

                  return (
                    <div key={iss.id} className={`rounded-md border p-2.5 text-xs ${style}`}>
                      <div className="flex items-start gap-2">
                        <Icon className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${iconColor}`} />
                        <div className="flex-1">
                          <div className="font-medium leading-snug">{iss.message}</div>
                          <div className="text-[11px] opacity-80 mt-1 leading-relaxed">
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
