// The prompt mode of a resolving event (#1870, a spike of #1849): an event whose resolve row sets
// `prompt: 'inPlace'` (#2112) resolves in place, with no modal panel. A thin bar at the top centre, below the charge chip, holds the task, the count of the
// pick, the confirm button and Cancel; the draw step shows a row of the candidate personnel above the bottom
// row, and the bottom step picks the cards in the hand arc (`CardHand`'s `choice`). `presentationOf` is the
// one place that decides between the panel, the prompt and the carousel, so every other event and step keeps the panel.
//
// With "Choose cards in a carousel" on (#2380, of #2363), the draw step's candidates show in the choice mode of
// `PileCarousel` instead (`ResolveChoiceCarousel`), each labelled with its place and cost, and its top bar holds the
// task, the count, "Draw N" and Cancel, since the carousel covers the prompt bar. Close, the backdrop and Escape
// collapse it to the small card with the pick kept. The bottom step stays in the hand arc with the prompt bar. With
// the setting off, the candidate row and the prompt bar stay as they were. A draw step that the definition makes a
// "may" (`may`) has "Choose none" in that bar (#2365), which draws nothing and logs that no card was chosen. The
// carousel is `PersonnelChoiceCarousel`, the one choice of personnel on the table that the resolving panel's steps
// and Common Purpose use too (#2381).
//
// #2463: the steps whose cards are in the hand arc resolve on the prompt too, for a card that opts in, whether its row
// is an event's resolve, a "when you play" effect or a trigger: the bottom, a discard from hand (Niala, Enabran Tain's
// second stage, Six of Ten), a discard to draw (That's the Last Time), and the hand side of an exchange (Vidiian Organ
// Bank, The Crossing), whose "Next" hands the pick to the table side. A fixed draw (Miracle Working) is a bar
// with only a confirm. A card of the hand that the step does not offer is dimmed and takes no tap. The end controls
// copy the panel's for the subject: an event's Cancel, hidden on the bottom step (after the draw); a played card's or a
// trigger's Skip on a "may" stage, and no Cancel. Escape collapses the prompt to the small card, never cancels.
//
// #2464: with the carousel on, the download (Second Edition) and the exchange's table side, after "Next", choose in
// the carousel too (`ResolveChoiceCarousel`), with no panel; with it off both keep the panel, the exchange with its
// hand pick fixed. A download with no personnel available and an exchange with an empty side keep the panel's note.
//
// The picks are the page's `resolveChoice`, in tap order, never `selectedCardIds`. The prompt and the carousel
// dispatch the step's own callbacks, the actions the panel dispatches, so the models, the log and the reducers do not
// change.

import React, { useLayoutEffect, useState } from 'react';
import { LAYER_RESOLVE_PROMPT } from '../../../lib/layers';
import { printedCost } from '../../../lib/playCost';
import type { ResolveModel } from '../../../lib/resolveModels';
import {
  DRAW_TASK,
  RESOLVING_MINI_WIDTH,
  affiliationIconText,
  downloadCarouselProps,
  drawCarouselProps,
  exchangeCarouselProps,
  type ResolveStep,
} from './ResolvingPanel';
import { NO_CALLOUT_STYLE, useCardHold } from './useCardHold';
import { useEscapeLayer } from '../../../hooks/useEscapeLayer';
import { SAFE_INSET_CSS, safeAreaMargins } from '../../../hooks/useSafeAreaInsets';
import { TABLE_CARD_ART_HEIGHT, TABLE_CARD_WIDTH, TableCardImage } from './TableCard';
import type { PersonnelCandidate } from './personnelChoice';
import { PersonnelChoiceCarousel } from './PersonnelChoicePanel';
import { TOUCH_CONTROLS_COLUMN } from './tableScale';
import IconText from '../../../components/IconText';

/** The steps that resolve in place, on the prompt or in the carousel (#1870, #2463, #2464). */
export type PromptStep = Extract<ResolveStep, { step: 'draw' | 'bottom' | 'discardDraw' | 'discardFromHand' | 'exchange' | 'download' }>;

/** The steps the prompt bar shows: the download chooses only in the carousel (#2464). */
export type PromptBarStep = Exclude<PromptStep, { step: 'download' }>;

/** The prompt's steps whose cards are picked in the hand arc (#2463). */
export type HandPromptStep = Exclude<PromptStep, { step: 'draw' | 'download' }>;

/** The steps that choose in the carousel (#2380, #2464). */
export type CarouselPromptStep = Extract<PromptStep, { step: 'draw' | 'download' | 'exchange' }>;

/**
 * Whether the step of an effect shows in the modal panel, in the prompt (#1870), or in the choice mode of the carousel
 * (#2380): the draw step's choice of personnel, the download (#2464), and the exchange's table side once its hand side
 * is picked (`handPick`, #2464), while "Choose cards in a carousel" is on. With it off the download and the exchange's
 * table side keep the panel. `model` is the row of the effect's card, an event's resolve, a "when you play" effect or a
 * trigger (#2463), each with its own opt-in.
 */
export function presentationOf(
  model: Pick<ResolveModel, 'prompt'> | undefined,
  step: ResolveStep | undefined,
  carouselOn = false,
): 'panel' | 'prompt' | 'carousel' {
  if (!model || !step || model.prompt !== 'inPlace') return 'panel';
  if (step.step === 'draw') return step.fixed === undefined && carouselOn ? 'carousel' : 'prompt';
  if (step.step === 'download') return carouselOn ? 'carousel' : 'panel';
  if (step.step === 'exchange') return step.handPick === undefined ? 'prompt' : carouselOn ? 'carousel' : 'panel';
  return step.step === 'bottom' || step.step === 'discardDraw' || step.step === 'discardFromHand' ? 'prompt' : 'panel';
}

// The words of a hand pick's `aria-label` after its number, by the step (#2463).
export function handPickLabelOf(step: HandPromptStep): string {
  switch (step.step) {
    case 'bottom':
      return 'of the cards to put on the bottom';
    case 'exchange':
      return 'of the personnel to put on the table';
    default:
      return 'of the cards to discard';
  }
}

// The gap between the charge chip and the prompt, and the prompt's top with no chip.
export const PROMPT_GAP = 4; // px

// The bottom of the charge chip, measured while it shows and on every resize of it, or null with no chip. The
// trigger offers (#1904) sit below it the same way.
export function useChargeChipBottom(chipShown: boolean): number | null {
  const [bottom, setBottom] = useState<number | null>(null);
  useLayoutEffect(() => {
    const chip = chipShown ? document.querySelector<HTMLElement>('[data-testid="charge-chip"]') : null;
    if (!chip) return;
    const measure = () => setBottom(chip.getBoundingClientRect().bottom);
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(chip);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [chipShown]);
  return chipShown ? bottom : null;
}

// The bar of a prompt (#1870, #1928): the task, the count of the picks, the confirm button and an optional Cancel,
// at the top centre, below the charge chip. `prefix` names its test ids: `resolve-prompt`, `discard-prompt`.
function PromptBar({
  prefix,
  dataStep,
  task,
  done,
  count,
  confirm,
  onConfirm,
  onCancel,
  onSkip,
  noCount = false,
  chipShown,
  hidden,
}: {
  prefix: string;
  dataStep?: string;
  task: string;
  done: number;
  count: number;
  confirm: string;
  onConfirm: () => void;
  onCancel?: () => void;
  // A "may" stage of a played card or a trigger (#2463): it ends the effect, as the panel's Skip.
  onSkip?: () => void;
  // A step with no pick (#2463, a fixed draw): no count.
  noCount?: boolean;
  chipShown: boolean;
  hidden: boolean;
}) {
  const chipBottom = useChargeChipBottom(chipShown);
  return (
    <div
      role="status"
      data-testid={prefix}
      data-step={dataStep}
      className={`fixed left-1/2 -translate-x-1/2 ${LAYER_RESOLVE_PROMPT} flex items-center gap-2 rounded-md border border-white/10 bg-bg-secondary/95 px-2 py-1 shadow-lg`}
      style={{
        top: chipBottom !== null ? chipBottom + PROMPT_GAP : `calc(0.5rem + ${SAFE_INSET_CSS.top})`,
        maxWidth: 'calc(100vw - 9rem)',
        visibility: hidden ? 'hidden' : 'visible',
        pointerEvents: hidden ? 'none' : undefined,
      }}
    >
      <span data-testid={`${prefix}-task`} className="min-w-0 truncate text-xs text-text-primary">
        <IconText text={task} />
      </span>
      {!noCount && (
        <span data-testid={`${prefix}-count`} className="shrink-0 text-xs text-text-muted">
          {done} of {count}
        </span>
      )}
      <button
        type="button"
        data-testid={`${prefix}-done`}
        className="btn-primary h-7 shrink-0 whitespace-nowrap px-2 text-xs"
        disabled={done !== count}
        onClick={onConfirm}
      >
        {confirm}
      </button>
      {onSkip && (
        <button
          type="button"
          data-testid={`${prefix}-skip`}
          className="btn-primary h-7 shrink-0 whitespace-nowrap bg-none bg-white/[0.05] px-2 text-xs"
          onClick={onSkip}
        >
          Skip
        </button>
      )}
      {onCancel && (
        <button
          type="button"
          data-testid={`${prefix}-cancel`}
          className="btn-primary h-7 shrink-0 whitespace-nowrap bg-none bg-white/[0.05] px-2 text-xs"
          onClick={onCancel}
        >
          Cancel
        </button>
      )}
    </div>
  );
}

export function ResolvePrompt({
  step,
  picks,
  chipShown,
  hidden,
  escapeActive,
  onCollapse,
  onCancel,
  onSkip,
  onExchangeHand,
}: {
  step: PromptBarStep;
  // The page's `resolveChoice`, already cut to the cards still in play: the one personnel of the draw step, or
  // the cards of the hand in tap order.
  picks: string[];
  // Whether the charge chip shows, so the prompt sits below it.
  chipShown: boolean;
  // During a drag: mounted, with no visibility and no pointer events, as the panel.
  hidden: boolean;
  escapeActive: boolean;
  onCollapse: () => void;
  // An event's Cancel, absent where the panel hides it; a played card or a trigger has none (#2463).
  onCancel?: () => void;
  // The Skip of a played card's or a trigger's "may" stage (#2463).
  onSkip?: () => void;
  // The exchange's "Next" (#2463): the hand pick goes to the table side.
  onExchangeHand?: (handId: string) => void;
}) {
  // Escape collapses the prompt to the small card and never cancels; during a drag it does nothing.
  useEscapeLayer(() => {
    if (!hidden) onCollapse();
  }, escapeActive);
  // Cancel never shows on the bottom step, which comes after a draw, as the panel's.
  const common = {
    prefix: 'resolve-prompt',
    dataStep: step.step,
    onCancel: step.step === 'bottom' ? undefined : onCancel,
    onSkip,
    chipShown,
    hidden,
  };
  const cards = (n: number) => `${n} ${n === 1 ? 'card' : 'cards'}`;
  switch (step.step) {
    case 'draw': {
      if (step.fixed !== undefined) {
        // Miracle Working's draw (#2463): no pick, a confirm.
        return (
          <PromptBar
            {...common}
            task={`Draw ${cards(step.fixed)}`}
            done={0}
            count={0}
            noCount
            confirm={`Draw ${step.fixed}`}
            onConfirm={() => step.onDraw()}
          />
        );
      }
      const chosen = step.groups.flatMap((g) => g.cards).find((c) => c.id === picks[0]);
      return (
        <PromptBar
          {...common}
          task={DRAW_TASK}
          done={chosen ? 1 : 0}
          count={1}
          confirm={chosen ? `Draw ${printedCost(chosen.card.card)}` : 'Draw'}
          onConfirm={() => step.onDraw(chosen?.id)}
        />
      );
    }
    case 'bottom':
      return (
        <PromptBar
          {...common}
          task={`Choose ${cards(step.count)} of your hand for the bottom`}
          done={picks.length}
          count={step.count}
          confirm="Place on bottom"
          onConfirm={() => step.onPlace(picks)}
        />
      );
    case 'discardDraw':
      return (
        <PromptBar
          {...common}
          task={`Discard 1 card of your hand to draw ${step.draw}`}
          done={picks.length}
          count={1}
          confirm={`Discard, draw ${step.draw}`}
          onConfirm={() => picks[0] && step.onDiscardDraw(picks[0])}
        />
      );
    case 'discardFromHand':
      return (
        <PromptBar
          {...common}
          task={`Discard ${cards(step.count)} from your hand`}
          done={picks.length}
          count={step.count}
          confirm={`Discard ${step.count}`}
          onConfirm={() => step.onDiscard(picks)}
        />
      );
    case 'exchange': {
      const personnel = step.affiliation ? `${affiliationIconText(step.affiliation)} personnel` : 'personnel';
      const verb = step.replace || step.toDiscard ? 'put on the table' : 'exchange';
      return (
        <PromptBar
          {...common}
          task={`Choose the ${personnel} of your hand to ${verb}`}
          done={picks.length}
          count={1}
          confirm="Next"
          onConfirm={() => picks[0] && onExchangeHand?.(picks[0])}
        />
      );
    }
  }
}

/**
 * The prompt of the discard segment (#1928): while the turn is in the discard segment and the hand holds more than
 * the hand limit, the player picks the excess cards in the hand arc, in tap order, and Discard moves them to the
 * discard pile in one log entry. It never advances the turn. Cancel and Escape close it and leave the segment as it
 * is, free to drag cards by hand.
 */
export function DiscardPrompt({
  count,
  picks,
  chipShown,
  hidden,
  escapeActive,
  onDiscard,
  onCancel,
}: {
  // The cards over the hand limit.
  count: number;
  // The picks still in the hand, in tap order.
  picks: string[];
  chipShown: boolean;
  hidden: boolean;
  escapeActive: boolean;
  onDiscard: (ids: string[]) => void;
  onCancel: () => void;
}) {
  useEscapeLayer(() => {
    if (!hidden) onCancel();
  }, escapeActive);
  return (
    <PromptBar
      prefix="discard-prompt"
      task={`Discard ${count} ${count === 1 ? 'card' : 'cards'}`}
      done={picks.length}
      count={count}
      confirm={`Discard ${count}`}
      onConfirm={() => onDiscard(picks)}
      onCancel={onCancel}
      chipShown={chipShown}
      hidden={hidden}
    />
  );
}

// The label under a candidate, its place and its printed cost.
const LABEL_HEIGHT = 26; // px

// A card of the candidate row: the cropped table card, its place and its printed cost. A tap picks it, a hold
// previews it. It is no draggable: the same instance is a card of the table, and of a card list panel.
function CandidateCard({
  candidate,
  place,
  picked,
  onPick,
}: {
  candidate: PersonnelCandidate;
  place: string;
  picked: boolean;
  onPick: () => void;
}) {
  const hold = useCardHold(candidate.id);
  const cost = printedCost(candidate.card.card);
  return (
    <button
      type="button"
      data-testid="resolve-candidate"
      data-card-id={candidate.id}
      data-place={place}
      aria-pressed={picked}
      aria-label={`${candidate.name}, ${place}, cost ${cost}`}
      onClick={onPick}
      {...hold}
      style={{ ...NO_CALLOUT_STYLE, width: TABLE_CARD_WIDTH }}
      className={`flex shrink-0 flex-col rounded-md border-2 text-left ${picked ? 'border-blue-400 bg-blue-500/20' : 'border-transparent'}`}
    >
      <TableCardImage instance={candidate.card} width={TABLE_CARD_WIDTH} height={TABLE_CARD_ART_HEIGHT} showFace />
      <span className="flex w-full items-baseline gap-1 px-0.5 text-[9px] leading-3 text-text-secondary" style={{ height: LABEL_HEIGHT }}>
        <span data-testid="resolve-candidate-place" className="line-clamp-2 min-w-0 flex-1">
          {place}
        </span>
        <span data-testid="resolve-candidate-cost" className="shrink-0 font-semibold text-text-primary">
          {cost}
        </span>
      </span>
    </button>
  );
}

// The row of the draw step's candidates, above the bottom row (`bottom`, the inset a card list panel keeps),
// right of the left column and left of the small card (`ResolvingMini`). One row that scrolls sideways, so it fits 667×375 with any number of personnel.
export function ResolveCandidates({
  step,
  picked,
  bottom,
  hidden,
  onPick,
}: {
  step: Extract<ResolveStep, { step: 'draw' }>;
  picked: string | null;
  bottom: number;
  hidden: boolean;
  onPick: (id: string) => void;
}) {
  const candidates = step.groups.flatMap((g) => g.cards.map((c) => ({ candidate: c, place: g.place ?? g.label })));
  return (
    <div
      data-testid="resolve-candidates"
      className={`fixed ${LAYER_RESOLVE_PROMPT} flex gap-1 overflow-x-auto overscroll-contain rounded-md bg-black/60 p-1`}
      style={{
        bottom,
        left: TOUCH_CONTROLS_COLUMN + 8,
        // Clear of the small card at the right side, its width and its padding.
        right: RESOLVING_MINI_WIDTH + 24,
        ...safeAreaMargins('left', 'right'),
        visibility: hidden ? 'hidden' : 'visible',
        pointerEvents: hidden ? 'none' : undefined,
      }}
    >
      {candidates.length === 0 && <p className="px-1 text-xs text-text-muted">No personnel on the table.</p>}
      {candidates.map(({ candidate, place }) => (
        <CandidateCard
          key={candidate.id}
          candidate={candidate}
          place={place}
          picked={candidate.id === picked}
          onPick={() => onPick(candidate.id)}
        />
      ))}
    </div>
  );
}

/**
 * A step that resolves in place in the choice mode of the carousel, with no panel: These Are The Voyages' draw
 * (#2380), each personnel labelled with its place and printed cost; Second Edition's download (#2464), a personnel with
 * no copy dimmed; and the exchange's table side after the prompt's "Next" (#2464), labelled "to the hand" or "to the
 * discard pile", a personnel that does not match the hand pick dimmed. One pick that another tap replaces, and the
 * confirm calls the step's own callback, as the panel's carousel does. Close, the backdrop and Escape call
 * `onCollapse`, never the cancel; Cancel cancels the event, as the prompt's does.
 */
export function ResolveChoiceCarousel({
  step,
  picks,
  hidden,
  escapeActive,
  onPicks,
  onCollapse,
  onCancel,
}: {
  step: CarouselPromptStep;
  picks: string[];
  hidden: boolean;
  escapeActive: boolean;
  onPicks: (ids: string[]) => void;
  onCollapse: () => void;
  onCancel?: () => void;
}) {
  const props =
    step.step === 'draw'
      ? drawCarouselProps(step)
      : step.step === 'download'
        ? downloadCarouselProps(step)
        : exchangeCarouselProps(step, step.handPick ?? '');
  // Only the cards of the step take a pick: the hand pick of the exchange, say, is not one of them.
  const live = picks.filter((id) => step.groups.some((g) => g.cards.some((c) => c.id === id)));
  return (
    <PersonnelChoiceCarousel
      groups={step.groups}
      picks={live}
      onPicks={onPicks}
      onClose={onCollapse}
      hidden={hidden}
      escapeActive={escapeActive}
      onCancel={onCancel}
      {...props}
    />
  );
}
