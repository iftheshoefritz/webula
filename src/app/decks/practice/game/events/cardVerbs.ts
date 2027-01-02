// The game half of the family of the card verbs (#3302, batch 8 of #3184): the readers of the log of the fourteen kinds
// of a verb that moves, shows or changes cards. The data half, the shapes and the specs, is
// `src/lib/triggers/events/cardVerbs.ts`. A new fact on an event changes the shape there and the reader here.
//
// The readers of an effect's records are `fromRecord`; `shownEventsOf` and `discardPileEventsOf` give several kinds in
// the order of the records, so each stays whole, and `discardPileEventsOf` gives the verb kill's `killed` too. The
// events of the entry itself, the discards of a cost and an attempt ability's examine and gain, are `fromEntry`, after
// the records. A prevent's removal instead (`insteadRemoved`) came before the effect, so it is `beforeRecords`. A family
// that gives one of these kinds builds it with a builder of this file (`insteadRemoved`, `dilemmaRemoved`).

import type { ExchangePlace, RemoveOf } from '../../../../../lib/effectSteps';
import type { GameEvent, GameEventCard, GameEventOf } from '../../../../../lib/triggers/model';
import type { DownloadedTo } from '../../../../../lib/triggers/events/cardVerbs';
import { skillLevelsOf } from '../../../../../lib/attemptAbilities';
import { skillsGainedOf, skillsLostOf, timedSkillsOf } from '../../../../../lib/modifiers';
import { INTO_ITS_AWAY_TEAM, INTO_THE_HAND, ON_TOP_OF_THE_DRAW_DECK } from '../download';
import { isIndex, type PlayEffectRecord, type RecordEntry } from '../record/entries';
import { findInstanceAnywhere, type TableState } from '../../tableReducer';
import { modifierCardOf, tableReadOf } from '../../tableView';
import { heldCard, locatedCards, namedCard, namedCards, names, nameOf, onTable, type GameEventModule, type Located } from './shared';

const exchangedEvent = (
  original: GameEventCard[],
  replacement: GameEventCard[],
  originalPlace: ExchangePlace['kind'],
  replacementPlace: ExchangePlace['kind'],
): GameEventOf<'exchanged'> => ({ kind: 'exchanged', original, replacement, originalPlace, replacementPlace });

/**
 * The exchanges of an effect's records (#2303): one `exchanged` for each record of the verb `exchange`, read back from
 * the shape its pair of places writes (`game/instructions/exchange/run.ts`), with each card found at the place it went to. A record of
 * no exchange (no card on a side, or skipped) gives none.
 */
export function exchangedEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  const under = table.missions.flatMap((m) => m.underMission ?? []);
  const onTableCards = locatedCards(table)
    .filter(onTable)
    .map((f) => f.instance);
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s) return [];
    switch (s.step) {
      case 'exchangeDilemma':
        // The Trial Never Ended: the faced dilemma to the top of the dilemma pile, its top card beneath the mission.
        return typeof s.card === 'string' && typeof s.took === 'string'
          ? [exchangedEvent([heldCard(table.dilemmaPile, s.card)], [heldCard(under, s.took)], 'eventDilemma', 'dilemmaPileTop')]
          : [];
      case 'exchangeFacedDilemma':
        // Telle Macet's Aide: the dilemma about to be faced beneath the mission, the dual one on top of the stack.
        return typeof s.card === 'string' && typeof s.took === 'string'
          ? [exchangedEvent([heldCard(under, s.card)], [heldCard(table.dilemmaStack, s.took)], 'eventDilemma', 'beneathMission')]
          : [];
      case 'exchangeBeneath':
        // Ishka Moogie (#3042): the top card of the draw deck beneath the mission, the card from beneath it on top.
        if (s.from === 'drawDeckTop')
          return typeof s.card === 'string' && typeof s.took === 'string'
            ? [exchangedEvent([heldCard(under, s.card)], [heldCard(table.drawDeck.slice(0, 1), s.took)], 'drawDeckTop', 'beneathMission')]
            : [];
        // The trigger's card from beneath a mission into the core, the core card beneath the mission (#2568).
        return typeof s.card === 'string' && typeof s.took === 'string'
          ? [exchangedEvent([heldCard(table.core, s.card)], [heldCard(under, s.took)], 'sourceCard', 'core')]
          : [];
      case 'exchangeDiscard':
        if (typeof s.card !== 'string' || typeof s.took !== 'string') return [];
        // Ke Hovath The Sirah (#3043): the hand card to the discard pile, the discard pile's into the hand.
        if (s.into === 'hand')
          return [exchangedEvent([heldCard(table.discard, s.card)], [heldCard(table.hand, s.took)], 'hand', 'discardPile')];
        // Borum Selfless Hero (#3043): the ability's own card to the discard pile, the discard pile's into its place.
        if (s.into === 'play')
          return [exchangedEvent([heldCard(table.discard, s.card)], [heldCard(onTableCards, s.took)], 'thisCard', 'discardPile')];
        // Orb of Prophecy and Change (#2955): the personnel present to the discard pile, the discard pile's into the attempt.
        return typeof s.card === 'string' && typeof s.took === 'string'
          ? [exchangedEvent([heldCard(table.discard, s.card)], [heldCard(onTableCards, s.took)], 'commandedPersonnel', 'discardPile')]
          : [];
      case 'exchangeTop':
        // Yelgrun Blunt Negotiator (#3055): the hand on the bottom of the draw deck; the cards taken are not named.
        if (Array.isArray(s.hand))
          return s.hand.length
            ? [
                exchangedEvent(
                  s.hand.map((name) => heldCard(table.drawDeck, name)),
                  [],
                  'hand',
                  'drawDeckBottom',
                ),
              ]
            : [];
        // Seven of Nine Efficient Analyst: the hand card on top of the draw deck; the card taken is not named.
        return typeof s.card === 'string' ? [exchangedEvent([heldCard(table.drawDeck, s.card)], [], 'hand', 'drawDeckTop')] : [];
      case 'exchange':
        // Vidiian Organ Bank, The Crossing: the commanded personnel to the hand, or the discard pile, and the hand's in.
        return typeof s.fromTable === 'string' && typeof s.fromHand === 'string'
          ? [
              exchangedEvent(
                [heldCard(s.replaced ? table.discard : table.hand, s.fromTable)],
                [heldCard(onTableCards, s.fromHand)],
                'commandedPersonnel',
                'hand',
              ),
            ]
          : [];
      case 'fromDiscard': {
        // Observation Drone: the discard pile's cards into the draw deck, as many of the draw deck to the discard pile.
        const cards = names(s.cards);
        const fromDeck = names(s.fromDeck);
        return s.fromDeck !== undefined && cards.length && fromDeck.length
          ? [
              exchangedEvent(
                cards.map((n) => heldCard(table.drawDeck, n)),
                fromDeck.map((n) => heldCard(table.discard, n)),
                'discardPile',
                'drawDeck',
              ),
            ]
          : [];
      }
      default:
        return [];
    }
  });
}

/**
 * The examines and reveals of an effect's records (#2307): one `cardsExamined` for each record of the verb `examine`, one
 * `cardsRevealed` for each of `reveal`, read back from the shape its selector writes (`game/instructions/examine.ts`,
 * `game/instructions/reveal.ts`). An examine's event counts the cards shown and names none (#1561); a reveal's names
 * them, each found in the hand where it still is.
 * A skipped record gives none.
 */
export function shownEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s) return [];
    switch (s.step) {
      case 'examine': {
        // The top of the draw deck: the cards taken, and those placed on the bottom or the top.
        const count = names(s.taken).length + (typeof s.bottom === 'number' ? s.bottom : 0) + (typeof s.top === 'number' ? s.top : 0);
        // A reveal of the top of the draw deck (#2619, You Could Be Invaluable): its cards named, wherever they went.
        if (s.revealed !== undefined)
          return [{ kind: 'cardsRevealed', from: 'drawDeckTop', cards: names(s.revealed).map((name): GameEventCard => ({ name })) }];
        // The dilemma pile (#2567): `ExamineOf` has no selector of its bottom, so either end reads as an examine of the pile.
        return [{ kind: 'cardsExamined', from: s.dilemmaPile ? 'dilemmaPileTop' : 'drawDeckTop', count }];
      }
      case 'examineStack':
        return [{ kind: 'cardsExamined', from: 'dilemmaStack', count: typeof s.count === 'number' ? s.count : 0 }];
      case 'examineUnchosen':
        return [{ kind: 'cardsExamined', from: 'unchosenDilemmas', count: typeof s.count === 'number' ? s.count : 0 }];
      case 'revealHand': {
        // Each name takes the next card of the hand of that name, so two copies are two cards.
        const left = [...table.hand];
        const cards = names(s.cards).map((name): GameEventCard => {
          const at = left.findIndex((c) => nameOf(c) === name);
          return at < 0 ? { name } : { id: left.splice(at, 1)[0].id, name };
        });
        return [{ kind: 'cardsRevealed', from: 'hand', cards }];
      }
      case 'revealTop':
        // The top of the draw deck (#2874, Rata Profiteer), by name: the cards stay where they were.
        return [{ kind: 'cardsRevealed', from: 'drawDeckTop', cards: names(s.cards).map((name) => ({ name })) }];
      case 'revealDilemmas':
        // The top of the dilemma pile (#2308, Joachim), by name: the cards removed this way have left it, the rest are
        // shuffled in. Field Studies' (#2548): the cards beneath its mission have left it, the rest stay on top.
        return [{ kind: 'cardsRevealed', from: 'dilemmaPileTop', cards: names(s.cards).map((name) => ({ name })) }];
      default:
        return [];
    }
  });
}

/**
 * A place on a headquarters mission (#2547, #2548): the cards in the away team of the mission, or aboard the ship, the
 * record names. A place of no card gives none.
 */
function atHeadquartersEvents(table: TableState, s: { cards?: unknown; mission?: unknown; ship?: unknown }): GameEvent[] {
  const cards = names(s.cards);
  const slot = !cards.length
    ? -1
    : typeof s.ship === 'string'
      ? table.missions.findIndex((m) => m.ships.some((sh) => nameOf(sh) === s.ship))
      : table.missions.findIndex((m) => m.mission && nameOf(m.mission) === s.mission);
  if (slot < 0) return [];
  const group =
    typeof s.ship === 'string'
      ? table.missions[slot].ships.filter((sh) => nameOf(sh) === s.ship).flatMap((sh) => sh.crew ?? [])
      : table.missions[slot].awayTeam;
  return [{ kind: 'placed', cards: cards.map((n) => heldCard(group, n)), to: 'headquarters', missionIndex: slot }];
}

/**
 * The places of an effect's records (#2316): one `placed` for each record of the verb place (`game/instructions/place/`), read back
 * from the shape its selector and destination write, with each card found at the place it went to. A record of no
 * place (no card, no mission, or skipped) gives none.
 */
export function placedEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s) return [];
    // Rescue Captives (#2548): the place after the discard of the record's lead.
    if (s.placedAtHeadquarters) return atHeadquartersEvents(table, s.placedAtHeadquarters);
    // Zek The Grand Nagus (#3042): the revealed card beneath the mission the record names, after the reveal of its lead.
    if (s.placedBeneath) {
      const { cards, mission } = s.placedBeneath;
      const slot = table.missions.findIndex((m) => m.mission && nameOf(m.mission) === mission);
      return slot >= 0
        ? [
            {
              kind: 'placed',
              cards: cards.map((n) => heldCard(table.missions[slot].underMission, n)),
              to: 'beneathMission',
              missionIndex: slot,
            },
          ]
        : [];
    }
    switch (s.step) {
      case 'beneath': {
        // Oo-mox: the trigger's card beneath the mission the record names.
        const slot = typeof s.mission === 'string' ? table.missions.findIndex((m) => m.mission && nameOf(m.mission) === s.mission) : -1;
        return slot >= 0 && typeof s.card === 'string'
          ? [{ kind: 'placed', cards: [heldCard(table.missions[slot].underMission, s.card)], to: 'beneathMission', missionIndex: slot }]
          : [];
      }
      case 'dilemmasBeneath':
      case 'cardsBeneath': {
        // A British Tar (#2644): the top of the dilemma pile beneath the mission the record names. Obol, Kol (#2909): a
        // card of the hand or of the draw deck.
        const cards = names(s.cards);
        const slot =
          typeof s.mission === 'string' && cards.length
            ? table.missions.findIndex((m) => m.mission && nameOf(m.mission) === s.mission)
            : -1;
        return slot >= 0
          ? [
              {
                kind: 'placed',
                cards: cards.map((n) => heldCard(table.missions[slot].underMission, n)),
                to: 'beneathMission',
                missionIndex: slot,
              },
            ]
          : [];
      }
      case 'overcomeToPile':
        // Shran In Archer's Debt: the overcome dilemma on the bottom of the dilemma pile.
        return typeof s.card === 'string'
          ? [{ kind: 'placed', cards: [heldCard(table.dilemmaPile, s.card)], to: 'dilemmaPileBottom' }]
          : [];
      case 'fromBotBrig': {
        // Akritirian Detention Facility (#2318): the personnel of the bot's brig aboard the ship the record names.
        const cards = names(s.cards);
        const slot =
          typeof s.ship === 'string' && cards.length ? table.missions.findIndex((m) => m.ships.some((sh) => nameOf(sh) === s.ship)) : -1;
        if (slot < 0) return [];
        const crew = table.missions[slot].ships.filter((sh) => nameOf(sh) === s.ship).flatMap((sh) => sh.crew ?? []);
        return [{ kind: 'placed', cards: cards.map((n) => heldCard(crew, n)), to: 'aboardShipHere', missionIndex: slot }];
      }
      case 'place': {
        // Geordi La Forge Battleship Engineer (#2021, #2347): the cost's ship on the ship row of the mission the record
        // names. A place of no ship gives none.
        const slot =
          typeof s.ship === 'string' && typeof s.mission === 'string'
            ? table.missions.findIndex((m) => m.mission && nameOf(m.mission) === s.mission)
            : -1;
        return slot >= 0
          ? [{ kind: 'placed', cards: [heldCard(table.missions[slot].ships, s.ship!)], to: 'shipRow', missionIndex: slot }]
          : [];
      }
      case 'atHeadquarters':
        // Common Ground (#2547): the cards of the hand.
        return atHeadquartersEvents(table, s);
      case 'revealDilemmas': {
        // Field Studies (#2548): the revealed dilemmas beneath the mission the record names. Joachim's names none.
        const cards = names(s.beneath);
        const slot = cards.length ? table.missions.findIndex((m) => m.mission && nameOf(m.mission) === s.mission) : -1;
        return slot >= 0
          ? [
              {
                kind: 'placed',
                cards: cards.map((n) => heldCard(table.missions[slot].underMission, n)),
                to: 'beneathMission',
                missionIndex: slot,
              },
            ]
          : [];
      }
      case 'topOnThis':
      case 'unchosenOnThis':
      case 'handOnThis':
      case 'inPlayOnThis': {
        // Rule of Acquisition #102, Learning Curve, Storage Compartment, Heightened Perception (#2317): the cards on the
        // trigger's card in the core. Watch Dog's order (#2516): the cards of the hand on the order's card. Holding Cell (#2696): the cards from play on the
        // played event. A place of no card gives none.
        const names = Array.isArray(s.cards) ? s.cards.filter((n): n is string => typeof n === 'string') : [];
        const on = table.core.flatMap((c) => c.placedOn ?? []);
        return names.length ? [{ kind: 'placed', cards: names.map((n) => heldCard(on, n)), to: 'onThis' }] : [];
      }
      case 'inPlayToDiscard':
        // Genesis Planet (#2857): the cards of the planet, now in the discard pile.
        return s.cards.length
          ? [{ kind: 'placed', cards: namedCards(table, names(s.cards), (f) => f.place === 'discard'), to: 'discardPile' }]
          : [];
      case 'inPlayToDeck':
        // Katherine Pulaski Chief Medical Officer (#2880): the personnel, now in the draw deck.
        return s.cards.length ? [{ kind: 'placed', cards: names(s.cards).map((n) => heldCard(table.drawDeck, n)), to: 'drawDeck' }] : [];
      case 'bottom': {
        // Miracle Working, Optimism (#2354): the cards of the hand on the bottom of the draw deck. The record keeps their
        // count alone, so they are the bottom cards of the deck, in the order placed, each by its id. A place of no card
        // gives none. William Gardner (#2909): on its top, the top cards.
        const count = isIndex(s.count) ? Math.min(s.count, table.drawDeck.length) : 0;
        const cards = s.top ? table.drawDeck.slice(0, count) : table.drawDeck.slice(-count);
        return count
          ? [{ kind: 'placed', cards: cards.map((c) => ({ id: c.id, name: nameOf(c) })), to: s.top ? 'drawDeckTop' : 'drawDeckBottom' }]
          : [];
      }
      case 'fromDiscard': {
        // Three of Nine Tactician Drone, Duranja (#2359): the picked cards of the discard pile in the draw deck, or on its
        // top, or on its bottom (#2402). Not an exchange (`fromDeck`, Observation Drone) nor a take into the hand (`takenEventsOf`). The take of
        // Elder T'Pol's cards removed from the game (#2360) wrote the same shape into the draw deck, so it gives it too. A
        // pick of 0 gives none.
        const cards = names(s.cards);
        // Accession (#2401): into the attempting group, found in the away teams and crews.
        if (s.to === 'attempt') {
          const groups = table.missions.flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((sh) => sh.crew ?? [])]);
          return cards.length ? [{ kind: 'placed', cards: cards.map((n) => heldCard(groups, n)), to: 'joinsAttempt' }] : [];
        }
        // The cards a prevent of a take into the hand placed instead (#2439, Emanations), on the bottom of the draw deck.
        const prevented = s.to === 'hand' && s.prevented ? names(s.prevented.cards) : [];
        if (prevented.length) return [{ kind: 'placed', cards: prevented.map((n) => heldCard(table.drawDeck, n)), to: 'drawDeckBottom' }];
        // Second Breakfast (#2657), Sarek Logical Being (#2912): dilemmas returned to the bottom of the dilemma pile.
        if (s.to === 'dilemmaPileBottom')
          return cards.length ? [{ kind: 'placed', cards: cards.map((n) => heldCard(table.dilemmaPile, n)), to: 'dilemmaPileBottom' }] : [];
        return s.fromDeck === undefined && s.to !== 'hand' && s.to !== 'discardPile' && cards.length
          ? [
              {
                kind: 'placed',
                cards: cards.map((n) => heldCard(table.drawDeck, n)),
                to: s.to === 'deckTop' ? 'drawDeckTop' : s.to === 'deckBottom' ? 'drawDeckBottom' : 'drawDeck',
              },
            ]
          : [];
      }
      default:
        return [];
    }
  });
}

/**
 * The takes into the hand of an effect's records (#2360, `game/instructions/take.ts`): one `taken` for each `fromDiscard` record with
 * `to: 'hand'`, the cards of the discard pile, or of the bot's brig (`fromBotBrig`), each found in the hand, where it
 * went revealed; and for each with `to: 'discardPile'` (#2879), the cards removed from the game, found in the discard
 * pile. A take of no card, or skipped, gives none.
 */
export function takenEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s || s.step !== 'fromDiscard' || (s.to !== 'hand' && s.to !== 'discardPile')) return [];
    const cards = names(s.cards);
    const to = s.to;
    return cards.length ? [{ kind: 'taken', cards: cards.map((n) => heldCard(to === 'hand' ? table.hand : table.discard, n)), to }] : [];
  });
}

/**
 * The destroys, discards and kills of an effect's records (#2329, `game/toDiscardPile.ts`), in the order of the records:
 * one `destroyed` for each `destroy` record that names a card (Sickbay's own card, and the events in play the player
 * picked, #2347), each found in the discard pile; one `discarded` for each record with a discard of the top of the draw
 * deck (`discardedTop`, Quintessence), by count, with its cards where the record names them (#2958,
 * `discardedTopCards`, or a stage's lead discard `fromTop`); one `discarded` from the `hand` for each `discard` record that names
 * a card (#2353, the hand's pick, `discardFromHand`), and for each record's `discardedAtRandom` (#2531), each found in
 * the discard pile; and one `killed` for each random
 * kill (`killRandom`, Empok Nor), each picked kill of an order (`kill`, #2696) and each kill an option's cost paid (`option`,
 * #2865), not by a dilemma. A record that moved no card, or skipped, gives none.
 */
export function discardPileEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  const inDiscard = (f: Located): boolean => f.place === 'discard';
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s) return [];
    const cards = names((s as { cards?: unknown }).cards);
    // Disruptive Presence's random discard after the stage's lead (#2531).
    const atRandom = names(s.discardedAtRandom);
    // A stage's lead discard of the top of the draw deck (#2958), not of the hand.
    const fromTop = s.step === 'discard' && 'fromTop' in s && s.fromTop === true;
    return [
      ...(s.step === 'destroy' && cards.length
        ? [
            {
              kind: 'destroyed' as const,
              cards: namedCards(table, cards, inDiscard),
              // The cards on them (#2959), which went to the discard pile with them.
              ...('placedOn' in s && Array.isArray(s.placedOn)
                ? { placedOn: s.placedOn.map((on) => namedCards(table, names(on), inDiscard)) }
                : {}),
            },
          ]
        : []),
      // The names of the top's cards (#2958), found in the discard pile, where a record has them.
      ...(typeof s.discardedTop === 'number' && s.discardedTop > 0
        ? [
            {
              kind: 'discarded' as const,
              from: 'drawDeckTop' as const,
              count: s.discardedTop,
              ...(names(s.discardedTopCards).length ? { cards: namedCards(table, names(s.discardedTopCards), inDiscard) } : {}),
            },
          ]
        : []),
      ...(fromTop && cards.length
        ? [{ kind: 'discarded' as const, from: 'drawDeckTop' as const, cards: namedCards(table, cards, inDiscard), count: cards.length }]
        : []),
      // Edward Jellico Brusque Martinet (#3053): the revealed cards of the top a reveal discarded.
      ...(s.step === 'revealTop' && names(s.discarded).length
        ? [
            {
              kind: 'discarded' as const,
              from: 'drawDeckTop' as const,
              cards: namedCards(table, names(s.discarded), inDiscard),
              count: names(s.discarded).length,
            },
          ]
        : []),
      ...(s.step === 'discard' && cards.length && !fromTop
        ? [
            {
              kind: 'discarded' as const,
              from: 'hand' as const,
              cards: namedCards(table, cards, inDiscard),
              count: cards.length,
            },
          ]
        : []),
      ...(atRandom.length
        ? [
            {
              kind: 'discarded' as const,
              from: 'hand' as const,
              cards: namedCards(table, atRandom, inDiscard),
              count: atRandom.length,
            },
          ]
        : []),
      ...(s.step === 'kill' && cards.length
        ? [{ kind: 'killed' as const, cards: namedCards(table, cards, inDiscard), byDilemma: false }]
        : []),
      ...(s.step === 'killRandom' && cards.length
        ? [{ kind: 'killed' as const, cards: namedCards(table, cards, inDiscard), byDilemma: false }]
        : []),
      // Alice 471 (#2865): the kill of herself an option's cost paid.
      ...(s.step === 'option' && names(s.killed).length
        ? [{ kind: 'killed' as const, cards: namedCards(table, names(s.killed), inDiscard), byDilemma: false }]
        : []),
    ];
  });
}

/**
 * The removals from the game of an effect's records (#2297, `game/instructions/removeFromGame.ts`), in the order of the records: one
 * `removedFromGame` for each record that removed a card, with the selector it came from, read from the shape it wrote:
 * a `remove` with `removed` (the player's pick), a `remove` with `cards` (the top of the dilemma pile), and the `removed`
 * of a reveal's `revealDilemmas` record (the cards revealed this way). Each card is found in the discard pile, flagged.
 * A record that removed no card, or skipped, gives none.
 */
export function removedFromGameEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  const removed = table.discard.filter((c) => c.removedFromGame);
  const event = (from: RemoveOf['kind'], cards: string[]): GameEvent[] =>
    cards.length ? [{ kind: 'removedFromGame', from, cards: cards.map((n) => heldCard(removed, n)) }] : [];
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s) return [];
    if (s.step === 'remove') {
      // The resolving event's own removal (#2545) names no card: its entry's end is the event's.
      if ('thisEvent' in s) return [];
      // Bajoran Gratitude Festival's pick of the discard pile (#2543).
      // Warrior's Resolve's card of the discard pile at random (#2689).
      // Cultist Attack's each interrupt of the discard pile (#2639).
      if ('fromDiscard' in s)
        return event(s.atRandom ? 'randomFromSource' : s.each ? 'eachFromSource' : 'pickedFromSource', names(s.fromDiscard));
      // Ambitious Intellect's dilemma of the `aboutToReturn` event (#2637).
      if ('eventDilemma' in s) return event('eventDilemma', names([s.removed]));
      // A trigger's own card (#2457, Annexation Drone).
      if ('ownCard' in s) return event('sourceCard', names(s.ownCard));
      // The personnel a trigger's use named (#3276, Singular Purpose).
      if ('eventSubject' in s) return event('eventSubject', names(s.eventSubject));
      return 'removed' in s ? event('pickedDilemma', names([s.removed])) : event('dilemmaPileTop', names(s.cards));
    }
    if (s.step === 'revealDilemmas') return event('revealedThisWay', names(s.removed));
    // The cost of an option (#2822, Sha Ka Ree's ship of the discard pile).
    if (s.step === 'option') return event('pickedFromSource', names(s.removed));
    // Borum Selfless Hero (#3043): the order's own card, after its exchange.
    if (s.step === 'exchangeDiscard') return event('thisCard', names(s.removed));
    return [];
  });
}

/**
 * The returns of an effect's records (#2553, `game/instructions/return.ts`): one `returned` for each `return` record that names a
 * card, each found in the hand. A return of no card, or skipped, gives none.
 */
export function returnedEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s || s.step !== 'return') return [];
    const cards = names(s.cards);
    return cards.length ? [{ kind: 'returned', cards: cards.map((n) => heldCard(table.hand, n)), to: 'hand' }] : [];
  });
}

/**
 * The verb gain of a trigger's, an order's or a play's `modify` (#2956): one `skillGained` for each card and each skill a
 * `modify` record gave it, the card found on the table, as an attempt ability's gain gives (#2331). Parek Privileged
 * Legate's "When this personnel gains a skill" hears both. A change of numbers or keywords alone, or skipped, gives none.
 */
export function skillGainedEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s || s.step !== 'modify') return [];
    const gained = names(s.skills);
    return names(s.cards).flatMap((n) => skillGainedOf(table, namedCard(table, n, onTable), gained));
  });
}

// The levels of `skill` the personnel `id` has on the table now (#2974): printed, given by the table (`skillsGainedOf`)
// and gained for a time (`timedSkillsOf`), as `skillsNowOf` reads them.
function skillLevelsNowOf(table: TableState, id: string | undefined, skill: string): number {
  const card = id === undefined ? undefined : findInstanceAnywhere(table, id)?.instance;
  if (!card) return 0;
  const { view } = tableReadOf(table);
  const key = skill.toLowerCase();
  const count = (skills: string[]) => skills.filter((k) => k.toLowerCase() === key).length;
  const levels = [...skillLevelsOf(card.card?.skills), ...skillsGainedOf(view, modifierCardOf(card)), ...timedSkillsOf(view, card.id)];
  // A level its own text makes it lose (#2837).
  return Math.max(0, count(levels) - count(skillsLostOf(view, modifierCardOf(card))));
}

// One `skillGained` for each skill of `gained` (a skill once per level), of the card `card` (#2331, #2956). The card had
// the skill already (#2974) when it has more levels of it on the table now than the gain gave.
export const skillGainedOf = (table: TableState, card: GameEventCard, gained: string[]): GameEvent[] =>
  [...new Set(gained)].map((skill) => ({
    kind: 'skillGained' as const,
    cards: [card],
    skill,
    ...(skillLevelsNowOf(table, card.id, skill) > gained.filter((k) => k === skill).length ? { alreadyHad: true as const } : {}),
  }));

/**
 * The removals of damage of an effect's records (#2297, `game/instructions/removeDamage.ts`): one `damageRemoved` for each
 * `removeDamage` record that names a card, found where it went (the discard pile, or the dilemma pile for a dilemma),
 * with the ship it left, found on a ship row. A removal of no card, or skipped, gives none.
 */
export function damageRemovedEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s || s.step !== 'removeDamage' || typeof s.card !== 'string') return [];
    const toPile = s.to === 'dilemmaPile';
    const ship = typeof s.ship === 'string' ? { ship: namedCard(table, s.ship, (f) => f.place === 'shipRow') } : {};
    return [
      {
        kind: 'damageRemoved',
        cards: [heldCard(toPile ? table.dilemmaPile : table.discard, s.card)],
        ...ship,
        to: toPile ? 'dilemmaPileBottom' : 'discard',
      },
    ];
  });
}

// The words of a `placed` on a card, `on <card>` (`placeDownloaded`).
const ON_CARD = /^on /;

// Where a download's record says its cards went (#2358): its `placed`, or none for the hand or, when the entry played
// them from the draw deck, aboard. Undefined for a `placed` no download writes.
function downloadedTo(placed: unknown, played: boolean): DownloadedTo | undefined {
  if (placed === undefined) return played ? 'aboard' : 'hand';
  if (typeof placed !== 'string') return undefined;
  if (placed === ON_TOP_OF_THE_DRAW_DECK) return 'drawDeckTop';
  if (placed === INTO_ITS_AWAY_TEAM) return 'awayTeam';
  if (placed === 'in the core') return 'core';
  if (placed === 'in the discard pile') return 'discardPile';
  if (placed === INTO_THE_HAND) return 'hand';
  if (placed.startsWith('beneath ')) return 'beneathMission';
  if (placed.startsWith('aboard ')) return 'aboard';
  if (placed.startsWith('present with ')) return 'presentWith';
  if (ON_CARD.test(placed)) return 'on';
  return undefined;
}

/**
 * The downloads of an effect's records (#2357, #2358, the verb download, `game/download.ts`), in the order of the
 * records, read from the shape the kind wrote, each card found where it went: a `download` with `copyOf` (#1746), or
 * with no `placed` and none of its cards in `played`, into the hand; `placed: 'on top of the draw deck'` onto the draw
 * deck; `'into its away team'` into the away team of a mission's spend (#2098); `'aboard <ship>'` into that ship's crew;
 * `'in the core'`, `'in the discard pile'`, `'on <card>'` and `'present with <card>'` to those places (`placeDownloaded`),
 * and a second card named by `discarded` (#2175, Kreetassa) to the discard pile. A download with `play` (#1811) writes
 * no `placed`, with the move of its play from the draw deck in the same entry: `played` names those cards, which went
 * aboard, and that move gives `played` too. A download of no card, to a place the record does not name, or skipped,
 * gives none.
 */
export function downloadedEventsOf(
  table: TableState,
  effect: PlayEffectRecord | null | undefined,
  played: ReadonlySet<string> = new Set(),
): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  const event = (cards: GameEventCard[], to: DownloadedTo): GameEvent[] => [{ kind: 'downloaded', cards, to }];
  const anywhere = (n: string, pick: (f: Located) => boolean) => namedCard(table, n, pick);
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s || s.step !== 'download') return [];
    const where = (to: DownloadedTo, n: string): GameEventCard => {
      switch (to) {
        case 'hand':
          return heldCard(table.hand, n);
        case 'drawDeckTop':
          return heldCard(table.drawDeck, n);
        case 'awayTeam':
          return anywhere(n, (f) => f.place === 'awayTeam');
        case 'aboard':
          return anywhere(n, (f) => f.place === 'crew');
        case 'core':
          return heldCard(table.core, n);
        case 'discardPile':
          return heldCard(table.discard, n);
        case 'presentWith':
          return anywhere(n, onTable);
        case 'on':
          return anywhere(n, (f) => f.on === String(s.placed).replace(ON_CARD, ''));
        case 'beneathMission':
          return heldCard(
            table.missions.flatMap((m) => m.underMission),
            n,
          );
      }
    };
    const all = names(s.cards);
    if (!all.length) return [];
    if (typeof s.copyOf === 'string')
      return event(
        all.map((n) => heldCard(table.hand, n)),
        'hand',
      );
    if (Array.isArray(s.placeEach)) {
      // Call of the Nagus (#2538): each card to its own place, in the order of `cards`.
      const each = s.placeEach;
      return all.flatMap((n, i) => {
        const to = downloadedTo(each[i], false);
        return to ? event([where(to, n)], to) : [];
      });
    }
    const discarded = typeof s.discarded === 'string' && all.length > 1 && all[all.length - 1] === s.discarded ? [s.discarded] : [];
    const cards = discarded.length ? all.slice(0, -1) : all;
    const rest = discarded.length
      ? event(
          discarded.map((n) => heldCard(table.discard, n)),
          'discardPile',
        )
      : [];
    const to = downloadedTo(
      s.placed,
      cards.some((n) => played.has(n)),
    );
    if (!to) return [];
    return [
      ...event(
        cards.map((n) => where(to, n)),
        to,
      ),
      ...rest,
    ];
  });
}

/**
 * The shuffles of an effect's records (#2356, the verb shuffle, `game/instructions/shuffle.ts`), in the order of the records, read
 * from the shape the kind wrote: a `shuffle` with `hand` shuffled the hand into the draw deck; the tail `shuffled` the
 * draw deck alone, read on a `download` as the log reads it (shuffled unless `shuffled` is false, as every download
 * before #1863 was); the tail `dilemmaPileShuffled`, and a `revealDilemmas` record (#2308, Joachim), whose own record
 * names the shuffle of its pile, the dilemma pile. A skipped stage gives none.
 */
export function shuffledEventsOf(effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s) return [];
    const withHand = s.step === 'shuffle' && isIndex(s.hand);
    const drawDeck = withHand || (s.step === 'download' ? s.shuffled !== false : s.shuffled === true);
    // Field Studies' reveal (#2548), with `beneath`, shuffles no pile; nor does one that leaves the cards in place (#2645).
    const dilemmaPile = s.dilemmaPileShuffled === true || (s.step === 'revealDilemmas' && s.beneath === undefined && s.inPlace !== true);
    return [
      ...(drawDeck ? [{ kind: 'shuffled' as const, pile: 'drawDeck' as const, withHand }] : []),
      ...(dilemmaPile ? [{ kind: 'shuffled' as const, pile: 'dilemmaPile' as const, withHand: false }] : []),
    ];
  });
}

// The discard of the top of the draw deck of a cost (#2958), of an order, a trigger, an attempt ability or a play's choice
// (Type III Galor): the verb discard's event, with its
// cards, top first, found in the discard pile. It goes after the entry's other events, so an older save's records keep
// their addresses.
// An order's cost of several parts names them in its `parts`.
export function costTopDiscards(table: TableState, cost: unknown): GameEvent[] {
  const of = (r: unknown): string[] => (r && typeof r === 'object' ? names((r as { discardedTop?: unknown }).discardedTop) : []);
  const parts = cost && typeof cost === 'object' ? (cost as { parts?: unknown }).parts : undefined;
  const cards = [...of(cost), ...(Array.isArray(parts) ? parts.flatMap(of) : [])];
  return cards.length
    ? [{ kind: 'discarded', from: 'drawDeckTop', count: cards.length, cards: namedCards(table, cards, (f) => f.place === 'discard') }]
    : [];
}

// The discard from the hand of a cost (#2799), of an order, a trigger or an attempt ability: Goval's "discard an equipment
// or event card from hand", Tugat's "if you discard a ship from hand". "Discard means that the card comes from a player's
// hand or deck" (Play and Draw Cards › Important Game Terms, p. 9). The record's `discarded` names the cards, in a
// one-step record or any part of a list; the ability's own card, `own`, which a cost of "discard this card" names, is not
// one of them. It goes after the entry's other events, as `costTopDiscards` does.
export function costHandDiscards(table: TableState, cost: unknown, own: string): GameEvent[] {
  const of = (r: unknown): string[] => (r && typeof r === 'object' ? names((r as { discarded?: unknown }).discarded) : []);
  const parts = cost && typeof cost === 'object' ? (cost as { parts?: unknown }).parts : undefined;
  const cards = [...of(cost), ...(Array.isArray(parts) ? parts.flatMap(of) : [])].filter((n) => n !== own);
  return cards.length
    ? [{ kind: 'discarded', from: 'hand', count: cards.length, cards: namedCards(table, cards, (f) => f.place === 'discard') }]
    : [];
}

// The personnel a prevent removed from the game in the prevented action's place (#2868, Future Enterprise Displaced
// Starship): the card's removal, not the dilemma's, each found in the discard pile, flagged.
export const insteadRemoved = (table: TableState, prevented: { cards?: unknown; instead?: unknown } | undefined): GameEvent[] => {
  const cards = prevented?.instead === 'remove' ? names(prevented.cards) : [];
  const removed = table.discard.filter((c) => c.removedFromGame);
  return cards.length ? [{ kind: 'removedFromGame', from: 'instead', cards: cards.map((n) => heldCard(removed, n)) }] : [];
};

// A dilemma's removal from the game (#2974, Karyn Archer Displaced Descendant), each card found in the discard pile,
// flagged: the `remove` ops of a dilemma's Resolve, which the dilemma facing gives.
export const dilemmaRemoved = (table: TableState, cards: string[]): GameEvent[] => {
  const removed = table.discard.filter((c) => c.removedFromGame);
  return cards.length ? [{ kind: 'removedFromGame', from: 'dilemma', cards: cards.map((n) => heldCard(removed, n)) }] : [];
};

/**
 * The events of an effect's records: its exchanges (#2303), its examines and reveals (#2307), its places (#2316), its
 * takes into the hand (#2360), its destroys, discards and kills (#2329), its returns to the hand (#2553), its gains
 * (#2956), its removals from the game and of damage (#2297), its downloads (#2357), then its shuffles (#2356), in that
 * order. `played` names the cards the entry played from the draw deck, a download with `play`.
 */
const recordEventsOf = (table: TableState, effect: PlayEffectRecord | null | undefined, played?: ReadonlySet<string>): GameEvent[] => [
  ...exchangedEventsOf(table, effect),
  ...shownEventsOf(table, effect),
  ...placedEventsOf(table, effect),
  ...takenEventsOf(table, effect),
  ...discardPileEventsOf(table, effect),
  ...returnedEventsOf(table, effect),
  ...skillGainedEventsOf(table, effect),
  ...removedFromGameEventsOf(table, effect),
  ...damageRemovedEventsOf(table, effect),
  ...downloadedEventsOf(table, effect, played),
  ...shuffledEventsOf(effect),
];

// The events of the entry itself.
function entryEvents(entry: RecordEntry, table: TableState): GameEvent[] {
  switch (entry.kind) {
    case 'chargeCorrected':
      // The cards a `discardTop` choice of the play discarded (#1744).
      return costTopDiscards(table, { discardedTop: entry.discarded });
    case 'orderUsed':
      return [...costTopDiscards(table, entry.cost), ...costHandDiscards(table, entry.cost, entry.card)];
    case 'attemptAbilityUsed':
    case 'attemptAbilityEffect':
      return [
        // An attempt ability's examine of the top dilemma (#2194, #2307): the card by its id alone.
        ...(entry.examinedTop === true && typeof entry.dilemmaId === 'string'
          ? [{ kind: 'cardsExamined' as const, from: 'dilemmaStack' as const, count: 1, ids: [entry.dilemmaId] }]
          : []),
        // Of the bottom dilemma (#2618).
        ...(entry.examinedBottom === true && typeof entry.examinedId === 'string'
          ? [{ kind: 'cardsExamined' as const, from: 'dilemmaStack' as const, count: 1, ids: [entry.examinedId] }]
          : []),
        // The verb gain (#2331): the target and each skill it gained, once (#2398).
        ...(typeof entry.target === 'string'
          ? skillGainedOf(
              table,
              namedCard(table, entry.target, onTable),
              typeof entry.skill === 'string' && entry.skill ? [entry.skill] : names(entry.skills),
            )
          : []),
        ...costTopDiscards(table, entry.cost),
        ...costHandDiscards(table, entry.cost, entry.card),
      ];
    case 'triggerUsed':
      return [...costTopDiscards(table, entry.cost), ...costHandDiscards(table, entry.cost, String(entry.card ?? ''))];
    default:
      return [];
  }
}

export const cardVerbsModule: GameEventModule = {
  // A prevent's removal from the game instead (#2083), before the trigger's effect.
  beforeRecords: (entry, table) => (entry.kind === 'triggerUsed' ? insteadRemoved(table, entry.prevented) : []),
  fromEntry: (entry, table, { recordEvents }) =>
    // A revealed dilemma's destroy of events (#3309): heard as any destroy, Medical Teams' "When this event is destroyed".
    entry.kind === 'revealEventsDestroyed'
      ? recordEvents({
          steps: [{ step: 'destroy', cards: names(entry.cards), ...(entry.placedOn ? { placedOn: entry.placedOn } : {}) }],
        })
      : entryEvents(entry, table),
  fromRecord: (table, effect, played) => recordEventsOf(table, effect, played),
};
