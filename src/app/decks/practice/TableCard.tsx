'use client';

// Compact "table card" presentation (see the parent design in issue #130): shows only a
// slice of the card image (the art), rather than the full card art+frame used in the hand and
// the piles. The vertical crop starts at the top of the image (`object-top`) and runs down far
// enough to keep the same bottom edge #665 set: centering (#633) cut too much off the top and
// left too much of the bottom, #665 moved the crop window down to fix the bottom edge but then
// cut off the top of the art itself, and #673 grows the crop window upward, to the top of the
// image, instead of moving it, so the bottom edge stays exactly where #665 left it. The card's
// name is not
// shown as text below the art — the art already carries the card's title, and the player
// recognises the image (#634) — but it stays on the button's `aria-label`, so a screen reader
// still reads it. Reused for any card that sits on the table rather than in a hand or a pile
// (missions, #599 ships).
//
// A face-down card shows the card back instead of the art, and its title is blank: the face-down
// state is exactly what must not be visible on the table (the preview is the only place the
// owner reads the card while it is down).
//
// The whole card is a `<button>`. The tap acts, the hold looks: a press and hold shows the large
// preview (`useCardHold`), and a tap calls `onClick`, if the caller gives one (a ship opens its
// crew panel; a tap on the top half of a mission opens the cards under it, #917). A ship in a ship row is also draggable (#599), so the
// same `<button>` also joins `useDraggable`, following `CardHand`'s `DraggableFanCard` pattern:
// `listeners`/`attributes`/`setNodeRef` on the same element that has the `onClick`. dnd-kit only returns `listeners` when the draggable is enabled, so a
// non-draggable table card (a mission) can spread them unconditionally with no effect.

import type { CSSProperties } from 'react';
import { useDraggable } from '@dnd-kit/core';
import { CardInstance } from './tableReducer';
import { cardDisplayName } from '../../../lib/cardCount';
import { NO_CALLOUT_STYLE, useCardHold } from './useCardHold';
import PersonnelOverlay, {
  ShipOverlay,
  ShipRangeLeftBox,
  WholeCardAttributeBoxes,
  cropBottomBorderWidth,
  hasPersonnelOverlay,
  hasShipOverlay,
  shipRangeShown,
} from './PersonnelOverlay';
import { useRangeUsed } from './RangeUsedContext';
import type { RangeLeft } from './shipRange';
import { cardImageUrl } from '../../../lib/cardImageUrl';
import CardImage from '../../../components/CardImage';
import { affiliationLabel, inPlayRowOf } from './keptAffiliation';

export const TABLE_CARD_WIDTH = 72; // px
// px, crops the card image down to roughly its art box. At this width the full card image is
// about 100px high; the crop starts at its top edge (`object-top` below) and runs to the same
// bottom edge #665 set (12px down from the top, so 64px tall keeps that same bottom edge, #673).
export const TABLE_CARD_ART_HEIGHT = 64; // px

// The small card size. It is not a ship's size: it sizes a ship in a mission's ship row
// (`MissionRow.tsx`, which grows it with `scale`), a ship preview's crew row (#600), and part of
// the height of the dilemma stack (`page.tsx`). Given at its base (scale-1) size.
export const SMALL_CARD_WIDTH = 34; // px
export const SMALL_CARD_ART_HEIGHT = 32; // px, scaled down from TABLE_CARD_ART_HEIGHT to match

// The card image is 120x167. The height of the whole, uncropped card at a given width (#926).
export const fullCardHeight = (width: number): number => Math.round((width * 167) / 120);

// The shared "stopped" look (#679): a stopped personnel card's image shows greyed out, like a
// disabled UI element, here and in a card list panel (`CardListPanel.tsx`, which also covers a ship's
// crew panel). The large preview (`CardPreview.tsx`) shows the card plain, so it stays readable
// (#1535). A face-down
// stopped card shows the card back with this same style, since it applies to the `<img>`
// regardless of which image it renders. The art greys and fades; the personnel overlay over a
// crop only greys (`STOPPED_OVERLAY_CLASSNAME`).
export const STOPPED_IMAGE_CLASSNAME = 'grayscale opacity-50';

// The stopped look of the personnel overlay (#1339): grey, at full opacity. An overlay at 50%
// opacity let the card's own printed attribute box show through the band.
export const STOPPED_OVERLAY_CLASSNAME = 'grayscale';

// A card removed from the game (#1564) shows the stopped look too, with this label centred over
// it. It takes no pointer events, so the card still selects, previews and drags.
export function RemovedFromGameLabel() {
  return (
    <span
      data-testid="removed-from-game-label"
      className="absolute inset-x-0 top-1/2 -translate-y-1/2 pointer-events-none bg-black/75 text-white text-[10px] font-bold uppercase leading-tight text-center px-0.5 py-0.5"
    >
      Removed from game
    </span>
  );
}

// The affiliation a card became (#2025), Mitena Haro Planted Observer's order, at the top right of the card in both crop
// modes, so the card shows it whatever its printed affiliation. It takes no pointer events, as the label above.
export function KeptAffiliationLabel({ affiliation }: { affiliation?: string }) {
  if (!affiliation) return null;
  const label = affiliationLabel(affiliation);
  return (
    <span
      data-testid="kept-affiliation"
      data-affiliation={affiliation}
      title={`Now ${label}`}
      className="absolute top-1 right-1 z-10 max-w-[70%] truncate pointer-events-none rounded-full border border-sky-200 bg-sky-600 px-1.5 py-0.5 text-[9px] font-bold leading-none text-white shadow-md"
    >
      {label}
    </span>
  );
}

// The look of a completed mission's card (#991): darker, but in full colour, so it does not read
// as stopped.
export const COMPLETED_IMAGE_CLASSNAME = 'brightness-50';

// The black card border (#983). A card image has white outside its rounded corners, and the deck
// builder and the card search cover it with a black border 6 px wide on a card about 240 px wide.
// A card on the practice table draws the same border at the same share of its width, and never
// thinner than 2 px. An outline with a negative offset draws over the image itself, so the border
// covers the corners and the card keeps its size.
const CARD_BORDER_SHARE = 6 / 240;
export function cardBorderWidth(cardWidth: number): number {
  return Math.max(2, Math.round(cardWidth * CARD_BORDER_SHARE));
}
export function cardBorderStyle(cardWidth: number): CSSProperties {
  const border = cardBorderWidth(cardWidth);
  return { outline: `${border}px solid black`, outlineOffset: -border };
}
// The black border along the bottom of an art crop (#1795), as wide as the border the card image
// prints along its top and sides, which the crop shows and its bottom cuts off. It covers a strip at
// the bottom of the crop's box, so the crop keeps its size and the art its scale (`object-cover
// object-top`). Where it meets the printed side borders, its inner corners are rounded, as the card
// rounds the corners of its art and text box: a quarter circle as wide as the border joins the inner
// edge of each side to the top of the strip. Every crop draws it, a mission's on touch too; only a
// whole card (`uncropped`) shows its own printed bottom border.
// A pale hairline along the outer edge of that border. Below a crop is dark felt and the card's
// shadow, so black against near-black shows no edge, and the eye takes the bright chrome above the
// border for the card's bottom. The side borders have the lighter felt beyond them; this gives the
// bottom one the same kind of outer edge, as `PILE_CARD_EDGE` does for the cards of a pile. It is
// an inset shadow of a layer as round as the crop's box, so it bends up each rounded corner and
// thins to nothing where the side begins.
export const CROP_BOTTOM_EDGE = 'inset 0 -1px 0 rgba(205, 205, 215, 0.9)';
export function CropBottomBorder({ cardWidth }: { cardWidth: number }) {
  const border = cropBottomBorderWidth(cardWidth);
  const corner = (side: 'left' | 'right'): CSSProperties => ({
    [side]: 0,
    bottom: border,
    width: 2 * border,
    height: border,
    background: `radial-gradient(circle at ${side === 'left' ? '100%' : '0'} 0, transparent ${border - 0.5}px, black ${border}px)`,
  });
  return (
    <div
      data-testid="crop-bottom-border"
      aria-hidden="true"
      className="absolute inset-0 pointer-events-none"
      style={{ borderRadius: 'inherit' }}
    >
      <div className="absolute inset-x-0 bottom-0 bg-black" style={{ height: border }} />
      <div data-testid="crop-bottom-border-corner" className="absolute" style={corner('left')} />
      <div data-testid="crop-bottom-border-corner" className="absolute" style={corner('right')} />
      <div data-testid="crop-bottom-edge" className="absolute inset-0" style={{ borderRadius: 'inherit', boxShadow: CROP_BOTTOM_EDGE }} />
    </div>
  );
}
// The border of a card that is 56 px wide (`w-14`), the card of a pile and of a drag.
export const PILE_CARD_BORDER_STYLE = cardBorderStyle(56);

// The image of a card's face-up side (#765): the back face of a flipped double-sided mission, or
// the front of every other card. This is never `cardback.jpg`; a caller that shows a face-down
// card as face down checks `face` itself.
export function faceUpImageSrc(instance: CardInstance): string {
  const { card } = instance;
  return cardImageUrl(card, instance.flipped && card.backimagefile ? 'back' : 'front');
}

export default function TableCard({
  instance,
  onClick,
  width = TABLE_CARD_WIDTH,
  artHeight = TABLE_CARD_ART_HEIGHT,
  draggable = false,
  holdable = true,
  uncropped = false,
  draggableId,
  completed = false,
  turnedScale,
  turnable = false,
  showFace = false,
  panY = false,
  rangeLeft,
}: {
  instance: CardInstance;
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  width?: number;
  artHeight?: number;
  draggable?: boolean;
  // Press and hold opens the preview (#763). Off for a card that has no preview, such as the
  // dilemma under a mission.
  holdable?: boolean;
  // Shows the whole card, frame and all, instead of the art crop (#926). Used by the core and the
  // brig. `artHeight` is ignored: the height follows from the width.
  uncropped?: boolean;
  // The id the card drags under, when it is not the card's own id: a card shown in a card list
  // panel drags under `panelDraggableId` (#913), such as a tiny card placed on a ship (#963).
  draggableId?: string;
  // A completed mission (#991) shows its image darker, and its label says so (#1059).
  completed?: boolean;
  // A completed mission turns 90° clockwise around its centre (#1060), drawn at this scale so it
  // fits the slot it sits in (`turnedMissionScale`, `MissionRow.tsx`). The turn is a transform, so
  // the card's flow box keeps its upright size and nothing else on the table moves. It is on this
  // table card only: the preview draws the card upright.
  turnedScale?: number;
  // A card that can turn (a mission) animates the turn both ways, and not under reduced motion.
  turnable?: boolean;
  // Draws a face-down card face up, as the away team panel does (#964): the row of the attempting
  // personnel (#1165) shows the away team, which is stored face down, to its owner.
  showFace?: boolean;
  // A draggable card inside an area that scrolls (#1205) takes `touch-action: pan-y`, as a card of a
  // scrolling card list panel does (#788), so a touch pan scrolls the area. The area carries
  // `PANEL_SCROLLS_ATTRIBUTE`, so a sideways first move still drags.
  panY?: boolean;
  // The range a ship on the table has left this turn (#1636), `TableCardImage`'s.
  rangeLeft?: RangeLeft | null;
}) {
  const { card, face } = instance;
  const isFaceDown = face === 'down' && !showFace;
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: draggableId ?? instance.id,
    disabled: !draggable,
  });
  const holdListeners = useCardHold(instance.id, listeners);
  const transforms = [
    transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : '',
    turnedScale !== undefined ? `rotate(90deg) scale(${turnedScale})` : '',
  ].filter(Boolean);

  return (
    <button
      ref={setNodeRef}
      type="button"
      data-card-id={instance.id}
      onClick={onClick}
      {...attributes}
      {...(holdable ? holdListeners : listeners)}
      className={`flex flex-col items-center focus:outline-hidden ${draggable ? (panY ? 'touch-pan-y' : 'touch-none') : 'touch-manipulation'} ${
        turnable ? 'motion-safe:transition-transform motion-reduce:transition-none' : ''
      }`}
      style={{
        ...NO_CALLOUT_STYLE,
        width,
        transform: transforms.length > 0 ? transforms.join(' ') : undefined,
        opacity: isDragging ? 0.5 : 1,
      }}
      aria-label={isFaceDown ? 'Face-down card' : `${cardDisplayName(card)}${completed ? ', completed' : ''}`}
    >
      <TableCardImage
        instance={instance}
        width={width}
        height={uncropped ? fullCardHeight(width) : artHeight}
        uncropped={uncropped}
        completed={completed}
        showFace={showFace}
        rangeLeft={rangeLeft}
      />
    </button>
  );
}

// The image of a table card, cropped to its art or whole, with the card border. `TableCard` draws
// it inside its `<button>`, and the strips of the cards placed on a mission (#1099, `MissionRow.tsx`)
// draw it alone, so they crop the same way with no `data-card-id` of their own.
export function TableCardImage({
  instance,
  width,
  height,
  uncropped = false,
  completed = false,
  className = 'rounded-md',
  showFace = false,
  rangeLeft,
}: {
  instance: CardInstance;
  width: number;
  height: number;
  uncropped?: boolean;
  completed?: boolean;
  className?: string;
  showFace?: boolean;
  // The range a ship on the table has left this turn (#1636), drawn over its Range.
  rangeLeft?: RangeLeft | null;
}) {
  const { card, face } = instance;
  const isFaceDown = face === 'down' && !showFace;
  // The attributes on the table that differ from the printed ones (#1666).
  const onTable = useRangeUsed().attributes?.[instance.id];
  const rangeShown = uncropped && !isFaceDown && hasShipOverlay(card) ? shipRangeShown(card, rangeLeft, onTable) : null;
  // #3097: the patches of a whole card repaint the scan in colour, so they take the image's stopped and
  // completed look.
  const patchClassName = `${instance.stopped || instance.removedFromGame ? STOPPED_IMAGE_CLASSNAME : ''} ${completed ? COMPLETED_IMAGE_CLASSNAME : ''}`;
  return (
    <div className="relative w-full" style={{ height }}>
      <div className={`table-card-art relative w-full h-full overflow-hidden bg-black/20 ${className}`}>
        <CardImage
          row={isFaceDown ? null : card}
          draggable={false}
          src={isFaceDown ? '/cardimages/cardback.jpg' : faceUpImageSrc(instance)}
          alt={isFaceDown ? 'Face-down card' : cardDisplayName(card)}
          className={`w-full h-full ${uncropped ? 'object-contain' : 'object-cover object-top'} ${instance.stopped || instance.removedFromGame ? STOPPED_IMAGE_CLASSNAME : ''} ${completed ? COMPLETED_IMAGE_CLASSNAME : ''}`}
          style={{ ...NO_CALLOUT_STYLE, ...cardBorderStyle(width) }}
        />
        {!uncropped && <CropBottomBorder cardWidth={width} />}
        {/* #1176: a cropped personnel draws the icons and the attributes the crop cuts off. It sits
            in the clipped box, so its band, on the bottom of the crop (#1236), keeps to the crop's
            rounded corners. */}
        {!uncropped && !isFaceDown && hasPersonnelOverlay(card) && (
          <PersonnelOverlay
            card={inPlayRowOf(instance)}
            width={width}
            cropHeight={height}
            border={cardBorderWidth(width)}
            className={`${instance.stopped || instance.removedFromGame ? STOPPED_OVERLAY_CLASSNAME : ''} ${completed ? COMPLETED_IMAGE_CLASSNAME : ''}`}
            onTable={onTable}
          />
        )}
        {/* #1336: a cropped ship draws the range, weapons and shields the crop cuts off. */}
        {!uncropped && !isFaceDown && hasShipOverlay(card) && (
          <ShipOverlay
            card={card}
            width={width}
            cropHeight={height}
            border={cardBorderWidth(width)}
            className={`${instance.stopped || instance.removedFromGame ? STOPPED_OVERLAY_CLASSNAME : ''} ${completed ? COMPLETED_IMAGE_CLASSNAME : ''}`}
            rangeLeft={rangeLeft}
            onTable={onTable}
          />
        )}
        {/* #1636: the whole card has no band, so the range left sits over its printed Range box, and
            so does a Range that card text changes (#1666). */}
        {rangeShown && (
          <ShipRangeLeftBox
            imageSrc={faceUpImageSrc(instance)}
            width={width}
            height={height}
            range={rangeShown}
            className={patchClassName}
          />
        )}
        {/* #1676: so do the other attributes card text changes. */}
        {uncropped && !isFaceDown && (
          <WholeCardAttributeBoxes
            card={card}
            imageSrc={faceUpImageSrc(instance)}
            width={width}
            height={height}
            onTable={onTable}
            className={patchClassName}
          />
        )}
        {instance.removedFromGame && <RemovedFromGameLabel />}
        {!isFaceDown && <KeptAffiliationLabel affiliation={instance.keptAffiliation} />}
      </div>
    </div>
  );
}
