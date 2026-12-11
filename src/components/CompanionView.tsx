import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import NoSleep from 'nosleep.js';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Focus,
  Globe,
  Layers,
  Lightbulb,
  ListChecks,
  Package,
  Radio,
  RotateCw,
  Snowflake,
  Sun,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ENDGAME_SANCTUARY_PLAN } from '../data/curatedBlueprints';
import {
  applyCompanionAction,
  flattenManualSteps,
  getPlanChunkWindows,
  resolveCompanionViewport,
  type CompanionAction,
  type CompanionSnapshot,
} from '../engine/companionSync';
import { validateBlueprint } from '../engine/validator';
import type { PathToolHotkey } from '../types/blueprint';

import { CompanionChunkMap } from './CompanionChunkMap';

const PATH_TOOL_LABEL: Record<PathToolHotkey, string> = {
  '1': '[1] Brush / Add',
  '2': '[2] Erase / Remove',
  '3': '[3] Refine Edges',
  '4': '[4] Quick Move',
};

const MODE_DOT: Record<string, string> = {
  prep: 'bg-zinc-400',
  terrain_water: 'bg-cyan-400',
  terrain_cliff: 'bg-emerald-400',
  path: 'bg-amber-400',
  items: 'bg-zinc-200',
};

function makeFallbackSnapshot(): CompanionSnapshot {
  const firstStepId = ENDGAME_SANCTUARY_PLAN.chapters[0]?.steps[0]?.id ?? null;
  return {
    plan: ENDGAME_SANCTUARY_PLAN,
    activeStepId: firstStepId,
    completedStepIds: [],
    focusedChunk: 'auto',
    season: 'meadow',
    updatedAt: Date.now(),
    source: 'companion',
  };
}

export const CompanionView: React.FC = () => {
  const [snapshot, setSnapshot] = useState<CompanionSnapshot>(makeFallbackSnapshot);
  const [hasServerState, setHasServerState] = useState(false);
  const [connected, setConnected] = useState(false);
  const [stepFocusMode, setStepFocusMode] = useState(true);
  const [drawerTab, setDrawerTab] = useState<'none' | 'districts' | 'steps' | 'shopping'>('none');
  const [shoppingScope, setShoppingScope] = useState<'district' | 'planet'>('district');
  const [switchingPlanId, setSwitchingPlanId] = useState<string | null>(null);
  const [wakeLocked, setWakeLocked] = useState(false);
  const [wakeNotice, setWakeNotice] = useState<string | null>(null);

  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const noSleepRef = useRef<NoSleep | null>(null);

  // Connect live SSE stream + hydrate initial server snapshot
  useEffect(() => {
    let closed = false;
    fetch('/api/companion/state')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { snapshot?: CompanionSnapshot | null } | null) => {
        if (!closed && data?.snapshot?.plan) {
          setSnapshot(data.snapshot);
          setHasServerState(true);
        }
      })
      .catch(() => {});

    const es = new EventSource('/api/companion/events?role=companion');
    es.onopen = () => {
      if (!closed) setConnected(true);
    };
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as {
          type?: string;
          snapshot?: CompanionSnapshot | null;
        };
        if ((msg.type === 'init' || msg.type === 'snapshot') && msg.snapshot?.plan) {
          setSnapshot(msg.snapshot);
          setHasServerState(true);
          setSwitchingPlanId(null);
        }
      } catch {
        // ignore malformed keepalive
      }
    };
    es.onerror = () => {
      if (!closed) setConnected(false);
    };

    return () => {
      closed = true;
      es.close();
    };
  }, []);

  // Keep Screen Awake: Native Wake Lock (HTTPS/localhost) + NoSleep silent video fallback (iOS Safari over LAN HTTP!)
  const toggleWakeLock = async () => {
    setWakeNotice(null);

    if (wakeLocked) {
      if (wakeLockRef.current) {
        try {
          await wakeLockRef.current.release();
        } catch {
          // ignore
        }
        wakeLockRef.current = null;
      }
      if (noSleepRef.current) {
        try {
          noSleepRef.current.disable();
        } catch {
          // ignore
        }
      }
      setWakeLocked(false);
      return;
    }

    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };

    // 1. Try native Screen Wake Lock first (works on localhost / HTTPS)
    if (nav.wakeLock) {
      try {
        const sentinel = await nav.wakeLock.request('screen');
        wakeLockRef.current = sentinel;
        setWakeLocked(true);
        setWakeNotice('Screen Wake ON — your display will stay awake while building.');
        return;
      } catch {
        // Fall through to NoSleep HTTP fallback
      }
    }

    // 2. Plain HTTP LAN fallback for iPhone Safari (plays tiny silent inline video inside tap gesture)
    try {
      if (!noSleepRef.current) {
        noSleepRef.current = new NoSleep();
      }
      await noSleepRef.current.enable();
      setWakeLocked(true);
      setWakeNotice('Screen Wake ON (iOS Wi-Fi mode) — your screen will stay awake!');
    } catch {
      setWakeLocked(false);
      setWakeNotice(
        'iOS blocked Wake Lock (Low Power Mode or autoplay policy). Quick fix: Settings → Display & Brightness → Auto-Lock → Never.'
      );
    }
  };

  useEffect(() => {
    return () => {
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
      }
      if (noSleepRef.current) {
        try {
          noSleepRef.current.disable();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const dispatchAction = useCallback((action: CompanionAction) => {
    // Optimistic local update for zero-latency iPhone/PC feel
    setSnapshot((prev) => applyCompanionAction(prev, action));
    fetch('/api/companion/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { snapshot?: CompanionSnapshot } | null) => {
        if (data?.snapshot?.plan) {
          setSnapshot(data.snapshot);
          setHasServerState(true);
        }
      })
      .catch(() => {});
  }, []);

  const flatSteps = useMemo(() => flattenManualSteps(snapshot.plan), [snapshot.plan]);
  const completedSet = useMemo(
    () => new Set(snapshot.completedStepIds),
    [snapshot.completedStepIds]
  );

  const currentEntry = useMemo(() => {
    if (flatSteps.length === 0) return null;
    return (
      flatSteps.find((f) => f.step.id === snapshot.activeStepId) ?? flatSteps[0]
    );
  }, [flatSteps, snapshot.activeStepId]);

  const chunkWindows = useMemo(() => getPlanChunkWindows(snapshot.plan), [snapshot.plan]);
  const viewport = useMemo(
    () =>
      resolveCompanionViewport(
        snapshot.plan,
        currentEntry?.step ?? null,
        snapshot.focusedChunk
      ),
    [snapshot.plan, currentEntry, snapshot.focusedChunk]
  );

  const validation = useMemo(() => validateBlueprint(snapshot.plan), [snapshot.plan]);

  const highlightedObjects = useMemo(() => {
    const ids = new Set(currentEntry?.step.highlightObjectIds ?? []);
    if (ids.size === 0) return [];
    return snapshot.plan.layers.objects.filter((o) => ids.has(o.id));
  }, [snapshot.plan.layers.objects, currentEntry]);

  // PC Mini-HUD keyboard shortcuts: Left/Right = Prev/Next Step, Space = Complete & Advance
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        dispatchAction({ type: 'step_delta', delta: -1 });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        dispatchAction({ type: 'step_delta', delta: 1 });
      } else if (e.key === ' ' && currentEntry) {
        e.preventDefault();
        dispatchAction({
          type: 'toggle_complete',
          stepId: currentEntry.step.id,
          autoAdvance: true,
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dispatchAction, currentEntry]);

  const completedCount = flatSteps.filter((f) => completedSet.has(f.step.id)).length;
  const pct = flatSteps.length > 0 ? Math.round((completedCount / flatSteps.length) * 100) : 0;
  const isCurrentDone = currentEntry ? completedSet.has(currentEntry.step.id) : false;

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col pb-24">
      {/* Compact Live-Synced Companion Top Bar */}
      <header className="sticky top-0 z-20 border-b border-white/[0.08] bg-[#0e0e11]/95 backdrop-blur-md px-3 py-2.5">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2.5">
            <span
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-mono font-medium bg-[#161619] border border-white/[0.08] text-zinc-200 shrink-0"
              title={
                connected
                  ? 'Live synced with Petit Planet Architect Studio'
                  : 'Reconnecting to Studio…'
              }
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  connected ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              {connected ? <Wifi className="w-3 h-3 text-zinc-400" /> : <WifiOff className="w-3 h-3 text-amber-400" />}
              {connected ? 'LIVE' : 'OFFLINE'}
            </span>
            <div className="min-w-0">
              <h1 className="text-xs font-semibold text-zinc-100 truncate">
                {snapshot.plan.title}
              </h1>
              <div className="text-[10px] text-zinc-500 font-mono tabular-nums truncate">
                {viewport.worldLabel} · {completedCount}/{flatSteps.length} ({pct}%)
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                dispatchAction({
                  type: 'set_season',
                  season: snapshot.season === 'meadow' ? 'winter' : 'meadow',
                })
              }
              className="p-1.5 rounded-lg bg-[#161619] border border-white/[0.08] text-zinc-300 hover:text-white transition cursor-pointer"
              title="Toggle Meadow / Winter Snow palette"
            >
              {snapshot.season === 'winter' ? (
                <Snowflake className="w-3.5 h-3.5 text-zinc-200" />
              ) : (
                <Sun className="w-3.5 h-3.5 text-zinc-300" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void toggleWakeLock()}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                wakeLocked
                  ? 'bg-amber-400 text-zinc-950 border-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.45)]'
                  : 'bg-[#161619] text-zinc-300 border-white/[0.08] hover:border-white/[0.18]'
              }`}
              title="Keep phone screen awake while building"
            >
              {wakeLocked ? (
                <span className="w-1.5 h-1.5 rounded-full bg-zinc-950 animate-pulse" />
              ) : (
                <Radio className="w-3 h-3 text-zinc-500" />
              )}
              {wakeLocked ? 'Awake ON' : 'Wake'}
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="max-w-lg mx-auto mt-2 h-1 rounded-full bg-white/[0.08] overflow-hidden">
          <div
            className="h-full bg-white transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </header>

      {/* Main Centered Companion Stack (Perfect for iPhone Portrait & Windows Side HUD) */}
      <main className="flex-1 w-full max-w-lg mx-auto px-3 py-3 space-y-3">
        {wakeNotice && (
          <div
            className={`rounded-lg border px-3 py-2 text-[11px] flex items-center justify-between gap-2 ${
              wakeLocked
                ? 'border-amber-500/30 bg-amber-500/10 text-amber-100'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
            }`}
          >
            <span>{wakeNotice}</span>
            <button
              type="button"
              onClick={() => setWakeNotice(null)}
              className="text-[10px] font-medium underline shrink-0 cursor-pointer"
            >
              OK
            </button>
          </div>
        )}

        {!hasServerState && (
          <div className="rounded-lg border border-white/[0.08] bg-[#121215] px-3 py-2 text-[11px] text-zinc-400">
            Waiting for Desktop Studio to sync your active planet… Showing starter Sanctuary preview until connected.
          </div>
        )}

        {/* Chunk Zoom Selector + Step Focus Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => dispatchAction({ type: 'select_chunk', focusedChunk: 'auto' })}
              className={`px-2 py-1 rounded-md text-[11px] font-medium border transition cursor-pointer ${
                snapshot.focusedChunk === 'auto'
                  ? 'bg-white text-zinc-950 border-white'
                  : 'bg-[#121215] text-zinc-400 border-white/[0.07] hover:text-zinc-200'
              }`}
            >
              Auto
            </button>
            {chunkWindows.map((cw) => (
              <button
                key={cw.key}
                type="button"
                onClick={() => dispatchAction({ type: 'select_chunk', focusedChunk: cw.key })}
                className={`px-2 py-1 rounded-md text-[11px] font-mono font-medium border transition cursor-pointer ${
                  snapshot.focusedChunk === cw.key
                    ? 'bg-[#26262b] text-white border-white/25'
                    : 'bg-[#121215] text-zinc-400 border-white/[0.07] hover:text-zinc-200'
                }`}
              >
                {cw.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => dispatchAction({ type: 'select_chunk', focusedChunk: 'full' })}
              className={`px-2 py-1 rounded-md text-[11px] font-medium border transition cursor-pointer ${
                snapshot.focusedChunk === 'full'
                  ? 'bg-[#26262b] text-white border-white/25'
                  : 'bg-[#121215] text-zinc-400 border-white/[0.07] hover:text-zinc-200'
              }`}
            >
              Full
            </button>
          </div>

          <button
            type="button"
            onClick={() => setStepFocusMode((s) => !s)}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition cursor-pointer ${
              stepFocusMode
                ? 'bg-[#26262b] text-white border-white/20'
                : 'bg-[#121215] text-zinc-400 border-white/[0.07] hover:text-zinc-200'
            }`}
          >
            <Focus className="w-3 h-3" />
            Spotlight
          </button>
        </div>

        {/* Zoomed 16×16 Tile-Counting Map */}
        <CompanionChunkMap
          plan={snapshot.plan}
          windowRect={viewport}
          activeStep={currentEntry?.step ?? null}
          stepFocusMode={stepFocusMode}
          season={snapshot.season}
        />

        {/* Active LEGO Step HUD Card */}
        {currentEntry ? (
          <div className="rounded-xl border border-white/[0.1] bg-[#121215] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-medium px-2 py-0.5 rounded bg-[#161619] border border-white/[0.08] text-zinc-300">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    MODE_DOT[currentEntry.chapter.mode] ?? MODE_DOT.items
                  }`}
                />
                {currentEntry.chapter.modeSlotLabel}
              </span>
              <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                Step {currentEntry.globalIndex + 1} / {currentEntry.totalSteps}
              </span>
            </div>

            <div>
              <div className="text-[11px] text-zinc-500">
                Ch. {currentEntry.chapterIndex + 1} · {currentEntry.chapter.title}
              </div>
              <h2 className="text-[15px] font-semibold text-white leading-snug mt-0.5">
                {currentEntry.step.title}
              </h2>
            </div>

            {/* Readable In-Game Control Tags */}
            <div className="flex flex-wrap gap-1.5">
              {currentEntry.step.layerTarget !== undefined && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono font-medium bg-[#18181c] text-zinc-100 border border-white/[0.1]">
                  <Layers className="w-3 h-3 text-zinc-400" />
                  Layer {currentEntry.step.layerTarget}
                </span>
              )}
              {currentEntry.step.pathTool && (
                <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-medium bg-[#18181c] text-zinc-200 border border-white/[0.1]">
                  {PATH_TOOL_LABEL[currentEntry.step.pathTool]}
                </span>
              )}
              {currentEntry.step.brushSize && (
                <span className="px-2 py-0.5 rounded-md text-[11px] font-mono text-zinc-300 bg-[#18181c] border border-white/[0.08]">
                  Tile: {currentEntry.step.brushSize}
                </span>
              )}
              {currentEntry.step.itemSubtab && (
                <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#18181c] text-zinc-200 border border-white/[0.08]">
                  Items → {currentEntry.step.itemSubtab}
                </span>
              )}
              {currentEntry.step.tileRegion && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono text-zinc-200 bg-[#18181c] border border-white/[0.08]">
                  <Compass className="w-3 h-3 text-zinc-400" />
                  ({currentEntry.step.tileRegion.x},{currentEntry.step.tileRegion.y}) ·{' '}
                  {currentEntry.step.tileRegion.w}×{currentEntry.step.tileRegion.h}
                </span>
              )}
            </div>

            <p className="text-[13px] text-zinc-300 leading-relaxed">
              {currentEntry.step.instruction}
            </p>

            {currentEntry.step.controlsHint && (
              <div className="text-[11px] font-mono text-zinc-300 bg-[#161619] border border-white/[0.07] rounded-md px-2.5 py-1.5">
                <span className="text-zinc-500">Controls:</span> {currentEntry.step.controlsHint}
              </div>
            )}

            {highlightedObjects.length > 0 && (
              <div className="rounded-lg bg-[#0e0e11] border border-white/[0.07] p-2.5 space-y-1.5">
                <div className="text-[10px] font-medium text-zinc-500">
                  Items in this step ({highlightedObjects.length})
                </div>
                <div className="space-y-1">
                  {highlightedObjects.map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center justify-between gap-2 text-xs bg-[#161619] rounded-md px-2.5 py-1.5 border border-white/[0.05]"
                    >
                      <span className="font-medium text-zinc-100 truncate">
                        {o.name}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-zinc-300 shrink-0 flex items-center gap-1.5">
                        ({o.x},{o.y}) · L{o.layer}
                        {o.rotation !== 0 && (
                          <span className="text-zinc-400 inline-flex items-center">
                            <RotateCw className="w-2.5 h-2.5 mr-0.5" />
                            {o.rotation}°
                          </span>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {currentEntry.step.proTip && (
              <div className="rounded-lg bg-[#161619] border border-white/[0.07] px-3 py-2 text-xs text-zinc-300 flex items-start gap-2">
                <Lightbulb className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{currentEntry.step.proTip}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-lg border border-white/[0.08] bg-[#121215] p-4 text-center text-xs text-zinc-500">
            No manual steps in this blueprint yet.
          </div>
        )}

        {/* Quick Secondary Drawers: Switch District, All Steps & Shopping List */}
        <div className="grid grid-cols-3 gap-0.5 rounded-lg bg-[#161619] p-0.5 border border-white/[0.07]">
          <button
            type="button"
            onClick={() => setDrawerTab((t) => (t === 'districts' ? 'none' : 'districts'))}
            className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-md text-[11px] font-medium transition cursor-pointer ${
              drawerTab === 'districts'
                ? 'bg-[#26262b] text-white shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Globe className="w-3.5 h-3.5 shrink-0" />
            Districts ({snapshot.availableDistricts?.length ?? 1})
          </button>
          <button
            type="button"
            onClick={() => setDrawerTab((t) => (t === 'steps' ? 'none' : 'steps'))}
            className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-md text-[11px] font-medium transition cursor-pointer ${
              drawerTab === 'steps'
                ? 'bg-[#26262b] text-white shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5 shrink-0" />
            Steps ({flatSteps.length})
          </button>
          <button
            type="button"
            onClick={() => setDrawerTab((t) => (t === 'shopping' ? 'none' : 'shopping'))}
            className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-md text-[11px] font-medium transition cursor-pointer ${
              drawerTab === 'shopping'
                ? 'bg-[#26262b] text-white shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Package className="w-3.5 h-3.5 shrink-0" />
            Shop ({validation.shoppingList.length})
          </button>
        </div>

        {drawerTab === 'districts' && (
          <div className="rounded-lg border border-white/[0.08] bg-[#121215] p-2.5 space-y-1.5">
            <div className="text-[11px] font-medium text-zinc-400 px-1">
              Switch active district live
            </div>
            {(snapshot.availableDistricts ?? []).length === 0 ? (
              <div className="text-xs text-zinc-500 px-1 py-2">
                Open your Desktop Studio to sync all built districts here.
              </div>
            ) : (
              (snapshot.availableDistricts ?? []).map((dist) => {
                const isActive = dist.planId === snapshot.plan.id;
                const isSwitching = switchingPlanId === dist.planId;
                return (
                  <button
                    key={dist.planId}
                    type="button"
                    onClick={() => {
                      if (!isActive) {
                        setSwitchingPlanId(dist.planId);
                        dispatchAction({ type: 'switch_plan', planId: dist.planId });
                      }
                      setDrawerTab('none');
                    }}
                    className={`w-full text-left rounded-md border px-2.5 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer transition ${
                      isActive
                        ? 'bg-[#1c1c21] border-white/25 text-white'
                        : 'bg-[#161619] border-white/[0.06] hover:border-white/[0.14] text-zinc-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: dist.accentHex }}
                      />
                      <div className="min-w-0">
                        <div className="font-medium truncate">{dist.name}</div>
                        <div className="text-[10px] font-mono text-zinc-500 truncate">
                          {dist.regionLabel}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono tabular-nums shrink-0 px-2 py-0.5 rounded bg-white/[0.06] text-zinc-300">
                      {isSwitching
                        ? 'Loading…'
                        : isActive
                          ? 'Active'
                          : `${dist.completedSteps}/${dist.totalSteps}`}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        )}

        {drawerTab === 'steps' && (
          <div className="rounded-lg border border-white/[0.08] bg-[#121215] p-2.5 space-y-1">
            {flatSteps.map((entry) => {
              const done = completedSet.has(entry.step.id);
              const active = currentEntry?.step.id === entry.step.id;
              return (
                <button
                  key={entry.step.id}
                  type="button"
                  onClick={() => {
                    dispatchAction({ type: 'select_step', stepId: entry.step.id });
                    setDrawerTab('none');
                  }}
                  className={`w-full text-left rounded-md border px-2.5 py-2 flex items-center gap-2 text-xs transition cursor-pointer ${
                    active
                      ? 'bg-[#1c1c21] border-white/25 text-white'
                      : done
                        ? 'bg-[#121215] border-white/[0.05] text-zinc-500 line-through'
                        : 'bg-[#161619] border-white/[0.06] text-zinc-200 hover:border-white/[0.12]'
                  }`}
                >
                  <span className="font-mono tabular-nums text-[10px] text-zinc-500 w-5 shrink-0">
                    #{entry.globalIndex + 1}
                  </span>
                  <span className="flex-1 truncate font-medium">{entry.step.title}</span>
                  {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                </button>
              );
            })}
          </div>
        )}

        {drawerTab === 'shopping' && (
          <div className="rounded-lg border border-white/[0.08] bg-[#121215] p-3 space-y-2.5">
            {snapshot.planetShopping && (
              <div className="grid grid-cols-2 gap-0.5 rounded-lg bg-[#0e0e11] p-0.5 border border-white/[0.07]">
                <button
                  type="button"
                  onClick={() => setShoppingScope('district')}
                  className={`py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                    shoppingScope === 'district'
                      ? 'bg-[#26262b] text-white'
                      : 'text-zinc-400'
                  }`}
                >
                  This district
                </button>
                <button
                  type="button"
                  onClick={() => setShoppingScope('planet')}
                  className={`py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                    shoppingScope === 'planet'
                      ? 'bg-[#26262b] text-white'
                      : 'text-zinc-400'
                  }`}
                >
                  Whole planet ({snapshot.planetShopping.builtCount}/{snapshot.planetShopping.totalDistricts})
                </button>
              </div>
            )}

            {shoppingScope === 'planet' && snapshot.planetShopping ? (
              <>
                <div className="text-[11px] text-zinc-300 flex items-center justify-between">
                  <span className="font-medium text-zinc-100">
                    {snapshot.planetShopping.planetName}
                  </span>
                  <span className="font-mono tabular-nums text-zinc-400">
                    Houses: {snapshot.planetShopping.totalNeighbors}/{snapshot.planetShopping.maxNeighbors}
                  </span>
                </div>
                {snapshot.planetShopping.craftingMaterials.length > 0 && (
                  <div>
                    <div className="text-[10px] font-medium text-zinc-500 mb-1.5">
                      Planet-wide crafting totals
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {snapshot.planetShopping.craftingMaterials.map((m) => (
                        <span
                          key={m.material}
                          className="px-2 py-1 rounded-md text-xs font-mono bg-[#161619] text-zinc-200 border border-white/[0.08]"
                        >
                          {m.count}× {m.material}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <div className="text-[10px] font-medium text-zinc-500 mb-1.5">
                    Master planet items ({snapshot.planetShopping.items.length})
                  </div>
                  <div className="space-y-1 max-h-56 overflow-y-auto">
                    {snapshot.planetShopping.items.map((item) => (
                      <div
                        key={item.catalogId}
                        className="flex items-center justify-between gap-2 text-xs bg-[#161619] rounded-md px-2.5 py-1.5 border border-white/[0.05]"
                      >
                        <span className="text-zinc-200 truncate">
                          <strong className="text-zinc-400 font-mono mr-1.5">{item.count}×</strong>
                          {item.name}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                          {item.subtab}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <>
                {validation.craftingMaterials.length > 0 && (
                  <div>
                    <div className="text-[10px] font-medium text-zinc-500 mb-1.5">
                      Crafting materials needed
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {validation.craftingMaterials.map((m) => (
                        <span
                          key={m.material}
                          className="px-2 py-1 rounded-md text-xs font-mono bg-[#161619] text-zinc-200 border border-white/[0.08]"
                        >
                          {m.count}× {m.material}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <div className="text-[10px] font-medium text-zinc-500 mb-1.5">
                    District item checklist
                  </div>
                  <div className="space-y-1 max-h-56 overflow-y-auto">
                    {validation.shoppingList.map((item) => (
                      <div
                        key={item.catalogId}
                        className="flex items-center justify-between gap-2 text-xs bg-[#161619] rounded-md px-2.5 py-1.5 border border-white/[0.05]"
                      >
                        <span className="text-zinc-200 truncate">
                          <strong className="text-zinc-400 font-mono mr-1.5">{item.count}×</strong>
                          {item.name}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                          {item.subtab}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        <div className="text-center text-[10px] text-zinc-600 pb-2">
          PC shortcuts: ← / → change step · Space mark done &amp; advance · Zero game interaction
        </div>
      </main>

      {/* Sticky Thumb-Friendly Bottom Action Bar (iPhone & PC Side HUD) */}
      <footer className="fixed bottom-0 inset-x-0 z-30 border-t border-white/[0.08] bg-[#0e0e11]/95 backdrop-blur-md px-3 py-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))]">
        <div className="max-w-lg mx-auto grid grid-cols-[auto_1fr_auto] gap-2">
          <button
            type="button"
            disabled={!currentEntry || currentEntry.globalIndex === 0}
            onClick={() => dispatchAction({ type: 'step_delta', delta: -1 })}
            className="px-3.5 py-2.5 rounded-lg bg-[#161619] hover:bg-[#1f1f24] text-zinc-200 border border-white/[0.08] disabled:opacity-35 flex items-center gap-1 text-xs font-medium transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            Prev
          </button>

          <button
            type="button"
            disabled={!currentEntry}
            onClick={() =>
              currentEntry &&
              dispatchAction({
                type: 'toggle_complete',
                stepId: currentEntry.step.id,
                autoAdvance: !isCurrentDone,
              })
            }
            className={`py-2.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              isCurrentDone
                ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-500/35'
                : 'bg-white hover:bg-zinc-200 text-zinc-950'
            }`}
          >
            <Check className="w-4 h-4" />
            {isCurrentDone ? 'Completed (Tap to Undo)' : 'Done & Next Step'}
          </button>

          <button
            type="button"
            disabled={!currentEntry || currentEntry.globalIndex >= currentEntry.totalSteps - 1}
            onClick={() => dispatchAction({ type: 'step_delta', delta: 1 })}
            className="px-3.5 py-2.5 rounded-lg bg-[#161619] hover:bg-[#1f1f24] text-zinc-200 border border-white/[0.08] disabled:opacity-35 flex items-center gap-1 text-xs font-medium transition cursor-pointer"
          >
            Next
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </footer>
    </div>
  );
};
