import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { resolveStageOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { tableLimitGrants, turnCharges, turnCounters } from '../../../app/decks/practice/game/record/facts';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { resolveModelOf } from '../../../lib/resolveModels';
import { removeThisFromGame } from '../../../lib/effectSteps';
import { renderHook } from '@testing-library/react';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';

// Issue #2545, Common Purpose: "Stop any number of your personnel, then count the number of different affiliation
// among those personnel. Spend that many additional counters this turn. Remove this event from the game." With invented
// personnel.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, affiliation: string) =>
  card(id, { type: 'personnel', name: `invented ${id}`, originalName: `Invented ${id}`, cost: '2', affiliation });
const COMMON_PURPOSE = card('cp', {
  type: 'event',
  name: 'common purpose',
  originalName: 'Common Purpose',
  cost: '1',
  gametext:
    'Stop any number of your personnel, then count the number of different affiliation among those personnel. Spend that many additional counters this turn. Remove this event from the game.',
});

function table(): TableState {
  return {
    ...initialTableState,
    hand: [COMMON_PURPOSE],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? card('m0', { type: 'mission', name: 'invented planet', originalName: 'Invented Planet', missiontype: 'p' }) : null,
      ships: [],
      awayTeam: i === 0 ? [person('fed1', 'Federation'), person('fed2', 'Federation'), person('baj', 'Bajoran')] : [],
      underMission: [],
    })),
  };
}

const play = (state: GameState, ...actions: GameAction[]) =>
  actions.reduce((s, a) => gameReducer(s, withShuffleOrders(s.table, a, s.log)), state);
// Common Purpose played from the hand into the resolving zone, as the page dispatches it.
const resolving = () => play(initialGameState(table()), { type: 'move', id: 'cp', to: 'resolving' });
const choose = (state: GameState, ids: string[]) =>
  play(state, { type: 'choosePersonnel', ids, source: 'Common Purpose', target: turnCharges(state.log, 1)[0].target });
const limit = (state: GameState) => turnCounters(state.log, state.table.turn, tableLimitGrants(state.table)).limit;
const stopped = (state: GameState) => state.table.missions[0].awayTeam.filter((c) => c.stopped).map((c) => c.id);

describe('Common Purpose (#2545)', () => {
  it('models "Remove this event from the game." as the one stage of its resolve model', () => {
    expect(resolveModelOf('Common Purpose')?.steps).toEqual([removeThisFromGame()]);
    expect(resolveStageOf(resolving())?.lead).toEqual(removeThisFromGame());
  });

  it('stops the chosen personnel and counts their affiliations, then leaves play removed from the game', () => {
    const start = resolving();
    const chosen = choose(start, ['fed1', 'fed2', 'baj']);
    // The stop and the count are the play's choice: Federation and Bajoran, two more counters this turn.
    expect(stopped(chosen)).toEqual(['fed1', 'fed2', 'baj']);
    expect(limit(chosen)).toBe(limit(start) + 2);
    // The event waits in the resolving zone for the confirm, so Cancel stays until then.
    expect(chosen.table.resolving[0]?.id).toBe('cp');
    const done = gameReducer(chosen, { type: 'effectStep' });
    expect(done.table.resolving).toEqual([]);
    // "do not place it in any discard pile. Instead, separate it from all other cards in the game." (Glossary › remove
    // from the game, p. 19): the table keeps it in the discard pile, flagged.
    expect(done.table.discard.find((c) => c.id === 'cp')?.removedFromGame).toBe(true);
    expect(logEntryText(done.log[done.log.length - 1])).toBe('Common Purpose was removed from the game');
    expect(JSON.parse(JSON.stringify(done.log)).every(isRecordEntry)).toBe(true);
    // The limit and the stops stay.
    expect(limit(done)).toBe(limit(chosen));
    expect(stopped(done)).toEqual(['fed1', 'fed2', 'baj']);
    // One undo takes the removal back, and leaves the choice.
    const undone = gameReducer(done, { type: 'undo' });
    expect(undone.table).toBe(chosen.table);
    expect(undone.table.resolving[0]?.id).toBe('cp');
  });

  it('is removed from the game when the player stops no personnel', () => {
    // "any number" is zero too: the play's choice declined.
    const start = resolving();
    const done = gameReducer(start, { type: 'effectStep' });
    expect(done.table.discard.find((c) => c.id === 'cp')?.removedFromGame).toBe(true);
    expect(limit(done)).toBe(limit(start));
  });

  it('refunds the play on a Cancel after the choice, before the confirm', () => {
    const chosen = choose(resolving(), ['baj']);
    const cancelled = gameReducer(chosen, { type: 'cancelResolving' });
    expect(cancelled.table.resolving).toEqual([]);
    expect(cancelled.table.hand.map((c) => c.id)).toEqual(['cp']);
  });

  it('shows the confirm on the resolving panel', () => {
    const start = resolving();
    const { result } = renderHook(() =>
      useEffectStages({
        table: start.table,
        game: start,
        data: [],
        dispatch: jest.fn(),
        nameCardOptionsOf: () => ({ what: '', titles: [] }),
        setOpenHand: jest.fn(),
      }),
    );
    expect(result.current.resolvingStep).toMatchObject({
      step: 'orderCost',
      task: 'Remove this event from the game',
      action: 'Remove',
      noPick: true,
    });
  });
});
