import React, { useRef, useState } from 'react';
import { cardDisplayName } from '../../../lib/cardCount';
import { LAYER_MODAL, LAYER_MODAL_BACKDROP } from '../../../lib/layers';
import type { CoverChoice } from './attempt';
import { panelScrollClassName, useScrollsVertically } from './CardListPanel';
import { checkCover, coverCompletionAction, coverSkillsOf, defaultPickOf } from './completionCover';
import { ScrollIndicator } from './ScrollIndicator';
import { findInstanceAnywhere, type TableAction, type TableState } from './tableReducer';
import { useEscapeLayer } from './useEscapeLayer';
import { safeModalMaxHeight, safeModalWidth } from './useSafeAreaInsets';

// The cover step of a completion (#2269): it opens when a card on the table reads who used a skill to complete the
// mission. It lists the involved personnel with the default cover picked, and each branch's skills met or unmet.
// Confirm completes the mission with the picked cover, enabled only when it meets every skill of one branch
// (`checkCover`). Cancel, Escape and the backdrop close it with nothing done, so the mission stays not complete.
export function CompletionCoverPanel({
  table,
  missionIndex,
  choice,
  onConfirm,
  onClose,
}: {
  table: TableState;
  missionIndex: number;
  choice: CoverChoice;
  /** Completes the mission with the completion action that carries the cover. */
  onConfirm: (completion: TableAction) => void;
  onClose: () => void;
}) {
  useEscapeLayer(onClose);
  const [picked, setPicked] = useState<string[]>(() => defaultPickOf(choice));
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrolls = useScrollsVertically(scrollRef, choice.personnel.length > 0, [choice.personnel.length]);
  const mission = cardDisplayName(table.missions[missionIndex]?.mission?.card);
  const check = checkCover(choice, picked);
  const toggle = (id: string) => setPicked((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]));

  return (
    <>
      <button
        type="button"
        className={`fixed inset-0 ${LAYER_MODAL_BACKDROP} bg-black/40`}
        onClick={onClose}
        aria-label="Cancel the completion"
      />
      <div
        role="dialog"
        aria-label={`Who completes ${mission}`}
        data-testid="completion-cover"
        className={`fixed left-1/2 top-1/2 ${LAYER_MODAL} flex -translate-x-1/2 -translate-y-1/2 flex-col gap-2 rounded-md border border-white/10 bg-bg-secondary p-3 shadow-lg`}
        style={{ maxHeight: safeModalMaxHeight(90), width: safeModalWidth('24rem') }}
      >
        <h2 className="text-sm font-semibold text-text-primary">Complete {mission}</h2>
        <p className="text-xs text-text-muted">Pick the personnel who use their skills to complete this mission.</p>
        {/* A dilemma on the mission limits each personnel to one skill (#2263, Urgency): `checkCover` counts one each. */}
        {choice.oneSkillEach && (
          <p data-testid="completion-cover-limit" className="text-xs text-amber-400">
            Each personnel may use no more than one skill.
          </p>
        )}
        <div className="flex flex-col gap-1">
          {check.branches.map((needs, b) => (
            <div
              key={b}
              data-testid={`completion-cover-branch-${b}`}
              data-met={check.branch === b ? 'true' : 'false'}
              className="flex flex-wrap items-center gap-1 text-xs"
            >
              {check.branches.length > 1 && <span className="text-text-muted">{b > 0 ? 'or' : 'Either'}</span>}
              {needs.map((n) => {
                const met = n.have >= n.need;
                return (
                  <span
                    key={n.skill}
                    data-testid="completion-cover-skill"
                    data-skill={n.skill}
                    data-met={met ? 'true' : 'false'}
                    className={`rounded border px-1 ${met ? 'border-emerald-400/60 text-text-primary' : 'border-amber-400/60 text-amber-400'}`}
                  >
                    {n.need > 1 ? `${n.need} ${n.skill}` : n.skill} {met ? '✓' : `(${n.have} of ${n.need})`}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
        <div className="relative flex min-h-0 flex-col">
          <div ref={scrollRef} className={`min-h-0 overscroll-contain ${panelScrollClassName(scrolls)}`}>
            <div className="flex flex-col gap-1">
              {choice.personnel.map((p) => {
                const on = picked.includes(p.id);
                const skills = coverSkillsOf(choice, p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    data-testid="completion-cover-personnel"
                    data-card-choice={p.id}
                    aria-pressed={on}
                    onClick={() => toggle(p.id)}
                    className={`flex min-h-11 items-center gap-2 rounded border px-2 text-left text-sm ${on ? 'border-blue-400 bg-blue-500/20' : 'border-white/10'} text-text-primary`}
                  >
                    <span className="min-w-0 flex-1 truncate">{cardDisplayName(findInstanceAnywhere(table, p.id)?.instance.card)}</span>
                    <span className="shrink-0 text-xs text-text-muted">{skills.length ? skills.join(', ') : 'no skill needed'}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <ScrollIndicator scrollerRef={scrollRef} scrolls={scrolls} deps={[choice.personnel.length]} />
        </div>
        {check.branch === undefined && (
          <p data-testid="completion-cover-note" className="text-xs text-amber-400">
            The picked personnel must meet every skill of the requirement, and each must use one of its skills.
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2 border-t border-white/10 pt-2">
          <button type="button" data-testid="completion-cover-cancel" onClick={onClose} className="btn-icon min-h-11 w-auto px-3 text-sm">
            Cancel
          </button>
          <button
            type="button"
            data-testid="completion-cover-confirm"
            disabled={check.branch === undefined}
            onClick={() => onConfirm(coverCompletionAction(choice, check, missionIndex))}
            className="btn-icon min-h-11 w-auto px-3 text-sm disabled:opacity-40"
          >
            Confirm
          </button>
        </div>
      </div>
    </>
  );
}
