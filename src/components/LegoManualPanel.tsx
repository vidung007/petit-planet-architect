import React from 'react';
import {
  CheckCircle2,
  Circle,
  Compass,
  Lightbulb,
  Target,
  Wrench,
} from 'lucide-react';
import type { BlueprintPlan, ManualStep } from '../types/blueprint';

interface LegoManualPanelProps {
  plan: BlueprintPlan;
  completedStepIds: Set<string>;
  onToggleStepComplete: (stepId: string) => void;
  activeStepId: string | null;
  onSelectStep: (step: ManualStep | null) => void;
}

const PATH_TOOL_LABEL: Record<string, string> = {
  '1': '[1] Brush',
  '2': '[2] Erase',
  '3': '[3] Refine Edges',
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
      {/* Minimal Progress Bar */}
      <div className="space-y-2 pb-3 border-b border-white/[0.06]">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold text-zinc-100">Build sequence</h3>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              Select a step to isolate its tiles and objects on the canvas.
            </p>
          </div>
          <span className="font-mono text-xs text-zinc-300 shrink-0">
            {doneCount}/{totalSteps}
          </span>
        </div>
        <div className="w-full h-1 rounded-full bg-white/[0.08] overflow-hidden">
          <div
            className="h-full bg-white transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Chapters */}
      <div className="space-y-4">
        {plan.chapters.map((chapter, chIdx) => (
          <div key={chapter.id} className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-500 uppercase tracking-wider">
                  <span>0{chIdx + 1}</span>
                  <span>·</span>
                  <span>{chapter.modeSlotLabel}</span>
                </div>
                <h4 className="text-xs font-semibold text-zinc-100 mt-0.5">
                  {chapter.title}
                </h4>
              </div>
            </div>

            <div className="rounded-lg border border-white/[0.07] bg-[#121215] divide-y divide-white/[0.05] overflow-hidden">
              {chapter.steps.map((step) => {
                const isDone = completedStepIds.has(step.id);
                const isActive = activeStepId === step.id;
                return (
                  <div
                    key={step.id}
                    onClick={() => onSelectStep(isActive ? null : step)}
                    className={`p-3 transition cursor-pointer ${
                      isActive
                        ? 'bg-white/[0.06] border-l-2 border-l-white'
                        : 'hover:bg-white/[0.03]'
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
                        title={isDone ? 'Mark incomplete' : 'Mark complete'}
                      >
                        {isDone ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Circle className="w-4 h-4 text-zinc-600 hover:text-zinc-300" />
                        )}
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span
                            className={`text-xs font-medium ${
                              isDone ? 'line-through text-zinc-500' : 'text-zinc-100'
                            }`}
                          >
                            {step.title}
                          </span>
                          <div className="flex flex-wrap items-center gap-1">
                            {step.layerTarget !== undefined && (
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/[0.07] text-zinc-200">
                                L{step.layerTarget}
                              </span>
                            )}
                            {step.pathTool && (
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/[0.07] text-zinc-300">
                                {PATH_TOOL_LABEL[step.pathTool]}
                              </span>
                            )}
                            {step.brushSize && (
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/[0.05] text-zinc-400">
                                Tile {step.brushSize}
                              </span>
                            )}
                            {step.itemSubtab && (
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/[0.05] text-zinc-300">
                                {step.itemSubtab}
                              </span>
                            )}
                          </div>
                        </div>

                        <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                          {step.instruction}
                        </p>

                        {step.controlsHint && (
                          <div className="flex items-center gap-1.5 mt-1.5 text-[11px] font-mono text-zinc-500">
                            <Wrench className="w-3 h-3 shrink-0" />
                            <span>{step.controlsHint}</span>
                          </div>
                        )}

                        {step.proTip && (
                          <div className="flex items-start gap-1.5 mt-2 rounded-md bg-white/[0.04] border border-white/[0.06] px-2.5 py-1.5 text-[11px] text-zinc-300">
                            <Lightbulb className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" />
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

      {/* Future Endgame Upgrade Hooks */}
      {plan.futureUpgradeHooks && plan.futureUpgradeHooks.length > 0 && (
        <div className="pt-3 border-t border-white/[0.07] space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
            <Target className="w-3.5 h-3.5 text-zinc-400" />
            Future Lv. 23+ upgrades
          </div>
          <ul className="space-y-1.5 text-xs text-zinc-400">
            {plan.futureUpgradeHooks.map((hook, i) => (
              <li key={i} className="leading-relaxed">
                — {hook}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Design Notes */}
      {plan.designNotes.length > 0 && (
        <div className="pt-3 border-t border-white/[0.07] space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
            <Compass className="w-3.5 h-3.5 text-zinc-400" />
            Architectural notes
          </div>
          <ul className="space-y-1.5 text-xs text-zinc-400">
            {plan.designNotes.map((note, idx) => (
              <li key={idx} className="leading-relaxed">
                — {note}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
