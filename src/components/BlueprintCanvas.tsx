import React, { useMemo, useRef, useState } from 'react';
import {
  Box,
  Check,
  Droplets,
  Globe,
  Layers,
  Map as MapIcon,
  Maximize2,
  Moon,
  Mountain,
  Move,
  Paintbrush,
  Pencil,
  PlusSquare,
  Redo2,
  SlidersHorizontal,
  Snowflake,
  Sun,
  Trees,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { PETIT_PLANET_PACK } from '../data/petitPlanetPack';
import type { PlanetWideReport } from '../engine/planetAggregator';
import {
  adjustElevationTile,
  moveObject,
  placeCatalogItem,
  togglePathTile,
  toggleWaterTile,
} from '../engine/planEditor';
import { getLocalAndWorldChunk } from '../engine/validator';
import type {
  BlueprintPlan,
  CatalogItem,
  ManualStep,
  PlacedObject,
  PlanetDistrict,
  PlanetMasterPlan,
  ValidationReport,
} from '../types/blueprint';
import {
  BlueprintDiorama3D,
  type CameraPreset,
  type LightingMood,
} from './BlueprintDiorama3D';
import { BlueprintMap2D, type LayerVisibility } from './BlueprintMap2D';
import type { SeasonTheme } from './ObjectSprites2D';
import { PlanetCanvas1to1 } from './PlanetCanvas1to1';

export type ViewMode = 'planet' | '3d' | '2d';
type EditTool = 'move' | 'stamp' | 'path' | 'cliff_up' | 'cliff_down' | 'water' | 'waterfall';

interface BlueprintCanvasProps {
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  masterPlan: PlanetMasterPlan;
  allPlans: BlueprintPlan[];
  planetReport: PlanetWideReport;
  plan: BlueprintPlan;
  validation: ValidationReport;
  catalog: CatalogItem[];
  activeStep: ManualStep | null;
  selectedObjectId: string | null;
  onSelectObject: (obj: PlacedObject | null) => void;
  onUpdatePlan: (nextPlan: BlueprintPlan) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  generatingDistrictId: string | null;
  batchProgress: { current: number; total: number; label: string } | null;
  onOpenDistrictBlueprint: (district: PlanetDistrict) => void;
  onGenerateDistrict: (district: PlanetDistrict) => void;
  onGenerateAllRemaining: () => void;
  onOpenPlanetAudit: () => void;
  chunkSizeOverride?: number;
  screenshotUnderlay?: string | null;
}

const PATH_COLOR_MAP = new Map(PETIT_PLANET_PACK.paths.map((p) => [p.id, p]));
const DECAL_MAP = new Map(PETIT_PLANET_PACK.decals.map((d) => [d.id, d]));

export const BlueprintCanvas: React.FC<BlueprintCanvasProps> = ({
  viewMode,
  onChangeViewMode,
  masterPlan,
  allPlans,
  planetReport,
  plan,
  validation,
  catalog,
  activeStep,
  selectedObjectId,
  onSelectObject,
  onUpdatePlan,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  generatingDistrictId,
  batchProgress,
  onOpenDistrictBlueprint,
  onGenerateDistrict,
  onGenerateAllRemaining,
  onOpenPlanetAudit,
  chunkSizeOverride,
  screenshotUnderlay,
}) => {
  const [season, setSeason] = useState<SeasonTheme>('meadow');
  const [lightingMood, setLightingMood] = useState<LightingMood>('day');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('planetmaker');
  const [cameraPresetTrigger, setCameraPresetTrigger] = useState(0);
  const [layersOpen, setLayersOpen] = useState(false);

  // Direct Edit & Rebalance state
  const [editMode, setEditMode] = useState(false);
  const [editTool, setEditTool] = useState<EditTool>('move');
  const [stampCatalogId, setStampCatalogId] = useState<string>('stone_lantern');
  const [paintPathId, setPaintPathId] = useState<string>('wood_round');
  const [paintRoundCorner, setPaintRoundCorner] = useState<boolean>(false);

  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [showUnderlay, setShowUnderlay] = useState(true);
  const [underlayOpacity, setUnderlayOpacity] = useState(0.28);
  const panStart = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  const [layers, setLayers] = useState<LayerVisibility>({
    water: true,
    elevation: true,
    paths: true,
    objects: true,
    chunks: true,
    grid: true,
  });

  const [hoveredTile, setHoveredTile] = useState<{ x: number; y: number } | null>(null);
  const effectiveChunkSize = chunkSizeOverride ?? plan.chunkSize;

  const elevMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of plan.layers.elevation) m.set(`${e.x},${e.y}`, e.layer);
    return m;
  }, [plan]);

  const waterMap = useMemo(() => {
    const m = new Map<string, (typeof plan.layers.water)[number]>();
    for (const w of plan.layers.water) m.set(`${w.x},${w.y}`, w);
    return m;
  }, [plan]);

  const pathMap = useMemo(() => {
    const m = new Map<string, (typeof plan.layers.paths)[number]>();
    for (const p of plan.layers.paths) m.set(`${p.x},${p.y}`, p);
    return m;
  }, [plan]);

  const hoveredObject = useMemo(() => {
    if (!hoveredTile) return null;
    return (
      plan.layers.objects.find(
        (o) =>
          hoveredTile.x >= o.x &&
          hoveredTile.x < o.x + o.w &&
          hoveredTile.y >= o.y &&
          hoveredTile.y < o.y + o.h
      ) ?? null
    );
  }, [hoveredTile, plan.layers.objects]);

  const hoveredChunkInfo = useMemo(() => {
    if (!hoveredTile) return null;
    const info = getLocalAndWorldChunk(plan, hoveredTile.x, hoveredTile.y, effectiveChunkSize);
    const summary = validation.chunks.find((c) => c.chunkId === info.chunkId) ?? null;
    return { info, summary };
  }, [hoveredTile, plan, effectiveChunkSize, validation.chunks]);
  const hoveredChunk = hoveredChunkInfo?.summary ?? null;

  const toggleLayer = (key: keyof LayerVisibility) =>
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));

  const triggerPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    setCameraPresetTrigger((n) => n + 1);
  };

  const handleToggleEditMode = () => {
    setEditMode((prev) => {
      const next = !prev;
      if (next) onChangeViewMode('2d');
      return next;
    });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (viewMode !== '2d' || editMode || e.button !== 0) return;
    setIsPanning(true);
    panStart.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (viewMode !== '2d' || !isPanning || !panStart.current) return;
    const dx = e.clientX - panStart.current.x;
    const dy = e.clientY - panStart.current.y;
    setPan({ x: panStart.current.px + dx, y: panStart.current.py + dy });
  };

  const handleMouseUp = () => {
    setIsPanning(false);
    panStart.current = null;
  };

  const handleEditTileClick = (x: number, y: number) => {
    if (editTool === 'move') {
      const clickedObj =
        plan.layers.objects.find(
          (o) => x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h
        ) ?? null;
      if (clickedObj) {
        onSelectObject(selectedObjectId === clickedObj.id ? null : clickedObj);
        return;
      }
      if (selectedObjectId) {
        const nextPlan = moveObject(plan, selectedObjectId, x, y);
        onUpdatePlan(nextPlan);
        const moved = nextPlan.layers.objects.find((o) => o.id === selectedObjectId) ?? null;
        onSelectObject(moved);
      }
      return;
    }
    if (editTool === 'stamp') {
      const item = catalog.find((c) => c.id === stampCatalogId) ?? catalog[0];
      if (!item) return;
      const { plan: nextPlan, placed } = placeCatalogItem(plan, item, x, y);
      onUpdatePlan(nextPlan);
      onSelectObject(placed);
      return;
    }
    if (editTool === 'path') {
      onUpdatePlan(togglePathTile(plan, x, y, paintPathId, paintRoundCorner));
      return;
    }
    if (editTool === 'cliff_up') {
      onUpdatePlan(adjustElevationTile(plan, x, y, 1));
      return;
    }
    if (editTool === 'cliff_down') {
      onUpdatePlan(adjustElevationTile(plan, x, y, -1));
      return;
    }
    if (editTool === 'water') {
      onUpdatePlan(toggleWaterTile(plan, x, y, 'river'));
      return;
    }
    if (editTool === 'waterfall') {
      onUpdatePlan(toggleWaterTile(plan, x, y, 'waterfall'));
    }
  };

  const hiddenLayersCount = Object.values(layers).filter((v) => !v).length;

  return (
    <div className="flex flex-col h-full bg-[#09090b] overflow-hidden">
      {/* Crisp Minimalist 40px Viewport Sub-Bar */}
      <div className="relative z-30 flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-white/[0.07] bg-[#0e0e11]">
        {/* Left: Segmented View Switcher + Season + Context */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-[#161619] p-0.5 border border-white/[0.07]">
            <button
              type="button"
              onClick={() => {
                setEditMode(false);
                onChangeViewMode('planet');
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer ${
                viewMode === 'planet'
                  ? 'bg-white text-zinc-950 shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              Atlas 1:1
            </button>
            <button
              type="button"
              onClick={() => {
                setEditMode(false);
                onChangeViewMode('3d');
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer ${
                viewMode === '3d'
                  ? 'bg-white text-zinc-950 shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              3D
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('2d')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer ${
                viewMode === '2d'
                  ? 'bg-white text-zinc-950 shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              2D Grid
            </button>
          </div>

          <div className="h-4 w-px bg-white/[0.08] hidden sm:block" />

          {/* Season Toggle */}
          <div className="inline-flex rounded-lg bg-[#161619] p-0.5 border border-white/[0.07]">
            <button
              type="button"
              onClick={() => setSeason('meadow')}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                season === 'meadow'
                  ? 'bg-[#26262b] text-white'
                  : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              <Trees className="w-3 h-3" />
              Meadow
            </button>
            <button
              type="button"
              onClick={() => setSeason('winter')}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                season === 'winter'
                  ? 'bg-[#26262b] text-white'
                  : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              <Snowflake className="w-3 h-3" />
              Winter
            </button>
          </div>

          {/* Context Action: Day/Twilight (3D) or Edit Map (2D) */}
          {viewMode === '3d' && (
            <button
              type="button"
              onClick={() => setLightingMood((m) => (m === 'day' ? 'twilight' : 'day'))}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#161619] text-zinc-300 border border-white/[0.08] hover:text-white hover:bg-[#1f1f24] transition cursor-pointer"
            >
              {lightingMood === 'day' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-zinc-400" /> Day
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-zinc-200" /> Twilight
                </>
              )}
            </button>
          )}

          {viewMode === '2d' && (
            <button
              type="button"
              onClick={handleToggleEditMode}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition cursor-pointer ${
                editMode
                  ? 'bg-white text-zinc-950 border-white'
                  : 'bg-[#161619] text-zinc-300 border-white/[0.08] hover:text-white hover:bg-[#1f1f24]'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
              {editMode ? 'Editing' : 'Edit'}
            </button>
          )}
        </div>

        {/* Right: Camera / Zoom + Layers Popover */}
        <div className="flex items-center gap-1.5">
          {viewMode === '3d' && (
            <div className="hidden sm:flex items-center gap-0.5 rounded-lg bg-[#161619] p-0.5 border border-white/[0.07]">
              {(
                [
                  ['planetmaker', 'Isometric'],
                  ['hero', 'Hero'],
                  ['topdown', 'Top'],
                ] as const
              ).map(([preset, label]) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => triggerPreset(preset)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                    cameraPreset === preset
                      ? 'bg-[#26262b] text-white'
                      : 'text-zinc-500 hover:text-zinc-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {viewMode === '2d' && (
            <div className="flex items-center gap-1">
              {screenshotUnderlay && (
                <div className="flex items-center gap-1.5 mr-1 px-2 py-1 rounded-lg bg-[#161619] border border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setShowUnderlay((v) => !v)}
                    className="text-[11px] text-zinc-200 font-medium cursor-pointer"
                  >
                    {showUnderlay ? 'Ref ON' : 'Ref OFF'}
                  </button>
                  {showUnderlay && (
                    <input
                      type="range"
                      min={0.1}
                      max={0.75}
                      step={0.05}
                      value={underlayOpacity}
                      onChange={(e) => setUnderlayOpacity(Number(e.target.value))}
                      className="w-12 accent-white"
                    />
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
                className="p-1.5 rounded-lg bg-[#161619] hover:bg-[#222227] text-zinc-400 hover:text-zinc-100 border border-white/[0.08] cursor-pointer"
                title="Zoom out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
                className="p-1.5 rounded-lg bg-[#161619] hover:bg-[#222227] text-zinc-400 hover:text-zinc-100 border border-white/[0.08] cursor-pointer"
                title="Zoom in"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className="p-1.5 rounded-lg bg-[#161619] hover:bg-[#222227] text-zinc-400 hover:text-zinc-100 border border-white/[0.08] cursor-pointer"
                title="Reset view"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Clean Collapsible Layers Popover */}
          {viewMode !== 'planet' && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setLayersOpen((o) => !o)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                  layersOpen || hiddenLayersCount > 0
                    ? 'bg-[#26262b] text-white border-white/[0.16]'
                    : 'bg-[#161619] text-zinc-300 border-white/[0.08] hover:text-white hover:bg-[#1f1f24]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Layers
                {hiddenLayersCount > 0 && (
                  <span className="font-mono text-[10px] text-zinc-300">
                    {6 - hiddenLayersCount}/6
                  </span>
                )}
              </button>

              {layersOpen && (
                <div className="absolute right-0 mt-1.5 w-52 rounded-xl border border-white/[0.12] bg-[#141417]/98 backdrop-blur-xl shadow-2xl p-1.5 space-y-0.5 z-40">
                  {(
                    [
                      ['water', 'Water & Falls [4]'],
                      ['elevation', 'Cliffs & Layers [3]'],
                      ['paths', 'Paths & Decals [2]'],
                      ['objects', 'Items & Flora [1]'],
                      ['chunks', 'Area Load Chunks'],
                      ['grid', 'Tile Grid'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleLayer(key)}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
                    >
                      <span>{label}</span>
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center border ${
                          layers[key]
                            ? 'bg-white border-white text-zinc-950'
                            : 'border-white/20'
                        }`}
                      >
                        {layers[key] && <Check className="w-3 h-3" />}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Conditional Direct Edit Palette (Only shown when actively editing 2D Map!) */}
      {editMode && viewMode === '2d' && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-white/[0.08] bg-[#141417]">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                ['move', 'Move', Move],
                ['stamp', 'Stamp', PlusSquare],
                ['path', 'Path', Paintbrush],
                ['cliff_up', 'Cliff +1', Mountain],
                ['cliff_down', 'Cliff -1', Mountain],
                ['water', 'River', Droplets],
                ['waterfall', 'Waterfall', Droplets],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setEditTool(id)}
                className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition cursor-pointer ${
                  editTool === id
                    ? 'bg-white text-zinc-950 border-white'
                    : 'bg-[#1b1b1f] text-zinc-300 border-white/[0.07] hover:text-white'
                }`}
              >
                <Icon className="w-3 h-3" />
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {editTool === 'stamp' && (
              <select
                aria-label="Catalog item to stamp"
                value={stampCatalogId}
                onChange={(e) => setStampCatalogId(e.target.value)}
                className="rounded-md bg-[#1b1b1f] border border-white/[0.12] px-2 py-1 text-[11px] text-zinc-100 max-w-[180px]"
              >
                {catalog
                  .filter((c) => c.id !== 'luca_arbor')
                  .map((c) => (
                    <option key={c.id} value={c.id} className="bg-[#111113]">
                      {c.name} ({c.w}×{c.h})
                    </option>
                  ))}
              </select>
            )}
            {editTool === 'path' && (
              <>
                <select
                  aria-label="Path material"
                  value={paintPathId}
                  onChange={(e) => setPaintPathId(e.target.value)}
                  className="rounded-md bg-[#1b1b1f] border border-white/[0.12] px-2 py-1 text-[11px] text-zinc-100"
                >
                  {PETIT_PLANET_PACK.paths.map((p) => (
                    <option key={p.id} value={p.id} className="bg-[#111113]">
                      {p.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setPaintRoundCorner((r) => !r)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
                    paintRoundCorner
                      ? 'bg-white text-zinc-950 border-white'
                      : 'bg-[#1b1b1f] text-zinc-400 border-white/[0.08]'
                  }`}
                >
                  Refine Edges [3]
                </button>
              </>
            )}
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              title="Undo"
              className="p-1.5 rounded-md bg-[#1b1b1f] hover:bg-[#26262b] text-zinc-200 border border-white/[0.08] disabled:opacity-35 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              title="Redo"
              className="p-1.5 rounded-md bg-[#1b1b1f] hover:bg-[#26262b] text-zinc-200 border border-white/[0.08] disabled:opacity-35 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Viewport Stage */}
      <div
        className={`relative flex-1 overflow-hidden select-none ${
          viewMode === '2d'
            ? isPanning
              ? 'cursor-grabbing bg-[#cfe1c8]'
              : season === 'winter'
                ? 'cursor-grab bg-[#d5e6f5]'
                : 'cursor-grab bg-[#d4e5cb]'
            : 'bg-[#09090b]'
        }`}
        onClick={() => layersOpen && setLayersOpen(false)}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          handleMouseUp();
          setHoveredTile(null);
        }}
      >
        {/* Active Step Spotlight Pill (only in 2D / 3D views) */}
        {activeStep && viewMode !== 'planet' && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 max-w-lg w-[92%] sm:w-auto rounded-full bg-[#111113]/92 border border-white/[0.12] px-3.5 py-1.5 shadow-xl backdrop-blur-xl">
            <div className="flex items-center gap-2 text-[11px] font-medium text-zinc-300">
              <Layers className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <span className="text-white font-medium truncate max-w-[260px]">
                {activeStep.title}
              </span>
              {activeStep.layerTarget !== undefined && (
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/[0.08] text-zinc-200 shrink-0">
                  L{activeStep.layerTarget}
                </span>
              )}
            </div>
          </div>
        )}

        {viewMode === 'planet' ? (
          <PlanetCanvas1to1
            masterPlan={masterPlan}
            plans={allPlans}
            planetReport={planetReport}
            activePlanId={plan.id}
            season={season}
            generatingDistrictId={generatingDistrictId}
            batchProgress={batchProgress}
            onOpenDistrictBlueprint={onOpenDistrictBlueprint}
            onGenerateDistrict={onGenerateDistrict}
            onGenerateAllRemaining={onGenerateAllRemaining}
            onOpenPlanetAudit={onOpenPlanetAudit}
          />
        ) : viewMode === '3d' ? (
          <BlueprintDiorama3D
            plan={plan}
            validation={validation}
            layers={layers}
            season={season}
            lightingMood={lightingMood}
            cameraPreset={cameraPreset}
            cameraPresetTrigger={cameraPresetTrigger}
            activeStep={activeStep}
            selectedObjectId={selectedObjectId}
            onHoverTile={setHoveredTile}
            onSelectObject={onSelectObject}
          />
        ) : (
          <div
            className="w-full h-full flex items-center justify-center p-2"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'center center',
              transition: isPanning ? 'none' : 'transform 120ms ease-out',
            }}
          >
            <BlueprintMap2D
              plan={plan}
              validation={validation}
              layers={layers}
              season={season}
              activeStep={activeStep}
              selectedObjectId={selectedObjectId}
              hoveredTile={hoveredTile}
              onHoverTile={setHoveredTile}
              onSelectObject={onSelectObject}
              onTileClick={handleEditTileClick}
              editModeActive={editMode}
              screenshotUnderlay={screenshotUnderlay}
              showUnderlay={showUnderlay}
              underlayOpacity={underlayOpacity}
            />
          </div>
        )}

        {/* Minimal Bottom Live Telemetry Strip (in 3D & 2D modes) */}
        {viewMode !== 'planet' && (
          <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#0e0e11]/90 border border-white/[0.09] px-3 py-1.5 text-xs backdrop-blur-xl shadow-lg">
            {hoveredTile ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-zinc-100 font-medium">
                  ({hoveredTile.x}, {hoveredTile.y})
                </span>
                <span className="font-mono text-zinc-400">
                  L{elevMap.get(`${hoveredTile.x},${hoveredTile.y}`) ?? plan.baseLayer}
                </span>
                {hoveredChunk && (
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-300">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        hoveredChunk.status === 'exceeded'
                          ? 'bg-rose-400'
                          : hoveredChunk.status === 'warning'
                            ? 'bg-amber-400'
                            : 'bg-emerald-400'
                      }`}
                    />
                    {hoveredChunk.chunkId} · {hoveredChunk.usedLoad.toFixed(0)}/{hoveredChunk.cap}
                    {hoveredChunkInfo?.info.isBeach ? ' · Beach' : ''}
                  </span>
                )}
                {hoveredObject ? (
                  <span className="text-zinc-100 font-medium">
                    {hoveredObject.name}{' '}
                    <span className="text-zinc-500 font-mono text-[11px]">
                      {hoveredObject.w}×{hoveredObject.h}
                    </span>
                  </span>
                ) : waterMap.has(`${hoveredTile.x},${hoveredTile.y}`) ? (
                  <span className="text-zinc-300">
                    Water ({waterMap.get(`${hoveredTile.x},${hoveredTile.y}`)?.kind})
                  </span>
                ) : pathMap.has(`${hoveredTile.x},${hoveredTile.y}`) ? (
                  <span className="text-zinc-300">
                    {PATH_COLOR_MAP.get(pathMap.get(`${hoveredTile.x},${hoveredTile.y}`)!.pathId)?.name}
                    {pathMap.get(`${hoveredTile.x},${hoveredTile.y}`)?.decalId &&
                      ` + ${DECAL_MAP.get(pathMap.get(`${hoveredTile.x},${hoveredTile.y}`)!.decalId!)?.name}`}
                  </span>
                ) : (
                  <span className="text-zinc-500">Open ground</span>
                )}
              </div>
            ) : (
              <div className="text-[11px] text-zinc-400">
                {viewMode === '3d'
                  ? 'Drag to orbit · Scroll to zoom · Click any object to inspect or nudge'
                  : editMode
                    ? 'Click to place, move across chunk seams, or sculpt cliffs & water'
                    : 'Hover any tile for coordinates and Area Load · Select a Guide step to isolate'}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
