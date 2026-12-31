// The game half of the instruction kind `shuffle` (#3225, #3167): its run, its prompt, its record with the record's check
// and log text, and the roll of its order. Its data half is `src/lib/instructions/shuffle.ts`.
//
// The verb shuffle (#2356, 7a4 of #2297): the draw deck, or the dilemma pile, in the order the action carries, which
// `withShuffleOrders` rolls before the dispatch, so the reducer calls no random function. Setting Up the Game (p. 6):
// "Shuffle your dilemma pile and place it off to your left. Shuffle your deck and place it off to your right." With
// `withHand` the hand joins the draw deck first through the move primitive (`moveCards`), each card to the bottom, so
// the deck reads as before the shuffle as it did when the kind joined the arrays itself. The record keeps the shape
// the kind wrote (`runStage`): a `shuffle` with `hand`, the count of the hand, or the tail `shuffled` or
// `dilemmaPileShuffled`, and `shuffledEventsOf` (`gameEvents.ts`) reads the event `shuffled` back from it.

import { instructionOf, type ShuffleInstruction } from '../../../../../lib/effectSteps';
import { shuffledIds, tableReducer, type TableState } from '../../tableReducer';
import { downloadCopyOf } from '../../personnelChoice';
import { cardsCountText } from '../../logWords';
import { isIndex } from '../record/entries';
import { revealedThisWayOf } from '../examine';
import { moveCards } from '../move';
import type { EffectStepInput } from '../state';
import type { ResolveStep } from '../../ResolvingPanel';
import type { EffectStepAction, InstructionRunner, PromptContext, RollStage, StageRun } from './stage';

/** The cards of the hand a shuffle took into the draw deck first (#2148, Obrist Temporal Tactician). */
export interface ShuffleRecord {
  step: 'shuffle';
  hand?: number;
}

/**
 * Runs a shuffle instruction on `table` with the roll `order`: the hand into the draw deck first with `withHand`, then the
 * pile. Null where it is refused: the hand holds a card of the type `unlessHandHolds` (#2175, Briori Sector's "If you
 * do not reveal an interrupt"), or a move of a hand card the table refuses. `hand` is the count of the hand that joined.
 */
export function runShuffle(
  table: TableState,
  step: ShuffleInstruction,
  order: readonly string[] | undefined,
): { table: TableState; hand?: number } | null {
  if (step.unlessHandHolds && table.hand.some((c) => String(c.card?.type ?? '').toLowerCase() === step.unlessHandHolds)) return null;
  const joined = step.withHand
    ? moveCards(
        table,
        table.hand.map((c) => c.id),
        { to: 'drawDeck', position: 'bottom' },
      )
    : table;
  if (!joined) return null;
  const shuffled = tableReducer(joined, { type: 'shuffle', location: step.pile ?? 'drawDeck', ...(order ? { order: [...order] } : {}) });
  return { table: shuffled, ...(step.withHand ? { hand: table.hand.length } : {}) };
}

/** The stage's run of a shuffle. */
function runShuffleStage(step: ShuffleInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  // The verb shuffle (#2356): "If you do not reveal an interrupt, you may shuffle your hand into your deck" (#2175,
  // Briori Sector) is refused while the hand holds one, and the player ends the stage; "Shuffle your hand into your
  // deck" (#2148) moves the hand into the draw deck before the shuffle.
  const ran = runShuffle(stage.table, step, input.order);
  if (!ran) return null;
  const hand = ran.hand;
  const tail = { ...stage.tail };
  // A reveal of the dilemma pile's top (#2308, Joachim) names the shuffle of its pile in its own record.
  if (step.pile) {
    if (stage.record?.step !== 'revealDilemmas') tail.dilemmaPileShuffled = true;
  }
  // The record of a shuffle with the hand says it.
  else if (!step.withHand) tail.shuffled = true;
  const record = stage.lead ? { step: 'shuffle' as const, ...(hand !== undefined ? { hand } : {}) } : stage.record;
  // In place, as `runStage` did before the move, so the stage's lazy facts (`at`, `sourceId`) stay unread.
  return Object.assign(stage, { table: ran.table, tail, record });
}

/** The prompt of a stage that a shuffle leads. */
function shufflePrompt(step: ShuffleInstruction, { table, send, steps }: PromptContext): ResolveStep | undefined {
  // Briori Sector (#2175): a "may" shuffle of the hand, with the draw after it, refused while the hand holds an
  // interrupt. The panel of a "may" change serves it.
  if (!step.may) return undefined;
  // And Raise You (#2645): a "may" shuffle of the dilemma pile.
  if (step.pile === 'dilemmaPile') {
    return { step: 'attemptChange', text: 'Shuffle the dilemma pile', action: 'Shuffle', onApply: () => send({}) };
  }
  const holds = step.unlessHandHolds;
  // The prompt from the instructions (#2660): the shuffle, and the fixed draw that follows it in the stage.
  const then = steps[steps.indexOf(step) + 1];
  const draws = then?.kind === 'draw' && then.count.kind === 'fixed' ? then.count.count : 0;
  return {
    step: 'attemptChange',
    text: `Shuffle your hand into your deck${draws ? `, then draw ${draws}` : ''}`,
    action: 'Shuffle',
    ...(holds && table.hand.some((c) => String(c.card?.type ?? '').toLowerCase() === holds)
      ? { blocked: `You revealed an ${holds}.` }
      : {}),
    onApply: () => send({}),
  };
}

/**
 * The order of a stage's shuffle (`withShuffleOrders`), or undefined when it rolls none: an action that holds an order
 * keeps it, and a stage that takes named dilemmas, draws dilemmas or exchanges the whole hand gets its order from those
 * (`withShuffleOrders`, the draw's roll), as before the move.
 */
function shuffleRoll(
  step: ShuffleInstruction,
  table: TableState,
  action: EffectStepAction,
  { steps, subject }: RollStage,
): EffectStepAction | undefined {
  if (action.order) return undefined;
  const exchange = instructionOf(steps, 'exchange');
  if (
    instructionOf(steps, 'takeNamedDilemmas') ||
    steps.some((s) => s.kind === 'draw' && s.from === 'dilemmaPile') ||
    (exchange?.original.place.kind === 'hand' && exchange.original.all)
  )
    return undefined;
  // A shuffle after a reveal of the pile's top (#2308, Joachim) gets the order of the cards that stay in the dilemma pile,
  // less the cards revealed this way that the stage removes from the game. Undo, redo and a reload replay the order the
  // action carries.
  if (step.pile === 'dilemmaPile') {
    const leaving = new Set(revealedThisWayOf(table, steps).removed.map((c) => c.id));
    return { ...action, order: shuffledIds(table.dilemmaPile.filter((c) => !leaving.has(c.id))) };
  }
  // A stage that shuffles the draw deck (#1863) gets the order of the cards that stay in it, with those that join it.
  // A shuffle of the dilemma pile in the same stage gives the stage's order instead.
  if (steps.some((s) => s.kind === 'shuffle' && s.pile === 'dilemmaPile')) return undefined;
  // The cards a take into the draw deck takes (Elder T'Pol, #2282, #2360), a place of the discard pile's cards (#2015,
  // #2359, Three of Nine Tactician Drone), or an exchange of the discard pile (#2303, Observation Drone), join the draw
  // deck before its shuffle.
  const place = instructionOf(steps, 'place');
  const download = instructionOf(steps, 'download');
  const fromDiscard =
    instructionOf(steps, 'take')?.to.kind === 'drawDeck' ||
    (place?.of.kind === 'pickedFromSource' && place.of.source.kind === 'discardPile') ||
    exchange?.original.place.kind === 'discardPile';
  const joining = fromDiscard && Array.isArray(action.ids) ? table.discard.filter((c) => action.ids!.includes(c.id)) : [];
  // The ability's own card, placed in the draw deck (#3072, Waken Superior Sleeper; #2697, Historical Monitor), from the
  // resolving zone or the discard pile. With no place of its own in the order it would be the last card of the deck.
  if (place?.of.kind === 'thisCard' && place.to.kind === 'drawDeck' && subject) {
    const own =
      subject.kind === 'resolving' ? subject.event.id : subject.kind === 'trigger' ? subject.pending.target.source : subject.pending.id;
    joining.push(...[...table.resolving, ...table.discard].filter((c) => c.id === own && !c.removedFromGame));
  }
  // A shuffle of the hand into the draw deck (#2175, Briori Sector) takes the hand in too.
  if (steps.some((s) => s.kind === 'shuffle' && s.withHand)) joining.push(...table.hand);
  // A card of the hand placed on the deck for its shuffle (#3089, Spock Flirting with Danger).
  if (place?.of.kind === 'fromHand' && place.to.kind === 'drawDeckTop' && Array.isArray(action.ids))
    joining.push(...table.hand.filter((c) => action.ids!.includes(c.id)));
  // The cards an examine takes into hand before the shuffle of the rest (#3089, Areel Shaw).
  const taken = instructionOf(steps, 'examine') && Array.isArray(action.take) ? action.take : [];
  const leaving =
    download?.of.kind === 'copyOfCommanded'
      ? [downloadCopyOf(table, action.personnelId ?? '')?.id]
      : [
          ...(Array.isArray(action.ids) && !joining.length ? action.ids : []),
          ...(Array.isArray(action.deckIds) ? action.deckIds : []),
          ...taken,
        ];
  return { ...action, order: shuffledIds([...table.drawDeck.filter((c) => !leaving.includes(c.id)), ...joining]) };
}

/** The game half of `shuffle`. */
export const shuffleRunner: InstructionRunner<ShuffleInstruction, ShuffleRecord> = {
  recordName: () => 'shuffle',
  leadsWithoutInput: (step) =>
    // A shuffle of the dilemma pile (#2152, Temporal Delineation) in the order the `useTrigger` action carries,
    // unless the player may skip it (#2645, And Raise You).
    (step.pile === 'dilemmaPile' && !step.may) ||
    // The hand into the draw deck (#2148, Obrist Temporal Tactician), unless the player may skip it (#2175, Briori
    // Sector).
    (step.withHand === true && !step.may),
  run: runShuffleStage,
  prompt: shufflePrompt,
  roll: shuffleRoll,
  // The order of the dilemma pile is the stage's, so it ends the stage's rolls; the draw deck's goes on, to a random
  // return's roll and the download's warnings.
  rollEnds: (step) => step.pile === 'dilemmaPile',
  records: {
    shuffle: {
      isValid: (s) => s.hand === undefined || isIndex(s.hand),
      clauses: (s) => (isIndex(s.hand) ? [`shuffled ${cardsCountText(s.hand)} of the hand into the draw deck`] : []),
    },
  },
};
