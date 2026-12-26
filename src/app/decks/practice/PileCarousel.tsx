'use client';

// The search of a pile as a carousel (#1898, the draw deck spike #1899), in place of the grid of
// `CardListPanel`. The draw deck, the dilemma pile and the discard pile always search in it (#2061); the
// other piles below do while the setting "Choose cards in a carousel" (`PILE_CAROUSEL_KEY`) is on. One card
// sits large in the middle; its neighbours sit on each side, smaller and turned away
// (`carouselLayout`). A tap on a side card brings it to the middle, and a tap on the middle card
// selects or deselects it. A sideways drag that starts on a side card scrolls (#2367, see
// `useCarouselDragScroll`). A hold previews any card shown (`useCardHold`). Only the middle card
// drags out onto the table, under `panelDraggableId` as a panel card does, and the carousel hides
// during the drag as the panel does. A slider runs over the whole pile, with a mark for each
// selected card, and the actions act on the selection in pile order. The carousel covers the
// bottom row too: it hides during a drag, so every zone of the table is open to the drop.
//
// A ship's crew and a mission's away team show in it too (#2249), with the actions of their panels
// less Shuffle and Download: Attempt, Stop, Stop all, Select all, Discard, and Flip for the away
// team. The crew carousel leaves out the ship and the cards placed on it, which the crew panel shows.
// A stopped card is greyed, as on the table.
//
// The faced dilemma's choice (#2250): in the leaned attempt, a tap on a Resolve preview that waits for
// the player's choice opens the personnel the dilemma lets the player choose (`BotResolve.candidates`),
// titled with the preview's text (`title`), with no action. The selection is the Resolve's choice, so
// the page's close keeps it.
//
// The choice mode (#2380, of #2363): a resolution's choice of cards that are not in the hand, such as These Are
// The Voyages' personnel (`ResolveChoiceCarousel`). The caller passes `choice`, and the pile `resolveChoice`. The
// top bar holds the task, the count of the picks ("0 of 1"), the Confirm the caller labels, and an optional Cancel,
// in place of the title and the actions row, since the carousel covers the prompt bar and the resolving panel. Under
// the middle card a line shows the caller's label of that card (a personnel's place and cost). A card the caller
// marks unavailable is greyed and cannot be picked. A single pick (`count` 1) is replaced by a tap on another middle
// card; a larger count toggles, never past the count. The middle card does not drag: the candidates are cards of
// the table. Close, the backdrop and Escape call `onClose`, which collapses the resolution to its small card and
// keeps the picks; none of them cancels. The picks are the caller's state, never `selectedCardIds`.
// The personnel on the table (#2381) choose in it through `PersonnelChoiceCarousel`: the resolving panel's
// `draw`, `download` and the table side of `exchange`, where Close goes back to the panel, and Common Purpose's
// choice, where Close cancels it as the panel's did. `summary` replaces the count for a choice of any number.
// The steps of the resolving panel that pick cards of a pile, examined cards (#2382) or cards in play (#2383),
// `StepChoiceCarousel` in ResolvingPanel.tsx, and the download choice of a play (`DownloadChoiceCarousel`) use the same mode; their Close
// goes back to the panel, or cancels the download, as `closeHint` says.
//
// An optional choice (#2365), one whose `min` is 0 because the card definition's step says "may" or "up to": while no
// card is picked, "Choose none" takes Confirm's place in the top bar and confirms no pick (`onConfirm([])`), so the
// caller's log says that no card was chosen. With a pick, Confirm shows again with the caller's label.
//
// The grid keeps `data-testid="card-list-panel-<location>"`, so the scripts and the tests find it
// as they find the panel. Like the panel's grid it is no drop target. It spans the width over the
// backdrop, so it closes the carousel itself on a tap beyond its outer cards, never in a gap (#2364).

import React, { useEffect, useRef, useState } from 'react';
import { useDraggable } from '@dnd-kit/core';
import { LAYER_CARD_LIST_PANEL } from '../../../lib/layers';
import { cardDisplayName } from '../../../lib/cardCount';
import { cardImageUrl } from '../../../lib/cardImageUrl';
import CardImage from '../../../components/CardImage';
import { useEscapeLayer } from './useEscapeLayer';
import { panelDraggableId } from './panelDragId';
import { CardInstance } from './tableReducer';
import { RemovedFromGameLabel, STOPPED_IMAGE_CLASSNAME, cardBorderStyle } from './TableCard';
import { CARD_IMAGE_HEIGHT, CARD_IMAGE_WIDTH, VIEWER_TOP_INSET } from './viewerCardSize';
import {
  DRAG_ACTIVATION_DISTANCE,
  NO_CALLOUT_STYLE,
  PREVIEW_CARD_ID_ATTRIBUTE,
  swallowClickOf,
  useCardHold,
  useCardHoldCallbacks,
} from './useCardHold';
import { useLatest } from '../../../hooks/useLatest';
import { useElementSize } from '../../../hooks/useElementSize';
import CalculatedAttributePatches from './CalculatedAttributePatches';
import { safeAreaMargins } from './useSafeAreaInsets';
import PanelCloseButton from './PanelCloseButton';
import { useFinePointer } from './useFinePointer';
import { CarouselSlot, carouselDragIndex, carouselLayout, carouselReleaseIndex, isBeyondOuterCards } from './pileCarouselLayout';
import { selectAllButton, stopButtons } from './stopRules';
import { TableCardUseBadge } from './TableCardUseContext';
import IconText from '../../../components/IconText';

// The piles a search shows as a carousel: the draw deck (#1899), the dilemma pile (#1900) and the
// discard pile (#1901); a ship's crew and a mission's away team (#2249); and the personnel a faced
// dilemma lets the player choose (#2250); and a resolution's choice of cards (#2380, with `choice`).
export type CarouselPile = 'drawDeck' | 'dilemmaPile' | 'discard' | 'crew' | 'awayTeam' | 'dilemmaChoice' | 'resolveChoice';

// The choice mode (#2380): what the caller asks, how many picks, and what Confirm does with them.
export interface CarouselChoice {
  // The task, as the prompt bar words it: "Choose one of your personnel: draw its cost".
  task: string;
  // The number of picks Confirm needs: a tap on another middle card replaces a single pick, and a larger count
  // toggles, never past it.
  count: number;
  // The fewest picks Confirm accepts, `count` when left out. 0 makes the choice optional: "Choose none" (#2365) shows
  // while no card is picked. The caller reads it from the card definition's step, never from the page.
  min?: number;
  // Confirm's label, from the picks so far: "Draw 3".
  confirm: (picks: string[]) => string;
  // The picks in the order they were made.
  onConfirm: (picks: string[]) => void;
  // Left out, no Cancel shows.
  onCancel?: () => void;
  // The line under the middle card, such as a personnel's place and cost.
  labelOf?: (instance: CardInstance) => string | undefined;
  // A card that cannot be picked: greyed, and a tap on it in the middle picks nothing.
  unavailable?: (instance: CardInstance) => boolean;
  // The top bar's line in place of the count, from the picks so far (#2381): Common Purpose's "3 personnel, 2
  // affiliations: +2", a choice of any number where "2 of 7" says nothing.
  summary?: (picks: string[]) => string;
  // The help's last sentence, what Close does (#2382): left out, Close keeps the picks and the small card brings the
  // carousel back. A step of the resolving panel goes back to the panel, and a download choice is cancelled.
  closeHint?: string;
}

// The picks after a tap on the middle card `id` (#2380): a single pick is replaced, a larger count toggles, never
// past the count, and an unavailable card changes nothing. The picks keep their order.
export function nextChoicePicks(picks: string[], id: string, count: number, unavailable = false): string[] {
  if (picks.includes(id)) return picks.filter((p) => p !== id);
  if (unavailable) return picks;
  if (count === 1) return [id];
  return picks.length < count ? [...picks, id] : picks;
}

const PILE_TITLE: Record<CarouselPile, string> = {
  drawDeck: 'Search draw deck',
  dilemmaPile: 'Search dilemma pile',
  discard: 'Search discard pile',
  crew: 'Crew',
  awayTeam: 'Away team',
  dilemmaChoice: 'Choose',
  resolveChoice: 'Choose',
};

const PILE_NAME: Record<CarouselPile, string> = {
  drawDeck: 'draw deck',
  dilemmaPile: 'dilemma pile',
  discard: 'discard pile',
  crew: 'crew',
  awayTeam: 'away team',
  dilemmaChoice: 'eligible personnel',
  resolveChoice: 'candidates',
};

// The size of a pile, which its panel's title shows: the table draws no count on the pile (#1937).
export function pileSizeLabel(count: number): string {
  return `${count} ${count === 1 ? 'card' : 'cards'}`;
}

// The middle card's index after a change of the pile: the same index, kept inside the pile.
export function clampCarouselIndex(index: number, count: number): number {
  return Math.max(0, Math.min(Math.max(0, count - 1), index));
}

// The selected cards of the pile, in pile order: the order every action takes them in.
export function selectedInPileOrder(cards: CardInstance[], selectedIds: string[]): string[] {
  return cards.filter((instance) => selectedIds.includes(instance.id)).map((instance) => instance.id);
}

// An element's rendered height (`offsetHeight`, 0 in jsdom), re-read when it resizes.
function useOffsetHeight(ref: React.RefObject<HTMLElement | null>): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setHeight(el.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return height;
}

// The room the middle card keeps above and below it for its ring and its ✓.
const CARD_RING_ROOM = 16;
// The line of the middle card's label in the choice mode (#2380).
const CHOICE_LABEL_HEIGHT = 20;
// The gap between the actions row, the cards and the slider bar (`gap-2`).
const BODY_GAP = 8;
// The slider's thumb, in px: large enough for a finger over a thin track. The ticks sit where the
// thumb's centre stops, half a thumb in from each end.
const SLIDER_THUMB = 20;
// The range input with no track of its own: the span under it draws the thin track. Written out in
// full, since Tailwind finds only the class names it reads in the source.
const SLIDER_CLASSNAME =
  'absolute inset-0 w-full h-full m-0 appearance-none bg-transparent cursor-pointer disabled:cursor-default disabled:opacity-50 ' +
  '[&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 ' +
  '[&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-accent [&::-webkit-slider-thumb]:border-2 ' +
  '[&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:shadow ' +
  '[&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:rounded-full ' +
  '[&::-moz-range-thumb]:bg-accent [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:shadow';

// The window of the last moves that measures the speed of a drag at its release, in ms.
const DRAG_SPEED_WINDOW_MS = 100;
// Moves closer in time than this give no speed: the release carries no fling.
const MIN_DRAG_SPEED_SPAN_MS = 10;

// A drag across the cards scrolls the carousel (#2367). It starts on a side card only: the middle
// card keeps its drag out onto the table (`useDraggable`). Once the press has moved more than
// `DRAG_ACTIVATION_DISTANCE`, as the `PointerSensor` decides, a mostly sideways move starts the
// scroll and a mostly vertical one does nothing. The scroll ends the card's hold preview and hover,
// moves the middle card in proportion to the drag (`carouselDragIndex`), and at the release flings
// on by the speed and snaps to the nearest card (`carouselReleaseIndex`). A press that moved past
// the distance is no tap: its click is swallowed wherever it lands, so it neither moves by one on
// the side card nor closes the carousel on the row beside the cards (#2364).
function useCarouselDragScroll({
  middle,
  count,
  cardWidth,
  go,
}: {
  middle: number;
  count: number;
  cardWidth: number;
  go: (next: number) => void;
}) {
  const latest = useLatest({ middle, count, cardWidth, go });
  const holdCallbacks = useLatest(useCardHoldCallbacks());
  const cleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanupRef.current?.(), []);

  const onPointerDown = (event: React.PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const card = (event.target as Element).closest('[data-testid="pile-carousel-card"]');
    if (!card || card.getAttribute('data-carousel-distance') === '0') return;
    cleanupRef.current?.();
    const down = event.nativeEvent;
    const cardId = card.querySelector(`[${PREVIEW_CARD_ID_ATTRIBUTE}]`)?.getAttribute(PREVIEW_CARD_ID_ATTRIBUTE);
    const startIndex = latest.current.middle;
    const originX = down.clientX;
    const originY = down.clientY;
    let scrolling = false;
    const samples: { x: number; t: number }[] = [{ x: originX, t: performance.now() }];

    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== down.pointerId) return;
      if (e.buttons === 0) {
        finish(e);
        return;
      }
      const dx = e.clientX - originX;
      const dy = e.clientY - originY;
      if (!scrolling) {
        if (Math.hypot(dx, dy) <= DRAG_ACTIVATION_DISTANCE) return;
        swallowClickOf(down);
        if (Math.abs(dy) >= Math.abs(dx)) {
          cleanup();
          return;
        }
        scrolling = true;
        holdCallbacks.current?.endHold();
        if (cardId) holdCallbacks.current?.endHover(cardId);
      }
      const now = performance.now();
      samples.push({ x: e.clientX, t: now });
      while (samples.length > 1 && now - samples[0].t > DRAG_SPEED_WINDOW_MS) samples.shift();
      const { count: total, cardWidth: width, go: move } = latest.current;
      move(carouselDragIndex(startIndex, dx, width, total));
    };
    const finish = (e: PointerEvent) => {
      if (e.pointerId !== down.pointerId) return;
      if (scrolling) {
        // The speed over the last moves up to the release: a finger that rested before it lifted
        // has no recent move, and flings nothing.
        const now = performance.now();
        const release = { x: Number.isFinite(e.clientX) ? e.clientX : samples[samples.length - 1].x, t: now };
        const first = samples.find((sample) => now - sample.t <= DRAG_SPEED_WINDOW_MS) ?? release;
        const span = release.t - first.t;
        const velocity = span >= MIN_DRAG_SPEED_SPAN_MS ? (release.x - first.x) / span : 0;
        const { count: total, cardWidth: width, go: move } = latest.current;
        move(carouselReleaseIndex(startIndex, release.x - originX, velocity, width, total));
      }
      cleanup();
    };
    const cancel = (e: PointerEvent) => {
      if (e.pointerId === down.pointerId) cleanup();
    };

    function cleanup() {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', cancel);
      if (cleanupRef.current === cleanup) cleanupRef.current = null;
    }
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', cancel);
    cleanupRef.current = cleanup;
  };

  return { onPointerDown };
}

function CarouselCard({
  instance,
  slot,
  selected,
  cardWidth,
  cardHeight,
  onTap,
  choosing = false,
  unavailable = false,
  choiceLabel,
  uses = false,
}: {
  instance: CardInstance;
  slot: CarouselSlot;
  selected: boolean;
  cardWidth: number;
  cardHeight: number;
  onTap: () => void;
  // The choice mode (#2380): no drag, and the card's id under `data-choice-id`, since `data-card-id` marks a card
  // that drags.
  choosing?: boolean;
  unavailable?: boolean;
  choiceLabel?: string;
  // A crew or an away team (#2684): the middle card shows the uses of the table, its orders among them, as in the
  // grid. The badge stops its own press, so a tap on it neither selects the card nor drags it.
  uses?: boolean;
}) {
  const middle = slot.distance === 0;
  const draggable = middle && !choosing;
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: panelDraggableId(instance.id),
    disabled: !draggable,
  });
  const holdListeners = useCardHold(instance.id, draggable ? listeners : undefined);
  const name = cardDisplayName(instance.card);
  const label = !middle
    ? `Show ${name}`
    : choosing
      ? `${unavailable ? 'Unavailable: ' : selected ? 'Unpick ' : 'Pick '}${name}${choiceLabel ? `, ${choiceLabel}` : ''}`
      : `${selected ? 'Deselect' : 'Select'} ${name}`;
  const greyed = instance.stopped || instance.removedFromGame || unavailable;
  return (
    <div
      data-testid="pile-carousel-card"
      data-carousel-index={slot.index}
      data-carousel-distance={slot.distance}
      className="absolute left-1/2 top-1/2 transition-[transform,opacity] duration-200 ease-out"
      style={{
        width: cardWidth,
        height: cardHeight,
        marginLeft: -cardWidth / 2,
        marginTop: -cardHeight / 2,
        transform: `translateX(${slot.x}px) rotateY(${slot.rotate}deg) scale(${slot.scale})`,
        opacity: isDragging ? 0.5 : slot.opacity,
        zIndex: slot.zIndex,
      }}
    >
      <button
        ref={draggable ? setNodeRef : undefined}
        type="button"
        data-card-id={draggable ? instance.id : undefined}
        data-choice-id={choosing ? instance.id : undefined}
        data-available={choosing ? String(!unavailable) : undefined}
        onClick={onTap}
        {...(draggable ? attributes : {})}
        {...holdListeners}
        aria-label={label}
        aria-pressed={middle ? selected : undefined}
        tabIndex={middle ? 0 : -1}
        className={`relative block w-full h-full rounded-md touch-none focus:outline-hidden ${selected ? 'ring-4 ring-accent' : ''}`}
        style={NO_CALLOUT_STYLE}
      >
        <CardImage
          row={instance.card}
          draggable={false}
          src={cardImageUrl(instance.card)}
          width={CARD_IMAGE_WIDTH}
          height={CARD_IMAGE_HEIGHT}
          alt={name}
          className={`rounded-md shadow-xl ${greyed ? STOPPED_IMAGE_CLASSNAME : ''}`}
          style={{ ...NO_CALLOUT_STYLE, ...cardBorderStyle(cardWidth), width: cardWidth, height: cardHeight }}
        />
        {/* #3097: a card in play shows its calculated attributes, greyed with the image. The patches sit in the
            button, so a side card's transform moves them with the image. */}
        <CalculatedAttributePatches
          instance={instance}
          imageSrc={cardImageUrl(instance.card)}
          width={cardWidth}
          height={cardHeight}
          className={greyed ? STOPPED_IMAGE_CLASSNAME : ''}
        />
        {instance.removedFromGame && <RemovedFromGameLabel />}
      </button>
      {middle && uses && <TableCardUseBadge id={instance.id} />}
      {selected && (
        <span
          aria-hidden="true"
          data-testid="pile-carousel-selected-mark"
          className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-accent text-white text-xs font-bold flex items-center justify-center shadow pointer-events-none"
        >
          ✓
        </span>
      )}
    </div>
  );
}

export default function PileCarousel({
  pile,
  cards,
  selectedIds,
  onToggleSelect,
  onSelectIds,
  onClose,
  onShuffle,
  onDownload,
  onDiscard,
  onSendToDeck,
  onSetRemovedFromGame,
  onSetStopped,
  onFlip,
  onAttempt,
  title: titleOverride,
  choice,
  hidden = false,
  escapeActive = true,
}: {
  pile: CarouselPile;
  cards: CardInstance[];
  selectedIds: string[];
  onToggleSelect: (id: string) => void;
  onSelectIds: (ids: string[]) => void;
  onClose: () => void;
  onShuffle?: () => void;
  // Each takes the selected ids in pile order. Left out, its button does not show.
  onDownload?: (ids: string[]) => void;
  onDiscard?: (ids: string[]) => void;
  onSendToDeck?: (ids: string[], position: 'top' | 'bottom') => void;
  // The discard pile's Remove from game (#1564): sets `removedFromGame` on the selection, false when
  // every selected card is already removed, so the button reads "Return to game" then.
  onSetRemovedFromGame?: (ids: string[], removedFromGame: boolean) => void;
  // The crew's and the away team's actions (#2249), each shown only when passed. `onSetStopped`
  // brings Stop or Unstop for the selected personnel, Stop all or Unstop all, and Select all.
  onSetStopped?: (ids: string[], stopped: boolean) => void;
  onFlip?: (ids: string[]) => void;
  onAttempt?: () => void;
  // The title in place of the pile's (#2250): the dilemma's choice reads its Resolve preview.
  title?: string;
  // The choice mode (#2380): the task, the count, Confirm and Cancel in the top bar, and no actions row.
  choice?: CarouselChoice;
  hidden?: boolean;
  // False while a layer above it is open, such as the game menu over a resolution's choice (#2380), which opens
  // with the page and so can join the Escape stack after the menu.
  escapeActive?: boolean;
}) {
  const finePointer = useFinePointer();
  const [index, setIndex] = useState(0);
  const [helpOpen, setHelpOpen] = useState(false);
  // Hidden to look at the table (#1899): the carousel keeps its place and its selection, and a
  // button at the top brings it back.
  const [peeking, setPeeking] = useState(false);
  // The actions row, the cards and the slider bar sit together, centred in the body, so the
  // slider is right under the cards however tall the screen is. The cards take the body's height
  // less the two rows, never more than the native image.
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const actionsRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const { width, height } = useElementSize(bodyRef);
  const actionsHeight = useOffsetHeight(actionsRef);
  const bottomHeight = useOffsetHeight(bottomRef);
  const middle = clampCarouselIndex(index, cards.length);
  const labelRoom = choice ? CHOICE_LABEL_HEIGHT + BODY_GAP : 0;
  const cardRoom = Math.max(0, height - actionsHeight - bottomHeight - labelRoom - 2 * BODY_GAP - CARD_RING_ROOM);
  const layout = carouselLayout(width, cardRoom, cards.length, middle);
  const selected = selectedInPileOrder(cards, selectedIds);
  const count = selected.length;
  const name = PILE_NAME[pile];
  const title = titleOverride ?? PILE_TITLE[pile];
  const { selectedPersonnel, allSelectedStopped, unstoppedPersonnel, stoppedPersonnel, allPersonnelStopped } = stopButtons(
    cards,
    selectedIds,
  );
  const { allSelected, nextSelection } = selectAllButton(cards, selectedIds);
  // The choice mode's picks, in the order the caller keeps them, and the middle card's label.
  const picks = choice ? selectedIds.filter((id) => cards.some((instance) => instance.id === id)) : [];
  const picksValid = !!choice && picks.length >= (choice.min ?? choice.count) && picks.length <= choice.count;
  // "Choose none" (#2365): an optional choice with no pick yet.
  const chooseNone = !!choice && (choice.min ?? choice.count) === 0 && picks.length === 0;
  const middleCard = cards[middle];
  const middleLabel = choice && middleCard ? choice.labelOf?.(middleCard) : undefined;
  const allSelectedRemoved = count > 0 && cards.every((instance) => !selected.includes(instance.id) || instance.removedFromGame);

  useEscapeLayer(() => {
    if (hidden) return;
    if (peeking) setPeeking(false);
    else if (helpOpen) setHelpOpen(false);
    else onClose();
  }, escapeActive);

  const go = (next: number) => setIndex(clampCarouselIndex(next, cards.length));
  const dragScroll = useCarouselDragScroll({ middle, count: cards.length, cardWidth: layout.cardWidth, go });
  const act = (action?: (ids: string[]) => void) => () => {
    if (count > 0) action?.(selected);
  };

  const tapMiddle = (instance: CardInstance) => {
    if (!choice) {
      onToggleSelect(instance.id);
      return;
    }
    onSelectIds(nextChoicePicks(picks, instance.id, choice.count, choice.unavailable?.(instance) ?? false));
  };

  const tap = finePointer ? 'Click' : 'Tap';
  const help = choice
    ? `${tap} the middle card to pick it${choice.count === 1 ? '; picking another replaces it' : ', and again to unpick it'}. ` +
      `${tap} a side card or the slider to move through the ${name}, or drag a side card sideways to scroll. ` +
      `${finePointer ? 'Hover over' : 'Hold'} a card to preview it. ` +
      (choice.closeHint ?? `Close keeps the ${choice.count === 1 ? 'pick' : 'picks'}: ${tap.toLowerCase()} the small card to come back.`) +
      ((choice.min ?? choice.count) === 0 ? ' The choice is optional: Choose none picks no card.' : '')
    : `${tap} the middle card to select it, and again to deselect it. ` +
      `${tap} a side card or the slider to move through the ${name}, ` +
      'or drag a side card sideways to scroll; ' +
      'the marks on the slider show where the selected cards are. ' +
      `${finePointer ? 'Hover over' : 'Hold'} a card to preview it, and drag the middle card onto the table to put it anywhere.`;

  const actionClassName = 'btn-primary shrink-0 disabled:opacity-50 disabled:cursor-not-allowed';

  return (
    <div
      data-testid="pile-carousel"
      data-pile={pile}
      data-peeking={peeking ? 'true' : undefined}
      className={`fixed inset-0 ${LAYER_CARD_LIST_PANEL}`}
      style={{
        visibility: hidden || peeking ? 'hidden' : 'visible',
        pointerEvents: hidden || peeking ? 'none' : undefined,
      }}
    >
      {peeking && !hidden && (
        // The way back to the search while it is hidden: visible over the table, at the top centre.
        <button
          type="button"
          data-testid="pile-carousel-show"
          onClick={() => setPeeking(false)}
          className="btn-primary absolute left-1/2 -translate-x-1/2 flex items-center gap-2 shadow-lg"
          style={{ top: VIEWER_TOP_INSET, visibility: 'visible', pointerEvents: 'auto', ...safeAreaMargins('top') }}
        >
          <EyeIcon className="w-5 h-5" />
          Back to {choice ? 'the choice' : title.toLowerCase()}
          {choice ? ` · ${picks.length} of ${choice.count}` : count > 0 ? ` · ${count} selected` : ''}
        </button>
      )}
      <button type="button" className="absolute inset-0 bg-black/70" onClick={onClose} aria-label={`Close ${name}`} />
      <div
        className="absolute flex flex-col gap-2 pointer-events-none"
        style={{
          top: VIEWER_TOP_INSET,
          left: VIEWER_TOP_INSET,
          right: VIEWER_TOP_INSET,
          bottom: VIEWER_TOP_INSET,
          ...safeAreaMargins('top', 'left', 'right', 'bottom'),
        }}
      >
        <div data-testid="pile-carousel-top" className="relative shrink-0 flex flex-row items-center gap-2 pointer-events-auto">
          {choice ? (
            <>
              <h2 data-testid="pile-carousel-task" className="min-w-0 truncate text-sm font-semibold text-text-primary">
                <IconText text={choice.task} />
              </h2>
              {choice.summary ? (
                <span
                  data-testid="pile-carousel-choice-summary"
                  className="shrink-0 text-xs text-text-secondary tabular-nums whitespace-nowrap"
                >
                  {choice.summary(picks)}
                </span>
              ) : (
                <span
                  data-testid="pile-carousel-choice-count"
                  className="shrink-0 text-xs text-text-secondary tabular-nums whitespace-nowrap"
                >
                  {picks.length} of {choice.count}
                </span>
              )}
            </>
          ) : (
            <h2 className="text-sm font-semibold text-text-primary whitespace-nowrap">
              {title} · <span data-testid="pile-size">{pileSizeLabel(cards.length)}</span>
            </h2>
          )}
          <div className="relative" onMouseLeave={() => finePointer && setHelpOpen(false)}>
            <button
              type="button"
              data-testid="pile-carousel-help"
              onClick={() => setHelpOpen((open) => !open)}
              onMouseEnter={() => finePointer && setHelpOpen(true)}
              aria-label={choice ? 'How to choose' : 'How to search'}
              aria-expanded={helpOpen}
              className="w-8 h-8 flex items-center justify-center"
            >
              <span
                aria-hidden="true"
                className="w-5 h-5 rounded-full border border-text-secondary text-text-secondary text-xs font-bold flex items-center justify-center"
              >
                ?
              </span>
            </button>
            {helpOpen && (
              <div
                role="tooltip"
                data-testid="pile-carousel-help-text"
                className="absolute left-0 top-9 w-72 rounded-md bg-bg-raised text-text-primary text-xs leading-snug p-2 shadow-lg z-10"
              >
                {help}
              </div>
            )}
          </div>
          <div className="grow" />
          <button
            type="button"
            data-testid="pile-carousel-hide"
            onClick={() => {
              setHelpOpen(false);
              setPeeking(true);
            }}
            aria-label="Hide the search to look at the table"
            title="Hide to look at the table"
            className={`shrink-0 flex items-center justify-center ${finePointer ? 'btn-icon w-10 h-10' : 'btn-system w-11 h-11'}`}
          >
            <EyeOffIcon className="w-6 h-6" />
          </button>
          {onShuffle && (
            <button type="button" onClick={onShuffle} className="btn-primary shrink-0">
              Shuffle
            </button>
          )}
          {choice && (
            <>
              {chooseNone ? (
                <button
                  type="button"
                  data-testid="pile-carousel-none"
                  onClick={() => choice.onConfirm([])}
                  className="btn-primary shrink-0 whitespace-nowrap"
                >
                  Choose none
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="pile-carousel-confirm"
                  onClick={() => picksValid && choice.onConfirm(picks)}
                  disabled={!picksValid}
                  className="btn-primary shrink-0 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {choice.confirm(picks)}
                </button>
              )}
              {choice.onCancel && (
                <button
                  type="button"
                  data-testid="pile-carousel-cancel"
                  onClick={choice.onCancel}
                  className="btn-primary shrink-0 whitespace-nowrap bg-none bg-white/[0.05]"
                >
                  Cancel
                </button>
              )}
            </>
          )}
          <PanelCloseButton onClose={onClose} />
        </div>

        <div ref={bodyRef} data-testid="pile-carousel-body" className="grow min-h-0 flex flex-col justify-center gap-2">
          {!choice && (
            <div
              ref={actionsRef}
              data-testid="pile-carousel-actions"
              className="shrink-0 flex flex-row flex-wrap items-center justify-center gap-2 pointer-events-auto"
            >
              <span data-testid="pile-carousel-count" className="text-xs text-text-secondary whitespace-nowrap tabular-nums">
                {count} selected
              </span>
              {/* Always laid out, hidden at 0, so the row keeps its width and stays centred. */}
              <button
                type="button"
                data-testid="pile-carousel-clear"
                onClick={() => onSelectIds([])}
                disabled={count === 0}
                aria-hidden={count === 0}
                tabIndex={count === 0 ? -1 : undefined}
                className={`text-xs underline text-text-secondary px-1 ${count === 0 ? 'invisible' : ''}`}
              >
                Clear
              </button>
              {onAttempt && (
                <button type="button" data-testid="attempt-button" onClick={onAttempt} className={actionClassName}>
                  Attempt
                </button>
              )}
              {onSetStopped && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      onSetStopped(
                        selectedPersonnel.map((instance) => instance.id),
                        !allSelectedStopped,
                      )
                    }
                    disabled={selectedPersonnel.length === 0}
                    className={actionClassName}
                  >
                    {allSelectedStopped ? 'Unstop' : 'Stop'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      allPersonnelStopped
                        ? onSetStopped(
                            stoppedPersonnel.map((instance) => instance.id),
                            false,
                          )
                        : onSetStopped(
                            unstoppedPersonnel.map((instance) => instance.id),
                            true,
                          )
                    }
                    disabled={!allPersonnelStopped && unstoppedPersonnel.length === 0}
                    className={actionClassName}
                  >
                    {allPersonnelStopped ? 'Unstop all' : 'Stop all'}
                  </button>
                  <button
                    type="button"
                    data-testid="panel-select-all"
                    onClick={() => onSelectIds(nextSelection)}
                    disabled={cards.length === 0}
                    className={actionClassName}
                  >
                    {allSelected ? 'Select none' : 'Select all'}
                  </button>
                </>
              )}
              {onFlip && (
                <button type="button" onClick={act(onFlip)} disabled={count === 0} className={actionClassName}>
                  Flip
                </button>
              )}
              {onDownload && (
                <button type="button" onClick={act(onDownload)} disabled={count === 0} className={actionClassName}>
                  Download
                </button>
              )}
              {onDiscard && (
                <button type="button" onClick={act(onDiscard)} disabled={count === 0} className={actionClassName}>
                  Discard
                </button>
              )}
              {onSendToDeck && (
                <>
                  <button
                    type="button"
                    onClick={act((ids) => onSendToDeck(ids, 'top'))}
                    disabled={count === 0}
                    aria-label={`Selected cards to the top of the ${name}`}
                    className={actionClassName}
                  >
                    Top
                  </button>
                  <button
                    type="button"
                    onClick={act((ids) => onSendToDeck(ids, 'bottom'))}
                    disabled={count === 0}
                    aria-label={`Selected cards to the bottom of the ${name}`}
                    className={actionClassName}
                  >
                    Bottom
                  </button>
                </>
              )}
              {onSetRemovedFromGame && (
                <button
                  type="button"
                  data-testid="remove-from-game-button"
                  onClick={act((ids) => onSetRemovedFromGame(ids, !allSelectedRemoved))}
                  disabled={count === 0}
                  className={actionClassName}
                >
                  {allSelectedRemoved ? 'Return to game' : 'Remove from game'}
                </button>
              )}
            </div>
          )}

          <div
            data-testid={`card-list-panel-${pile}`}
            className="relative shrink-0 pointer-events-auto"
            style={{ perspective: 1200, height: layout.cardHeight + CARD_RING_ROOM }}
            onPointerDown={dragScroll.onPointerDown}
            onClick={(event) => {
              // The row spans the full width, over the backdrop: a tap beside the outer cards closes
              // the carousel as the backdrop does (#2364), and keeps a choice as the backdrop does.
              const target = event.target as Element;
              if (target.closest('[data-testid="pile-carousel-card"]')) return;
              const edges = Array.from(event.currentTarget.querySelectorAll('[data-testid="pile-carousel-card"]'), (card) =>
                card.getBoundingClientRect(),
              );
              if (isBeyondOuterCards(event.clientX, edges)) onClose();
            }}
          >
            {cards.length === 0 && (
              <p className="absolute inset-0 flex items-center justify-center text-sm text-text-secondary">The {name} is empty.</p>
            )}
            {layout.slots.map((slot) => {
              const instance = cards[slot.index];
              return (
                <CarouselCard
                  key={instance.id}
                  instance={instance}
                  slot={slot}
                  selected={selectedIds.includes(instance.id)}
                  cardWidth={layout.cardWidth}
                  cardHeight={layout.cardHeight}
                  onTap={() => (slot.distance === 0 ? tapMiddle(instance) : go(slot.index))}
                  choosing={!!choice}
                  unavailable={choice?.unavailable?.(instance) ?? false}
                  choiceLabel={choice?.labelOf?.(instance)}
                  uses={pile === 'crew' || pile === 'awayTeam'}
                />
              );
            })}
          </div>

          {choice && (
            <p
              data-testid="pile-carousel-label"
              className="shrink-0 truncate text-center text-xs text-text-secondary pointer-events-none"
              style={{ height: CHOICE_LABEL_HEIGHT, lineHeight: `${CHOICE_LABEL_HEIGHT}px` }}
            >
              {middleLabel}
            </p>
          )}

          {/* The slider alone (#2245): a thin track, a thumb large enough for a finger, and a mark
            for each selected card. No arrows, end labels or position text: a tap on a side card
            moves by one, and the title counts the pile. */}
          <div
            ref={bottomRef}
            data-testid="pile-carousel-bottom"
            className="shrink-0 self-center relative h-7 pointer-events-auto"
            style={{ width: 'max(50%, 18rem)' }}
          >
            <span aria-hidden="true" className="absolute inset-x-0 top-1/2 h-1 -mt-0.5 rounded-full bg-white/30 pointer-events-none" />
            {(choice ? picks : selected).map((id) => {
              const at = cards.findIndex((instance) => instance.id === id);
              const fraction = cards.length > 1 ? at / (cards.length - 1) : 0;
              return (
                <span
                  key={id}
                  aria-hidden="true"
                  data-testid="pile-carousel-tick"
                  className="absolute top-1/2 w-1 h-3 -mt-1.5 -ml-0.5 rounded-sm bg-accent pointer-events-none"
                  style={{ left: `calc(${SLIDER_THUMB / 2}px + (100% - ${SLIDER_THUMB}px) * ${fraction})` }}
                />
              );
            })}
            <input
              type="range"
              data-testid="pile-carousel-slider"
              min={0}
              max={Math.max(0, cards.length - 1)}
              value={middle}
              onChange={(event) => go(Number(event.target.value))}
              disabled={cards.length <= 1}
              aria-label={`Position in the ${name}`}
              aria-valuetext={cards.length === 0 ? undefined : `${middle + 1} of ${cards.length}`}
              className={SLIDER_CLASSNAME}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function EyeIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EyeOffIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 12s3.5-7 10-7c2 0 3.7.6 5.1 1.5M22 12s-3.5 7-10 7c-2 0-3.7-.6-5.1-1.5" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
      <path d="M3 3l18 18" />
    </svg>
  );
}
