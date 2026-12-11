import React, { useState } from 'react';
import {
  CheckCircle2,
  Home,
  Loader2,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Umbrella,
  Wand2,
} from 'lucide-react';
import type { PlanetWideReport } from '../engine/planetAggregator';
import { isWorldBeachChunk } from '../engine/validator';
import type {
  BlueprintPlan,
  PlanetDistrict,
  PlanetMasterPlan,
} from '../types/blueprint';
import type { SeasonTheme } from './ObjectSprites2D';

interface PlanetCanvas1to1Props {
  masterPlan: PlanetMasterPlan;
  plans: BlueprintPlan[];
  planetReport: PlanetWideReport;
  activePlanId: string;
  season: SeasonTheme;
  generatingDistrictId: string | null;
  batchProgress: { current: number; total: number; label: string } | null;
  onOpenDistrictBlueprint: (district: PlanetDistrict) => void;
  onGenerateDistrict: (district: PlanetDistrict) => void;
  onGenerateAllRemaining: () => void;
  onOpenPlanetAudit: () => void;
}

const COLS = 10;
const ROWS = 9; // Row 0 = 0.5 height (8 tiles), Rows 1..8 = 1.0 height (16 tiles)
const CELL_W = 68;
const CELL_H = 64;
const HALF_H = 32;
const PAD_X = 56;
const PAD_Y = 48;

function rowY(cy: number): number {
  if (cy === 0) return PAD_Y;
  return PAD_Y + HALF_H + (cy - 1) * CELL_H;
}

function rowH(cy: number): number {
  return cy === 0 ? HALF_H : CELL_H;
}

function regionRectPx(d: PlanetDistrict) {
  const x = PAD_X + d.region.startChunkX * CELL_W;
  const y = rowY(d.region.startChunkY);
  const w = d.region.chunksW * CELL_W;
  let h = 0;
  for (let r = d.region.startChunkY; r < d.region.startChunkY + d.region.chunksH; r++) {
    h += rowH(r);
  }
  return { x, y, w, h };
}

export const PlanetCanvas1to1: React.FC<PlanetCanvas1to1Props> = ({
  masterPlan,
  plans,
  planetReport,
  activePlanId,
  season,
  generatingDistrictId,
  batchProgress,
  onOpenDistrictBlueprint,
  onGenerateDistrict,
  onGenerateAllRemaining,
  onOpenPlanetAudit,
}) => {
  const [hoveredDistrictId, setHoveredDistrictId] = useState<string | null>(null);
  const [hoveredChunk, setHoveredChunk] = useState<{ cx: number; cy: number } | null>(null);

  const isWinter = season === 'winter';
  const islandW = COLS * CELL_W;
  const islandH = HALF_H + (ROWS - 1) * CELL_H;
  const svgW = islandW + PAD_X * 2;
  const svgH = islandH + PAD_Y * 2;

  const builtCount = masterPlan.districts.filter((d) =>
    Boolean(d.blueprintId && plans.some((p) => p.id === d.blueprintId))
  ).length;
  const remainingCount = masterPlan.districts.length - builtCount;

  const hoveredDistrict =
    masterPlan.districts.find((d) => d.id === hoveredDistrictId) ?? null;

  // Scenic dashed connector lines linking every outer district toward the Central Luca Plaza
  const centerDistrict =
    masterPlan.districts.find(
      (d) => d.region.startChunkX <= 4 && d.region.startChunkX + d.region.chunksW >= 5 && d.region.startChunkY <= 4 && d.region.startChunkY + d.region.chunksH >= 5
    ) ?? masterPlan.districts[0];
  const centerBox = centerDistrict ? regionRectPx(centerDistrict) : null;

  return (
    <div className="relative flex flex-col w-full h-full">
      {/* Clean Top Overlay Strip: Master Planet Title + Build All CTA */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-900/85 border-b border-slate-800/80">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs sm:text-sm font-extrabold text-slate-100 truncate">
              {masterPlan.name}
            </span>
            <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 shrink-0">
              {builtCount}/{masterPlan.districts.length} Ready
            </span>
            <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/35 shrink-0 inline-flex items-center gap-1">
              <Home className="w-2.5 h-2.5" />
              {planetReport.totalNeighborHouses}/{planetReport.maxNeighborHouses}
            </span>
            <button
              type="button"
              onClick={onOpenPlanetAudit}
              className={`font-mono text-[10px] px-2 py-0.5 rounded-full border shrink-0 inline-flex items-center gap-1 cursor-pointer transition ${
                planetReport.hasPlanetErrors
                  ? 'bg-red-500/15 text-red-300 border-red-500/40 hover:bg-red-500/25'
                  : 'bg-sky-500/15 text-sky-300 border-sky-400/35 hover:bg-sky-500/25'
              }`}
              title="Open Planet-Wide Uniqueness, Neighbor & Seam Audit"
            >
              {planetReport.hasPlanetErrors ? (
                <ShieldAlert className="w-2.5 h-2.5" />
              ) : (
                <ShieldCheck className="w-2.5 h-2.5" />
              )}
              Audit {planetReport.planetScore}
            </button>
          </div>
          <p className="text-[11px] text-slate-400 truncate mt-0.5">{masterPlan.tagline}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {batchProgress ? (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-sky-500/20 border border-sky-400/50 text-xs font-semibold text-sky-200">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>
                Building {batchProgress.current}/{batchProgress.total}: {batchProgress.label}
              </span>
            </div>
          ) : remainingCount > 0 ? (
            <button
              type="button"
              disabled={Boolean(generatingDistrictId)}
              onClick={onGenerateAllRemaining}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-500 hover:bg-sky-400 text-slate-950 shadow-md shadow-sky-500/20 disabled:opacity-50 transition cursor-pointer"
              title="Automatically generate all remaining districts using your Master Planet prompt—no re-typing!"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Build All Remaining ({remainingCount})
            </button>
          ) : (
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Entire Planet Built
            </span>
          )}
        </div>
      </div>

      {/* Main Hero 1:1 Island Atlas SVG */}
      <div
        className={`relative flex-1 flex items-center justify-center overflow-hidden p-3 ${
          isWinter
            ? 'bg-gradient-to-b from-[#1a4361] via-[#1c4e72] to-[#153a54]'
            : 'bg-gradient-to-b from-[#176e91] via-[#1b80a6] to-[#145f7d]'
        }`}
      >
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full h-full max-h-[600px] max-w-[840px] drop-shadow-2xl select-none"
        >
          <defs>
            <pattern id="oceanRipples" width="44" height="24" patternUnits="userSpaceOnUse">
              <path
                d="M0 12 Q11 7 22 12 T44 12"
                fill="none"
                stroke="rgba(224,242,254,0.14)"
                strokeWidth="1.6"
              />
            </pattern>
            <radialGradient id="centerLucaStar" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.9" />
              <stop offset="60%" stopColor="#0ea5e9" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Calm Ocean Wave Backdrop */}
          <rect x={0} y={0} width={svgW} height={svgH} rx={22} fill="url(#oceanRipples)" />

          {/* Soft Shallow Coastal Foam Glow */}
          <rect
            x={PAD_X - 10}
            y={PAD_Y - 10}
            width={islandW + 20}
            height={islandH + 20}
            rx={28}
            fill="rgba(186, 230, 253, 0.28)"
          />

          {/* Outer Beach Perimeter (Items Only · No Terraforming) */}
          <rect
            x={PAD_X}
            y={PAD_Y}
            width={islandW}
            height={islandH}
            rx={20}
            fill={isWinter ? '#dbe7f2' : '#ecd69b'}
            stroke={isWinter ? '#94a3b8' : '#d2b26b'}
            strokeWidth={2.5}
          />

          {/* Inner Buildable Inland Turf (Full Terraforming — Columns 1..8, Rows 1..7) */}
          <rect
            x={PAD_X + CELL_W}
            y={PAD_Y + HALF_H}
            width={islandW - CELL_W * 2}
            height={islandH - HALF_H - CELL_H}
            rx={12}
            fill={isWinter ? '#ebf4fc' : '#8ec774'}
            stroke={isWinter ? '#b6cce0' : '#73ab5a'}
            strokeWidth={1.8}
          />

          {/* Subtle Clean 10 × 8.5 Chunk Grid (Non-Intrusive Reference) */}
          <g pointerEvents="none">
            {Array.from({ length: COLS - 1 }, (_, i) => {
              const x = PAD_X + (i + 1) * CELL_W;
              return (
                <line
                  key={`vc-${i}`}
                  x1={x}
                  y1={PAD_Y}
                  x2={x}
                  y2={PAD_Y + islandH}
                  stroke="rgba(15,23,42,0.12)"
                  strokeWidth={1}
                  strokeDasharray="4 4"
                />
              );
            })}
            {Array.from({ length: ROWS - 1 }, (_, j) => {
              const y = rowY(j + 1);
              return (
                <line
                  key={`hc-${j}`}
                  x1={PAD_X}
                  y1={y}
                  x2={PAD_X + islandW}
                  y2={y}
                  stroke="rgba(15,23,42,0.12)"
                  strokeWidth={1}
                  strokeDasharray="4 4"
                />
              );
            })}
          </g>

          {/* Subtle Outer Shore Labels */}
          <text
            x={PAD_X + islandW / 2}
            y={PAD_Y + 19}
            textAnchor="middle"
            fontSize="9.5"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
            fill={isWinter ? '#475569' : '#8a6220'}
            opacity={0.75}
            pointerEvents="none"
          >
            NORTH HALF-SHORE (16×8 · ITEMS ONLY)
          </text>
          <text
            x={PAD_X + islandW / 2}
            y={PAD_Y + islandH - 12}
            textAnchor="middle"
            fontSize="9.5"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
            fill={isWinter ? '#475569' : '#8a6220'}
            opacity={0.75}
            pointerEvents="none"
          >
            SOUTH BEACH EDGE (ITEMS ONLY · NO TERRAIN SCULPTING)
          </text>

          {/* Scenic Connecting Paths Between Districts */}
          {centerBox && (
            <g pointerEvents="none">
              {masterPlan.districts
                .filter((d) => d.id !== centerDistrict.id)
                .map((d) => {
                  const box = regionRectPx(d);
                  return (
                    <line
                      key={`link-${d.id}`}
                      x1={centerBox.x + centerBox.w / 2}
                      y1={centerBox.y + centerBox.h / 2}
                      x2={box.x + box.w / 2}
                      y2={box.y + box.h / 2}
                      stroke="rgba(255,255,255,0.45)"
                      strokeWidth={2.5}
                      strokeDasharray="6 6"
                    />
                  );
                })}
            </g>
          )}

          {/* Subtle Hover Detection on Background Chunks */}
          <g>
            {Array.from({ length: ROWS }, (_, cy) =>
              Array.from({ length: COLS }, (_, cx) => (
                <rect
                  key={`bg-${cx}-${cy}`}
                  x={PAD_X + cx * CELL_W}
                  y={rowY(cy)}
                  width={CELL_W}
                  height={rowH(cy)}
                  fill="transparent"
                  onMouseEnter={() => setHoveredChunk({ cx, cy })}
                  onMouseLeave={() => setHoveredChunk(null)}
                />
              ))
            )}
          </g>

          {/* Glowing Central Luca Arbor Landmark Beacon */}
          <g pointerEvents="none">
            <circle
              cx={PAD_X + 5 * CELL_W}
              cy={rowY(5)}
              r={26}
              fill="url(#centerLucaStar)"
            />
            <circle
              cx={PAD_X + 5 * CELL_W}
              cy={rowY(5)}
              r={7}
              fill="#38bdf8"
              stroke="#ffffff"
              strokeWidth={2}
            />
          </g>

          {/* Interactive District Cards Painted Right Onto Their 1:1 Planet Footprints */}
          {masterPlan.districts.map((dist) => {
            const box = regionRectPx(dist);
            const linkedPlan = dist.blueprintId
              ? plans.find((p) => p.id === dist.blueprintId)
              : undefined;
            const isReady = Boolean(linkedPlan);
            const isCurrent = Boolean(linkedPlan && linkedPlan.id === activePlanId);
            const isBusy = generatingDistrictId === dist.id;
            const isHov = hoveredDistrictId === dist.id;

            // Check if this district touches any outer Beach edge
            let touchesBeach = false;
            for (let dy = 0; dy < dist.region.chunksH; dy++) {
              for (let dx = 0; dx < dist.region.chunksW; dx++) {
                if (isWorldBeachChunk(dist.region.startChunkX + dx, dist.region.startChunkY + dy)) {
                  touchesBeach = true;
                }
              }
            }

            return (
              <g
                key={dist.id}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredDistrictId(dist.id)}
                onMouseLeave={() => setHoveredDistrictId(null)}
                onClick={() => {
                  if (isBusy || Boolean(generatingDistrictId)) return;
                  if (isReady) onOpenDistrictBlueprint(dist);
                  else onGenerateDistrict(dist);
                }}
              >
                {/* District Zone Tint */}
                <rect
                  x={box.x + 4}
                  y={box.y + 4}
                  width={box.w - 8}
                  height={box.h - 8}
                  rx={14}
                  fill={isReady ? dist.accentHex : '#0f172a'}
                  fillOpacity={isReady ? (isHov || isCurrent ? 0.34 : 0.22) : isHov ? 0.52 : 0.36}
                  stroke={isCurrent ? '#ffffff' : dist.accentHex}
                  strokeWidth={isCurrent ? 3.2 : isHov ? 2.6 : 2}
                  strokeDasharray={isReady ? undefined : '7 5'}
                />

                {/* Clean Centered Label Card */}
                <foreignObject
                  x={box.x + 8}
                  y={box.y + 8}
                  width={box.w - 16}
                  height={box.h - 16}
                >
                  <div className="w-full h-full flex flex-col items-center justify-center text-center p-1 pointer-events-none">
                    <div className="rounded-xl bg-slate-950/82 border border-slate-700/80 px-2.5 py-1.5 shadow-lg max-w-full backdrop-blur-sm">
                      <div className="text-[11px] font-extrabold text-slate-100 leading-tight truncate max-w-[116px]">
                        {dist.name}
                      </div>
                      <div className="flex items-center justify-center gap-1.5 mt-1">
                        {isBusy ? (
                          <span className="inline-flex items-center gap-1 text-[9px] font-mono font-bold text-sky-300">
                            <Loader2 className="w-2.5 h-2.5 animate-spin" />
                            Building…
                          </span>
                        ) : isReady ? (
                          <span className="inline-flex items-center gap-0.5 text-[9px] font-mono font-bold text-emerald-300">
                            <CheckCircle2 className="w-2.5 h-2.5" />
                            Open 3D/2D
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-[9px] font-mono font-bold text-sky-300">
                            <Wand2 className="w-2.5 h-2.5" />
                            Generate
                          </span>
                        )}
                        {dist.assignedNeighbors > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-[9px] font-mono text-amber-300">
                            <Home className="w-2.5 h-2.5" />
                            {dist.assignedNeighbors}
                          </span>
                        )}
                        {touchesBeach && (
                          <Umbrella className="w-2.5 h-2.5 text-amber-200" />
                        )}
                      </div>
                    </div>
                  </div>
                </foreignObject>
              </g>
            );
          })}
        </svg>

        {/* Bottom Contextual Status Bar */}
        <div className="absolute bottom-3 left-3 right-3 rounded-xl bg-slate-950/90 border border-slate-700/70 px-3.5 py-2 text-xs backdrop-blur flex flex-wrap items-center justify-between gap-2 shadow-lg">
          {hoveredDistrict ? (
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: hoveredDistrict.accentHex }}
              />
              <span className="font-bold text-slate-100">{hoveredDistrict.name}</span>
              <span className="text-slate-400 truncate max-w-md">{hoveredDistrict.summary}</span>
            </div>
          ) : hoveredChunk ? (
            <div className="flex items-center gap-2 text-slate-300">
              <span className="font-mono text-sky-300 font-semibold">
                Chunk ({hoveredChunk.cx}, {hoveredChunk.cy})
              </span>
              <span className="text-slate-400">
                {hoveredChunk.cy === 0 ? '16×8 Top Half-Row' : '16×16 Box'} ·{' '}
                {isWorldBeachChunk(hoveredChunk.cx, hoveredChunk.cy)
                  ? 'Beach Edge (Items Only — No Cliff/Water Sculpting)'
                  : 'Inland Terrain (Full Terraforming)'}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-slate-300">
              <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>
                Click any <strong className="text-emerald-300">Ready</strong> district to open its 3D/2D blueprint, or click any <strong className="text-sky-300">Generate</strong> district to build it automatically from your Master Prompt.
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
