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
  Smartphone,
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
    cls: 'bg-white/[0.06] text-zinc-300 border-white/[0.08]',
  },
  mid_lv14: {
    label: 'Lv. 14',
    cls: 'bg-white/[0.06] text-zinc-300 border-white/[0.08]',
  },
  endgame_lv23: {
    label: 'Lv. 23+',
    cls: 'bg-white/[0.06] text-zinc-200 border-white/[0.1]',
  },
};

export function App() {
  const isCompanionMode = useMemo(() => {
    const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    if (path === '/companion' || path.endsWith('/companion')) return true;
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
    <div className="min-h-screen xl:h-screen xl:overflow-hidden flex flex-col bg-[#09090b] text-zinc-100">
      {/* Precision 48px Top Application Bar (Linear / Figma aesthetic) */}
      <header className="h-12 shrink-0 z-30 border-b border-white/[0.08] bg-[#09090b]/95 backdrop-blur-md px-3.5 flex items-center justify-between gap-3">
        {/* Left: Minimal Geometric Brand Mark + Pack Switcher */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#16161a] border border-white/[0.1] flex items-center justify-center shrink-0">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="5" stroke="#fafafa" strokeWidth="1.75" />
              <ellipse
                cx="12"
                cy="12"
                rx="10"
                ry="3.6"
                transform="rotate(-22 12 12)"
                stroke="#a1a1aa"
                strokeWidth="1.5"
              />
            </svg>
          </div>
          <h1 className="text-[13px] font-semibold tracking-[-0.015em] text-zinc-100 truncate">
            {activeGamePack.shortName ?? activeGamePack.name}
          </h1>
          <span className="text-zinc-700 hidden sm:inline">/</span>
          <button
            type="button"
            onClick={() => setPackModalOpen(true)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition cursor-pointer shrink-0"
            title="Switch Game Pack or import a custom .pack.json"
          >
            <Gamepad2 className="w-3.5 h-3.5 text-zinc-400" />
            <span className="hidden sm:inline">Packs</span>
          </button>
        </div>

        {/* Center: Clean Active District Selector */}
        <div className="relative flex-1 max-w-sm">
          <select
            aria-label="Select active district blueprint"
            value={activePlan.id}
            onChange={(e) => {
              handleSelectPlan(e.target.value);
              if (viewMode === 'planet') setViewMode('3d');
            }}
            className="w-full appearance-none rounded-lg bg-[#111113] border border-white/[0.08] hover:border-white/[0.15] pl-3 pr-8 py-1.5 text-xs font-medium text-zinc-200 focus:border-white/30 focus:outline-none cursor-pointer truncate transition"
          >
            {plans.map((p) => (
              <option key={p.id} value={p.id} className="bg-[#111113] text-zinc-100">
                {p.title} ({p.planetRegion?.label ?? 'Zone'})
              </option>
            ))}
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-zinc-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>

        {/* Right: Quiet Telemetry + Companion + Settings */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('inspect');
              setInspectSubTab('load');
            }}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-300 bg-[#111113] hover:bg-white/[0.06] border border-white/[0.08] transition cursor-pointer"
            title="Inspect Chunk Area Load & Game Rules"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                validation.valid ? 'bg-emerald-400' : 'bg-rose-400'
              }`}
            />
            <span className="font-mono text-[11px]">{validation.score}</span>
          </button>

          <button
            type="button"
            onClick={() => setCompanionModalOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#111113] hover:bg-white/[0.06] text-zinc-200 border border-white/[0.08] transition cursor-pointer"
            title="Pair iPhone QR, Windows Mini-HUD, or Tracing-Paper Overlay"
          >
            <Smartphone className="w-3.5 h-3.5 text-zinc-400" />
            <span className="hidden sm:inline">Companion</span>
            {companionClients > 0 && (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                {companionClients}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#111113] hover:bg-white/[0.06] text-zinc-300 border border-white/[0.08] transition cursor-pointer"
            title="AI Providers & Calibration Settings"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                hasLiveAI ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            <Settings className="w-3.5 h-3.5 text-zinc-400" />
            <span className="hidden md:inline">Settings</span>
          </button>
        </div>
      </header>

      {/* Edge-to-Edge Full-Bleed Creative Studio Split */}
      <main className="flex-1 flex flex-col xl:flex-row min-h-0 overflow-hidden">
        {/* LEFT: Full-Bleed Interactive Viewport */}
        <section className="relative flex-1 flex flex-col min-w-0 min-h-[580px] xl:min-h-0 bg-[#09090b]">
          {planetActionError && (
            <div className="absolute top-14 left-1/2 -translate-x-1/2 z-40 max-w-lg w-[92%] rounded-lg border border-rose-500/30 bg-[#181014]/95 backdrop-blur-md px-3.5 py-2 text-xs text-rose-200 flex items-center justify-between gap-2 shadow-xl">
              <span>{planetActionError}</span>
              <button
                type="button"
                onClick={() => setPlanetActionError(null)}
                className="text-rose-300 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Full-Bleed Viewport */}
          <div className="flex-1 min-h-0">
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

          {/* Floating Figma-Style Selection Action Bar */}
          {selectedObject && viewMode !== 'planet' && (
            <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-30 max-w-[94%] rounded-xl border border-white/[0.12] bg-[#111113]/95 backdrop-blur-xl px-3 py-1.5 flex flex-wrap items-center gap-2.5 text-xs shadow-2xl">
              <div className="flex items-center gap-2">
                <span className="font-medium text-zinc-100">{selectedObject.name}</span>
                <span className="font-mono text-[11px] text-zinc-400">
                  ({selectedObject.x},{selectedObject.y}) · {selectedObject.w}×{selectedObject.h} · L
                  {selectedObject.layer}
                </span>
                <span className="font-mono text-[11px] text-zinc-400">
                  {selectedObject.areaLoad.toFixed(0)} load
                </span>
              </div>

              <div className="h-4 w-px bg-white/[0.1]" />

              <div className="flex items-center gap-1">
                {!selectedObject.lockedAnchor && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateActivePlan(nudgeObject(effectivePlan, selectedObject.id, -1, 0))
                      }
                      title="Nudge West"
                      className="p-1.5 rounded-md hover:bg-white/[0.08] text-zinc-300 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateActivePlan(nudgeObject(effectivePlan, selectedObject.id, 0, -1))
                      }
                      title="Nudge North"
                      className="p-1.5 rounded-md hover:bg-white/[0.08] text-zinc-300 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateActivePlan(nudgeObject(effectivePlan, selectedObject.id, 0, 1))
                      }
                      title="Nudge South"
                      className="p-1.5 rounded-md hover:bg-white/[0.08] text-zinc-300 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateActivePlan(nudgeObject(effectivePlan, selectedObject.id, 1, 0))
                      }
                      title="Nudge East"
                      className="p-1.5 rounded-md hover:bg-white/[0.08] text-zinc-300 cursor-pointer"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateActivePlan(rotateObject(effectivePlan, selectedObject.id))
                      }
                      title="Rotate 90°"
                      className="flex items-center gap-1 px-2 py-1 rounded-md hover:bg-white/[0.08] text-zinc-200 text-[11px] font-medium cursor-pointer"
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
                      className="p-1.5 rounded-md hover:bg-rose-500/15 text-zinc-400 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedObjectId(null)}
                  className="p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer ml-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* RIGHT: Clean Flat Architectural Inspector Sidebar */}
        <aside className="w-full xl:w-[400px] 2xl:w-[424px] shrink-0 flex flex-col bg-[#0e0e11] border-t xl:border-t-0 xl:border-l border-white/[0.08] min-h-0">
          {/* Minimal Underline Navigation Strip */}
          <div className="h-10 shrink-0 grid grid-cols-4 border-b border-white/[0.07] px-2">
            {(
              [
                ['design', 'Design', Wand2],
                ['guide', 'Guide', BookOpen],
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
                  className={`relative flex items-center justify-center gap-1.5 text-xs font-medium transition cursor-pointer ${
                    active ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                  {active && (
                    <span className="absolute bottom-0 inset-x-3 h-[2px] rounded-full bg-white" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Quiet Context Meta Row (District Tier + Palette Swatches) */}
          <div className="shrink-0 px-4 py-2 border-b border-white/[0.06] flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2 min-w-0">
              <span className={`font-mono px-1.5 py-0.5 rounded border text-[10px] ${tierBadge.cls}`}>
                {tierBadge.label}
              </span>
              {effectivePlan.planetRegion && (
                <button
                  type="button"
                  onClick={() => setViewMode('planet')}
                  className="text-zinc-400 hover:text-zinc-100 truncate cursor-pointer transition"
                  title="View on 1:1 Planet Atlas"
                >
                  {effectivePlan.planetRegion.label}
                </button>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {effectivePlan.themePalette.slice(0, 4).map((swatch) => (
                <span
                  key={swatch.name}
                  className="w-2.5 h-2.5 rounded-full ring-1 ring-white/15"
                  style={{ backgroundColor: swatch.hex }}
                  title={`${swatch.name} — ${swatch.role}`}
                />
              ))}
            </div>
          </div>

          {/* Scrollable Inspector Body */}
          <div ref={rightPanelRef} className="flex-1 overflow-y-auto p-4">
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
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#161619] p-1 border border-white/[0.07]">
                  <button
                    type="button"
                    onClick={() => setGuideSubTab('steps')}
                    className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
                      guideSubTab === 'steps'
                        ? 'bg-[#26262b] text-white shadow-sm'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Build Steps
                  </button>
                  <button
                    type="button"
                    onClick={() => setGuideSubTab('shopping')}
                    className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
                      guideSubTab === 'shopping'
                        ? 'bg-[#26262b] text-white shadow-sm'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <Package className="w-3.5 h-3.5" />
                    Supplies &amp; Sets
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
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#161619] p-1 border border-white/[0.07]">
                  <button
                    type="button"
                    onClick={() => setInspectSubTab('load')}
                    className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
                      inspectSubTab === 'load'
                        ? 'bg-[#26262b] text-white shadow-sm'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <Gauge className="w-3.5 h-3.5" />
                    Load &amp; Audit
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectSubTab('coach')}
                    className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
                      inspectSubTab === 'coach'
                        ? 'bg-[#26262b] text-white shadow-sm'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Critique Coach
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
        </aside>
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
