// The place of the cards of a source (#3231): its first cards (`fromSource`, #2318), the cards the player picks of it
// (`pickedFromSource`, #2359), and the crew of the ship the effect placed (`placedShipCrew`, #2674), of the game half of
// `place` (`game/instructions/place/`): their run, their prompt and the record they own. A source's place into the draw
// deck writes `fromDiscard`, which is `take`'s (`game/instructions/take.ts`); one to a ship row writes `place`
// (`ships.ts`), one to the discard pile `inPlayToDiscard` (`inPlay.ts`), and one to a headquarters `atHeadquarters`
// (`hand.ts`).

import { rowCardTitleOf } from '../../../../../../lib/cardTitle';
import {
  cardSourceText,
  downloadTakes,
  equallySplit,
  type PickedFromSourceOf,
  type PlaceInstruction,
} from '../../../../../../lib/effectSteps';
import type { ResolveStep } from '../../../ResolvingPanel';
import { cardsText } from '../../../logWords';
import { missionOfCard } from '../../../orders';
import { type CardInstance, findInstanceAnywhere, tableReducer, type TableState } from '../../../tableReducer';
import { moveCards } from '../../move';
import { aboardShipOf, headquartersDestinationsOf, hqOptsOf, placedShipIdOf } from '../../placeTo';
import { costDiscardedIdsOf, isNames } from '../../record/entries';
import { cardName, missionName } from '../../record/entryFor';
import { selectedCardsOf, sourceCardsOf } from '../../select';
import type { PromptContext, RecordSpec } from '../stage';
import { missionPickPrompt } from './missionPick';
import type { PlaceArgs, PlaceRan } from './run';

/**
 * The personnel a place of `placedShipCrew` may take (#2674, Warp Speed Transfer): the unstopped personnel aboard the
 * ship `shipId`, the one the effect placed; none with no such ship.
 */
export const placedShipCrewCandidates = (table: TableState, shipId: string | undefined): CardInstance[] =>
  shipId === undefined
    ? []
    : (table.missions.flatMap((slot) => slot.ships).find((ship) => ship.id === shipId)?.crew ?? []).filter(
        (c) => String(c.card?.type ?? '').toLowerCase() === 'personnel' && !c.stopped,
      );

/**
 * "You now command that personnel" (#2605, `PlaceInstruction.takesCommand`): each card of `ids` in an away team or a crew gets
 * the player as its commander, so `commanderOf` reads the player for a card the bot owns.
 */
function commandedByPlayer(table: TableState, ids: readonly string[]): TableState {
  const take = (c: CardInstance): CardInstance => (ids.includes(c.id) ? { ...c, commander: 'player' } : c);
  return {
    ...table,
    missions: table.missions.map((slot) => ({
      ...slot,
      awayTeam: slot.awayTeam.map(take),
      ships: slot.ships.map((sh) => (sh.crew ? { ...sh, crew: sh.crew.map(take) } : sh)),
    })),
  };
}

/**
 * The cards a place of `pickedFromSource` may take (#2359): those of its source, then those of `orFrom`. To a headquarters
 * "where they could be played" (#2903, Lojal Investigative Ambassador), only those with such a headquarters. With
 * `otherThanCostDiscarded` (#2910), never a card of `costDiscarded`, the ids the effect's cost discarded. `sourceId` is the
 * ability's own card, for a source that reads its mission (#3061).
 */
export const pickedFromSourceCandidates = (
  table: TableState,
  of: PickedFromSourceOf,
  to?: PlaceInstruction['to'],
  costDiscarded: readonly string[] = [],
  sourceId?: string,
): CardInstance[] => {
  const cards = [...sourceCardsOf(table, of.source, sourceId), ...(of.orFrom ? sourceCardsOf(table, of.orFrom, sourceId) : [])];
  // A test (#2401) reads the printed card, and "you do not command" the card titles of the player's personnel.
  const commanded = of.notCommanded ? new Set(commandedPersonnelOf(table).map((c) => rowCardTitleOf(c.card!))) : null;
  return cards.filter(
    (c) =>
      (!of.test || downloadTakes({ test: of.test }, c.card)) &&
      (!commanded || !c.card || !commanded.has(rowCardTitleOf(c.card))) &&
      (!of.otherThanCostDiscarded || !costDiscarded.includes(c.id)) &&
      (to?.kind !== 'aboardShip' || !!aboardShipOf(table, to)) &&
      (to?.kind !== 'headquarters' || !to.whereCouldBePlayed || headquartersDestinationsOf(table, [c], hqOptsOf(to)).length > 0),
  );
};

/** The player's personnel on the table: of the away teams and the crews. */
const commandedPersonnelOf = (table: TableState): CardInstance[] =>
  table.missions
    .flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((s) => s.crew ?? [])])
    .filter((c) => !!c.card && String(c.card.type ?? '').toLowerCase() === 'personnel');

/** Where a card joins the attempt in progress (#2401): the attempting ship's crew, or the attempted mission's away team. */
export function attemptGroupZone(
  table: TableState,
): { zone: 'crew'; shipId: string } | { zone: 'missionPile'; missionIndex: number; pile: 'awayTeam' } | null {
  const attempt = table.attempt;
  if (!attempt || !table.missions[attempt.missionIndex]) return null;
  return attempt.shipId !== undefined
    ? { zone: 'crew', shipId: attempt.shipId }
    : { zone: 'missionPile', missionIndex: attempt.missionIndex, pile: 'awayTeam' };
}

/**
 * A place of a source's cards (`fromSource`, `pickedFromSource`, #2359) or of the placed ship's crew (`placedShipCrew`,
 * #2674): the table after it and its record (`runPlace`), or null for another pair.
 */
export function runSourcePlace(args: PlaceArgs): PlaceRan | null {
  const { table, used, source, step, pick, picks, pair } = args;
  if (pair === 'fromSource>aboardShipHere' && step.of.kind === 'fromSource' && step.to.kind === 'aboardShipHere') {
    // Akritirian Detention Facility: the first cards of the bot's brig, one for each user of the cover, aboard the ship a
    // preferred card is aboard at the trigger's mission, its own mission card, else the first ship there.
    if (source === undefined) return null;
    const prefer = selectedCardsOf(step.to.prefer, used, table);
    const ships = table.missions.find((m) => m.mission?.id === source)?.ships ?? [];
    const ship = ships.find((sh) => prefer.some((id) => sh.crew?.some((c) => c.id === id))) ?? ships[0];
    const ids = ship
      ? sourceCardsOf(table, step.of.source)
          .slice(0, step.of.onePer ? selectedCardsOf(step.of.onePer, used, table).length : picks)
          .map((c) => c.id)
      : [];
    const moved = ids.length ? moveCards(table, ids, { to: { zone: 'crew', shipId: ship!.id } }) : null;
    return {
      table: moved ?? table,
      record: {
        step: 'fromBotBrig',
        cards: moved ? ids.map((id) => cardName(table, id)) : [],
        ...(moved ? { ship: cardName(table, ship!.id) } : {}),
      },
    };
  }
  if (pair === 'fromSource>headquarters' && step.of.kind === 'fromSource') {
    // Rescue Captives (#2548): the first cards of the source, one for each card the discard before it took (`picks`),
    // on the headquarters destination the player picks (`at`), the first by default. With no destination nothing moves.
    const count = step.of.onePer ? selectedCardsOf(step.of.onePer, used, table).length : picks;
    const cards = sourceCardsOf(table, step.of.source).slice(0, count);
    const destinations = cards.length ? headquartersDestinationsOf(table, cards) : [];
    const at = pick && 'ids' in pick ? pick.at : undefined;
    const to =
      at?.missionIndex !== undefined
        ? destinations.find((d) => d.kind === 'headquarters' && d.missionIndex === at.missionIndex)
        : at?.shipId !== undefined
          ? destinations.find((d) => d.kind === 'aboard' && d.shipId === at.shipId)
          : destinations[0];
    if (!to)
      return at?.missionIndex !== undefined || at?.shipId !== undefined ? null : { table, record: { step: 'atHeadquarters', cards: [] } };
    const ids = cards.map((c) => c.id);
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
        ...(to.kind === 'headquarters' ? { mission: missionName(table, to.missionIndex) } : { ship: cardName(table, to.shipId) }),
      },
    };
  }
  if (
    (pair === 'pickedFromSource>drawDeck' || pair === 'pickedFromSource>drawDeckTop' || pair === 'pickedFromSource>drawDeckBottom') &&
    step.of.kind === 'pickedFromSource'
  ) {
    // Three of Nine Tactician Drone (#2015): 0 to `upTo` picked cards into the draw deck, which the row's `shuffle` after
    // it shuffles. Duranja (#2190): on top of the draw deck, with no shuffle. A pick of 0 places none.
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    if (ids.length !== pick.ids.length || ids.length > step.of.upTo || !ids.every((id) => pick.candidates.some((c) => c.id === id)))
      return null;
    // Symbol of Devotion (#2619): exactly `upTo`, or each candidate when fewer; with none the place has no effect.
    if (step.of.exactly && ids.length !== Math.min(step.of.upTo, pick.candidates.length)) return null;
    const picked = ids as string[];
    // Lasting Peace (#2620): as many of the one kind as of the other.
    if (
      !equallySplit(
        step.of,
        pick.candidates.filter((c) => picked.includes(c.id)),
      )
    )
      return null;
    // Old Feelings, Signs of Sentience (#2402): on the bottom of the draw deck.
    const position =
      step.to.kind === 'drawDeckTop'
        ? { position: 'top' as const }
        : step.to.kind === 'drawDeckBottom'
          ? { position: 'bottom' as const }
          : {};
    const moved = moveCards(table, picked, { to: 'drawDeck', ...position });
    if (!moved) return null;
    // Kira Nerys's source (#2264, #2318), the bot's brig, is named apart from the discard pile's cards.
    const fromBrig = picked.filter((id) => table.botBrig.some((c) => c.id === id));
    return {
      table: moved,
      record: {
        step: 'fromDiscard',
        cards: picked.map((id) => cardName(table, id)),
        ...(step.to.kind === 'drawDeckTop'
          ? { to: 'deckTop' as const }
          : step.to.kind === 'drawDeckBottom'
            ? { to: 'deckBottom' as const }
            : {}),
        ...(fromBrig.length ? { fromBotBrig: fromBrig.map((id) => cardName(table, id)) } : {}),
        // Lustful Distraction (#2403): an event from play, not from the discard pile; Symbol of Devotion (#2619): a personnel.
        ...(step.of.source.kind === 'eventsInPlay' || step.of.source.kind === 'commandedPersonnel' ? { fromPlay: true as const } : {}),
      },
    };
  }
  if (pair === 'pickedFromSource>discardPile' && step.of.kind === 'pickedFromSource') {
    // Beta Cassius, Cardassian Outskirts (#2822): the picked cards in play into "their owner's discard pile", exactly
    // `upTo` or 0 to `upTo`. With no candidate the place has no effect (Glossary › actions › Effects, p. 15).
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as string[])];
    const most = Math.min(step.of.upTo, pick.candidates.length);
    if (ids.length !== pick.ids.length || ids.length > most || (step.of.exactly && ids.length !== most)) return null;
    if (!ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
    const moved = ids.length ? moveCards(table, ids, { to: 'discard' }) : table;
    if (!moved) return null;
    return { table: moved, record: { step: 'inPlayToDiscard', cards: ids.map((id) => cardName(table, id)) } };
  }
  if (pair === 'pickedFromSource>aboardShip' && step.of.kind === 'pickedFromSource' && step.to.kind === 'aboardShip') {
    // Juel Ducane Above Reproach (#2910): 0 to `upTo` cards of the source the player picks, aboard the player's ship of
    // `AboardShipTo` (`aboardShipOf`). With no such ship the candidates are none (`pickedFromSourceCandidates`), and the
    // place has no effect (Glossary › actions › Effects, p. 15).
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    if (ids.length !== pick.ids.length || ids.length > step.of.upTo || !ids.every((id) => pick.candidates.some((c) => c.id === id)))
      return null;
    const ship = aboardShipOf(table, step.to);
    const from = step.of.source.kind === 'discardPile' ? ({ from: 'discardPile' } as const) : {};
    if (!ids.length || !ship) return { table, record: { step: 'atHeadquarters', cards: [], ...from } };
    const picked = ids as string[];
    const moved = moveCards(table, picked, { to: { zone: 'crew', shipId: ship.id } });
    if (!moved) return null;
    return {
      table: moved,
      record: { step: 'atHeadquarters', cards: picked.map((id) => cardName(table, id)), ...from, ship: cardName(table, ship.id) },
    };
  }
  if (pair === 'pickedFromSource>presentWithThis' && step.of.kind === 'pickedFromSource') {
    // Markus Forbes Extraction Specialist (#3055): one to `upTo` cards of the source the player picks while it holds one,
    // into the away team or crew of the ability's own card, "present with this personnel". With no card, or the ability's
    // card in no away team or crew, nothing moves (Glossary › actions › Effects, p. 15).
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    if (ids.length !== pick.ids.length || ids.length > step.of.upTo || !ids.every((id) => pick.candidates.some((c) => c.id === id)))
      return null;
    const at = source === undefined ? null : findInstanceAnywhere(table, source);
    const group = at && typeof at.zone === 'object' && (at.zone.zone === 'crew' || at.zone.zone === 'missionPile') ? at.zone : null;
    const from = step.of.source.kind === 'brig' ? ({ from: 'brig' } as const) : {};
    if (!ids.length && group && pick.candidates.length) return null;
    if (!ids.length || !group) return { table, record: { step: 'atHeadquarters', cards: [], ...from } };
    const picked = ids as string[];
    const moved = moveCards(table, picked, { to: group });
    if (!moved) return null;
    const slot =
      group.zone === 'missionPile' ? group.missionIndex : table.missions.findIndex((m) => m.ships.some((s) => s.id === group.shipId));
    return {
      table: moved,
      record: {
        step: 'atHeadquarters',
        cards: picked.map((id) => cardName(table, id)),
        ...from,
        ...(group.zone === 'crew' ? { ship: cardName(table, group.shipId) } : {}),
        ...(slot >= 0 ? { mission: missionName(table, slot) } : {}),
      },
    };
  }
  if (pair === 'pickedFromSource>shipRow' && step.of.kind === 'pickedFromSource' && step.to.kind === 'shipRow' && step.to.here) {
    // Joaquin Superhuman Lieutenant (#3056): "take a ship from your discard pile and place it at this mission", 0 to
    // `upTo` ships the player picks, on the ship row of the mission the order's own card is at. A place, so the ship is
    // not played and no cost is paid (Glossary › play and place, p. 18). With `becomes`, "(it becomes [NA])", the
    // affiliation is kept on it. With no card or no such mission the place has no effect (Glossary › actions › Effects,
    // p. 15).
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    if (ids.length !== pick.ids.length || ids.length > step.of.upTo || !ids.every((id) => pick.candidates.some((c) => c.id === id)))
      return null;
    const slot = source === undefined ? undefined : missionOfCard(table, source);
    if (!ids.length || slot === undefined || !table.missions[slot].mission) return { table, record: { step: 'place' } };
    const picked = ids as string[];
    const moved = moveCards(table, picked, { to: { zone: 'shipRow', missionIndex: slot } });
    if (!moved) return null;
    const becomes = step.becomes;
    const kept = becomes
      ? picked.reduce((t, id) => tableReducer(t, { type: 'setKeptAffiliation', id, affiliation: becomes }), moved)
      : moved;
    return {
      table: kept,
      record: {
        step: 'place',
        ship: cardName(table, picked[0]),
        mission: missionName(table, slot),
        shipId: picked[0],
        ...(becomes ? { becomes } : {}),
      },
    };
  }
  if (pair === 'pickedFromSource>headquarters' && step.of.kind === 'pickedFromSource' && step.to.kind === 'headquarters') {
    // Ambitious Intellect (#2637): "Place a captive you command on your headquarters mission." The card of the source the
    // player picks, one to `upTo` while the source holds one, on the headquarters destination the player picks (`at`),
    // the first by default. With no card or no destination the place has no effect (Glossary › actions › Effects, p. 15).
    const from = step.of.source.kind === 'brig' ? ({ from: 'brig' } as const) : {};
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    if (ids.length !== pick.ids.length || ids.length > step.of.upTo || !ids.every((id) => pick.candidates.some((c) => c.id === id)))
      return null;
    if (!ids.length) return pick.candidates.length ? null : { table, record: { step: 'atHeadquarters', cards: [], ...from } };
    const picked = ids as string[];
    const cards = picked.map((id) => pick.candidates.find((c) => c.id === id)!);
    const destinations = headquartersDestinationsOf(table, cards, hqOptsOf(step.to));
    const at = pick.at;
    const to =
      at?.missionIndex !== undefined
        ? destinations.find((d) => d.kind === 'headquarters' && d.missionIndex === at.missionIndex)
        : at?.shipId !== undefined
          ? destinations.find((d) => d.kind === 'aboard' && d.shipId === at.shipId)
          : destinations[0];
    if (!to)
      return at?.missionIndex !== undefined || at?.shipId !== undefined
        ? null
        : { table, record: { step: 'atHeadquarters', cards: [], ...from } };
    const moved = moveCards(table, picked, {
      to:
        to.kind === 'headquarters'
          ? { zone: 'missionPile', missionIndex: to.missionIndex, pile: 'awayTeam' }
          : { zone: 'crew', shipId: to.shipId },
    });
    if (!moved) return null;
    return {
      // Condition Captive (#2605): "You now command that personnel."
      table: step.takesCommand ? commandedByPlayer(moved, picked) : moved,
      record: {
        step: 'atHeadquarters',
        cards: picked.map((id) => cardName(table, id)),
        ...from,
        ...(to.kind === 'headquarters' ? { mission: missionName(table, to.missionIndex) } : { ship: cardName(table, to.shipId) }),
      },
    };
  }
  if (pair === 'pickedFromSource>dilemmaPileBottom' && step.of.kind === 'pickedFromSource') {
    // Second Breakfast (#2657): 0 to `upTo` of the drawn dilemmas back to the bottom of the dilemma pile, face up, where
    // 2.d puts the dilemmas not chosen ("places the rest face up on the bottom of the dilemma pile", Glossary ›
    // attempting missions, p. 16), in the order picked. A pick of 0 places none.
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    if (ids.length !== pick.ids.length || ids.length > step.of.upTo || !ids.every((id) => pick.candidates.some((c) => c.id === id)))
      return null;
    // Sarek Logical Being (#2912): exactly one while one is there; with none the place has no effect.
    if (step.of.exactly && ids.length !== Math.min(step.of.upTo, pick.candidates.length)) return null;
    const picked = ids as string[];
    const moved = picked.length ? moveCards(table, picked, { to: 'dilemmaPile', position: 'bottom' }) : table;
    if (!moved) return null;
    return { table: moved, record: { step: 'fromDiscard', cards: picked.map((id) => cardName(table, id)), to: 'dilemmaPileBottom' } };
  }
  if (pair === 'pickedFromSource>joinsAttempt' && step.of.kind === 'pickedFromSource') {
    // Accession (#2401): 0 to `upTo` picked cards of the discard pile into the attempting group, so they join the
    // attempt in progress. With no attempt nothing moves. A pick of 0 places none.
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    if (ids.length !== pick.ids.length || ids.length > step.of.upTo || !ids.every((id) => pick.candidates.some((c) => c.id === id)))
      return null;
    const zone = attemptGroupZone(table);
    const picked = zone ? (ids as string[]) : [];
    const moved = picked.length ? moveCards(table, picked, { to: zone! }) : table;
    if (!moved) return null;
    // Surprise Audit (#2600): from beneath a mission of a title, which the record names for the log.
    const beneath = step.of.source.kind === 'beneathMission' ? { fromBeneath: step.of.source.title } : {};
    return { table: moved, record: { step: 'fromDiscard', cards: picked.map((id) => cardName(table, id)), to: 'attempt', ...beneath } };
  }
  if (pair === 'placedShipCrew>joinsAttempt') {
    // Warp Speed Transfer (#2674): the one personnel the player picks from the crew of the placed ship, aboard the ship
    // attempting the mission, so "That personnel joins the mission attempt". With no candidate, or no attempt, nothing
    // moves.
    if (!pick || !('ids' in pick) || !Array.isArray(pick.ids)) return null;
    const ids = [...new Set(pick.ids as unknown[])];
    if (ids.length !== pick.ids.length || ids.length !== Math.min(1, pick.candidates.length)) return null;
    if (!ids.every((id) => pick.candidates.some((c) => c.id === id))) return null;
    const zone = attemptGroupZone(table);
    const picked = zone ? (ids as string[]) : [];
    // The ship's name for the log, "" with no ship placed.
    const fromShip = pick.fromShip ? cardName(table, pick.fromShip) : '';
    const moved = picked.length ? moveCards(table, picked, { to: zone! }) : table;
    if (!moved) return null;
    return { table: moved, record: { step: 'fromDiscard', cards: picked.map((id) => cardName(table, id)), to: 'attempt', fromShip } };
  }
  return null;
}

/** The prompt of a place of a source's cards, picked or not, or of the placed ship's crew. */
export function sourcePrompt(step: PlaceInstruction, ctx: PromptContext): ResolveStep | undefined {
  const to = step.to;
  const { table, send, pendingOrder, pendingTrigger, pendingPlay } = ctx;
  const picked = missionPickPrompt(step, ctx);
  if (picked) return picked;
  const from = step.of;
  if (from.kind === 'placedShipCrew') {
    // Warp Speed Transfer (#2674): one unstopped personnel aboard the ship the effect placed, to join the attempt.
    const records = pendingOrder?.steps ?? pendingTrigger?.steps ?? [];
    const cards = placedShipCrewCandidates(table, placedShipIdOf(records));
    return {
      step: 'orderCost',
      task: 'Choose one of your personnel aboard that ship to place aboard the ship attempting the mission',
      action: 'Place',
      count: Math.min(1, cards.length),
      cards,
      ...(cards.length ? {} : { noPick: true as const }),
      onPay: (ids) => send({ ids }),
    };
  }
  if (from.kind === 'pickedFromSource') {
    // The cards of the discard pile the player picks (#2359), the panel's words the destination's: Three of Nine
    // Tactician Drone's (#2015) up to four, shuffled into the draw deck, and Duranja's (#2190) "you may take a card
    // from your discard pile and place it on top of your deck", or none.
    // Ocett Dogged Rival (#2910): "any other card", never the one the cost discarded.
    const records = pendingOrder?.steps ?? pendingTrigger?.steps ?? pendingPlay?.steps ?? [];
    // Solace Bio-Matter Collector (#3061): a source that reads the mission of the ability's own card.
    const sourceId = pendingOrder ? pendingOrder.id : pendingTrigger ? pendingTrigger.target.source : undefined;
    const cards = pickedFromSourceCandidates(table, from, to, costDiscardedIdsOf(records), sourceId);
    // Lustful Distraction (#2403): an event in play into the draw deck, shuffled in; none while none is in play.
    if (from.source.kind === 'eventsInPlay' && to.kind === 'drawDeck')
      return {
        step: 'orderCost',
        task: `Choose ${from.testText ?? 'an event'} to shuffle into its owner's deck`,
        action: 'Shuffle into deck',
        count: from.upTo,
        ...(cards.length ? {} : { upTo: true as const }),
        cards,
        onPay: (ids) => send({ ids }),
      };
    if (to.kind === 'drawDeck') return { step: 'fromDiscard', max: from.upTo, cards, onTake: (ids) => send({ ids }) };
    // Accession (#2401): the pick joins the mission attempt.
    if (to.kind === 'joinsAttempt')
      return {
        step: 'orderCost',
        task: `Take ${from.testText ?? 'a card'} from ${cardSourceText(from.source)} and place it in the mission attempt`,
        action: 'Place',
        count: from.upTo,
        upTo: true,
        cards,
        onPay: (ids) => send({ ids }),
      };
    // Ambitious Intellect (#2637): a captive of the player's brig on the first headquarters that admits it. Lojal
    // Investigative Ambassador (#2903): "up to two", one or two, on a headquarters where each could be played.
    if (to.kind === 'headquarters')
      return {
        step: 'orderCost',
        task: `Place ${from.testText ?? 'a card'} from ${cardSourceText(from.source)} on your headquarters mission`,
        action: 'Place',
        count: Math.min(from.upTo, cards.length),
        ...(cards.length && from.upTo === 1 ? {} : { upTo: true as const }),
        cards,
        ...(cards.length && from.upTo > 1
          ? {
              accepts: (ids: string[]) =>
                ids.length > 0 &&
                headquartersDestinationsOf(
                  table,
                  cards.filter((c) => ids.includes(c.id)),
                  { whereTheyCouldBePlayed: to.whereCouldBePlayed },
                ).length > 0,
            }
          : {}),
        onPay: (ids) => send({ ids }),
      };
    // Markus Forbes Extraction Specialist (#3055): a captive of the player's brig into his away team or crew, or none.
    if (to.kind === 'presentWithThis')
      return {
        step: 'orderCost',
        task: `Place ${from.testText ?? 'a card'} from ${cardSourceText(from.source)} present with this personnel`,
        action: 'Place',
        count: Math.min(from.upTo, cards.length),
        ...(cards.length ? {} : { upTo: true as const }),
        cards,
        onPay: (ids) => send({ ids }),
      };
    // Joaquin Superhuman Lieutenant (#3056): a ship of the discard pile at the mission of the order's card, or none.
    if (to.kind === 'shipRow')
      return {
        step: 'orderCost',
        task: `Take ${from.testText ?? 'a card'} from ${cardSourceText(from.source)} and place it at ${to.atText}`,
        action: 'Place',
        count: Math.min(from.upTo, cards.length),
        upTo: true,
        cards,
        onPay: (ids) => send({ ids }),
      };
    // Juel Ducane Above Reproach (#2910): a [Fed] personnel aboard the player's Temporal ship; with no such ship, none.
    if (to.kind === 'aboardShip')
      return {
        step: 'orderCost',
        task: `Take ${from.testText ?? 'a card'} from ${cardSourceText(from.source)} and place it aboard ${to.text}`,
        action: 'Place',
        count: Math.min(from.upTo, cards.length),
        upTo: true,
        cards,
        onPay: (ids) => send({ ids }),
      };
    // Second Breakfast (#2657): up to `upTo` of the drawn dilemmas back to the dilemma pile. Sarek Logical Being
    // (#2912): exactly one of the source's that passes the test, while one is there.
    if (to.kind === 'dilemmaPileBottom')
      return {
        step: 'orderCost',
        task:
          from.source.kind === 'drawnDilemmas'
            ? `Return up to ${from.upTo} of the dilemmas you drew to your dilemma pile`
            : `Take ${from.testText ?? 'a dilemma'} from ${cardSourceText(from.source)} and return it to the bottom of your dilemma pile`,
        action: 'Return',
        ...(from.exactly
          ? { count: Math.min(from.upTo, cards.length), ...(cards.length ? {} : { noPick: true as const }) }
          : { count: from.upTo, upTo: true as const }),
        cards,
        onPay: (ids) => send({ ids }),
      };
    // Lasting Peace (#2620): any number, as many of the one kind as of the other, in the order picked.
    if (from.equallyOf)
      return {
        step: 'orderCost',
        task: `Place ${from.testText ?? 'cards'} from ${cardSourceText(from.source)} on top of your deck, in the order you pick them: the last one is the top card`,
        action: 'Place',
        count: Math.min(from.upTo, cards.length),
        upTo: true,
        numbered: true,
        cards,
        accepts: (ids) =>
          equallySplit(
            from,
            cards.filter((c) => ids.includes(c.id)),
          ),
        onPay: (ids) => send({ ids }),
      };
    // Beta Cassius, Cardassian Outskirts (#2822): cards at the mission just completed, or aboard the completing ship.
    if (to.kind === 'discardPile') {
      const most = Math.min(from.upTo, cards.length);
      return {
        step: 'orderCost',
        task: `Place ${from.testText ?? 'a card'} ${'aboardCompletingShip' in from.source ? 'aboard' : 'at'} ${cardSourceText(from.source)} in ${from.upTo === 1 ? "their owner's discard pile" : "their owners' discard piles"}`,
        action: 'Place',
        count: most,
        ...(from.exactly && most ? {} : { upTo: true as const }),
        cards,
        onPay: (ids) => send({ ids }),
      };
    }
    // Old Feelings, Signs of Sentience (#2402): a card of the test, on the bottom of the deck.
    const end = to.kind === 'drawDeckBottom' ? 'on the bottom of' : 'on top of';
    // Symbol of Devotion (#2619): a personnel the player commands, from play, exactly one while one is there.
    if (from.source.kind === 'commandedPersonnel')
      return {
        step: 'orderCost',
        task: `Place ${from.testText ?? 'a personnel'} you command ${end} your deck`,
        action: 'Place',
        count: from.exactly ? Math.min(from.upTo, cards.length) : from.upTo,
        ...(from.exactly && cards.length ? {} : { upTo: true as const }),
        cards,
        onPay: (ids) => send({ ids }),
      };
    return {
      step: 'orderCost',
      // Nudios (#2822): "up to three … in any order", placed one after another, so the last one is at the very bottom.
      task: `Take ${from.testText ?? 'a card'} from ${cardSourceText(from.source)} and place ${from.upTo > 1 ? 'them' : 'it'} ${end} your deck${from.upTo > 1 && to.kind === 'drawDeckBottom' ? ', in the order you pick them: the last one is the bottom card' : ''}`,
      action: 'Place',
      ...(from.upTo > 1 && to.kind === 'drawDeckBottom' ? { numbered: true as const } : {}),
      // Exactly as many as the text names while the source holds them (#2874, Vash Treasure Hunter).
      count: from.exactly ? Math.min(from.upTo, cards.length) : from.upTo,
      ...(from.exactly && cards.length ? {} : { upTo: true as const }),
      cards,
      onPay: (ids) => send({ ids }),
    };
  }
  return undefined;
}

/** The record of a place of a source's first cards (#2283, #2318). */
// The personnel a `fromBotBrig` instruction took from the bot's brig and the ship they boarded (#2283); none: empty.
export type SourceRecord = { step: 'fromBotBrig'; cards: string[]; ship?: string };

export const sourceRecords: { fromBotBrig: RecordSpec<SourceRecord> } = {
  fromBotBrig: {
    isValid: (s) => isNames(s.cards) && (s.ship === undefined || typeof s.ship === 'string'),
    clauses: (s) => [
      s.cards.length && s.ship
        ? `took ${cardsText(s.cards)} from the opponent's brig aboard ${s.ship}`
        : "took no one from the opponent's brig",
    ],
  },
};
