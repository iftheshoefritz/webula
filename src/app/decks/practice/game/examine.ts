// The verbs examine and reveal of the shared interpreter (#2307), each on the show primitive (`game/show.ts`): examine
// shows the cards of its selector (`ExamineOf`) to the player alone, reveal to all players. Each owns its record, the
// log line `gameLogText.ts` prints from it, and its panel (`useEffectStages.ts`).
//
// The record keeps the shape each selector wrote before the verbs, so a saved game's log, its events and its replays
// read the same: `examine` (the top of the draw deck, the cards taken named, the rest counted), `examineStack` (the
// dilemma stack) and `examineUnchosen` (the unchosen dilemmas), each a count that names no dilemma (#1561), and
// `revealHand` (the hand, named: a reveal shows them to all). A selector with no record shape is not modelled yet, and
// its stage is refused. An attempt ability's examine of the top dilemma records on its `attemptAbilityUsed` entry
// (`examinedTop`, `game/uses.ts`). `shownEventsOf` (`gameEvents.ts`) reads these records back as the events
// `cardsExamined` and `cardsRevealed`.

import { examineCount, examineTakeMax, examineTakeMin, examineTakes, examineOf, type ExamineDrawDeckStep, type ExamineInPlaceStep, type ExamineStep, type RevealStep } from '../../../../lib/effectSteps';
import type { AttemptExamineStep } from '../../../../lib/attemptAbilities';
import { costFactsOf } from '../costFacts';
import { tableReducer, type CardInstance, type TableState } from '../tableReducer';
import type { EffectRecordStepName, EffectStepRecord, RecordEntry } from './record/entries';
import { cardName } from './record/entryFor';
import { shownCardsOf, showCards } from './show';
import type { EffectStepInput } from './state';

/** The name a record gives an examine stage: the shape its selector wrote before the verb. */
export const examineRecordName = (step: ExamineStep): EffectRecordStepName => {
  const of = examineOf(step);
  return of.kind === 'unchosenDilemmas' ? 'examineUnchosen' : of.kind === 'dilemmaStack' ? 'examineStack' : 'examine';
};

/** The name a record gives a reveal stage. */
export const revealRecordName = (_step: RevealStep): EffectRecordStepName => 'revealHand';

/**
 * Runs an examine that moves nothing (`ExamineInPlaceStep`): the cards of its selector, shown to the player; the record
 * counts them. `used` is the trigger entry of a trigger's stage. Null for a selector with no record shape.
 */
export function runExamineInPlace(table: TableState, used: RecordEntry | undefined, step: ExamineInPlaceStep): { table: TableState; record: EffectStepRecord } | null {
  if (step.of.kind === 'unchosenDilemmas' && used?.kind !== 'triggerUsed') return null;
  if (step.of.kind === 'hand' || (step.of.kind === 'dilemmaStack' && step.of.top)) return null;
  const ran = showCards(table, shownCardsOf(table, step.of, { used }).map((c) => c.id), 'player');
  if (!ran) return null;
  const count = ran.shown.ids.length;
  return { table: ran.table, record: step.of.kind === 'unchosenDilemmas' ? { step: 'examineUnchosen', count } : { step: 'examineStack', count } };
}

/**
 * Runs an examine of the top of the draw deck (#1809): the cards taken into hand, the rest to the bottom or the top in
 * the player's order (`input.take`, `input.bottom`, `input.top`). Null when the input does not fit. A `'bottomOrdered'`
 * examine takes no `top`, a `'topOrdered'` one no `bottom` (#2017).
 */
export function runDrawDeckExamine(table: TableState, step: ExamineDrawDeckStep, input: EffectStepInput): { table: TableState; record: EffectStepRecord } | null {
  const toTop = input.top ?? [];
  const toBottom = input.bottom ?? (step.rest === 'bottomOrdered' ? undefined : []);
  if (!Array.isArray(input.take) || !Array.isArray(toBottom) || !Array.isArray(toTop)) return null;
  if ((step.rest === 'bottomOrdered' && toTop.length) || (step.rest === 'topOrdered' && toBottom.length)) return null;
  const top = shownCardsOf(table, { kind: 'drawDeckTop' }, { count: examineCount(step, table.drawDeck.length) });
  const ids = [...input.take, ...toTop, ...toBottom];
  if (new Set(ids).size !== ids.length || ids.length !== top.length || !top.every((c) => ids.includes(c.id))) return null;
  const max = examineTakeMax(step, costFactsOf(table, []));
  const examined = top.map((c) => c.card);
  if (input.take.length > max || input.take.length < examineTakeMin(step, examined, max)) return null;
  const byId = new Map(top.map((c) => [c.id, c]));
  if (!input.take.every((id) => examineTakes(step, byId.get(id)!.card))) return null;
  const shown = showCards(table, ids, 'player');
  if (!shown) return null;
  // The player's places afterwards: a move to the top within the draw deck reorders it, so the last of `top` goes first
  // and its first ends on top.
  const taken = input.take.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'hand' }), shown.table);
  const onTop = [...toTop].reverse().reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'drawDeck', position: 'top' }), taken);
  const next = toBottom.reduce<TableState>((t, id) => tableReducer(t, { type: 'move', id, to: 'drawDeck', position: 'bottom' }), onTop);
  return {
    table: next,
    record: {
      step: 'examine',
      taken: input.take.map((id) => cardName(table, id)),
      bottom: toBottom.length,
      ...(step.rest === 'bottomOrdered' ? {} : { top: toTop.length }),
    },
  };
}

/**
 * Runs a reveal: the cards of its selector, shown to all players and named in the record. The solo table has no
 * opponent to see them, so the log names them (#2175, Briori Sector). Null for a selector with no record shape.
 */
export function runReveal(table: TableState, step: RevealStep): { table: TableState; record: EffectStepRecord } | null {
  if (step.of.kind !== 'hand') return null;
  const ran = showCards(table, shownCardsOf(table, step.of).map((c) => c.id), 'allPlayers');
  return ran ? { table: ran.table, record: { step: 'revealHand', cards: ran.shown.ids.map((id) => cardName(table, id)) } } : null;
}

/** The card an attempt ability's examine shows (#2194): the top card of the dilemma stack, the one selector it offers. */
export function examinedByAbility(table: TableState, step: AttemptExamineStep): CardInstance | undefined {
  if (step.of.kind !== 'dilemmaStack' || !step.of.top) return undefined;
  const ran = showCards(table, shownCardsOf(table, step.of).map((c) => c.id), 'player');
  return ran?.shown.ids.length ? table.dilemmaStack[0] : undefined;
}
