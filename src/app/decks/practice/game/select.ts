// The card selectors of the shared interpreter (#2315, #2266 › "The design"): a row names a selector (`CardSelector`),
// and the interpreter reads it once when the stage runs. A verb acts on the cards it gives, and "for each" is control
// flow over them: Hostile Takeover's stop, Risa Shore Leave's score per species and Building a Bridge's draw per Vorta
// all read the users of the cover here. The sources of cards (`CardSource`, #2318) are read here too.

import {
  downloadTakes,
  type CardSelector,
  type CardSource,
  type DownloadTest,
  type PlayAsIfInHandInstruction,
} from '../../../../lib/effectSteps';
import { rowCardTitleOf } from '../../../../lib/cardTitle';
import { timedCannotUseOf } from '../../../../lib/modifiers';
import { beneathMissionCards, destroyEventCandidates, missionOfCard } from '../orders';
import { commanderInPlayOf, ownerOf } from '../playRules';
import { findInstanceAnywhere, type CardInstance, type TableState } from '../tableReducer';
import { isNames, type RecordEntry } from './record/entries';
import { isStaffed } from './staffed';

/**
 * The cards of a `modify` instruction's `gainsSkillsOf` source the player picks one of (#2605, Torture's "one of your
 * captives"): the personnel of the source.
 */
export const gainsSkillsCandidates = (table: TableState, of: { source: CardSource }): CardInstance[] =>
  sourceCardsOf(table, of.source).filter((c) => String(c.card?.type ?? '').toLowerCase() === 'personnel');

/**
 * The cards of a `modify` instruction's `byPickedAttributeOf` source the player picks one of (#2655, Vision of Violence's "a
 * [Baj] personnel in your discard pile"): the cards of the source that pass its test.
 */
export const modifyPickCandidates = (table: TableState, of: { source: CardSource; test: DownloadTest[] }): CardInstance[] =>
  sourceCardsOf(table, of.source).filter((c) => downloadTakes({ test: of.test }, c.card));

/**
 * The cards of the discard pile a `playAsIfInHand` instruction lets the player play as if in hand (#2912): those of its source
 * that pass its test, in the pile's order.
 */
export const playAsIfInHandCandidates = (table: TableState, step: PlayAsIfInHandInstruction): CardInstance[] =>
  sourceCardsOf(table, step.source).filter((c) => downloadTakes({ test: step.test }, c.card));

/**
 * The cards of a source (#2318), in its order: the bot's brig of a bot game, the longest held first. A game by hand has
 * no opponent's brig: only the bot's dilemmas put a card in `botBrig`, so it is empty there. The discard pile (#2359) in
 * its own order, and the cards removed from the game (#2360) in the discard pile's order. `sourceId` is the ability's own
 * card, whose mission `beneathYourMissions` with `here` reads (#3061).
 */
export function sourceCardsOf(table: TableState, source: CardSource, sourceId?: string): CardInstance[] {
  switch (source.kind) {
    case 'botBrig':
      return table.botBrig;
    case 'discardPile':
      // The discard pile less the cards removed from the game, which the table keeps there too (#2359).
      return table.discard.filter((c) => !c.removedFromGame);
    case 'removedFromGame':
      // The cards removed from the game, kept in the discard pile, flagged (#2360).
      return table.discard.filter((c) => c.removedFromGame);
    case 'eventsInPlay':
      // Lustful Distraction (#2403): the events a destroy of an event picks from too.
      return destroyEventCandidates(table);
    case 'brig':
      // Ambitious Intellect (#2637): the player's brig, whose cards the table reads as the player's captives.
      return table.brig;
    case 'beneathMission':
      // Surprise Audit (#2600): the player's own cards beneath the missions of the title.
      return beneathMissionCards(table, source.title);
    case 'beneathYourMissions': {
      // Sarek Logical Being (#2912): every card beneath the player's missions, the dilemmas of the table's dilemma pile.
      // Solace Bio-Matter Collector (#3061), `here`: only beneath the mission of the ability's own card.
      const here = source.here ? (sourceId === undefined ? undefined : missionOfCard(table, sourceId)) : null;
      if (here === undefined) return [];
      return here === null ? table.missions.flatMap((slot) => slot.underMission) : (table.missions[here]?.underMission ?? []);
    }
    case 'commandedPersonnel': {
      // Symbol of Devotion (#2619): the personnel the player commands, stopped ones too, as `commandedNotOwnedOf` reads.
      // Tarquin Lonely Exile (#3274), `aboardShipAtSpaceMission`: only those in the crew of a ship the player commands at
      // a space mission (`missiontype` `s`, lower-cased by `parseCardData`), never an away team, the core or the brig.
      const aboard = source.aboardShipAtSpaceMission
        ? new Set(
            table.missions
              .filter((slot) => slot.mission?.card?.missiontype === 's')
              .flatMap((slot) => slot.ships.filter((ship) => commanderInPlayOf(ship) === 'player').flatMap((ship) => ship.crew ?? []))
              .map((c) => c.id),
          )
        : null;
      return commandedCardsOf(table, { stopped: true }).filter(
        (c) => String(c.card?.type ?? '').toLowerCase() === 'personnel' && (!aboard || aboard.has(c.id)),
      );
    }
    case 'core':
      return table.core;
    case 'onYourEvents':
      // Susan Khouri Humane Caregiver (#3053): the cards placed on the player's events of the core that pass the test.
      return table.core
        .filter((e) => String(e.card?.type ?? '').toLowerCase() === 'event' && downloadTakes({ test: source.test }, e.card))
        .flatMap((e) => e.placedOn ?? []);
    case 'atCompletedMission': {
      // Beta Cassius, Cardassian Outskirts (#2822): the mission the player completed last, the one the trigger is for.
      const index = table.completions?.at(-1);
      const slot = index === undefined ? undefined : table.missions[index];
      if (!slot) return [];
      if (!source.aboardCompletingShip) return [...slot.awayTeam, ...slot.ships.flatMap((s) => s.crew ?? [])];
      const attempt = table.attempt?.missionIndex === index ? table.attempt : undefined;
      const involved = slot.involved ?? [];
      const ship = attempt
        ? slot.ships.find((s) => s.id === attempt.shipId)
        : slot.ships.find((s) => s.crew?.some((c) => involved.includes(c.id)));
      return ship?.crew ?? [];
    }
    case 'drawnDilemmas': {
      // "those dilemmas" (#2657): the dilemma hand of a solo attempt in its choice; a bot's draw is not the player's.
      const attempt = table.attempt;
      return attempt?.phase === 'choose' && attempt.botSpend === undefined ? table.dilemmaHand : [];
    }
  }
}

/**
 * The card ids a selector names. `used` is the trigger entry of a trigger's stage: its `eventUsers` are the users of the
 * cover of its `missionCompleted` event (#2262), as the use recorded them, whether or not they are still on the table. A
 * stage of another subject, and an entry from before the cover, give none. `sourceId` is the trigger's source card, whose
 * named title `namedPersonnel` reads (#2483).
 */
export function selectedCardsOf(of: CardSelector, used: RecordEntry | undefined, table: TableState, sourceId?: string): string[] {
  switch (of.kind) {
    case 'coverUsers':
      return used?.kind === 'triggerUsed' && Array.isArray(used.eventUsers) ? used.eventUsers : [];
    case 'eventSubject':
    case 'presentSubject':
      // Are You Brain Dead?! (#2600): the personnel the use named; George Primmin (#2869), among those present.
      return used?.kind === 'triggerUsed' && Array.isArray(used.eventSubjects) ? used.eventSubjects : [];
    case 'thisCard':
      // Larson Security Team Member (#2784): the ability's own card.
      return sourceId ? [sourceId] : [];
    case 'commanded':
      // Fajo's Menagerie (#2403): the cards in play the player commands, never a card the stage downloaded into the hand
      // (`CardSelector`).
      // U.S.S. Relativity (#3071): with `test` and `stopped`, the cards that pass it, stopped ones too.
      return commandedCardsOf(table, { stopped: of.stopped === true })
        .filter((c) => !of.test || downloadTakes({ test: of.test }, c.card))
        .map((c) => c.id);
    case 'commandedNotOwned':
      // "a personnel you command but do not own" (#2449): a consumer such as `perUser` supplies the personnel test.
      return commandedNotOwnedOf(table).map((c) => c.id);
    case 'namedPersonnel': {
      // Deal With the Count Man (#2483): the personnel the player commands, stopped too, with the source's named title.
      const named = sourceId ? findInstanceAnywhere(table, sourceId)?.instance.named : undefined;
      if (!named) return [];
      return commandedCardsOf(table, { stopped: true })
        .filter((c) => String(c.card?.type ?? '').toLowerCase() === 'personnel' && rowCardTitleOf(c.card) === named.toLowerCase())
        .map((c) => c.id);
    }
    case 'staffedShipsHere':
      // Sherman's Planet (#2857): the staffed ships the player commands at the source's mission.
      return (sourceSlotOf(table, used, sourceId)?.ships ?? [])
        .filter((ship) => !ship.notInPlay && commanderInPlayOf(ship) === 'player' && isStaffed(ship, table))
        .map((ship) => ship.id);
    case 'awayTeamHere':
      // Genesis Planet (#2857): the away team at the source's mission, the cards "on this planet".
      return (sourceSlotOf(table, used, sourceId)?.awayTeam ?? []).filter((c) => !c.notInPlay).map((c) => c.id);
    case 'wasOnThis': {
      // Medical Teams (#2959): the cards that were on the destroyed source, still in the discard pile.
      const ids = used?.kind === 'triggerUsed' && isNames(used.eventPlacedOn) ? used.eventPlacedOn : [];
      return table.discard
        .filter((c) => ids.includes(c.id) && !c.removedFromGame && (!of.test || downloadTakes({ test: of.test }, c.card)))
        .map((c) => c.id);
    }
  }
}

/**
 * The mission slot whose mission card is the source of a selector (#2857): `sourceId`, or the source the use recorded,
 * a trigger's `target.source` or an order's card. Undefined when the source is no mission card.
 */
function sourceSlotOf(table: TableState, used: RecordEntry | undefined, sourceId: string | undefined) {
  const id = sourceId ?? (used?.kind === 'triggerUsed' ? used.target.source : used?.kind === 'orderUsed' ? used.id : undefined);
  return id === undefined ? undefined : table.missions.find((m) => m.mission?.id === id);
}

/**
 * Whether the card `id` cannot use its abilities, attributes and skills on `table` (#2483): a `cannotUse` change of the
 * attempt or of the turn (`timedCannotUseOf`). The collectors of orders, attempt abilities and trigger offers read it.
 */
export const cannotUseOnTable = (table: Pick<TableState, 'attempt' | 'turnTimed'>, id: string): boolean =>
  timedCannotUseOf({ timed: [...(table.attempt?.timed ?? []), ...(table.turnTimed ?? [])] }, id);

/**
 * The cards in play the player commands (#2403): the away teams, the ships and their crews, the core and the cards
 * placed on the mission cards, never the brig, which holds the opponent's cards, and never a card placed from outside
 * play (`notInPlay`). A stopped card is left out, as "you command" counts the unstopped personnel (#1751): "You cannot
 * use the game text, attributes, icons, or any other characteristic of any of your personnel or ships that are stopped"
 * (Glossary › stopped, p. 20).
 */
export function commandedCardsOf(table: TableState, { stopped = false }: { stopped?: boolean } = {}): CardInstance[] {
  const cards = [
    ...table.missions.flatMap((m) => [
      ...(m.mission?.placedOn ?? []),
      ...m.awayTeam,
      ...m.ships.flatMap((ship) => [ship, ...(ship.crew ?? [])]),
    ]),
    ...table.core,
  ];
  // A card in play the bot commands (#2449, `commanderOf`) is not the player's.
  return cards.filter((c) => !c.notInPlay && (stopped || !c.stopped) && commanderInPlayOf(c) === 'player');
}

/**
 * The cards the player commands but does not own (#2449): those of `commandedCardsOf` the player does not own, stopped
 * ones too (#2448). "You remain the owner of a card for the entire game, even if an opponent takes command of that
 * card" (Play and Draw Cards › Important Game Terms, p. 9), and "When your card is stopped, you do not "lose command" of
 * that card" (Glossary › stopped, p. 19). Placing a card uses none of its characteristics, the reason #1751 left
 * stopped cards out of `commandedCardsOf`. Biological Distinctiveness's "a personnel you command but do not own".
 */
export const commandedNotOwnedOf = (table: TableState): CardInstance[] =>
  commandedCardsOf(table, { stopped: true }).filter((c) => ownerOf(c) !== 'player');

/**
 * The card of the `played` event a trigger was taken on (#2512), by the instance id its `triggerUsed` entry recorded
 * (`eventPlayed`), wherever it is now; null for another entry, or a card no longer anywhere.
 */
export function eventPlayedCardOf(table: TableState, used: RecordEntry | undefined): CardInstance['card'] | null {
  if (used?.kind !== 'triggerUsed' || typeof used.eventPlayed !== 'string') return null;
  return findInstanceAnywhere(table, used.eventPlayed)?.instance.card ?? null;
}
