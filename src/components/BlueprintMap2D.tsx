import React, { useMemo } from 'react';
import { PETIT_PLANET_PACK } from '../data/petitPlanetPack';
import { expandBotanicalZone, isWorldBeachChunk } from '../engine/validator';
import type {
  BlueprintPlan,
  ManualStep,
  PlacedObject,
  ValidationReport,
} from '../types/blueprint';
import { ObjectSprite2D, type SeasonTheme } from './ObjectSprites2D';

export interface LayerVisibility {
  water: boolean;
  elevation: boolean;
  paths: boolean;
  objects: boolean;
  chunks: boolean;
  grid: boolean;
}

interface BlueprintMap2DProps {
  plan: BlueprintPlan;
  validation: ValidationReport;
  layers: LayerVisibility;
  season: SeasonTheme;
  activeStep: ManualStep | null;
  selectedObjectId: string | null;
  hoveredTile: { x: number; y: number } | null;
  onHoverTile: (tile: { x: number; y: number } | null) => void;
  onSelectObject: (obj: PlacedObject | null) => void;
  onTileClick?: (x: number, y: number) => void;
  editModeActive?: boolean;
  screenshotUnderlay?: string | null;
  showUnderlay: boolean;
  underlayOpacity: number;
}

const PATH_STYLE_MAP = new Map(PETIT_PLANET_PACK.paths.map((p) => [p.id, p]));
const DECAL_MAP = new Map(PETIT_PLANET_PACK.decals.map((d) => [d.id, d]));

const SEASON_COLORS = {
  meadow: {
    backdrop: '#dbead2',
    turf: '#93c87a',
    turfAccent: '#86be6d',
    plaza: '#d5dde8',
    plazaTrim: '#94a3b8',
    water: '#36b5d8',
    waterDeep: '#229ec4',
    shoreline: '#c4f1fc',
    cliffWall: '#9c7858',
    cliffShadow: 'rgba(54, 42, 28, 0.24)',
    tiers: ['#a6d68a', '#b6e29c', '#c8edb0', '#daf5c5'],
    gridLine: 'rgba(30, 58, 35, 0.12)',
    axisText: '#64748b',
  },
  winter: {
    backdrop: '#dceaf6',
    turf: '#e2effa',
    turfAccent: '#d3e4f4',
    plaza: '#cbd6e6',
    plazaTrim: '#8b9bb4',
    water: '#2b8fb5',
    waterDeep: '#1d7699',
    shoreline: '#ffffff',
    cliffWall: '#7b93ad',
    cliffShadow: 'rgba(20, 42, 70, 0.22)',
    tiers: ['#ebf4fc', '#f2f8fe', '#f8fbff', '#ffffff'],
    gridLine: 'rgba(51, 84, 122, 0.13)',
    axisText: '#64748b',
  },
};

export const BlueprintMap2D: React.FC<BlueprintMap2DProps> = ({
  plan,
  validation,
  layers,
  season,
  activeStep,
  selectedObjectId,
  hoveredTile,
  onHoverTile,
  onSelectObject,
  onTileClick,
  editModeActive,
  screenshotUnderlay,
  showUnderlay,
  underlayOpacity,
}) => {
  const CELL = 23;
  const PAD = 38;
  const svgW = plan.gridWidth * CELL + PAD * 2;
  const svgH = plan.gridHeight * CELL + PAD * 2;
  const pal = SEASON_COLORS[season];

  const elevMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of plan.layers.elevation) m.set(`${e.x},${e.y}`, e.layer);
    return m;
  }, [plan]);

  const waterSet = useMemo(
    () => new Set(plan.layers.water.map((w) => `${w.x},${w.y}`)),
    [plan]
  );

  // Pre-expand compact BotanicalZones for crisp 2D mosaic / woodland rendering
  const expandedBotanicals = useMemo(
    () =>
      (plan.layers.botanicalZones ?? []).map((zone) => ({
        zone,
        points: expandBotanicalZone(zone),
      })),
    [plan.layers.botanicalZones]
  );

  // Identify any outer Beach edge chunks inside this blueprint's 1:1 planet region
  const beachChunkRects = useMemo(() => {
    if (!plan.planetRegion) return [];
    return validation.chunks.filter((c) => {
      const worldCx = plan.planetRegion!.startChunkX + c.chunkX;
      const worldCy = plan.planetRegion!.startChunkY + c.chunkY;
      return isWorldBeachChunk(worldCx, worldCy);
    });
  }, [plan.planetRegion, validation.chunks]);

  // Group elevation tiles by ascending layer so each terrace renders cleanly merged without internal seams
  const elevationByTier = useMemo(() => {
    const groups = new Map<number, { x: number; y: number }[]>();
    for (const e of plan.layers.elevation) {
      if (e.layer <= plan.baseLayer) continue;
      const arr = groups.get(e.layer) ?? [];
      arr.push({ x: e.x, y: e.y });
      groups.set(e.layer, arr);
    }
    return Array.from(groups.entries()).sort((a, b) => a[0] - b[0]);
  }, [plan]);

  const highlightObjIds = useMemo(
    () => new Set(activeStep?.highlightObjectIds ?? []),
    [activeStep]
  );

  const isInStepRegion = (x: number, y: number) => {
    if (!activeStep?.tileRegion) return false;
    const r = activeStep.tileRegion;
    return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  };

  // True LEGO Booklet isolation: softly dim objects not part of the active step
  const hasStepIsolation = Boolean(
    activeStep && (activeStep.tileRegion || (activeStep.highlightObjectIds?.length ?? 0) > 0)
  );

  const isObjectDimmed = (obj: PlacedObject) => {
    if (!hasStepIsolation) return false;
    if (obj.lockedAnchor) return false;
    if (highlightObjIds.has(obj.id)) return false;
    if (activeStep?.tileRegion) {
      const r = activeStep.tileRegion;
      const overlaps =
        obj.x < r.x + r.w &&
        obj.x + obj.w > r.x &&
        obj.y < r.y + r.h &&
        obj.y + obj.h > r.y;
      if (overlaps) return false;
    }
    return true;
  };

  const chunkStroke = (status: 'safe' | 'warning' | 'exceeded') =>
    status === 'exceeded' ? '#dc2626' : status === 'warning' ? '#ea580c' : '#16a34a';

  return (
    <svg
      viewBox={`0 0 ${svgW} ${svgH}`}
      className="w-full h-full max-h-[690px] max-w-[820px] drop-shadow-xl"
    >
      <defs>
        <radialGradient id="lucaAura2D" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.6" />
          <stop offset="60%" stopColor="#38bdf8" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="warmGlow2D" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.58" />
          <stop offset="65%" stopColor="#f59e0b" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>
        <pattern id="cozyWaves2D" width="18" height="14" patternUnits="userSpaceOnUse">
          <path
            d="M0 7 Q4.5 4 9 7 T18 7"
            fill="none"
            stroke="rgba(255,255,255,0.38)"
            strokeWidth="1.4"
          />
        </pattern>
        <pattern id="turfFleck2D" width="46" height="46" patternUnits="userSpaceOnUse">
          <circle cx="11" cy="14" r="1.4" fill={pal.turfAccent} opacity="0.7" />
          <circle cx="32" cy="28" r="1.6" fill={pal.turfAccent} opacity="0.65" />
          <circle cx="22" cy="39" r="1.2" fill={pal.turfAccent} opacity="0.6" />
        </pattern>
      </defs>

      {/* Soft Drafting Frame Margin */}
      <rect x={4} y={4} width={svgW - 8} height={svgH - 8} rx={16} fill={pal.backdrop} />

      {/* Main Bright Cozy Island Turf */}
      <rect
        x={PAD}
        y={PAD}
        width={plan.gridWidth * CELL}
        height={plan.gridHeight * CELL}
        rx={12}
        fill={pal.turf}
        stroke="#475569"
        strokeOpacity={0.28}
        strokeWidth={2}
      />
      <rect
        x={PAD}
        y={PAD}
        width={plan.gridWidth * CELL}
        height={plan.gridHeight * CELL}
        rx={12}
        fill="url(#turfFleck2D)"
        pointerEvents="none"
      />

      {/* REAL 1:1 OUTER BEACH EDGE CHUNKS (Sandy shoreline — Items Only, No Terrain Edits) */}
      {beachChunkRects.length > 0 && (
        <g pointerEvents="none">
          {beachChunkRects.map((c) => {
            const bx = PAD + c.tileBounds.x * CELL;
            const by = PAD + c.tileBounds.y * CELL;
            const bw = c.tileBounds.w * CELL;
            const bh = c.tileBounds.h * CELL;
            return (
              <g key={`beach-${c.chunkId}`}>
                <rect
                  x={bx}
                  y={by}
                  width={bw}
                  height={bh}
                  fill={season === 'winter' ? '#dbe5ee' : '#ebd69d'}
                  stroke={season === 'winter' ? '#94a3b8' : '#d4b46a'}
                  strokeWidth={1.5}
                />
                <text
                  x={bx + bw / 2}
                  y={by + bh - 10}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                  fill={season === 'winter' ? '#475569' : '#926727'}
                  opacity={0.72}
                >
                  BEACH EDGE · ITEMS ONLY (NO TERRAIN EDITS)
                </text>
              </g>
            );
          })}
        </g>
      )}

      {/* Optional Reference Screenshot Underlay */}
      {screenshotUnderlay && showUnderlay && (
        <image
          href={screenshotUnderlay}
          x={PAD}
          y={PAD}
          width={plan.gridWidth * CELL}
          height={plan.gridHeight * CELL}
          preserveAspectRatio="xMidYMid slice"
          opacity={underlayOpacity}
        />
      )}

      {/* Fixed Central Luca Arbor Paved Plaza */}
      {plan.fixedPlazaRect && (
        <g pointerEvents="none">
          <rect
            x={PAD + plan.fixedPlazaRect.x * CELL + 3}
            y={PAD + plan.fixedPlazaRect.y * CELL + 4}
            width={plan.fixedPlazaRect.w * CELL}
            height={plan.fixedPlazaRect.h * CELL}
            rx={16}
            fill="rgba(30,41,59,0.16)"
          />
          <rect
            x={PAD + plan.fixedPlazaRect.x * CELL}
            y={PAD + plan.fixedPlazaRect.y * CELL}
            width={plan.fixedPlazaRect.w * CELL}
            height={plan.fixedPlazaRect.h * CELL}
            rx={16}
            fill={pal.plaza}
            stroke={pal.plazaTrim}
            strokeWidth={2}
          />
          <rect
            x={PAD + (plan.fixedPlazaRect.x + 0.65) * CELL}
            y={PAD + (plan.fixedPlazaRect.y + 0.65) * CELL}
            width={(plan.fixedPlazaRect.w - 1.3) * CELL}
            height={(plan.fixedPlazaRect.h - 1.3) * CELL}
            rx={11}
            fill="none"
            stroke={pal.plazaTrim}
            strokeOpacity={0.55}
            strokeWidth={1.2}
          />
        </g>
      )}

      {/* MERGED HIGHLAND PLATEAUS (Mode 3 · Zero internal seams!) */}
      {layers.elevation &&
        elevationByTier.map(([tierLayer, tiles]) => {
          const delta = tierLayer - plan.baseLayer;
          const topFill = pal.tiers[Math.min(delta - 1, pal.tiers.length - 1)];
          const tileSet = new Set(tiles.map((t) => `${t.x},${t.y}`));

          // Find an open, unobstructed tile on this terrace for the Layer badge
          const occupiedTile = (tx: number, ty: number) =>
            waterSet.has(`${tx},${ty}`) ||
            plan.layers.objects.some(
              (o) => tx >= o.x && tx < o.x + o.w && ty >= o.y && ty < o.y + o.h
            );
          const openTile =
            tiles.find((t) => !occupiedTile(t.x, t.y) && !occupiedTile(t.x + 1, t.y)) ??
            tiles.find((t) => !occupiedTile(t.x, t.y)) ??
            tiles[0];
          const labelX = openTile.x;
          const labelY = openTile.y;

          return (
            <g key={`tier-${tierLayer}`} pointerEvents="none">
              {/* Step 1: Soft directional cliff shadow & earthy cliff wall ONLY on exposed bottom edges */}
              {tiles.map((t) => {
                const exposedSouth = !tileSet.has(`${t.x},${t.y + 1}`);
                const exposedEast = !tileSet.has(`${t.x + 1},${t.y}`);
                return (
                  <g key={`cw-${t.x}-${t.y}`}>
                    {exposedSouth && (
                      <>
                        <rect
                          x={PAD + t.x * CELL}
                          y={PAD + (t.y + 1) * CELL}
                          width={CELL}
                          height={9}
                          fill={pal.cliffShadow}
                        />
                        <rect
                          x={PAD + t.x * CELL}
                          y={PAD + (t.y + 1) * CELL - 5}
                          width={CELL + 0.5}
                          height={9}
                          rx={2}
                          fill={pal.cliffWall}
                        />
                      </>
                    )}
                    {exposedEast && (
                      <rect
                        x={PAD + (t.x + 1) * CELL - 2}
                        y={PAD + t.y * CELL + 2}
                        width={5}
                        height={CELL}
                        fill={pal.cliffShadow}
                      />
                    )}
                  </g>
                );
              })}

              {/* Step 2: Seamless merged plateau top */}
              {tiles.map((t) => (
                <rect
                  key={`ct-${t.x}-${t.y}`}
                  x={PAD + t.x * CELL - 0.35}
                  y={PAD + t.y * CELL - 0.35}
                  width={CELL + 0.7}
                  height={CELL + 0.7}
                  fill={topFill}
                />
              ))}

              {/* Step 3: Crisp contour edge stroke ONLY on outer exposed boundaries */}
              {tiles.map((t) => {
                const px = PAD + t.x * CELL;
                const py = PAD + t.y * CELL;
                return (
                  <g key={`cb-${t.x}-${t.y}`} stroke={pal.cliffWall} strokeWidth={1.6}>
                    {!tileSet.has(`${t.x},${t.y - 1}`) && (
                      <line x1={px} y1={py} x2={px + CELL} y2={py} />
                    )}
                    {!tileSet.has(`${t.x},${t.y + 1}`) && (
                      <line x1={px} y1={py + CELL} x2={px + CELL} y2={py + CELL} />
                    )}
                    {!tileSet.has(`${t.x - 1},${t.y}`) && (
                      <line x1={px} y1={py} x2={px} y2={py + CELL} />
                    )}
                    {!tileSet.has(`${t.x + 1},${t.y}`) && (
                      <line x1={px + CELL} y1={py} x2={px + CELL} y2={py + CELL} />
                    )}
                  </g>
                );
              })}

              {/* ONE clean architectural elevation badge per terrace on an open tile */}
              <g transform={`translate(${PAD + labelX * CELL + 3}, ${PAD + labelY * CELL + 4})`}>
                <rect
                  x={0}
                  y={0}
                  width={48}
                  height={15}
                  rx={4}
                  fill="rgba(15,23,42,0.82)"
                />
                <text
                  x={24}
                  y={10.5}
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                  fill="#e0f2fe"
                >
                  Layer {tierLayer}
                </text>
              </g>
            </g>
          );
        })}

      {/* MERGED TURQUOISE WATER & CASCADING WATERFALLS (Mode 4) */}
      {layers.water && (
        <g pointerEvents="none">
          {/* Continuous water fill */}
          {plan.layers.water.map((w) => {
            const px = PAD + w.x * CELL;
            const py = PAD + w.y * CELL;
            const isWf = w.kind === 'waterfall';
            return (
              <g key={`wt-${w.x}-${w.y}`}>
                <rect
                  x={px - 0.4}
                  y={py - 0.4}
                  width={CELL + 0.8}
                  height={CELL + 0.8}
                  fill={isWf ? '#5cd6f5' : pal.water}
                />
                {!isWf && (
                  <rect x={px} y={py} width={CELL} height={CELL} fill="url(#cozyWaves2D)" />
                )}
                {isWf && (
                  <>
                    {/* Crisp cascading white water ribbons */}
                    <line x1={px + 5} y1={py + 1} x2={px + 5} y2={py + CELL - 1} stroke="#ffffff" strokeWidth={2.2} strokeDasharray="5 3" opacity={0.9} />
                    <line x1={px + CELL / 2} y1={py + 1} x2={px + CELL / 2} y2={py + CELL - 1} stroke="#e0f2fe" strokeWidth={3} />
                    <line x1={px + CELL - 5} y1={py + 1} x2={px + CELL - 5} y2={py + CELL - 1} stroke="#ffffff" strokeWidth={2.2} strokeDasharray="4 3" opacity={0.9} />
                    {/* White splash foam at base */}
                    <ellipse cx={px + CELL / 2} cy={py + CELL - 2} rx={CELL * 0.42} ry={3.2} fill="#ffffff" opacity={0.85} />
                  </>
                )}
              </g>
            );
          })}

          {/* Crisp shoreline foam rim ONLY where water touches dry land */}
          {plan.layers.water
            .filter((w) => w.kind !== 'waterfall')
            .map((w) => {
              const px = PAD + w.x * CELL;
              const py = PAD + w.y * CELL;
              return (
                <g key={`ws-${w.x}-${w.y}`} stroke={pal.shoreline} strokeWidth={2.2} strokeLinecap="round" opacity={0.85}>
                  {!waterSet.has(`${w.x},${w.y - 1}`) && <line x1={px + 1} y1={py + 1} x2={px + CELL - 1} y2={py + 1} />}
                  {!waterSet.has(`${w.x},${w.y + 1}`) && <line x1={px + 1} y1={py + CELL - 1} x2={px + CELL - 1} y2={py + CELL - 1} />}
                  {!waterSet.has(`${w.x - 1},${w.y}`) && <line x1={px + 1} y1={py + 1} x2={px + 1} y2={py + CELL - 1} />}
                  {!waterSet.has(`${w.x + 1},${w.y}`) && <line x1={px + CELL - 1} y1={py + 1} x2={px + CELL - 1} y2={py + CELL - 1} />}
                </g>
              );
            })}
        </g>
      )}

      {/* WARM CURVED PATHS & DECALS (Mode 2) */}
      {layers.paths && (
        <g pointerEvents="none">
          {plan.layers.paths.map((p) => {
            const style = PATH_STYLE_MAP.get(p.pathId);
            const decal = p.decalId ? DECAL_MAP.get(p.decalId) : undefined;
            const hasCurve = p.roundedCorners && p.roundedCorners.length > 0;
            const px = PAD + p.x * CELL;
            const py = PAD + p.y * CELL;
            const dimmedPath = hasStepIsolation && !isInStepRegion(p.x, p.y);
            return (
              <g key={`pt-${p.x}-${p.y}`} opacity={dimmedPath ? 0.35 : 1}>
                <rect
                  x={px + 1.2}
                  y={py + 1.2}
                  width={CELL - 2.4}
                  height={CELL - 2.4}
                  rx={hasCurve ? 9 : 3}
                  fill={style?.color ?? '#d4a373'}
                  stroke={style?.stroke ?? '#9b6b42'}
                  strokeWidth={0.9}
                />
                {p.pathId === 'wood_round' && (
                  <circle
                    cx={px + CELL / 2}
                    cy={py + CELL / 2}
                    r={CELL * 0.28}
                    fill="none"
                    stroke="rgba(255,255,255,0.32)"
                    strokeWidth={1}
                  />
                )}
                {decal && (
                  <text
                    x={px + CELL / 2}
                    y={py + CELL * 0.72}
                    textAnchor="middle"
                    fontSize="11"
                    fill={decal.color}
                  >
                    {decal.symbol}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      )}

      {/* Subtle Optional Grid & Clean Frame Coordinates */}
      {layers.grid && (
        <g pointerEvents="none">
          {Array.from({ length: plan.gridWidth + 1 }, (_, i) => (
            <g key={`gx-${i}`}>
              <line
                x1={PAD + i * CELL}
                y1={PAD}
                x2={PAD + i * CELL}
                y2={PAD + plan.gridHeight * CELL}
                stroke={pal.gridLine}
                strokeWidth={0.8}
              />
              {i % 4 === 0 && i < plan.gridWidth && (
                <text
                  x={PAD + (i + 0.5) * CELL}
                  y={PAD - 12}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                  fill={pal.axisText}
                >
                  {i}
                </text>
              )}
            </g>
          ))}
          {Array.from({ length: plan.gridHeight + 1 }, (_, j) => (
            <g key={`gy-${j}`}>
              <line
                x1={PAD}
                y1={PAD + j * CELL}
                x2={PAD + plan.gridWidth * CELL}
                y2={PAD + j * CELL}
                stroke={pal.gridLine}
                strokeWidth={0.8}
              />
              {j % 4 === 0 && j < plan.gridHeight && (
                <text
                  x={PAD - 11}
                  y={PAD + (j + 0.65) * CELL}
                  textAnchor="end"
                  fontSize="9.5"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                  fill={pal.axisText}
                >
                  {j}
                </text>
              )}
            </g>
          ))}
        </g>
      )}

      {/* HIGH-DENSITY BOTANICAL GARDENS & FOREST GROVES (Mode 1 Flora Zones) */}
      {layers.objects && expandedBotanicals.length > 0 && (
        <g pointerEvents="none">
          {expandedBotanicals.map(({ zone, points }) => {
            const zx = PAD + zone.x * CELL;
            const zy = PAD + zone.y * CELL;
            const zw = zone.w * CELL;
            const zh = zone.h * CELL;
            return (
              <g key={`bz-${zone.id}`}>
                {zone.kind === 'flower_garden' && (
                  <rect
                    x={zx}
                    y={zy}
                    width={zw}
                    height={zh}
                    rx={6}
                    fill="rgba(74, 48, 28, 0.2)"
                    stroke="rgba(120, 80, 45, 0.45)"
                    strokeWidth={1.2}
                    strokeDasharray="4 3"
                  />
                )}
                {points.map((pt, idx) => {
                  const px = PAD + (pt.x + 0.5) * CELL;
                  const py = PAD + (pt.y + 0.5) * CELL;
                  if (zone.kind === 'forest_grove') {
                    return (
                      <g key={idx}>
                        <circle cx={px + 2} cy={py + 3} r={CELL * 0.72} fill="rgba(15,23,42,0.16)" />
                        <circle
                          cx={px}
                          cy={py}
                          r={CELL * 0.7}
                          fill={pt.color}
                          stroke="rgba(15,23,42,0.35)"
                          strokeWidth={1}
                          opacity={0.92}
                        />
                        <circle cx={px - 3} cy={py - 3} r={CELL * 0.28} fill="rgba(255,255,255,0.22)" />
                      </g>
                    );
                  }
                  return (
                    <g key={idx}>
                      <circle cx={px - 4} cy={py - 3} r={3.6} fill={pt.color} />
                      <circle cx={px + 4} cy={py - 2} r={3.4} fill={pt.color} opacity={0.9} />
                      <circle cx={px} cy={py + 4} r={3.5} fill={pt.color} />
                      <circle cx={px} cy={py} r={2} fill="#fef9c3" />
                    </g>
                  );
                })}
                {/* Crisp zone summary tag */}
                <rect
                  x={zx + 4}
                  y={zy + 4}
                  width={Math.min(zw - 8, 178)}
                  height={16}
                  rx={5}
                  fill="rgba(15,23,42,0.8)"
                />
                <text
                  x={zx + 10}
                  y={zy + 15}
                  fontSize="8.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                  fill="#fef08a"
                >
                  {zone.name.slice(0, 22)} · ×{points.length}
                </text>
              </g>
            );
          })}
        </g>
      )}

      {/* HAND-CRAFTED ILLUSTRATED OBJECT SPRITES (Mode 1) */}
      {layers.objects &&
        plan.layers.objects.map((obj) => (
          <ObjectSprite2D
            key={obj.id}
            obj={obj}
            x={PAD + obj.x * CELL}
            y={PAD + obj.y * CELL}
            w={obj.w * CELL}
            h={obj.h * CELL}
            season={season}
            isHighlighted={selectedObjectId === obj.id || highlightObjIds.has(obj.id)}
            dimmed={isObjectDimmed(obj)}
            onClick={(e) => {
              e.stopPropagation();
              if (editModeActive && onTileClick) {
                onTileClick(obj.x, obj.y);
              } else {
                onSelectObject(selectedObjectId === obj.id ? null : obj);
              }
            }}
          />
        ))}

      {/* CLEAN AREA LOAD CHUNK SEAMS (Badges placed neatly in outer corners — never blocking buildings!) */}
      {layers.chunks &&
        validation.chunks.map((c) => {
          const x1 = Math.max(0, c.tileBounds.x);
          const y1 = Math.max(0, c.tileBounds.y);
          const x2 = Math.min(plan.gridWidth, c.tileBounds.x + c.tileBounds.w);
          const y2 = Math.min(plan.gridHeight, c.tileBounds.y + c.tileBounds.h);
          const col = chunkStroke(c.status);
          const isLeft = c.chunkX === 0;
          const isTop = c.chunkY === 0;
          const badgeX = isLeft ? PAD + 4 : PAD + plan.gridWidth * CELL - 122;
          const badgeY = isTop ? 10 : PAD + plan.gridHeight * CELL + 10;

          return (
            <g key={`ch-${c.chunkId}`} pointerEvents="none">
              <rect
                x={PAD + x1 * CELL + 0.5}
                y={PAD + y1 * CELL + 0.5}
                width={(x2 - x1) * CELL - 1}
                height={(y2 - y1) * CELL - 1}
                fill="none"
                stroke={col}
                strokeWidth={1.8}
                strokeDasharray="7 5"
                opacity={0.72}
              />
              {/* Outer margin chunk load pill */}
              <rect
                x={badgeX}
                y={badgeY}
                width={118}
                height={18}
                rx={6}
                fill="#0f172a"
                stroke={col}
                strokeWidth={1.2}
              />
              <text
                x={badgeX + 59}
                y={badgeY + 12.2}
                textAnchor="middle"
                fontSize="9"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
                fill={col === '#16a34a' ? '#4ade80' : col === '#ea580c' ? '#fb923c' : '#f87171'}
              >
                {c.chunkId} · {c.usedLoad.toFixed(0)}/{c.cap}
              </text>
            </g>
          );
        })}

      {/* ACTIVE LEGO STEP CALLOUT BOX */}
      {activeStep?.tileRegion && (
        <rect
          x={PAD + activeStep.tileRegion.x * CELL - 1}
          y={PAD + activeStep.tileRegion.y * CELL - 1}
          width={activeStep.tileRegion.w * CELL + 2}
          height={activeStep.tileRegion.h * CELL + 2}
          rx={8}
          fill="rgba(14, 165, 233, 0.14)"
          stroke="#0284c7"
          strokeWidth={3}
          strokeDasharray="8 4"
          pointerEvents="none"
        />
      )}

      {/* Interactive Invisible Hover Tile Layer */}
      <g>
        {Array.from({ length: plan.gridHeight }, (_, y) =>
          Array.from({ length: plan.gridWidth }, (_, x) => {
            const isHov = hoveredTile?.x === x && hoveredTile?.y === y;
            return (
              <rect
                key={`hit-${x}-${y}`}
                x={PAD + x * CELL}
                y={PAD + y * CELL}
                width={CELL}
                height={CELL}
                fill={isHov ? 'rgba(14,165,233,0.24)' : 'transparent'}
                stroke={isHov ? '#0284c7' : 'none'}
                strokeWidth={1.6}
                onMouseEnter={() => onHoverTile({ x, y })}
                onClick={() => {
                  if (editModeActive && onTileClick) {
                    onTileClick(x, y);
                    return;
                  }
                  const found =
                    plan.layers.objects.find(
                      (o) => x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h
                    ) ?? null;
                  onSelectObject(found);
                }}
              />
            );
          })
        )}
      </g>

      {/* Subtle Elevation Tooltip on Hovered Raised Tile */}
      {hoveredTile && (elevMap.get(`${hoveredTile.x},${hoveredTile.y}`) ?? plan.baseLayer) > plan.baseLayer && (
        <g pointerEvents="none">
          <rect
            x={PAD + hoveredTile.x * CELL - 10}
            y={PAD + hoveredTile.y * CELL - 20}
            width={44}
            height={16}
            rx={4}
            fill="#0f172a"
          />
          <text
            x={PAD + hoveredTile.x * CELL + 12}
            y={PAD + hoveredTile.y * CELL - 9}
            textAnchor="middle"
            fontSize="8.5"
            fontFamily="JetBrains Mono, monospace"
            fill="#7dd3fc"
          >
            L{elevMap.get(`${hoveredTile.x},${hoveredTile.y}`)}
          </text>
        </g>
      )}
    </svg>
  );
};
