import React from 'react';
import {
  CheckCircle2,
  Circle,
  Compass,
  Lightbulb,
  Sparkles,
  Target,
  Wrench,
} from 'lucide-react';
import type { BlueprintPlan, ManualStep, PlanetMakerModeId } from '../types/blueprint';

interface LegoManualPanelProps {
  plan: BlueprintPlan;
  completedStepIds: Set<string>;
  onToggleStepComplete: (stepId: string) => void;
  activeStepId: string | null;
  onSelectStep: (step: ManualStep | null) => void;
}

const MODE_BADGE_STYLE: Record<PlanetMakerModeId, string> = {
  prep: 'bg-slate-700/60 text-slate-200 border-slate-600/60',
  terrain_water: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
  terrain_cliff: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40',
  path: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  items: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
};

const PATH_TOOL_LABEL: Record<string, string> = {
  '1': '[1] Brush / Add',
  '2': '[2] Erase / Remove',
  '3': '[3] Refine Edges (Scissors)',
  '4': '[4] Quick Move',
};

export const LegoManualPanel: React.FC<LegoManualPanelProps> = ({
  plan,
  completedStepIds,
  onToggleStepComplete,
  activeStepId,
  onSelectStep,
}) => {
  const totalSteps = plan.chapters.reduce((sum, ch) => sum + ch.steps.length, 0);
  const doneCount = plan.chapters.reduce(
    (sum, ch) => sum + ch.steps.filter((s) => completedStepIds.has(s.id)).length,
    0
  );
  const progressPct = totalSteps > 0 ? Math.round((doneCount / totalSteps) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Progress Header */}
      <div className="rounded-xl bg-slate-900/75 border border-slate-800 p-3.5">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h3 className="text-sm font-bold text-slate-100">
              LEGO Manual · Zero-Teardown Build Order
            </h3>
            <p className="text-xs text-slate-400">
              Click any step to spotlight its exact tiles and items on the canvas.
            </p>
          </div>
          <span className="font-mono text-xs font-semibold text-sky-300 bg-sky-500/15 border border-sky-400/30 px-2.5 py-1 rounded-lg">
            {doneCount}/{totalSteps} · {progressPct}%
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Chapters */}
      <div className="space-y-3">
        {plan.chapters.map((chapter, chIdx) => (
          <div
            key={chapter.id}
            className="rounded-xl border border-slate-800/90 bg-slate-900/60 overflow-hidden"
          >
            <div className="px-3.5 py-2.5 bg-slate-900/90 border-b border-slate-800/80 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md border ${
                      MODE_BADGE_STYLE[chapter.mode]
                    }`}
                  >
                    {chapter.modeSlotLabel}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">
                    Chapter {chIdx + 1}
                  </span>
                </div>
                <h4 className="text-xs sm:text-sm font-bold text-slate-100 mt-1">
                  {chapter.title}
                </h4>
                <p className="text-[11px] text-slate-400">{chapter.summary}</p>
              </div>
            </div>

            <div className="divide-y divide-slate-800/60">
              {chapter.steps.map((step) => {
                const isDone = completedStepIds.has(step.id);
                const isActive = activeStepId === step.id;
                return (
                  <div
                    key={step.id}
                    onClick={() => onSelectStep(isActive ? null : step)}
                    className={`p-3 transition cursor-pointer ${
                      isActive
                        ? 'bg-sky-500/12 border-l-2 border-l-sky-400'
                        : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleStepComplete(step.id);
                        }}
                        className="mt-0.5 shrink-0 cursor-pointer"
                        title={isDone ? 'Mark step incomplete' : 'Mark step done'}
                      >
                        {isDone ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-500 hover:text-sky-400" />
                        )}
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span
                            className={`text-xs font-semibold ${
                              isDone ? 'line-through text-slate-500' : 'text-slate-100'
                            }`}
                          >
                            {step.title}
                          </span>
                          <div className="flex flex-wrap items-center gap-1">
                            {step.layerTarget !== undefined && (
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-200 border border-indigo-400/30">
                                Layer {step.layerTarget}
                              </span>
                            )}
                            {step.pathTool && (
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/30">
                                {PATH_TOOL_LABEL[step.pathTool]}
                              </span>
                            )}
                            {step.brushSize && (
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                                Tile: {step.brushSize}
                              </span>
                            )}
                            {step.itemSubtab && (
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                Tab: {step.itemSubtab}
                              </span>
                            )}
                          </div>
                        </div>

                        <p className="text-xs text-slate-300/90 mt-1 leading-relaxed">
                          {step.instruction}
                        </p>

                        {step.controlsHint && (
                          <div className="flex items-center gap-1.5 mt-1.5 text-[11px] font-mono text-amber-300/90">
                            <Wrench className="w-3 h-3 shrink-0" />
                            <span>{step.controlsHint}</span>
                          </div>
                        )}

                        {step.proTip && (
                          <div className="flex items-start gap-1.5 mt-2 rounded-lg bg-sky-500/10 border border-sky-500/20 px-2.5 py-1.5 text-[11px] text-sky-200/90">
                            <Lightbulb className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                            <span>{step.proTip}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Future Endgame Upgrade Hooks (if Early or Mid plan) */}
      {plan.futureUpgradeHooks && plan.futureUpgradeHooks.length > 0 && (
        <div className="rounded-xl border border-indigo-500/35 bg-indigo-950/35 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-300 mb-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            Future Lv. 23+ Terraforming Upgrade Hooks
          </div>
          <ul className="space-y-1.5 text-xs text-slate-300">
            {plan.futureUpgradeHooks.map((hook, i) => (
              <li key={i} className="flex items-start gap-2">
                <Target className="w-3.5 h-3.5 text-indigo-400 shrink-0 mt-0.5" />
                <span>{hook}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Pro Architect Design Notes */}
      {plan.designNotes.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200 mb-2">
            <Compass className="w-3.5 h-3.5 text-sky-400" />
            Why This Layout Works (Pro Heuristics Applied)
          </div>
          <ul className="space-y-1.5 text-xs text-slate-400">
            {plan.designNotes.map((note, idx) => (
              <li key={idx} className="leading-relaxed">
                • {note}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
