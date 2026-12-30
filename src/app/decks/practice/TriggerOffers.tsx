// The trigger offers of the table (#1904, part 2 of #1867). Since #3137 they show as a quiet stack of card images at
// the right edge, directly above the dilemma pile (`dilemma-pile-group`, measured, so the stack follows the table's
// scale): the front offer's card, whole, with an amber border, the edges of the others behind it, and a count badge.
// The stack keeps one size for any number of offers (`STACK_WIDTH`), so the cost of a play (#3139) can sit to its
// left. It fades in once, and a screen reader hears the names of the cards. A hold previews the front card.
//
// A tap opens the offers: each card at a readable size, side by side, with its trigger text, Use and Skip; the player
// takes them in any order, and the table never forces one. A tap outside, the close button and Escape close it; that
// skips nothing. A set of offers with a mandatory response opens by itself, marked as mandatory, since the game
// waits for an answer. The offers are derived from the log (`pendingTriggersOf`), so an undo and a reload agree.
//
// Since #2006 the offers are those of the response window (`responseWindow.ts`): the mandatory responses first, then
// the optional ones, with Pass, which skips them all at once. A line counts the offers that wait for a later stage.
// While a play is pending (#2057, `TableState.heldPlay`), a line names its cards: they are being played, and enter
// play on Skip or Pass. Both lines show in the open view.
//
// An offer with no card of the player's (a rule row, a row of the bot's deck) shows a plain tile with the name of
// the card that made it (`offerCardOf`).

import React, { useLayoutEffect, useState } from 'react';
import { LAYER_TRIGGER_OFFERS } from '../../../lib/layers';
// The registry first: `./triggers` entered first meets a cycle of its imports.
import { responseOfRow } from '../../../lib/triggers';
import { offerCardOf, offerSkippable, type TriggerOffer } from './triggers';
import { useEscapeLayer } from '../../../hooks/useEscapeLayer';
import { SAFE_INSET_CSS } from '../../../hooks/useSafeAreaInsets';
import IconText from '../../../components/IconText';
import Button from '../../../components/Button';
import CardImage from '../../../components/CardImage';
import CountBadge from './CountBadge';
import { cardImageUrl } from '../../../lib/cardImageUrl';
import { NO_CALLOUT_STYLE, useCardHold } from './useCardHold';
import type { CardInstance } from './tableReducer';

const offerKey = (o: TriggerOffer): string =>
  `${o.target.entry}:${o.target.source}:${o.target.row}:${o.target.event}${o.target.rule ? ':rule' : ''}`;

const isMandatory = (o: TriggerOffer): boolean => responseOfRow(o.row).mandatory;

// The closed stack: the front image, and up to two edges behind it, `EDGE` apart.
const FRONT_WIDTH = 44; // px
const FRONT_HEIGHT = 62; // px
const EDGE = 4; // px
export const STACK_WIDTH = FRONT_WIDTH + 2 * EDGE; // px
// The size of a card in the open view.
const OPEN_WIDTH = 88; // px
const OPEN_HEIGHT = 123; // px
// The width of an offer in the open view: room for the whole trigger text, which is the reason to open it.
const OFFER_WIDTH = 176; // px
// The gap between the stack and the top of the dilemma pile group.
const STACK_GAP = 6; // px

type Anchor = { right: number; bottom: number };

// The right and the bottom of the stack, from the rendered dilemma pile group, or null with no group (a test).
// Measured on each render, on a resize of the window, and on a resize of the group or of any element around it: a
// ResizeObserver reports no move, and the group moves with its size unchanged when the page around it settles, as when
// a saved attempt loads (`?fixture=bot-responses`).
function useAnchorAbovePile(shown: boolean): Anchor | null {
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  useLayoutEffect(() => {
    const group = shown ? document.querySelector<HTMLElement>('[data-testid="dilemma-pile-group"]') : null;
    if (!group) return;
    const measure = () => {
      const rect = group.getBoundingClientRect();
      const next = {
        right: Math.max(0, Math.round(window.innerWidth - rect.right)),
        bottom: Math.round(window.innerHeight - rect.top + STACK_GAP),
      };
      setAnchor((prev) => (prev && prev.right === next.right && prev.bottom === next.bottom ? prev : next));
    };
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    for (let element: HTMLElement | null = group; element; element = element.parentElement) observer?.observe(element);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  });
  return anchor;
}

// The image of an offer's card, or a plain tile with its name. A card of the player's previews on a hold.
function OfferImage({ offer, width, height }: { offer: TriggerOffer; width: number; height: number }) {
  if (offer.source) return <HeldCardImage instance={offer.source} width={width} height={height} />;
  return (
    <span
      data-testid="trigger-offer-tile"
      className="flex items-center justify-center overflow-hidden rounded-md bg-bg-raised p-1 text-center text-[9px] font-semibold leading-3 text-text-primary"
      style={{ width, height }}
    >
      {offerCardOf(offer)}
    </span>
  );
}

function HeldCardImage({ instance, width, height }: { instance: CardInstance; width: number; height: number }) {
  const hold = useCardHold(instance.id);
  return (
    <span {...hold} className="block" style={NO_CALLOUT_STYLE}>
      <CardImage
        row={instance.card}
        draggable={false}
        src={cardImageUrl(instance.card)}
        width={width}
        height={height}
        alt={instance.card.name}
        className="rounded-md"
        style={{ ...NO_CALLOUT_STYLE, width, height }}
      />
    </span>
  );
}

export function TriggerOffers({
  offers,
  hidden,
  escapeActive,
  waiting = 0,
  playing = [],
  passable = false,
  onUse,
  onSkip,
  onPass,
}: {
  offers: TriggerOffer[];
  // The offers that wait for a later stage of the window.
  waiting?: number;
  // The names of the cards of the pending play.
  playing?: string[];
  // Whether Pass shows: every offer of the stage is optional.
  passable?: boolean;
  onPass?: () => void;
  // During a drag: mounted, with no visibility and no pointer events, so a drop on the pile below lands.
  hidden: boolean;
  escapeActive: boolean;
  onUse: (offer: TriggerOffer) => void;
  onSkip: (offer: TriggerOffer) => void;
}) {
  const mandatory = offers.some(isMandatory);
  const [open, setOpen] = useState(mandatory);
  // A new set of offers closes the view again, or opens it when the game waits for a mandatory response.
  const key = offers.map(offerKey).join('|');
  const [prevKey, setPrevKey] = useState(key);
  if (key !== prevKey) {
    setPrevKey(key);
    setOpen(mandatory);
  }
  useEscapeLayer(
    () => {
      if (!hidden) setOpen(false);
    },
    escapeActive && offers.length > 0 && open,
  );
  const anchor = useAnchorAbovePile(offers.length > 0);
  if (!offers.length) return null;
  const right = anchor ? `${anchor.right}px` : `calc(0.5rem + ${SAFE_INSET_CSS.right})`;
  const bottom = anchor ? `${anchor.bottom}px` : '30%';
  const hiddenStyle: React.CSSProperties = {
    visibility: hidden ? 'hidden' : 'visible',
    pointerEvents: hidden ? 'none' : undefined,
  };
  const names = [...new Set(offers.map(offerCardOf))];
  const front = offers[0];
  const edges = Math.min(offers.length - 1, 2);
  return (
    <>
      <div
        data-testid="trigger-offers-stack"
        className={`fixed ${LAYER_TRIGGER_OFFERS} animate-fade-in`}
        style={{ right, bottom, width: STACK_WIDTH, height: FRONT_HEIGHT + edges * EDGE, ...hiddenStyle }}
      >
        <p role="status" aria-live="polite" className="sr-only">
          {offers.length === 1 ? 'Ability available' : `${offers.length} abilities available`}: {names.join(', ')}
        </p>
        {Array.from({ length: edges }, (_, i) => (
          <span
            key={i}
            aria-hidden
            className="absolute rounded-md border border-amber-400/60 bg-bg-secondary"
            style={{
              width: FRONT_WIDTH,
              height: FRONT_HEIGHT,
              right: 0,
              top: 0,
              transform: `translate(-${(edges - i) * EDGE}px, ${(edges - i) * EDGE}px)`,
            }}
          />
        ))}
        <button
          type="button"
          data-testid="trigger-offers-open"
          data-trigger-title={front.row.title}
          aria-label={`Show ${offers.length === 1 ? 'the ability' : `${offers.length} abilities`}: ${names.join(', ')}`}
          aria-expanded={open}
          className="absolute right-0 top-0 block rounded-md border-2 border-amber-400 shadow-lg focus:outline-hidden"
          style={{ width: FRONT_WIDTH + 4, height: FRONT_HEIGHT + 4, margin: -2 }}
          onClick={() => setOpen(true)}
        >
          <OfferImage offer={front} width={FRONT_WIDTH} height={FRONT_HEIGHT} />
          {offers.length > 1 && (
            <span data-testid="trigger-offers-count">
              <CountBadge count={offers.length} />
            </span>
          )}
        </button>
      </div>
      {open && (
        <>
          {/* A tap outside closes the view; it skips nothing. */}
          <div
            data-testid="trigger-offers-backdrop"
            className={`fixed inset-0 ${LAYER_TRIGGER_OFFERS} bg-black/30`}
            style={hiddenStyle}
            onClick={() => setOpen(false)}
          />
          <div
            role="dialog"
            aria-label={mandatory ? 'Mandatory response' : 'Abilities'}
            data-testid="trigger-offers"
            data-mandatory={mandatory || undefined}
            className={`fixed ${LAYER_TRIGGER_OFFERS} flex flex-col gap-1 rounded-md border border-amber-400/40 bg-bg-secondary/95 p-2 shadow-lg animate-fade-in`}
            style={{
              right,
              bottom: `calc(0.5rem + ${SAFE_INSET_CSS.bottom})`,
              maxWidth: `calc(100vw - 1rem - ${SAFE_INSET_CSS.left} - ${SAFE_INSET_CSS.right})`,
              maxHeight: `calc(100dvh - 1rem - ${SAFE_INSET_CSS.top} - ${SAFE_INSET_CSS.bottom})`,
              ...hiddenStyle,
            }}
          >
            <div className="flex items-center gap-2">
              <p className="flex-1 truncate text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                {mandatory ? <span data-testid="trigger-offers-mandatory">Mandatory response</span> : 'Available'}
              </p>
              <Button variant="icon" size="sm" data-testid="trigger-offers-close" aria-label="Close" onClick={() => setOpen(false)}>
                ×
              </Button>
            </div>
            {playing.length > 0 && (
              <p data-testid="trigger-offers-playing" className="truncate px-1 text-[10px] font-semibold text-amber-300">
                Playing {playing.join(', ')}
              </p>
            )}
            <div className="flex min-h-0 gap-2 overflow-auto">
              {offers.map((offer) => (
                <div
                  key={offerKey(offer)}
                  data-testid="trigger-offer"
                  data-trigger-title={offer.row.title}
                  className="flex shrink-0 flex-col gap-1"
                  style={{ width: OFFER_WIDTH }}
                >
                  <div className="self-center">
                    <OfferImage offer={offer} width={OPEN_WIDTH} height={OPEN_HEIGHT} />
                  </div>
                  <p data-testid="trigger-offer-name" className="truncate text-xs font-semibold text-text-primary">
                    {offer.name}
                  </p>
                  <p data-testid="trigger-offer-text" className="text-[10px] leading-3 text-text-secondary">
                    <IconText text={offer.row.text} />
                  </p>
                  <div className="mt-auto flex gap-1">
                    <Button
                      variant="primary"
                      data-testid="trigger-offer-use"
                      className="h-7 flex-1 px-2 text-xs"
                      onClick={() => onUse(offer)}
                    >
                      Use
                    </Button>
                    {/* A mandatory clause of the end of the turn has no Skip (#2189, `offerSkippable`). */}
                    {offerSkippable(offer) && (
                      <Button
                        variant="secondary"
                        size="sm"
                        data-testid="trigger-offer-skip"
                        className="h-7 flex-1"
                        onClick={() => onSkip(offer)}
                      >
                        Skip
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {(waiting > 0 || (passable && onPass)) && (
              <div className="flex items-center justify-end gap-2 px-1">
                {waiting > 0 && (
                  <p data-testid="trigger-offers-waiting" className="flex-1 text-[10px] text-text-secondary">
                    {waiting === 1 ? '1 more response after these' : `${waiting} more responses after these`}
                  </p>
                )}
                {passable && onPass && (
                  <Button variant="secondary" size="sm" data-testid="trigger-offers-pass" className="h-7 shrink-0" onClick={onPass}>
                    Pass
                  </Button>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}
