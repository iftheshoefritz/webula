// The game half of the instruction kind `stop` (#3224, #3167): its run and its record with its check and log text. Its
// data half is `src/lib/instructions/stop.ts`.
//
// The verb stop of the shared interpreter (#2315, Glossary › stopped, p. 19), on the set primitive of `../stop.ts`, a
// status set on cards by id, through the table's `setStopped`.
//
// The record keeps the shape the one-card kind wrote before the verb, so a saved game's log, its events and its replays
// read the same: `stopUsers` for the users of the cover (#2263, Hostile Takeover), with the cards it stopped by name.
// `stoppedEventsOf` (`game/events/personnelRemoved.ts`) reads it back as one `stopped` event, not by a dilemma. Tolian
// Soran's random stop (#2960) rolls on the `useTrigger` action (`withShuffleOrders`), not on a stage's, so this half
// has no roll.

import type { CardSelector, StopInstruction } from '../../../../../lib/effectSteps';
import { cannotBeStoppedOn, findInstanceAnywhere, type TableState } from '../../tableReducer';
import { presentPersonnelOf } from '../../triggers';
import { cardsText } from '../../logWords';
import { abilityCardOf } from '../pending';
import { isNames, type RecordEntry } from '../record/entries';
import { cardName } from '../record/entryFor';
import { selectedCardsOf } from '../select';
import { setStatus } from '../stop';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, StageRun } from './stage';

/** The record of a stop that leads its stage: the users of a completion's cover it stopped (#2263); none left: empty. */
export type StopRecord = { step: 'stopUsers'; cards: string[] };

/** The name of a stop's record, by its selector: the record name of the one-card kind it replaced. */
export const stopRecordName = (of: StopInstruction['of']): StopRecord['step'] => {
  switch (of.kind) {
    case 'randomPresent':
    case 'coverUsers':
    case 'commanded':
    case 'commandedNotOwned':
    case 'namedPersonnel':
    case 'eventSubject':
    case 'presentSubject':
    case 'thisCard':
    case 'staffedShipsHere':
    case 'awayTeamHere':
    case 'wasOnThis':
      return 'stopUsers';
  }
};

/**
 * Stops the personnel of the instruction's selector that are still on the table and unstopped; one already stopped, or gone,
 * is not stopped again. None to stop stops no one, and the record says so. `randomPresent` (#2960) stops the one at
 * `roll`, a number from 0 to 1 the page rolled (`withShuffleOrders`), of the unstopped personnel present with
 * `sourceId`, that one among them, so undo, redo and a reload stop the same one; null with some and no roll.
 */
export function runStop(
  table: TableState,
  used: RecordEntry | undefined,
  step: StopInstruction,
  sourceId?: string,
  roll?: unknown,
): { table: TableState; record: StopRecord } | null {
  if (step.of.kind === 'randomPresent') {
    const candidates = presentPersonnelOf(table, sourceId).filter((id) => !cannotBeStoppedOn(table, id));
    if (!candidates.length) return { table, record: { step: stopRecordName(step.of), cards: [] } };
    if (typeof roll !== 'number' || !(roll >= 0 && roll < 1)) return null;
    const id = candidates[Math.floor(roll * candidates.length)];
    return { table: setStatus(table, [id], { stopped: true }), record: { step: stopRecordName(step.of), cards: [cardName(table, id)] } };
  }
  const of: CardSelector = step.of;
  const ids = selectedCardsOf(of, used, table, sourceId).filter((id) => {
    const found = findInstanceAnywhere(table, id)?.instance;
    return !!found && found.card?.type === 'personnel' && !found.stopped && !cannotBeStoppedOn(table, id);
  });
  return {
    table: setStatus(table, ids, { stopped: true }),
    record: { step: stopRecordName(of), cards: ids.map((id) => cardName(table, id)) },
  };
}

/** The stage's run of a stop (#2315), which leads its stage: Hostile Takeover's users of the cover (#2263), Larson's own card (#2784). */
function runStopStage(step: StopInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  if (!stage.lead) return null;
  // Tolian Soran (#2960): one personnel present at random, on the roll the take carried.
  const ran = runStop(stage.table, stage.triggerEntry, step, abilityCardOf(stage.subject), input.roll);
  if (!ran) return null;
  return { ...stage, table: ran.table, record: ran.record };
}

/** The game half of `stop`. */
export const stopRunner: InstructionRunner<StopInstruction, StopRecord> = {
  recordName: (step) => stopRecordName(step.of),
  leadsWithoutInput: () => true,
  run: runStopStage,
  // No panel: a stop runs with no input.
  prompt: () => undefined,
  records: {
    stopUsers: {
      isValid: (s) => isNames(s.cards),
      clauses: (s) => [s.cards.length ? `stopped ${cardsText(s.cards)}` : 'stopped no one'],
    },
  },
};
