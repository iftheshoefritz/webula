// The game half of the instruction kind `unrevealedDilemma` (#3227, #3167): its run and its record with its check and log
// text. Its data half is `src/lib/instructions/unrevealedDilemma.ts`.
//
// The order of a `shuffleStack` is rolled on the `useTrigger` action (`withShuffleOrders`), not on a stage's, and the take
// gives it to the stage as `input.order` (`game/uses.ts`), so this half has no roll. `unrevealedOvercomeEvents`
// (`gameEvents.ts`) reads the record back as a game event.

import type { UnrevealedDilemmaInstruction } from '../../../../../lib/effectSteps';
import { tableReducer } from '../../tableReducer';
import { cardName, missionName } from '../record/entryFor';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, StageRun } from './stage';

/**
 * An instruction on the dilemma about to be revealed (#2186, `UnrevealedDilemmaInstruction`): what it did, and, for an overcome, the
 * dilemma's name, face up beneath `mission` once overcome. No name otherwise: the player has not seen it. With no
 * `to`, the dilemma was no longer face down on top of the stack.
 */
export type UnrevealedDilemmaRecord = {
  step: 'unrevealedDilemma';
  to?: 'overcome' | 'stackBottom' | 'shuffleStack';
  card?: string;
  mission?: string;
};

function runUnrevealedDilemma(step: UnrevealedDilemmaInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  // It leads its stage.
  if (!stage.lead) return null;
  // Step 3.b (#2186): the dilemma the use recorded (`dilemmaId`), while it is still the face-down top card of the
  // stack. Otherwise the stage does nothing, and its record says so.
  const { subject, start } = stage;
  const used = subject.kind === 'trigger' ? stage.state.log[subject.pending.entry] : undefined;
  const id = used?.kind === 'triggerUsed' ? used.dilemmaId : undefined;
  const top = stage.table.dilemmaStack[0];
  const attempt = stage.table.attempt;
  if (!attempt || !top || top.id !== id || top.face !== 'down') return { ...stage, record: { step: 'unrevealedDilemma' } };
  if (step.to === 'overcome') {
    // Beneath the attempted mission, face up, as an overcome dilemma: "A dilemma being placed beneath a mission for
    // any reason is being overcome" (Glossary › dilemmas). It is never revealed, so no reveal snapshot is taken.
    const name = cardName(start, top.id);
    const table = tableReducer(stage.table, {
      type: 'move',
      id: top.id,
      to: { zone: 'missionPile', missionIndex: attempt.missionIndex, pile: 'underMission' },
    });
    return {
      ...stage,
      table,
      record: { step: 'unrevealedDilemma', to: 'overcome', card: name, mission: missionName(start, attempt.missionIndex) },
    };
  }
  if (step.to === 'stackBottom') {
    const table = { ...stage.table, dilemmaStack: [...stage.table.dilemmaStack.slice(1), top] };
    return { ...stage, table, record: { step: 'unrevealedDilemma', to: 'stackBottom' } };
  }
  // The order the page rolled (`withShuffleOrders`), so the reducer rolls nothing.
  if (!Array.isArray(input.order)) return null;
  const table = tableReducer(stage.table, { type: 'shuffle', location: 'dilemmaStack', order: input.order });
  return { ...stage, table, record: { step: 'unrevealedDilemma', to: 'shuffleStack' } };
}

/** The game half of `unrevealedDilemma`. */
export const unrevealedDilemmaRunner: InstructionRunner<UnrevealedDilemmaInstruction, UnrevealedDilemmaRecord> = {
  recordName: () => 'unrevealedDilemma',
  // An instruction on the dilemma about to be revealed (#2186), a shuffle of the stack in the order the action carries.
  leadsWithoutInput: () => true,
  run: runUnrevealedDilemma,
  // No panel: it runs with no input (`leadsWithoutInput`).
  prompt: () => undefined,
  records: {
    unrevealedDilemma: {
      isValid: (s) => {
        if (s.to === 'overcome') return typeof s.card === 'string' && s.card !== '' && typeof s.mission === 'string' && s.mission !== '';
        return (s.to === undefined || s.to === 'stackBottom' || s.to === 'shuffleStack') && s.card === undefined && s.mission === undefined;
      },
      // Before the reveal (#2186): "prevented and overcame Pinned Down before it was revealed; it goes under Bilana System".
      clauses: (s) => [
        s.to === 'overcome'
          ? `prevented and overcame ${s.card} before it was revealed; it goes under ${s.mission}`
          : s.to === 'stackBottom'
            ? 'placed the dilemma about to be revealed on the bottom of the dilemma stack'
            : s.to === 'shuffleStack'
              ? 'shuffled and replaced the dilemma stack'
              : 'found no dilemma about to be revealed',
      ],
    },
  },
};
