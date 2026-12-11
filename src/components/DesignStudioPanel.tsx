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
      {/* Clean 3-Mode Segmented Control: Prompt | Reference | Playbook */}
      <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#161619] p-1 border border-white/[0.07]">
        <button
          type="button"
          onClick={() => setStudioMode('prompt')}
          className={`flex items-center justify-center gap-1.5 py-1.5 px-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
            studioMode === 'prompt'
              ? 'bg-[#26262b] text-white shadow-sm'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Wand2 className="w-3.5 h-3.5 shrink-0" />
          Generate
        </button>
        <button
          type="button"
          onClick={() => setStudioMode('steal')}
          className={`flex items-center justify-center gap-1.5 py-1.5 px-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
            studioMode === 'steal'
              ? 'bg-[#26262b] text-white shadow-sm'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Film className="w-3.5 h-3.5 shrink-0" />
          Reference
        </button>
        <button
          type="button"
          onClick={() => setStudioMode('library')}
          className={`flex items-center justify-center gap-1.5 py-1.5 px-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
            studioMode === 'library'
              ? 'bg-[#26262b] text-white shadow-sm'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Lightbulb className="w-3.5 h-3.5 shrink-0" />
          Playbook
          <span className="font-mono text-[10px] text-zinc-400">{activeTricksCount}</span>
        </button>
      </div>

      {!hasAnyKey && (
        <div className="rounded-lg border border-white/[0.09] bg-[#141417] px-3 py-2 flex items-center justify-between gap-2 text-xs">
          <span className="text-zinc-300 flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
            Add a Gemini or Claude key for live AI
          </span>
          <button
            type="button"
            onClick={onOpenSettings}
            className="font-medium text-white hover:underline shrink-0 cursor-pointer"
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
        <div className="space-y-4">
          {/* Scope Selector: Entire Planet vs Active District */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDesignScope('entire_planet')}
              className={`text-left rounded-lg border p-2.5 transition cursor-pointer ${
                designScope === 'entire_planet'
                  ? 'bg-[#18181c] border-white/25 text-white'
                  : 'bg-[#121215] border-white/[0.07] text-zinc-400 hover:border-white/[0.14]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-medium">
                <Globe className="w-3.5 h-3.5 text-zinc-300" />
                Entire Planet
              </div>
              <div className="text-[11px] text-zinc-500 mt-0.5">
                6 connected districts
              </div>
            </button>

            <button
              type="button"
              onClick={() => setDesignScope('current_district')}
              className={`text-left rounded-lg border p-2.5 transition cursor-pointer ${
                designScope === 'current_district'
                  ? 'bg-[#18181c] border-white/25 text-white'
                  : 'bg-[#121215] border-white/[0.07] text-zinc-400 hover:border-white/[0.14]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-medium">
                <Layers className="w-3.5 h-3.5 text-zinc-300" />
                Active District
              </div>
              <div className="text-[11px] text-zinc-500 mt-0.5 truncate">
                {currentPlan.planetRegion?.label ?? '32×32 sector'}
              </div>
            </button>
          </div>

          {/* Prompt Composition Block (Clean flat surface, no double boxing!) */}
          <div className="space-y-3.5">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-zinc-300">
                  {designScope === 'entire_planet' ? 'World brief' : 'District brief'}
                </label>
                <div className="flex items-center gap-1">
                  {PLANET_IDEA_CHIPS.map((idea, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setPrompt(idea)}
                      className="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.05] hover:bg-white/[0.1] text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                    >
                      {idx === 0 ? 'Elden Ring' : idx === 1 ? 'Ghibli' : 'Winter'}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe your theme, mood, landforms, focal landmarks, and color palette..."
                className="w-full rounded-lg bg-[#141417] border border-white/[0.1] focus:border-white/30 focus:outline-none p-3 text-xs text-zinc-100 placeholder-zinc-500 resize-none leading-relaxed transition"
              />
            </div>

            {/* Progression Tier & Neighbor Count */}
            <div className="space-y-3 pt-3 border-t border-white/[0.06]">
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#161619] p-1 border border-white/[0.07]">
                {PETIT_PLANET_PACK.tiers.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTier(t.id)}
                    className={`py-1 px-2 rounded-md text-[11px] font-medium transition cursor-pointer ${
                      tier === t.id
                        ? 'bg-[#26262b] text-white'
                        : 'text-zinc-500 hover:text-zinc-200'
                    }`}
                    title={t.summary}
                  >
                    {t.id === 'early'
                      ? 'Early'
                      : t.id === 'mid_lv14'
                        ? 'Lv. 14'
                        : 'Endgame 23+'}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 text-zinc-400">
                  <Home className="w-3.5 h-3.5 text-zinc-500" />
                  {designScope === 'entire_planet' ? 'Neighbor houses' : 'Houses in district'}
                </span>
                <div className="flex items-center gap-2.5">
                  <input
                    type="range"
                    min={0}
                    max={designScope === 'entire_planet' ? 11 : 5}
                    value={Math.min(totalNeighbors, designScope === 'entire_planet' ? 11 : 5)}
                    onChange={(e) => setTotalNeighbors(Number(e.target.value))}
                    className="w-24 accent-white"
                  />
                  <span className="font-mono text-xs text-zinc-200 w-4 text-right">
                    {totalNeighbors}
                  </span>
                </div>
              </div>

              {designScope === 'entire_planet' && (
                <label className="flex items-center gap-2 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoBuildCenter}
                    onChange={(e) => setAutoBuildCenter(e.target.checked)}
                    className="accent-white rounded"
                  />
                  Auto-generate central district after planning
                </label>
              )}

              {/* Quiet Playbook Status Link */}
              <button
                type="button"
                onClick={() => setStudioMode('library')}
                className="w-full flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-[#141417] hover:border-white/[0.14] px-3 py-2 text-xs transition cursor-pointer"
              >
                <span className="flex items-center gap-2 text-zinc-300">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      activeTricksCount > 0 ? 'bg-emerald-400' : 'bg-zinc-600'
                    }`}
                  />
                  {activeTricksCount > 0
                    ? `${activeTricksCount} playbook rules active`
                    : 'Playbook muted'}
                </span>
                <span className="text-[11px] text-zinc-500">Manage</span>
              </button>
            </div>

            {/* High-Contrast Monochrome Primary CTA (Vercel / Linear standard) */}
            <button
              type="button"
              disabled={busy || !prompt.trim()}
              onClick={handleRunPrimary}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-white hover:bg-zinc-200 text-zinc-950 disabled:opacity-40 transition cursor-pointer"
            >
              {busy ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {designScope === 'entire_planet'
                    ? 'Zoning 10×8.5 planet...'
                    : 'Generating blueprint...'}
                </>
              ) : (
                <>
                  {designScope === 'entire_planet' ? (
                    <Globe className="w-3.5 h-3.5" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  {designScope === 'entire_planet'
                    ? 'Plan Entire Planet'
                    : 'Generate District'}
                </>
              )}
            </button>

            {/* Secondary Actions Row */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={polishing}
                onClick={handleMasterPolish}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#161619] hover:bg-[#1f1f24] text-zinc-200 border border-white/[0.08] disabled:opacity-45 transition cursor-pointer"
                title="Add boulders, shrubs, house grounding skirts, decals & lighting without moving structures"
              >
                {polishing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Layers className="w-3.5 h-3.5 text-zinc-400" />
                )}
                {polishing ? 'Polishing...' : 'Add Detail'}
              </button>

              <button
                type="button"
                disabled={generatingVibe || !prompt.trim()}
                onClick={handleVibeCheck}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#161619] hover:bg-[#1f1f24] text-zinc-200 border border-white/[0.08] disabled:opacity-45 transition cursor-pointer"
                title="Generate an optional concept moodboard before building"
              >
                {generatingVibe ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ImageIcon className="w-3.5 h-3.5 text-zinc-400" />
                )}
                Moodboard
              </button>
            </div>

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

          {/* Optional Concept Moodboard */}
          {vibeImage && (
            <div className="rounded-lg border border-white/[0.1] bg-[#141417] overflow-hidden">
              <div className="px-3 py-2 border-b border-white/[0.07] flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-300">Concept moodboard</span>
                <button
                  type="button"
                  onClick={() => setVibeImage(null)}
                  className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <img src={vibeImage} alt="Concept moodboard" className="w-full object-cover max-h-56" />
            </div>
          )}

          {/* Minimal Hairline Accordions */}
          <div className="border-t border-white/[0.07] divide-y divide-white/[0.06]">
            <div>
              <button
                type="button"
                onClick={() => setOpenAdvanced((a) => (a === 'ref' ? 'none' : 'ref'))}
                className="w-full py-2.5 flex items-center justify-between text-xs font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer transition"
              >
                <span>
                  Reference screenshot underlay {screenshotUnderlay ? '(attached)' : ''}
                </span>
                {openAdvanced === 'ref' ? (
                  <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-zinc-500" />
                )}
              </button>
              {openAdvanced === 'ref' && (
                <div className="pb-3 space-y-2">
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
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#161619] hover:bg-[#1f1f24] text-zinc-200 border border-white/[0.09] cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-zinc-400" />
                      {screenshotUnderlay ? 'Replace' : 'Upload image'}
                    </button>
                    {screenshotUnderlay && (
                      <button
                        type="button"
                        onClick={() => onScreenshotUnderlayChange(null)}
                        className="text-xs text-zinc-400 hover:text-rose-300 cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  {screenshotUnderlay && (
                    <img
                      src={screenshotUnderlay}
                      alt="Reference"
                      className="w-full h-24 object-cover rounded-lg border border-white/[0.08]"
                    />
                  )}
                </div>
              )}
            </div>

            <div>
              <button
                type="button"
                onClick={() => setOpenAdvanced((a) => (a === 'json' ? 'none' : 'json'))}
                className="w-full py-2.5 flex items-center justify-between text-xs font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer transition"
              >
                <span>Import / Export blueprint JSON</span>
                {openAdvanced === 'json' ? (
                  <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-zinc-500" />
                )}
              </button>
              {openAdvanced === 'json' && (
                <div className="pb-3 flex items-center gap-2">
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
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#161619] hover:bg-[#1f1f24] text-zinc-200 border border-white/[0.09] cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-zinc-400" /> Import
                  </button>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#161619] hover:bg-[#1f1f24] text-zinc-200 border border-white/[0.09] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-zinc-400" /> Export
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
