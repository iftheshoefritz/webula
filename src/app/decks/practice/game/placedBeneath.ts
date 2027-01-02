// The bot's answer to a dilemma placed beneath the player's mission (#3290): the `cards.placed` hooks of the bot's
// dilemmas in the player's core (`placedBeneathReturnsOf`), Unwinnable Duel's "When you place a dilemma beneath your
// mission (except during a mission attempt), the dilemma's owner returns another dilemma beneath your mission to their
// dilemma pile." The response is the bot's and mandatory, so no offer waits: the table applies it right after the effect,
// in the same action and the effect's own entry, so one undo takes back the placement and the return together.

import type { CoreDilemma } from '../../../../lib/dilemmaBot/pile/attemptBegins';
import type { PlacedBeneathDilemma } from '../../../../lib/dilemmaBot/pile/model';
import { placedBeneathHooked, placedBeneathReturnsOf } from '../../../../lib/dilemmaBot/pile/placedBeneath';
import { modelOf, pileTitleOf } from '../../../../lib/dilemmaBot/pile/registry';
import { gameEventsOf } from '../gameEvents';
import type { CardInstance, TableState } from '../tableReducer';
import { moveCards } from './move';
import type { BotReturned, RecordEntry } from './record/entries';
import { cardName, missionName } from './record/entryFor';
import type { GameAction, GameState } from './state';

// The actions that load or take back a table: the check never follows them, as `withStateEffects` does not.
const SKIPS: ReadonlySet<GameAction['type']> = new Set(['undo', 'redo', 'restore', 'reset', 'resetWithPiles']);

/** The rolls of the random picks of the hooks, one per pick in order, that `withPlacedRolls` puts on an action. */
export interface PlacedRolls {
  placedRolls?: number[];
}

// Each hook picks at random at most once, and a placement rarely meets more than two copies.
const ROLLS = 8;

// Every dilemma on the table of a bot game is the bot's (#3191), so the core's dilemmas are the bot's.
const botCoreOf = (table: TableState): CoreDilemma[] =>
  table.opponent !== 'bot'
    ? []
    : table.core.flatMap((c) => (c.card?.type === 'dilemma' && c.card.originalName ? [{ id: c.id, name: c.card.originalName }] : []));

const titleOf = (c: CardInstance): string => pileTitleOf(String(c.card?.originalName ?? c.card?.name ?? ''));

const dilemmaOf = (c: CardInstance): PlacedBeneathDilemma => {
  const model = modelOf(String(c.card?.originalName ?? c.card?.name ?? ''));
  return { id: c.id, title: model?.title ?? titleOf(c), cost: model?.printedCost ?? (Number(c.card?.cost) || 0) };
};

/**
 * The action with the rolls of the hooks' random picks in it (#3290), so `gameReducer` rolls nothing: only in a bot game
 * with a hooked dilemma in the core and no attempt in progress. An action that already holds its rolls keeps them.
 */
export function withPlacedRolls(table: TableState, action: GameAction): GameAction {
  if (SKIPS.has(action.type) || (action as PlacedRolls).placedRolls || table.attempt || !placedBeneathHooked(botCoreOf(table))) {
    return action;
  }
  return Object.assign({}, action, { placedRolls: Array.from({ length: ROLLS }, () => Math.random()) });
}

// The ids of the dilemmas the entries from `from` placed beneath a mission, each with its slot.
function placedBeneathOf(state: GameState, from: number): Map<string, number> {
  const placed = new Map<string, number>();
  for (let i = from; i < state.log.length; i++) {
    for (const e of gameEventsOf(state.log[i], state.table, state.log[i - 1])) {
      if (e.kind !== 'placed' || e.to !== 'beneathMission' || e.missionIndex === undefined) continue;
      for (const c of e.cards) if (c.id) placed.set(c.id, e.missionIndex);
    }
  }
  return placed;
}

/**
 * After an action whose entries place a dilemma beneath one of the player's missions by a card effect, outside any
 * mission attempt (#3290): each hook of the bot's dilemmas in the core, per placed dilemma, and each dilemma it names goes
 * face up to the bottom of the bot's dilemma pile (Facing Dilemmas, p. 11: "place such cards face up on the bottom of
 * that pile"). The returns go on the action's last entry, as `botReturned`, with no undo snapshot of their own. An entry
 * the action amended counts only the places it added. The overcome of a dilemma in an attempt is no `placed` event.
 */
export function withPlacedBeneath(before: GameState, action: GameAction, after: GameState): GameState {
  if (after === before || SKIPS.has(action.type) || before.table.attempt || after.table.attempt || !after.log.length) return after;
  const core = botCoreOf(after.table);
  if (!placedBeneathHooked(core)) return after;
  let from = 0;
  while (from < before.log.length && from < after.log.length && before.log[from] === after.log[from]) from++;
  if (from >= after.log.length) return after;
  const earlier = placedBeneathOf(before, from);
  const placed = [...placedBeneathOf(after, from)].filter(([id]) => !earlier.has(id));
  if (!placed.length) return after;
  const rolls = [...((action as PlacedRolls).placedRolls ?? [])];
  const roll = () => rolls.shift() ?? 0;
  let table = after.table;
  const returned: BotReturned[] = [];
  for (const [id, slot] of placed) {
    const beneath = table.missions[slot]?.underMission ?? [];
    const card = beneath.find((c) => c.id === id);
    if (!card || card.card?.type !== 'dilemma') continue;
    const dilemmas = beneath.filter((c) => c.card?.type === 'dilemma').map(dilemmaOf);
    const mission = missionName(table, slot);
    const returns = placedBeneathReturnsOf(core, mission, dilemmaOf(card), dilemmas, table.dilemmaPile.map(titleOf), roll);
    for (const r of returns) {
      const moved = moveCards(table, [r.id], { to: 'dilemmaPile', position: 'bottom', face: 'up' });
      if (!moved) continue;
      returned.push({ card: cardName(table, r.id), mission, by: r.by });
      table = moved;
    }
  }
  if (!returned.length) return after;
  const last = after.log[after.log.length - 1];
  const entry: RecordEntry = { ...last, botReturned: [...(last.botReturned ?? []), ...returned] };
  return { ...after, table, log: [...after.log.slice(0, -1), entry] };
}
