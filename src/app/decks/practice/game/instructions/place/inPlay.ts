// The place of the cards in play of a selector (`selected`, #2696, #3231): its run, its prompt and the records it owns,
// of the game half of `place` (`game/instructions/place/`). A place of them on a headquarters mission or aboard a ship
// there writes `atHeadquarters` (`hand.ts`).

import { cardDisplayName } from '../../../../../../lib/cardCount';
import type { PlaceInstruction } from '../../../../../../lib/effectSteps';
import type { ResolveStep } from '../../../ResolvingPanel';
import { cardsText } from '../../../logWords';
import { findInstanceAnywhere } from '../../../tableReducer';
import { withResolvingInProgress } from '../../effectInProgress';
import { moveCards } from '../../move';
import { headquartersDestinationsOf, hqOptsOf, shipsThereFor } from '../../placeTo';
import { isNames } from '../../record/entries';
import { cardName, missionName } from '../../record/entryFor';
import { selectedCardsOf } from '../../select';
import type { PromptContext, RecordSpec } from '../stage';
import { missionPickPrompt } from './missionPick';
import type { PlaceArgs, PlaceRan } from './run';

/**
 * A place of the cards in play of a selector (`selected`, #2696): the table after it and its record (`runPlace`), or
 * null for another pair.
 */
export function runInPlayPlace(args: PlaceArgs): PlaceRan | null {
  const { table, used, source, step, pick, pair } = args;
  if (pair === 'selected>onThis' && step.of.kind === 'selected') {
    // Holding Cell (#2696): each card of the selector, the copies of the named personnel the player commands, stopped
    // ones too, onto the ability's own card while it is in the core: its `placedOn`, with no pick. A personnel's
    // equipment stays where it was, and a crew stays aboard its ship. With no card, the place has no effect.
    if (source === undefined || !table.core.some((c) => c.id === source)) return { table, record: { step: 'inPlayOnThis', cards: [] } };
    const ids = selectedCardsOf(step.of.of, used, table, source);
    if (!ids.length) return { table, record: { step: 'inPlayOnThis', cards: [] } };
    const moved = moveCards(table, ids, { to: { zone: 'on', targetId: source } });
    if (!moved) return null;
    return { table: moved, record: { step: 'inPlayOnThis', cards: ids.map((id) => cardName(table, id)), on: cardName(table, source) } };
  }
  if (pair === 'selected>discardPile' && step.of.kind === 'selected') {
    // Genesis Planet (#2857): each card of the selector, the away team on the planet, stopped ones too, into "their
    // owner's discard pile", with no pick. "Place" is no kill and no destroy. With no card, the place moves nothing.
    const ids = selectedCardsOf(step.of.of, used, table, source);
    const moved = ids.length ? moveCards(table, ids, { to: 'discard' }) : table;
    if (!moved) return null;
    return { table: moved, record: { step: 'inPlayToDiscard', cards: ids.map((id) => cardName(table, id)) } };
  }
  if (pair === 'selected>drawDeck' && step.of.kind === 'selected') {
    // Katherine Pulaski Chief Medical Officer (#2880): each personnel of the selector still in an away team or a crew into
    // the draw deck, with no pick, which the row's `shuffle` after it shuffles. With none there, the place moves nothing.
    const groups = table.missions.flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((sh) => sh.crew ?? [])]);
    const ids = selectedCardsOf(step.of.of, used, table, source).filter((id) => groups.some((c) => c.id === id));
    const moved = ids.length ? moveCards(table, ids, { to: 'drawDeck' }) : table;
    if (!moved) return null;
    return { table: moved, record: { step: 'inPlayToDeck', cards: ids.map((id) => cardName(table, id)) } };
  }
  if (pair === 'selected>drawDeckBottom' && step.of.kind === 'selected') {
    // Eleven of Eighteen Augmentation Drone (#2950): the interrupt of the trigger's `played` event, the one the use named
    // (`eventSubject`), on the bottom of the draw deck. While it resolves it is marked to go there when its resolve ends
    // (`ResolvingInProgress.toDeckBottom`), in place of the discard pile, so its text still resolves; once in the discard
    // pile, it goes there now. Gone from both, or removed from the game, it stays.
    let next = table;
    const placed: string[] = [];
    for (const id of selectedCardsOf(step.of.of, used, table, source)) {
      if (next.resolving.some((c) => c.id === id)) {
        const records = next.effect?.resolving ?? [];
        const marked = records.some((r) => r.id === id)
          ? records.map((r) => (r.id === id ? { ...r, toDeckBottom: true as const } : r))
          : [...records, { id, steps: [], toDeckBottom: true as const }];
        next = withResolvingInProgress(next, marked);
        placed.push(id);
      } else if (next.discard.some((c) => c.id === id && !c.removedFromGame)) {
        const moved = moveCards(next, [id], { to: 'drawDeck', position: 'bottom' });
        if (!moved) return null;
        next = moved;
        placed.push(id);
      }
    }
    return { table: next, record: { step: 'inPlayToDeck', cards: placed.map((id) => cardName(table, id)), bottom: true } };
  }
  if (pair === 'selected>headquarters' && step.of.kind === 'selected' && step.to.kind === 'headquarters') {
    // Phlox Alien Physiologist (#2881): the personnel of the trigger's event the use named (`eventSubject`), out of the
    // group he or she is in, on the first headquarters destination that admits him or her (`headquartersDestinationsOf`), as Common
    // Ground's place from hand goes to the first. A place, not a play: no cost. With no destination nothing moves.
    // Medical Teams (#2959): the personnel that were on the destroyed event (`wasOnThis`), out of the discard pile.
    const ids = selectedCardsOf(step.of.of, used, table, source);
    const cards = ids.flatMap((id) => findInstanceAnywhere(table, id)?.instance ?? []);
    const from = ids.length && ids.every((id) => table.discard.some((c) => c.id === id)) ? 'discardPile' : 'play';
    const [to] = cards.length ? headquartersDestinationsOf(table, cards, hqOptsOf(step.to)) : [];
    if (!to) return { table, record: { step: 'atHeadquarters', cards: [], from } };
    const moved = moveCards(table, ids, {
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
        cards: ids.map((id) => cardName(table, id)),
        from,
        ...(to.kind === 'headquarters' ? { mission: missionName(table, to.missionIndex) } : { ship: cardName(table, to.shipId) }),
      },
    };
  }
  if (pair === 'selected>aboardShipThere' && step.of.kind === 'selected') {
    // Emergency Transport Unit (#2881): the personnel of the trigger's event the use named, aboard a ship the player
    // commands at the mission he or she is at (`shipsThereFor`): the one there, or the player's pick of several (`at`).
    // A place, so no Range is used (Glossary › play and place, p. 18). With no such ship nothing moves.
    const [id] = selectedCardsOf(step.of.of, used, table, source);
    const ships = shipsThereFor(table, id);
    if (!ships.length) return { table, record: { step: 'atHeadquarters', cards: [], from: 'play' } };
    const shipId = pick && 'ids' in pick ? pick.at?.shipId : undefined;
    const to = shipId === undefined && ships.length === 1 ? ships[0] : ships.find((s) => s.ship.id === shipId);
    if (!to) return null;
    const aboard = to.ship.crew?.some((c) => c.id === id);
    const moved = aboard ? table : moveCards(table, [id], { to: { zone: 'crew', shipId: to.ship.id } });
    if (!moved) return null;
    return {
      table: moved,
      record: {
        step: 'atHeadquarters',
        cards: [cardName(table, id)],
        from: 'play',
        ship: cardName(table, to.ship.id),
        mission: missionName(table, to.missionIndex),
      },
    };
  }
  return null;
}

/** The prompt of a place of the cards in play of a selector (`selected`). */
export function inPlayPrompt(step: PlaceInstruction, ctx: PromptContext): ResolveStep | undefined {
  const to = step.to;
  const { table, game, send, pendingTrigger, optionPick, setOptionPick, steps } = ctx;
  if (step.of.kind === 'selected' && to.kind === 'aboardShipThere') {
    // Emergency Transport Unit (#2881): the ship of the player's at the mission, a chip for each of several.
    const [id] = selectedCardsOf(step.of.of, pendingTrigger ? game.log[pendingTrigger.entry] : undefined, table);
    const ships = shipsThereFor(table, id);
    const chosen = optionPick !== undefined && ships[optionPick] ? optionPick : 0;
    // The ship he or she is aboard now is a choice too, told from another copy of it.
    const shipText = (p: (typeof ships)[number]) =>
      `${cardDisplayName(p.ship.card!)}${p.ship.crew?.some((c) => c.id === id) ? ' (aboard now)' : ''}`;
    return {
      step: 'orderCost',
      task: `Place ${step.of.text ?? 'that personnel'} aboard ${ships[chosen] ? shipText(ships[chosen]) : 'a ship of yours at this mission'}`,
      action: 'Place',
      count: 0,
      noPick: true,
      cards: [],
      ...(ships.length > 1
        ? { options: ships.map((p, i) => ({ text: shipText(p), chosen: i === chosen, onChoose: () => setOptionPick(i) })) }
        : {}),
      onPay: () => {
        setOptionPick(undefined);
        send(ships[chosen] ? { shipId: ships[chosen].ship.id } : {});
      },
    };
  }
  const picked = missionPickPrompt(step, ctx);
  if (picked) return picked;
  // Genesis Planet (#2857): each card of a selector into the discard pile, and the flip that follows it, a confirm.
  if (step.of.kind === 'selected' && to.kind === 'discardPile')
    return {
      step: 'orderCost',
      task: `Place ${step.of.text ?? 'the cards'} into the discard pile${steps.some((s) => s.kind === 'flipMission') ? ', then flip this mission' : ''}`,
      action: 'Place',
      count: 0,
      noPick: true,
      cards: [],
      onPay: () => send({}),
    };
  return undefined;
}

/** The records of a place of the cards in play (#2696, #2857, #2880). */
export type InPlayRecord =
  // The cards in play a place of a selector put on the ability's own card (#2696, Holding Cell's copies of the named
  // personnel), by name, and that card's name, `on`; none of either when nothing was placed.
  | { step: 'inPlayOnThis'; cards: string[]; on?: string }
  // The cards in play a place of a selector put in the discard pile (#2857, Genesis Planet's away team), by name.
  | { step: 'inPlayToDiscard'; cards: string[] }
  // Katherine Pulaski Chief Medical Officer (#2880): the personnel the prevent was for, into the draw deck. `bottom`
  // (#2950, Eleven of Eighteen Augmentation Drone): on its bottom, the played interrupt.
  | { step: 'inPlayToDeck'; cards: string[]; bottom?: true };

type InPlaySpecs = { [N in InPlayRecord['step']]: RecordSpec<Extract<InPlayRecord, { step: N }>> };

// `inPlayToDiscard` is written by a place of a source's picks too (#2822, Beta Cassius), and owned here once.
export const inPlayRecords: InPlaySpecs = {
  inPlayOnThis: {
    isValid: (s) => isNames(s.cards) && (s.on === undefined || (typeof s.on === 'string' && s.on !== '')),
    // Holding Cell (#2696): "placed Invented Officer from play on Holding Cell".
    clauses: (s) => [s.cards.length ? `placed ${cardsText(s.cards)} from play on ${s.on ?? 'this card'}` : 'placed no card from play'],
  },
  inPlayToDiscard: {
    isValid: (s) => isNames(s.cards),
    // Genesis Planet (#2857): "placed Invented Officer in the discard pile".
    clauses: (s) => [s.cards.length ? `placed ${cardsText(s.cards)} in the discard pile` : 'placed no card in the discard pile'],
  },
  inPlayToDeck: {
    isValid: (s) => isNames(s.cards) && (s.bottom === undefined || s.bottom === true),
    clauses: (s) => {
      // Katherine Pulaski Chief Medical Officer (#2880): "placed Invented Officer in the draw deck".
      // Eleven of Eighteen Augmentation Drone (#2950): "placed Invented Insight on the bottom of the draw deck".
      if (s.bottom)
        return [
          s.cards.length ? `placed ${cardsText(s.cards)} on the bottom of the draw deck` : 'placed no card on the bottom of the draw deck',
        ];
      return [s.cards.length ? `placed ${cardsText(s.cards)} in the draw deck` : 'placed no card in the draw deck'];
    },
  },
};
