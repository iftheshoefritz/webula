// The game half of the instruction kind `take` (#3228, #3167): its run, its prompt, and its record with the record's
// check and log text. Its data half is `src/lib/instructions/take.ts`.
//
// The record `fromDiscard` is this half's, whole: `place` (`placeRecordName`, `game/instructions/place/run.ts`) and `exchange`
// (`exchangeRecordName`, `game/instructions/exchange/`) write it too, with fields a take never writes (`fromDeck`, `fromShip`,
// `to: 'attempt'`, …), so its check and its clauses here read every variant of it.
//
// The verb take of the shared interpreter (#2360): the cards of the row's selector (`TakeOf`) into the hand, the draw
// deck, or the discard pile (#2879). The hand is not in play, so a take there is no place (Glossary › play and place,
// p. 18: "When you "place" a card somewhere in play"). A card taken into the hand goes through the show primitive
// (`showCards`), shown to all players: Glossary › discarding (p. 17), "Whenever you take a card from your discard pile,
// you must reveal that card to all players." A take into the draw deck goes through the move primitive (`moveCards`); a
// move out of the discard pile clears the flag of a card removed from the game.
//
// The record keeps the shape the one-card kind `fromDiscardToDeck` wrote, so a saved game's log, its events and its
// replays read the same: `fromDiscard` with `to: 'hand'`, or `to: 'discardPile'` for a take of the cards removed from
// the game back into the discard pile (#2879), and the cards of the bot's brig named apart (`fromBotBrig`, #2197,
// U.S.S. Phoenix Wayward Starship, #2264, Kira Nerys Impassioned Major), and `fromDiscard` with no `to` for the
// cards removed from the game into the draw deck (#2282, Elder T'Pol Displaced Survivor). `takenEventsOf`
// (`gameEvents.ts`) reads a take into the hand or the discard pile back as `taken`; the take into the draw deck wrote the shape of a place
// into the draw deck (#2359), so it reads back as `placed`.
//
// A take of the discard pile into the hand is "about to take" first (#2439, `cards.aboutToTake`): each picked card that
// a prevent of that instruction answers (`aboutToTakePreventsOf`, Emanations) goes where the row's place sends it instead, and
// the record names those cards and the card that prevented them in `prevented`, read back as `placed`.

import { cardSourceText, downloadTakes, type PlaceTo, type TakeOf, type TakeInstruction } from '../../../../../lib/effectSteps';
import type { TriggerRow } from '../../../../../lib/triggers/model';
import type { ResolveStep } from '../../ResolvingPanel';
import { aboutToTakePreventsOf } from '../../triggers';
import { tableReducer, type CardInstance, type TableState } from '../../tableReducer';
import { cardsText } from '../../logWords';
import { moveCards } from '../move';
import { isNames } from '../record/entries';
import { cardName } from '../record/entryFor';
import { sourceCardsOf } from '../select';
import { showCards } from '../show';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, PromptContext, StageRun } from './stage';

/**
 * The cards of the discard pile a place of `pickedFromSource` put into the draw deck (#2015, #2359), none for a pick of 0.
 * `to: 'deckTop'` (#2190, Duranja): on top of the draw deck, unshuffled; `to: 'deckBottom'` (#2402): on its bottom.
 * With `fromDeck` (#2282, Observation Drone), the cards of the draw deck it exchanged them with; `fromBotBrig`
 * (#2264, Kira Nerys): those of `cards` taken from the bot's brig instead.
 * `to: 'deckBottom'` (#2402): on the bottom of the draw deck. `to: 'attempt'` (#2401, Accession): into the attempting group, joining the attempt.
 * `to: 'dilemmaPileBottom'` (#2657, Second Breakfast): drawn dilemmas returned face up to the bottom of the dilemma pile.
 * `to: 'discardPile'` (#2879, Benjamin Sisko Man of Two Worlds): cards removed from the game, back in the discard pile.
 *
 * A take writes it, and so do a place and an exchange (see the head of this file).
 */
export type FromDiscardRecord = {
  step: 'fromDiscard';
  cards: string[];
  to?: 'hand' | 'deckTop' | 'deckBottom' | 'attempt' | 'dilemmaPileBottom' | 'discardPile';
  fromDeck?: string[];
  fromBotBrig?: string[];
  fromPlay?: true;
  // `fromBeneath` (#2600, Surprise Audit): the title of the mission the cards were taken from beneath, not the
  // discard pile.
  fromBeneath?: string;
  // `fromShip` (#2674, Warp Speed Transfer): the name of the ship the personnel left for the attempt, "" with none.
  fromShip?: string;
  // `fromMission` (#2982, Jeremiah Hayes Diligent Major): the name of the mission the personnel left for the
  // attempt, "" with none.
  fromMission?: string;
  // `fromEvent` (#3053, Susan Khouri Humane Caregiver): the name of the event of the core the card was returned from
  // to its owner's hand, "" with none.
  fromEvent?: string;
  // The picked cards a prevent of the take placed instead (#2439, Emanations): `by`, the card that prevented them,
  // and the cards, on the bottom of the draw deck. Not in `cards`, which names those that reached the hand.
  prevented?: { by: string; cards: string[] };
};

/** The cards a take may take (#2360): those of its source, then those of `orFrom`, each that passes its test. */
export const takeCandidates = (table: TableState, of: TakeOf): CardInstance[] =>
  [...sourceCardsOf(table, of.source), ...(of.kind === 'pickedFromSource' && of.orFrom ? sourceCardsOf(table, of.orFrom) : [])].filter(
    (c) => downloadTakes({ test: of.test }, c.card),
  );

/**
 * Runs a take stage on `table` with the player's pick `ids`: the table after it and its record, or null when the stage
 * does not fit. A pick takes 0 to `upTo` cards of the candidates, and one while one is there; with `exactly` (#2531),
 * `upTo` of them, or each when fewer; `eachFromSource` takes every candidate, which the panel sends.
 */
export function runTake(table: TableState, step: TakeInstruction, ids: unknown): { table: TableState; record: FromDiscardRecord } | null {
  if (!Array.isArray(ids)) return null;
  const picked = [...new Set(ids as unknown[])];
  const candidates = takeCandidates(table, step.of);
  if (picked.length !== ids.length || !picked.every((id) => candidates.some((c) => c.id === id))) return null;
  if (
    step.of.kind === 'eachFromSource'
      ? picked.length !== candidates.length
      : step.of.exactly
        ? picked.length !== Math.min(step.of.upTo, candidates.length)
        : picked.length > step.of.upTo || (!picked.length && candidates.length)
  )
    return null;
  const picks = picked as string[];
  const prevents = step.to.kind === 'hand' ? aboutToTakePreventsOf(table, picks) : [];
  const prevented = prevents.filter((p) => preventedTo(p.row) !== null);
  const taken = picks.filter((id) => !prevented.some((p) => p.id === id));
  // "Whenever you take a card from your discard pile, you must reveal that card" (Glossary › discarding, p. 17): a
  // prevented card is not taken, so it is not revealed; it goes where the prevent places it.
  const placed = prevented.reduce<TableState | null>(
    (t, p) => (t ? moveCards(t, [p.id], { to: 'drawDeck', position: preventedTo(p.row) === 'drawDeckTop' ? 'top' : 'bottom' }) : null),
    table,
  );
  if (!placed) return null;
  const moved =
    step.to.kind === 'hand'
      ? taken.length
        ? showCards(placed, taken, 'allPlayers', { to: 'hand' })?.table
        : placed
      : step.to.kind === 'discardPile'
        ? // Benjamin Sisko Man of Two Worlds (#2879): the cards removed from the game lie in the discard pile already, so
          // the take clears their flag where they lie.
          taken.length
          ? tableReducer(table, { type: 'setRemovedFromGame', ids: taken, removedFromGame: false })
          : table
        : moveCards(table, taken, { to: 'drawDeck' });
  if (!moved) return null;
  // Kira Nerys's source (#2264, #2318), the bot's brig, is named apart from the discard pile's cards.
  const fromBrig = taken.filter((id) => table.botBrig.some((c) => c.id === id));
  // Susan Khouri Humane Caregiver (#3053): a card returned from an event of the core, named with that event.
  const event = step.of.source.kind === 'onYourEvents' ? table.core.find((e) => e.placedOn?.some((c) => taken.includes(c.id))) : undefined;
  return {
    table: moved,
    record: {
      step: 'fromDiscard',
      cards: taken.map((id) => cardName(table, id)),
      ...(step.to.kind === 'hand' ? { to: 'hand' as const } : step.to.kind === 'discardPile' ? { to: 'discardPile' as const } : {}),
      ...(fromBrig.length ? { fromBotBrig: fromBrig.map((id) => cardName(table, id)) } : {}),
      ...(step.of.source.kind === 'onYourEvents' ? { fromEvent: event ? cardName(table, event.id) : '' } : {}),
      ...(prevented.length ? { prevented: { by: prevented[0].by, cards: prevented.map((p) => cardName(table, p.id)) } } : {}),
    },
  };
}

// Where a prevent of the take sends the card (#2439): the destination of the row's place, the bottom or the top of the
// draw deck, or null for a row that places it nowhere the take knows.
function preventedTo(row: TriggerRow): Extract<PlaceTo['kind'], 'drawDeckBottom' | 'drawDeckTop'> | null {
  const place = row.steps.find((s) => s.kind === 'place');
  return place?.kind === 'place' && (place.to.kind === 'drawDeckBottom' || place.to.kind === 'drawDeckTop') ? place.to.kind : null;
}

function runTakeStage(step: TakeInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  // It leads its stage.
  if (!stage.lead) return null;
  // The verb take (#2360): U.S.S. Phoenix's (#2197) card of the test into the hand, one while one is there, revealed
  // to all players; Kira Nerys's (#2264) from the bot's brig too; Elder T'Pol's (#2282) each card removed from the game
  // of the test into the draw deck.
  const ran = runTake(stage.table, step, input.ids);
  if (!ran) return null;
  return { ...stage, table: ran.table, record: ran.record };
}

function takePrompt(step: TakeInstruction, { table, send }: PromptContext): ResolveStep {
  // The verb take (#2360), the panel's words the selector's and the destination's.
  const of = step.of;
  const cards = takeCandidates(table, of);
  // Elder T'Pol (#2282): each card removed from the game of the test, with no pick. Rebuilding the Fleet (#2639):
  // each of the discard pile.
  if (of.kind === 'eachFromSource') {
    // Benjamin Sisko Man of Two Worlds (#2879): each card removed from the game of the test, back in the discard pile.
    if (step.to.kind === 'discardPile')
      return {
        step: 'orderCost',
        task: `Place each ${of.testText} removed from the game in your discard pile`,
        action: 'Place',
        count: 0,
        upTo: true,
        cards,
        onPay: () => send({ ids: cards.map((c) => c.id) }),
      };
    return {
      step: 'orderCost',
      task:
        of.source.kind === 'removedFromGame'
          ? `Shuffle each ${of.testText} removed from the game into your deck`
          : `Shuffle each ${of.testText} in ${cardSourceText(of.source)} into your deck`,
      action: 'Shuffle',
      count: 0,
      upTo: true,
      cards,
      onPay: () => send({ ids: cards.map((c) => c.id) }),
    };
  }
  // U.S.S. Phoenix (#2197): a card of the test into the hand, one while one is there. Tacking Into the Wind (#2530):
  // up to ten into the deck, any number from one to ten while one is there, as `runTake` takes. Invocation of Kosst
  // Amojan (#2531): exactly two, or each when fewer.
  const exactly = of.exactly ? Math.min(of.upTo, cards.length) : undefined;
  // Susan Khouri Humane Caregiver (#3053): a card on an event of the core, returned to its owner's hand.
  if (of.source.kind === 'onYourEvents' && step.to.kind === 'hand')
    return {
      step: 'orderCost',
      task: `Return ${of.upTo === 1 ? 'a' : `up to ${of.upTo}`} ${of.testText} on ${of.source.text} to its owner's hand`,
      action: 'Return',
      count: of.upTo,
      ...(cards.length && of.upTo === 1 ? {} : { upTo: true as const }),
      cards,
      onPay: (ids) => send({ ids }),
    };
  return {
    step: 'orderCost',
    task: `Take ${of.upTo === 1 ? 'a' : of.exactly ? of.upTo : `up to ${of.upTo}`} ${of.testText} from ${cardSourceText(of.source)}${of.orFrom ? ` or ${cardSourceText(of.orFrom)}` : ''} ${step.to.kind === 'hand' ? 'into hand' : step.to.kind === 'discardPile' ? 'into your discard pile' : 'into your deck'}`,
    action: 'Take',
    count: of.upTo,
    ...(cards.length && of.upTo === 1 ? {} : { upTo: true as const }),
    ...(exactly !== undefined
      ? { accepts: (ids: string[]) => ids.length === exactly }
      : cards.length && of.upTo > 1
        ? { accepts: (ids: string[]) => ids.length > 0 }
        : {}),
    cards,
    onPay: (ids) => send({ ids }),
  };
}

/** The game half of `take`. */
export const takeRunner: InstructionRunner<TakeInstruction, FromDiscardRecord> = {
  recordName: () => 'fromDiscard',
  // It waits for the player's pick, or the confirm of a take of each.
  leadsWithoutInput: () => false,
  run: runTakeStage,
  prompt: takePrompt,
  records: {
    fromDiscard: {
      isValid: (s) =>
        isNames(s.cards) && (s.fromDeck === undefined || isNames(s.fromDeck)) && (s.prevented === undefined || isPrevented(s.prevented)),
      clauses: fromDiscardClauses,
    },
  },
};

// The `prevented` of a take (#2439): the card that prevented it, and the cards.
const isPrevented = (p: unknown): boolean =>
  typeof p === 'object' && p !== null && typeof (p as { by?: unknown }).by === 'string' && isNames((p as { cards?: unknown }).cards);

// The clauses of a `fromDiscard` record, of a take, a place or an exchange.
function fromDiscardClauses(s: FromDiscardRecord): string[] {
  if (s.fromDeck)
    return [
      s.cards.length
        ? `exchanged ${cardsText(s.cards)} of the discard pile with ${cardsText(s.fromDeck)} of the draw deck`
        : 'exchanged no card',
    ];
  if (s.fromBotBrig?.length) return [`took ${cardsText(s.fromBotBrig)} from the opponent's brig into hand`];
  // Susan Khouri Humane Caregiver (#3053): a card on an event of the core, returned to its owner's hand.
  if (s.fromEvent !== undefined)
    return [s.cards.length ? `returned ${cardsText(s.cards)} from ${s.fromEvent} to its owner's hand` : 'returned no card to hand'];
  // Warp Speed Transfer (#2674): a personnel from aboard a ship.
  if (s.to === 'attempt' && s.fromShip !== undefined)
    return [
      s.cards.length
        ? `placed ${cardsText(s.cards)} from ${s.fromShip} in the mission attempt`
        : 'placed no personnel in the mission attempt',
    ];
  // Jeremiah Hayes Diligent Major (#2982): the trigger's own personnel from another mission.
  if (s.to === 'attempt' && s.fromMission !== undefined)
    return [
      s.cards.length
        ? `placed ${cardsText(s.cards)} from ${s.fromMission} in the mission attempt`
        : 'placed no personnel in the mission attempt',
    ];
  if (s.to === 'attempt')
    return [
      s.cards.length
        ? `placed ${cardsText(s.cards)} from ${s.fromBeneath ? `beneath ${s.fromBeneath}` : 'the discard pile'} in the mission attempt`
        : `placed no card from ${s.fromBeneath ? `beneath ${s.fromBeneath}` : 'the discard pile'}`,
    ];
  // Benjamin Sisko Man of Two Worlds (#2879): the cards removed from the game, back in the discard pile.
  if (s.to === 'discardPile')
    return [
      s.cards.length
        ? `placed ${cardsText(s.cards)} removed from the game in the discard pile`
        : 'placed no card removed from the game in the discard pile',
    ];
  // Second Breakfast (#2657): drawn dilemmas back to the bottom of the dilemma pile.
  if (s.to === 'dilemmaPileBottom')
    return [
      s.cards.length ? `returned ${cardsText(s.cards)} to the bottom of the dilemma pile` : 'returned no dilemma to the dilemma pile',
    ];
  // Lustful Distraction (#2403): an event in play into the draw deck, which the shuffle after it shuffles.
  // Symbol of Devotion (#2619): a personnel from play on the bottom of the draw deck.
  if (s.fromPlay && s.to === 'deckBottom')
    return [s.cards.length ? `placed ${cardsText(s.cards)} from play on the bottom of the draw deck` : 'placed no card from play'];
  if (s.fromPlay)
    return [s.cards.length ? `placed ${cardsText(s.cards)} from play into the draw deck` : 'placed no event into the draw deck'];
  return [
    `took ${s.cards.length ? cardsText(s.cards) : 'no card'} from the discard pile ${s.to === 'hand' ? 'into hand' : s.to === 'deckTop' ? 'onto the top of the draw deck' : s.to === 'deckBottom' ? 'onto the bottom of the draw deck' : 'into the draw deck'}`,
    // Emanations (#2439): the cards it prevented the take of.
    ...(s.prevented
      ? [
          `${s.prevented.by} prevented the take of ${cardsText(s.prevented.cards)} and placed ${s.prevented.cards.length > 1 ? 'them' : 'it'} on the bottom of the draw deck`,
        ]
      : []),
  ];
}
