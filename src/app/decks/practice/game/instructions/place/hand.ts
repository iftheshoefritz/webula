// The place of the cards of the hand (`fromHand`, #2354, #3231): its run, its prompt and the records it owns, of the
// game half of `place` (`game/instructions/place/`). A place of "the same number" of cards (#2916, Jadzia Dax) reads the
// effect's draws so far (`withDrawnCount`).

import { handCount, type Instruction, type PlaceInstruction } from '../../../../../../lib/effectSteps';
import type { ResolveStep } from '../../../ResolvingPanel';
import { cardsCountText, cardsText } from '../../../logWords';
import { moveCards } from '../../move';
import { aboardShipOf, handPlaceCandidates, headquartersDestinationsOf, hqOptsOf, titledMissionOf } from '../../placeTo';
import { type EffectStepRecord, isIndex, isNames } from '../../record/entries';
import { cardName, missionName } from '../../record/entryFor';
import type { PromptContext, RecordSpec } from '../stage';
import { placeOnDrawDeckTop } from './deckTop';
import { missionPickPrompt } from './missionPick';
import type { PlaceArgs, PlaceRan } from './run';

/** The cards the draws of `records` drew (#2916): a draw stage's lead and the draws after a stage's lead. */
export const drawnCountOf = (records: readonly EffectStepRecord[]): number =>
  records.reduce((sum, r) => sum + (r.step === 'draw' && 'count' in r ? r.count : 0) + (r.drew ?? 0), 0);

/**
 * A place of `fromHand` with `perDrawn` (#2916, Jadzia Dax's "then place the same number of cards from hand on the
 * bottom of your deck") with its count read from the effect's records so far; any other instruction as it is.
 */
export const withDrawnCount = <S extends Instruction>(step: S, records: () => readonly EffectStepRecord[]): S =>
  step.kind === 'place' && step.of.kind === 'fromHand' && step.of.perDrawn
    ? { ...step, of: { ...step.of, count: drawnCountOf(records()) } }
    : step;

/**
 * A place of the cards of the hand the player picks (`fromHand`, #2354): the table after it and its record
 * (`runPlace`), or null for another pair.
 */
export function runHandPlace(args: PlaceArgs): PlaceRan | null {
  const { table, source, step, pick, pair } = args;
  if (pair === 'fromHand>beneathMission' && step.of.kind === 'fromHand' && step.to.kind === 'beneathMission' && 'title' in step.to) {
    // Obol (#2909): "place a card from hand beneath your Ferenginar", the cards the player picks, 0 to `count` with
    // `upTo`, beneath the first slot of the player's mission of that card title. With none, the hand offers no candidate
    // and the place has no effect (Glossary › actions › Effects, p. 15).
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    const n = handCount(step.of, pick.candidates.length);
    if (ids.length !== pick.ids.length || !ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
    if (step.of.upTo ? ids.length > n : ids.length !== n) return null;
    const slot = titledMissionOf(table, step.to.title);
    const picked = slot >= 0 ? (ids as string[]) : [];
    const moved = picked.length
      ? moveCards(table, picked, { to: { zone: 'missionPile', missionIndex: slot, pile: 'underMission' } })
      : table;
    if (!moved) return null;
    return {
      table: moved,
      record: {
        step: 'cardsBeneath',
        cards: picked.map((id) => cardName(table, id)),
        ...(slot >= 0 ? { mission: missionName(table, slot) } : {}),
      },
    };
  }
  if (pair === 'fromHand>drawDeckTop' && step.of.kind === 'fromHand') {
    // William Gardner (#2909): "place a card from hand on top of its owner's deck", the cards the player picks, `count`
    // of them or the whole hand when it holds fewer, the first picked on top. The hand's cards are the player's own.
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    const n = handCount(step.of, pick.candidates.length);
    if (ids.length !== pick.ids.length || ids.length !== n || !ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
    const moved = n ? placeOnDrawDeckTop(table, ids as string[]) : table;
    if (!moved) return null;
    return { table: moved, record: { step: 'bottom', count: n, top: true } };
  }
  if (pair === 'fromHand>aboardThis' && step.of.kind === 'fromHand') {
    // U.S.S. Voyager Home Away From Home, U.S.S. Bellerophon Conference Host (#2909): "When you play this ship, you may
    // place … from your hand aboard this ship", the cards the player picks, 0 to `count` with `upTo`, into the crew of
    // the played ship. A place is no play (Glossary › play and place, p. 18): no cost. With the ship gone, nothing moves.
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    const n = handCount(step.of, pick.candidates.length);
    if (ids.length !== pick.ids.length || !ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
    if (step.of.upTo ? ids.length > n : ids.length !== n) return null;
    const ship = source === undefined ? undefined : table.missions.flatMap((slot) => slot.ships).find((c) => c.id === source);
    if (!ids.length || !ship) return { table, record: { step: 'atHeadquarters', cards: [] } };
    const picked = ids as string[];
    const moved = moveCards(table, picked, { to: { zone: 'crew', shipId: ship.id } });
    if (!moved) return null;
    return {
      table: moved,
      record: { step: 'atHeadquarters', cards: picked.map((id) => cardName(table, id)), ship: cardName(table, ship.id) },
    };
  }
  if (pair === 'fromHand>drawDeckBottom' && step.of.kind === 'fromHand') {
    // Miracle Working, Optimism (#2354): the cards of the hand the player picks, `count` of them or the whole hand when
    // it holds fewer, one after another to the bottom of the draw deck, so the last picked is at the very bottom.
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    const n = handCount(step.of, pick.candidates.length);
    if (ids.length !== pick.ids.length || ids.length !== n || !ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
    const moved = n ? moveCards(table, ids as string[], { to: 'drawDeck', position: 'bottom' }) : table;
    if (!moved) return null;
    return { table: moved, record: { step: 'bottom', count: n } };
  }
  if (pair === 'fromHand>onThis' && step.of.kind === 'fromHand') {
    // Watch Dog (#2516): "Order - Place an interrupt from hand on this event." The cards of the hand the player picks,
    // `count` of them or all that pass the test when fewer do, onto the order's card while it is in the core: its
    // `placedOn`. Glossary › play and place (p. 18): "If a card you place on an event comes from anywhere under a player's
    // command, it remains under that player's command", and it is not played. A pick of none places none.
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    const n = handCount(step.of, pick.candidates.length);
    if (ids.length !== pick.ids.length || ids.length !== n || !ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
    if (!n) return { table, record: { step: 'handOnThis', cards: [] } };
    if (source === undefined || !table.core.some((c) => c.id === source)) return null;
    const moved = moveCards(table, ids as string[], { to: { zone: 'on', targetId: source } });
    if (!moved) return null;
    return {
      table: moved,
      record: { step: 'handOnThis', cards: (ids as string[]).map((id) => cardName(table, id)), on: cardName(table, source) },
    };
  }
  if (pair === 'fromHand>headquarters' && step.of.kind === 'fromHand' && step.to.kind === 'headquarters') {
    // Common Ground (#2547): the card of the hand the player picks, 0 to `count` with `upTo`, on the headquarters
    // destination the player picks (`at`), the first by default. A place, not a play: no cost, and no `played` event.
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    const n = handCount(step.of, pick.candidates.length);
    if (ids.length !== pick.ids.length || !ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
    if (step.of.upTo ? ids.length > n : ids.length !== n) return null;
    if (!ids.length) return { table, record: { step: 'atHeadquarters', cards: [] } };
    const picked = ids as string[];
    const cards = picked.map((id) => table.hand.find((c) => c.id === id)!);
    const destinations = headquartersDestinationsOf(table, cards, hqOptsOf(step.to));
    const at = pick.at;
    const to =
      at?.missionIndex !== undefined
        ? destinations.find((d) => d.kind === 'headquarters' && d.missionIndex === at.missionIndex)
        : at?.shipId !== undefined
          ? destinations.find((d) => d.kind === 'aboard' && d.shipId === at.shipId)
          : destinations[0];
    if (!to) return null;
    const moved = moveCards(table, picked, {
      to:
        to.kind === 'headquarters'
          ? { zone: 'missionPile', missionIndex: to.missionIndex, pile: 'awayTeam' }
          : { zone: 'crew', shipId: to.shipId },
    });
    if (!moved) return null;
    return {
      table: moved,
      record: {
        step: 'atHeadquarters',
        cards: picked.map((id) => cardName(table, id)),
        ...(to.kind === 'headquarters' ? { mission: missionName(table, to.missionIndex) } : { ship: cardName(table, to.shipId) }),
      },
    };
  }
  if (pair === 'fromHand>aboardShip' && step.of.kind === 'fromHand' && step.to.kind === 'aboardShip') {
    // Forcing Their Way (#2605): the card of the hand the player picks, aboard the player's ship of the card title. With
    // no such ship the hand offers no candidate, and the place has no effect (Glossary › actions › Effects, p. 15).
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    const n = handCount(step.of, pick.candidates.length);
    if (ids.length !== pick.ids.length || !ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
    if (step.of.upTo ? ids.length > n : ids.length !== n) return null;
    const ship = aboardShipOf(table, step.to);
    if (!ids.length || !ship) return { table, record: { step: 'atHeadquarters', cards: [] } };
    const picked = ids as string[];
    const moved = moveCards(table, picked, { to: { zone: 'crew', shipId: ship.id } });
    if (!moved) return null;
    return {
      table: moved,
      record: { step: 'atHeadquarters', cards: picked.map((id) => cardName(table, id)), ship: cardName(table, ship.id) },
    };
  }
  return null;
}

/** The prompt of a place of the hand (`fromHand`). */
export function handPrompt(step: PlaceInstruction, ctx: PromptContext): ResolveStep | undefined {
  const to = step.to;
  const { table, send, pendingOrder, pendingTrigger, steps } = ctx;
  const picked = missionPickPrompt(step, ctx);
  if (picked) return picked;
  // The cards of the hand the player picks, to the bottom of the draw deck (#2354, Miracle Working, Optimism): the
  // panel of the one-card kind `bottomFromHand` it replaced.
  if (step.of.kind === 'fromHand' && to.kind === 'drawDeckBottom') {
    const hand = handPlaceCandidates(table, step);
    // Jadzia Dax (#2916): "the same number" as the effect's draws drew.
    const of = withDrawnCount(step, () => (pendingTrigger ?? pendingOrder)?.steps ?? []).of as typeof step.of;
    return { step: 'bottom', count: handCount(of, hand.length), hand, onPlace: (ids) => send({ ids }) };
  }
  // The cards of the hand the player picks, on the ability's own card (#2516, Watch Dog's "Place an interrupt from
  // hand on this event").
  if (step.of.kind === 'fromHand' && to.kind === 'onThis') {
    const cards = handPlaceCandidates(table, step);
    return {
      step: 'orderCost',
      task: `Place ${step.of.text} from hand on this card`,
      action: 'Place',
      count: handCount(step.of, cards.length),
      cards,
      onPay: (ids) => send({ ids }),
    };
  }
  // Common Ground (#2547): "you may place a [TNG] personnel from hand on a headquarters mission", or none. It goes
  // to the first headquarters that admits it (`headquartersDestinationsOf`).
  if (step.of.kind === 'fromHand' && to.kind === 'headquarters') {
    const cards = handPlaceCandidates(table, step);
    return {
      step: 'orderCost',
      task: `Place ${step.of.text} from hand on your headquarters mission`,
      action: 'Place',
      count: handCount(step.of, cards.length),
      ...(step.of.upTo || !cards.length ? { upTo: true as const } : {}),
      cards,
      onPay: (ids) => send({ ids }),
    };
  }
  // Forcing Their Way (#2605): a card of the hand aboard the player's ship of a card title; with no such ship, none.
  if (step.of.kind === 'fromHand' && to.kind === 'aboardShip') {
    const cards = handPlaceCandidates(table, step);
    return {
      step: 'orderCost',
      task: `Place ${step.of.text} from hand aboard ${to.text}`,
      action: 'Place',
      count: handCount(step.of, cards.length),
      ...(step.of.upTo || !cards.length ? { upTo: true as const } : {}),
      cards,
      onPay: (ids) => send({ ids }),
    };
  }
  // U.S.S. Voyager, U.S.S. Bellerophon (#2909): cards of the hand aboard the played ship. Obol (#2909): beneath the
  // player's mission of a card title; with none, no card. William Gardner (#2909): on top of the draw deck.
  if (
    step.of.kind === 'fromHand' &&
    (to.kind === 'aboardThis' || to.kind === 'drawDeckTop' || (to.kind === 'beneathMission' && 'title' in to))
  ) {
    const cards = handPlaceCandidates(table, step);
    const shuffledIn = to.kind === 'drawDeckTop' && steps.some((s) => s.kind === 'shuffle' && !s.pile);
    const where =
      to.kind === 'aboardThis'
        ? 'aboard this ship'
        : to.kind === 'drawDeckTop'
          ? 'on top of your deck'
          : `beneath your ${'title' in to ? to.title : ''}`;
    return {
      step: 'orderCost',
      // Spock Flirting with Danger (#3089): the shuffle after it makes the place a shuffle into the deck.
      task: shuffledIn ? `Shuffle ${step.of.text} from hand into your deck` : `Place ${step.of.text} from hand ${where}`,
      action: shuffledIn ? 'Shuffle' : 'Place',
      count: handCount(step.of, cards.length),
      ...(step.of.upTo || !cards.length ? { upTo: true as const } : {}),
      cards,
      onPay: (ids) => send({ ids }),
    };
  }
  return undefined;
}

/** The records of a place of the hand (#2354, #2516, #2547, #2909). */
export type HandRecord =
  // The cards of the hand that went to the bottom of the draw deck (#1739); with `top` (#2909, William Gardner), on its
  // top.
  | { step: 'bottom'; count: number; top?: true }
  // The cards of the hand a place (#2516, Watch Dog's order) put on the ability's own card, by name, and that card's
  // name, `on`; none of either when nothing was placed.
  | { step: 'handOnThis'; cards: string[]; on?: string }
  // The cards of the hand a place put on a headquarters mission (#2547, Common Ground), by name, and the mission's name,
  // or the ship's they boarded, Forcing Their Way's {U.S.S. Equinox} too (#2605); neither when nothing was placed.
  // `from`: the brig, for the place of a captive (Ambitious Intellect, Condition Captive).
  // `from: 'play'` (#2623, Invasive Transporters): the cards at a mission placed aboard a ship there, which names both.
  // `from: 'discardPile'` (#2910, Juel Ducane Above Reproach): a card of the discard pile aboard the player's ship.
  | { step: 'atHeadquarters'; cards: string[]; mission?: string; ship?: string; from?: 'brig' | 'play' | 'discardPile' }
  // The cards of the hand or of the top of the draw deck a place put beneath the player's mission of a card title
  // (#2909, Obol, Kol), by name; no `mission` when none of that title was there.
  | { step: 'cardsBeneath'; cards: string[]; mission?: string };

type HandSpecs = { [N in HandRecord['step']]: RecordSpec<Extract<HandRecord, { step: N }>> };

// The records of the hand's places. `atHeadquarters` and `cardsBeneath` are written by other selectors too (a source's,
// the cards at a mission, the top of the draw deck), and owned here once: their checks and clauses read every variant.
export const handRecords: HandSpecs = {
  bottom: {
    isValid: (s) => isIndex(s.count) && (s.top === undefined || s.top === true),
    clauses: (s) => (s.count > 0 ? [`put ${cardsCountText(s.count)} on the ${s.top ? 'top' : 'bottom'} of the draw deck`] : []),
  },
  handOnThis: {
    isValid: (s) => isNames(s.cards) && (s.on === undefined || (typeof s.on === 'string' && s.on !== '')),
    // Watch Dog's order (#2516): "placed Invented Interrupt from hand on Watch Dog".
    clauses: (s) => [s.cards.length ? `placed ${cardsText(s.cards)} from hand on ${s.on ?? 'this card'}` : 'placed no card from hand'],
  },
  atHeadquarters: {
    isValid: (s) =>
      isNames(s.cards) &&
      (s.mission === undefined || typeof s.mission === 'string') &&
      (s.ship === undefined || typeof s.ship === 'string') &&
      (s.from === undefined || s.from === 'brig' || s.from === 'play' || s.from === 'discardPile'),
    clauses: (s) => {
      // Common Ground (#2547): "placed Invented Officer from hand at Earth". Invasive Transporters (#2623): "placed
      // Invented Officer from play aboard Invented Ship at Invented Planet".
      const from = s.from === 'brig' ? 'the brig' : s.from === 'discardPile' ? 'the discard pile' : (s.from ?? 'hand');
      return [
        s.cards.length
          ? `placed ${cardsText(s.cards)} from ${from} ${s.ship ? `aboard ${s.ship}` : `at ${s.mission}`}${s.ship && s.mission ? ` at ${s.mission}` : ''}`
          : `placed no card from ${from}`,
      ];
    },
  },
  cardsBeneath: {
    isValid: (s) => isNames(s.cards) && (s.mission === undefined || (typeof s.mission === 'string' && s.mission !== '')),
    // Obol, Kol (#2909): "placed Invented Card beneath Ferenginar".
    clauses: (s) => [
      s.mission
        ? s.cards.length
          ? `placed ${cardsText(s.cards)} beneath ${s.mission}`
          : `placed no card beneath ${s.mission}`
        : 'placed no card, with no mission of that title to place it beneath',
    ],
  },
};
