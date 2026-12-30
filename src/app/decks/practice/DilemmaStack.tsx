// The dilemma stack of an attempt (#630, #751): the face-down pile with its revealed top card, and the
// row of face-up dilemmas in the dilemma choice.

import { CSSProperties, Fragment, ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { useDndContext, useDraggable, useDroppable } from '@dnd-kit/core';
import { cardDisplayName } from '../../../lib/cardCount';
import { CardInstance } from './tableReducer';
import type { FacingAbility } from './facingAbilities';
import { DilemmaIcon } from './MissionRow';
import { NO_CALLOUT_STYLE, useCardHold } from './useCardHold';
import { RevealIcon } from './CardListPanel';
import { cardBorderStyle, TableCardImage } from './TableCard';
import { ATTEMPT_STACK_LABEL_HEIGHT } from './tableScale';
import { offsetFor } from './overlapOffset';
import { useDraggedCardType } from './DraggedCardTypeContext';
import { LandedRing, useLandedNonce } from './LandedZoneContext';
import { highlightClassName, highlightState } from './zoneAccepts';
import { cardIdOfDraggable } from './panelDragId';
import {
  DILEMMA_STACK_CHOICE_END_LABELS,
  DILEMMA_STACK_ROW_END,
  dilemmaStackRowInsertPoint,
  dilemmaStackRowSlotId,
  dilemmaStackRowTarget,
} from './dilemmaStackInsert';
import { cardImageUrl } from '../../../lib/cardImageUrl';
import CardImage from '../../../components/CardImage';
import IconText from '../../../components/IconText';

// The dilemma stack's own top card, revealed one at a time (#751): once its own `flip` (the
// existing per-card action, unchanged) turns it face up, it shows its own art in place of the
// generic card back, right there on the table, and becomes draggable straight off the stack —
// the same "the pile's top card is a small component of its own, mounted only while a top card
// exists" pattern `DiscardPileCard` above already uses, so `useDraggable`'s own registration (and
// so the mock `@dnd-kit/core` the test suite relies on) only happens while a revealed card is
// actually there to drag. The button also keeps the zone's own tap-to-open working, the same
// `onClick` alongside `useDraggable`'s own listeners `CardListPanelCard` (`CardListPanel.tsx`) already
// combines on one element — a plain tap still opens the full stack panel; a drag pulls just this
// one card out.
function DilemmaStackTopCard({
  topCard,
  count,
  onOpen,
  zIndex,
  cardWidth,
  left = 0,
  cropHeight,
  wholeHeight,
}: {
  topCard: CardInstance;
  count: number;
  onOpen: () => void;
  zIndex: number;
  cardWidth: number;
  // The face-up stack of the dilemma choice (#1190) draws every card this way, side by side.
  left?: number;
  // The face-up stack of the dilemma choice draws each card as the art crop of a table card, this
  // tall (#1221), on touch. The fan's revealed top card, and the choice stack with a fine pointer
  // (#1498), leave it out and show the whole card.
  cropHeight?: number;
  // The whole card's height, where it must match another card exactly: the choice stack with a
  // fine pointer is the mission card's size (#1505). Left out, the image keeps its own ratio.
  wholeHeight?: number;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: topCard.id });
  // A revealed card previews like any other face-up card on the table: a mouse hover or a press
  // and hold (#989).
  const holdListeners = useCardHold(topCard.id, listeners);

  return (
    <button
      type="button"
      ref={setNodeRef}
      data-card-id={topCard.id}
      onClick={onOpen}
      aria-label={dilemmaStackLabel(count)}
      style={{
        ...NO_CALLOUT_STYLE,
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        opacity: isDragging ? 0.5 : 1,
        bottom: 0,
        left,
        zIndex,
      }}
      {...attributes}
      {...holdListeners}
      className={`absolute ${cropHeight === undefined ? 'rounded-lg' : 'rounded-md'} focus:outline-hidden touch-none`}
    >
      {cropHeight === undefined ? (
        <CardImage
          row={topCard.card}
          draggable={false}
          src={cardImageUrl(topCard.card)}
          width={120}
          height={167}
          alt={cardDisplayName(topCard.card)}
          className={`pointer-events-none rounded-lg shadow-lg ${wholeHeight === undefined ? 'h-auto' : 'object-cover'}`}
          style={{ ...NO_CALLOUT_STYLE, ...cardBorderStyle(cardWidth), width: cardWidth, height: wholeHeight }}
        />
      ) : (
        <div className="pointer-events-none shadow-lg rounded-md" style={{ width: cardWidth }}>
          <TableCardImage instance={topCard} width={cardWidth} height={cropHeight} />
        </div>
      )}
    </button>
  );
}

// The parts that make the dilemma stack a drop target, shared by the facing phase's fan and the
// face-up stack of the dilemma choice (#1190). Only one of the two is mounted at a time, so
// `dilemmaStack` stays one droppable.
function useDilemmaStackZone(overARowSlot = false) {
  const { setNodeRef, isOver } = useDroppable({ id: 'dilemmaStack' });
  const draggedType = useDraggedCardType();
  const highlight = highlightState('dilemmaStack', draggedType, isOver || overARowSlot);
  const landedNonce = useLandedNonce('dilemmaStack');
  return { setNodeRef, highlight, landedNonce };
}

// How far above the bottom edge of a dilemma the bot label sits: just above the text box (#1519).
const BOT_LABEL_BOTTOM = 0.45;

const dilemmaStackLabel = (count: number, choseNone = false) =>
  choseNone && count === 0
    ? 'Dilemma stack, no dilemmas chosen, tap to open'
    : `Dilemma stack, ${count} card${count === 1 ? '' : 's'}, tap to open`;

export function DilemmaStackPile({
  stack,
  onOpen,
  onReveal,
  visible,
  width,
  height,
  cardWidth,
  botLabel = null,
  onDismissBotLabel,
  resolvePreview = null,
  resolveByHand = null,
  resolved = false,
  resolvePending = false,
  resolveHeldBy = null,
  onResolve,
  onChoose,
  selectAgain = null,
  onSelectAgain,
  replacePicks = [],
  onReplacePick,
  abilities = [],
  choseNone = false,
}: {
  stack: CardInstance[];
  onOpen: () => void;
  onReveal: () => void;
  visible: boolean;
  // The bot chose no dilemmas at Start (#1536): the empty outline reads "No dilemmas chosen".
  choseNone?: boolean;
  // The sizes of `computeAttemptLayout` (#1208): the zone, and one whole card.
  width: number;
  height: number;
  cardWidth: number;
  // The bot's choice for the revealed top card, in a bot game (#1519), or null for none.
  botLabel?: string | null;
  onDismissBotLabel?: () => void;
  // The preview of the bot's Resolve of the revealed top card (#1589), or null for no Resolve, and
  // whether it is done. The button reads "Resolved", disabled, until the next card is revealed.
  resolvePreview?: string | null;
  // Why the bot has no Resolve of the revealed top card (#2412), or null: a plain chip reads
  // "Resolve by hand: " and the reason, in the preview's place. Never set with a preview.
  resolveByHand?: string | null;
  resolved?: boolean;
  // The player's choice is not made yet (#1593): the preview reads the task, and the button is disabled.
  resolvePending?: boolean;
  // A mandatory response holds the Resolve (#3138): the words of the turn button, "Resolve <card> first", show beside
  // the preview and name the disabled button. An optional one never holds it: the press declines it.
  resolveHeldBy?: string | null;
  onResolve?: () => void;
  // A tap on the preview of a Resolve that waits for the choice (#2250): the page passes it in the leaned
  // attempt, where no personnel row shows, to open the eligible personnel in the carousel. Left out, the
  // preview is a label.
  onChoose?: () => void;
  // Let's Try That Again in the core (#1847): its name, or null when it cannot select again.
  selectAgain?: string | null;
  onSelectAgain?: () => void;
  // Dessert Disaster's swaps (#1847): each selected personnel and [Stf] personnel it may put in its place.
  // One per swap of a source card (#2917): `source` names the card on the button, Dessert Disaster or Weyoun.
  replacePicks?: { cardId: string; source: string; from: string; to: string; text: string }[];
  onReplacePick?: (cardId: string, from: string, to: string) => void;
  // The "while facing a dilemma" abilities of the cards the attempt row does not show (#3117): of the core (#1959),
  // Security Drills, of the hand and of the ship, and in the leaned attempt of the personnel too. Each has a button, and
  // its picks of a personnel and a skill. The page offers them only while the revealed dilemma is unresolved.
  abilities?: Pick<FacingAbility, 'key' | 'name' | 'title' | 'picks'>[];
}) {
  const { setNodeRef, highlight, landedNonce } = useDilemmaStackZone();
  // The list of Dessert Disaster's swaps, open or closed. A new snapshot has its own swaps.
  const [replaceOpen, setReplaceOpen] = useState(false);
  // The key of the ability whose picks are open, or null.
  const [abilityOpen, setAbilityOpen] = useState<string | null>(null);
  // While one ability's picks are open, its button is the only one shown, so the list takes the height
  // the others leave (#2647). An open key that is no longer offered hides nothing.
  const openAbility = abilities.find((ability) => ability.key === abilityOpen);
  const shownAbilities = openAbility ? [openAbility] : abilities;
  const count = stack.length;
  const topCard = stack[0];
  const revealed = topCard?.face === 'up';
  const offset = offsetFor(count, cardWidth, width, cardWidth);
  // The bot label hides during a drag, so it never floats where the dragged top card was.
  const dragActive = useDraggedCardType() !== null;

  return (
    <div
      ref={setNodeRef}
      data-zone="dilemmaStack"
      data-highlight={highlight}
      data-landed={landedNonce !== null || undefined}
      style={{ width, height, visibility: visible ? 'visible' : 'hidden', pointerEvents: visible ? 'auto' : 'none' }}
      className={`relative rounded-lg ${highlightClassName(highlight)}`}
    >
      <LandedRing nonce={landedNonce} />
      {/* Covers the whole box underneath the row (below), so a tap anywhere the row doesn't
          cover still opens the panel. Once the top card is revealed, `DilemmaStackTopCard`
          below carries the same label as the control the player actually sees and taps, so this
          one is hidden from the accessibility tree — it stays clickable for the row's own
          non-interactive back-card area, just not separately announced. */}
      <button
        type="button"
        onClick={onOpen}
        aria-label={dilemmaStackLabel(count, choseNone)}
        aria-hidden={revealed || undefined}
        tabIndex={revealed ? -1 : undefined}
        className="absolute inset-0 w-full h-full rounded-lg focus:outline-hidden"
      >
        {count === 0 && (
          <div className="pointer-events-none w-full h-full rounded-lg border-2 border-dashed border-white/20 flex items-center justify-center text-text-muted text-[10px] text-center leading-tight px-1">
            {choseNone ? 'No dilemmas chosen' : 'Dilemma stack'}
          </div>
        )}
      </button>
      {stack.map((card, i) =>
        i === 0 && revealed ? (
          <DilemmaStackTopCard key={card.id} topCard={card} count={count} onOpen={onOpen} zIndex={count - i} cardWidth={cardWidth} />
        ) : (
          <img
            key={card.id}
            data-card-id={card.id}
            src="/cardimages/cardback.jpg"
            width={120}
            height={167}
            alt={i === 0 ? 'Face-down dilemma stack' : ''}
            className="pointer-events-none absolute bottom-0 rounded-lg shadow-lg h-auto"
            style={{ ...cardBorderStyle(cardWidth), width: cardWidth, left: i * offset, zIndex: count - i }}
          />
        ),
      )}
      <span
        className="absolute -top-1 -right-1 flex items-center gap-0.5 rounded-full bg-black/50 px-1 text-text-primary leading-none pointer-events-none"
        style={{ height: 14, zIndex: count + 1 }}
      >
        <DilemmaIcon />
        {count > 0 && <span className="text-[8px] font-bold">{count}</span>}
      </span>
      {/* #1519: the bot's choice for the dilemma faced, on the right of the card's art, above its
          text box. A sibling painted above the top card, so a tap dismisses it and never reaches
          the card: no panel, no drag, no preview. Hidden while the top card drags. */}
      {revealed && botLabel && !dragActive && (
        <button
          type="button"
          data-testid="dilemma-bot-label"
          onClick={onDismissBotLabel}
          onPointerDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          aria-label={`Bot's choice: ${botLabel}, tap to dismiss`}
          title="Tap to dismiss"
          className="absolute rounded-md bg-black/90 ring-1 ring-white/70 shadow-md px-1 py-0.5 text-left text-[9px] font-semibold leading-tight text-text-primary focus:outline-hidden"
          style={{
            ...NO_CALLOUT_STYLE,
            right: Math.max(0, width - cardWidth) + 3,
            bottom: Math.round(cardWidth * 1.39 * BOT_LABEL_BOTTOM),
            maxWidth: Math.max(40, cardWidth * 0.8),
            zIndex: count + 2,
          }}
        >
          <IconText text={botLabel} />
        </button>
      )}
      {/* #1589: the Resolve's preview and its button, over the text box of the top card, below the bot
          label. Siblings painted above the top card, with the label's guards, so a tap never starts a
          drag or opens the panel. Hidden while the top card drags. */}
      {revealed && (resolvePreview || resolveByHand || abilities.length > 0) && !dragActive && (
        <div
          className="absolute flex flex-col items-start gap-0.5"
          style={{ left: 3, bottom: 3, maxWidth: Math.max(40, cardWidth - 6), zIndex: count + 2 }}
        >
          {!resolvePreview && resolveByHand && (
            <span
              data-testid="dilemma-resolve-by-hand"
              onPointerDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              className="rounded-md bg-black/90 ring-1 ring-white/40 px-1 py-0.5 text-[9px] leading-tight text-text-primary"
              style={NO_CALLOUT_STYLE}
            >
              Resolve by hand: {resolveByHand}
            </span>
          )}
          {resolvePreview && (
            <>
              {onChoose ? (
                <button
                  type="button"
                  data-testid="dilemma-resolve-preview"
                  onClick={onChoose}
                  onPointerDown={(e) => e.stopPropagation()}
                  onTouchStart={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                  aria-label={`Choose: ${resolvePreview}`}
                  className="rounded-md bg-black/90 ring-1 ring-accent px-1 py-0.5 text-left text-[9px] leading-tight text-text-primary underline decoration-dotted focus:outline-hidden"
                  style={NO_CALLOUT_STYLE}
                >
                  {resolvePreview}
                </button>
              ) : (
                <span
                  data-testid="dilemma-resolve-preview"
                  onPointerDown={(e) => e.stopPropagation()}
                  onTouchStart={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                  className="rounded-md bg-black/90 ring-1 ring-white/40 px-1 py-0.5 text-[9px] leading-tight text-text-primary"
                  style={NO_CALLOUT_STYLE}
                >
                  {resolvePreview}
                </span>
              )}
              {resolveHeldBy && !resolved && (
                <span
                  data-testid="dilemma-resolve-held"
                  onPointerDown={(e) => e.stopPropagation()}
                  onTouchStart={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                  className="rounded-md bg-black/90 ring-1 ring-amber-400/70 px-1 py-0.5 text-[9px] leading-tight text-text-primary"
                  style={NO_CALLOUT_STYLE}
                >
                  {resolveHeldBy}
                </span>
              )}
              <button
                type="button"
                data-testid="dilemma-resolve"
                onClick={onResolve}
                onPointerDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                disabled={resolved || resolvePending || !!resolveHeldBy}
                aria-label={resolved ? 'Resolved' : (resolveHeldBy ?? `Resolve: ${resolvePreview}`)}
                className="rounded-md bg-accent ring-1 ring-white/70 shadow-md px-1.5 py-0.5 text-[9px] font-semibold leading-tight text-white disabled:bg-black/80 disabled:text-text-muted focus:outline-hidden"
                style={NO_CALLOUT_STYLE}
              >
                {resolved ? 'Resolved' : 'Resolve'}
              </button>
            </>
          )}
          {!resolved &&
            shownAbilities.map((ability) => (
              <Fragment key={ability.key}>
                <button
                  type="button"
                  data-testid="dilemma-ability"
                  aria-expanded={abilityOpen === ability.key}
                  title={ability.title}
                  onClick={() => setAbilityOpen((open) => (open === ability.key ? null : ability.key))}
                  onPointerDown={(e) => e.stopPropagation()}
                  onTouchStart={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                  className="rounded-md bg-black/90 ring-1 ring-white/70 shadow-md px-1.5 py-0.5 text-[9px] font-semibold leading-tight text-text-primary focus:outline-hidden"
                  style={NO_CALLOUT_STYLE}
                >
                  {ability.name}
                </button>
                {abilityOpen === ability.key && (
                  <AbilityPicks>
                    {ability.picks.map((pick) => (
                      <button
                        key={pick.key}
                        type="button"
                        data-testid="dilemma-ability-pick"
                        onClick={() => {
                          setAbilityOpen(null);
                          pick.onPick();
                        }}
                        onPointerDown={(e) => e.stopPropagation()}
                        onTouchStart={(e) => e.stopPropagation()}
                        onMouseDown={(e) => e.stopPropagation()}
                        className="rounded-md bg-black/90 ring-1 ring-white/40 px-1 py-0.5 text-left text-[9px] leading-tight text-text-primary focus:outline-hidden"
                        style={NO_CALLOUT_STYLE}
                      >
                        <IconText text={pick.text} />
                      </button>
                    ))}
                  </AbilityPicks>
                )}
              </Fragment>
            ))}
          {selectAgain && !resolved && (
            <button
              type="button"
              data-testid="dilemma-select-again"
              onClick={onSelectAgain}
              onPointerDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              aria-label={`${selectAgain}: select again`}
              title={`Use ${selectAgain} to ignore the results and select again`}
              className="rounded-md bg-black/90 ring-1 ring-white/70 shadow-md px-1.5 py-0.5 text-[9px] font-semibold leading-tight text-text-primary focus:outline-hidden"
              style={NO_CALLOUT_STYLE}
            >
              Select again
            </button>
          )}
          {replacePicks.length > 0 && !resolved && (
            <>
              <button
                type="button"
                data-testid="dilemma-replace-pick"
                aria-expanded={replaceOpen}
                onClick={() => setReplaceOpen((open) => !open)}
                onPointerDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                className="rounded-md bg-black/90 ring-1 ring-white/70 shadow-md px-1.5 py-0.5 text-[9px] font-semibold leading-tight text-text-primary focus:outline-hidden"
                style={NO_CALLOUT_STYLE}
              >
                {[...new Set(replacePicks.map((choice) => choice.source))].join(' / ')}
              </button>
              {replaceOpen &&
                replacePicks.map((choice) => (
                  <button
                    key={`${choice.cardId}-${choice.from}-${choice.to}`}
                    type="button"
                    data-testid="dilemma-replace-pick-choice"
                    data-from={choice.from}
                    data-to={choice.to}
                    onClick={() => {
                      setReplaceOpen(false);
                      onReplacePick?.(choice.cardId, choice.from, choice.to);
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                    className="rounded-md bg-black/90 ring-1 ring-white/40 px-1 py-0.5 text-left text-[9px] leading-tight text-text-primary focus:outline-hidden"
                    style={NO_CALLOUT_STYLE}
                  >
                    <IconText text={choice.text} />
                  </button>
                ))}
            </>
          )}
        </div>
      )}
      {/* #1080: 24 px, the size of the pile buttons, with an opaque fill and a solid ring so it
          reads against the card back. A sibling of the tap-to-open button, painted above it, so a
          tap here flips the top card and never opens the panel. */}
      {count > 0 && !revealed && (
        <button
          type="button"
          onClick={onReveal}
          aria-label="Reveal top dilemma"
          className="absolute -bottom-1 -left-1 w-6 h-6 rounded-full bg-black/90 border border-white shadow-md flex items-center justify-center text-text-primary focus:outline-hidden"
          style={{ zIndex: count + 1 }}
        >
          <RevealIcon className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}

// The open list of an ability's picks (#2632, #2647). It opens beside the column of buttons, on the side with
// more room, from the column's bottom up: inside the column, the Resolve preview and the buttons leave the
// minimum screen (667×375) room for one offer, and an ability such as Shady Resources offers dozens. The list
// takes at most the height up to the top of the visible table (the nearest clipping ancestor, or the screen)
// and scrolls by wheel and by finger. The guards keep a press or a pan inside the list from reaching the
// table's drag sensors. jsdom has no layout, so a list with no measured column keeps no cap.
const ABILITY_PICKS_MARGIN = 4;
const ABILITY_PICKS_MAX_WIDTH = 240;
const CLIPS = /^(hidden|clip|auto|scroll)$/;

function visibleBox(el: HTMLElement): { top: number; left: number; right: number } {
  const screen = {
    top: window.visualViewport?.offsetTop ?? 0,
    left: 0,
    right: window.innerWidth,
  };
  for (let node = el.parentElement; node; node = node.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(node);
    if (CLIPS.test(overflowX) || CLIPS.test(overflowY)) {
      const rect = node.getBoundingClientRect();
      return {
        top: Math.max(screen.top, rect.top),
        left: Math.max(screen.left, rect.left),
        right: Math.min(screen.right, rect.right),
      };
    }
  }
  return screen;
}

export function AbilityPicks({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<CSSProperties>({ right: `calc(100% + ${ABILITY_PICKS_MARGIN}px)` });
  useLayoutEffect(() => {
    const el = ref.current;
    const column = el?.parentElement;
    if (!el || !column) return;
    const measure = () => {
      const rect = column.getBoundingClientRect();
      if (rect.height === 0) return;
      const visible = visibleBox(el);
      const toLeft = rect.left - visible.left;
      const toRight = visible.right - rect.right;
      setPlace({
        [toLeft >= toRight ? 'right' : 'left']: `calc(100% + ${ABILITY_PICKS_MARGIN}px)`,
        maxHeight: Math.max(40, Math.floor(rect.bottom - visible.top - ABILITY_PICKS_MARGIN)),
        maxWidth: Math.min(ABILITY_PICKS_MAX_WIDTH, Math.floor(Math.max(toLeft, toRight) - 2 * ABILITY_PICKS_MARGIN)),
      });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  return (
    <div
      ref={ref}
      data-testid="dilemma-ability-picks"
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="absolute bottom-0 flex w-max flex-col items-start gap-0.5 overflow-x-hidden overflow-y-auto overscroll-contain touch-pan-y p-px"
      style={place}
    >
      {children}
    </div>
  );
}

// Issue #1190: the dilemma stack of the dilemma choice (`Attempt.phase === 'choose'`), in the
// middle of the attempt layout. Every card shows its own face as the art crop of a table card
// (#1221), the crop of the placed-on column, left to right in stack order, the
// first dilemma faced first, edge to edge while they fit the width and overlapped past that, a
// later card on top. Each card previews on a hold or a hover, opens the stack's panel on a tap, and
// drags off the stack, as the revealed top card of the fan does. The zone shows even when it is
// empty: `dilemmaStackVisible` (#742) applies only to the fan.
//
// #1204: a line above the cards labels the two ends, "First" and "Last", and each card
// is a drop target of its own (`DilemmaStackRowSlot`), so a drop puts a dilemma between two cards.
// A marker shows where, from the same rule the drop reads (`dilemmaStackRowInsertPoint`), as the
// marker of the stack's panel does (#956).
export function DilemmaStackFaceUp({
  stack,
  onOpen,
  width,
  height,
  cardWidth,
  cardHeight,
  wholeCards,
}: {
  stack: CardInstance[];
  onOpen: () => void;
  width: number;
  height: number;
  cardWidth: number;
  cardHeight: number;
  // With a fine pointer each card is the whole card, frame, cost and game text (#1498); on touch
  // the art crop of a table card (#1221).
  wholeCards: boolean;
}) {
  const { active, over } = useDndContext();
  const overId = over ? String(over.id) : null;
  const { setNodeRef, highlight, landedNonce } = useDilemmaStackZone(dilemmaStackRowTarget(overId) !== null);
  const draggedType = useDraggedCardType();
  const count = stack.length;
  const offset = offsetFor(count, cardWidth, width, cardWidth);
  const insert =
    draggedType === 'dilemma'
      ? dilemmaStackRowInsertPoint(
          stack.map((card) => card.id),
          active ? cardIdOfDraggable(active.id) : null,
          overId,
        )
      : null;
  const markLeft = insert === null ? 0 : insert.boundary >= count ? (count - 1) * offset + cardWidth : insert.boundary * offset;

  return (
    <div
      ref={setNodeRef}
      data-zone="dilemmaStack"
      data-highlight={highlight}
      data-landed={landedNonce !== null || undefined}
      style={{ width, height }}
      className={`relative rounded-lg ${highlightClassName(highlight)}`}
    >
      <LandedRing nonce={landedNonce} />
      {/* Covers the space the cards leave, so a tap there opens the panel too. Each card carries
          the same label, so this one is hidden from the accessibility tree once a card shows. */}
      <button
        type="button"
        onClick={onOpen}
        aria-label={dilemmaStackLabel(count)}
        aria-hidden={count > 0 || undefined}
        tabIndex={count > 0 ? -1 : undefined}
        className="absolute inset-0 w-full h-full rounded-lg focus:outline-hidden"
      >
        {count === 0 && (
          <div className="pointer-events-none w-full h-full rounded-lg border-2 border-dashed border-white/20 flex items-center justify-center text-text-muted text-[10px] text-center leading-tight px-1">
            Dilemma stack
          </div>
        )}
      </button>
      {count > 0 && (
        // The right label keeps clear of the count badge in the corner. With whole cards the line
        // sits above the zone, in the band above the body, so the cards fill the zone's height and
        // their top is level with the mission card's (#1505); on touch it sits inside the zone.
        <div
          data-testid="dilemma-stack-end-labels"
          className="absolute left-0 right-0 flex flex-row justify-between items-center pr-7 pointer-events-none text-[10px] font-bold uppercase tracking-wide text-text-secondary leading-none whitespace-nowrap"
          style={{ top: wholeCards ? -ATTEMPT_STACK_LABEL_HEIGHT : 0, height: ATTEMPT_STACK_LABEL_HEIGHT }}
        >
          <span>{DILEMMA_STACK_CHOICE_END_LABELS.first}</span>
          <span>{DILEMMA_STACK_CHOICE_END_LABELS.last}</span>
        </div>
      )}
      {stack.map((card, i) => (
        <DilemmaStackTopCard
          key={card.id}
          topCard={card}
          count={count}
          onOpen={onOpen}
          zIndex={i + 1}
          cardWidth={cardWidth}
          left={i * offset}
          cropHeight={wholeCards ? undefined : cardHeight}
          wholeHeight={wholeCards ? cardHeight : undefined}
        />
      ))}
      {/* The drop targets: the part of each card no later card covers, and the last card split in
          two halves, the right one the end of the stack. */}
      {stack.map((card, i) => (
        <DilemmaStackRowSlot
          key={card.id}
          id={dilemmaStackRowSlotId(card.id)}
          left={i * offset}
          width={i === count - 1 ? cardWidth / 2 : offset}
        />
      ))}
      {count > 0 && <DilemmaStackRowSlot id={DILEMMA_STACK_ROW_END} left={(count - 1) * offset + cardWidth / 2} width={cardWidth / 2} />}
      {insert && (
        <div
          data-testid="dilemma-stack-insert-indicator"
          data-slot={insert.slot}
          aria-hidden="true"
          className="absolute bottom-0 w-1 -translate-x-1/2 rounded-full bg-accent pointer-events-none"
          style={{ left: markLeft, height: cardHeight, zIndex: count + 2 }}
        />
      )}
      <span
        className="absolute -top-1 -right-1 flex items-center gap-0.5 rounded-full bg-black/50 px-1 text-text-primary leading-none pointer-events-none"
        style={{ height: 14, zIndex: count + 1 }}
      >
        <DilemmaIcon />
        {count > 0 && <span className="text-[8px] font-bold">{count}</span>}
      </span>
    </div>
  );
}

// One drop target of the face-up row (#1204). It takes no pointer events, so a press still
// reaches the card under it; dnd-kit finds it by its rect.
function DilemmaStackRowSlot({ id, left, width }: { id: string; left: number; width: number }) {
  const { setNodeRef } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      data-zone={id}
      aria-hidden="true"
      className="absolute top-0 bottom-0 pointer-events-none"
      style={{ left, width }}
    />
  );
}
