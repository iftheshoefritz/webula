// The state effects on the practice table (#3099, `lib/stateEffects.ts`): Kes Curious Ocampa's "While you command a
// completed planet mission, place this personnel in her owner's discard pile." A continuous effect is "simply in
// effect" (Glossary › attempting missions, 3.i, p. 16), so it waits for no effect in progress and no response, and the
// player cannot decline it.

import { stateEffectRowsOf } from '../../../../lib/stateEffects';
import type { EffectStage } from '../../../../lib/effectSteps';
import type { TableState } from '../tableReducer';
import { tableViewOf } from '../tableView';
import { cardName } from './record/entryFor';
import type { RecordEntry } from './record/entries';
import { runStage } from './runStage';
import { commandedCardsOf } from './select';
import type { GameAction, GameState } from './state';

// The actions the check never follows. An undo that put Kes back would see the condition start to hold and remove her
// again in the same dispatch, so undo would never work; a card put back by undo stays until the condition stops
// holding and holds again, since undo is the player's correction. A restore and a deal load or deal a table.
const SKIPS: ReadonlySet<GameAction['type']> = new Set(['undo', 'redo', 'restore', 'reset', 'resetWithPiles']);

// The cards in play the player commands, unstopped: "You cannot use the game text … of any of your personnel or ships
// that are stopped" (Glossary › stopped, p. 20), so a stopped card's state effect waits until it is unstopped.
const inPlayIds = (table: TableState): string[] => commandedCardsOf(table).map((c) => c.id);

/**
 * After an action that changed the table, the state effects whose condition starts to hold (#3099): of each card in
 * play the player commands, a row whose condition holds on the table after the action, and either did not hold before
 * it or the card was not in play before it ("played while the condition already holds"). Each runs its instructions, which
 * need no input, in an entry of its own with its own undo snapshot, after the action's entry, as `heldDrawAnswered`
 * does. A card that an earlier effect moved out of play is not checked again.
 */
export function withStateEffects(before: GameState, action: GameAction, after: GameState): GameState {
  if (after.table === before.table || SKIPS.has(action.type)) return after;
  const candidates = commandedCardsOf(after.table).flatMap(({ id, card }) =>
    stateEffectRowsOf(String(card.name ?? '')).map((row) => ({ id, row })),
  );
  // Most tables hold no such card, and this runs after every action: read the views only when one is in play.
  if (!candidates.length) return after;
  const prior = tableViewOf(before.table);
  const wasInPlay = new Set(inPlayIds(before.table));
  let state = after;
  for (const { id, row } of candidates) {
    if (!inPlayIds(state.table).includes(id)) continue;
    const view = tableViewOf(state.table);
    if (!row.condition.holds(view, { id })) continue;
    if (wasInPlay.has(id) && row.condition.holds(prior, { id })) continue;
    const stage: EffectStage = { index: 0, lead: row.steps[0], steps: row.steps, may: false };
    const ran = runStage(state, { kind: 'state', id, stage }, {});
    if (!ran || ran.table === state.table) continue;
    const entry: RecordEntry = {
      kind: 'stateEffect',
      card: cardName(state.table, id),
      condition: row.condition.text(view, { id }),
      effect: { steps: [ran.record] },
      turn: ran.table.turn,
      segment: ran.table.segment,
    };
    state = { table: ran.table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
  }
  return state;
}
