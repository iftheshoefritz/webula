import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { playModelOf, PlayModel, playStagesOf } from '../../../lib/playModels';
import { cardDefinitionOf } from '../../../lib/cards';
import { renderHook } from '@testing-library/react';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #2912 (3c-1 of #2812, part of #2762): the "when you play" effects of the shipped decks that needed a concept the
// engine lacked: a dilemma beneath a mission returned to the dilemma pile. The titles and their texts are real; every
// other card is invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, cost: '2', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const personnel = (id: string, name: string, row: Record<string, unknown> = {}) =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    affiliation: 'federation',
    integrity: '5',
    cunning: '5',
    strength: '5',
    ...row,
  });
const deck = (n: number) =>
  Array.from({ length: n }, (_, i) => card(`d${i}`, { type: 'event', name: `d${i}`, originalName: `d${i}` }, { face: 'down' }));
const dilemma = (id: string, keywords = '') =>
  card(id, { type: 'dilemma', name: `invented ${id}`, originalName: `Invented ${id}`, dilemmatype: 'planet', keywords });
const planet = (i: number) => card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'p' });

function table(hand: CardInstance[], opts: { underMission?: CardInstance[][]; dilemmaPile?: CardInstance[] } = {}): TableState {
  return {
    ...initialTableState,
    hand,
    drawDeck: deck(4),
    dilemmaPile: opts.dilemmaPile ?? [],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: planet(i),
      ships: [],
      awayTeam: [],
      underMission: opts.underMission?.[i] ?? [],
    })),
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const AWAY_TEAM = { zone: 'missionPile', missionIndex: 2, pile: 'awayTeam' } as const;
const play = (t: TableState, id: string): GameState => send(initialGameState(t), { type: 'move', id, to: AWAY_TEAM });
const model = (name: string): PlayModel => playModelOf(name)!;
const stages = (name: string) => playStagesOf(model(name)).map((s) => ({ step: recordStepName(s.lead), may: s.may }));
const panelOf = (game: GameState) =>
  renderHook(() =>
    useEffectStages({
      table: game.table,
      game,
      data: [],
      dispatch: jest.fn(),
      nameCardOptionsOf: () => ({ what: '', titles: [] }),
      setOpenHand: jest.fn(),
    }),
  ).result.current.playedStep;
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

const SAREK = 'Sarek Logical Being';

describe('the "when you play" clauses of #2912', () => {
  it.each([
    [
      SAREK,
      'When you play this personnel, each player takes a Consume or Persistent dilemma he or she owns from beneath a mission and returns it to his or her dilemma pile.',
    ],
  ])('%s quotes its clause in a play ability', (title, clause) => {
    expect(cardDefinitionOf(title)?.abilities.some((a) => a.clause === clause && a.model?.concern === 'play')).toBe(true);
  });

  describe(SAREK, () => {
    const sarek = () => personnel('p', SAREK, { icons: '[E]', cost: '3' });
    const consume = dilemma('c1', 'Consume: 2.');
    const persistent = dilemma('ps', 'Persistent.');
    const plain = dilemma('x1');
    const played = (underMission: CardInstance[][]) =>
      play(table([sarek()], { underMission, dilemmaPile: [dilemma('top', ''), dilemma('bottom', '')] }), 'p');

    it('a mandatory place from beneath the missions to the bottom of the dilemma pile', () => {
      expect(stages(SAREK)).toEqual([{ step: 'fromDiscard', may: false }]);
    });

    it('returns the picked Consume dilemma face up to the bottom of the dilemma pile, and refuses another dilemma', () => {
      const game = played([[plain, consume], [], [persistent]]);
      const step = panelOf(game);
      expect(step).toMatchObject({
        step: 'orderCost',
        task: 'Take a Consume or Persistent dilemma from beneath your missions and return it to the bottom of your dilemma pile',
        count: 1,
      });
      if (step?.step === 'orderCost') expect(ids(step.cards)).toEqual(['c1', 'ps']);
      expect(send(game, { type: 'effectStep', ids: ['x1'] })).toBe(game);
      // No "may": a pick of none is refused while one is there.
      expect(send(game, { type: 'effectStep', ids: [] })).toBe(game);
      const returned = send(game, { type: 'effectStep', ids: ['c1'] });
      expect(ids(returned.table.missions[0].underMission)).toEqual(['x1']);
      expect(ids(returned.table.missions[2].underMission)).toEqual(['ps']);
      expect(ids(returned.table.dilemmaPile)).toEqual(['top', 'bottom', 'c1']);
      expect(returned.table.dilemmaPile.at(-1)?.face).toBe('up');
      expect(pendingPlayEffectOf(returned)).toBeNull();
      expect(logEntryText(returned.log.at(-1)!)).toContain('returned Invented c1 to the bottom of the dilemma pile');
    });

    it('with no Consume or Persistent dilemma beneath a mission, has no effect', () => {
      const game = played([[plain]]);
      expect(panelOf(game)).toMatchObject({ step: 'orderCost', cards: [], count: 0, noPick: true });
      const done = send(game, { type: 'effectStep', ids: [] });
      expect(ids(done.table.missions[0].underMission)).toEqual(['x1']);
      expect(ids(done.table.dilemmaPile)).toEqual(['top', 'bottom']);
      expect(pendingPlayEffectOf(done)).toBeNull();
    });
  });
});
