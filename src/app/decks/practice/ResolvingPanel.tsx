// The resolving event (#1728): the modal panel that shows the top card of `TableState.resolving` while its
// text resolves, and the small card it collapses to under the eye button or Escape.
//
// The panel shows the event as a whole card, with Resolved → Discard, Cancel and the eye button, and first of
// them Resolved → Remove from game for an event whose text removes it from the game (#1730). Its card,
// and the small card, drag out under `panelDraggableId` like a card list panel's, so the page's drag
// handlers find the card in `resolving` and the drop lands wherever any drop of it lands. The panel is no
// drop target. It follows the card list panel's `hidden` convention: during a drag it stays mounted, with
// no visibility and no pointer events, so every target on the table can be reached.
//
// The zone is a list (#2594): the panel and the small card show its top card, the latest in, and with more than one
// card in the zone the top card carries the zone's count (`count`), a `CountBadge`; there is no fanned stack.
//
// Its subject is the card whose play text is resolving: the top card of `TableState.resolving`, or else the
// personnel or ship whose "when you play" effect is pending (#1800, `pendingPlayEffectOf`). A played card
// stands on the table, so its card here previews on a hold and does not drag, and the panel shows the effect's
// text, its condition, and Done and Skip in place of Resolved → Discard, Remove from game and Cancel.
//
// The backdrop and the panel sit below the charge chip (`LAYER_RESOLVING_PANEL`), so the chip of the
// play and its choices stay reachable, and below the game menu splash, which covers them.
//
// With "Choose cards in a carousel" on (`carouselOn`, #2382 of #2363), a step that picks cards of a pile or examined
// cards (`picksPileInCarousel`: `fromDiscard`, `downloadCards`, `searchDilemmaPile`, the take of `examineTake`) opens
// the choice mode of `PileCarousel` over the panel (`StepCarousel`, as the personnel steps of #2381 do). The picks are the step's own state, the
// same the panel's list toggles, and the carousel's Confirm calls the step's own callback with them, as the panel's
// button does. A step whose pick has a second part (the ship of a `downloadCards` with more than one ship, the
// bottom order of `examineTake` with two cards or more left, the deck's cards of Observation Drone's exchange) takes
// it after the carousel's Confirm: the ship and the order in the panel, the deck in a second carousel. Close, the
// backdrop and Escape go back to the panel with the picks kept, where "Choose in the carousel" opens it again; a
// "may" step keeps its Skip there. With the setting off, the panel is as it was.
// The steps that pick cards in play (#2383: `destroyEvent`, `removeDilemma`, `removeDamage`) open in the same way,
// each card labelled with its place ("in your core", "on <mission>", "on <ship>"), and Confirm calls the step's own
// callback with the one card picked. With nothing in play to pick, the panel's Done or Continue stays.

import { affiliationLabel } from './keptAffiliation';
import { AFFILIATION_ICONS } from '../../../lib/playPlaces/words';
import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useDraggable } from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import { LAYER_RESOLVE_PROMPT, LAYER_RESOLVING_MINI, LAYER_RESOLVING_PANEL } from '../../../lib/layers';
import { cardDisplayName } from '../../../lib/cardCount';
import { cardImageUrl } from '../../../lib/cardImageUrl';
import CardImage from '../../../components/CardImage';
import { panelDraggableId } from './panelDragId';
import { CardInstance } from './tableReducer';
import { CARD_IMAGE_HEIGHT, CARD_IMAGE_WIDTH } from './viewerCardSize';
import { NO_CALLOUT_STYLE, useCardHold } from './useCardHold';
import { useEscapeLayer } from '../../../hooks/useEscapeLayer';
import { PREVIEW_MAX_HEIGHT } from './previewSize';
import { SAFE_INSET_CSS, safeAreaMargins } from '../../../hooks/useSafeAreaInsets';
import { PANEL_SURFACE_CLASSNAME } from './CardListPanel';
import { LandedRing, useLandedNonce } from './LandedZoneContext';
import { PersonnelCandidate, PersonnelCandidateGroup } from './personnelChoice';
import { printedCost } from '../../../lib/playCost';
import { DownloadOption } from './DownloadChoicePanel';
import PileCarousel, { type CarouselChoice } from './PileCarousel';

import { PersonnelChoiceCarousel } from './PersonnelChoicePanel';
import CountBadge from './CountBadge';
import ViewTableButton from './ViewTableButton';
import IconText from '../../../components/IconText';
import { MeasuredAttributePatches } from './CalculatedAttributePatches';

// The choice mode of the carousel for a step of the panel (#2382), portalled to the body: the panel's own layer is a
// stacking context below the carousel's, and the panel hides while it shows.
function StepChoiceCarousel({
  carousel,
  cards,
  picks,
  onPicks,
  choice,
}: {
  carousel: StepCarousel;
  cards: CardInstance[];
  picks: string[];
  onPicks: (ids: string[]) => void;
  choice: CarouselChoice;
}) {
  return carouselPortal(
    <PileCarousel
      pile="resolveChoice"
      cards={cards}
      selectedIds={picks}
      onToggleSelect={() => {}}
      onSelectIds={onPicks}
      onClose={() => carousel.setOpen(false)}
      hidden={carousel.hidden}
      escapeActive={carousel.escapeActive}
      choice={{ closeHint: 'Close goes back to the panel and keeps the picks.', ...choice }}
    />,
  );
}

// The line under a card of a pile in the carousel: its printed cost, as the panel's list shows it.
const costLabel = (instance: CardInstance) => `cost ${printedCost(instance.card)}`;

// The height of the panel's card: the native height of the image at most, and what the screen leaves
// once the panel's padding and the insets are off, so the card and its buttons fit 667×375.
const PANEL_CARD_HEIGHT = `min(${PREVIEW_MAX_HEIGHT}px, calc(100dvh - 48px - ${SAFE_INSET_CSS.top} - ${SAFE_INSET_CSS.bottom}))`;
// While a step of the resolve model shows (#1739), the card gives up width to the step's list: at most
// 26% of the screen's width.
const STEP_CARD_HEIGHT = `min(${PANEL_CARD_HEIGHT}, calc(26vw * ${CARD_IMAGE_HEIGHT} / ${CARD_IMAGE_WIDTH}))`;
// The width of a card of the step's hand row.
const STEP_THUMB_WIDTH = 52; // px

// The chip of a step's choice: a cost option, a skill, an affiliation or a title to name. It has the corners
// and the height of the panel's secondary buttons and of the search input, not a pill's (#2362). Every chip
// picker of the panel uses it, so the choices look the same.
export function choiceChipClassName(chosen: boolean): string {
  return `min-h-11 rounded border px-2 text-sm ${chosen ? 'border-accent bg-accent text-white' : 'border-white/10 text-text-primary'}`;
}

/**
 * A step of the resolving event's resolve model (#1739), which the page derives from the log
 * (`resolveStageOf`). `'draw'`: the free draw, of the printed cost of a personnel of `groups`, or of the
 * model's `fixed` number with no choice. `'bottom'`: `count` cards of `hand` to the bottom of the draw deck.
 * `'discardDraw'` (#1745): one card of `hand` discarded to draw `draw` cards free. `'download'` (#1746): a
 * personnel of `groups` whose copy (`available`) the draw deck holds, downloaded.
 */
export type ResolveStep =
  // `may` (#2365): the definition's draw step is a "may", so the choice of a personnel is optional, and `onDraw` with
  // no personnel draws nothing.
  // `upTo` (#2916, Jadzia Dax): any number from 0 to the chosen personnel's cost, no more than the `deck` holds.
  | {
      step: 'draw';
      groups: PersonnelCandidateGroup[];
      fixed?: number;
      may?: true;
      upTo?: true;
      deck?: number;
      onDraw: (personnelId?: string, count?: number) => void;
    }
  | { step: 'bottom'; count: number; hand: CardInstance[]; onPlace: (ids: string[]) => void }
  | {
      step: 'discardDraw';
      draw: number;
      // The cards of the hand the discard may take; `handHeld` when the hand holds a card, one of these or not (#2872).
      hand: CardInstance[];
      handHeld?: true;
      onDiscardDraw: (id: string) => void;
    }
  | { step: 'download'; groups: PersonnelCandidateGroup[]; available: (id: string) => boolean; onDownload: (personnelId: string) => void }
  | {
      step: 'exchange';
      hand: CardInstance[];
      groups: PersonnelCandidateGroup[];
      onExchange: (handId: string, tableId: string) => void;
      /**
       * The Crossing (#1826): the two personnel must share an affiliation (`exchangeMatches`), and the replaced one
       * goes to the discard pile. Absent, an exchange of `affiliation` on both sides.
       */
      replace?: { matches: (handId: string, tableId: string) => boolean };
      // #2658: the affiliation both sides must have, lowercased ("vidiian"), which the prompt names; `toDiscard`, the
      // replaced personnel goes to the discard pile (Alternate Identity), not to the hand (Vidiian Organ Bank).
      affiliation?: string;
      toDiscard?: true;
      // #2463: the hand side, picked on the prompt; the panel starts from it, with no row of the hand.
      handPick?: string;
    }
  // The "may draw up to N" step of a played card (#1800): a stepper from 0 to `max`, at most what the deck holds.
  | { step: 'drawUpTo'; max: number; deck: number; onDraw: (count: number) => void }
  // The "discard N cards from hand" step of a played card (#1800): `count` cards of `hand`.
  | { step: 'discardFromHand'; count: number; hand: CardInstance[]; onDiscard: (ids: string[]) => void }
  // The score of a played card (#1812): `points` to the score.
  | { step: 'score'; points: number; onScore: () => void }
  // "take up to four cards from your discard pile and shuffle them into your deck" (#2015): 0 to `max` of `cards`.
  // With `deck` (#2282, Observation Drone), as many cards of the draw deck go to the discard pile: an exchange.
  | { step: 'fromDiscard'; max: number; cards: CardInstance[]; deck?: CardInstance[]; onTake: (ids: string[], deckIds?: string[]) => void }
  // A recorded choice (#1837, Renewal Scroll): one of the `skills` of the `card` the order placed on its card.
  // `prompt` (#2401): the words above the skills, for a gain of an attempt ability, whose skills are of no one card.
  | { step: 'chooseSkill'; card?: CardInstance; prompt?: string; skills: string[]; labels?: string[]; onChoose: (skill: string) => void }
  // A kept change of affiliation (#2025): the affiliations offered, lowercased, and the one the card is now, if any.
  // `prompt` (#2823): the words of a pick of any affiliation, for the card that becomes it.
  | { step: 'chooseAffiliation'; affiliations: string[]; current?: string; prompt?: string; onChoose: (affiliation?: string) => void }
  // "choose one: …" (#2018): one of the `options`, by its place, "draw three cards".
  | { step: 'chooseOne'; options: string[]; onChoose: (option: number) => void }
  // The result of combat (#2649): the mission, the `involved` personnel and the player's `total`, their Strength now;
  // `onResult` takes the opponent's total. With `engagement` (#2650): the involved ships and their Weapons, against the
  // opponent's Shields. `compare` (#2736): the total is the cost of the personnel, not their Strength. `prevent`: the
  // words of the opponent's prevent of a combat the player is about to win, which `onResult` takes as its second input.
  | {
      step: 'combatResult';
      engagement?: true;
      mission: string;
      involved: CardInstance[];
      total: number;
      compare?: 'cost';
      prevent?: string;
      onResult: (opponentTotal: number, opponentPrevents?: boolean) => void;
    }
  // A Damage card removed from a ship (#2019): one of the `cards` on the `ship` the order's card is aboard. With
  // no card, or no ship, a single Continue sends the empty pick.
  // `placeOf` (#2383): the line under a card in the carousel, the ship it is on.
  | {
      step: 'removeDamage';
      /** The words of the ships the player picks among (#2623, Emergency Repairs), not the ship the card is aboard. */
      shipText?: string;
      ships: CardInstance[];
      cards: CardInstance[];
      placeOf?: (id: string) => string | undefined;
      onRemove: (ids: string[]) => void;
    }
  // A recorded name (#2024): one of the `titles`, "a dilemma" or "a unique personnel you command (except a Hologram)".
  | { step: 'nameCard'; what: string; titles: string[]; onName: (title: string) => void }
  // Krim's take (#2026): one of the dilemma `titles`, and with more than one of the completed `missions` the one the
  // copies go beneath. With none, `onTake` gets no slot: no copy moves, and the pile is still shuffled. With `removeOne`
  // (#2513), no missions: the first copy is removed from the game.
  | {
      step: 'takeDilemmas';
      titles: string[];
      removeOne?: true;
      // My Patience Has Limits (#2620): the name is kept first, then the count of the copies revealed, and the removal of
      // none, one, or each for `losePoints` more points, offered only with points to lose.
      removeChosen?: {
        losePoints: number;
        canLosePoints: boolean;
        copiesOf: (name: string) => number;
        onRemove: (name: string, remove: 'none' | 'one' | 'each') => void;
      };
      missions: { index: number; mission: CardInstance }[];
      onTake: (name: string, missionIndex?: number) => void;
    }
  // Joachim's reveal (#2026): the `revealed` top cards of the bot's dilemma pile and the `removed` ones among them.
  // Field Studies' (#2548): `beneath`, the missions the revealed dilemmas may go beneath, each with the ones that could
  // be faced there; the rest stay on top of the pile, and no pile is shuffled.
  | {
      step: 'revealDilemmas';
      revealed: CardInstance[];
      removed: CardInstance[];
      // `which` (#2841): the words of the dilemmas that go beneath it, by cost; absent: those that could be faced there.
      beneath?: { atText: string; which?: string; missions: { index: number; mission: CardInstance; beneath: CardInstance[] }[] };
      // And Raise You's (#2645): no shuffle, the revealed dilemmas stay on top in the same order.
      inPlace?: true;
      onContinue: (missionIndex?: number) => void;
    }
  // The panel of the verb examine on a dilemma selector (#2307): the unchosen dilemmas (#2177, Cold Calculations), and a
  // button that ends it; with `stack`, the dilemma stack (#2187, Math is Just Another Language); with `top`, the
  // face-down top card an attempt ability examined (#2194), shown to the player alone and left face down on the stack.
  // With `pileTop`, the top of the bot's dilemma pile (#2604, Improved Scenery), left there in its order.
  | { step: 'examineDilemmas'; cards: CardInstance[]; stack?: true; top?: true; bottom?: true; pileTop?: true; onContinue: () => void }
  // "Destroy an event." (#2014): one of the `events` in play; with none, `onDestroy` gets no id and destroys nothing.
  // `placeOf` (#2383): the line under a card in the carousel, "in your core" or the mission card it is on.
  | { step: 'destroyEvent'; events: CardInstance[]; placeOf?: (id: string) => string | undefined; onDestroy: (id?: string) => void }
  // A dilemma removed from the game (#2013, Borg Nanoprobes): one of the `cards`, the dilemmas with no card on them.
  | {
      step: 'removeDilemma';
      cards: CardInstance[];
      placeOf?: (id: string) => string | undefined;
      onRemove: (id: string) => void;
      /** The dilemma the selector names (#3053), "a Harbinger dilemma on a mission"; by default one with no cards on it. */
      what?: { task: string; none: string };
    }
  // "subtract up to three dilemmas from the number … and add that same number to the total cost" (#2152): a stepper
  // from 0 to `max`, at most the attempt's `draw`.
  | { step: 'drawToSpend'; max: number; draw: number; onApply: (count: number) => void }
  // A search of the dilemma pile (#2152): one of the `cards` to the top of the shuffled pile; with none, `onChoose`
  // gets no id and only shuffles.
  // `choosable` (#2664, Machinations): the ids of the dilemmas that may be chosen, every dilemma when absent; `toStack`:
  // the chosen one goes to the front of the dilemma stack.
  | { step: 'searchDilemmaPile'; cards: CardInstance[]; choosable?: string[]; toStack?: true; onChoose: (id?: string) => void }
  // A "may" change of the attempt's spend (#2152): the clause, and `blocked`, why it cannot apply, when it cannot.
  | { step: 'attemptChange'; text: string; action: string; blocked?: string; onApply: () => void }
  // "place that ship at your mission" (#2021): the `ship` the order's card left, and the mission `missions` it may go
  // to, by slot; with no ship or no mission, `onPlace` gets no slot and places nothing. With `beneath` (#2491, Playing
  // by the Rules), `ship` is the faced dilemma, placed beneath the mission, and `picked` the slot picked at first.
  | {
      step: 'placeShip';
      ship?: CardInstance;
      // Exceed Engine Output (#2559): the ships the player picks among, "your ship with your Engineer aboard", and the
      // missions each may go to; `ship` and `missions` are then those of the one candidate, if only one.
      ships?: CardInstance[];
      shipText?: string;
      missionsOf?: (shipId: string) => { index: number; mission: CardInstance }[];
      beneath?: true;
      // Ja'chuq (#2734): the words for `ship` while it is face down, the top card of the dilemma pile.
      cardText?: string;
      picked?: number;
      atText: string;
      missions: { index: number; mission: CardInstance }[];
      onPlace: (missionIndex?: number, shipId?: string) => void;
    }
  // An exchange with the top of the draw deck (#2023, Seven of Nine Efficient Analyst): one card of `hand` goes on
  // top of a draw deck of `deck` cards, and the top card to the hand. With an empty hand or deck, `onExchange` gets no
  // id and changes nothing.
  | { step: 'exchangeTop'; hand: CardInstance[]; deck: number; onExchange: (id?: string) => void }
  // The cost of an order (#1866), before the order is used: `count` of the `cards` it may take, "Discard a [Car]
  // ship from hand", and a button, `action` ("Discard"), that pays it and uses the order. With `upTo` (#2020, the
  // `unstop` step of an order), from 0 to `count` of them: "Unstop up to two stopped Bajoran Resistance personnel".
  // A part with options (#2016) adds `options`, the options the hand can pay, as chips: `count` and `cards` are then
  // those of the chosen one.
  | {
      step: 'orderCost';
      task: string;
      action: string;
      count: number;
      cards: CardInstance[];
      upTo?: true;
      options?: { text: string; chosen: boolean; onChoose: () => void }[];
      // Whether the pick may be paid, beyond its count (#2197, Fel Hands-on's two groups of one size).
      accepts?: (ids: string[]) => boolean;
      // Every card is taken, with no pick (#2402, "Unstop each of …"): the cards are shown chosen, and a tap changes nothing.
      each?: true;
      // The picks show their numbers, where the order matters (#2620, Lasting Peace).
      numbered?: true;
      // The chosen option takes no card to pick (#2504, the top of the draw deck): the button pays with none, unless
      // `accepts` refuses it (#2872, a deck too small for the cost).
      noPick?: true;
      onPay: (ids: string[]) => void;
    }
  // The examine of the top of the draw deck of a played card (#1809): the `examined` cards, of which the player
  // takes from `min` to `max` that pass `takes`, and orders the rest for the bottom of the draw deck, or with `toTop`
  // for the top (#2439), the first on top.
  | {
      step: 'examineTake';
      examined: CardInstance[];
      min: number;
      max: number;
      takes: (instance: CardInstance) => boolean;
      testText?: string;
      toTop?: true;
      // The rest is shuffled into the deck, in no order of the player's (#3089, Areel Shaw).
      shuffled?: true;
      // The cards are revealed, not examined (#2619, You Could Be Invaluable).
      reveal?: true;
      // The rest's places, one card each in the order (#2619, Cryptic Revelation): the bottom, removed from the game.
      restEach?: ('bottom' | 'removed')[];
      onApply: (take: string[], rest: string[]) => void;
    }
  // An examine that takes no card and puts the `examined` cards back (#2017): all on top in the player's order
  // (`'topOrdered'`), or each to the top or the bottom (`'topOrBottom'`). `top` starts with the very top card.
  | {
      step: 'examineReplace';
      examined: CardInstance[];
      rest: 'topOrdered' | 'topOrBottom';
      // The end of the dilemma pile examined instead of the top of the draw deck (#2567).
      dilemmaPile?: 'top' | 'bottom';
      // The bottom of the draw deck is examined too (#3089, Hikaru Sulu Senior Helmsman).
      andBottom?: true;
      onApply: (top: string[], bottom: string[]) => void;
    }
  // The download into hand of a played card (#1810): the `cards` of the draw deck that pass the model's test
  // (`testText`), of which the player downloads 1 to `max`.
  // A download to a place (#1811) adds `placeText`, where the card goes, and for a place aboard a ship the `ships`
  // the player picks from, the first picked at first; `onDownload` then gets the ship's id.
  | {
      step: 'downloadCards';
      cards: CardInstance[];
      max: number;
      testText: string;
      // Why no card may be taken when `max` is 0 (#2022, a count of completed missions with none completed).
      noneText?: string;
      placeText?: string;
      ships?: CardInstance[];
      onDownload: (ids: string[], shipId?: string) => void;
      // A download with steps after it that do not depend on it (#2403, Fajo's Menagerie's "then draw a card for each
      // …"): "Download none" runs those steps, where the panel's Skip would skip them too.
      onNone?: () => void;
      // Whether the cards picked together keep the download's rule (#2876, Fourth Neonatal Drone's total cost, Gint
      // Avaricious Author's different titles, Crom Open-minded's different species): a card that would break it cannot be picked.
      allows?: (cards: CardInstance[]) => boolean;
    };

/**
 * The played card of a pending "when you play" effect (#1800), the panel's other subject, and an order's, an ability's
 * or a trigger's. The panel shows no game text (#2660): the card beside it holds that, and a hold previews it. The
 * step's own prompt names the choice, as the attempt panel's does for a dilemma.
 */
export interface PlayedSubject {
  // "Condition met: …", or null for a model with no condition.
  condition: string | null;
  // Whether a step was taken already: Done then ends the effect, and before it Skip does.
  started: boolean;
  // Whether Done or Skip shows: not before a first step that is no "may" (#1808), while the hand holds a card.
  endable: boolean;
  // Whether the step is a "may", so the button before it reads Skip rather than Done.
  skippable: boolean;
  // The end button's label in place of Done or Skip (#2659): "Resolved" for an order of a card that stays in play.
  endLabel?: string;
  onEnd: () => void;
}

// The small card of the eye button, the size of a pile card at scale 1.
export const RESOLVING_MINI_WIDTH = 56; // px
const MINI_HEIGHT = Math.round((RESOLVING_MINI_WIDTH * CARD_IMAGE_HEIGHT) / CARD_IMAGE_WIDTH);

// The event's card, a drag source and a hold preview, with `data-card-id` inside a `data-zone` of
// `resolving` for `practice_drag.sh`. No `useDroppable`.
function ResolvingCard({
  instance,
  onTap,
  imageStyle,
  testId,
  count = 1,
}: {
  instance: CardInstance;
  onTap?: () => void;
  imageStyle: React.CSSProperties;
  testId: string;
  // The cards of the resolving zone (#2594); the badge shows only with more than one.
  count?: number;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: panelDraggableId(instance.id) });
  const holdListeners = useCardHold(instance.id, listeners);
  const name = cardDisplayName(instance.card);
  // A drop on the Play target (#1729) plays the landed cue here.
  const landedNonce = useLandedNonce('resolving');
  return (
    <div
      data-zone="resolving"
      data-testid={testId}
      data-landed={landedNonce !== null || undefined}
      className="relative shrink-0 rounded-md"
    >
      <button
        ref={setNodeRef}
        type="button"
        data-card-id={instance.id}
        onClick={onTap}
        {...attributes}
        {...holdListeners}
        className="block touch-none rounded-md focus:outline-hidden"
        style={{ ...NO_CALLOUT_STYLE, opacity: isDragging ? 0.5 : 1 }}
        aria-label={onTap ? `Show ${name}` : name}
      >
        <CardImage
          row={instance.card}
          draggable={false}
          src={cardImageUrl(instance.card)}
          width={CARD_IMAGE_WIDTH}
          height={CARD_IMAGE_HEIGHT}
          alt={name}
          className="rounded-md shadow-md"
          style={{ ...NO_CALLOUT_STYLE, ...imageStyle }}
        />
      </button>
      {count > 1 && <CountBadge count={count} />}
      <LandedRing nonce={landedNonce} />
    </div>
  );
}

// The played card of a "when you play" effect (#1800): it stands on the table, so here it previews on a hold
// and a tap, and never drags. No `data-card-id`: the table's card carries it.
function PlayedCard({
  instance,
  onTap,
  imageStyle,
  testId,
}: {
  instance: CardInstance;
  onTap?: () => void;
  imageStyle: React.CSSProperties;
  testId: string;
}) {
  const hold = useCardHold(instance.id);
  const name = cardDisplayName(instance.card);
  return (
    <button
      type="button"
      data-testid={testId}
      data-played-card={instance.id}
      onClick={onTap}
      {...hold}
      className="relative block shrink-0 rounded-md focus:outline-hidden"
      style={NO_CALLOUT_STYLE}
      aria-label={onTap ? `Show ${name}` : name}
    >
      <CardImage
        row={instance.card}
        draggable={false}
        src={cardImageUrl(instance.card)}
        width={CARD_IMAGE_WIDTH}
        height={CARD_IMAGE_HEIGHT}
        alt={name}
        className="rounded-md shadow-md"
        style={{ ...NO_CALLOUT_STYLE, ...imageStyle }}
      />
      {/* #3097: a personnel or a ship played onto the table is in play, so it shows its calculated
          attributes over the printed boxes, in the panel and in the mini card. */}
      <MeasuredAttributePatches
        instance={instance}
        imageSrc={cardImageUrl(instance.card)}
        className="absolute left-0 top-0"
        style={imageStyle}
      />
    </button>
  );
}

// A personnel of the draw step: a toggle with its name and printed cost, and a hold that previews it. The
// download step (#1746) shows `note` in place of the cost, and disables a personnel with no copy to download.
function PersonnelOption({
  candidate,
  selected,
  onSelect,
  note,
  disabled = false,
}: {
  candidate: PersonnelCandidate;
  selected: boolean;
  onSelect: () => void;
  note?: string;
  disabled?: boolean;
}) {
  const hold = useCardHold(candidate.id);
  const cost = printedCost(candidate.card.card);
  return (
    <button
      type="button"
      data-testid="resolve-personnel"
      data-card-choice={candidate.id}
      data-available={disabled ? 'false' : undefined}
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
      {...hold}
      style={NO_CALLOUT_STYLE}
      className={`flex min-h-9 items-center gap-2 rounded border px-2 text-left text-sm disabled:cursor-default disabled:opacity-50 ${
        selected ? 'border-blue-400 bg-blue-500/20 text-text-primary' : 'border-white/10 text-text-primary'
      }`}
    >
      <span className="min-w-0 flex-1 truncate">
        {candidate.name}
        {candidate.card.stopped ? <span className="text-text-muted"> (stopped)</span> : null}
      </span>
      <span className="shrink-0 text-xs text-text-muted">{note ?? `cost ${cost}`}</span>
    </button>
  );
}

// A card of a step's hand row: a toggle, its place in the chosen order as a badge (the bottom step's), and a
// hold that previews it. `badge` false shows the pick by its border alone (#1745).
function HandOption({
  instance,
  order,
  onToggle,
  pickedLabel,
  badge = true,
  testId = 'resolve-hand-card',
  disabled = false,
}: {
  instance: CardInstance;
  order: number | null;
  onToggle: () => void;
  pickedLabel?: string;
  badge?: boolean;
  testId?: string;
  disabled?: boolean;
}) {
  const hold = useCardHold(instance.id);
  const name = cardDisplayName(instance.card);
  return (
    <button
      type="button"
      data-testid={testId}
      data-card-choice={instance.id}
      data-available={disabled ? 'false' : undefined}
      disabled={disabled}
      aria-pressed={order !== null}
      aria-label={order !== null ? `${name}, ${pickedLabel ?? `${order + 1} of the cards to put on the bottom`}` : name}
      onClick={onToggle}
      {...hold}
      style={NO_CALLOUT_STYLE}
      className={`relative shrink-0 rounded-md border-2 disabled:cursor-default disabled:opacity-40 ${order !== null ? 'border-blue-400' : 'border-transparent'}`}
    >
      <CardImage
        row={instance.card}
        draggable={false}
        src={cardImageUrl(instance.card)}
        alt=""
        className="rounded"
        style={{
          ...NO_CALLOUT_STYLE,
          width: STEP_THUMB_WIDTH,
          height: Math.round((STEP_THUMB_WIDTH * CARD_IMAGE_HEIGHT) / CARD_IMAGE_WIDTH),
        }}
      />
      {order !== null && badge && (
        <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-blue-500 text-[11px] font-semibold text-white">
          {order + 1}
        </span>
      )}
    </button>
  );
}

/**
 * The carousel of a step's choice of personnel on the table (#2381, of #2363), while "Choose cards in a carousel" is
 * on: `draw` with no `fixed` count (Miracle Working), `download` (Second Edition) and the table side of `exchange`
 * (Vidiian Organ Bank, The Crossing). The panel owns whether it shows (`open`), so its own Escape layer steps aside
 * while the carousel is up. The carousel's Confirm calls the step's own callback, as the panel's button does; its
 * Cancel is the panel's; Close, the backdrop and Escape go back to the panel, whose list the carousel replaces with
 * the pick and a button that opens the carousel again, and which keeps Resolved → Discard and the eye button.
 */
export interface StepCarousel {
  open: boolean;
  setOpen: (open: boolean) => void;
  hidden: boolean;
  escapeActive: boolean;
  onCancel?: () => void;
  // The Skip of a "may" played card before its first step (#2365): the carousel's "Choose none" of a download (#2382).
  skip?: () => void;
}

// Whether a step chooses its personnel in the carousel when the setting is on (#2381), or its cards of a pile or
// examined cards (#2382, `picksPileInCarousel`).
export function choosesInCarousel(step: ResolveStep | undefined): boolean {
  if (!step) return false;
  return (
    (step.step === 'draw' && step.fixed === undefined) || step.step === 'download' || step.step === 'exchange' || picksPileInCarousel(step)
  );
}

/**
 * Whether a step picks cards of a pile or examined cards (#2382), or cards in play (#2383), in the carousel and keeps
 * its list in the panel, with a card to pick: with none (an
 * empty discard pile, a download with no match or no ship, an examine with nothing to take) the panel says so, as it
 * does with the setting off.
 */
export function picksPileInCarousel(step: ResolveStep | undefined): boolean {
  if (!step) return false;
  switch (step.step) {
    case 'fromDiscard':
      return step.cards.length > 0 && (!step.deck || step.deck.length > 0);
    case 'downloadCards':
      return step.max > 0 && step.cards.length > 0 && !(step.ships && step.ships.length === 0);
    case 'searchDilemmaPile':
      return searchChoosable(step).length > 0;
    case 'examineTake':
      return step.max > 0 && step.examined.some((c) => step.takes(c));
    // The cards in play (#2383).
    case 'destroyEvent':
      return step.events.length > 0;
    case 'removeDilemma':
    case 'removeDamage':
      return step.cards.length > 0;
    default:
      return false;
  }
}

// Whether the carousel opens with the step (#2381): a draw or a download with a personnel to pick. The exchange
// opens it on the hand pick, which comes first (the owner's decision on #2363).
export function carouselOpensWithStep(step: ResolveStep): boolean {
  const candidates = 'groups' in step ? step.groups.flatMap((g) => g.cards) : [];
  if (step.step === 'draw') return candidates.length > 0;
  if (step.step === 'download') return candidates.some((c) => step.available(c.id));
  // The exchange's hand side picked on the prompt (#2463): the table side is next.
  if (step.step === 'exchange' && step.handPick !== undefined) return true;
  return picksPileInCarousel(step);
}

// The carousel over the page, not inside the panel's stacking context, so it sits above the charge chip as every
// carousel does.
function carouselPortal(node: React.ReactNode) {
  return typeof document === 'undefined' ? null : createPortal(node, document.body);
}

// The panel's line for a choice made in the carousel (#2381): the pick, or none yet, and the button that opens the
// carousel again.
function CarouselPickLine({
  picked,
  onOpen,
  disabled = false,
  label = 'Choose personnel',
}: {
  picked: string | null;
  onOpen: () => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <p data-testid="resolve-carousel-pick" className="truncate text-xs text-text-secondary">
        {picked ?? 'Nothing picked yet'}
      </p>
      <button
        type="button"
        data-testid="resolve-carousel-open"
        className="btn-primary w-full whitespace-nowrap text-sm bg-none bg-white/[0.05]"
        disabled={disabled}
        onClick={onOpen}
      >
        {label}
      </button>
    </div>
  );
}

// The icon of an affiliation as game text writes it (#2658): "romulan" → "[Rom]", "starfleet" → "[SF]", the name for an
// affiliation with no icon.
export const affiliationIconText = (affiliation: string): string => {
  const token = Object.keys(AFFILIATION_ICONS).find((t) => AFFILIATION_ICONS[t] === affiliation);
  if (!token) return affiliationLabel(affiliation);
  const letters = token.slice(1, -1);
  return `[${letters.length <= 2 ? letters.toUpperCase() : letters[0].toUpperCase() + letters.slice(1)}]`;
};

const candidateOf = (groups: PersonnelCandidateGroup[], id: string | null): PersonnelCandidate | undefined =>
  id === null ? undefined : groups.flatMap((g) => g.cards).find((c) => c.id === id);

// The props of a step's choice in the carousel that do not depend on where it shows (#2464): the panel's step and the
// in-place carousel (`ResolveChoiceCarousel`) share them, so the two cannot drift.
type CarouselStepProps = Pick<
  React.ComponentProps<typeof PersonnelChoiceCarousel>,
  'task' | 'min' | 'confirm' | 'onConfirm' | 'note' | 'unavailable'
>;

export const DRAW_TASK = 'Choose one of your personnel: draw its cost';

export function drawCarouselProps(step: Extract<ResolveStep, { step: 'draw' }>): CarouselStepProps {
  return {
    task: DRAW_TASK,
    // "Choose none" (#2365) for the step of a definition that says "may".
    min: step.may ? 0 : 1,
    confirm: (ids) => {
      const c = candidateOf(step.groups, ids[0] ?? null);
      return c ? `Draw ${printedCost(c.card.card)}` : 'Draw';
    },
    onConfirm: (ids) => step.onDraw(ids[0]),
    note: (c) => `cost ${printedCost(c.card.card)}`,
  };
}

export const DOWNLOAD_TASK = 'Choose one of your personnel: download a copy from the draw deck';
const downloadNoteOf = (step: Extract<ResolveStep, { step: 'download' }>, id: string) =>
  step.available(id) ? 'copy in deck' : 'no copy in the draw deck';

export function downloadCarouselProps(step: Extract<ResolveStep, { step: 'download' }>): CarouselStepProps {
  return {
    task: DOWNLOAD_TASK,
    confirm: () => 'Download',
    onConfirm: (ids) => ids[0] && step.onDownload(ids[0]),
    note: (c) => downloadNoteOf(step, c.id),
    unavailable: (c) => !step.available(c.id),
  };
}

// Whether the exchange replaces (The Crossing, Alternate Identity) rather than exchanges (Vidiian Organ Bank).
const exchangeReplaces = (step: Extract<ResolveStep, { step: 'exchange' }>) => !!step.replace || !!step.toDiscard;
const exchangeTableNote = (step: Extract<ResolveStep, { step: 'exchange' }>) =>
  exchangeReplaces(step) ? 'to the discard pile' : 'to the hand';

// The exchange's table side, once `handPick` is the hand side: a personnel that does not match it is dimmed.
export function exchangeCarouselProps(step: Extract<ResolveStep, { step: 'exchange' }>, handPick: string): CarouselStepProps {
  const replacing = exchangeReplaces(step);
  return {
    task: `Choose the personnel to ${replacing ? 'replace' : 'exchange'}`,
    confirm: () => (replacing ? 'Replace' : 'Exchange'),
    onConfirm: (ids) => ids[0] && step.onExchange(handPick, ids[0]),
    note: () => exchangeTableNote(step),
    unavailable: (c) => !!step.replace && !step.replace.matches(handPick, c.id),
  };
}

// The draw step (#1739): the personnel to choose from, or the fixed number, and Draw N. Its selection is
// its own state, so a new step or a new resolving card, which remount it, start empty.
function DrawStep({ step, carousel }: { step: Extract<ResolveStep, { step: 'draw' }>; carousel?: StepCarousel }) {
  const [selected, setSelected] = useState<string | null>(null);
  const candidates = step.groups.flatMap((g) => g.cards);
  const chosen = candidates.find((c) => c.id === selected) ?? null;
  const cost = chosen ? printedCost(chosen.card.card) : null;
  // Jadzia Dax (#2916): "draw cards up to the cost", from 0 to the most the deck allows, the most by default.
  const most = cost === null ? 0 : Math.min(cost, step.deck ?? cost);
  const [upTo, setUpTo] = useState<number | null>(null);
  const count = Math.max(0, Math.min(upTo ?? most, most));
  const n = step.fixed ?? (cost === null ? null : step.upTo ? count : cost);
  const task = step.upTo ? 'Choose one of your personnel present: draw up to its cost' : DRAW_TASK;
  const inCarousel = !!carousel && step.fixed === undefined;
  return (
    <div data-testid="resolve-step-draw" className="flex min-h-0 flex-col gap-2">
      <p className="text-sm text-text-primary">{step.fixed !== undefined ? `Draw ${step.fixed} cards` : task}</p>
      {inCarousel && candidates.length === 0 && <p className="text-xs text-text-muted">No personnel on the table.</p>}
      {inCarousel && (
        <CarouselPickLine
          picked={chosen ? `${chosen.name} · cost ${printedCost(chosen.card.card)}` : null}
          disabled={candidates.length === 0}
          onOpen={() => carousel.setOpen(true)}
        />
      )}
      {inCarousel &&
        carousel.open &&
        carouselPortal(
          <PersonnelChoiceCarousel
            groups={step.groups}
            picks={chosen ? [chosen.id] : []}
            onPicks={(ids) => setSelected(ids[0] ?? null)}
            {...drawCarouselProps(step)}
            {...(step.upTo
              ? {
                  task,
                  confirm: () => 'Choose',
                  onConfirm: (ids: string[]) => {
                    setSelected(ids[0] ?? null);
                    carousel.setOpen(false);
                  },
                }
              : {})}
            onCancel={carousel.onCancel}
            onClose={() => carousel.setOpen(false)}
            hidden={carousel.hidden}
            escapeActive={carousel.escapeActive}
          />,
        )}
      {step.fixed === undefined && !inCarousel && (
        <div className="flex min-h-0 flex-col gap-1 overflow-y-auto overscroll-contain pr-1">
          {candidates.length === 0 && <p className="text-xs text-text-muted">No personnel on the table.</p>}
          {step.groups.map((group) => (
            <div key={group.key} className="flex flex-col gap-1">
              <h3 className="text-[11px] text-text-muted">{group.label}</h3>
              {group.cards.map((c) => (
                <PersonnelOption key={c.id} candidate={c} selected={c.id === selected} onSelect={() => setSelected(c.id)} />
              ))}
            </div>
          ))}
        </div>
      )}
      {step.upTo && chosen && (
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            data-testid="resolve-draw-minus"
            aria-label="One fewer"
            className="btn-icon-sm"
            disabled={count <= 0}
            onClick={() => setUpTo(count - 1)}
          >
            −
          </button>
          <span data-testid="resolve-draw-count" className="w-6 text-center text-lg font-semibold text-text-primary">
            {count}
          </span>
          <button
            type="button"
            data-testid="resolve-draw-plus"
            aria-label="One more"
            className="btn-icon-sm"
            disabled={count >= most}
            onClick={() => setUpTo(count + 1)}
          >
            +
          </button>
        </div>
      )}
      <button
        type="button"
        data-testid="resolve-draw"
        className="btn-primary w-full whitespace-nowrap text-sm"
        disabled={n === null}
        onClick={() => (step.upTo ? step.onDraw(chosen?.id, count) : step.onDraw(chosen?.id))}
      >
        {n === null ? 'Draw' : `Draw ${n}`}
      </button>
    </div>
  );
}

// The order of the cards for the bottom of the draw deck (#1739), with buttons that move one earlier or later:
// the first goes nearest the top, the last to the very bottom. The examine of a played card (#1809) shares it.
// An examine that puts cards back on top (#2017) gives its own `footer` and `testId`.
function BottomOrder({
  ids,
  nameOf,
  onShift,
  footer = 'The last goes to the very bottom.',
  testId = 'resolve-order',
}: {
  ids: string[];
  nameOf: (id: string) => string;
  onShift: (from: number, to: number) => void;
  footer?: string;
  testId?: string;
}) {
  return (
    <ol data-testid={testId} className="flex flex-col gap-1 overflow-y-auto text-xs text-text-primary">
      {ids.map((id, i) => (
        <li key={id} data-testid="resolve-order-card" data-card-choice={id} className="flex items-center gap-1">
          <span className="w-4 shrink-0 text-text-muted">{i + 1}.</span>
          <span className="min-w-0 flex-1 truncate">{nameOf(id)}</span>
          <button
            type="button"
            data-testid="resolve-order-up"
            aria-label="Nearer the top"
            className="btn-icon-sm"
            disabled={i === 0}
            onClick={() => onShift(i, i - 1)}
          >
            ↑
          </button>
          <button
            type="button"
            data-testid="resolve-order-down"
            aria-label="Nearer the bottom"
            className="btn-icon-sm"
            disabled={i === ids.length - 1}
            onClick={() => onShift(i, i + 1)}
          >
            ↓
          </button>
        </li>
      ))}
      <li className="text-[11px] text-text-muted">{footer}</li>
    </ol>
  );
}

// The bottom step (#1739): the hand as a row that scrolls sideways, a tap picks a card up to `count`, the
// picked cards in their order with buttons that move one earlier or later, and Place on bottom once
// exactly `count` are picked. The first of the order goes nearest the top, the last to the very bottom.
function BottomStep({ step }: { step: Extract<ResolveStep, { step: 'bottom' }> }) {
  const [order, setOrder] = useState<string[]>([]);
  const inHand = new Map(step.hand.map((c) => [c.id, c]));
  const picked = order.filter((id) => inHand.has(id));
  const toggle = (id: string) =>
    setOrder((ids) =>
      ids.includes(id) ? ids.filter((i) => i !== id) : ids.filter((i) => inHand.has(i)).length < step.count ? [...ids, id] : ids,
    );
  const shift = (from: number, to: number) => setOrder(() => arrayMove(picked, from, to));
  const what = step.count === 1 ? 'card' : 'cards';
  return (
    <div data-testid="resolve-step-bottom" className="flex min-h-0 min-w-0 flex-col gap-2">
      <p className="text-sm text-text-primary">
        Choose {step.count} {what} of your hand for the bottom of the draw deck
      </p>
      <div data-testid="resolve-hand" className="flex min-w-0 gap-1 overflow-x-auto overscroll-contain pb-1 pt-1.5 pr-1.5">
        {step.hand.map((c) => {
          const at = picked.indexOf(c.id);
          return <HandOption key={c.id} instance={c} order={at >= 0 ? at : null} onToggle={() => toggle(c.id)} />;
        })}
      </div>
      {picked.length > 0 && <BottomOrder ids={picked} nameOf={(id) => cardDisplayName(inHand.get(id)!.card)} onShift={shift} />}
      <button
        type="button"
        data-testid="resolve-place-bottom"
        className="btn-primary w-full whitespace-nowrap text-sm"
        disabled={picked.length !== step.count}
        onClick={() => step.onPlace(picked)}
      >
        Place on bottom
      </button>
    </div>
  );
}

// The step of Second Edition (#1746): the personnel the player commands by place, those with a copy in the
// draw deck to choose from and the others disabled, and Download. With none available the step says so, and
// the player ends with Resolved → Discard or Cancel.
function DownloadStep({ step, carousel }: { step: Extract<ResolveStep, { step: 'download' }>; carousel?: StepCarousel }) {
  const [selected, setSelected] = useState<string | null>(null);
  const candidates = step.groups.flatMap((g) => g.cards);
  const chosen = selected !== null && candidates.some((c) => c.id === selected) && step.available(selected) ? selected : null;
  const anyAvailable = candidates.some((c) => step.available(c.id));
  const task = DOWNLOAD_TASK;
  const chosenCandidate = candidateOf(step.groups, chosen);
  return (
    <div data-testid="resolve-step-download" className="flex min-h-0 flex-col gap-2">
      <p className="text-sm text-text-primary">
        <IconText text={task} />
      </p>
      <div className="flex min-h-0 flex-col gap-1 overflow-y-auto overscroll-contain pr-1">
        {!anyAvailable && (
          <p data-testid="resolve-download-none" className="text-xs text-text-muted">
            No personnel you command has a copy in the draw deck.
          </p>
        )}
        {carousel && (
          <CarouselPickLine
            picked={chosenCandidate ? `${chosenCandidate.name} · copy in deck` : null}
            disabled={candidates.length === 0}
            onOpen={() => carousel.setOpen(true)}
          />
        )}
        {carousel &&
          carousel.open &&
          carouselPortal(
            <PersonnelChoiceCarousel
              groups={step.groups}
              picks={chosen ? [chosen] : []}
              onPicks={(ids) => setSelected(ids[0] ?? null)}
              {...downloadCarouselProps(step)}
              onCancel={carousel.onCancel}
              onClose={() => carousel.setOpen(false)}
              hidden={carousel.hidden}
              escapeActive={carousel.escapeActive}
            />,
          )}
        {!carousel &&
          step.groups.map((group) => (
            <div key={group.key} className="flex flex-col gap-1">
              <h3 className="text-[11px] text-text-muted">{group.label}</h3>
              {group.cards.map((c) => {
                const available = step.available(c.id);
                return (
                  <PersonnelOption
                    key={c.id}
                    candidate={c}
                    selected={c.id === chosen}
                    onSelect={() => setSelected(c.id)}
                    disabled={!available}
                    note={downloadNoteOf(step, c.id)}
                  />
                );
              })}
            </div>
          ))}
      </div>
      <button
        type="button"
        data-testid="resolve-download"
        className="btn-primary w-full whitespace-nowrap text-sm"
        disabled={chosen === null}
        onClick={() => chosen && step.onDownload(chosen)}
      >
        Download
      </button>
    </div>
  );
}

// The step of Vidiian Organ Bank (#1765): one [Vid] personnel of the hand, as a row of cards, and one
// unstopped [Vid] personnel on the table, by place; a tap picks, another tap moves the pick. With either side
// empty the step says which and shows no button: Resolved → Discard or Cancel ends it. The Crossing (#1826) replaces
// a personnel with one of the same affiliation: a pick on one side disables the cards of the other side that do
// not match it, and the replaced personnel goes to the discard pile. The words name the step's affiliation (#2658),
// never a fixed one: Alternate Identity's is [Rom].
function ExchangeStep({ step, carousel }: { step: Extract<ResolveStep, { step: 'exchange' }>; carousel?: StepCarousel }) {
  const [handPick, setHandPick] = useState<string | null>(step.handPick ?? null);
  const [tablePick, setTablePick] = useState<string | null>(null);
  const handChosen = step.hand.some((c) => c.id === handPick) ? handPick : null;
  // #2463: the hand side was picked on the prompt, so the panel shows it and no row of the hand.
  const handFixed = step.handPick !== undefined ? step.hand.find((c) => c.id === step.handPick) : undefined;
  const tableChosen = step.groups.some((g) => g.cards.some((c) => c.id === tablePick)) ? tablePick : null;
  const replace = step.replace;
  const replacing = exchangeReplaces(step);
  const tableCandidate = candidateOf(step.groups, tableChosen);
  const tableNote = exchangeTableNote(step);
  const personnel = step.affiliation ? `${affiliationIconText(step.affiliation)} personnel` : 'personnel';
  const verb = replacing ? 'replace' : 'exchange';
  const empty = replace
    ? step.hand.length === 0 || step.groups.length === 0
      ? 'No personnel in your hand shares an affiliation with an unstopped personnel you command: nothing to replace.'
      : null
    : step.hand.length === 0
      ? `No ${personnel} in your hand: nothing to ${verb}.`
      : step.groups.length === 0
        ? `No unstopped ${personnel} you command: nothing to ${verb}.`
        : null;
  const prompt = replace
    ? 'Replace a personnel you command with one of the same affiliation from your hand'
    : replacing
      ? `Replace a ${personnel} you command with one of your hand`
      : `Exchange a ${personnel} of your hand with one you command`;
  return (
    <div data-testid="resolve-step-exchange" className="flex min-h-0 min-w-0 flex-col gap-2">
      {empty !== null ? (
        <p data-testid="resolve-exchange-empty" className="text-sm text-text-primary">
          <IconText text={empty} />
        </p>
      ) : (
        <>
          <p className="text-sm text-text-primary">
            <IconText text={prompt} />
          </p>
          {handFixed && (
            <p data-testid="resolve-exchange-hand-pick" className="text-xs text-text-secondary">
              From your hand: {cardDisplayName(handFixed.card)}
            </p>
          )}
          {!handFixed && (
            <div data-testid="resolve-hand" className="flex min-w-0 shrink-0 gap-1 overflow-x-auto overscroll-contain pb-1 pt-1.5 pr-1.5">
              {step.hand.map((c) => (
                <HandOption
                  key={c.id}
                  instance={c}
                  order={c.id === handChosen ? 0 : null}
                  badge={false}
                  pickedLabel="to put on the table"
                  disabled={!!replace && tableChosen !== null && !replace.matches(c.id, tableChosen)}
                  onToggle={() => {
                    const picking = handChosen !== c.id;
                    setHandPick(picking ? c.id : null);
                    // #2381: the hand pick comes first; with the carousel on it then opens for the table side.
                    if (picking && carousel) carousel.setOpen(true);
                  }}
                />
              ))}
            </div>
          )}
          {carousel && (
            <CarouselPickLine
              picked={tableCandidate ? `${tableCandidate.name} · ${tableNote}` : null}
              disabled={handChosen === null}
              label={handChosen === null ? 'Pick from your hand first' : 'Choose personnel'}
              onOpen={() => carousel.setOpen(true)}
            />
          )}
          {carousel &&
            carousel.open &&
            handChosen !== null &&
            carouselPortal(
              <PersonnelChoiceCarousel
                groups={step.groups}
                picks={tableChosen ? [tableChosen] : []}
                onPicks={(ids) => setTablePick(ids[0] ?? null)}
                {...exchangeCarouselProps(step, handChosen)}
                onCancel={carousel.onCancel}
                onClose={() => carousel.setOpen(false)}
                hidden={carousel.hidden}
                escapeActive={carousel.escapeActive}
              />,
            )}
          {!carousel && (
            <div className="flex min-h-0 flex-col gap-1 overflow-y-auto overscroll-contain pr-1">
              {step.groups.map((group) => (
                <div key={group.key} className="flex flex-col gap-1">
                  <h3 className="text-[11px] text-text-muted">{group.label}</h3>
                  {group.cards.map((c) => (
                    <PersonnelOption
                      key={c.id}
                      candidate={c}
                      selected={c.id === tableChosen}
                      onSelect={() => setTablePick((id) => (id === c.id ? null : c.id))}
                      note={tableNote}
                      disabled={!!replace && handChosen !== null && !replace.matches(handChosen, c.id)}
                    />
                  ))}
                </div>
              ))}
            </div>
          )}
          <button
            type="button"
            data-testid="resolve-exchange"
            className="btn-primary w-full whitespace-nowrap text-sm"
            disabled={handChosen === null || tableChosen === null}
            onClick={() => handChosen && tableChosen && step.onExchange(handChosen, tableChosen)}
          >
            {replacing ? 'Replace' : 'Exchange'}
          </button>
        </>
      )}
    </div>
  );
}

// The step of a "discard a card from hand to draw" event (#1745): the hand as a row, a tap picks one card
// (another tap moves the pick), and one button discards it and draws. An empty hand shows a note and no
// button: the discard is the cost of the draw, so the player ends with Resolved → Discard or Cancel.
function DiscardDrawStep({ step }: { step: Extract<ResolveStep, { step: 'discardDraw' }> }) {
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = step.hand.some((c) => c.id === picked) ? picked : null;
  const what = step.draw === 1 ? 'card' : 'cards';
  return (
    <div data-testid="resolve-step-discard-draw" className="flex min-h-0 min-w-0 flex-col gap-2">
      {step.hand.length === 0 ? (
        <p data-testid="resolve-hand-empty" className="text-sm text-text-primary">
          {step.handHeld ? 'No card in your hand may be discarded, so no draw.' : 'Your hand is empty: no card to discard, so no draw.'}
        </p>
      ) : (
        <>
          <p className="text-sm text-text-primary">
            Discard 1 card of your hand to draw {step.draw} {what}
          </p>
          <div data-testid="resolve-hand" className="flex min-w-0 gap-1 overflow-x-auto overscroll-contain pb-1 pt-1.5 pr-1.5">
            {step.hand.map((c) => (
              <HandOption
                key={c.id}
                instance={c}
                order={c.id === chosen ? 0 : null}
                badge={false}
                pickedLabel="to discard"
                onToggle={() => setPicked((id) => (id === c.id ? null : c.id))}
              />
            ))}
          </div>
          <button
            type="button"
            data-testid="resolve-discard-draw"
            className="btn-primary w-full whitespace-nowrap text-sm"
            disabled={chosen === null}
            onClick={() => chosen && step.onDiscardDraw(chosen)}
          >
            Discard and draw {step.draw}
          </button>
        </>
      )}
    </div>
  );
}

// The "may draw up to N" step of a played card (#1800): a stepper from 0 to the most the deck allows, and
// Draw N. Its count is its own state, so a new subject, which remounts it, starts at the most.
function DrawUpToStep({ step }: { step: Extract<ResolveStep, { step: 'drawUpTo' }> }) {
  const most = Math.min(step.max, step.deck);
  const [count, setCount] = useState(most);
  const n = Math.max(0, Math.min(count, most));
  return (
    <div data-testid="resolve-step-draw-up-to" className="flex min-h-0 flex-col gap-2">
      <p className="text-sm text-text-primary">
        Draw up to {step.max} cards{step.deck < step.max ? ` (the draw deck holds ${step.deck})` : ''}
      </p>
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          data-testid="resolve-draw-minus"
          aria-label="One fewer"
          className="btn-icon-sm"
          disabled={n <= 0}
          onClick={() => setCount(n - 1)}
        >
          −
        </button>
        <span data-testid="resolve-draw-count" className="w-6 text-center text-lg font-semibold text-text-primary">
          {n}
        </span>
        <button
          type="button"
          data-testid="resolve-draw-plus"
          aria-label="One more"
          className="btn-icon-sm"
          disabled={n >= most}
          onClick={() => setCount(n + 1)}
        >
          +
        </button>
      </div>
      <button
        type="button"
        data-testid="resolve-draw"
        className="btn-primary w-full whitespace-nowrap text-sm"
        onClick={() => step.onDraw(n)}
      >
        Draw {n}
      </button>
    </div>
  );
}

// The "discard N cards from hand" step of a played card (#1800): the hand as a row, a tap picks a card up to
// `count`, and Discard once exactly `count` are picked. An empty hand discards nothing.
function DiscardFromHandStep({ step }: { step: Extract<ResolveStep, { step: 'discardFromHand' }> }) {
  const [order, setOrder] = useState<string[]>([]);
  const inHand = new Set(step.hand.map((c) => c.id));
  const picked = order.filter((id) => inHand.has(id));
  const toggle = (id: string) =>
    setOrder((ids) =>
      ids.includes(id) ? ids.filter((i) => i !== id) : ids.filter((i) => inHand.has(i)).length < step.count ? [...ids, id] : ids,
    );
  const what = step.count === 1 ? 'card' : 'cards';
  return (
    <div data-testid="resolve-step-discard" className="flex min-h-0 min-w-0 flex-col gap-2">
      <p className="text-sm text-text-primary">
        {step.count === 0
          ? step.hand.length
            ? 'No card to discard.'
            : 'Your hand is empty: nothing to discard.'
          : `Discard ${step.count} ${what} from your hand`}
      </p>
      <div data-testid="resolve-hand" className="flex min-w-0 gap-1 overflow-x-auto overscroll-contain pb-1 pt-1.5 pr-1.5">
        {step.hand.map((c) => (
          <HandOption
            key={c.id}
            instance={c}
            order={picked.includes(c.id) ? picked.indexOf(c.id) : null}
            badge={false}
            pickedLabel="to discard"
            onToggle={() => toggle(c.id)}
          />
        ))}
      </div>
      <button
        type="button"
        data-testid="resolve-discard"
        className="btn-primary w-full whitespace-nowrap text-sm"
        disabled={picked.length !== step.count}
        onClick={() => step.onDiscard(picked)}
      >
        Discard {step.count}
      </button>
    </div>
  );
}

// The cost of an order (#1866): the cards it may take as a row, a tap picks a card up to `count`, and the button
// pays the cost once exactly `count` are picked. With too few cards the cost cannot be paid: Cancel ends it. With
// `upTo` the button takes any pick from none to `count` (#2020). A part with options (#2016) shows a chip per option
// the hand can pay, and none to choose when it can pay none.
function OrderCostStep({ step }: { step: Extract<ResolveStep, { step: 'orderCost' }> }) {
  const [order, setOrder] = useState<string[]>([]);
  const shown = new Set(step.cards.map((c) => c.id));
  const picked = step.each ? step.cards.map((c) => c.id) : order.filter((id) => shown.has(id));
  const toggle = (id: string) => {
    if (step.each) return;
    setOrder((ids) =>
      ids.includes(id) ? ids.filter((i) => i !== id) : ids.filter((i) => shown.has(i)).length < step.count ? [...ids, id] : ids,
    );
  };
  return (
    <div data-testid="resolve-step-order-cost" className="flex min-h-0 min-w-0 flex-col gap-2">
      <p className="text-sm text-text-primary">
        <IconText
          text={
            (step.options ? step.options.length === 0 : step.upTo ? step.cards.length === 0 : step.cards.length < step.count)
              ? `${step.task}: none to choose.`
              : step.task
          }
        />
      </p>
      {step.options && step.options.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {/* By place, since two copies of one ship give one text (#2881). */}
          {step.options.map((o, i) => (
            <button
              key={i}
              type="button"
              data-testid="resolve-cost-option"
              aria-pressed={o.chosen}
              className={choiceChipClassName(o.chosen)}
              onClick={o.onChoose}
            >
              <IconText text={o.text} />
            </button>
          ))}
        </div>
      )}
      <div data-testid="resolve-order-cost-cards" className="flex min-w-0 gap-1 overflow-x-auto overscroll-contain pb-1 pt-1.5 pr-1.5">
        {step.cards.map((c) => (
          <HandOption
            key={c.id}
            instance={c}
            order={picked.includes(c.id) ? picked.indexOf(c.id) : null}
            badge={step.numbered ?? false}
            pickedLabel="chosen"
            testId="resolve-order-cost-card"
            onToggle={() => toggle(c.id)}
          />
        ))}
      </div>
      <button
        type="button"
        data-testid="resolve-order-cost"
        className="btn-primary w-full whitespace-nowrap text-sm"
        disabled={
          step.noPick
            ? step.accepts
              ? !step.accepts([])
              : false
            : (step.upTo ? picked.length > step.count : step.count < 1 || picked.length !== step.count) ||
              (step.accepts ? !step.accepts(picked) : false)
        }
        onClick={() => step.onPay(picked)}
      >
        {/* A step that takes every card it shows has no pick to count (#2879): "Place", not "Place 0". */}
        {step.upTo && step.count > 0 ? `${step.action} ${picked.length}` : step.action}
      </button>
    </div>
  );
}

// A Damage card removed from a ship (#2019): the Damage cards on the ship, or on any of the ships here (#2188), a tap
// picks one (another tap moves the pick), and the button removes it. With none it says why, and Continue ends the step
// with no effect.
// With the carousel (#2383) the Damage card is picked there, labelled with its ship, and Confirm removes it.
function RemoveDamageStep({ step, carousel }: { step: Extract<ResolveStep, { step: 'removeDamage' }>; carousel?: StepCarousel }) {
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = picked && step.cards.some((c) => c.id === picked) ? picked : null;
  const ship = step.ships.length === 1 ? cardDisplayName(step.ships[0].card) : null;
  const task = step.shipText
    ? step.cards.length
      ? `Remove a Damage card from ${step.shipText}`
      : `No Damage card to remove from ${step.shipText}.`
    : !step.ships.length
      ? 'Not aboard a ship: no Damage card to remove.'
      : !ship
        ? step.cards.length
          ? 'Remove a Damage card from one of your ships here'
          : 'No ship here has a Damage card.'
        : step.cards.length
          ? `Remove a Damage card from ${ship}`
          : `${ship} has no Damage card.`;
  return (
    <div data-testid="resolve-step-remove-damage" className="flex min-h-0 min-w-0 flex-col gap-2">
      {carousel?.open && (
        <StepChoiceCarousel
          carousel={carousel}
          cards={step.cards}
          picks={chosen ? [chosen] : []}
          onPicks={(ids) => setPicked(ids[0] ?? null)}
          choice={{
            task,
            count: 1,
            labelOf: (c) => step.placeOf?.(c.id),
            confirm: () => 'Remove',
            onConfirm: (ids) => step.onRemove(ids),
          }}
        />
      )}
      <p className="text-sm text-text-primary">
        <IconText text={task} />
      </p>
      {step.cards.length > 0 && (
        <div data-testid="resolve-remove-damage-cards" className="flex min-w-0 gap-1 overflow-x-auto overscroll-contain pb-1 pt-1.5 pr-1.5">
          {step.cards.map((c) => (
            <HandOption
              key={c.id}
              instance={c}
              order={chosen === c.id ? 0 : null}
              badge={false}
              pickedLabel="chosen"
              testId="resolve-remove-damage-card"
              onToggle={() => setPicked((id) => (id === c.id ? null : c.id))}
            />
          ))}
        </div>
      )}
      <button
        type="button"
        data-testid="resolve-remove-damage"
        className="btn-primary w-full whitespace-nowrap text-sm"
        disabled={step.cards.length > 0 && !chosen}
        onClick={() => step.onRemove(chosen ? [chosen] : [])}
      >
        {step.cards.length === 0 ? 'Continue' : 'Remove'}
      </button>
    </div>
  );
}

// The take from the discard pile of #2015: the discard pile as a row, a tap picks a card up to `max`, and the button
// shuffles the picked cards into the draw deck, none picked too. An empty discard pile says so.
// With a `deck`, the draw deck is a second row, and the button waits for as many cards of it as of the discard pile.
// With the carousel (#2382) the discard pile's cards are picked there; with a `deck`, Confirm with a pick opens a
// second carousel of the deck for as many cards, and Confirm there exchanges them. Close goes back to the panel.
function FromDiscardStep({ step, carousel }: { step: Extract<ResolveStep, { step: 'fromDiscard' }>; carousel?: StepCarousel }) {
  const [order, setOrder] = useState<string[]>([]);
  const [deckOrder, setDeckOrder] = useState<string[]>([]);
  const [deckPhase, setDeckPhase] = useState(false);
  const shown = new Set(step.cards.map((c) => c.id));
  const picked = order.filter((id) => shown.has(id));
  const deckShown = new Set((step.deck ?? []).map((c) => c.id));
  const deckPicked = deckOrder.filter((id) => deckShown.has(id));
  const toggle = (id: string) =>
    setOrder((ids) =>
      ids.includes(id) ? ids.filter((i) => i !== id) : ids.filter((i) => shown.has(i)).length < step.max ? [...ids, id] : ids,
    );
  const toggleDeck = (id: string) =>
    setDeckOrder((ids) =>
      ids.includes(id) ? ids.filter((i) => i !== id) : ids.filter((i) => deckShown.has(i)).length < step.max ? [...ids, id] : ids,
    );
  const n = picked.length;
  // Close in the deck's carousel goes back to the panel, and the carousel opens again on the discard pile.
  const phasedCarousel = carousel && {
    ...carousel,
    setOpen: (open: boolean) => {
      if (!open) setDeckPhase(false);
      carousel.setOpen(open);
    },
  };
  const chooser = !phasedCarousel?.open ? null : step.deck && deckPhase ? (
    <StepChoiceCarousel
      carousel={phasedCarousel}
      cards={step.deck}
      picks={deckPicked}
      onPicks={setDeckOrder}
      choice={{
        task: `Choose ${n} ${n === 1 ? 'card' : 'cards'} of your deck for the discard pile`,
        count: n,
        confirm: () => `Exchange ${n} and shuffle`,
        onConfirm: (deckIds) => step.onTake(picked, deckIds),
      }}
    />
  ) : (
    <StepChoiceCarousel
      carousel={phasedCarousel}
      cards={step.cards}
      picks={picked}
      onPicks={setOrder}
      choice={
        step.deck
          ? {
              task: `Exchange up to ${step.max} ${step.max === 1 ? 'card' : 'cards'} of your discard pile with as many cards of your deck`,
              count: Math.min(step.max, step.deck.length),
              min: 0,
              confirm: (ids) => (ids.length ? `Choose ${ids.length} of the deck` : 'Shuffle the deck'),
              onConfirm: (ids) => (ids.length ? setDeckPhase(true) : step.onTake([], [])),
            }
          : {
              task: `Take up to ${step.max} ${step.max === 1 ? 'card' : 'cards'} from your discard pile to shuffle into your deck`,
              count: step.max,
              min: 0,
              confirm: (ids) => (ids.length ? `Shuffle ${ids.length} into the deck` : 'Shuffle the deck'),
              onConfirm: (ids) => step.onTake(ids),
            }
      }
    />
  );
  if (step.deck) {
    const ready = picked.length === deckPicked.length;
    return (
      <div data-testid="resolve-step-from-discard" className="flex min-h-0 min-w-0 flex-col gap-2">
        {chooser}
        <p className="text-sm text-text-primary">
          {`Exchange up to ${step.max} ${step.max === 1 ? 'card' : 'cards'} of your discard pile with as many cards of your deck, then shuffle your deck`}
        </p>
        <p data-testid="resolve-from-discard-summary" className="text-xs text-text-muted">
          {picked.length} of the discard pile, {deckPicked.length} of the deck
        </p>
        <div data-testid="resolve-from-discard-cards" className="flex min-w-0 gap-1 overflow-x-auto overscroll-contain pb-1 pt-1.5 pr-1.5">
          {step.cards.map((c) => (
            <HandOption
              key={c.id}
              instance={c}
              order={picked.includes(c.id) ? picked.indexOf(c.id) : null}
              badge={false}
              pickedLabel="to the deck"
              testId="resolve-from-discard-card"
              onToggle={() => toggle(c.id)}
            />
          ))}
        </div>
        <div data-testid="resolve-from-deck-cards" className="flex min-w-0 gap-1 overflow-x-auto overscroll-contain pb-1 pt-1.5 pr-1.5">
          {step.deck.map((c) => (
            <HandOption
              key={c.id}
              instance={c}
              order={deckPicked.includes(c.id) ? deckPicked.indexOf(c.id) : null}
              badge={false}
              pickedLabel="to the discard pile"
              testId="resolve-from-deck-card"
              onToggle={() => toggleDeck(c.id)}
            />
          ))}
        </div>
        <button
          type="button"
          data-testid="resolve-from-discard"
          disabled={!ready}
          className="btn-primary w-full whitespace-nowrap text-sm"
          onClick={() => step.onTake(picked, deckPicked)}
        >
          {picked.length ? `Exchange ${picked.length} and shuffle` : 'Shuffle the deck'}
        </button>
      </div>
    );
  }
  return (
    <div data-testid="resolve-step-from-discard" className="flex min-h-0 min-w-0 flex-col gap-2">
      {chooser}
      <p className="text-sm text-text-primary">
        {step.cards.length === 0
          ? 'Your discard pile is empty: nothing to take.'
          : `Take up to ${step.max} ${step.max === 1 ? 'card' : 'cards'} from your discard pile to shuffle into your deck`}
      </p>
      <p data-testid="resolve-from-discard-summary" className="text-xs text-text-muted">
        {picked.length} of {step.max} chosen
      </p>
      <div data-testid="resolve-from-discard-cards" className="flex min-w-0 gap-1 overflow-x-auto overscroll-contain pb-1 pt-1.5 pr-1.5">
        {step.cards.map((c) => (
          <HandOption
            key={c.id}
            instance={c}
            order={picked.includes(c.id) ? picked.indexOf(c.id) : null}
            badge={false}
            pickedLabel="to shuffle in"
            testId="resolve-from-discard-card"
            onToggle={() => toggle(c.id)}
          />
        ))}
      </div>
      <button
        type="button"
        data-testid="resolve-from-discard"
        className="btn-primary w-full whitespace-nowrap text-sm"
        onClick={() => step.onTake(picked)}
      >
        {picked.length ? `Shuffle ${picked.length} into the deck` : 'Shuffle the deck'}
      </button>
    </div>
  );
}

// A recorded choice (#1837): the skills of the card the order placed, a tap picks one (another tap moves the pick),
// and the button records it. With no skill to choose it says so, and Skip or Done ends the order.
function ChooseSkillStep({ step }: { step: Extract<ResolveStep, { step: 'chooseSkill' }> }) {
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = picked && step.skills.includes(picked) ? picked : null;
  const of = step.card ? cardDisplayName(step.card.card) : 'the placed card';
  // The option's words, where its key is not what the player reads (#2665).
  const labelOf = (skill: string) => step.labels?.[step.skills.indexOf(skill)] ?? skill;
  return (
    <div data-testid="resolve-step-choose-skill" className="flex min-h-0 flex-col gap-2">
      <p className="text-sm text-text-primary">
        {step.skills.length ? (step.prompt ?? `Choose a skill of ${of}`) : `${step.prompt ? 'There is' : `${of} has`} no skill to choose.`}
      </p>
      <div className="flex flex-wrap gap-1">
        {step.skills.map((skill) => (
          <button
            key={skill}
            type="button"
            data-testid="resolve-skill"
            data-skill={skill}
            aria-pressed={chosen === skill}
            className={choiceChipClassName(chosen === skill)}
            onClick={() => setPicked(skill)}
          >
            {labelOf(skill)}
          </button>
        ))}
      </div>
      {step.skills.length > 0 && (
        <button
          type="button"
          data-testid="resolve-choose-skill"
          className="btn-primary w-full whitespace-nowrap text-sm"
          disabled={!chosen}
          onClick={() => chosen && step.onChoose(chosen)}
        >
          {chosen ? `Choose ${labelOf(chosen)}` : 'Choose a skill'}
        </button>
      )}
    </div>
  );
}

// A kept change of affiliation (#2025, Mitena Haro Planted Observer): each affiliation of which the player commands
// three unstopped personnel; a tap picks one and the button records it. With none, the button ends the earlier
// effect, since executing the order again does.
function ChooseAffiliationStep({ step }: { step: Extract<ResolveStep, { step: 'chooseAffiliation' }> }) {
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = picked && step.affiliations.includes(picked) ? picked : null;
  const none = step.affiliations.length === 0;
  return (
    <div data-testid="resolve-step-choose-affiliation" className="flex min-h-0 flex-col gap-2">
      <p className="text-sm text-text-primary">
        {none
          ? `You command no three personnel of one affiliation${step.current ? `: the card is no longer ${affiliationLabel(step.current)}` : ''}.`
          : (step.prompt ?? 'Choose an affiliation of which you command three personnel')}
      </p>
      <div className="flex flex-wrap gap-1">
        {step.affiliations.map((affiliation) => (
          <button
            key={affiliation}
            type="button"
            data-testid="resolve-affiliation"
            data-affiliation={affiliation}
            aria-pressed={chosen === affiliation}
            className={choiceChipClassName(chosen === affiliation)}
            onClick={() => setPicked(affiliation)}
          >
            {affiliationLabel(affiliation)}
          </button>
        ))}
      </div>
      <button
        type="button"
        data-testid="resolve-choose-affiliation"
        className="btn-primary w-full whitespace-nowrap text-sm"
        disabled={!none && !chosen}
        onClick={() => (none ? step.onChoose() : chosen && step.onChoose(chosen))}
      >
        {none ? 'Done' : chosen ? `Become ${affiliationLabel(chosen)}` : 'Choose an affiliation'}
      </button>
    </div>
  );
}

// "choose one: …" (#2018): one button for each option, and a tap on one picks it and runs on to its steps.
function ChooseOneStep({ step }: { step: Extract<ResolveStep, { step: 'chooseOne' }> }) {
  return (
    <div data-testid="resolve-step-choose-one" className="flex min-h-0 flex-col gap-2">
      <p className="text-sm text-text-primary">Choose one</p>
      {step.options.map((text, i) => (
        <button
          key={text}
          type="button"
          data-testid="resolve-choose-option"
          data-option={i}
          className="btn-primary w-full text-left text-sm"
          onClick={() => step.onChoose(i)}
        >
          <IconText text={text.charAt(0).toUpperCase() + text.slice(1)} />
        </button>
      ))}
    </div>
  );
}

// A recorded name (#2024, Data From the City of Rateg, Roger Korby): the titles as a list, searched when there are
// more than `NAME_SEARCH_FROM`, at most `NAMES_SHOWN` at a time; a tap picks one (another tap moves the pick), and the
// button records it on the order's card. With no title to name it says so, and Skip or Done ends the order.
const NAME_SEARCH_FROM = 8;
const NAMES_SHOWN = 50;

// The result of combat (#2649): the player's total with the involved personnel, a field for the opponent's total, and
// Enter, which the panel sends as the one input of the opponent's total. A higher total wins; a tie has no winner.
function CombatResultStep({ step }: { step: Extract<ResolveStep, { step: 'combatResult' }> }) {
  const [typed, setTyped] = useState('');
  const opponent = /^\d+$/.test(typed.trim()) ? Number(typed.trim()) : null;
  // A preventable combat the player is about to win (#2736): the panel asks whether the opponent prevents it.
  const asks = !!step.prevent && opponent !== null && step.total > opponent;
  return (
    <div data-testid="resolve-step-combat-result" className="flex min-h-0 min-w-0 flex-col gap-2">
      {step.engagement ? (
        <p className="text-sm text-text-primary">
          Engagement at {step.mission}: your total is <span data-testid="combat-total">{step.total}</span>, the Weapons of your ships
          involved. Enter the total Shields of your opponent&apos;s ships.
        </p>
      ) : (
        <p className="text-sm text-text-primary">
          Combat at {step.mission}: your total is <span data-testid="combat-total">{step.total}</span>, the{' '}
          {step.compare === 'cost' ? 'cost' : 'Strength'} of your personnel involved. Enter your opponent&apos;s total.
        </p>
      )}
      <div data-testid="combat-involved" className="flex min-w-0 gap-1 overflow-x-auto overscroll-contain pb-1 pt-1.5 pr-1.5">
        {step.involved.map((c) => (
          <HandOption key={c.id} instance={c} order={null} badge={false} pickedLabel="involved" onToggle={() => {}} />
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm text-text-primary">
        {step.engagement ? "Opponent's Shields" : "Opponent's total"}
        <input
          type="number"
          inputMode="numeric"
          min={0}
          data-testid="combat-opponent-total"
          className="input w-20"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
        />
      </label>
      {asks && (
        <p data-testid="combat-prevent-text" className="text-sm text-text-primary">
          You are about to win. {step.prevent}
        </p>
      )}
      <button
        type="button"
        data-testid="combat-enter"
        className="btn-primary w-full whitespace-nowrap text-sm"
        disabled={opponent === null}
        onClick={() => opponent !== null && step.onResult(opponent)}
      >
        {asks ? 'Opponent does not prevent' : 'Enter'}
      </button>
      {asks && (
        <button
          type="button"
          data-testid="combat-prevented"
          className="btn-primary w-full whitespace-nowrap text-sm"
          onClick={() => opponent !== null && step.onResult(opponent, true)}
        >
          Opponent prevents
        </button>
      )}
    </div>
  );
}

function NameCardStep({ step }: { step: Extract<ResolveStep, { step: 'nameCard' }> }) {
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = picked && step.titles.includes(picked) ? picked : null;
  return (
    <div data-testid="resolve-step-name-card" className="flex min-h-0 flex-col gap-2">
      <p className="text-sm text-text-primary">{step.titles.length ? `Name ${step.what}` : `There is no card to name: ${step.what}.`}</p>
      <NameChips titles={step.titles} what={step.what} chosen={chosen} onPick={setPicked} />
      {step.titles.length > 0 && (
        <button
          type="button"
          data-testid="resolve-name-card"
          className="btn-primary w-full whitespace-nowrap text-sm"
          disabled={!chosen}
          onClick={() => chosen && step.onName(chosen)}
        >
          {chosen ? `Name ${chosen}` : 'Name a card'}
        </button>
      )}
    </div>
  );
}

// The titles of a name as chips, searched when there are more than `NAME_SEARCH_FROM`, at most `NAMES_SHOWN` shown.
function NameChips({
  titles,
  what,
  chosen,
  onPick,
}: {
  titles: string[];
  what: string;
  chosen: string | null;
  onPick: (title: string) => void;
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const matches = q ? titles.filter((t) => t.toLowerCase().includes(q)) : titles;
  return (
    <>
      {titles.length > NAME_SEARCH_FROM && (
        <input
          type="search"
          data-testid="resolve-name-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search"
          aria-label={`Search: ${what}`}
          className="min-h-11 rounded border border-white/10 bg-bg-primary px-2 text-sm text-text-primary"
        />
      )}
      <div className="flex max-h-48 flex-wrap gap-1 overflow-y-auto">
        {matches.slice(0, NAMES_SHOWN).map((title) => (
          <button
            key={title}
            type="button"
            data-testid="resolve-name"
            data-name={title}
            aria-pressed={chosen === title}
            className={choiceChipClassName(chosen === title)}
            onClick={() => onPick(title)}
          >
            {title}
          </button>
        ))}
      </div>
      {matches.length > NAMES_SHOWN && (
        <p className="text-xs text-text-secondary">{matches.length - NAMES_SHOWN} more: narrow the search.</p>
      )}
    </>
  );
}

// Krim's take (#2026): a dilemma named with the chips of `NameChips`, and with more than one completed mission the
// mission the copies go beneath; the button takes them and shuffles the bot's dilemma pile.
function TakeDilemmasStep({ step }: { step: Extract<ResolveStep, { step: 'takeDilemmas' }> }) {
  if (step.removeChosen) return <RevealNamedDilemmasStep titles={step.titles} chosen={step.removeChosen} />;
  return <TakeNamedDilemmasStep step={step} />;
}

// My Patience Has Limits (#2620): a dilemma named and kept, so the revealed count cannot be read for another name; then
// one button for each choice of the removal.
function RevealNamedDilemmasStep({
  titles,
  chosen: options,
}: {
  titles: string[];
  chosen: NonNullable<Extract<ResolveStep, { step: 'takeDilemmas' }>['removeChosen']>;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [named, setNamed] = useState<string | null>(null);
  const chosen = picked && titles.includes(picked) ? picked : null;
  if (!named)
    return (
      <div data-testid="resolve-step-take-dilemmas" className="flex min-h-0 flex-col gap-2">
        <p className="text-sm text-text-primary">Name a dilemma: the bot reveals each copy of it in its dilemma pile</p>
        <NameChips titles={titles} what="a dilemma" chosen={chosen} onPick={setPicked} />
        <button
          type="button"
          data-testid="resolve-take-dilemmas"
          className="btn-primary w-full whitespace-nowrap text-sm"
          disabled={!chosen}
          onClick={() => chosen && setNamed(chosen)}
        >
          {chosen ? `Name ${chosen}` : 'Name a dilemma'}
        </button>
      </div>
    );
  const copies = options.copiesOf(named);
  const choices: { remove: 'none' | 'one' | 'each'; label: string; disabled: boolean }[] = [
    { remove: 'none', label: 'Remove none', disabled: false },
    { remove: 'one', label: 'Remove a copy', disabled: copies < 1 },
    {
      remove: 'each',
      label: `Lose ${options.losePoints} points: remove each copy`,
      disabled: copies < 1 || !options.canLosePoints,
    },
  ];
  return (
    <div data-testid="resolve-step-take-dilemmas" className="flex min-h-0 flex-col gap-2">
      <p className="text-sm text-text-primary">
        {`The bot reveals ${copies === 1 ? '1 copy' : `${copies} copies`} of ${named} in its dilemma pile. Remove them from the game, then the pile is shuffled`}
      </p>
      {choices.map((c) => (
        <button
          key={c.remove}
          type="button"
          data-testid={`resolve-remove-${c.remove}`}
          className="btn-primary w-full whitespace-nowrap text-sm"
          disabled={c.disabled}
          onClick={() => options.onRemove(named, c.remove)}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}

function TakeNamedDilemmasStep({ step }: { step: Extract<ResolveStep, { step: 'takeDilemmas' }> }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [mission, setMission] = useState<number | null>(null);
  const chosen = picked && step.titles.includes(picked) ? picked : null;
  const many = step.missions.length > 1;
  const at = many ? (step.missions.find((m) => m.index === mission) ?? null) : (step.missions[0] ?? null);
  return (
    <div data-testid="resolve-step-take-dilemmas" className="flex min-h-0 flex-col gap-2">
      <p className="text-sm text-text-primary">
        {step.removeOne
          ? "Name a dilemma: a copy of it in the bot's dilemma pile is removed from the game, and the pile is shuffled"
          : step.missions.length
            ? "Name a dilemma: each copy of it in the bot's dilemma pile goes beneath your completed mission"
            : "Name a dilemma: you have no completed mission, so no copy moves, and the bot's dilemma pile is shuffled"}
      </p>
      <NameChips titles={step.titles} what="a dilemma" chosen={chosen} onPick={setPicked} />
      {many && (
        <div className="flex min-h-0 flex-col gap-1 overflow-y-auto overscroll-contain pr-1">
          {step.missions.map((m) => (
            <DownloadOption
              key={m.mission.id}
              card={m.mission}
              on={m.index === at?.index}
              disabled={false}
              onToggle={() => setMission((i) => (i === m.index ? null : m.index))}
            />
          ))}
        </div>
      )}
      <button
        type="button"
        data-testid="resolve-take-dilemmas"
        className="btn-primary w-full whitespace-nowrap text-sm"
        disabled={!chosen || (many && !at)}
        onClick={() => chosen && step.onTake(chosen, many ? at?.index : undefined)}
      >
        {!chosen ? 'Name a dilemma' : many && !at ? 'Choose a mission' : `Name ${chosen}`}
      </button>
    </div>
  );
}

// Joachim's reveal (#2026): the revealed dilemmas, the ones to remove from the game marked, and one button.
function RevealDilemmasStep({ step }: { step: Extract<ResolveStep, { step: 'revealDilemmas' }> }) {
  if (step.beneath) return <RevealBeneathStep step={step} beneath={step.beneath} />;
  if (step.inPlace) return <RevealInPlaceStep step={step} />;
  const removed = new Set(step.removed.map((c) => c.id));
  return (
    <div data-testid="resolve-step-reveal-dilemmas" className="flex min-h-0 flex-col gap-2">
      <p className="text-sm text-text-primary">
        {step.revealed.length
          ? `Reveal the top ${step.revealed.length === 1 ? 'card' : `${step.revealed.length} cards`} of the bot's dilemma pile: ${
              step.removed.length
                ? `${step.removed.length} with a copy beneath your planet mission ${step.removed.length === 1 ? 'is' : 'are'} removed from the game`
                : 'none has a copy beneath your planet mission'
            }`
          : "You have no completed planet mission: nothing is revealed, and the bot's dilemma pile is shuffled"}
      </p>
      {step.revealed.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm text-text-primary">
          {step.revealed.map((c) => (
            <li key={c.id} data-testid="resolve-revealed-dilemma" data-removed={removed.has(c.id) || undefined}>
              {cardDisplayName(c.card)}
              {removed.has(c.id) ? ': removed from the game' : ''}
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        data-testid="resolve-reveal-dilemmas"
        className="btn-primary w-full whitespace-nowrap text-sm"
        onClick={() => step.onContinue()}
      >
        {step.revealed.length ? 'Reveal and shuffle' : 'Shuffle'}
      </button>
    </div>
  );
}

// A reveal of the bot's dilemma pile's top that moves no card (#2645, And Raise You): the cards, left on top in order.
function RevealInPlaceStep({ step }: { step: Extract<ResolveStep, { step: 'revealDilemmas' }> }) {
  return (
    <div data-testid="resolve-step-reveal-dilemmas" className="flex min-h-0 flex-col gap-2">
      <p className="text-sm text-text-primary">
        {step.revealed.length
          ? step.revealed.length === 1
            ? 'The bot reveals the top card of its dilemma pile, which stays on top'
            : `The bot reveals the top ${step.revealed.length} cards of its dilemma pile, which stay on top in this order`
          : "The bot's dilemma pile is empty: nothing is revealed"}
      </p>
      {step.revealed.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm text-text-primary">
          {step.revealed.map((c) => (
            <li key={c.id} data-testid="resolve-revealed-dilemma">
              {cardDisplayName(c.card)}
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        data-testid="resolve-reveal-dilemmas"
        className="btn-primary w-full whitespace-nowrap text-sm"
        onClick={() => step.onContinue()}
      >
        Continue
      </button>
    </div>
  );
}

// Field Studies' reveal (#2548): the top two dilemmas of the bot's pile, those that could be faced at the picked mission
// marked to go beneath it, and with more than one mission the mission; the rest stay on top of the pile.
function RevealBeneathStep({
  step,
  beneath,
}: {
  step: Extract<ResolveStep, { step: 'revealDilemmas' }>;
  beneath: NonNullable<Extract<ResolveStep, { step: 'revealDilemmas' }>['beneath']>;
}) {
  const [mission, setMission] = useState<number | null>(null);
  const many = beneath.missions.length > 1;
  const at = beneath.missions.find((m) => m.index === mission) ?? beneath.missions[0] ?? null;
  const placed = new Set((at?.beneath ?? []).map((c) => c.id));
  return (
    <div data-testid="resolve-step-reveal-dilemmas" className="flex min-h-0 flex-col gap-2">
      <p className="text-sm text-text-primary">
        {!step.revealed.length
          ? "The bot's dilemma pile is empty: nothing is revealed"
          : at
            ? `Reveal the top ${step.revealed.length === 1 ? 'card' : `${step.revealed.length} cards`} of the bot's dilemma pile: ${
                beneath.which
                  ? `${beneath.which} goes beneath ${cardDisplayName(at.mission.card)}, any other stays on top`
                  : `those that could be faced at ${cardDisplayName(at.mission.card)} go beneath it, the rest stay on top`
              }`
            : `You command no ${beneath.atText.replace(/^your /, '')}: the revealed cards stay on top of the bot's dilemma pile`}
      </p>
      {step.revealed.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm text-text-primary">
          {step.revealed.map((c) => (
            <li key={c.id} data-testid="resolve-revealed-dilemma" data-beneath={placed.has(c.id) || undefined}>
              {cardDisplayName(c.card)}
              {placed.has(c.id) ? ': beneath the mission' : ': stays on top'}
            </li>
          ))}
        </ul>
      )}
      {many && (
        <div className="flex min-h-0 flex-col gap-1 overflow-y-auto overscroll-contain pr-1">
          {beneath.missions.map((m) => (
            <DownloadOption
              key={m.mission.id}
              card={m.mission}
              on={m.index === at?.index}
              disabled={false}
              onToggle={() => setMission(m.index)}
            />
          ))}
        </div>
      )}
      <button
        type="button"
        data-testid="resolve-reveal-dilemmas"
        className="btn-primary w-full whitespace-nowrap text-sm"
        onClick={() => step.onContinue(many ? at?.index : undefined)}
      >
        {placed.size ? 'Reveal and place' : 'Reveal'}
      </button>
    </div>
  );
}

// The unchosen dilemmas of step 2.e (#2177), or the dilemma stack (#2187): the cards as a row, a hold previews one, and
// the button ends the step.
function ExamineDilemmasStep({ step }: { step: Extract<ResolveStep, { step: 'examineDilemmas' }> }) {
  return (
    <div data-testid="resolve-step-examine-dilemmas" className="flex min-h-0 min-w-0 flex-col gap-2">
      <p className="text-sm text-text-primary">
        {step.pileTop
          ? step.cards.length
            ? 'Examine the top of the dilemma pile'
            : 'No dilemma to examine'
          : step.top
            ? 'Examine the top card of the dilemma stack'
            : step.bottom
              ? 'Examine the bottom card of the dilemma stack'
              : step.stack
                ? step.cards.length
                  ? 'Examine the dilemma stack'
                  : 'No dilemma is left in the stack'
                : step.cards.length
                  ? 'Examine the unchosen dilemmas'
                  : 'No unchosen dilemma is left to examine'}
      </p>
      <div
        data-testid="resolve-examine-dilemmas-cards"
        className="flex min-w-0 gap-1 overflow-x-auto overscroll-contain pb-1 pt-1.5 pr-1.5"
      >
        {step.cards.map((c) => (
          <HandOption key={c.id} instance={c} order={null} badge={false} testId="resolve-examined-dilemma" onToggle={() => {}} />
        ))}
      </div>
      <button
        type="button"
        data-testid="resolve-examine-dilemmas"
        className="btn-primary w-full whitespace-nowrap text-sm"
        onClick={() => step.onContinue()}
      >
        Done
      </button>
    </div>
  );
}

// "Destroy an event." (#2014): the events in play as a row, a tap picks one (another tap moves the pick), and the
// button destroys it. With no event in play it says so, and Done uses the order with no effect.
// With the carousel (#2383) the event is picked there, labelled with its place, and Confirm destroys it.
function DestroyEventStep({ step, carousel }: { step: Extract<ResolveStep, { step: 'destroyEvent' }>; carousel?: StepCarousel }) {
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = picked && step.events.some((c) => c.id === picked) ? picked : null;
  if (!step.events.length)
    return (
      <div data-testid="resolve-step-destroy-event" className="flex min-h-0 flex-col gap-2">
        <p className="text-sm text-text-primary">No event to destroy</p>
        <button
          type="button"
          data-testid="resolve-destroy-event"
          className="btn-primary w-full whitespace-nowrap text-sm"
          onClick={() => step.onDestroy()}
        >
          Done
        </button>
      </div>
    );
  return (
    <div data-testid="resolve-step-destroy-event" className="flex min-h-0 min-w-0 flex-col gap-2">
      {carousel?.open && (
        <StepChoiceCarousel
          carousel={carousel}
          cards={step.events}
          picks={chosen ? [chosen] : []}
          onPicks={(ids) => setPicked(ids[0] ?? null)}
          choice={{
            task: 'Destroy an event',
            count: 1,
            labelOf: (c) => step.placeOf?.(c.id),
            confirm: (ids) => {
              const event = step.events.find((c) => c.id === ids[0]);
              return event ? `Destroy ${cardDisplayName(event.card)}` : 'Destroy';
            },
            onConfirm: (ids) => step.onDestroy(ids[0]),
          }}
        />
      )}
      <p className="text-sm text-text-primary">Destroy an event</p>
      <div data-testid="resolve-destroy-event-cards" className="flex min-w-0 gap-1 overflow-x-auto overscroll-contain pb-1 pt-1.5 pr-1.5">
        {step.events.map((c) => (
          <HandOption
            key={c.id}
            instance={c}
            order={chosen === c.id ? 0 : null}
            badge={false}
            pickedLabel="chosen"
            testId="resolve-destroy-event-card"
            onToggle={() => setPicked(chosen === c.id ? null : c.id)}
          />
        ))}
      </div>
      <button
        type="button"
        data-testid="resolve-destroy-event"
        className="btn-primary w-full whitespace-nowrap text-sm"
        disabled={!chosen}
        onClick={() => chosen && step.onDestroy(chosen)}
      >
        {chosen ? `Destroy ${cardDisplayName(step.events.find((c) => c.id === chosen)!.card)}` : 'Choose an event'}
      </button>
    </div>
  );
}

// The exchange with the top of the draw deck (#2023): the hand as a row, a tap picks one card (another tap moves the
// pick), and the button puts it on top and takes the top card. With an empty hand or deck it says so, and Done ends
// the order with no effect.
function ExchangeTopStep({ step }: { step: Extract<ResolveStep, { step: 'exchangeTop' }> }) {
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = step.hand.some((c) => c.id === picked) ? picked : null;
  if (!step.hand.length || !step.deck)
    return (
      <div data-testid="resolve-step-exchange-top" className="flex min-h-0 flex-col gap-2">
        <p className="text-sm text-text-primary">
          {step.hand.length ? 'Your draw deck is empty: no card to exchange' : 'Your hand is empty: no card to exchange'}
        </p>
        <button
          type="button"
          data-testid="resolve-exchange-top"
          className="btn-primary w-full whitespace-nowrap text-sm"
          onClick={() => step.onExchange()}
        >
          Done
        </button>
      </div>
    );
  return (
    <div data-testid="resolve-step-exchange-top" className="flex min-h-0 min-w-0 flex-col gap-2">
      <p className="text-sm text-text-primary">Exchange a card in hand with the top card of your deck</p>
      <div data-testid="resolve-hand" className="flex min-w-0 gap-1 overflow-x-auto overscroll-contain pb-1 pt-1.5 pr-1.5">
        {step.hand.map((c) => (
          <HandOption
            key={c.id}
            instance={c}
            order={c.id === chosen ? 0 : null}
            badge={false}
            pickedLabel="to the top"
            onToggle={() => setPicked((id) => (id === c.id ? null : c.id))}
          />
        ))}
      </div>
      <button
        type="button"
        data-testid="resolve-exchange-top"
        className="btn-primary w-full whitespace-nowrap text-sm"
        disabled={chosen === null}
        onClick={() => chosen && step.onExchange(chosen)}
      >
        {chosen ? `Put ${cardDisplayName(step.hand.find((c) => c.id === chosen)!.card)} on top` : 'Choose a card'}
      </button>
    </div>
  );
}

// The removal of a dilemma (#2013): the dilemmas with no card on them as a list, a tap picks one (another tap moves
// the pick), and the button removes it from the game. With none it says so, and Done ends the order.
// With the carousel (#2383) the dilemma is picked there, labelled with its place, and Confirm removes it.
function RemoveDilemmaStep({ step, carousel }: { step: Extract<ResolveStep, { step: 'removeDilemma' }>; carousel?: StepCarousel }) {
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = step.cards.some((c) => c.id === picked) ? picked : null;
  return (
    <div data-testid="resolve-step-remove-dilemma" className="flex min-h-0 flex-col gap-2">
      {carousel?.open && (
        <StepChoiceCarousel
          carousel={carousel}
          cards={step.cards}
          picks={chosen ? [chosen] : []}
          onPicks={(ids) => setPicked(ids[0] ?? null)}
          choice={{
            task: step.what?.task ?? 'Choose a dilemma with no cards on it to remove from the game',
            count: 1,
            labelOf: (c) => step.placeOf?.(c.id),
            confirm: () => 'Remove from the game',
            onConfirm: (ids) => step.onRemove(ids[0]),
          }}
        />
      )}
      <p className="text-sm text-text-primary">
        {step.cards.length
          ? (step.what?.task ?? 'Choose a dilemma with no cards on it in your core or on your mission to remove from the game')
          : (step.what?.none ?? 'No dilemma with no cards on it is in your core or on your missions: nothing to remove.')}
      </p>
      {step.cards.length > 0 && (
        <>
          <div className="flex min-h-0 flex-col gap-1 overflow-y-auto overscroll-contain pr-1">
            {step.cards.map((c) => (
              <DownloadOption
                key={c.id}
                card={c}
                on={c.id === chosen}
                disabled={false}
                onToggle={() => setPicked((id) => (id === c.id ? null : c.id))}
              />
            ))}
          </div>
          <button
            type="button"
            data-testid="resolve-remove-dilemma"
            className="btn-primary w-full whitespace-nowrap text-sm"
            disabled={!chosen}
            onClick={() => chosen && step.onRemove(chosen)}
          >
            Remove from the game
          </button>
        </>
      )}
    </div>
  );
}

// The draw-to-spend change of an attempt (#2152): a stepper from 0 to the most the draw allows, and the button.
function DrawToSpendStep({ step }: { step: Extract<ResolveStep, { step: 'drawToSpend' }> }) {
  const most = Math.max(0, Math.min(step.max, step.draw));
  const [count, setCount] = useState(most);
  const n = Math.max(0, Math.min(count, most));
  return (
    <div data-testid="resolve-step-draw-to-spend" className="flex min-h-0 flex-col gap-2">
      <p className="text-sm text-text-primary">
        Subtract up to {step.max} from the dilemmas drawn (now {step.draw}) and add as many to the total cost
      </p>
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          data-testid="resolve-draw-to-spend-minus"
          aria-label="One fewer"
          className="btn-icon-sm"
          disabled={n <= 0}
          onClick={() => setCount(n - 1)}
        >
          −
        </button>
        <span data-testid="resolve-draw-to-spend-count" className="w-6 text-center text-lg font-semibold text-text-primary">
          {n}
        </span>
        <button
          type="button"
          data-testid="resolve-draw-to-spend-plus"
          aria-label="One more"
          className="btn-icon-sm"
          disabled={n >= most}
          onClick={() => setCount(n + 1)}
        >
          +
        </button>
      </div>
      <button
        type="button"
        data-testid="resolve-draw-to-spend"
        className="btn-primary w-full whitespace-nowrap text-sm"
        onClick={() => step.onApply(n)}
      >
        Draw −{n}, spend +{n}
      </button>
    </div>
  );
}

// The search of the dilemma pile (#2152): the pile as a list, a tap picks one, and the button puts it on top of the
// shuffled pile. With an empty pile it says so, and the button only shuffles.
// With the carousel (#2382) the pick is made there, and its Confirm shuffles and places it.
// Machinations (#2664) and the Temporal Thieves (#2911): the dilemmas of another cost are shown but cannot be picked; with none that qualifies, the
// button only shuffles. The chosen one goes to the front of the dilemma stack.
function searchChoosable(step: Extract<ResolveStep, { step: 'searchDilemmaPile' }>): CardInstance[] {
  return step.choosable ? step.cards.filter((c) => step.choosable!.includes(c.id)) : step.cards;
}

function SearchDilemmaPileStep({ step, carousel }: { step: Extract<ResolveStep, { step: 'searchDilemmaPile' }>; carousel?: StepCarousel }) {
  const [picked, setPicked] = useState<string | null>(null);
  const choosable = searchChoosable(step);
  const chosen = choosable.some((c) => c.id === picked) ? picked : null;
  const task = step.toStack
    ? 'Choose a dilemma to place on top of your dilemma stack'
    : 'Choose a dilemma to place on top of your shuffled dilemma pile';
  const confirm = step.toStack ? 'Shuffle and place on the stack' : 'Shuffle and place on top';
  return (
    <div data-testid="resolve-step-search-dilemma-pile" className="flex min-h-0 flex-col gap-2">
      {carousel?.open && (
        <StepChoiceCarousel
          carousel={carousel}
          cards={choosable}
          picks={chosen ? [chosen] : []}
          onPicks={(ids) => setPicked(ids[0] ?? null)}
          choice={{
            task,
            count: 1,
            confirm: () => confirm,
            onConfirm: (ids) => step.onChoose(ids[0]),
          }}
        />
      )}
      <p className="text-sm text-text-primary">
        {!step.cards.length
          ? 'Your dilemma pile is empty: nothing to choose.'
          : choosable.length
            ? task
            : 'No dilemma in your dilemma pile has a cost the search allows: nothing to choose.'}
      </p>
      {step.cards.length > 0 && (
        <div className="flex min-h-0 flex-col gap-1 overflow-y-auto overscroll-contain pr-1">
          {step.cards.map((c) => (
            <DownloadOption
              key={c.id}
              card={c}
              on={c.id === chosen}
              disabled={!choosable.includes(c)}
              onToggle={() => setPicked((id) => (id === c.id ? null : c.id))}
            />
          ))}
        </div>
      )}
      <button
        type="button"
        data-testid="resolve-search-dilemma-pile"
        className="btn-primary w-full whitespace-nowrap text-sm"
        disabled={choosable.length > 0 && !chosen}
        onClick={() => step.onChoose(chosen ?? undefined)}
      >
        {choosable.length ? confirm : 'Shuffle'}
      </button>
    </div>
  );
}

// A "may" change of the attempt's spend (#2152): the clause and its button, disabled with the reason when it cannot
// apply; the panel's Done skips it.
function AttemptChangeStep({ step }: { step: Extract<ResolveStep, { step: 'attemptChange' }> }) {
  return (
    <div data-testid="resolve-step-attempt-change" className="flex min-h-0 flex-col gap-2">
      <p className="text-sm text-text-primary">
        <IconText text={step.text} />
      </p>
      {step.blocked && (
        <p className="text-xs text-text-muted">
          <IconText text={step.blocked} />
        </p>
      )}
      <button
        type="button"
        data-testid="resolve-attempt-change"
        className="btn-primary w-full whitespace-nowrap text-sm"
        disabled={!!step.blocked}
        onClick={step.onApply}
      >
        {step.action}
      </button>
    </div>
  );
}

// The placement of a ship at a mission (#2021): the missions as a list, a tap picks one (another tap moves the pick),
// and the button places the ship there. With no ship or no mission it says so, and Done ends the order.
function PlaceShipStep({ step: given }: { step: Extract<ResolveStep, { step: 'placeShip' }> }) {
  // A pick of the ship first (#2559), when there is more than one: its missions are those of the ship picked.
  const [shipId, setShipId] = useState<string | null>(given.ship?.id ?? null);
  const pickedShip = given.ships && !given.ship ? given.ships.find((s) => s.id === shipId) : undefined;
  const step = pickedShip && given.missionsOf ? { ...given, ship: pickedShip, missions: given.missionsOf(pickedShip.id) } : given;
  const [picked, setPicked] = useState<number | null>(step.missions.some((m) => m.index === step.picked) ? step.picked! : null);
  const chosen = step.missions.find((m) => m.index === picked) ?? null;
  const shipName = step.ship ? (step.cardText ?? cardDisplayName(step.ship.card)) : '';
  if (given.ships && given.ships.length > 1 && !pickedShip)
    return (
      <div data-testid="resolve-step-place-ship" className="flex min-h-0 flex-col gap-2">
        <p className="text-sm text-text-primary">Choose {given.shipText ?? 'a ship'}</p>
        <div className="flex min-h-0 flex-col gap-1 overflow-y-auto overscroll-contain pr-1">
          {given.ships.map((s) => (
            <DownloadOption key={s.id} card={s} on={false} disabled={false} onToggle={() => setShipId(s.id)} />
          ))}
        </div>
      </div>
    );
  const at = step.beneath ? 'beneath' : 'at';
  if (!step.ship || !step.missions.length)
    return (
      <div data-testid="resolve-step-place-ship" className="flex min-h-0 flex-col gap-2">
        <p className="text-sm text-text-primary">
          {given.ships && !given.ships.length
            ? `You have no ${given.shipText?.replace(/^your /, '') ?? 'ship'}: no ship to place`
            : step.ship
              ? `No mission to place ${shipName} ${at}`
              : step.beneath
                ? 'No dilemma to place'
                : 'This card was aboard no ship: no ship to place'}
        </p>
        <button
          type="button"
          data-testid="resolve-place-ship"
          className="btn-primary w-full whitespace-nowrap text-sm"
          onClick={() => step.onPlace(undefined, given.ships ? step.ship?.id : undefined)}
        >
          Done
        </button>
      </div>
    );
  return (
    <div data-testid="resolve-step-place-ship" className="flex min-h-0 flex-col gap-2">
      <p className="text-sm text-text-primary">
        Place {shipName} {at} {step.atText}
      </p>
      <div className="flex min-h-0 flex-col gap-1 overflow-y-auto overscroll-contain pr-1">
        {step.missions.map((m) => (
          <DownloadOption
            key={m.mission.id}
            card={m.mission}
            on={m.index === chosen?.index}
            disabled={false}
            onToggle={() => setPicked((i) => (i === m.index ? null : m.index))}
          />
        ))}
      </div>
      <button
        type="button"
        data-testid="resolve-place-ship"
        className="btn-primary w-full whitespace-nowrap text-sm"
        disabled={!chosen}
        onClick={() => chosen && step.onPlace(chosen.index, given.ships ? step.ship?.id : undefined)}
      >
        {chosen ? `Place ${at} ${cardDisplayName(chosen.mission.card)}` : 'Choose a mission'}
      </button>
    </div>
  );
}

// The score of a played card (#1812): the points, and one button that adds them to the score.
function ScoreStep({ step }: { step: Extract<ResolveStep, { step: 'score' }> }) {
  return (
    <div data-testid="resolve-step-score" className="flex min-h-0 flex-col gap-2">
      {/* A loss of points (#2402, Homeward Bound's "lose 5 points") reads as one. */}
      <p className="text-sm text-text-primary">{step.points < 0 ? `Lose ${-step.points} points` : `Score ${step.points} points`}</p>
      <button type="button" data-testid="resolve-score" className="btn-primary w-full whitespace-nowrap text-sm" onClick={step.onScore}>
        {step.points < 0 ? `Lose ${-step.points}` : `Score ${step.points}`}
      </button>
    </div>
  );
}

// The examine of a played card (#1809): the examined cards as a row, a tap takes a card that passes the test up
// to `max` (a second tap puts it back), the rest in the order for the bottom, and one button that applies both.
// Its picks are its own state, so a new subject, which remounts it, starts with none taken.
// With the carousel (#2382) the take is picked there, the cards that fail the test greyed. With two cards or more
// left, Confirm goes back to the panel for their order; with fewer it applies both, as the button does.
function ExamineTakeStep({ step, carousel }: { step: Extract<ResolveStep, { step: 'examineTake' }>; carousel?: StepCarousel }) {
  const examinedIds = step.examined.map((c) => c.id);
  const [taken, setTaken] = useState<string[]>([]);
  const [order, setOrder] = useState<string[]>(examinedIds);
  const byId = new Map(step.examined.map((c) => [c.id, c]));
  const picked = taken.filter((id) => byId.has(id));
  // The rest in the chosen order, then any examined card the order does not hold yet.
  const restOf = (picks: string[]) =>
    [...order, ...examinedIds.filter((id) => !order.includes(id))].filter((id) => byId.has(id) && !picks.includes(id));
  const rest = restOf(picked);
  const end = step.toTop ? 'top' : 'bottom';
  const applyLabel = (picks: string[], left: number) =>
    step.shuffled
      ? `Take ${picks.length}, shuffle ${left} into the deck`
      : step.restEach
        ? picks.length
          ? `Take ${picks.length}, place the rest`
          : 'Place the rest'
        : picks.length
          ? `Take ${picks.length}, place ${left} on ${end}`
          : `Place ${left} on ${end}`;
  const restEachFooter = step.restEach
    ?.map(
      (place, i) =>
        `${i === 0 ? 'The first' : i === 1 ? 'the second' : `card ${i + 1}`} ${place === 'bottom' ? 'goes on the bottom of your deck' : 'is removed from the game'}`,
    )
    .join(', ');
  const toggle = (id: string) => {
    if (picked.includes(id)) {
      setTaken(picked.filter((i) => i !== id));
      setOrder([...rest, id]);
    } else if (step.max === 1) {
      setTaken([id]);
      setOrder([...rest.filter((i) => i !== id), ...picked]);
    } else if (picked.length < step.max) {
      setTaken([...picked, id]);
      setOrder(rest.filter((i) => i !== id));
    }
  };
  const shift = (from: number, to: number) => setOrder(arrayMove(rest, from, to));
  const n = step.examined.length;
  const take =
    step.max === 0
      ? 'no card to take'
      : step.max === 1
        ? `take ${step.testText ?? 'one'}`
        : step.min === step.max
          ? `take ${step.max}`
          : `take up to ${step.max}`;
  return (
    <div data-testid="resolve-step-examine" className="flex min-h-0 min-w-0 flex-col gap-2">
      {carousel?.open && (
        <StepChoiceCarousel
          carousel={carousel}
          cards={step.examined}
          picks={picked}
          onPicks={setTaken}
          choice={{
            task: `The top ${n === 1 ? 'card' : `${n} cards`} of your draw deck${step.reveal ? ', revealed' : ''}: ${take}`,
            count: step.max,
            min: step.min,
            unavailable: (c) => !step.takes(c),
            labelOf: (c) => (step.takes(c) ? undefined : 'Cannot be taken'),
            confirm: (picks) => {
              const left = restOf(picks).length;
              return left > 1 && !step.shuffled ? `Take ${picks.length}, then order the ${end}` : applyLabel(picks, left);
            },
            onConfirm: (picks) =>
              restOf(picks).length > 1 && !step.shuffled ? carousel.setOpen(false) : step.onApply(picks, restOf(picks)),
          }}
        />
      )}
      <p className="text-sm text-text-primary">
        {n === 0
          ? step.shuffled
            ? 'There is no card to examine.'
            : 'Your draw deck is empty: nothing to examine.'
          : `The top ${n === 1 ? 'card' : `${n} cards`} of your draw deck${step.reveal ? ', revealed' : ''}: ${take}`}
      </p>
      <div data-testid="resolve-examined" className="flex min-w-0 gap-1 overflow-x-auto overscroll-contain pb-1 pt-1.5 pr-1.5">
        {step.examined.map((c) => (
          <HandOption
            key={c.id}
            instance={c}
            testId="resolve-examine-card"
            order={picked.includes(c.id) ? picked.indexOf(c.id) : null}
            badge={false}
            pickedLabel="to take into hand"
            disabled={!step.takes(c) || step.max === 0}
            onToggle={() => toggle(c.id)}
          />
        ))}
      </div>
      {rest.length > 0 && !step.shuffled && (
        <BottomOrder
          ids={rest}
          nameOf={(id) => cardDisplayName(byId.get(id)!.card)}
          onShift={shift}
          {...(step.toTop ? { testId: 'resolve-order-top', footer: 'The first goes on top.' } : {})}
          {...(restEachFooter ? { footer: `${restEachFooter}.` } : {})}
        />
      )}
      <button
        type="button"
        data-testid="resolve-examine-apply"
        className="btn-primary w-full text-sm leading-tight"
        disabled={picked.length < step.min || picked.length > step.max}
        onClick={() => step.onApply(picked, rest)}
      >
        {applyLabel(picked, rest.length)}
      </button>
    </div>
  );
}

// The examine that puts the cards back (#2017): the examined cards as a row, the order for the top, and for
// `'topOrBottom'` the order for the bottom. A tap on a card puts it on the very top for `'topOrdered'`, and moves it
// between the top and the bottom for `'topOrBottom'`. Every card starts on top, in the order of the deck.
function ExamineReplaceStep({ step }: { step: Extract<ResolveStep, { step: 'examineReplace' }> }) {
  const examinedIds = step.examined.map((c) => c.id);
  const byId = new Map(step.examined.map((c) => [c.id, c]));
  const [order, setOrder] = useState<string[]>(examinedIds);
  const [bottomIds, setBottomIds] = useState<string[]>([]);
  const known = [...order, ...examinedIds.filter((id) => !order.includes(id))].filter((id) => byId.has(id));
  const bottom = bottomIds.filter((id) => byId.has(id));
  const top = known.filter((id) => !bottom.includes(id));
  const toggle = (id: string) => {
    if (step.rest === 'topOrdered') setOrder([id, ...known.filter((i) => i !== id)]);
    else if (bottom.includes(id)) setBottomIds(bottom.filter((i) => i !== id));
    else setBottomIds([...bottom, id]);
  };
  const shiftTop = (from: number, to: number) => setOrder([...arrayMove(top, from, to), ...bottom]);
  const shiftBottom = (from: number, to: number) => setBottomIds(arrayMove(bottom, from, to));
  const name = (id: string) => cardDisplayName(byId.get(id)!.card);
  const n = step.examined.length;
  const what = n === 1 ? 'card' : `${n} cards`;
  const task =
    step.rest === 'topOrdered'
      ? 'put them back on top in any order'
      : n === 1
        ? 'place it on the top or the bottom'
        : 'place each on the top or the bottom';
  const label = [
    top.length ? `Put ${top.length} back on top` : '',
    bottom.length ? `${top.length ? 'place' : 'Place'} ${bottom.length} on bottom` : '',
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <div data-testid="resolve-step-examine-replace" className="flex min-h-0 min-w-0 flex-col gap-2">
      <p className="text-sm text-text-primary">
        <IconText
          text={
            step.dilemmaPile
              ? n === 0
                ? 'The dilemma pile is empty: nothing to examine.'
                : `The ${step.dilemmaPile} ${what} of the dilemma pile: ${task}`
              : n === 0
                ? 'Your draw deck is empty: nothing to examine.'
                : step.andBottom
                  ? `The ${what} of the top and the bottom of your draw deck: ${task}`
                  : `The top ${what} of your draw deck: ${task}`
          }
        />
      </p>
      <div data-testid="resolve-examined" className="flex min-w-0 gap-1 overflow-x-auto overscroll-contain pb-1 pt-1.5 pr-1.5">
        {step.examined.map((c) => (
          <HandOption
            key={c.id}
            instance={c}
            testId="resolve-examine-card"
            order={bottom.includes(c.id) ? bottom.indexOf(c.id) : null}
            badge={false}
            pickedLabel="to the bottom"
            onToggle={() => toggle(c.id)}
          />
        ))}
      </div>
      {top.length > 0 && (
        <BottomOrder testId="resolve-order-top" ids={top} nameOf={name} onShift={shiftTop} footer="The first goes on top." />
      )}
      {bottom.length > 0 && <BottomOrder ids={bottom} nameOf={name} onShift={shiftBottom} />}
      <button
        type="button"
        data-testid="resolve-examine-apply"
        className="btn-primary w-full text-sm leading-tight"
        onClick={() => step.onApply(top, bottom)}
      >
        {label || 'Done'}
      </button>
    </div>
  );
}

// The download of a played card (#1810): the list of `DownloadChoicePanel` (#1762), the matching cards of the
// draw deck, at most `max` on, and one button that downloads them. With no match it says so and shows no
// button: Skip ends the effect. Its picks are its own state, so a new subject, which remounts it, starts with none.
// With the carousel (#2382) the cards are picked there; with more than one ship, Confirm goes back to the panel for
// the ship, and otherwise downloads, aboard the one ship if there is one.
function DownloadCardsStep({ step, carousel }: { step: Extract<ResolveStep, { step: 'downloadCards' }>; carousel?: StepCarousel }) {
  const [chosen, setChosen] = useState<string[]>([]);
  const [chosenShip, setChosenShip] = useState<string | null>(null);
  const picked = chosen.filter((id) => step.cards.some((c) => c.id === id));
  const ships = step.ships;
  const ship = ships ? (ships.find((s) => s.id === chosenShip) ?? ships[0]) : undefined;
  const noShip = !!ships && ships.length === 0;
  // A card whose pick the download's rule refuses (#2876), beside the cards picked so far.
  const refused = (id: string) => {
    if (!step.allows || picked.includes(id)) return false;
    const ids = step.max === 1 ? [id] : [...picked, id];
    return !step.allows(step.cards.filter((c) => ids.includes(c.id)));
  };
  const toggle = (id: string) =>
    setChosen(
      picked.includes(id)
        ? picked.filter((i) => i !== id)
        : refused(id)
          ? picked
          : step.max === 1
            ? [id]
            : picked.length < step.max
              ? [...picked, id]
              : picked,
    );
  const choosesShip = !!ships && ships.length > 1;
  return (
    <div data-testid="resolve-step-download-cards" className="flex min-h-0 flex-col gap-2">
      {carousel?.open && (
        <StepChoiceCarousel
          carousel={carousel}
          cards={step.cards}
          picks={picked}
          onPicks={setChosen}
          choice={{
            task: `Download ${step.testText} from your draw deck${step.placeText ? `, ${step.placeText}` : ''}`,
            count: step.max,
            // A "may" download (#2365): "Choose none" is the panel's Skip, which logs the effect as skipped.
            min: carousel.skip || step.onNone ? 0 : 1,
            labelOf: costLabel,
            ...(step.allows ? { unavailable: (c: CardInstance) => refused(c.id) } : {}),
            confirm: (picks) => (choosesShip ? 'Choose the ship' : `Download ${picks.length || ''}`.trim()),
            onConfirm: (picks) =>
              picks.length === 0
                ? step.onNone
                  ? step.onNone()
                  : carousel.skip?.()
                : choosesShip
                  ? carousel.setOpen(false)
                  : ship
                    ? step.onDownload(picks, ship.id)
                    : step.onDownload(picks),
          }}
        />
      )}
      <p className="text-sm text-text-primary">
        Download {step.testText} from your draw deck{step.placeText ? `, ${step.placeText}` : ''}
      </p>
      {step.max === 0 ? (
        <p data-testid="resolve-download-cards-zero" className="text-xs text-text-muted">
          {step.noneText ?? 'Nothing to download.'}
        </p>
      ) : noShip ? (
        <p data-testid="resolve-download-no-ship" className="text-xs text-text-muted">
          You have no ship to place it aboard.
        </p>
      ) : step.cards.length === 0 ? (
        <p data-testid="resolve-download-cards-none" className="text-xs text-text-muted">
          No card of your draw deck is {step.testText.replace(/^up to \w+ /, '')}.
        </p>
      ) : (
        <>
          <p data-testid="resolve-download-cards-summary" className="text-xs text-text-muted">
            {picked.length} of {step.max} chosen
          </p>
          <div className="flex min-h-0 flex-col gap-1 overflow-y-auto overscroll-contain pr-1">
            {step.cards.map((c) => (
              <DownloadOption
                key={c.id}
                card={c}
                on={picked.includes(c.id)}
                disabled={(step.max > 1 && !picked.includes(c.id) && picked.length >= step.max) || refused(c.id)}
                onToggle={() => toggle(c.id)}
              />
            ))}
          </div>
          {ships && ships.length > 1 && (
            <div data-testid="resolve-download-ships" className="flex flex-wrap gap-1">
              {ships.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  data-testid="resolve-download-ship"
                  data-ship-id={s.id}
                  aria-pressed={s.id === ship?.id}
                  className={`min-h-11 rounded border px-2 text-sm text-text-primary ${
                    s.id === ship?.id ? 'border-blue-400 bg-blue-500/20' : 'border-white/10'
                  }`}
                  onClick={() => setChosenShip(s.id)}
                >
                  {s.card ? cardDisplayName(s.card) : 'Ship'}
                </button>
              ))}
            </div>
          )}
          {ships && ships.length === 1 && ship && (
            <p data-testid="resolve-download-ship-only" className="text-xs text-text-muted">
              Aboard {ship.card ? cardDisplayName(ship.card) : 'the ship'}
            </p>
          )}
          <button
            type="button"
            data-testid="resolve-download-cards"
            className="btn-primary w-full text-sm leading-tight"
            disabled={picked.length === 0}
            onClick={() => (ship ? step.onDownload(picked, ship.id) : step.onDownload(picked))}
          >
            Download {picked.length || ''}
          </button>
        </>
      )}
      {step.onNone && (
        <button
          type="button"
          data-testid="resolve-download-none"
          className="min-h-11 w-full rounded border border-white/10 px-2 text-sm text-text-primary"
          onClick={step.onNone}
        >
          Download none
        </button>
      )}
    </div>
  );
}

export function ResolvingPanel({
  instance,
  hidden,
  escapeActive,
  onCore,
  onDiscard,
  onRemoveFromGame,
  onDeckBottom,
  onHand,
  onCancel,
  onViewTable,
  step,
  played,
  condition = null,
  carouselOn = false,
  count = 1,
  charge,
}: {
  instance: CardInstance;
  // The cards of the resolving zone (#2594), shown on the top card when more than one.
  count?: number;
  // The charge of the play (#3106), `ResolvingCharge`, in place of the floating chip that would cover the panel:
  // the first item of the middle column, which it opens for a panel with no step too.
  charge?: React.ReactNode;
  // During a drag: mounted, with no visibility and no pointer events.
  hidden: boolean;
  // Whether Escape reaches the panel: not while the game menu splash covers it.
  escapeActive: boolean;
  // Shown only for a core event with a "When you play this event" clause (#1796), which goes to the core.
  onCore?: () => void;
  // Absent for a recalled event (#1764), which ends removed from the game, and for a core event (#1796).
  onDiscard?: () => void;
  // Shown only for an event that removes itself from the game (`removesItselfFromGame`).
  onRemoveFromGame?: () => void;
  // Shown only for an interrupt whose order places it on the bottom of the draw deck (#2689, Warrior's Resolve).
  onDeckBottom?: () => void;
  // Shown only for an event a response put in the hand instead of destroying it (#2960, Sarin Charmer), in place of
  // Resolved → Discard.
  onHand?: () => void;
  // Absent for a played card (#1800), which has no Cancel: Skip and undo cover it. An order's before its first step (#2659).
  onCancel?: () => void;
  onViewTable: () => void;
  // The step of the event's resolve model (#1739), or none for an event the player resolves by hand.
  // Cancel shows only before the draw: once it drew, Cancel would leave the free draws in the hand.
  step?: ResolveStep;
  // The played card of a pending "when you play" effect (#1800), in place of a resolving event: its condition line and
  // its Done or Skip, never its game text (#2660).
  played?: PlayedSubject;
  // The condition line of a resolving interrupt its order drives (#2659), as a played card's `condition`.
  condition?: string | null;
  // "Choose cards in a carousel" (#2381): a step's choice of personnel on the table is made in the carousel.
  carouselOn?: boolean;
}) {
  // #2381: whether the step's carousel shows, the player's last Close or open, reset with each step, else the
  // step's default (`carouselOpensWithStep`).
  const stepKey = `${instance.id}:${step?.step ?? ''}`;
  const [choiceOpen, setChoiceOpen] = useState<boolean | null>(null);
  const [prevStepKey, setPrevStepKey] = useState(stepKey);
  if (prevStepKey !== stepKey) {
    setPrevStepKey(stepKey);
    setChoiceOpen(null);
  }
  const carouselStep = carouselOn && choosesInCarousel(step);
  const carouselShows = carouselStep && !!step && (choiceOpen ?? carouselOpensWithStep(step));
  const carousel: StepCarousel | undefined = carouselStep
    ? {
        open: carouselShows,
        setOpen: setChoiceOpen,
        hidden,
        escapeActive,
        onCancel,
        ...(played?.endable && played.skippable && !played.started ? { skip: played.onEnd } : {}),
      }
    : undefined;
  // Escape collapses the panel to the small card, and never discards the event; during a drag it does
  // nothing, as a card list panel's does. While the step's carousel shows, its Escape is the carousel's.
  useEscapeLayer(() => {
    if (!hidden) onViewTable();
  }, escapeActive && !carouselShows);
  const name = cardDisplayName(instance.card);
  const conditionLine = played ? played.condition : condition;
  const button = 'btn-primary w-full whitespace-nowrap text-sm';
  const secondary = `${button} bg-none bg-white/[0.05]`;
  return (
    <div
      className={`fixed inset-0 ${LAYER_RESOLVING_PANEL} flex items-center justify-center`}
      style={{ visibility: hidden ? 'hidden' : 'visible', pointerEvents: hidden ? 'none' : undefined }}
    >
      {/* The backdrop takes a tap and does nothing with it: the event resolves by a button. */}
      <div aria-hidden="true" className="absolute inset-0 bg-black/50" />
      <div
        role="dialog"
        aria-label={`Resolving ${name}`}
        data-testid="resolving-panel"
        className={`relative flex flex-row items-center gap-3 rounded-lg ${PANEL_SURFACE_CLASSNAME} p-3`}
        style={safeAreaMargins('top', 'right', 'bottom', 'left')}
      >
        {played ? (
          <PlayedCard
            instance={instance}
            testId="resolving-card"
            imageStyle={{ height: STEP_CARD_HEIGHT, width: 'auto', aspectRatio: `${CARD_IMAGE_WIDTH} / ${CARD_IMAGE_HEIGHT}` }}
          />
        ) : (
          <ResolvingCard
            instance={instance}
            count={count}
            testId="resolving-card"
            imageStyle={{
              height: step ? STEP_CARD_HEIGHT : PANEL_CARD_HEIGHT,
              width: 'auto',
              aspectRatio: `${CARD_IMAGE_WIDTH} / ${CARD_IMAGE_HEIGHT}`,
            }}
          />
        )}
        {(step || played || conditionLine || charge) && (
          <div className="flex min-h-0 w-64 max-w-[38vw] flex-col gap-2 self-stretch" style={{ maxHeight: PANEL_CARD_HEIGHT }}>
            {charge}
            {/* What the table checked, which the card does not say. */}
            {conditionLine && (
              <p data-testid="resolve-condition" className="text-xs text-text-muted">
                <IconText text={conditionLine} />
              </p>
            )}
            {/* A stage the table cannot show (#2660): one line from the panel, so it is never only buttons. */}
            {played && !step && (
              <p data-testid="resolve-by-hand" className="text-sm text-text-primary">
                Resolve this by hand, then tap Done
              </p>
            )}
            {/* #2382: a step of a pile's cards keeps its list; this button opens the carousel again. */}
            {carouselOn && picksPileInCarousel(step) && !carouselShows && (
              <button
                type="button"
                data-testid="resolve-carousel-open"
                className="btn-primary w-full whitespace-nowrap text-sm bg-none bg-white/[0.05]"
                onClick={() => setChoiceOpen(true)}
              >
                Choose in the carousel
              </button>
            )}
            {!step ? null : step.step === 'drawUpTo' ? (
              <DrawUpToStep key={`draw-up-to-${instance.id}`} step={step} />
            ) : step.step === 'score' ? (
              <ScoreStep step={step} />
            ) : step.step === 'fromDiscard' ? (
              <FromDiscardStep key={`from-discard-${instance.id}`} step={step} carousel={carousel} />
            ) : step.step === 'chooseSkill' ? (
              <ChooseSkillStep key={`choose-skill-${instance.id}`} step={step} />
            ) : step.step === 'chooseAffiliation' ? (
              <ChooseAffiliationStep key={`choose-affiliation-${instance.id}`} step={step} />
            ) : step.step === 'chooseOne' ? (
              <ChooseOneStep step={step} />
            ) : step.step === 'combatResult' ? (
              <CombatResultStep key={`combat-result-${instance.id}`} step={step} />
            ) : step.step === 'removeDamage' ? (
              <RemoveDamageStep key={`remove-damage-${instance.id}`} step={step} carousel={carousel} />
            ) : step.step === 'nameCard' ? (
              <NameCardStep key={`name-card-${instance.id}`} step={step} />
            ) : step.step === 'takeDilemmas' ? (
              <TakeDilemmasStep key={`take-dilemmas-${instance.id}`} step={step} />
            ) : step.step === 'revealDilemmas' ? (
              <RevealDilemmasStep step={step} />
            ) : step.step === 'examineDilemmas' ? (
              <ExamineDilemmasStep step={step} />
            ) : step.step === 'destroyEvent' ? (
              <DestroyEventStep key={`destroy-event-${instance.id}`} step={step} carousel={carousel} />
            ) : step.step === 'exchangeTop' ? (
              <ExchangeTopStep key={`exchange-top-${instance.id}`} step={step} />
            ) : step.step === 'removeDilemma' ? (
              <RemoveDilemmaStep key={`remove-dilemma-${instance.id}`} step={step} carousel={carousel} />
            ) : step.step === 'drawToSpend' ? (
              <DrawToSpendStep key={`draw-to-spend-${instance.id}`} step={step} />
            ) : step.step === 'searchDilemmaPile' ? (
              <SearchDilemmaPileStep key={`search-dilemma-pile-${instance.id}`} step={step} carousel={carousel} />
            ) : step.step === 'attemptChange' ? (
              <AttemptChangeStep step={step} />
            ) : step.step === 'placeShip' ? (
              <PlaceShipStep key={`place-ship-${instance.id}`} step={step} />
            ) : step.step === 'examineTake' ? (
              <ExamineTakeStep key={`examine-${instance.id}`} step={step} carousel={carousel} />
            ) : step.step === 'examineReplace' ? (
              <ExamineReplaceStep key={`examine-replace-${instance.id}`} step={step} />
            ) : step.step === 'downloadCards' ? (
              <DownloadCardsStep key={`download-cards-${instance.id}`} step={step} carousel={carousel} />
            ) : step.step === 'discardFromHand' ? (
              <DiscardFromHandStep key={`discard-${instance.id}`} step={step} />
            ) : step.step === 'orderCost' ? (
              <OrderCostStep key={`order-cost-${instance.id}-${step.task}`} step={step} />
            ) : step.step === 'draw' ? (
              <DrawStep key={`draw-${instance.id}`} step={step} carousel={carousel} />
            ) : step.step === 'discardDraw' ? (
              <DiscardDrawStep key={`discard-draw-${instance.id}`} step={step} />
            ) : step.step === 'download' ? (
              <DownloadStep key={`download-${instance.id}`} step={step} carousel={carousel} />
            ) : step.step === 'exchange' ? (
              <ExchangeStep key={`exchange-${instance.id}`} step={step} carousel={carousel} />
            ) : (
              <BottomStep key={`bottom-${instance.id}`} step={step} />
            )}
          </div>
        )}
        <div className="flex w-32 flex-col gap-2">
          <p className="text-xs text-text-muted">Resolving</p>
          {played?.endable && (
            <button
              type="button"
              data-testid={played.endLabel || played.started || !played.skippable ? 'resolving-done' : 'resolving-skip'}
              className={played.endLabel || played.started || !played.skippable ? button : secondary}
              onClick={played.onEnd}
            >
              {played.endLabel ?? (played.started || !played.skippable ? 'Done' : 'Skip')}
            </button>
          )}
          {onRemoveFromGame && (
            <button
              type="button"
              data-testid="resolving-remove-from-game"
              className="btn-primary w-full text-sm leading-tight"
              onClick={onRemoveFromGame}
            >
              Resolved → Remove from game
            </button>
          )}
          {onCore && (
            <button type="button" data-testid="resolving-core" className={button} onClick={onCore}>
              Resolved → Core
            </button>
          )}
          {onDeckBottom && (
            <button
              type="button"
              data-testid="resolving-deck-bottom"
              className="btn-primary w-full text-sm leading-tight"
              onClick={onDeckBottom}
            >
              Resolved → Bottom of deck
            </button>
          )}
          {onHand && (
            <button type="button" data-testid="resolving-hand" className="btn-primary w-full text-sm leading-tight" onClick={onHand}>
              Resolved → Hand
            </button>
          )}
          {onDiscard && (
            <button type="button" data-testid="resolving-discard" className={button} onClick={onDiscard}>
              Resolved → Discard
            </button>
          )}
          {onCancel && step?.step !== 'bottom' && (
            <button type="button" data-testid="resolving-cancel" className={secondary} onClick={onCancel}>
              Cancel
            </button>
          )}
          <div className="flex justify-center">
            <ViewTableButton testId="resolving-view-table" label="Hide the panel to look at the table" onClick={onViewTable} />
          </div>
        </div>
      </div>
    </div>
  );
}

// The small card of the eye button, at the right side of the screen, above the table: a tap brings the panel
// back, a hold previews the event, and it drags out like the panel's card.
// A played card (#1800) does not drag: it stands on the table.
// Beside the prompt (#1870, `raised`) it sits over the open hand's backdrop and arc, so a tap reaches it.
export function ResolvingMini({
  instance,
  onOpen,
  played = false,
  raised = false,
  count = 1,
}: {
  instance: CardInstance;
  // The cards of the resolving zone (#2594), shown on the top card when more than one.
  count?: number;
  onOpen: () => void;
  played?: boolean;
  raised?: boolean;
}) {
  return (
    <div
      className={`fixed ${raised ? LAYER_RESOLVE_PROMPT : LAYER_RESOLVING_MINI} flex flex-col items-center gap-0.5 rounded-md bg-black/60 p-1`}
      style={{ right: 8, top: '30%', ...safeAreaMargins('right') }}
    >
      <span className="text-[9px] uppercase tracking-wide leading-3 text-text-secondary">Resolving</span>
      {played ? (
        <PlayedCard
          instance={instance}
          testId="resolving-mini"
          onTap={onOpen}
          imageStyle={{ width: RESOLVING_MINI_WIDTH, height: MINI_HEIGHT }}
        />
      ) : (
        <ResolvingCard
          instance={instance}
          count={count}
          testId="resolving-mini"
          onTap={onOpen}
          imageStyle={{ width: RESOLVING_MINI_WIDTH, height: MINI_HEIGHT }}
        />
      )}
    </div>
  );
}
