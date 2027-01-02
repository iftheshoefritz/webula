// The trigger offers of the table (#1904, part 2 of #1867). Since #3137 they show as a quiet stack of card images at
// the right edge, directly above the dilemma pile (`dilemma-pile-group`, measured, so the stack follows the table's
// scale): the front offer's card, whole, with an amber border, the edges of the others behind it, and a count badge.
// The stack keeps one size for any number of offers (`STACK_WIDTH`), so the cost of a play (#3139) can sit to its
// left. It fades in once, and a screen reader hears the names of the cards. A hold previews the front card.
//
// A tap opens the offers: each card image, large, side by side, with Use and Skip; the player takes them in any order,
// and the table never forces one. No card name and no trigger text (#3258): the card image shows them, a hold previews
// it, and a screen reader hears them as the label of the offer. Where two offers come from one card, each shows a number
// on its image, the only text that tells them apart. A tap outside, the close button and Escape close it; that
// skips nothing. A set of offers with a mandatory response opens by itself, marked as mandatory, since the game waits
// for an answer. The open view is the shared `Popover` (#3155), which dims the table only for that mandatory response.
// The offers are derived from the log (`pendingTriggersOf`), so an undo and a reload agree.
//
// Since #2006 the offers are those of the response window (`responseWindow.ts`): the mandatory responses first, then
// the optional ones, with Pass, which skips them all at once: every offer, the start-of-turn ones too (#3279), whose
// cards in sight also carry the ability mark (`triggerMarks.ts`). A line counts the offers that wait for a later stage.
// While a play is pending (#2057, `TableState.heldPlay`), a line names its cards: they are being played, and enter
// play on Skip or Pass. Both lines show in the open view.
//
// An offer with no card of the player's (a rule row, a row of the bot's deck) shows a plain tile with the name of
// the card that made it (`offerCardOf`).

import React, { useState } from 'react';
import { LAYER_TRIGGER_OFFERS } from '../../../lib/layers';
// The registry first: `./triggers` entered first meets a cycle of its imports.
import { responseOfRow } from '../../../lib/triggers';
import { offerCardOf, offerSkippable, type TriggerOffer } from './triggers';
import { STACK_WIDTH, useAnchorAbovePile } from './useAnchorAbovePile';
import { SAFE_INSET_CSS } from '../../../hooks/useSafeAreaInsets';
import Button from '../../../components/Button';
import Popover from '../../../components/Popover';
import CardImage from '../../../components/CardImage';
import ChoiceOption from '../../../components/ChoiceOption';
import CountBadge from './CountBadge';
import { cardImageUrl } from '../../../lib/cardImageUrl';
import { cardDisplayName } from '../../../lib/cardCount';
import { NO_CALLOUT_STYLE, useCardHold } from './useCardHold';
import type { CardInstance } from './tableReducer';
import { eventAddressKey } from './game/record/entries';

const offerKey = (o: TriggerOffer): string =>
  `${o.target.entry}:${o.target.source}:${o.target.row}:${eventAddressKey(o.target.event)}${o.target.rule ? ':rule' : ''}`;

const isMandatory = (o: TriggerOffer): boolean => responseOfRow(o.row).mandatory;

// The closed stack: the front image, and up to two edges behind it, `EDGE` apart.
const EDGE = 4; // px
const FRONT_WIDTH = STACK_WIDTH - 2 * EDGE; // px
const FRONT_HEIGHT = 62; // px
// The size of a card in the open view (#3258): the space the name and the trigger text took goes to the image, about
// twice the 88×123 of before. It fits the minimum screen, 375 px high, with the title row, the "Playing" line, Use and
// Skip and the footer; a row of several offers scrolls sideways.
export const OPEN_WIDTH = 160; // px
export const OPEN_HEIGHT = 224; // px
// The image of an offer's card, or a plain tile with its name. A card of the player's previews on a hold.
function OfferImage({ offer, width, height }: { offer: TriggerOffer; width: number; height: number }) {
  if (offer.source) return <HeldCardImage instance={offer.source} width={width} height={height} />;
  return (
    <span
      data-testid="trigger-offer-tile"
      className="flex items-center justify-center overflow-hidden rounded-sm bg-bg-raised p-1 text-center text-4xs font-semibold leading-3 text-text-primary"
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
        className="rounded-sm"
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
  // The number of each offer whose card makes another offer too, and none for an offer of a card of its own.
  const cardOf = (o: TriggerOffer): string => o.source?.id ?? offerCardOf(o);
  const sharedCount = new Map<string, number>();
  const numberOf = offers.map((o) => {
    const card = cardOf(o);
    if (offers.filter((other) => cardOf(other) === card).length < 2) return undefined;
    const n = (sharedCount.get(card) ?? 0) + 1;
    sharedCount.set(card, n);
    return n;
  });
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
            className="absolute rounded-sm border border-amber-400/60 bg-bg-secondary"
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
          className="absolute right-0 top-0 block rounded-sm border-2 border-amber-400 shadow-lg focus:outline-hidden"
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
        // A tap outside closes the view; it skips nothing. Only a mandatory response dims the table (#3155).
        <Popover
          onClose={() => setOpen(false)}
          label={mandatory ? 'Mandatory response' : 'Abilities'}
          backdropLabel="Close the abilities"
          title={mandatory ? <span data-testid="trigger-offers-mandatory">Mandatory response</span> : 'Available'}
          titleClassName="min-w-0 flex-1 truncate text-3xs font-semibold uppercase tracking-[0.08em] text-amber-300"
          layer={LAYER_TRIGGER_OFFERS}
          right={right}
          bottom={`calc(0.5rem + ${SAFE_INSET_CSS.bottom})`}
          dim={mandatory}
          hidden={hidden}
          escapeActive={escapeActive}
          testId="trigger-offers"
          backdropTestId="trigger-offers-backdrop"
          data={{ mandatory: mandatory ? 'true' : undefined }}
          scroll={false}
          top={
            playing.length > 0 ? (
              <p data-testid="trigger-offers-playing" className="truncate px-1 text-3xs leading-[inherit] font-semibold text-amber-300">
                Playing {playing.join(', ')}
              </p>
            ) : undefined
          }
          footer={
            waiting > 0 || (passable && onPass) ? (
              <div className="flex items-center justify-end gap-2 px-1">
                {waiting > 0 && (
                  <p data-testid="trigger-offers-waiting" className="flex-1 text-3xs leading-[inherit] text-text-secondary">
                    {waiting === 1 ? '1 more response after these' : `${waiting} more responses after these`}
                  </p>
                )}
                {passable && onPass && (
                  <Button variant="secondary" size="sm" data-testid="trigger-offers-pass" className="h-7 shrink-0" onClick={onPass}>
                    Pass
                  </Button>
                )}
              </div>
            ) : undefined
          }
        >
          <div className="flex min-h-0 gap-2 overflow-auto">
            {offers.map((offer, i) => (
              <div
                key={offerKey(offer)}
                role="group"
                aria-label={`${offer.name}: ${offer.row.text}`}
                data-testid="trigger-offer"
                data-trigger-title={offer.row.title}
                className="flex shrink-0 flex-col gap-1"
                style={{ width: OPEN_WIDTH }}
              >
                <div className="relative">
                  <OfferImage offer={offer} width={OPEN_WIDTH} height={OPEN_HEIGHT} />
                  {numberOf[i] !== undefined && (
                    <span
                      data-testid="trigger-offer-number"
                      aria-hidden="true"
                      className="pointer-events-none absolute left-1 top-1 flex h-5 min-w-5 items-center justify-center rounded-full border border-amber-200 bg-amber-500 px-1 text-2xs font-bold leading-none text-black shadow-md"
                    >
                      {numberOf[i]}
                    </span>
                  )}
                </div>
                <div className="mt-auto flex gap-1">
                  <Button
                    variant="primary"
                    size="sm"
                    data-testid="trigger-offer-use"
                    aria-label={`Use ${offer.name}`}
                    className="h-7 flex-1"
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
                      aria-label={`Skip ${offer.name}`}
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
        </Popover>
      )}
    </>
  );
}

// The revealed dilemma's own reveal offer (#3309, `revealOfferOf`): Kobayashi Maru Scenario's "you may destroy any number
// of events in your core". It shows as the stack of the offers above, with the dilemma's image in front, and opens by
// itself, dimmed, since the Resolve waits on it. The events of the core are card images the player picks (`ChoiceOption`
// `image`), with no name and no text (#3258); Destroy sends the picked ones to the discard pile, and Skip destroys none.
export function RevealEventsOffer({
  dilemma,
  events,
  hidden,
  escapeActive,
  onDestroy,
}: {
  dilemma: CardInstance;
  events: CardInstance[];
  hidden: boolean;
  escapeActive: boolean;
  // The picked events' ids; none is the Skip.
  onDestroy: (ids: string[]) => void;
}) {
  const [open, setOpen] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const anchor = useAnchorAbovePile(true);
  const right = anchor ? `${anchor.right}px` : `calc(0.5rem + ${SAFE_INSET_CSS.right})`;
  const bottom = anchor ? `${anchor.bottom}px` : '30%';
  const hiddenStyle: React.CSSProperties = {
    visibility: hidden ? 'hidden' : 'visible',
    pointerEvents: hidden ? 'none' : undefined,
  };
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const kept = picked.filter((id) => events.some((c) => c.id === id));
  return (
    <>
      <div
        data-testid="reveal-offer-stack"
        className={`fixed ${LAYER_TRIGGER_OFFERS} animate-fade-in`}
        style={{ right, bottom, width: STACK_WIDTH, height: FRONT_HEIGHT, ...hiddenStyle }}
      >
        <button
          type="button"
          data-testid="reveal-offer-open"
          aria-label={`Show ${cardDisplayName(dilemma.card)}: destroy events`}
          aria-expanded={open}
          className="absolute right-0 top-0 block rounded-sm border-2 border-amber-400 shadow-lg focus:outline-hidden"
          style={{ width: FRONT_WIDTH + 4, height: FRONT_HEIGHT + 4, margin: -2 }}
          onClick={() => setOpen(true)}
        >
          <HeldCardImage instance={dilemma} width={FRONT_WIDTH} height={FRONT_HEIGHT} />
        </button>
      </div>
      {open && (
        <Popover
          onClose={() => setOpen(false)}
          label={`${cardDisplayName(dilemma.card)}: destroy events`}
          backdropLabel="Close the events"
          title="Destroy events"
          titleClassName="min-w-0 flex-1 truncate text-3xs font-semibold uppercase tracking-[0.08em] text-amber-300"
          layer={LAYER_TRIGGER_OFFERS}
          right={right}
          bottom={`calc(0.5rem + ${SAFE_INSET_CSS.bottom})`}
          dim
          hidden={hidden}
          escapeActive={escapeActive}
          testId="reveal-offer"
          backdropTestId="reveal-offer-backdrop"
          scroll={false}
          footer={
            <div className="flex items-center justify-end gap-2 px-1">
              <Button variant="secondary" size="sm" data-testid="reveal-offer-skip" className="h-7 shrink-0" onClick={() => onDestroy([])}>
                Skip
              </Button>
              <Button
                variant="danger"
                size="sm"
                data-testid="reveal-offer-destroy"
                className="h-7 shrink-0"
                disabled={!kept.length}
                onClick={() => onDestroy(kept)}
              >
                Destroy
              </Button>
            </div>
          }
        >
          <div className="flex min-h-0 gap-2 overflow-auto">
            {events.map((event) => (
              <ChoiceOption
                key={event.id}
                variant="image"
                selected={kept.includes(event.id)}
                data-testid="reveal-offer-event"
                data-card-id={event.id}
                aria-label={cardDisplayName(event.card)}
                onClick={() => toggle(event.id)}
              >
                <HeldCardImage instance={event} width={OPEN_WIDTH} height={OPEN_HEIGHT} />
              </ChoiceOption>
            ))}
          </div>
        </Popover>
      )}
    </>
  );
}
