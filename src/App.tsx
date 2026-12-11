import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Camera,
  ChevronDown,
  Database,
  Gamepad2,
  Gauge,
  Package,
  RotateCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { BlueprintCanvas, type ViewMode } from './components/BlueprintCanvas';
import { CatalogManagerPanel } from './components/CatalogManagerPanel';
import { CompanionModal } from './components/CompanionModal';
import { CompanionView } from './components/CompanionView';
import { CritiqueCoachPanel } from './components/CritiqueCoachPanel';
import { DesignStudioPanel } from './components/DesignStudioPanel';
import { GamePackModal } from './components/GamePackModal';
import { LegoManualPanel } from './components/LegoManualPanel';
import { LoadAndValidatorPanel } from './components/LoadAndValidatorPanel';
import { SettingsModal } from './components/SettingsModal';
import { ShoppingAndVignettesPanel } from './components/ShoppingAndVignettesPanel';
import {
  loadCatalogOverrides,
  loadSavedPlansForPack,
  mergeGamePackWithOverrides,
  saveCatalogOverrides,
  savePlansForPack,
  type CatalogOverrides,
} from './data/catalogStore';
import {
  getAllPackBundles,
  loadActivePackId,
  loadCustomGamePacks,
  saveActivePackId,
  saveCustomGamePacks,
} from './data/gamePacks';
import { loadPlanetMasterPlan, savePlanetMasterPlan } from './data/planetStore';
import { loadProTricks, saveProTricks } from './data/trickLibrary';
import {
  flattenManualSteps,
  type CompanionDistrictSummary,
  type CompanionSnapshot,
} from './engine/companionSync';
import { aggregatePlanetReport } from './engine/planetAggregator';
import { deleteObject, nudgeObject, rotateObject } from './engine/planEditor';
import { validateBlueprint } from './engine/validator';
import type {
  AISettings,
  BlueprintPlan,
  CatalogItem,
  GamePack,
  ManualStep,
  PlacedObject,
  PlanetDistrict,
  PlanetMasterPlan,
  ProTrick,
} from './types/blueprint';

type PrimaryTab = 'design' | 'guide' | 'inspect' | 'catalog';

const DEFAULT_SETTINGS: AISettings = {
  preferredProvider: 'auto',
  geminiApiKey: '',
  claudeApiKey: '',
  geminiModel: 'gemini-4-neon',
  geminiThinkingLevel: 'high',
  claudeModel: 'claude-sonnet-4-20250514',
  chunkSizeOverride: 16,
  safeLoadTarget: 8500,
};

const STORAGE_SETTINGS_KEY = 'petit-planet-architect:settings:v1';

function loadSettings(): AISettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AISettings>;
    const migratedModel =
      parsed.geminiModel === 'gemini-2.5-flash' ? 'gemini-4-neon' : parsed.geminiModel;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      geminiModel: migratedModel ?? DEFAULT_SETTINGS.geminiModel,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

const TIER_PILL: Record<BlueprintPlan['progressionTier'], { label: string; cls: string }> = {
  early: {
    label: 'Early',
    cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  },
  mid_lv14: {
    label: 'Lv. 14',
    cls: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  },
  endgame_lv23: {
    label: 'Endgame Lv. 23+',
    cls: 'bg-sky-500/15 text-sky-300 border-sky-400/40',
  },
};

export function App() {
  const isCompanionMode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('companion') === '1' || params.get('companion') === 'true';
  }, []);

  if (isCompanionMode) {
    return <CompanionView />;
  }

  return <StudioApp />;
}

function StudioApp() {
  // Multi-Game Pack state (Phase 3C — Petit Planet default!)
  const [customGamePacks, setCustomGamePacks] = useState<GamePack[]>(loadCustomGamePacks);
  const packBundles = useMemo(
    () => getAllPackBundles(customGamePacks),
    [customGamePacks]
  );
  const [activePackId, setActivePackId] = useState<string>(loadActivePackId);
  const activeBundle = useMemo(
    () => packBundles.find((b) => b.pack.packId === activePackId) ?? packBundles[0],
    [packBundles, activePackId]
  );

  const [viewMode, setViewMode] = useState<ViewMode>('3d');
  const [masterPlan, setMasterPlan] = useState<PlanetMasterPlan>(() =>
    activePackId === 'petit-planet'
      ? loadPlanetMasterPlan()
      : activeBundle.defaultMasterPlan
  );
  const [plans, setPlans] = useState<BlueprintPlan[]>(() =>
    loadSavedPlansForPack(activeBundle.pack.packId, activeBundle.starterBlueprints)
  );
  const [activePlanId, setActivePlanId] = useState<string>(
    () => loadSavedPlansForPack(activeBundle.pack.packId, activeBundle.starterBlueprints)[0].id
  );
  const [packModalOpen, setPackModalOpen] = useState(false);

  // Clean 4-Tab Right Workbench + clean 2-pill sub-views
  const [activeTab, setActiveTab] = useState<PrimaryTab>('design');
  const [guideSubTab, setGuideSubTab] = useState<'steps' | 'shopping'>('steps');
  const [inspectSubTab, setInspectSubTab] = useState<'load' | 'coach'>('load');
  const [auditScopeKey, setAuditScopeKey] = useState<{ scope: 'district' | 'planet'; nonce: number }>({
    scope: 'district',
    nonce: 0,
  });

  const [activeStep, setActiveStep] = useState<ManualStep | null>(null);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);
  const [completedSteps, setCompletedSteps] = useState<Set<string>>(new Set());
  const [screenshotUnderlay, setScreenshotUnderlay] = useState<string | null>(null);

  // Live District Generation & 1-Click Build-All queue state
  const [generatingDistrictId, setGeneratingDistrictId] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<{
    current: number;
    total: number;
    label: string;
  } | null>(null);
  const [planetActionError, setPlanetActionError] = useState<string | null>(null);

  // Per-session Undo / Redo stacks for Direct Canvas Editing
  const [undoStack, setUndoStack] = useState<BlueprintPlan[]>([]);
  const [redoStack, setRedoStack] = useState<BlueprintPlan[]>([]);

  // Living Catalog + Pro Trick Library
  const [catalogOverrides, setCatalogOverrides] = useState<CatalogOverrides>(loadCatalogOverrides);
  const activeGamePack = useMemo(
    () =>
      activeBundle.pack.packId === 'petit-planet'
        ? mergeGamePackWithOverrides(catalogOverrides, activeBundle.pack)
        : activeBundle.pack,
    [catalogOverrides, activeBundle.pack]
  );
  const [proTricks, setProTricks] = useState<ProTrick[]>(loadProTricks);

  const [settings, setSettings] = useState<AISettings>(loadSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [companionModalOpen, setCompanionModalOpen] = useState(false);
  const [companionClients, setCompanionClients] = useState(0);
  const [envStatus, setEnvStatus] = useState({ hasEnvGemini: false, hasEnvClaude: false });
  const rightPanelRef = useRef<HTMLDivElement | null>(null);
  const skipNextCompanionPushRef = useRef(false);
  const effectivePlanRef = useRef<BlueprintPlan | null>(null);

  useEffect(() => {
    if (rightPanelRef.current) rightPanelRef.current.scrollTop = 0;
  }, [activeTab, guideSubTab, inspectSubTab, activePlanId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  useEffect(() => {
    saveCatalogOverrides(catalogOverrides);
  }, [catalogOverrides]);

  useEffect(() => {
    savePlansForPack(activeBundle.pack.packId, plans);
  }, [activeBundle.pack.packId, plans]);

  useEffect(() => {
    saveProTricks(proTricks);
  }, [proTricks]);

  useEffect(() => {
    if (activeBundle.pack.packId === 'petit-planet') {
      savePlanetMasterPlan(masterPlan);
    }
  }, [activeBundle.pack.packId, masterPlan]);

  useEffect(() => {
    saveActivePackId(activePackId);
  }, [activePackId]);

  useEffect(() => {
    saveCustomGamePacks(customGamePacks);
  }, [customGamePacks]);

  const handleSwitchGamePack = (nextPackId: string, customOverrideBundles?: ReturnType<typeof getAllPackBundles>) => {
    const list = customOverrideBundles ?? packBundles;
    const nextBundle = list.find((b) => b.pack.packId === nextPackId);
    if (!nextBundle) return;
    setActivePackId(nextPackId);
    const nextPlans = loadSavedPlansForPack(nextBundle.pack.packId, nextBundle.starterBlueprints);
    setPlans(nextPlans);
    setActivePlanId(nextPlans[0].id);
    setMasterPlan(
      nextPackId === 'petit-planet' ? loadPlanetMasterPlan() : nextBundle.defaultMasterPlan
    );
    setActiveStep(null);
    setSelectedObjectId(null);
    setUndoStack([]);
    setRedoStack([]);
    setViewMode('3d');
  };

  const handleImportCustomPack = (pack: GamePack) => {
    const nextCustom = [pack, ...customGamePacks.filter((p) => p.packId !== pack.packId)];
    setCustomGamePacks(nextCustom);
    handleSwitchGamePack(pack.packId, getAllPackBundles(nextCustom));
  };

  useEffect(() => {
    fetch('/api/ai/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data === 'object') {
          setEnvStatus({
            hasEnvGemini: Boolean(data.hasEnvGemini),
            hasEnvClaude: Boolean(data.hasEnvClaude),
          });
        }
      })
      .catch(() => {});
  }, []);

  const activePlan = useMemo(
    () => plans.find((p) => p.id === activePlanId) ?? plans[0],
    [plans, activePlanId]
  );

  // Sync updated Living Catalog Area Load weights dynamically
  const effectivePlan = useMemo(() => {
    const loadMap = new Map(activeGamePack.catalog.map((c) => [c.id, c.areaLoad]));
    const syncedObjects = activePlan.layers.objects.map((o) => {
      const latestLoad = loadMap.get(o.catalogId);
      return latestLoad !== undefined && latestLoad !== o.areaLoad
        ? { ...o, areaLoad: latestLoad }
        : o;
    });
    return {
      ...activePlan,
      layers: { ...activePlan.layers, objects: syncedObjects },
    };
  }, [activePlan, activeGamePack]);

  const selectedObject = useMemo(
    () => effectivePlan.layers.objects.find((o) => o.id === selectedObjectId) ?? null,
    [effectivePlan.layers.objects, selectedObjectId]
  );

  const validation = useMemo(
    () =>
      validateBlueprint(effectivePlan, {
        pack: activeGamePack,
        chunkSizeOverride: settings.chunkSizeOverride,
        safeLoadTargetOverride: settings.safeLoadTarget,
      }),
    [effectivePlan, activeGamePack, settings.chunkSizeOverride, settings.safeLoadTarget]
  );

  const planetReport = useMemo(
    () =>
      aggregatePlanetReport(masterPlan, plans, {
        pack: activeGamePack,
        chunkSizeOverride: settings.chunkSizeOverride,
        safeLoadTargetOverride: settings.safeLoadTarget,
      }),
    [masterPlan, plans, activeGamePack, settings.chunkSizeOverride, settings.safeLoadTarget]
  );

  effectivePlanRef.current = effectivePlan;

  const pushCompanionSnapshot = (overridePlan?: BlueprintPlan) => {
    const targetPlan = overridePlan ?? effectivePlan;
    const defaultStepId = targetPlan.chapters[0]?.steps[0]?.id ?? null;

    // Build district switcher entries (Master Plan built districts first, plus any extra saved plans)
    const districtEntries: CompanionDistrictSummary[] = [];
    const seenPlanIds = new Set<string>();
    for (const s of planetReport.builtSummaries) {
      seenPlanIds.add(s.plan.id);
      const flat = flattenManualSteps(s.plan);
      districtEntries.push({
        planId: s.plan.id,
        name: s.district.name,
        regionLabel: s.district.region.label,
        accentHex: s.district.accentHex,
        totalSteps: flat.length,
        completedSteps: flat.filter((f) => completedSteps.has(f.step.id)).length,
      });
    }
    for (const p of plans) {
      if (seenPlanIds.has(p.id)) continue;
      const flat = flattenManualSteps(p);
      districtEntries.push({
        planId: p.id,
        name: p.title,
        regionLabel: p.planetRegion?.label ?? 'Zone',
        accentHex: p.themePalette[0]?.hex ?? '#38bdf8',
        totalSteps: flat.length,
        completedSteps: flat.filter((f) => completedSteps.has(f.step.id)).length,
      });
    }

    const payload: CompanionSnapshot = {
      plan: targetPlan,
      activeStepId: activeStep?.id ?? defaultStepId,
      completedStepIds: Array.from(completedSteps),
      focusedChunk: 'auto',
      season: 'meadow',
      availableDistricts: districtEntries,
      planetShopping: {
        planetName: masterPlan.name,
        builtCount: planetReport.builtCount,
        totalDistricts: planetReport.totalDistricts,
        totalNeighbors: planetReport.totalNeighborHouses,
        maxNeighbors: planetReport.maxNeighborHouses,
        craftingMaterials: planetReport.masterCraftingMaterials.map((m) => ({
          material: m.material,
          count: m.count,
        })),
        items: planetReport.masterShoppingList.map((it) => ({
          catalogId: it.catalogId,
          name: it.name,
          count: it.count,
          subtab: it.subtab,
        })),
      },
      updatedAt: Date.now(),
      source: 'studio',
    };
    fetch('/api/companion/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snapshot: payload }),
    }).catch(() => {});
  };

  // Live Studio -> Companion push whenever active blueprint, planet report, selected step, or checkmarks change
  useEffect(() => {
    if (skipNextCompanionPushRef.current) {
      skipNextCompanionPushRef.current = false;
      return;
    }
    pushCompanionSnapshot();
  }, [effectivePlan, activeStep, completedSteps, planetReport]);

  // Live Companion -> Studio SSE listener (syncs step changes, checkmarks & district switches tapped on iPhone/PC HUD!)
  useEffect(() => {
    const es = new EventSource('/api/companion/events?role=studio');
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as {
          type?: string;
          planId?: string;
          companionClients?: number;
          snapshot?: CompanionSnapshot | null;
        };
        if (typeof msg.companionClients === 'number') {
          setCompanionClients(msg.companionClients);
        }
        if (msg.type === 'switch_plan' && typeof msg.planId === 'string') {
          handleSelectPlan(msg.planId);
          return;
        }
        if (msg.type === 'snapshot' && msg.snapshot && msg.snapshot.source === 'companion') {
          const curPlan = effectivePlanRef.current;
          if (!curPlan || msg.snapshot.plan.id !== curPlan.id) return;
          skipNextCompanionPushRef.current = true;
          const flat = flattenManualSteps(curPlan);
          const matchedStep =
            flat.find((f) => f.step.id === msg.snapshot?.activeStepId)?.step ?? null;
          setActiveStep(matchedStep);
          setCompletedSteps(new Set(msg.snapshot.completedStepIds));
        }
      } catch {
        // ignore keepalives
      }
    };
    return () => es.close();
  }, []);

  const handleSelectPlan = (planId: string) => {
    setActivePlanId(planId);
    setActiveStep(null);
    setSelectedObjectId(null);
    setUndoStack([]);
    setRedoStack([]);
  };

  const handleUpdateActivePlan = (nextPlan: BlueprintPlan) => {
    setUndoStack((prev) => [...prev.slice(-24), activePlan]);
    setRedoStack([]);
    setPlans((prev) => prev.map((p) => (p.id === activePlan.id ? nextPlan : p)));
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, activePlan]);
    setPlans((prev) => prev.map((p) => (p.id === activePlan.id ? previous : p)));
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, activePlan]);
    setPlans((prev) => prev.map((p) => (p.id === activePlan.id ? next : p)));
  };

  const handleToggleStepComplete = (stepId: string) => {
    setCompletedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(stepId)) next.delete(stepId);
      else next.add(stepId);
      return next;
    });
  };

  const handleDistrictPlanGenerated = (newPlan: BlueprintPlan) => {
    setPlans((prev) => [newPlan, ...prev]);
    setActivePlanId(newPlan.id);
    setActiveStep(null);
    setSelectedObjectId(null);
    setUndoStack([]);
    setRedoStack([]);
    setViewMode('3d');
    if (!newPlan.creatorAttribution) {
      setActiveTab('guide');
      setGuideSubTab('steps');
    }
  };

  /** Generates one specific District from a PlanetMasterPlan with zero re-typing */
  const generateSingleDistrict = async (
    targetMaster: PlanetMasterPlan,
    district: PlanetDistrict,
    openWhenDone: boolean
  ): Promise<BlueprintPlan | null> => {
    setGeneratingDistrictId(district.id);
    setPlanetActionError(null);
    try {
      const paletteHint = targetMaster.themePalette
        .map((s) => `${s.name} (${s.hex})`)
        .join(', ');
      const fullPrompt = `${district.districtPrompt}\nShared Full-Planet Theme: "${targetMaster.name}" — ${targetMaster.tagline}.\nShared Palette: ${paletteHint}.\nConnecting Roads to: ${district.connections.join(', ') || 'Adjacent Districts'}.`;

      const resp = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: fullPrompt,
          tier: targetMaster.progressionTier,
          chunkSize: settings.chunkSizeOverride,
          safeLoadTarget: settings.safeLoadTarget,
          customCatalog: activeGamePack.catalog,
          gamePack: activeGamePack,
          planetRegion: district.region,
          proTricks,
          neighborCount: district.assignedNeighbors,
          preferredProvider: settings.preferredProvider,
          geminiApiKey: settings.geminiApiKey,
          claudeApiKey: settings.claudeApiKey,
          geminiModel: settings.geminiModel,
          geminiThinkingLevel: settings.geminiThinkingLevel,
          claudeModel: settings.claudeModel,
        }),
      });
      const data = (await resp.json()) as { plan?: BlueprintPlan; error?: string };
      if (!resp.ok || !data.plan) {
        throw new Error(data.error || `Failed to generate ${district.name}.`);
      }

      const created: BlueprintPlan = {
        ...data.plan,
        title: district.name,
        planetRegion: district.region,
      };
      setPlans((prev) => [created, ...prev]);
      setMasterPlan((prev) => ({
        ...prev,
        districts: prev.districts.map((d) =>
          d.id === district.id ? { ...d, blueprintId: created.id } : d
        ),
      }));

      if (openWhenDone) {
        setActivePlanId(created.id);
        setActiveStep(null);
        setSelectedObjectId(null);
        setViewMode('3d');
      }
      return created;
    } catch (err) {
      setPlanetActionError((err as Error).message);
      return null;
    } finally {
      setGeneratingDistrictId(null);
    }
  };

  const handleMasterPlanCreated = async (
    newMaster: PlanetMasterPlan,
    autoBuildCenter: boolean
  ) => {
    setMasterPlan(newMaster);
    setViewMode('planet');
    setPlanetActionError(null);
    if (autoBuildCenter && newMaster.districts.length > 0) {
      const center = newMaster.districts[0];
      await generateSingleDistrict(newMaster, center, false);
    }
  };

  const handleOpenDistrictBlueprint = (district: PlanetDistrict) => {
    if (!district.blueprintId) return;
    handleSelectPlan(district.blueprintId);
    setViewMode('3d');
  };

  const handleGenerateAllRemaining = async () => {
    const remaining = masterPlan.districts.filter(
      (d) => !(d.blueprintId && plans.some((p) => p.id === d.blueprintId))
    );
    if (remaining.length === 0) return;

    setPlanetActionError(null);
    for (let i = 0; i < remaining.length; i++) {
      const dist = remaining[i];
      setBatchProgress({ current: i + 1, total: remaining.length, label: dist.name });
      const built = await generateSingleDistrict(masterPlan, dist, false);
      if (!built) break;
    }
    setBatchProgress(null);
  };

  const handleUpdateCatalogItem = (itemId: string, patch: Partial<CatalogItem>) => {
    setCatalogOverrides((prev) => {
      const isAdded = prev.addedItems.some((i) => i.id === itemId);
      if (isAdded) {
        return {
          ...prev,
          addedItems: prev.addedItems.map((i) => (i.id === itemId ? { ...i, ...patch } : i)),
        };
      }
      return {
        ...prev,
        updatedItems: {
          ...prev.updatedItems,
          [itemId]: { ...(prev.updatedItems[itemId] ?? {}), ...patch },
        },
      };
    });
  };

  const handleAddCatalogItem = (item: CatalogItem) => {
    setCatalogOverrides((prev) => ({
      ...prev,
      addedItems: [item, ...prev.addedItems],
    }));
  };

  const handleToggleTrick = (trickId: string) => {
    setProTricks((prev) =>
      prev.map((t) => (t.id === trickId ? { ...t, enabled: !t.enabled } : t))
    );
  };

  const handleSetAllTricksEnabled = (enabled: boolean) => {
    setProTricks((prev) => prev.map((t) => ({ ...t, enabled })));
  };

  const handleAddTricksBatch = (incoming: Omit<ProTrick, 'id'>[]) => {
    setProTricks((prev) => {
      const existingTitles = new Set(prev.map((t) => t.title.trim().toLowerCase()));
      const fresh: ProTrick[] = [];
      incoming.forEach((item, idx) => {
        const key = item.title.trim().toLowerCase();
        if (!key || existingTitles.has(key)) return;
        existingTitles.add(key);
        fresh.push({ id: `trick-${Date.now()}-${idx}`, ...item });
      });
      return [...fresh, ...prev];
    });
  };

  const handleDeleteTrick = (trickId: string) => {
    setProTricks((prev) => prev.filter((t) => t.id !== trickId));
  };

  const handleSaveExtractedTrick = (trickText: string, creatorName?: string) => {
    const shortTitle = trickText.split(':')[0].slice(0, 44).trim();
    handleAddTricksBatch([
      {
        title: shortTitle.length < trickText.length ? `${shortTitle}…` : shortTitle,
        description: trickText,
        category: 'grounding',
        sourceCreator: creatorName || 'YouTube Creator',
        enabled: true,
      },
    ]);
  };

  const hasLiveAI =
    Boolean(settings.geminiApiKey) ||
    Boolean(settings.claudeApiKey) ||
    envStatus.hasEnvGemini ||
    envStatus.hasEnvClaude;

  const tierBadge = TIER_PILL[effectivePlan.progressionTier];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Calm, Uncluttered Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#090e1c]/92 backdrop-blur-md">
        <div className="max-w-[1680px] mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center shadow-lg shadow-sky-500/20 shrink-0">
              <Sparkles className="w-4 h-4 text-slate-950" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm font-extrabold tracking-tight text-slate-100 truncate">
                  {activeGamePack.shortName ?? activeGamePack.name} Architect
                </h1>
                <button
                  type="button"
                  onClick={() => setPackModalOpen(true)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800/90 hover:bg-slate-700 text-sky-200 border border-slate-700 cursor-pointer shrink-0"
                  title="Switch Game Pack (Petit Planet, Serenitea Pot, Animal Crossing, Stardew, Minecraft, or Custom)"
                >
                  <Gamepad2 className="w-3 h-3 text-sky-400" />
                  Packs
                </button>
              </div>
              <p className="text-[10px] text-slate-400 hidden sm:block">
                {activeGamePack.packId === 'petit-planet'
                  ? '1:1 Full-Planet Studio · 10 × 8.5 Chunks'
                  : `${activeGamePack.worldGrid.defaultChunkSize}×${activeGamePack.worldGrid.defaultChunkSize} Grid · ${activeGamePack.budgetLabel ?? 'Area Load'} Pack`}
              </p>
            </div>
          </div>

          {/* Clean Active Blueprint Dropdown Selector (Zero Pill Overflow!) */}
          <div className="relative flex-1 max-w-md">
            <select
              aria-label="Select active district blueprint"
              value={activePlan.id}
              onChange={(e) => {
                handleSelectPlan(e.target.value);
                if (viewMode === 'planet') setViewMode('3d');
              }}
              className="w-full appearance-none rounded-xl bg-slate-900/90 border border-slate-700/80 hover:border-slate-600 pl-3.5 pr-9 py-1.5 text-xs font-semibold text-slate-100 focus:border-sky-400 focus:outline-none cursor-pointer truncate"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.planetRegion?.label ?? 'Zone'})
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Right Status + Settings */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('inspect');
                setInspectSubTab('load');
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                validation.valid
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                  : 'bg-red-500/15 text-red-300 border-red-500/35'
              }`}
              title="Inspect Chunk Area Load & Game Rules"
            >
              {validation.valid ? (
                <ShieldCheck className="w-3.5 h-3.5" />
              ) : (
                <ShieldAlert className="w-3.5 h-3.5" />
              )}
              <span className="font-mono">{validation.score}/100</span>
            </button>

            <button
              type="button"
              onClick={() => setCompanionModalOpen(true)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                companionClients > 0
                  ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border-emerald-400/50'
                  : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700/70'
              }`}
              title="Pair iPhone QR or Windows PC Mini-HUD Companion (Phase 3A)"
            >
              <Smartphone
                className={`w-3.5 h-3.5 ${
                  companionClients > 0 ? 'text-emerald-400' : 'text-sky-400'
                }`}
              />
              <span className="hidden sm:inline">Companion</span>
              {companionClients > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-emerald-400 text-slate-950">
                  {companionClients}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700/70 transition cursor-pointer"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  hasLiveAI ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              <Settings className="w-3.5 h-3.5 text-slate-400" />
              <span className="hidden sm:inline">Settings</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Two-Column Studio Workspace */}
      <main className="flex-1 max-w-[1680px] w-full mx-auto p-3 sm:p-4 grid grid-cols-1 xl:grid-cols-[1.4fr_1fr] gap-4">
        {/* LEFT COLUMN: Hero Viewport (Full Planet 1:1 / 3D Cozy Diorama / 2D Map) */}
        <section className="flex flex-col gap-2.5 min-h-[640px]">
          {/* Compact Contextual Info Bar (only when viewing a specific 3D/2D district) */}
          {viewMode !== 'planet' && (
            <div className="rounded-xl border border-slate-800/90 bg-slate-900/65 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <h2 className="text-sm font-extrabold text-slate-100 truncate">
                  {effectivePlan.title}
                </h2>
                <span
                  className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md border ${tierBadge.cls}`}
                >
                  {tierBadge.label}
                </span>
                {effectivePlan.planetRegion && (
                  <button
                    type="button"
                    onClick={() => setViewMode('planet')}
                    className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-slate-800/90 hover:bg-slate-700 text-sky-300 border border-slate-700 cursor-pointer"
                    title="Jump to Full Planet (1:1) overview"
                  >
                    {effectivePlan.planetRegion.label}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {effectivePlan.themePalette.slice(0, 4).map((swatch) => (
                  <span
                    key={swatch.name}
                    className="w-3 h-3 rounded-full border border-slate-700"
                    style={{ backgroundColor: swatch.hex }}
                    title={`${swatch.name} — ${swatch.role}`}
                  />
                ))}
              </div>
            </div>
          )}

          {planetActionError && (
            <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-3.5 py-2 text-xs text-red-200 flex items-center justify-between gap-2">
              <span>{planetActionError}</span>
              <button
                type="button"
                onClick={() => setPlanetActionError(null)}
                className="text-red-300 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Hero Interactive Viewport */}
          <div className="flex-1 min-h-[560px]">
            <BlueprintCanvas
              viewMode={viewMode}
              onChangeViewMode={setViewMode}
              masterPlan={masterPlan}
              allPlans={plans}
              planetReport={planetReport}
              plan={effectivePlan}
              validation={validation}
              catalog={activeGamePack.catalog}
              activeStep={activeStep}
              selectedObjectId={selectedObjectId}
              onSelectObject={(obj: PlacedObject | null) => setSelectedObjectId(obj?.id ?? null)}
              onUpdatePlan={handleUpdateActivePlan}
              canUndo={undoStack.length > 0}
              canRedo={redoStack.length > 0}
              onUndo={handleUndo}
              onRedo={handleRedo}
              generatingDistrictId={generatingDistrictId}
              batchProgress={batchProgress}
              onOpenDistrictBlueprint={handleOpenDistrictBlueprint}
              onGenerateDistrict={(dist) => {
                void generateSingleDistrict(masterPlan, dist, true);
              }}
              onGenerateAllRemaining={() => {
                void handleGenerateAllRemaining();
              }}
              onOpenPlanetAudit={() => {
                setActiveTab('inspect');
                setInspectSubTab('load');
                setAuditScopeKey((k) => ({ scope: 'planet', nonce: k.nonce + 1 }));
              }}
              chunkSizeOverride={settings.chunkSizeOverride}
              screenshotUnderlay={screenshotUnderlay}
            />
          </div>

          {/* Selected Object Quick Nudge / Rotate / Delete Bar */}
          {selectedObject && viewMode !== 'planet' && (
            <div className="rounded-xl border border-sky-500/40 bg-slate-900/92 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-bold text-sky-200">{selectedObject.name}</span>
                <span className="font-mono text-[11px] text-slate-300">
                  ({selectedObject.x}, {selectedObject.y}) · {selectedObject.w}×
                  {selectedObject.h} · Layer {selectedObject.layer}
                </span>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Load: {selectedObject.areaLoad.toFixed(1)}
                </span>
              </div>

              <div className="flex items-center gap-1">
                {!selectedObject.lockedAnchor && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateActivePlan(nudgeObject(effectivePlan, selectedObject.id, -1, 0))
                      }
                      title="Nudge West"
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateActivePlan(nudgeObject(effectivePlan, selectedObject.id, 0, -1))
                      }
                      title="Nudge North"
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateActivePlan(nudgeObject(effectivePlan, selectedObject.id, 0, 1))
                      }
                      title="Nudge South"
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateActivePlan(nudgeObject(effectivePlan, selectedObject.id, 1, 0))
                      }
                      title="Nudge East"
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateActivePlan(rotateObject(effectivePlan, selectedObject.id))
                      }
                      title="Rotate 90°"
                      className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 text-[11px] font-semibold cursor-pointer"
                    >
                      <RotateCw className="w-3 h-3" /> Rotate
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleUpdateActivePlan(deleteObject(effectivePlan, selectedObject.id));
                        setSelectedObjectId(null);
                      }}
                      title="Remove item"
                      className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/35 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedObjectId(null)}
                  className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer ml-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* RIGHT COLUMN: Clean 4-Tab Studio Workbench (Zero Overflow!) */}
        <section className="flex flex-col rounded-2xl border border-slate-700/60 bg-slate-950/65 backdrop-blur-md overflow-hidden shadow-2xl max-h-[calc(100vh-5.5rem)] xl:sticky xl:top-16">
          {/* Clean 4 Equal Primary Tabs */}
          <div className="grid grid-cols-4 border-b border-slate-800/90 bg-slate-900/85 p-1.5 gap-1">
            {(
              [
                ['design', 'Design', Wand2],
                ['guide', 'Build Guide', BookOpen],
                ['inspect', 'Inspect', Gauge],
                ['catalog', 'Catalog', Database],
              ] as const
            ).map(([id, label, Icon]) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-transparent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>

          {/* Scrollable Tab Body */}
          <div ref={rightPanelRef} className="flex-1 overflow-y-auto p-3.5">
            {activeTab === 'design' && (
              <DesignStudioPanel
                activePack={activeGamePack}
                masterPlan={masterPlan}
                currentPlan={effectivePlan}
                settings={settings}
                customCatalog={activeGamePack.catalog}
                proTricks={proTricks}
                onToggleTrick={handleToggleTrick}
                onSetAllTricksEnabled={handleSetAllTricksEnabled}
                onAddTricksBatch={handleAddTricksBatch}
                onDeleteTrick={handleDeleteTrick}
                onSaveExtractedTrick={handleSaveExtractedTrick}
                envStatus={envStatus}
                onMasterPlanCreated={(newMaster, autoBuild) => {
                  void handleMasterPlanCreated(newMaster, autoBuild);
                }}
                onDistrictPlanGenerated={handleDistrictPlanGenerated}
                onPlanPolished={handleUpdateActivePlan}
                onScreenshotUnderlayChange={setScreenshotUnderlay}
                screenshotUnderlay={screenshotUnderlay}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            )}

            {activeTab === 'guide' && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-900/90 p-1 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setGuideSubTab('steps')}
                    className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      guideSubTab === 'steps'
                        ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    LEGO Steps
                  </button>
                  <button
                    type="button"
                    onClick={() => setGuideSubTab('shopping')}
                    className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      guideSubTab === 'shopping'
                        ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Package className="w-3.5 h-3.5" />
                    Shopping & Blueprints
                  </button>
                </div>

                {guideSubTab === 'steps' ? (
                  <LegoManualPanel
                    plan={effectivePlan}
                    completedStepIds={completedSteps}
                    onToggleStepComplete={handleToggleStepComplete}
                    activeStepId={activeStep?.id ?? null}
                    onSelectStep={(step) => {
                      setActiveStep(step);
                      if (step && viewMode === 'planet') setViewMode('2d');
                    }}
                  />
                ) : (
                  <ShoppingAndVignettesPanel
                    plan={effectivePlan}
                    validation={validation}
                    masterPlan={masterPlan}
                    planetReport={planetReport}
                  />
                )}
              </div>
            )}

            {activeTab === 'inspect' && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-900/90 p-1 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setInspectSubTab('load')}
                    className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      inspectSubTab === 'load'
                        ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Gauge className="w-3.5 h-3.5" />
                    Area Load & Rules
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectSubTab('coach')}
                    className={`flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      inspectSubTab === 'coach'
                        ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Screenshot Coach
                  </button>
                </div>

                {inspectSubTab === 'load' ? (
                  <LoadAndValidatorPanel
                    key={`audit-${auditScopeKey.nonce}`}
                    validation={validation}
                    safeLoadTarget={settings.safeLoadTarget}
                    planetReport={planetReport}
                    initialScope={auditScopeKey.scope}
                    onJumpToPlan={(planId) => {
                      handleSelectPlan(planId);
                      setViewMode('3d');
                    }}
                  />
                ) : (
                  <CritiqueCoachPanel plan={effectivePlan} settings={settings} />
                )}
              </div>
            )}

            {activeTab === 'catalog' && (
              <CatalogManagerPanel
                catalog={activeGamePack.catalog}
                onUpdateItem={handleUpdateCatalogItem}
                onAddItem={handleAddCatalogItem}
                onResetCatalog={() => setCatalogOverrides({ updatedItems: {}, addedItems: [] })}
              />
            )}
          </div>
        </section>
      </main>

      <GamePackModal
        open={packModalOpen}
        onClose={() => setPackModalOpen(false)}
        bundles={packBundles}
        activePackId={activeBundle.pack.packId}
        activePack={activeGamePack}
        onSelectPack={(id) => handleSwitchGamePack(id)}
        onImportCustomPack={handleImportCustomPack}
      />

      <CompanionModal
        open={companionModalOpen}
        onClose={() => setCompanionModalOpen(false)}
        companionClients={companionClients}
        activePlanTitle={effectivePlan.title}
        onForceResync={() => pushCompanionSnapshot()}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onChange={setSettings}
        envStatus={envStatus}
      />
    </div>
  );
}

export default App;
