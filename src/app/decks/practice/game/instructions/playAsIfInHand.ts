// The game half of the instruction kind `playAsIfInHand` (#3228, #3167): its run, its prompt, and its record with the
// record's check and log text. Its data half is `src/lib/instructions/playAsIfInHand.ts`.
//
// Kortar Slayer of Gods, Benjamin Sisko Master Chef (#2912): no card moves. The record names the cards of the discard
// pile that pass the test, and opens up to `upTo` plays of them as if from the hand (`pendingDiscountsOf`), which the
// player makes with the table's own play.

import type { PlayAsIfInHandInstruction } from '../../../../../lib/effectSteps';
import type { ResolveStep } from '../../ResolvingPanel';
import { cardsText } from '../../logWords';
import { isIndex, isNames } from '../record/entries';
import { cardName } from '../record/entryFor';
import { playAsIfInHandCandidates } from '../select';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, PromptContext, StageRun } from './stage';

/**
 * The cards of the discard pile a `playAsIfInHand` instruction let the player play as if in hand (#2912, Kortar Slayer of
 * Gods), by name and by id, and the most plays it opened: the `fromDiscardPile` permissions of `pendingDiscountsOf`.
 */
export type PlayAsIfInHandRecord = { step: 'playAsIfInHand'; cards: string[]; ids: string[]; upTo: number; testText: string };

function runPlayAsIfInHandStage(step: PlayAsIfInHandInstruction, _input: EffectStepInput, stage: StageRun): StageRun | null {
  // It leads its stage.
  if (!stage.lead) return null;
  // Kortar Slayer of Gods, Benjamin Sisko Master Chef (#2912): no card moves. The record names the cards of the
  // discard pile that pass the test, and opens up to `upTo` plays of them as if from the hand (`pendingDiscountsOf`),
  // which the player makes with the table's own play. With none there the instruction has no effect.
  const cards = playAsIfInHandCandidates(stage.table, step);
  return {
    ...stage,
    record: {
      step: 'playAsIfInHand',
      cards: cards.map((c) => cardName(stage.table, c.id)),
      ids: cards.map((c) => c.id),
      upTo: step.upTo,
      testText: step.testText,
    },
  };
}

function playAsIfInHandPrompt(step: PlayAsIfInHandInstruction, { table, send }: PromptContext): ResolveStep {
  // Kortar Slayer of Gods, Benjamin Sisko Master Chef (#2912): a confirm that opens the plays; the player then drags
  // each card out of the discard pile to where it is played, and the table charges it as a play from the hand.
  const n = playAsIfInHandCandidates(table, step).length;
  return {
    step: 'orderCost',
    task: n
      ? `Play ${step.upTo > 1 ? 'up to ' : ''}${step.upTo} ${step.testText} from your discard pile as if in hand: after this, drag ${step.upTo > 1 ? 'each' : 'it'} from the discard pile to where you play it`
      : `Your discard pile has no ${step.testText} to play`,
    action: n ? 'Play' : 'Done',
    count: 0,
    noPick: true,
    cards: [],
    onPay: () => send({}),
  };
}

/** The game half of `playAsIfInHand`. */
export const playAsIfInHandRunner: InstructionRunner<PlayAsIfInHandInstruction, PlayAsIfInHandRecord> = {
  recordName: () => 'playAsIfInHand',
  // The plays from the discard pile a take opens (#2912), which move no card.
  leadsWithoutInput: () => true,
  run: runPlayAsIfInHandStage,
  prompt: playAsIfInHandPrompt,
  records: {
    playAsIfInHand: {
      isValid: (s) =>
        isNames(s.cards) && isNames(s.ids) && s.cards.length === s.ids.length && isIndex(s.upTo) && typeof s.testText === 'string',
      // Kortar Slayer of Gods (#2912): "may play up to 2 Klingon personnel from the discard pile as if in hand: Worf, Kurn".
      clauses: (s) => [
        s.cards.length
          ? `may play ${s.upTo > 1 ? 'up to ' : ''}${s.upTo} ${s.testText} from the discard pile as if in hand: ${cardsText(s.cards)}`
          : `has no ${s.testText} in the discard pile to play`,
      ],
    },
  },
};
