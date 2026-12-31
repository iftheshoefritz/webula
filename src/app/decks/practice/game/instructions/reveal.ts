// The game half of the instruction kind `reveal` (#3225, #3167): its run, its prompt, and its records with the records'
// checks and log text. Its data half is `src/lib/instructions/reveal.ts`.
//
// The verb reveal of the shared interpreter (#2307), on the show primitive (`game/show.ts`): the cards of its selector
// (`ExamineOf`) shown to all players. The record keeps the shape each selector wrote before the verb, so a saved game's
// log, its events and its replays read the same: `revealHand` (the hand, named: a reveal shows them to all), `revealTop`
// (the top of the draw deck) and `revealDilemmas` (#2308, Joachim's top of the dilemma pile, named, with the cards the
// `removeFromGame` after it removed "this way"). A selector with no record shape is not modelled yet, and its stage is
// refused. `shownEventsOf` (`gameEvents.ts`) reads these records back as the event `cardsRevealed`. The show helpers
// that other kinds read, such as `revealedThisWayOf`, stay in `game/examine.ts`.

import {
  beneathPickedMission,
  downloadTakes,
  type PlaceInstruction,
  type RevealedThisWayOf,
  type RevealInstruction,
} from '../../../../../lib/effectSteps';
import type { ResolveStep } from '../../ResolvingPanel';
import { tableReducer, type CardInstance, type TableState } from '../../tableReducer';
import { placeBeneathMissionsOf } from '../../orders';
import { cardsText } from '../../logWords';
import { isNames } from '../record/entries';
import { cardName } from '../record/entryFor';
import { revealedThisWayOf } from '../examine';
import { revealedBeneathCandidates } from '../placeTo';
import { shownCardsOf, showCards } from '../show';
import { toDiscardPile } from '../toDiscardPile';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, PromptContext, StageRun } from './stage';

/**
 * The hand revealed (#2175, Briori Sector): the names of its cards, in hand order.
 * `toDeckTop` (#3090, Benjamin Finney Bitter Records Officer): the revealed cards a place then put on top of the draw
 * deck, by name, none when none passed its test.
 */
export interface RevealHandRecord {
  step: 'revealHand';
  cards: string[];
  toDeckTop?: string[];
}

/**
 * The top of the draw deck revealed (#2874, Rata Profiteer): the names of its cards, top first, left where they were.
 * B'Etor Ambitious Renegade's (#2875) names the event of the core whose cost was the count, and the cards taken into hand.
 * Edward Jellico Brusque Martinet's (#3053) names the revealed cards it discarded, `discarded`.
 */
export interface RevealTopRecord {
  step: 'revealTop';
  cards: string[];
  byCostOf?: string;
  taken?: string[];
  discarded?: string[];
}

/**
 * Joachim's reveal (#2026): the cards revealed from the top of the bot's dilemma pile, and those removed from the game.
 * Field Studies (#2548): `beneath`, the revealed cards a place put beneath `mission`; with it the pile is not shuffled.
 * `inPlace` (#2645, And Raise You): a stage with no shuffle of the pile and no place, so the revealed cards stay on top
 * in the same order. A record without either is Joachim's, whose stage shuffles the pile.
 */
export interface RevealDilemmasRecord {
  step: 'revealDilemmas';
  cards: string[];
  removed: string[];
  beneath?: string[];
  mission?: string;
  inPlace?: true;
}

/** The records of the stages a reveal leads. */
export type RevealRecord = RevealHandRecord | RevealTopRecord | RevealDilemmasRecord;

/** The name a record gives a reveal stage. */
export const revealRecordName = (step: RevealInstruction): RevealRecord['step'] =>
  step.of.kind === 'dilemmaPileTop' ? 'revealDilemmas' : step.of.kind === 'drawDeckTop' ? 'revealTop' : 'revealHand';

/**
 * Runs a reveal: the cards of its selector, shown to all players and named in the record. The solo table has no
 * opponent to see them, so the log names them (#2175, Briori Sector). The top of the dilemma pile (#2308, Joachim)
 * records `revealDilemmas`, whose `removed` the `removeFromGame` of the cards revealed this way fills. Null for a selector
 * with no record shape.
 */
export function runReveal(
  table: TableState,
  step: RevealInstruction,
  input: EffectStepInput = {},
): { table: TableState; record: RevealRecord } | null {
  if (step.byCoreEventCost || step.takeEach || step.discardEach) return runRevealAndTake(table, step, input);
  if (step.of.kind !== 'hand' && step.of.kind !== 'dilemmaPileTop' && step.of.kind !== 'drawDeckTop') return null;
  const ran = showCards(
    table,
    shownCardsOf(table, step.of).map((c) => c.id),
    'allPlayers',
  );
  if (!ran) return null;
  const cards = ran.shown.ids.map((id) => cardName(table, id));
  return {
    table: ran.table,
    // The top of the draw deck (#2874): "If you are not told where to place the card afterward, return it to where it
    // came from" (Glossary › reveal, p. 19), so it stays on top.
    record:
      step.of.kind === 'hand'
        ? { step: 'revealHand', cards }
        : step.of.kind === 'drawDeckTop'
          ? { step: 'revealTop', cards }
          : { step: 'revealDilemmas', cards, removed: [] },
  };
}

/** The events of the core a `byCoreEventCost` reveal picks among (#2875). */
export const coreEventsOf = (table: TableState): CardInstance[] =>
  table.core.filter((c) => !c.notInPlay && c.card?.type?.toLowerCase() === 'event');

/**
 * Runs a reveal of the top of the draw deck by the cost of an event of the core, and its take (#2875, B'Etor Ambitious
 * Renegade): the player picks one event (`input.ids`), none only while the core holds none, and each revealed card of the
 * test goes to the hand. The rest stay on top "in the same order". A deck with fewer cards is revealed whole: "you must
 * perform as much as you can" (Glossary › actions › Effects, p. 15). Null when the pick does not fit.
 */
function runRevealAndTake(
  table: TableState,
  step: RevealInstruction,
  input: EffectStepInput,
): { table: TableState; record: RevealTopRecord } | null {
  if (step.of.kind !== 'drawDeckTop') return null;
  let count = step.of.count ?? 0;
  let event: CardInstance | undefined;
  if (step.byCoreEventCost) {
    const events = coreEventsOf(table);
    const ids = input.ids ?? [];
    if (!Array.isArray(ids) || ids.length !== Math.min(1, events.length)) return null;
    event = events.find((c) => c.id === ids[0]);
    if (ids.length && !event) return null;
    count = Number(event?.card?.cost) || 0;
  }
  const cards = shownCardsOf(table, step.of, { count });
  const ran = showCards(
    table,
    cards.map((c) => c.id),
    'allPlayers',
  );
  if (!ran) return null;
  const { takeEach, discardEach } = step;
  const taken = takeEach ? cards.filter((c) => downloadTakes(takeEach, c.card)) : [];
  // Edward Jellico Brusque Martinet (#3053): each revealed card of the test to the discard pile.
  const discarded = discardEach ? cards.filter((c) => downloadTakes(discardEach, c.card)) : [];
  const took = taken.reduce<TableState>((t, c) => tableReducer(t, { type: 'move', id: c.id, to: 'hand' }), ran.table);
  return {
    table: discarded.length
      ? toDiscardPile(
          took,
          discarded.map((c) => c.id),
        )
      : took,
    record: {
      step: 'revealTop',
      cards: cards.map((c) => cardName(table, c.id)),
      ...(event ? { byCostOf: cardName(table, event.id) } : {}),
      ...(takeEach ? { taken: taken.map((c) => cardName(table, c.id)) } : {}),
      ...(discardEach ? { discarded: discarded.map((c) => cardName(table, c.id)) } : {}),
    },
  };
}

/** The stage's run of a reveal. */
function runRevealStage(step: RevealInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  // The verb reveal (#2307): Briori Sector's hand (#2175), named in the log; Joachim's top of the dilemma pile (#2308).
  const revealedThisWay = shownCardsOf(stage.table, step.of);
  // Rata Profiteer (#2874): one card of the top of the draw deck is the stage's pick, for an `ifPicked` draw after it.
  const picked = step.of.kind === 'drawDeckTop' && revealedThisWay.length === 1 ? revealedThisWay[0] : stage.picked;
  const ran = runReveal(stage.table, step, input);
  if (!ran) return null;
  // A reveal of the dilemma pile's top whose stage neither shuffles the pile nor places a card (#2645, And Raise You's
  // "Then replace those dilemmas in the same order"): a reveal moves no card, so they stay on top as they were.
  const inPlace = !stage.subject.stage.steps.some((s) => (s.kind === 'shuffle' && s.pile === 'dilemmaPile') || s.kind === 'place');
  const record = stage.lead
    ? ran.record.step === 'revealDilemmas' && inPlace
      ? { ...ran.record, inPlace: true as const }
      : ran.record
    : stage.record;
  // In place, as `runStage` did before the move, so the stage's lazy facts (`at`, `sourceId`) stay unread.
  return Object.assign(stage, { table: ran.table, revealedThisWay, picked, record });
}

/** The prompt of a stage that a reveal leads. */
function revealPrompt(step: RevealInstruction, { table, send, steps, pendingPlay }: PromptContext): ResolveStep | undefined {
  // Joachim Sensible Challenger (#2026, #2308): the top of the bot's dilemma pile, and those of the cards revealed
  // this way that the stage's `removeFromGame` removes from the game. Briori Sector's hand has no panel.
  // B'Etor Ambitious Renegade (#2875): the event of the core whose cost is the count; with none, a confirm.
  if (step.byCoreEventCost) {
    const events = coreEventsOf(table);
    return {
      step: 'orderCost',
      task: events.length
        ? `Choose an event in your core: reveal as many cards of your deck as its cost, and take each ${step.takeEach?.testText ?? 'card'}`
        : 'You have no event in your core: no card is revealed',
      action: events.length ? 'Reveal' : 'Done',
      count: Math.min(1, events.length),
      ...(events.length ? {} : { noPick: true as const }),
      cards: events,
      onPay: (ids) => send({ ids }),
    };
  }
  // Spock Flirting with Danger (#3089): the hand of a played card's effect, a confirm.
  if (step.of.kind === 'hand' && pendingPlay)
    return {
      step: 'orderCost',
      task: 'Reveal your hand',
      action: 'Reveal',
      count: 0,
      noPick: true,
      cards: [],
      onPay: () => send({}),
    };
  // Rata Profiteer (#2874): the top of the draw deck, a confirm. The card shows only after it, in the log. Edward
  // Jellico Brusque Martinet (#3053): the discard of the revealed cards of a test runs with it.
  if (step.of.kind === 'drawDeckTop')
    return {
      step: 'orderCost',
      task: `${(step.of.count ?? 1) === 1 ? 'Reveal the top card of your deck' : `Reveal the top ${step.of.count} cards of your deck`}${
        step.discardEach ? ` and discard each ${step.discardEach.testText} revealed` : ''
      }`,
      action: 'Reveal',
      count: 0,
      noPick: true,
      cards: [],
      onPay: () => send({}),
    };
  if (step.of.kind !== 'dilemmaPileTop') return undefined;
  const { revealed, removed } = revealedThisWayOf(table, steps);
  // Field Studies (#2548): the place of the revealed dilemmas beneath a mission the player picks, the first by default.
  const place = steps.find((s): s is PlaceInstruction => s.kind === 'place' && s.of.kind === 'revealedThisWay');
  if (place && beneathPickedMission(place.to)) {
    const missions = placeBeneathMissionsOf(table, place.to).map((index) => ({
      index,
      mission: table.missions[index].mission!,
      beneath: revealedBeneathCandidates(table, revealed, index, place.of as RevealedThisWayOf),
    }));
    return {
      step: 'revealDilemmas',
      revealed,
      removed,
      beneath: {
        atText: place.to.atText,
        ...(place.of.kind === 'revealedThisWay' && place.of.maxCost !== undefined
          ? { which: `a dilemma that costs ${place.of.maxCost} or less` }
          : {}),
        missions,
      },
      onContinue: (missionIndex) => send(missionIndex === undefined ? {} : { missionIndex }),
    };
  }
  // A stage with no shuffle of the pile (#2645, And Raise You): the revealed cards stay on top in the same order.
  const inPlace = !steps.some((s) => s.kind === 'shuffle' && s.pile === 'dilemmaPile');
  return { step: 'revealDilemmas', revealed, removed, ...(inPlace ? { inPlace: true as const } : {}), onContinue: () => send({}) };
}

/** The game half of `reveal`. */
export const revealRunner: InstructionRunner<RevealInstruction, RevealRecord> = {
  recordName: revealRecordName,
  // The reveal of the hand (#2175, Briori Sector). A reveal of the dilemma pile's top waits, so the panel shows the
  // cards before the player goes on, to And Raise You's choice of the shuffle (#2645).
  leadsWithoutInput: (step) => step.of.kind === 'hand',
  run: runRevealStage,
  prompt: revealPrompt,
  records: {
    revealHand: {
      isValid: (s) => isNames(s.cards) && (s.toDeckTop === undefined || isNames(s.toDeckTop)),
      clauses: (s) => [
        s.cards.length ? `revealed the hand: ${cardsText(s.cards)}` : 'revealed an empty hand',
        // Benjamin Finney Bitter Records Officer (#3090): the revealed personnel with the named skill.
        ...(s.toDeckTop
          ? [s.toDeckTop.length ? `put ${cardsText(s.toDeckTop)} on the top of the draw deck` : 'put no card on the top of the draw deck']
          : []),
      ],
    },
    revealTop: {
      isValid: (s) =>
        isNames(s.cards) &&
        (s.byCostOf === undefined || typeof s.byCostOf === 'string') &&
        (s.taken === undefined || isNames(s.taken)) &&
        (s.discarded === undefined || isNames(s.discarded)),
      clauses: (s) => {
        // B'Etor Ambitious Renegade (#2875): as many as the cost of an event of the core, and the cards taken.
        if (s.taken) {
          if (!s.cards.length)
            return [s.byCostOf ? `revealed no card for the cost of ${s.byCostOf}` : 'revealed no card: no event in the core'];
          const cards = `revealed the top of the draw deck for the cost of ${s.byCostOf}: ${cardsText(s.cards)}`;
          return [cards, s.taken.length ? `took ${cardsText(s.taken)} into hand` : 'took none'];
        }
        // Edward Jellico Brusque Martinet (#3053): the revealed cards of a test discarded.
        if (s.discarded) {
          if (!s.cards.length) return ['revealed no card: the draw deck is empty'];
          return [
            `revealed the top of the draw deck: ${cardsText(s.cards)}`,
            s.discarded.length ? `discarded ${cardsText(s.discarded)}` : 'discarded none',
          ];
        }
        return [s.cards.length ? `revealed the top of the draw deck: ${cardsText(s.cards)}` : 'revealed no card: the draw deck is empty'];
      },
    },
    revealDilemmas: {
      // The kinds after the lead write `removed`, `beneath` and `mission` (`removeFromGame`, `place`), which this checks too.
      isValid: (s) =>
        isNames(s.cards) &&
        isNames(s.removed) &&
        s.removed.every((r) => (s.cards as string[]).includes(r)) &&
        (s.beneath === undefined || (isNames(s.beneath) && s.beneath.every((r) => (s.cards as string[]).includes(r)))) &&
        (s.mission === undefined || (s.beneath !== undefined && typeof s.mission === 'string')) &&
        (s.inPlace === undefined || (s.inPlace === true && s.beneath === undefined)),
      clauses: (s) => [
        s.cards.length ? `revealed ${cardsText(s.cards)}` : 'revealed no dilemma',
        ...(s.removed.length ? [`removed ${cardsText(s.removed)} from the game`] : []),
        // Field Studies (#2548): the dilemmas beneath its mission, and the rest left on top of the pile.
        // And Raise You (#2645): the revealed dilemmas stay on top of the pile, in the same order.
        ...(s.beneath !== undefined
          ? [s.beneath.length ? `placed ${cardsText(s.beneath)} beneath ${s.mission}` : 'placed no dilemma beneath a mission']
          : s.inPlace === true
            ? [
                s.cards.length === 1
                  ? "left it on top of the bot's dilemma pile"
                  : "left them on top of the bot's dilemma pile in the same order",
              ]
            : ["shuffled the bot's dilemma pile"]),
      ],
    },
  },
};
