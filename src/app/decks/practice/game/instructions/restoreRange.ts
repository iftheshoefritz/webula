// The game half of the instruction kind `restoreRange` (#3227, #3167): its run and its record with its check and log text.
// Its data half is `src/lib/instructions/restoreRange.ts`.
//
// A lead writes the record `restoreRange`; one after the lead, such as Maleth's after its unstop (#3070), writes the
// tail's `restoredRange` when it restored any.

import type { RestoreRangeInstruction } from '../../../../../lib/effectSteps';
import { commandedShipsOf } from '../../orders';
import { cardsText } from '../../logWords';
import { isNames } from '../record/entries';
import { cardName } from '../record/entryFor';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, StageRun } from './stage';

/** The ships a `restoreRange` instruction gave their full Range again (#2823), none when no ship had used any. */
export type RestoreRangeRecord = { step: 'restoreRange'; ships: string[] };

function runRestoreRange(step: RestoreRangeInstruction, _input: EffectStepInput, stage: StageRun): StageRun | null {
  // Monac Shipyards Honor the Fallen (#2823): each ship of the selector with a Range used this turn has its full Range
  // again, its entry of `rangeUsed` cleared as `nextTurn` clears them all. The record names the ships restored.
  // Maleth (#3070): of the ships the use recorded as involved.
  const { triggerEntry } = stage;
  const involved = step.of.kind === 'eventInvolved' ? new Set(triggerEntry?.kind === 'triggerUsed' ? triggerEntry.unstopScope : []) : null;
  const ships = commandedShipsOf(stage.table, step.of.kind === 'commandedShips' ? step.of.test : [{ types: ['ship'] }]).filter(
    (sh) => (!involved || involved.has(sh.id)) && (stage.table.rangeUsed?.[sh.id] ?? 0) > 0,
  );
  let table = stage.table;
  if (ships.length) {
    const rangeUsed = { ...table.rangeUsed };
    for (const sh of ships) delete rangeUsed[sh.id];
    const { rangeUsed: _used, ...rest } = table;
    table = Object.keys(rangeUsed).length ? { ...rest, rangeUsed } : rest;
  }
  const restored = ships.map((sh) => cardName(stage.start, sh.id));
  if (stage.lead) return { ...stage, table, record: { step: 'restoreRange', ships: restored } };
  return { ...stage, table, ...(restored.length ? { tail: { ...stage.tail, restoredRange: restored } } : {}) };
}

/** The game half of `restoreRange`. */
export const restoreRangeRunner: InstructionRunner<RestoreRangeInstruction, RestoreRangeRecord> = {
  recordName: () => 'restoreRange',
  // The Range of the player's ships, restored (#2823).
  leadsWithoutInput: () => true,
  run: runRestoreRange,
  // No panel: it runs with no input (`isAutomaticInstruction`, `leadsWithoutInput`).
  prompt: () => undefined,
  records: {
    restoreRange: {
      isValid: (s) => isNames(s.ships),
      // Monac Shipyards Honor the Fallen (#2823): "restored the Range U.S.S. Defiant used this turn".
      clauses: (s) => [
        s.ships.length ? `restored the Range ${cardsText(s.ships)} used this turn` : 'restored no Range: no ship used any this turn',
      ],
    },
  },
};
