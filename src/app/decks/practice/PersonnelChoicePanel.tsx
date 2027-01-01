import React, { useRef, useState } from 'react';
import ChoiceOption from '../../../components/ChoiceOption';
import Dialog from '../../../components/Dialog';
import { panelScrollClassName, useScrollsVertically } from './CardListPanel';
import { ScrollIndicator } from './ScrollIndicator';
import { PersonnelCandidate, PersonnelCandidateGroup, personnelChoiceSummary } from './personnelChoice';
import PileCarousel from './PileCarousel';
import type { CardInstance } from './tableReducer';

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
  const [chosen, setChosen] = useState<string[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const count = groups.reduce((n, g) => n + g.cards.length, 0);
  const scrolls = useScrollsVertically(scrollRef, count > 0, [count]);
  const candidates = groups.flatMap((g) => g.cards);
  const picked = candidates.filter((c) => chosen.includes(c.id));
  const toggle = (id: string) => setChosen((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]));
  return (
    <Dialog
      onClose={onClose}
      label={`${title}: choose personnel`}
      backdropLabel="Cancel the choice of personnel"
      title={`${title}: stop personnel`}
      testId="personnel-choice"
      maxWidth="22rem"
      maxHeightVh={90}
      scroll={false}
      bodyClassName="gap-2"
      footer={
        <div className="flex justify-end gap-2 border-t border-white/10 pt-2">
          <button type="button" data-testid="personnel-choice-cancel" onClick={onClose} className="btn-icon min-h-11 w-auto px-3 text-2xs">
            Cancel
          </button>
          <button
            type="button"
            data-testid="personnel-choice-confirm"
            onClick={() => onConfirm(picked.map((c) => c.id))}
            className="btn-icon min-h-11 w-auto px-3 text-2xs"
          >
            Confirm
          </button>
        </div>
      }
    >
      <p data-testid="personnel-choice-summary" className="text-3xs text-text-muted">
        {personnelChoiceSummary(picked)}
      </p>
      <div className="relative flex min-h-0 flex-col">
        <div ref={scrollRef} className={`min-h-0 overscroll-contain ${panelScrollClassName(scrolls)}`}>
          {count === 0 ? (
            <p className="text-2xs text-text-muted">No unstopped personnel on the table.</p>
          ) : (
            groups.map((group) => (
              <div key={group.key} data-testid="personnel-choice-group" className="mb-2 flex flex-col gap-1">
                <h3 className="text-2xs leading-[inherit] text-text-muted">{group.label}</h3>
                {group.cards.map((c) => {
                  const on = chosen.includes(c.id);
                  return (
                    <ChoiceOption
                      key={c.id}
                      variant="row"
                      selected={on}
                      data-testid="personnel-choice-card"
                      data-card-choice={c.id}
                      onClick={() => toggle(c.id)}
                    >
                      <span className="min-w-0 flex-1 truncate">{c.name}</span>
                      <span className="shrink-0 text-3xs text-text-muted">{c.affiliation || 'No affiliation'}</span>
                    </ChoiceOption>
                  );
                })}
              </div>
            ))
          )}
        </div>
        <ScrollIndicator scrollerRef={scrollRef} scrolls={scrolls} deps={[count]} />
      </div>
    </Dialog>
  );
}

/**
 * A choice of the personnel on the table in the choice mode of the carousel (#2381, of #2363): the one choice UI of
 * the resolving panel's `draw`, `download` and the table side of `exchange`, of These Are The Voyages' draw
 * (`ResolveChoiceCarousel`), and of Common Purpose. The label under the middle card is the personnel's place, then
 * the caller's `note` (its printed cost, "copy in deck", "to the hand"), if any. `spokenNote` is a note for a screen
 * reader only, which the card image shows (#3261): Common Purpose's affiliation. The picks are the caller's,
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
  spokenNote,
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
  note?: (candidate: PersonnelCandidate) => string;
  spokenNote?: (candidate: PersonnelCandidate) => string;
  unavailable?: (candidate: PersonnelCandidate) => boolean;
  summary?: (picks: PersonnelCandidate[]) => string;
  hidden?: boolean;
  escapeActive?: boolean;
}) {
  const candidates = groups.flatMap((g) => g.cards.map((candidate) => ({ candidate, place: g.place ?? g.label })));
  const byId = new Map(candidates.map((c) => [c.candidate.id, c]));
  const cards: CardInstance[] = candidates.map((c) => c.candidate.card);
  const lineOf = (instance: CardInstance, noteOf?: (candidate: PersonnelCandidate) => string) => {
    const c = byId.get(instance.id);
    if (!c) return undefined;
    const text = noteOf?.(c.candidate);
    return text ? `${c.place} · ${text}` : c.place;
  };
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
        labelOf: (instance) => lineOf(instance, note),
        ...(spokenNote ? { spokenLabelOf: (instance: CardInstance) => lineOf(instance, spokenNote) } : {}),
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
 * Common Purpose's choice (#1712) in the carousel (#2381), while "Choose cards in a carousel" is on: any number of
 * the personnel, each labelled with its place (its image shows its affiliation, which a screen reader hears), the summary ("3 personnel, 2 affiliations: +2") in the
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
      spokenNote={(c) => c.affiliation || 'No affiliation'}
      summary={personnelChoiceSummary}
      hidden={hidden}
      escapeActive={escapeActive}
    />
  );
}
