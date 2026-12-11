import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  Film,
  Globe,
  Home,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  Loader2,
  Sparkles,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { PETIT_PLANET_PACK } from '../data/petitPlanetPack';
import type {
  AISettings,
  BlueprintPlan,
  CatalogItem,
  GamePack,
  PlanetMasterPlan,
  ProTrick,
  ProgressionTier,
  ValidationReport,
} from '../types/blueprint';
import { ProTrickLibraryPanel } from './ProTrickLibraryPanel';
import { ReverseEngineerPanel } from './ReverseEngineerPanel';

interface DesignStudioPanelProps {
  activePack: GamePack;
  masterPlan: PlanetMasterPlan;
  currentPlan: BlueprintPlan;
  settings: AISettings;
  customCatalog: CatalogItem[];
  proTricks: ProTrick[];
  onToggleTrick: (trickId: string) => void;
  onSetAllTricksEnabled: (enabled: boolean) => void;
  onAddTricksBatch: (tricks: Omit<ProTrick, 'id'>[]) => void;
  onDeleteTrick: (trickId: string) => void;
  onSaveExtractedTrick: (trickText: string, creatorName?: string) => void;
  envStatus: { hasEnvGemini: boolean; hasEnvClaude: boolean };
  onMasterPlanCreated: (masterPlan: PlanetMasterPlan, autoBuildCenter: boolean) => void;
  onDistrictPlanGenerated: (plan: BlueprintPlan) => void;
  onPlanPolished: (polished: BlueprintPlan) => void;
  onScreenshotUnderlayChange: (dataUrl: string | null) => void;
  screenshotUnderlay: string | null;
  onOpenSettings: () => void;
}

const PLANET_IDEA_CHIPS = [
  'Elden Ring Lands Between — golden Erdtree central plaza, Limgrave waterfalls north, Liurnia botanical lakes west, and a coastal lantern harbor south',
  'Cozy Studio Ghibli countryside — terraced waterfall tea sanctuary, rainbow flower gardens, warm bakery village, and sunset palm boardwalk',
  'Enchanted Starlight Winter Kingdom — glowing frost plaza, alpine pine ridges, lantern campfire village, and snowy coastal market',
];

export const DesignStudioPanel: React.FC<DesignStudioPanelProps> = ({
  activePack,
  masterPlan,
  currentPlan,
  settings,
  customCatalog,
  proTricks,
  onToggleTrick,
  onSetAllTricksEnabled,
  onAddTricksBatch,
  onDeleteTrick,
  onSaveExtractedTrick,
  envStatus,
  onMasterPlanCreated,
  onDistrictPlanGenerated,
  onPlanPolished,
  onScreenshotUnderlayChange,
  screenshotUnderlay,
  onOpenSettings,
}) => {
  const [studioMode, setStudioMode] = useState<'prompt' | 'steal' | 'library'>('prompt');
  const [designScope, setDesignScope] = useState<'entire_planet' | 'current_district'>(
    'entire_planet'
  );
  const [prompt, setPrompt] = useState(masterPlan.masterPrompt);
  const [tier, setTier] = useState<ProgressionTier>(currentPlan.progressionTier);
  const [totalNeighbors, setTotalNeighbors] = useState<number>(masterPlan.totalNeighborHouses);
  const [autoBuildCenter, setAutoBuildCenter] = useState<boolean>(true);

  const [busy, setBusy] = useState(false);
  const [polishing, setPolishing] = useState(false);
  const [generatingVibe, setGeneratingVibe] = useState(false);
  const [vibeImage, setVibeImage] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Collapsible advanced drawers (clean by default!)
  const [openAdvanced, setOpenAdvanced] = useState<'none' | 'ref' | 'json'>('none');

  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const hasAnyKey =
    Boolean(settings.geminiApiKey) ||
    Boolean(settings.claudeApiKey) ||
    envStatus.hasEnvGemini ||
    envStatus.hasEnvClaude;

  const activeTricksCount = proTricks.filter((t) => t.enabled).length;

  const handleRunPrimary = async () => {
    if (!prompt.trim()) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);

    try {
      if (designScope === 'entire_planet') {
        const resp = await fetch('/api/ai/plan-planet', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt,
            tier,
            totalNeighborHouses: totalNeighbors,
            proTricks,
            preferredProvider: settings.preferredProvider,
            geminiApiKey: settings.geminiApiKey,
            claudeApiKey: settings.claudeApiKey,
            geminiModel: settings.geminiModel,
            claudeModel: settings.claudeModel,
          }),
        });
        const data = (await resp.json()) as {
          masterPlan?: PlanetMasterPlan;
          providerUsed?: string;
          error?: string;
        };
        if (!resp.ok || !data.masterPlan) {
          throw new Error(data.error || 'Could not design full planet plan.');
        }
        setStatusMsg(
          `Planned "${data.masterPlan.name}" across 6 connected districts (${data.providerUsed}).${
            autoBuildCenter ? ' Now building Central Hub…' : ' Click any district on the 1:1 map to build it!'
          }`
        );
        onMasterPlanCreated(data.masterPlan, autoBuildCenter);
      } else {
        const resp = await fetch('/api/ai/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt,
            tier,
            screenshotDataUrl: screenshotUnderlay ?? undefined,
            chunkSize: settings.chunkSizeOverride,
            safeLoadTarget: settings.safeLoadTarget,
            customCatalog,
            gamePack: activePack,
            planetRegion: currentPlan.planetRegion,
            proTricks,
            neighborCount: Math.min(totalNeighbors, 4),
            preferredProvider: settings.preferredProvider,
            geminiApiKey: settings.geminiApiKey,
            claudeApiKey: settings.claudeApiKey,
            geminiModel: settings.geminiModel,
            geminiThinkingLevel: settings.geminiThinkingLevel,
            claudeModel: settings.claudeModel,
          }),
        });
        const data = (await resp.json()) as {
          plan?: BlueprintPlan;
          providerUsed?: string;
          repaired?: boolean;
          validation?: ValidationReport;
          error?: string;
        };
        if (!resp.ok || !data.plan) {
          throw new Error(data.error || 'Failed to generate district blueprint.');
        }
        setStatusMsg(
          `Generated "${data.plan.title}" via ${data.providerUsed?.toUpperCase()}${
            data.repaired ? ' · Auto-Repaired' : ''
          } (Score ${data.validation?.score ?? '--'}/100)`
        );
        onDistrictPlanGenerated(data.plan);
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleMasterPolish = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setPolishing(true);
    try {
      const resp = await fetch('/api/ai/polish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan: currentPlan,
          chunkSize: settings.chunkSizeOverride,
          safeLoadTarget: settings.safeLoadTarget,
          customCatalog,
          proTricks,
          preferredProvider: settings.preferredProvider,
          geminiApiKey: settings.geminiApiKey,
          claudeApiKey: settings.claudeApiKey,
          geminiModel: settings.geminiModel,
          geminiThinkingLevel: settings.geminiThinkingLevel,
          claudeModel: settings.claudeModel,
        }),
      });
      const data = (await resp.json()) as {
        plan?: BlueprintPlan;
        providerUsed?: string;
        validation?: ValidationReport;
        error?: string;
      };
      if (!resp.ok || !data.plan) {
        throw new Error(data.error || 'Finishing Touches pass failed.');
      }
      setStatusMsg(
        `Added visual weight & finishing touches (${data.providerUsed} · Score ${
          data.validation?.score ?? '--'
        }/100)`
      );
      onPlanPolished(data.plan);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setPolishing(false);
    }
  };

  const handleVibeCheck = async () => {
    if (!prompt.trim()) return;
    setErrorMsg(null);
    setGeneratingVibe(true);
    try {
      const resp = await fetch('/api/ai/vibe-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          tier,
          geminiApiKey: settings.geminiApiKey,
        }),
      });
      const data = (await resp.json()) as { imageDataUrl?: string; error?: string };
      if (!resp.ok || !data.imageDataUrl) {
        throw new Error(data.error || 'Could not generate moodboard.');
      }
      setVibeImage(data.imageDataUrl);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setGeneratingVibe(false);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(currentPlan, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentPlan.id}.petit-blueprint.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as BlueprintPlan;
        if (!parsed.layers || !parsed.gridWidth) {
          throw new Error('Not a valid Petit Planet Blueprint JSON.');
        }
        onDistrictPlanGenerated({ ...parsed, source: 'imported' });
        setStatusMsg(`Imported "${parsed.title}".`);
        setErrorMsg(null);
      } catch (err) {
        setErrorMsg((err as Error).message);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-4">
      {/* Clean Top Sub-Switch: Prompt | Steal Build | Pro Library */}
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-900/90 p-1 border border-slate-800">
        <button
          type="button"
          onClick={() => setStudioMode('prompt')}
          className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
            studioMode === 'prompt'
              ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Wand2 className="w-3.5 h-3.5 shrink-0" />
          Prompt
        </button>
        <button
          type="button"
          onClick={() => setStudioMode('steal')}
          className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
            studioMode === 'steal'
              ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Film className="w-3.5 h-3.5 shrink-0" />
          Steal Build
        </button>
        <button
          type="button"
          onClick={() => setStudioMode('library')}
          className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
            studioMode === 'library'
              ? 'bg-amber-500/20 text-amber-200 border border-amber-400/45'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Lightbulb className="w-3.5 h-3.5 shrink-0" />
          Pro Library ({activeTricksCount})
        </button>
      </div>

      {!hasAnyKey && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 px-3 py-2 flex items-center justify-between gap-2 text-xs">
          <span className="text-amber-200">Add a Gemini or Claude key to run live AI</span>
          <button
            type="button"
            onClick={onOpenSettings}
            className="font-bold text-sky-300 hover:text-sky-200 underline shrink-0 cursor-pointer"
          >
            Settings
          </button>
        </div>
      )}

      {studioMode === 'library' ? (
        <ProTrickLibraryPanel
          proTricks={proTricks}
          settings={settings}
          onToggleTrick={onToggleTrick}
          onSetAllTricksEnabled={onSetAllTricksEnabled}
          onAddTricksBatch={onAddTricksBatch}
          onDeleteTrick={onDeleteTrick}
        />
      ) : studioMode === 'steal' ? (
        <ReverseEngineerPanel
          currentPlan={currentPlan}
          settings={settings}
          customCatalog={customCatalog}
          targetRegion={
            currentPlan.planetRegion ?? {
              startChunkX: 4,
              startChunkY: 4,
              chunksW: 2,
              chunksH: 2,
              label: 'Central Luca Plaza',
            }
          }
          proTricks={proTricks}
          onSaveTrickToLibrary={onSaveExtractedTrick}
          onPlanGenerated={onDistrictPlanGenerated}
        />
      ) : (
        <div className="space-y-3.5">
          {/* Scope Selector: Entire Planet (1 Prompt) vs Current District */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDesignScope('entire_planet')}
              className={`text-left rounded-xl border p-2.5 transition cursor-pointer ${
                designScope === 'entire_planet'
                  ? 'bg-sky-500/15 border-sky-400/60 text-slate-100'
                  : 'bg-slate-900/50 border-slate-800 text-slate-400 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <Globe className="w-3.5 h-3.5 text-sky-400" />
                Entire Planet ★
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                1 prompt → 6 connected districts across 10×8.5
              </div>
            </button>

            <button
              type="button"
              onClick={() => setDesignScope('current_district')}
              className={`text-left rounded-xl border p-2.5 transition cursor-pointer ${
                designScope === 'current_district'
                  ? 'bg-sky-500/15 border-sky-400/60 text-slate-100'
                  : 'bg-slate-900/50 border-slate-800 text-slate-400 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <Layers className="w-3.5 h-3.5 text-emerald-400" />
                Current District
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                {currentPlan.planetRegion?.label ?? 'Active 32×32 zone'}
              </div>
            </button>
          </div>

          {/* Main Single Prompt Card */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/65 p-3.5 space-y-3">
            <div>
              <label className="text-xs font-bold text-slate-200 block mb-1.5">
                {designScope === 'entire_planet'
                  ? 'Describe Your Entire Dream Planet'
                  : 'Describe This District'}
              </label>
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g., Turn my entire planet into an Elden Ring kingdom with golden terraces, waterfalls, botanical gardens, and a lantern coastal harbor..."
                className="w-full rounded-xl bg-slate-950/80 border border-slate-700/80 focus:border-sky-400 focus:outline-none p-2.5 text-xs text-slate-100 placeholder-slate-500 resize-none leading-relaxed"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {PLANET_IDEA_CHIPS.map((idea, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setPrompt(idea)}
                    className="text-[10px] px-2 py-1 rounded-md bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 border border-slate-700/50 cursor-pointer"
                  >
                    {idx === 0 ? 'Elden Ring' : idx === 1 ? 'Ghibli World' : 'Winter Kingdom'}
                  </button>
                ))}
              </div>
            </div>

            {/* Compact Tier Pills + Neighbor Count */}
            <div className="space-y-2.5 pt-2 border-t border-slate-800/80">
              <div className="grid grid-cols-3 gap-1.5">
                {PETIT_PLANET_PACK.tiers.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTier(t.id)}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      tier === t.id
                        ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                        : 'bg-slate-950/50 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                    title={t.summary}
                  >
                    {t.id === 'early'
                      ? 'Early'
                      : t.id === 'mid_lv14'
                        ? 'Lv. 14'
                        : 'Endgame Lv. 23+'}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 text-slate-300">
                  <Home className="w-3.5 h-3.5 text-amber-400" />
                  {designScope === 'entire_planet' ? 'Total Neighbor Houses:' : 'Neighbors Here:'}
                  <strong className="font-mono text-amber-300">{totalNeighbors}</strong>
                </span>
                <input
                  type="range"
                  min={0}
                  max={designScope === 'entire_planet' ? 11 : 5}
                  value={Math.min(totalNeighbors, designScope === 'entire_planet' ? 11 : 5)}
                  onChange={(e) => setTotalNeighbors(Number(e.target.value))}
                  className="w-28 accent-amber-400"
                />
              </div>

              {designScope === 'entire_planet' && (
                <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoBuildCenter}
                    onChange={(e) => setAutoBuildCenter(e.target.checked)}
                    className="accent-sky-400 rounded"
                  />
                  Automatically generate Central Hub 3D/2D blueprint right after planning
                </label>
              )}

              {/* Active Pro Builder Library Status Strip */}
              <button
                type="button"
                onClick={() => setStudioMode('library')}
                className="w-full flex items-center justify-between gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 hover:bg-amber-500/15 px-2.5 py-1.5 text-[11px] transition cursor-pointer"
              >
                <span className="flex items-center gap-1.5 font-semibold text-amber-200">
                  <Lightbulb className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  {activeTricksCount > 0
                    ? `${activeTricksCount} Pro Builder Trick${activeTricksCount === 1 ? '' : 's'} active for this build`
                    : 'Pro Builder Library muted (0 active)'}
                </span>
                <span className="text-[10px] font-bold text-amber-300 underline shrink-0">
                  Add / Edit
                </span>
              </button>
            </div>

            {/* Primary CTA */}
            <button
              type="button"
              disabled={busy || !prompt.trim()}
              onClick={handleRunPrimary}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold bg-sky-500 hover:bg-sky-400 text-slate-950 shadow-lg shadow-sky-500/20 disabled:opacity-45 transition cursor-pointer"
            >
              {busy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {designScope === 'entire_planet'
                    ? 'Zoning Your 10×8.5 Planet…'
                    : 'Generating Validated Blueprint…'}
                </>
              ) : (
                <>
                  {designScope === 'entire_planet' ? (
                    <Globe className="w-4 h-4" />
                  ) : (
                    <Wand2 className="w-4 h-4" />
                  )}
                  {designScope === 'entire_planet'
                    ? 'Design Entire Planet (1 Prompt)'
                    : 'Generate This District'}
                </>
              )}
            </button>

            {/* Secondary Polish + Vibe Check Row */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={polishing}
                onClick={handleMasterPolish}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-400/40 disabled:opacity-50 transition cursor-pointer"
                title="Add boulders, shrubs, house grounding skirts, decals & lighting to the current district without moving structures"
              >
                {polishing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {polishing ? 'Polishing…' : 'Add Visual Weight ✨'}
              </button>

              <button
                type="button"
                disabled={generatingVibe || !prompt.trim()}
                onClick={handleVibeCheck}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 border border-slate-700/70 disabled:opacity-50 transition cursor-pointer"
                title="Generate an optional concept moodboard before building"
              >
                {generatingVibe ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ImageIcon className="w-3.5 h-3.5 text-sky-400" />
                )}
                Vibe Check Art
              </button>
            </div>

            {statusMsg && (
              <div className="rounded-lg bg-emerald-500/15 border border-emerald-500/40 p-2.5 text-xs text-emerald-200 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>{statusMsg}</span>
              </div>
            )}
            {errorMsg && (
              <div className="rounded-lg bg-red-950/50 border border-red-500/40 p-2.5 text-xs text-red-200">
                {errorMsg}
              </div>
            )}
          </div>

          {/* Optional Vibe Check Concept Image */}
          {vibeImage && (
            <div className="rounded-xl border border-amber-400/40 bg-slate-900/75 overflow-hidden">
              <div className="px-3 py-2 bg-amber-500/10 border-b border-amber-400/25 flex items-center justify-between">
                <span className="text-xs font-bold text-amber-200">
                  Vibe Check Moodboard (Inspiration Only)
                </span>
                <button
                  type="button"
                  onClick={() => setVibeImage(null)}
                  className="text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <img src={vibeImage} alt="Vibe check concept" className="w-full object-cover max-h-56" />
            </div>
          )}

          {/* Clean Collapsible Advanced Tools (Zero Clutter!) */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 divide-y divide-slate-800/80 overflow-hidden">
            {/* 1. Reference Screenshot Underlay */}
            <div>
              <button
                type="button"
                onClick={() => setOpenAdvanced((a) => (a === 'ref' ? 'none' : 'ref'))}
                className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-300 hover:bg-slate-800/40 cursor-pointer"
              >
                <span>
                  Planet Maker Reference Screenshot {screenshotUnderlay ? '(Attached)' : ''}
                </span>
                {openAdvanced === 'ref' ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                )}
              </button>
              {openAdvanced === 'ref' && (
                <div className="px-3.5 pb-3 space-y-2">
                  <input
                    ref={imgInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const r = new FileReader();
                      r.onload = () => onScreenshotUnderlayChange(String(r.result));
                      r.readAsDataURL(f);
                    }}
                    className="hidden"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => imgInputRef.current?.click()}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-sky-400" />
                      {screenshotUnderlay ? 'Replace Screenshot' : 'Upload Screenshot'}
                    </button>
                    {screenshotUnderlay && (
                      <button
                        type="button"
                        onClick={() => onScreenshotUnderlayChange(null)}
                        className="text-xs text-red-300 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  {screenshotUnderlay && (
                    <img
                      src={screenshotUnderlay}
                      alt="Reference"
                      className="w-full h-24 object-cover rounded-lg border border-slate-700"
                    />
                  )}
                </div>
              )}
            </div>

            {/* 3. Export / Import Blueprint JSON */}
            <div>
              <button
                type="button"
                onClick={() => setOpenAdvanced((a) => (a === 'json' ? 'none' : 'json'))}
                className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-300 hover:bg-slate-800/40 cursor-pointer"
              >
                <span>Export / Import Blueprint JSON</span>
                {openAdvanced === 'json' ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                )}
              </button>
              {openAdvanced === 'json' && (
                <div className="px-3.5 pb-3 flex items-center gap-2">
                  <input
                    ref={importInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleImportJson}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => importInputRef.current?.click()}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-sky-400" /> Import JSON
                  </button>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-400" /> Export JSON
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
