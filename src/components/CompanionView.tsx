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
  ListChecks,
  Package,
  Radio,
  RotateCw,
  Snowflake,
  Sparkles,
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

const MODE_BADGE: Record<string, string> = {
  prep: 'bg-slate-700/80 text-slate-100 border-slate-500/50',
  terrain_water: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50',
  terrain_cliff: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50',
  path: 'bg-amber-500/20 text-amber-200 border-amber-400/50',
  items: 'bg-sky-500/20 text-sky-200 border-sky-400/50',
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
    <div className="min-h-screen bg-[#070d1c] text-slate-100 flex flex-col pb-24">
      {/* Compact Live-Synced Companion Top Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-800/90 bg-[#090f20]/95 backdrop-blur-md px-3 py-2">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                connected
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
              }`}
              title={
                connected
                  ? 'Live synced with Petit Planet Architect Studio'
                  : 'Reconnecting to Studio…'
              }
            >
              {connected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {connected ? 'LIVE' : 'OFFLINE'}
            </span>
            <div className="min-w-0">
              <h1 className="text-xs font-extrabold text-slate-100 truncate">
                {snapshot.plan.title}
              </h1>
              <div className="text-[10px] text-slate-400 font-mono truncate">
                {viewport.worldLabel} · {completedCount}/{flatSteps.length} done ({pct}%)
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
              className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:border-sky-400/50 cursor-pointer"
              title="Toggle Meadow / Winter Snow palette"
            >
              {snapshot.season === 'winter' ? (
                <Snowflake className="w-3.5 h-3.5 text-sky-300" />
              ) : (
                <Sun className="w-3.5 h-3.5 text-amber-300" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void toggleWakeLock()}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                wakeLocked
                  ? 'bg-amber-400 text-slate-950 border-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.65)]'
                  : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-amber-400/50'
              }`}
              title="Keep phone screen awake while building"
            >
              {wakeLocked ? (
                <span className="w-2 h-2 rounded-full bg-slate-950 animate-pulse" />
              ) : (
                <Radio className="w-3 h-3 text-slate-400" />
              )}
              {wakeLocked ? 'Awake ON' : 'Wake'}
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="max-w-lg mx-auto mt-1.5 h-1.5 rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </header>

      {/* Main Centered Companion Stack (Perfect for iPhone Portrait & Windows Side HUD) */}
      <main className="flex-1 w-full max-w-lg mx-auto px-3 py-3 space-y-3">
        {wakeNotice && (
          <div
            className={`rounded-xl border px-3 py-2 text-[11px] flex items-center justify-between gap-2 ${
              wakeLocked
                ? 'border-amber-400/50 bg-amber-500/15 text-amber-100'
                : 'border-red-500/40 bg-red-950/35 text-red-200'
            }`}
          >
            <span>{wakeNotice}</span>
            <button
              type="button"
              onClick={() => setWakeNotice(null)}
              className="text-[10px] font-bold underline shrink-0 cursor-pointer"
            >
              OK
            </button>
          </div>
        )}

        {!hasServerState && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-950/25 px-3 py-2 text-[11px] text-amber-200">
            Waiting for Desktop Studio to push your active planet… Showing starter Sanctuary preview until Studio connects.
          </div>
        )}

        {/* Chunk Zoom Selector + Step Focus Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => dispatchAction({ type: 'select_chunk', focusedChunk: 'auto' })}
              className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                snapshot.focusedChunk === 'auto'
                  ? 'bg-sky-500/25 text-sky-200 border-sky-400/60'
                  : 'bg-slate-900 text-slate-400 border-slate-800'
              }`}
            >
              Auto ★
            </button>
            {chunkWindows.map((cw) => (
              <button
                key={cw.key}
                type="button"
                onClick={() => dispatchAction({ type: 'select_chunk', focusedChunk: cw.key })}
                className={`px-2 py-1 rounded-lg text-[11px] font-mono font-semibold border cursor-pointer ${
                  snapshot.focusedChunk === cw.key
                    ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/60'
                    : 'bg-slate-900 text-slate-400 border-slate-800'
                }`}
              >
                {cw.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => dispatchAction({ type: 'select_chunk', focusedChunk: 'full' })}
              className={`px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                snapshot.focusedChunk === 'full'
                  ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                  : 'bg-slate-900 text-slate-400 border-slate-800'
              }`}
            >
              Full
            </button>
          </div>

          <button
            type="button"
            onClick={() => setStepFocusMode((s) => !s)}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
              stepFocusMode
                ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                : 'bg-slate-900 text-slate-400 border-slate-800'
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
          <div className="rounded-2xl border border-sky-400/40 bg-slate-900/90 p-3.5 space-y-2.5 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-md border ${
                  MODE_BADGE[currentEntry.chapter.mode] ?? MODE_BADGE.items
                }`}
              >
                {currentEntry.chapter.modeSlotLabel}
              </span>
              <span className="text-[11px] font-mono font-bold text-slate-300">
                Step {currentEntry.globalIndex + 1} / {currentEntry.totalSteps}
              </span>
            </div>

            <div>
              <div className="text-[11px] text-slate-400 font-semibold">
                Ch. {currentEntry.chapterIndex + 1}: {currentEntry.chapter.title}
              </div>
              <h2 className="text-base font-extrabold text-white leading-snug mt-0.5">
                {currentEntry.step.title}
              </h2>
            </div>

            {/* Big Readable In-Game Control Pills */}
            <div className="flex flex-wrap gap-1.5">
              {currentEntry.step.layerTarget !== undefined && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-sky-500/20 text-sky-200 border border-sky-400/45">
                  <Layers className="w-3.5 h-3.5" />
                  Layer {currentEntry.step.layerTarget}
                </span>
              )}
              {currentEntry.step.pathTool && (
                <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-amber-500/20 text-amber-200 border border-amber-400/45">
                  {PATH_TOOL_LABEL[currentEntry.step.pathTool]}
                </span>
              )}
              {currentEntry.step.brushSize && (
                <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-slate-800 text-slate-200 border border-slate-600">
                  Tile: {currentEntry.step.brushSize}
                </span>
              )}
              {currentEntry.step.itemSubtab && (
                <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-500/20 text-indigo-200 border border-indigo-400/45">
                  Items → {currentEntry.step.itemSubtab}
                </span>
              )}
              {currentEntry.step.tileRegion && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-emerald-500/15 text-emerald-200 border border-emerald-500/35">
                  <Compass className="w-3.5 h-3.5" />
                  ({currentEntry.step.tileRegion.x},{currentEntry.step.tileRegion.y}) ·{' '}
                  {currentEntry.step.tileRegion.w}×{currentEntry.step.tileRegion.h}
                </span>
              )}
            </div>

            <p className="text-[13px] text-slate-200 leading-relaxed">
              {currentEntry.step.instruction}
            </p>

            {currentEntry.step.controlsHint && (
              <div className="text-[11px] font-mono text-sky-300 bg-sky-950/40 border border-sky-500/25 rounded-lg px-2.5 py-1.5">
                Controls: {currentEntry.step.controlsHint}
              </div>
            )}

            {highlightedObjects.length > 0 && (
              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-2.5 space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Items to Place in This Step ({highlightedObjects.length})
                </div>
                <div className="space-y-1">
                  {highlightedObjects.map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center justify-between gap-2 text-xs bg-slate-900/80 rounded-lg px-2.5 py-1.5"
                    >
                      <span className="font-semibold text-slate-100 truncate">
                        {o.name}
                      </span>
                      <span className="font-mono text-[11px] text-sky-300 shrink-0 flex items-center gap-1.5">
                        ({o.x},{o.y}) · L{o.layer}
                        {o.rotation !== 0 && (
                          <span className="text-amber-300 inline-flex items-center">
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
              <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 px-3 py-2 text-xs text-amber-200 flex items-start gap-2">
                <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                <span>{currentEntry.step.proTip}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-center text-xs text-slate-400">
            No LEGO manual steps in this blueprint yet.
          </div>
        )}

        {/* Quick Secondary Drawers: Switch District, All Steps & Shopping List */}
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => setDrawerTab((t) => (t === 'districts' ? 'none' : 'districts'))}
            className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
              drawerTab === 'districts'
                ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                : 'bg-slate-900/80 text-slate-300 border-slate-800'
            }`}
          >
            <Globe className="w-3.5 h-3.5 shrink-0" />
            Districts ({snapshot.availableDistricts?.length ?? 1})
          </button>
          <button
            type="button"
            onClick={() => setDrawerTab((t) => (t === 'steps' ? 'none' : 'steps'))}
            className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
              drawerTab === 'steps'
                ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                : 'bg-slate-900/80 text-slate-300 border-slate-800'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5 shrink-0" />
            Steps ({flatSteps.length})
          </button>
          <button
            type="button"
            onClick={() => setDrawerTab((t) => (t === 'shopping' ? 'none' : 'shopping'))}
            className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
              drawerTab === 'shopping'
                ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
                : 'bg-slate-900/80 text-slate-300 border-slate-800'
            }`}
          >
            <Package className="w-3.5 h-3.5 shrink-0" />
            Shop ({validation.shoppingList.length})
          </button>
        </div>

        {drawerTab === 'districts' && (
          <div className="rounded-xl border border-amber-400/35 bg-slate-900/90 p-2.5 space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 px-1">
              Switch Active District Live (Syncs MacBook + Phone)
            </div>
            {(snapshot.availableDistricts ?? []).length === 0 ? (
              <div className="text-xs text-slate-400 px-1 py-2">
                Open your MacBook Studio to sync all built districts here.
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
                    className={`w-full text-left rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer transition ${
                      isActive
                        ? 'bg-sky-500/20 border-sky-400/60 text-white'
                        : 'bg-slate-950/65 border-slate-800 hover:border-slate-600 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: dist.accentHex }}
                      />
                      <div className="min-w-0">
                        <div className="font-bold truncate">{dist.name}</div>
                        <div className="text-[10px] font-mono text-slate-400 truncate">
                          {dist.regionLabel}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono shrink-0 px-2 py-0.5 rounded bg-slate-800 text-slate-300">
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
          <div className="rounded-xl border border-slate-800 bg-slate-900/85 p-2.5 space-y-1.5">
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
                  className={`w-full text-left rounded-lg border px-2.5 py-2 flex items-center gap-2 text-xs cursor-pointer ${
                    active
                      ? 'bg-sky-500/20 border-sky-400/60 text-white'
                      : done
                        ? 'bg-emerald-950/25 border-emerald-500/25 text-slate-400 line-through'
                        : 'bg-slate-950/60 border-slate-800 text-slate-200'
                  }`}
                >
                  <span className="font-mono text-[10px] text-slate-400 w-5 shrink-0">
                    #{entry.globalIndex + 1}
                  </span>
                  <span className="flex-1 truncate font-semibold">{entry.step.title}</span>
                  {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                </button>
              );
            })}
          </div>
        )}

        {drawerTab === 'shopping' && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/85 p-3 space-y-2.5">
            {snapshot.planetShopping && (
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-950/80 p-1 border border-slate-800">
                <button
                  type="button"
                  onClick={() => setShoppingScope('district')}
                  className={`py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                    shoppingScope === 'district'
                      ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                      : 'text-slate-400'
                  }`}
                >
                  This District
                </button>
                <button
                  type="button"
                  onClick={() => setShoppingScope('planet')}
                  className={`py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                    shoppingScope === 'planet'
                      ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                      : 'text-slate-400'
                  }`}
                >
                  Whole Planet ({snapshot.planetShopping.builtCount}/{snapshot.planetShopping.totalDistricts})
                </button>
              </div>
            )}

            {shoppingScope === 'planet' && snapshot.planetShopping ? (
              <>
                <div className="text-[11px] text-slate-300 flex items-center justify-between">
                  <span className="font-bold text-emerald-300">
                    {snapshot.planetShopping.planetName}
                  </span>
                  <span className="font-mono text-amber-300">
                    Houses: {snapshot.planetShopping.totalNeighbors}/{snapshot.planetShopping.maxNeighbors}
                  </span>
                </div>
                {snapshot.planetShopping.craftingMaterials.length > 0 && (
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-1.5">
                      Planet-Wide Crafting Totals
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {snapshot.planetShopping.craftingMaterials.map((m) => (
                        <span
                          key={m.material}
                          className="px-2 py-1 rounded-lg text-xs font-mono bg-amber-500/15 text-amber-200 border border-amber-400/35"
                        >
                          {m.count}× {m.material}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Master Planet Items ({snapshot.planetShopping.items.length} unique)
                  </div>
                  <div className="space-y-1 max-h-56 overflow-y-auto">
                    {snapshot.planetShopping.items.map((item) => (
                      <div
                        key={item.catalogId}
                        className="flex items-center justify-between gap-2 text-xs bg-slate-950/70 rounded-lg px-2.5 py-1.5"
                      >
                        <span className="text-slate-200 truncate">
                          <strong className="text-emerald-300 font-mono mr-1.5">{item.count}×</strong>
                          {item.name}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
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
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-1.5">
                      Crafting Materials Needed
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {validation.craftingMaterials.map((m) => (
                        <span
                          key={m.material}
                          className="px-2 py-1 rounded-lg text-xs font-mono bg-amber-500/15 text-amber-200 border border-amber-400/35"
                        >
                          {m.count}× {m.material}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    District Item Checklist
                  </div>
                  <div className="space-y-1 max-h-56 overflow-y-auto">
                    {validation.shoppingList.map((item) => (
                      <div
                        key={item.catalogId}
                        className="flex items-center justify-between gap-2 text-xs bg-slate-950/70 rounded-lg px-2.5 py-1.5"
                      >
                        <span className="text-slate-200 truncate">
                          <strong className="text-sky-300 font-mono mr-1.5">{item.count}×</strong>
                          {item.name}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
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

        <div className="text-center text-[10px] text-slate-500 pb-2">
          PC Shortcuts: ← / → change step · Space mark done & advance · Zero game interaction
        </div>
      </main>

      {/* Sticky Thumb-Friendly Bottom Action Bar (iPhone & PC Side HUD) */}
      <footer className="fixed bottom-0 inset-x-0 z-30 border-t border-slate-800 bg-[#090f20]/96 backdrop-blur-md px-3 py-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))]">
        <div className="max-w-lg mx-auto grid grid-cols-[auto_1fr_auto] gap-2">
          <button
            type="button"
            disabled={!currentEntry || currentEntry.globalIndex === 0}
            onClick={() => dispatchAction({ type: 'step_delta', delta: -1 })}
            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 disabled:opacity-35 flex items-center gap-1 text-xs font-bold cursor-pointer"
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
            className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-lg ${
              isCurrentDone
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50'
                : 'bg-emerald-400 hover:bg-emerald-300 text-slate-950 shadow-emerald-500/20'
            }`}
          >
            <Check className="w-4 h-4" />
            {isCurrentDone ? 'Completed (Tap to Undo)' : 'Done & Next Step'}
          </button>

          <button
            type="button"
            disabled={!currentEntry || currentEntry.globalIndex >= currentEntry.totalSteps - 1}
            onClick={() => dispatchAction({ type: 'step_delta', delta: 1 })}
            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 disabled:opacity-35 flex items-center gap-1 text-xs font-bold cursor-pointer"
          >
            Next
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </footer>
    </div>
  );
};
