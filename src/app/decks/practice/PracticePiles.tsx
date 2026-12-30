// The piles of the practice table: the tilted plane they sit in (`TablePlane`), the discard pile, the
// draw deck and the dilemma pile with their top and bottom drop halves, and their controls.

import React from 'react';
import { useEffect, useState } from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { CardInstance } from './tableReducer';
import { pileCardSize } from './flatRowWidths';
import { RevealIcon, ShuffleIcon } from './CardListPanel';
import { RemovedFromGameLabel, STOPPED_IMAGE_CLASSNAME, cardBorderStyle } from './TableCard';
import { useDraggedCardType } from './DraggedCardTypeContext';
import { LandedRing, useLandedNonce } from './LandedZoneContext';
import { highlightClassName, highlightState, ZoneKind } from './zoneAccepts';
import { PILE_CARD_EDGE, pileCastShadow, pileDepth, pileLayers } from './pileDepth';
import { hingeOf, layoutPosition, planeTiltStyle, type Camera, type Point } from './table3d';
import { cardImageUrl, showCardMissing } from '../../../lib/cardImageUrl';
import CardImage from '../../../components/CardImage';
import {
  DILEMMA_PILE_BOTTOM_DROPPABLE_ID,
  DILEMMA_PILE_TOP_DROPPABLE_ID,
  DISCARD_DROPPABLE_ID,
  DRAW_PILE_BOTTOM_DROPPABLE_ID,
  DRAW_PILE_TOP_DROPPABLE_ID,
} from './pileDropIds';
import { DownloadIcon } from './practiceIcons';

// One part of the tilted table (`table3d.ts`): the board of missions and ships, or the bottom row.
// Both take the same tilt about the same hinge, the middle of the bottom edge of `hingeBox` (the
// bottom row's measured box), so they lie in one plane. The element sits inside its part's measured
// box, so the sizes of the table do not change. `mat` draws the playmat in the plane behind it, from
// `matTop` px above it down past the bottom row, across the bottom row's width: the bottom row,
// a later stacking context, paints over it. With `enabled` false, as in the attempt layout, the part
// draws flat. A `camera` (#2246) moves the plane with it, the board and the bottom row alike; the move
// lasts about 1 s, at once under reduced motion, and `onMoved` runs when the board's move ends.
export function TablePlane({
  hingeBox,
  enabled = true,
  mat = false,
  matTop = 0,
  className,
  testId,
  camera,
  onMoved,
  children,
}: {
  hingeBox: HTMLElement | null;
  enabled?: boolean;
  mat?: boolean;
  matTop?: number;
  className?: string;
  testId: string;
  camera?: Camera;
  onMoved?: () => void;
  children: React.ReactNode;
}) {
  const on = enabled;
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [geometry, setGeometry] = useState<{
    hinge: Point;
    pos: Point;
    width: number;
    height: number;
    row: { left: number; right: number };
  } | null>(null);
  useEffect(() => {
    if (!on || !el || !hingeBox) return;
    const measure = () => {
      const row = hingeBox.getBoundingClientRect();
      const padLeft = parseFloat(getComputedStyle(hingeBox).paddingLeft) || 0;
      setGeometry({
        hinge: hingeOf(hingeBox),
        pos: layoutPosition(el),
        width: el.offsetWidth,
        height: el.offsetHeight,
        row: { left: row.left + padLeft, right: row.right },
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(hingeBox);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [on, el, hingeBox]);
  if (!on) return <div className={className}>{children}</div>;
  const style = geometry ? planeTiltStyle(geometry.hinge, geometry.pos.x, geometry.pos.y, camera) : undefined;
  // Both parts move with the same duration and easing, so they stay in one plane through the move.
  const move = camera ? 'motion-safe:transition-transform motion-safe:duration-1000 motion-safe:ease-in-out' : '';
  return (
    <div
      ref={setEl}
      data-testid={testId}
      className={`relative${move ? ` ${move}` : ''} ${className ?? ''}`}
      style={style}
      onTransitionEnd={
        onMoved
          ? (e) => {
              if (e.target === e.currentTarget && e.propertyName === 'transform') onMoved();
            }
          : undefined
      }
    >
      {mat && geometry && (
        <div
          aria-hidden="true"
          data-testid="board-mat"
          className="board-mat pointer-events-none absolute -z-10 rounded-2xl"
          style={{
            top: -(matTop + 8),
            bottom: -(geometry.hinge.y - (geometry.pos.y + geometry.height) + 8),
            left: Math.min(0, geometry.row.left - geometry.pos.x) - 8,
            right: Math.min(0, geometry.pos.x + geometry.width - geometry.row.right) - 8,
          }}
        />
      )}
      {children}
    </div>
  );
}

// The cards of a pile under its top card (`pileDepth.ts`): each a real card of the game, a little
// lower and askew, so the pile looks as thick as it is. A face-down pile shows card backs, and the
// discard pile the faces of its own cards under the top one (`faces`, from the top down). They sit
// behind the top card in the pile's own box. The card back has its own black border, so only a
// face takes the table's border (`cardBorderStyle`). They sit with no pointer events, so they change no drop target,
// no drag and no size. An empty pile draws nothing. Only their edges show, so a face that does not
// load keeps `CardMissing.jpg`, not the text placeholder of `CardImage` (#2298).
function PileDepth({ count, rowScale, faces }: { count: number; rowScale: number; faces?: string[] }) {
  const layers = pileLayers(count, rowScale);
  if (layers.length === 0) return null;
  const cardWidth = pileCardSize(rowScale).width;
  // Spread the faces over the layers, so the bottom layer shows the pile's bottom card.
  const faceOf = (k: number) =>
    faces && faces.length > 0
      ? faces[Math.min(faces.length - 1, Math.round((k * (faces.length - 1)) / Math.max(1, layers.length - 1)))]
      : '/cardimages/cardback.jpg';
  return (
    <div
      aria-hidden="true"
      data-testid="pile-depth"
      data-depth={pileDepth(count, rowScale)}
      data-layers={layers.length}
      className="pointer-events-none absolute inset-0"
    >
      {/* The bottom card first, so each card above it paints over it. */}
      {layers
        .map((layer, k) => (
          <img
            key={k}
            src={faceOf(k)}
            onError={showCardMissing}
            alt=""
            draggable={false}
            className="absolute inset-0 w-full h-full rounded-md object-cover"
            style={{
              ...(faces ? cardBorderStyle(cardWidth) : {}),
              transform: `translate(${layer.x}px, ${layer.y}px) rotate(${layer.rotate}deg)`,
              filter: `brightness(${layer.brightness})`,
              boxShadow: k === layers.length - 1 ? `${PILE_CARD_EDGE}, ${pileCastShadow(count, rowScale)}` : PILE_CARD_EDGE,
            }}
          />
        ))
        .reverse()}
    </div>
  );
}

// A pile stands on the table: its bottom card sits on the bottom row's baseline, level with the
// bottoms of the cards in the core and the brig, and its top card rises by the pile's height
// (`pileDepth`). The pile's box keeps its place in the row; its contents (the cards under the top,
// the top card, its drop halves, its drag and its count) move up together, so a drop aims at the
// top card where it shows. An empty pile does not move.
function usePileLift(count: number, rowScale: number): React.CSSProperties | undefined {
  const depth = pileDepth(count, rowScale);
  return depth > 0 ? { transform: `translateY(${-depth}px)` } : undefined;
}

// The discard pile's top card, draggable off the pile (#606 review): a dilemma dragged from here
// onto a mission card lands under that mission, since its source is not the dilemma hand (see
// `handleDragEnd`'s dilemma routing below). A separate component, mounted only while a top card
// exists, keeps `useDraggable`'s hook call (and so its registration order, which the mock
// `@dnd-kit/core` in the test suite relies on) tied to the card's own presence, the same as
// `CardListPanelCard` and `CardHand`'s cards.
// A tap on it opens the discard pile's own panel (#782), which lists every card in the pile.
// The pile shows no count badge (#1937): a real player cannot see how many cards a pile holds.
// The panel's title shows the count, and a drop shows `DiscardPile`'s `LandedRing`.
function DiscardPileCard({ topCard, onOpen, rowScale }: { topCard: CardInstance; onOpen: () => void; rowScale: number }) {
  const cardWidth = pileCardSize(rowScale).width;
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: topCard.id });

  return (
    <div
      ref={setNodeRef}
      data-card-id={topCard.id}
      className="relative touch-none"
      style={{
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        opacity: isDragging ? 0.5 : 1,
      }}
      onClick={onOpen}
      {...attributes}
      {...listeners}
    >
      <CardImage
        row={topCard.card}
        src={cardImageUrl(topCard.card)}
        width={120}
        height={167}
        alt="Discard pile"
        className={`rounded-md shadow-lg h-auto ${topCard.removedFromGame ? STOPPED_IMAGE_CLASSNAME : ''}`}
        style={{ ...cardBorderStyle(cardWidth), width: cardWidth }}
      />
      {/* A top card removed from the game (#1564) shows the look of the panel's card. */}
      {topCard.removedFromGame && <RemovedFromGameLabel />}
    </div>
  );
}

export function DiscardPile({
  topCard,
  count,
  under = [],
  onOpen,
  rowScale = 1,
}: {
  topCard: CardInstance | undefined;
  count: number;
  // The cards under the top card, from the top down: the 3D pile shows their faces.
  under?: CardInstance[];
  onOpen: () => void;
  // The bottom-row scale (`computeBottomRowScale`, #1465).
  rowScale?: number;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: DISCARD_DROPPABLE_ID });
  const draggedType = useDraggedCardType();
  const highlight = highlightState('discard', draggedType, isOver);
  const landedNonce = useLandedNonce('discard');
  const lift = usePileLift(count, rowScale);

  // A ring shows that the discard pile accepts the card under the pointer (`isOver`), or accepts
  // the dragged card's type generally (`valid`, #608).
  return (
    <div
      ref={setNodeRef}
      data-zone="discard"
      data-highlight={highlight}
      data-landed={landedNonce !== null || undefined}
      className={`relative flex flex-col items-center gap-1 rounded-md ${highlightClassName(highlight)}`}
    >
      <LandedRing nonce={landedNonce} />
      {topCard ? (
        <div data-testid="pile-lift" className="relative" style={lift}>
          <div className="pointer-events-none absolute inset-0">
            <PileDepth count={count} rowScale={rowScale} faces={under.map((c) => cardImageUrl(c.card))} />
          </div>
          <DiscardPileCard topCard={topCard} onOpen={onOpen} rowScale={rowScale} />
        </div>
      ) : (
        <div
          style={pileCardSize(rowScale)}
          className="rounded-md border-2 border-dashed border-white/20 flex items-center justify-center text-text-muted text-3xs text-center leading-tight px-1"
        >
          Discard
        </div>
      )}
    </div>
  );
}

// One half of a pile's two drop targets — the dilemma pile's (#607) or the draw deck's (#743):
// the top half puts a dropped card first in the pile (drawn next), the bottom half puts it last.
// Each half is its own `<button>`, the same sibling-not-nested pattern `PileBadge`
// (`MissionRow.tsx`) already uses to combine a tap control and a droppable without nesting one
// button inside another — here the two halves sit as absolutely positioned siblings over the
// shared, non-interactive card art in `DilemmaPileButton`/`DrawPileButton` below, each covering
// exactly half its height and the full width, so both halves together cover the whole card and
// neither changes the card's footprint. A tap on either half draws, same as tapping anywhere on
// the old single button; `disabled` here only stops the tap (`useDroppable`'s geometry, and so a
// drop, works on a disabled button same as an enabled one, #607 review). With no `onDraw` (the
// dilemma pile, #1223) a tap draws nothing, and the half is only a drop target.
function PileHalf({
  dropId,
  label,
  position,
  count,
  onDraw,
  showLabel,
  zoneKind,
  pileName,
}: {
  dropId: string;
  label: string;
  position: 'top' | 'bottom';
  count: number;
  onDraw?: () => void;
  showLabel: boolean;
  zoneKind: ZoneKind;
  pileName: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: dropId });
  const draggedType = useDraggedCardType();
  const highlight = highlightState(zoneKind, draggedType, isOver);

  return (
    <button
      ref={setNodeRef}
      data-zone={dropId}
      data-highlight={highlight}
      onClick={onDraw}
      disabled={count === 0}
      aria-label={onDraw ? `${pileName} ${position}, tap to draw` : `${pileName} ${position}`}
      className={`absolute inset-x-0 ${position === 'top' ? 'top-0' : 'bottom-0'} h-1/2 focus:outline-hidden disabled:cursor-not-allowed ${highlightClassName(
        highlight,
      )} ${position === 'top' ? 'rounded-t-md' : 'rounded-b-md'}`}
    >
      {showLabel && isOver && (
        <span className="absolute inset-0 flex items-center justify-center text-4xs leading-[inherit] font-bold text-white bg-black/60 rounded">
          {label}
        </span>
      )}
    </button>
  );
}

// A download trigger for the draw pile or the dilemma pile (#690): opens that pile's own
// `CardListPanel` so the player can look through every card in it — face up, in its existing order —
// and drag one straight into hand, or select several and press the panel's Download button (#827),
// without drawing through the rest of the pile. Kept apart from
// the pile's own tap-to-draw click (`onClick` on the draw-pile button, `DilemmaPileButton`'s two
// drop/draw halves), rather than layered on top of the pile art, so it never steals a tap meant
// for drawing, or a drop meant for the dilemma pile's top/bottom halves — the same
// "control sits beside the card, not nested on top of it" reasoning `PileBadge`/`ShipCrewBadge`
// (`MissionRow.tsx`) already follow. Disabled, like the pile's own draw control, once the pile is
// empty: there is nothing left to download.
// The three buttons of `PileControls` overlap the pile's edge, so they are opaque (#1077): the
// tint of `.btn-icon` would let the card back show through. The hover colour is opaque too,
// because `.btn-icon:hover` would otherwise paint its own translucent tint over the rest colour.
const PILE_CONTROL_CLASS = 'btn-icon btn-icon-sm bg-bg-raised hover:bg-[#323832]';

function DownloadPileButton({ label, count, onOpen }: { label: string; count: number; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={count === 0}
      aria-label={`Download from the ${label}`}
      className={`${PILE_CONTROL_CLASS} disabled:opacity-50 disabled:cursor-not-allowed`}
    >
      <DownloadIcon />
    </button>
  );
}

// The three controls of the draw deck or the dilemma pile (#1070): Shuffle, Download and the eye
// that opens the reveal panel of the pile's top cards, from top to bottom. They stand in a column
// that overlaps the pile's left edge by a third of a button (`-mr-2`), rather than in a row
// above the pile: three buttons in a row do not fit above a pile at the narrowest phone width.
// The column is a sibling of the pile, not a child of its draggable or its drop halves, and
// `z-10` paints it above them, so a tap on a button never draws and never starts a drag (the
// same "control beside, not nested" rule `DownloadPileButton` follows). The buttons are opaque
// (`PILE_CONTROL_CLASS`, #1077), so the card back under the overlap does not show through them.
export function PileControls({
  label,
  shuffleLabel,
  count,
  onShuffle,
  onDownload,
  onReveal,
}: {
  label: string;
  shuffleLabel: string;
  count: number;
  onShuffle: () => void;
  onDownload: () => void;
  onReveal: () => void;
}) {
  return (
    <div data-testid="pile-controls" className="relative z-10 -mr-2 flex flex-col gap-1">
      <button className={PILE_CONTROL_CLASS} onClick={onShuffle} aria-label={shuffleLabel}>
        <ShuffleIcon />
      </button>
      <DownloadPileButton label={label} count={count} onOpen={onDownload} />
      {/* A tap opens the reveal panel and draws nothing. Disabled, like Download, once the pile
          is empty. */}
      <button
        type="button"
        onClick={onReveal}
        disabled={count === 0}
        aria-label={`Reveal the ${label}`}
        className={`${PILE_CONTROL_CLASS} disabled:opacity-50 disabled:cursor-not-allowed`}
      >
        <RevealIcon className="w-3 h-3" />
      </button>
    </div>
  );
}

// The face-down card art of the draw pile or the dilemma pile, animated when the pile's Shuffle
// button runs (#786): a shuffle changes nothing visible, so without it the player cannot tell
// the tap did anything. `shuffleCount` is the `key`, so each tap remounts the wrapper and
// restarts the animation rather than queueing one. The wrapper is absolutely positioned and
// animates only `transform` (or, under `prefers-reduced-motion`, a still ring), so the pile keeps
// its size and position, and `pointer-events-none` leaves every tap and drop to the `PileHalf`s.
function PileArt({ alt, shuffleCount, cardWidth }: { alt: string; shuffleCount: number; cardWidth: number }) {
  return (
    <div
      key={shuffleCount}
      data-testid="pile-art"
      data-shuffled={shuffleCount > 0 ? 'true' : undefined}
      className={`pointer-events-none absolute inset-0 rounded-md ${
        shuffleCount > 0 ? 'motion-safe:animate-pile-shuffle motion-reduce:animate-pile-shuffle-ring' : ''
      }`}
    >
      <img
        src="/cardimages/cardback.jpg"
        width={120}
        height={167}
        alt={alt}
        className="rounded-md shadow-lg group-hover:shadow-accent/30 transition-shadow w-full h-full object-cover"
        style={cardBorderStyle(cardWidth)}
      />
    </div>
  );
}

// The top card of the draw pile or the dilemma pile, draggable off the pile art (#814), the same
// "mounted only while a top card exists" pattern `DiscardPileCard` above uses. The two `PileHalf`
// buttons cover the whole art, so this component wraps them rather than sitting under them: a
// press on either half bubbles up to the drag listeners here, while the half still gets its own
// tap (the `PointerSensor`'s 8 px activation constraint starts no drag for a tap) and its own drop
// (dnd-kit finds a droppable by its rect, not by a pointer event). The node takes no transform:
// the `DragOverlay` carries the pile's card back under the pointer instead (`showBack`), since
// the card is face down.
function PileTopCardDrag({ topCard, children }: { topCard: CardInstance; children: React.ReactNode }) {
  const { listeners, setNodeRef } = useDraggable({ id: topCard.id, data: { showBack: true } });

  return (
    <div ref={setNodeRef} data-card-id={topCard.id} className="absolute inset-0 touch-none" {...listeners}>
      {children}
    </div>
  );
}

// The dilemma pile (#604): a tap draws its top card into the dilemma hand. It is also a drop
// target: dropping any card on its top half puts it first in the pile (drawn next), dropping on
// its bottom half puts it last (#607, replacing #605's single whole-card droppable, which only
// ever appended to the bottom). Only a dragged dilemma shows the "Top"/"Bottom" label; a drop of
// any other card type is still accepted on either half (the same advisory-zone convention every
// other flat zone follows), with only the generic `isOver` ring.
// The pile shows no count badge (#1937): a real player cannot see how many cards a pile holds. The
// panel's title shows the count when the player opens the pile, and a drop shows the `LandedRing`.
// The wrapper's `data-pile-count` still holds the pile's size, so `scripts/practice_drag.sh` can
// tell a card dropped to the bottom of the pile, which leaves the DOM, from one that went nowhere
// (#1025). `DrawPileButton` does the same.
export function DilemmaPileButton({
  count,
  topCard,
  showPositionLabel,
  shuffleCount,
  rowScale = 1,
}: {
  count: number;
  topCard: CardInstance | undefined;
  showPositionLabel: boolean;
  shuffleCount: number;
  // The bottom-row scale (`computeBottomRowScale`, #1465).
  rowScale?: number;
}) {
  const size = pileCardSize(rowScale);
  const landedNonce = useLandedNonce('dilemmaPile');
  const lift = usePileLift(count, rowScale);
  const halves = (
    <>
      <PileHalf
        dropId={DILEMMA_PILE_TOP_DROPPABLE_ID}
        label="Top"
        position="top"
        count={count}
        showLabel={showPositionLabel}
        zoneKind="dilemmaPile"
        pileName="Dilemma pile"
      />
      <PileHalf
        dropId={DILEMMA_PILE_BOTTOM_DROPPABLE_ID}
        label="Bottom"
        position="bottom"
        count={count}
        showLabel={showPositionLabel}
        zoneKind="dilemmaPile"
        pileName="Dilemma pile"
      />
    </>
  );
  return (
    <div
      className={`relative rounded-md group ${count === 0 ? 'opacity-50' : ''}`}
      style={size}
      data-testid="dilemma-pile"
      data-pile-count={count}
      data-landed={landedNonce !== null || undefined}
    >
      <LandedRing nonce={landedNonce} />
      <div data-testid="pile-lift" className="absolute inset-0" style={lift}>
        {count > 0 ? (
          <>
            <PileDepth count={count} rowScale={rowScale} />
            <PileArt alt="Face-down dilemma pile" shuffleCount={shuffleCount} cardWidth={size.width} />
          </>
        ) : (
          <div className="pointer-events-none w-full h-full rounded-md border-2 border-dashed border-white/20 flex items-center justify-center text-text-muted text-3xs text-center leading-tight px-1">
            Dilemma
          </div>
        )}

        {topCard ? <PileTopCardDrag topCard={topCard}>{halves}</PileTopCardDrag> : halves}
      </div>
    </div>
  );
}

// The draw pile (#743): the same top/bottom drop-half split the dilemma pile above uses, wired
// to the `pile` zone rather than `dilemmaPile`. Unlike the dilemma pile, the draw pile accepts
// every card type — so `showPositionLabel` gates only on whether any drag is in progress at all,
// not on the dragged card's type, and the halves' zone kind (`zoneAccepts.ts`) accepts every
// type too. A tap on either half still draws, same as the single button this replaces. Like the
// dilemma pile, it shows no count badge (#1937) and keeps `data-pile-count`.
export function DrawPileButton({
  count,
  topCard,
  onDraw,
  showPositionLabel,
  shuffleCount,
  rowScale = 1,
}: {
  count: number;
  topCard: CardInstance | undefined;
  onDraw: () => void;
  showPositionLabel: boolean;
  shuffleCount: number;
  // The bottom-row scale (`computeBottomRowScale`, #1465).
  rowScale?: number;
}) {
  const size = pileCardSize(rowScale);
  const landedNonce = useLandedNonce('drawDeck');
  const lift = usePileLift(count, rowScale);
  const halves = (
    <>
      <PileHalf
        dropId={DRAW_PILE_TOP_DROPPABLE_ID}
        label="Top"
        position="top"
        count={count}
        onDraw={onDraw}
        showLabel={showPositionLabel}
        zoneKind="drawDeck"
        pileName="Draw deck"
      />
      <PileHalf
        dropId={DRAW_PILE_BOTTOM_DROPPABLE_ID}
        label="Bottom"
        position="bottom"
        count={count}
        onDraw={onDraw}
        showLabel={showPositionLabel}
        zoneKind="drawDeck"
        pileName="Draw deck"
      />
    </>
  );
  return (
    <div
      className={`relative rounded-md group ${count === 0 ? 'opacity-50' : ''}`}
      style={size}
      data-testid="draw-pile"
      data-pile-count={count}
      data-landed={landedNonce !== null || undefined}
    >
      <LandedRing nonce={landedNonce} />
      <div data-testid="pile-lift" className="absolute inset-0" style={lift}>
        {count > 0 ? (
          <>
            <PileDepth count={count} rowScale={rowScale} />
            <PileArt alt="Face-down draw deck" shuffleCount={shuffleCount} cardWidth={size.width} />
          </>
        ) : (
          <div className="pointer-events-none w-full h-full rounded-md border-2 border-dashed border-white/20 flex items-center justify-center text-text-muted text-3xs">
            Empty
          </div>
        )}

        {topCard ? <PileTopCardDrag topCard={topCard}>{halves}</PileTopCardDrag> : halves}
      </div>
    </div>
  );
}
