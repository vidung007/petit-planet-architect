import React, { useMemo, useState } from 'react';
import { PETIT_PLANET_PACK } from '../data/petitPlanetPack';
import type { CompanionChunkWindow } from '../engine/companionSync';
import { expandBotanicalZone, isWorldBeachChunk } from '../engine/validator';
import type { BlueprintPlan, ManualStep, PlacedObject, WaterTile } from '../types/blueprint';

interface CompanionChunkMapProps {
  plan: BlueprintPlan;
  windowRect: CompanionChunkWindow;
  activeStep: ManualStep | null;
  stepFocusMode: boolean;
  season: 'meadow' | 'winter';
}

const PATH_COLOR = new Map(PETIT_PLANET_PACK.paths.map((p) => [p.id, p.color]));

const CLIFF_FILL_MEADOW = [
  '#86c46a', // L1 (unused)
  '#9bd378', // L2
  '#b4df88', // L3
  '#cbe89a', // L4
  '#dfd896', // L5
  '#e5c488', // L6
  '#dfab7d', // L7
  '#d29478', // L8
  '#c4847a', // L9
];

const CLIFF_FILL_WINTER = [
  '#cbd5e1',
  '#d8e4f2',
  '#e2ecf7',
  '#edf4fc',
  '#dbeafe',
  '#c7d8f0',
  '#b6cbe8',
  '#a5bee0',
  '#94b0d8',
];

const OBJ_COLORS: Record<PlacedObject['kind'], { fill: string; stroke: string; text: string }> = {
  landmark: { fill: '#0284c7', stroke: '#7dd3fc', text: '#f0f9ff' },
  structure: { fill: '#b45309', stroke: '#fde68a', text: '#fffbeb' },
  bridge: { fill: '#92400e', stroke: '#fcd34d', text: '#fef3c7' },
  ramp: { fill: '#a16207', stroke: '#fde047', text: '#fefce8' },
  tree: { fill: '#15803d', stroke: '#86efac', text: '#f0fdf4' },
  crop: { fill: '#713f12', stroke: '#bef264', text: '#ecfccb' },
  furniture: { fill: '#7c3aed', stroke: '#ddd6fe', text: '#f5f3ff' },
  lighting: { fill: '#d97706', stroke: '#fef08a', text: '#fefce8' },
  rock: { fill: '#475569', stroke: '#cbd5e1', text: '#f8fafc' },
  decor: { fill: '#db2777', stroke: '#fbcfe8', text: '#fdf2f8' },
};

function shortObjName(name: string): string {
  const cleaned = name
    .replace(/\(.*?\)/g, '')
    .replace(/Planet Tender /i, '')
    .replace(/Simple Wooden /i, '')
    .replace(/Warm Paper & /i, '')
    .replace(/Starlight /i, '')
    .replace(/Evergreen /i, '')
    .replace(/Golden /i, '')
    .trim();
  const words = cleaned.split(/\s+/);
  if (words.length === 1) return cleaned.slice(0, 8);
  return words.slice(0, 2).join(' ').slice(0, 12);
}

const ARROW: Record<NonNullable<WaterTile['facing']>, string> = {
  S: '↓',
  N: '↑',
  E: '→',
  W: '←',
};

export const CompanionChunkMap: React.FC<CompanionChunkMapProps> = ({
  plan,
  windowRect,
  activeStep,
  stepFocusMode,
  season,
}) => {
  const [selectedTile, setSelectedTile] = useState<{ x: number; y: number } | null>(null);

  const isZoomedChunk = windowRect.w <= 16 && windowRect.h <= 16;
  const tilePx = isZoomedChunk ? 28 : 16;
  const rulerLeft = 26;
  const rulerTop = 22;
  const padRight = 8;
  const padBottom = 8;

  const svgW = rulerLeft + windowRect.w * tilePx + padRight;
  const svgH = rulerTop + windowRect.h * tilePx + padBottom;

  const { elevMap, waterMap, pathMap, botanicalPoints } = useMemo(() => {
    const eMap = new Map<string, number>();
    for (const e of plan.layers.elevation) eMap.set(`${e.x},${e.y}`, e.layer);

    const wMap = new Map<string, WaterTile>();
    for (const w of plan.layers.water) wMap.set(`${w.x},${w.y}`, w);

    const pMap = new Map<string, (typeof plan.layers.paths)[number]>();
    for (const p of plan.layers.paths) pMap.set(`${p.x},${p.y}`, p);

    const bPts: { x: number; y: number; color: string; kind: string }[] = [];
    for (const z of plan.layers.botanicalZones ?? []) {
      for (const pt of expandBotanicalZone(z)) {
        bPts.push({ x: pt.x, y: pt.y, color: pt.color, kind: z.kind });
      }
    }
    return { elevMap: eMap, waterMap: wMap, pathMap: pMap, botanicalPoints: bPts };
  }, [plan]);

  const highlightIds = useMemo(
    () => new Set(activeStep?.highlightObjectIds ?? []),
    [activeStep]
  );

  const inWindow = (x: number, y: number) =>
    x >= windowRect.x0 &&
    x < windowRect.x0 + windowRect.w &&
    y >= windowRect.y0 &&
    y < windowRect.y0 + windowRect.h;

  const isBeachTile = (x: number, y: number): boolean => {
    if (!plan.planetRegion) return false;
    const cs = plan.chunkSize || 16;
    const localCx = Math.floor(x / cs);
    const localCy =
      plan.planetRegion.startChunkY === 0
        ? y < 8
          ? 0
          : 1 + Math.floor((y - 8) / cs)
        : Math.floor(y / cs);
    return isWorldBeachChunk(
      plan.planetRegion.startChunkX + localCx,
      plan.planetRegion.startChunkY + localCy
    );
  };

  const inspectedDetails = useMemo(() => {
    if (!selectedTile) return null;
    const { x, y } = selectedTile;
    const key = `${x},${y}`;
    const layer = elevMap.get(key) ?? plan.baseLayer;
    const water = waterMap.get(key);
    const path = pathMap.get(key);
    const objs = plan.layers.objects.filter(
      (o) => x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h
    );
    const beach = isBeachTile(x, y);
    const localX = (x % (plan.chunkSize || 16)) + 1;
    const localY = (y % (plan.chunkSize || 16)) + 1;
    return { x, y, localX, localY, layer, water, path, objs, beach };
  }, [selectedTile, elevMap, waterMap, pathMap, plan]);

  const groundBg = season === 'winter' ? '#cad9ea' : '#79b862';
  const cliffPalette = season === 'winter' ? CLIFF_FILL_WINTER : CLIFF_FILL_MEADOW;

  return (
    <div className="space-y-2">
      <div className="rounded-xl border border-slate-700/80 bg-[#0b1326] p-1.5 shadow-inner overflow-hidden">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full h-auto block select-none touch-manipulation"
          role="img"
          aria-label={`Companion blueprint grid for ${windowRect.label}`}
        >
          {/* Top Column Coordinate Ruler */}
          {Array.from({ length: windowRect.w }).map((_, idx) => {
            const tx = windowRect.x0 + idx;
            const showLabel = isZoomedChunk || tx % 2 === 0;
            if (!showLabel) return null;
            return (
              <text
                key={`cx-${tx}`}
                x={rulerLeft + idx * tilePx + tilePx / 2}
                y={14}
                textAnchor="middle"
                fontSize={isZoomedChunk ? 10 : 8}
                fontFamily="ui-monospace, monospace"
                fontWeight={tx % 4 === 0 ? 700 : 500}
                fill={tx % 4 === 0 ? '#7dd3fc' : '#94a3b8'}
              >
                {tx}
              </text>
            );
          })}

          {/* Left Row Coordinate Ruler */}
          {Array.from({ length: windowRect.h }).map((_, idx) => {
            const ty = windowRect.y0 + idx;
            const showLabel = isZoomedChunk || ty % 2 === 0;
            if (!showLabel) return null;
            return (
              <text
                key={`ry-${ty}`}
                x={rulerLeft - 5}
                y={rulerTop + idx * tilePx + tilePx / 2 + 3.5}
                textAnchor="end"
                fontSize={isZoomedChunk ? 10 : 8}
                fontFamily="ui-monospace, monospace"
                fontWeight={ty % 4 === 0 ? 700 : 500}
                fill={ty % 4 === 0 ? '#7dd3fc' : '#94a3b8'}
              >
                {ty}
              </text>
            );
          })}

          {/* Base Turf Rect */}
          <rect
            x={rulerLeft}
            y={rulerTop}
            width={windowRect.w * tilePx}
            height={windowRect.h * tilePx}
            rx={6}
            fill={groundBg}
          />

          {/* Beach Tiles (Items Only) */}
          {Array.from({ length: windowRect.h }).map((_, dy) =>
            Array.from({ length: windowRect.w }).map((__, dx) => {
              const tx = windowRect.x0 + dx;
              const ty = windowRect.y0 + dy;
              if (!isBeachTile(tx, ty)) return null;
              return (
                <rect
                  key={`b-${tx}-${ty}`}
                  x={rulerLeft + dx * tilePx}
                  y={rulerTop + dy * tilePx}
                  width={tilePx}
                  height={tilePx}
                  fill={season === 'winter' ? '#e5dcc5' : '#ead29c'}
                />
              );
            })
          )}

          {/* Fixed Central Luca Arbor Concrete Plaza */}
          {plan.fixedPlazaRect && (() => {
            const pr = plan.fixedPlazaRect;
            const ix0 = Math.max(windowRect.x0, pr.x);
            const iy0 = Math.max(windowRect.y0, pr.y);
            const ix1 = Math.min(windowRect.x0 + windowRect.w, pr.x + pr.w);
            const iy1 = Math.min(windowRect.y0 + windowRect.h, pr.y + pr.h);
            if (ix1 <= ix0 || iy1 <= iy0) return null;
            return (
              <rect
                x={rulerLeft + (ix0 - windowRect.x0) * tilePx}
                y={rulerTop + (iy0 - windowRect.y0) * tilePx}
                width={(ix1 - ix0) * tilePx}
                height={(iy1 - iy0) * tilePx}
                rx={6}
                fill="#7d8ca3"
                stroke="#475569"
                strokeWidth={1.5}
              />
            );
          })()}

          {/* Stepped Elevation Cliffs (Layers 2–9) */}
          {plan.layers.elevation.map((e) => {
            if (!inWindow(e.x, e.y) || e.layer <= plan.baseLayer) return null;
            const delta = Math.min(8, Math.max(1, e.layer - plan.baseLayer));
            const px = rulerLeft + (e.x - windowRect.x0) * tilePx;
            const py = rulerTop + (e.y - windowRect.y0) * tilePx;
            return (
              <g key={`el-${e.x}-${e.y}`}>
                <rect
                  x={px}
                  y={py}
                  width={tilePx}
                  height={tilePx}
                  fill={cliffPalette[delta] ?? cliffPalette[3]}
                  stroke="#365314"
                  strokeOpacity={0.35}
                  strokeWidth={0.8}
                />
                {isZoomedChunk && (
                  <text
                    x={px + 3}
                    y={py + 10}
                    fontSize={8}
                    fontFamily="ui-monospace, monospace"
                    fontWeight={700}
                    fill="#1e293b"
                    opacity={0.75}
                  >
                    L{e.layer}
                  </text>
                )}
              </g>
            );
          })}

          {/* Water & Waterfalls */}
          {plan.layers.water.map((w) => {
            if (!inWindow(w.x, w.y)) return null;
            const px = rulerLeft + (w.x - windowRect.x0) * tilePx;
            const py = rulerTop + (w.y - windowRect.y0) * tilePx;
            const isWf = w.kind === 'waterfall';
            return (
              <g key={`wa-${w.x}-${w.y}`}>
                <rect
                  x={px}
                  y={py}
                  width={tilePx}
                  height={tilePx}
                  fill={isWf ? '#38bdf8' : '#0284c7'}
                  stroke={isWf ? '#e0f2fe' : '#0369a1'}
                  strokeWidth={isWf ? 1.4 : 0.6}
                />
                {isWf && (
                  <text
                    x={px + tilePx / 2}
                    y={py + tilePx / 2 + 4}
                    textAnchor="middle"
                    fontSize={isZoomedChunk ? 14 : 10}
                    fontWeight={900}
                    fill="#ffffff"
                  >
                    {ARROW[w.facing ?? 'S']}
                  </text>
                )}
              </g>
            );
          })}

          {/* Paths & Rounded Corners */}
          {plan.layers.paths.map((p) => {
            if (!inWindow(p.x, p.y)) return null;
            const px = rulerLeft + (p.x - windowRect.x0) * tilePx;
            const py = rulerTop + (p.y - windowRect.y0) * tilePx;
            const hasRound = Boolean(p.roundedCorners?.length);
            const col = PATH_COLOR.get(p.pathId) ?? '#c88c5c';
            return (
              <g key={`pa-${p.x}-${p.y}`}>
                <rect
                  x={px + 1.5}
                  y={py + 1.5}
                  width={tilePx - 3}
                  height={tilePx - 3}
                  rx={hasRound ? tilePx * 0.36 : 2}
                  fill={col}
                  stroke="#57391e"
                  strokeOpacity={0.55}
                  strokeWidth={0.9}
                />
                {p.decalId && (
                  <circle
                    cx={px + tilePx - 6}
                    cy={py + 6}
                    r={isZoomedChunk ? 2.6 : 1.6}
                    fill="#fef08a"
                    opacity={0.9}
                  />
                )}
              </g>
            );
          })}

          {/* High-Density Botanical Zones */}
          {botanicalPoints.map((pt, i) => {
            if (!inWindow(pt.x, pt.y)) return null;
            const cx = rulerLeft + (pt.x - windowRect.x0 + 0.5) * tilePx;
            const cy = rulerTop + (pt.y - windowRect.y0 + 0.5) * tilePx;
            return (
              <circle
                key={`bz-${i}`}
                cx={cx}
                cy={cy}
                r={pt.kind === 'forest_grove' ? tilePx * 0.36 : tilePx * 0.24}
                fill={pt.color}
                stroke="#0f172a"
                strokeOpacity={0.35}
                strokeWidth={0.7}
              />
            );
          })}

          {/* Crisp Tile Grid Lines */}
          {Array.from({ length: windowRect.w + 1 }).map((_, idx) => {
            const tx = windowRect.x0 + idx;
            const isSeam = tx > 0 && tx % (plan.chunkSize || 16) === 0;
            return (
              <line
                key={`gx-${idx}`}
                x1={rulerLeft + idx * tilePx}
                y1={rulerTop}
                x2={rulerLeft + idx * tilePx}
                y2={rulerTop + windowRect.h * tilePx}
                stroke={isSeam ? '#22c55e' : '#0f172a'}
                strokeOpacity={isSeam ? 0.9 : 0.16}
                strokeWidth={isSeam ? 2 : 0.7}
                strokeDasharray={isSeam ? '5 3' : undefined}
              />
            );
          })}
          {Array.from({ length: windowRect.h + 1 }).map((_, idx) => {
            const ty = windowRect.y0 + idx;
            const cs = plan.chunkSize || 16;
            const isSeam =
              plan.planetRegion?.startChunkY === 0
                ? ty === 8 || (ty > 8 && (ty - 8) % cs === 0)
                : ty > 0 && ty % cs === 0;
            return (
              <line
                key={`gy-${idx}`}
                x1={rulerLeft}
                y1={rulerTop + idx * tilePx}
                x2={rulerLeft + windowRect.w * tilePx}
                y2={rulerTop + idx * tilePx}
                stroke={isSeam ? '#22c55e' : '#0f172a'}
                strokeOpacity={isSeam ? 0.9 : 0.16}
                strokeWidth={isSeam ? 2 : 0.7}
                strokeDasharray={isSeam ? '5 3' : undefined}
              />
            );
          })}

          {/* Objects Layer */}
          {plan.layers.objects.map((obj) => {
            const ox1 = obj.x + obj.w;
            const oy1 = obj.y + obj.h;
            if (
              ox1 <= windowRect.x0 ||
              obj.x >= windowRect.x0 + windowRect.w ||
              oy1 <= windowRect.y0 ||
              obj.y >= windowRect.y0 + windowRect.h
            ) {
              return null;
            }
            const clippedX0 = Math.max(windowRect.x0, obj.x);
            const clippedY0 = Math.max(windowRect.y0, obj.y);
            const clippedX1 = Math.min(windowRect.x0 + windowRect.w, ox1);
            const clippedY1 = Math.min(windowRect.y0 + windowRect.h, oy1);
            const rx = rulerLeft + (clippedX0 - windowRect.x0) * tilePx + 1.5;
            const ry = rulerTop + (clippedY0 - windowRect.y0) * tilePx + 1.5;
            const rw = (clippedX1 - clippedX0) * tilePx - 3;
            const rh = (clippedY1 - clippedY0) * tilePx - 3;

            const isHighlighted = highlightIds.has(obj.id);
            const dimOthers =
              stepFocusMode &&
              activeStep &&
              highlightIds.size > 0 &&
              !isHighlighted;
            const palette = OBJ_COLORS[obj.kind] ?? OBJ_COLORS.decor;

            return (
              <g key={obj.id} opacity={dimOthers ? 0.3 : 1}>
                <rect
                  x={rx}
                  y={ry}
                  width={Math.max(4, rw)}
                  height={Math.max(4, rh)}
                  rx={obj.kind === 'tree' || obj.kind === 'lighting' ? Math.min(rw, rh) * 0.42 : 4}
                  fill={palette.fill}
                  stroke={isHighlighted ? '#38bdf8' : palette.stroke}
                  strokeWidth={isHighlighted ? 2.5 : 1.2}
                />
                {(isZoomedChunk || rw >= 26) && (
                  <text
                    x={rx + rw / 2}
                    y={ry + rh / 2 + 3}
                    textAnchor="middle"
                    fontSize={rw >= 52 ? 9.5 : 7.5}
                    fontWeight={800}
                    fill={palette.text}
                    pointerEvents="none"
                  >
                    {shortObjName(obj.name)}
                  </text>
                )}
              </g>
            );
          })}

          {/* Active LEGO Step Tile-Region Spotlight */}
          {activeStep?.tileRegion && (() => {
            const tr = activeStep.tileRegion;
            const sx0 = Math.max(windowRect.x0, tr.x);
            const sy0 = Math.max(windowRect.y0, tr.y);
            const sx1 = Math.min(windowRect.x0 + windowRect.w, tr.x + tr.w);
            const sy1 = Math.min(windowRect.y0 + windowRect.h, tr.y + tr.h);
            if (sx1 <= sx0 || sy1 <= sy0) return null;
            const bx = rulerLeft + (sx0 - windowRect.x0) * tilePx;
            const by = rulerTop + (sy0 - windowRect.y0) * tilePx;
            const bw = (sx1 - sx0) * tilePx;
            const bh = (sy1 - sy0) * tilePx;
            return (
              <g pointerEvents="none">
                <rect
                  x={bx}
                  y={by}
                  width={bw}
                  height={bh}
                  rx={4}
                  fill="#38bdf8"
                  fillOpacity={0.14}
                  stroke="#38bdf8"
                  strokeWidth={2.4}
                  strokeDasharray="6 3"
                />
                <rect
                  x={bx + 2}
                  y={Math.max(rulerTop + 2, by + 2)}
                  width={Math.min(bw - 4, 112)}
                  height={15}
                  rx={4}
                  fill="#0284c7"
                />
                <text
                  x={bx + 7}
                  y={Math.max(rulerTop + 12, by + 12.5)}
                  fontSize={9}
                  fontFamily="ui-monospace, monospace"
                  fontWeight={800}
                  fill="#ffffff"
                >
                  ({tr.x},{tr.y}) · {tr.w}×{tr.h}
                </text>
              </g>
            );
          })()}

          {/* Outer Glowing Chunk Frame */}
          <rect
            x={rulerLeft}
            y={rulerTop}
            width={windowRect.w * tilePx}
            height={windowRect.h * tilePx}
            rx={6}
            fill="none"
            stroke="#34d399"
            strokeWidth={2}
            strokeOpacity={0.8}
            pointerEvents="none"
          />

          {/* Tap-to-Inspect Reticle */}
          {selectedTile && inWindow(selectedTile.x, selectedTile.y) && (
            <rect
              x={rulerLeft + (selectedTile.x - windowRect.x0) * tilePx + 1}
              y={rulerTop + (selectedTile.y - windowRect.y0) * tilePx + 1}
              width={tilePx - 2}
              height={tilePx - 2}
              rx={3}
              fill="#fbbf24"
              fillOpacity={0.22}
              stroke="#fbbf24"
              strokeWidth={2.2}
              pointerEvents="none"
            />
          )}

          {/* Full Transparent Tap Target Layer */}
          <rect
            x={rulerLeft}
            y={rulerTop}
            width={windowRect.w * tilePx}
            height={windowRect.h * tilePx}
            fill="transparent"
            className="cursor-crosshair"
            onClick={(ev) => {
              const svg = ev.currentTarget.ownerSVGElement;
              if (!svg) return;
              const pt = svg.createSVGPoint();
              pt.x = ev.clientX;
              pt.y = ev.clientY;
              const ctm = svg.getScreenCTM();
              if (!ctm) return;
              const local = pt.matrixTransform(ctm.inverse());
              const dx = Math.floor((local.x - rulerLeft) / tilePx);
              const dy = Math.floor((local.y - rulerTop) / tilePx);
              if (dx >= 0 && dx < windowRect.w && dy >= 0 && dy < windowRect.h) {
                setSelectedTile({ x: windowRect.x0 + dx, y: windowRect.y0 + dy });
              }
            }}
          />
        </svg>
      </div>

      {/* Tap-to-Inspect Tile Readout */}
      <div className="rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 text-[11px] flex flex-wrap items-center justify-between gap-1.5">
        {inspectedDetails ? (
          <>
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-slate-200">
              <span className="text-amber-300 font-bold">
                Tile ({inspectedDetails.x}, {inspectedDetails.y})
              </span>
              <span className="text-slate-500">·</span>
              <span className="text-sky-300 font-bold">Layer {inspectedDetails.layer}</span>
              <span className="text-slate-500">·</span>
              <span className="text-slate-400">
                Chunk pos ({inspectedDetails.localX},{inspectedDetails.localY})
              </span>
            </div>
            <div className="text-slate-300 truncate max-w-full">
              {inspectedDetails.beach && (
                <span className="text-amber-300 font-semibold mr-1.5">Beach (Items only)</span>
              )}
              {inspectedDetails.water && (
                <span className="text-cyan-300 font-semibold mr-1.5">
                  {inspectedDetails.water.kind === 'waterfall'
                    ? `Waterfall (${inspectedDetails.water.facing ?? 'S'})`
                    : 'River'}
                </span>
              )}
              {inspectedDetails.path && (
                <span className="text-orange-300 mr-1.5">
                  Path: {inspectedDetails.path.pathId}
                </span>
              )}
              {inspectedDetails.objs.length > 0
                ? inspectedDetails.objs.map((o) => `${o.name} (${o.w}×${o.h})`).join(', ')
                : !inspectedDetails.water && !inspectedDetails.path
                  ? 'Open ground'
                  : ''}
            </div>
          </>
        ) : (
          <span className="text-slate-400">
            Tap any tile on the grid to inspect exact coordinates, Layer (1–9), and item footprint.
          </span>
        )}
      </div>
    </div>
  );
};
