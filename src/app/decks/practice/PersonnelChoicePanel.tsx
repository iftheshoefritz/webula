import React, { useRef, useState } from 'react';
import { LAYER_MODAL, LAYER_MODAL_BACKDROP } from '../../../lib/layers';
import { useEscapeLayer } from './useEscapeLayer';
import { panelScrollClassName, useScrollsVertically } from './CardListPanel';
import { ScrollIndicator } from './ScrollIndicator';
import { PersonnelCandidate, PersonnelCandidateGroup, personnelChoiceSummary } from './personnelChoice';
import PileCarousel from './PileCarousel';
import type { CardInstance } from './tableReducer';
import { safeModalMaxHeight, safeModalWidth } from './useSafeAreaInsets';

// The choice of personnel of a card's effect (#1712), Common Purpose's: the unstopped personnel the
// player commands, by place, each a toggle with its name and affiliation. The header sums up the pick,
// "3 personnel, 2 affiliations: +2". Confirm hands the chosen ids to the page, Cancel, the backdrop and
// Escape close it with no change. The selection is the panel's own, not the page's `selectedCardIds`.
export function PersonnelChoicePanel({
  title,
  groups,
  onConfirm,
  onClose,
}: {
  title: string;
  groups: PersonnelCandidateGroup[];
  onConfirm: (ids: string[]) => void;
  onClose: () => void;
}) {
  useEscapeLayer(onClose);
  const [chosen, setChosen] = useState<string[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const count = groups.reduce((n, g) => n + g.cards.length, 0);
  const scrolls = useScrollsVertically(scrollRef, count > 0, [count]);
  const candidates = groups.flatMap((g) => g.cards);
  const picked = candidates.filter((c) => chosen.includes(c.id));
  const toggle = (id: string) => setChosen((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]));
  return (
    <>
      <button
        type="button"
        className={`fixed inset-0 ${LAYER_MODAL_BACKDROP} bg-black/40`}
        onClick={onClose}
        aria-label="Cancel the choice of personnel"
      />
      <div
        role="dialog"
        aria-label={`${title}: choose personnel`}
        data-testid="personnel-choice"
        className={`fixed left-1/2 top-1/2 ${LAYER_MODAL} flex -translate-x-1/2 -translate-y-1/2 flex-col gap-2 rounded-md border border-white/10 bg-bg-secondary p-3 shadow-lg`}
        style={{ maxHeight: safeModalMaxHeight(90), width: safeModalWidth('22rem') }}
      >
        <h2 className="text-sm font-semibold text-text-primary">{title}: stop personnel</h2>
        <p data-testid="personnel-choice-summary" className="text-xs text-text-muted">
          {personnelChoiceSummary(picked)}
        </p>
        <div className="relative flex min-h-0 flex-col">
          <div ref={scrollRef} className={`min-h-0 overscroll-contain ${panelScrollClassName(scrolls)}`}>
            {count === 0 ? (
              <p className="text-sm text-text-muted">No unstopped personnel on the table.</p>
            ) : (
              groups.map((group) => (
                <div key={group.key} data-testid="personnel-choice-group" className="mb-2 flex flex-col gap-1">
                  <h3 className="text-[11px] text-text-muted">{group.label}</h3>
                  {group.cards.map((c) => {
                    const on = chosen.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        data-testid="personnel-choice-card"
                        data-card-choice={c.id}
                        aria-pressed={on}
                        onClick={() => toggle(c.id)}
                        className={`flex min-h-11 items-center gap-2 rounded border px-2 text-left text-sm ${
                          on ? 'border-blue-400 bg-blue-500/20 text-text-primary' : 'border-white/10 text-text-primary'
                        }`}
                      >
                        <span className="min-w-0 flex-1 truncate">{c.name}</span>
                        <span className="shrink-0 text-xs text-text-muted">{c.affiliation || 'No affiliation'}</span>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
          <ScrollIndicator scrollerRef={scrollRef} scrolls={scrolls} deps={[count]} />
        </div>
        <div className="flex justify-end gap-2 border-t border-white/10 pt-2">
          <button type="button" data-testid="personnel-choice-cancel" onClick={onClose} className="btn-icon min-h-11 w-auto px-3 text-sm">
            Cancel
          </button>
          <button
            type="button"
            data-testid="personnel-choice-confirm"
            onClick={() => onConfirm(picked.map((c) => c.id))}
            className="btn-icon min-h-11 w-auto px-3 text-sm"
          >
            Confirm
          </button>
        </div>
      </div>
    </>
  );
}

/**
 * A choice of the personnel on the table in the choice mode of the carousel (#2381, of #2363): the one choice UI of
 * the resolving panel's `draw`, `download` and the table side of `exchange`, of These Are The Voyages' draw
 * (`ResolveChoiceCarousel`), and of Common Purpose. The label under the middle card is the personnel's place, then
 * the caller's `note` (its printed cost, "copy in deck", "to the hand", its affiliation). The picks are the caller's,
 * in tap order. `onClose` is Close, the backdrop and Escape: the caller says what they do.
 */
export function PersonnelChoiceCarousel({
  groups,
  picks,
  onPicks,
  task,
  count = 1,
  min,
  confirm,
  onConfirm,
  onCancel,
  onClose,
  note,
  unavailable,
  summary,
  hidden = false,
  escapeActive = true,
}: {
  groups: PersonnelCandidateGroup[];
  picks: string[];
  onPicks: (ids: string[]) => void;
  task: string;
  count?: number;
  min?: number;
  confirm: (picks: string[]) => string;
  onConfirm: (picks: string[]) => void;
  onCancel?: () => void;
  onClose: () => void;
  note: (candidate: PersonnelCandidate) => string;
  unavailable?: (candidate: PersonnelCandidate) => boolean;
  summary?: (picks: PersonnelCandidate[]) => string;
  hidden?: boolean;
  escapeActive?: boolean;
}) {
  const candidates = groups.flatMap((g) => g.cards.map((candidate) => ({ candidate, place: g.place ?? g.label })));
  const byId = new Map(candidates.map((c) => [c.candidate.id, c]));
  const cards: CardInstance[] = candidates.map((c) => c.candidate.card);
  return (
    <PileCarousel
      pile="resolveChoice"
      cards={cards}
      selectedIds={picks}
      onToggleSelect={() => {}}
      onSelectIds={onPicks}
      onClose={onClose}
      hidden={hidden}
      escapeActive={escapeActive}
      choice={{
        task,
        count,
        min,
        confirm,
        onConfirm,
        onCancel,
        labelOf: (instance) => {
          const c = byId.get(instance.id);
          return c ? `${c.place} · ${note(c.candidate)}` : undefined;
        },
        unavailable: unavailable
          ? (instance) => {
              const c = byId.get(instance.id);
              return !!c && unavailable(c.candidate);
            }
          : undefined,
        summary: summary ? (ids) => summary(ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!.candidate] : []))) : undefined,
      }}
    />
  );
}

/**
 * Common Purpose's choice (#1712) in the carousel (#2381), while "Search piles in a carousel" is on: any number of
 * the personnel, each labelled with its place and affiliation, the summary ("3 personnel, 2 affiliations: +2") in the
 * top bar, and Confirm, which hands the chosen ids to the page as the panel's did. Close, the backdrop, Escape and
 * Cancel close it with no change, as the panel's Cancel does.
 */
export function PersonnelChoiceCarouselPanel({
  title,
  groups,
  onConfirm,
  onClose,
  hidden,
  escapeActive,
}: {
  title: string;
  groups: PersonnelCandidateGroup[];
  onConfirm: (ids: string[]) => void;
  onClose: () => void;
  hidden?: boolean;
  escapeActive?: boolean;
}) {
  const [chosen, setChosen] = useState<string[]>([]);
  const count = groups.reduce((n, g) => n + g.cards.length, 0);
  return (
    <PersonnelChoiceCarousel
      groups={groups}
      picks={chosen}
      onPicks={setChosen}
      task={`${title}: stop personnel`}
      count={count}
      min={0}
      confirm={() => 'Confirm'}
      onConfirm={onConfirm}
      onCancel={onClose}
      onClose={onClose}
      note={(c) => c.affiliation || 'No affiliation'}
      summary={personnelChoiceSummary}
      hidden={hidden}
      escapeActive={escapeActive}
    />
  );
}
