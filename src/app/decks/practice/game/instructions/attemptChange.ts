// The record that `changeDraw` and `changeSpend` share (#3227, #3167): a change of the draw or the spend of the attempt in
// progress (#2099), with its check and its log text, and the test of a `changeSpend` with `ifCommands`, which its prompt
// reads too. This module is not a kind: both game halves use it, and the registry takes its record spec once, so each
// record name has one owner and neither half imports the other.

import { downloadTakes, type DownloadTest } from '../../../../../lib/effectSteps';
import { personnelCandidateGroups } from '../../personnelChoice';
import type { TableState } from '../../tableReducer';
import type { EffectStepTail } from '../record/entries';
import type { RecordSpec } from './stage';

/**
 * A change of the draw or the spend of the attempt in progress (#2099), its numbers in the tail; with neither, no attempt
 * was in progress. The record carries the two tail fields, which its clause reads.
 */
export type AttemptChangeRecord = { step: 'attemptChange' } & Pick<EffectStepTail, 'drawChange' | 'spendChange'>;

/** The check and the log text of `attemptChange`. */
export const attemptChangeRecords: { attemptChange: RecordSpec<AttemptChangeRecord> } = {
  attemptChange: {
    isValid: () => true,
    clauses: (s) => (s.drawChange === undefined && s.spendChange === undefined ? ['changed no attempt'] : []),
  },
};

// Whether the player commands a personnel that passes `test`, stopped or not, never the brig (#2152): "If you command a
// [Fut] or [Pa] personnel".
export const commandsPersonnel = (table: TableState, test: DownloadTest[]): boolean =>
  personnelCandidateGroups(table).some((g) => g.cards.some((c) => downloadTakes({ test }, c.card.card)));
