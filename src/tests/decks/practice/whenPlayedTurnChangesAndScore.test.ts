// Issue #2902 (3a-1 of #2810, part of #2762): four "When you play this personnel" clauses of the shipped decks, three
// changes "until the end of the turn" by the step `modify`, kept on the table's `turnTimed` until `nextTurn`, and a score.
// The titles and their texts are real; every other card is invented.
import { initialTableState, CardInstance, TableState, MISSION_SLOTS, tableReducer } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { playModelOf, PlayModel, playStagesOf } from '../../../lib/playModels';
import { cardDefinitionOf } from '../../../lib/cards';
import { renderHook } from '@testing-library/react';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, cost: '2', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const personnel = (id: string, name: string, row: Record<string, unknown> = {}, extra: Partial<CardInstance> = {}) =>
  card(
    id,
    {
      type: 'personnel',
      name: name.toLowerCase(),
      originalName: name,
      affiliation: 'non-aligned',
      integrity: '5',
      cunning: '5',
      strength: '5',
      ...row,
    },
    extra,
  );
const ship = (id: string, icons: string): CardInstance =>
  card(
    id,
    { type: 'ship', name: `invented ship ${id}`, originalName: `Invented Ship ${id}`, icons, range: '7', weapons: '6', shields: '6' },
    { crew: [] },
  );
const mission = (i: number) =>
  card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: i === 4 ? 'h' : 'p' });

function table(
  hand: CardInstance[],
  awayTeam: CardInstance[] = [],
  ships: CardInstance[] = [],
  extra: Partial<TableState> = {},
): TableState {
  return {
    ...initialTableState,
    hand,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: mission(i),
      ships: i === 0 ? ships : [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    ...extra,
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const AWAY_TEAM = { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } as const;
const play = (t: TableState, id: string): GameState => send(initialGameState(t), { type: 'move', id, to: AWAY_TEAM });
const model = (name: string): PlayModel => playModelOf(name)!;
const stages = (name: string) =>
  playStagesOf(model(name)).map((s) => ({ step: recordStepName(s.lead), may: s.may, steps: s.steps.length }));
const timed = (game: GameState) => (game.table.turnTimed ?? []).map((t) => [t.targetId, t.changes]);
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
const nextTurn = (game: GameState): GameState => ({ ...game, table: tableReducer(game.table, { type: 'nextTurn' }) });

describe('the "when you play" turn changes and score of #2902', () => {
  it.each([
    ['Stadi Focused', 'When you play this personnel, you may make your [Voy] ship Range +2 until the end of the turn.'],
    ['Ruk Old One Servitor', 'When you play this personnel, each Android you command is attributes +1 until the end of this turn.'],
    [
      'Pavel A. Chekov Experienced Adept',
      'When you play this personnel, choose one of your [TOS] ships to be attributes +3 until the end of this turn.',
    ],
    ['Guinan Listener', 'When you play this personnel, each player scores 5 points.'],
  ])('%s quotes its clause in a play ability', (title, clause) => {
    expect(cardDefinitionOf(title)?.abilities.some((a) => a.clause === clause && a.model?.concern === 'play')).toBe(true);
  });

  describe('Stadi Focused', () => {
    const STADI = personnel('stadi', 'Stadi Focused', { title: 'Stadi', icons: '[Stf][Voy]' });
    const played = () => play(table([STADI], [], [ship('voy', '[Stf][Voy]'), ship('tng', '[Stf][TNG]')]), 'stadi');

    it('modifies as a "may", one stage', () => {
      expect(stages('Stadi Focused')).toEqual([{ step: 'modify', may: true, steps: 1 }]);
    });

    it('makes the picked [Voy] ship Range +2 until the next turn, and refuses another ship', () => {
      const game = played();
      expect(send(game, { type: 'effectStep', ids: ['tng'] }).table).toBe(game.table);
      const ran = send(game, { type: 'effectStep', ids: ['voy'] });
      expect(timed(ran)).toEqual([['voy', { range: 2 }]]);
      expect(pendingPlayEffectOf(ran)).toBeNull();
      expect(timed(nextTurn(ran))).toEqual([]);
    });

    it('a Skip changes no ship', () => {
      const skipped = send(played(), { type: 'effectSkip' });
      expect(pendingPlayEffectOf(skipped)).toBeNull();
      expect(timed(skipped)).toEqual([]);
    });
  });

  describe('Ruk Old One Servitor', () => {
    const RUK = personnel('ruk', 'Ruk Old One Servitor', { title: 'Ruk', species: 'Android' });
    const ANDROID = personnel('a1', 'Invented Android', { species: 'Android' });
    const STOPPED = personnel('a2', 'Invented Stopped Android', { species: 'Android' }, { stopped: true });
    const HUMAN = personnel('h1', 'Invented Human', { species: 'Human' });
    const played = () => play(table([RUK], [ANDROID, STOPPED, HUMAN]), 'ruk');

    it('modifies with no "may", one stage', () => {
      expect(stages('Ruk Old One Servitor')).toEqual([{ step: 'modify', may: false, steps: 1 }]);
      expect(send(played(), { type: 'effectSkip' }).table.turnTimed ?? []).toEqual([]);
    });

    it('makes each unstopped Android the player commands, Ruk too, attributes +1 until the next turn', () => {
      const ran = send(played(), { type: 'effectStep' });
      const plus1 = { integrity: 1, cunning: 1, strength: 1 };
      expect(timed(ran).sort()).toEqual([
        ['a1', plus1],
        ['ruk', plus1],
      ]);
      expect(pendingPlayEffectOf(ran)).toBeNull();
      expect(timed(nextTurn(ran))).toEqual([]);
    });
  });

  describe('Pavel A. Chekov Experienced Adept', () => {
    const CHEKOV = personnel('chekov', 'Pavel A. Chekov Experienced Adept', { title: 'Pavel A. Chekov', icons: '[Stf][TOS][Pa]' });
    const played = () => play(table([CHEKOV], [], [ship('tos', '[Stf][TOS]'), ship('voy', '[Stf][Voy]')]), 'chekov');

    it('modifies with no "may", and the cost -2 ignores it', () => {
      expect(stages('Pavel A. Chekov Experienced Adept')).toEqual([{ step: 'modify', may: false, steps: 1 }]);
      expect(model('Pavel A. Chekov Experienced Adept').ignoredByCostChoice).toBe(true);
    });

    it('the panel asks for one [TOS] ship', () => {
      const step = panelOf(played());
      expect(step).toMatchObject({
        step: 'orderCost',
        task: 'Choose one of your [TOS] ships: it is attributes +3 until the end of this turn',
        action: 'Apply',
        count: 1,
      });
      if (step?.step === 'orderCost') expect(step.cards.map((c) => c.id)).toEqual(['tos']);
    });

    it('makes the picked [TOS] ship Range, Weapons and Shields +3 until the next turn, and refuses another ship', () => {
      const game = played();
      expect(send(game, { type: 'effectStep', ids: ['voy'] }).table).toBe(game.table);
      const ran = send(game, { type: 'effectStep', ids: ['tos'] });
      expect(timed(ran)).toEqual([['tos', { range: 3, weapons: 3, shields: 3 }]]);
      expect(pendingPlayEffectOf(ran)).toBeNull();
      expect(timed(nextTurn(ran))).toEqual([]);
    });
  });

  describe('Guinan Listener', () => {
    const GUINAN = personnel('guinan', 'Guinan Listener', { title: 'Guinan', species: 'El-Aurian' });

    it('scores with no "may", one stage', () => {
      expect(stages('Guinan Listener')).toEqual([{ step: 'score', may: false, steps: 1 }]);
    });

    it('the player scores 5 points', () => {
      const game = play(table([GUINAN], [], [], { score: 10 }), 'guinan');
      expect(send(game, { type: 'effectSkip' }).table.score).toBe(10);
      const ran = send(game, { type: 'effectStep' });
      expect(ran.table.score).toBe(15);
      expect(pendingPlayEffectOf(ran)).toBeNull();
    });
  });
});
