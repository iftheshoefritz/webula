import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { searchDilemmaCandidates } from '../../../app/decks/practice/game/instructions/searchDilemmaPile';
import { discardedCardsOf } from '../../../app/decks/practice/game/instructions/discard';
import { playModelOf, PlayModel, playStagesOf } from '../../../lib/playModels';
import { cardDefinitionOf } from '../../../lib/cards';
import { isAutomaticInstruction } from '../../../lib/effectSteps';
import { renderHook } from '@testing-library/react';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #2911 (3b-3 of #2811, part of #2762): two "when you play" effects of the shipped decks: a "may" search of the
// dilemma pile for a dilemma of a fixed cost bound, and a "may" choice between a take from the discard pile and a
// discard of the bottom of the deck. The titles and their texts are real; every other card is invented.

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
    affiliation: 'non-aligned',
    integrity: '5',
    cunning: '5',
    strength: '5',
    ...row,
  });
const dilemma = (id: string, cost: number) =>
  card(
    id,
    { type: 'dilemma', name: `invented ${id}`, originalName: `Invented ${id}`, cost: String(cost), dilemmatype: 'p' },
    { face: 'down' },
  );
const deckCard = (id: string) => card(id, { type: 'event', name: id, originalName: id }, { face: 'down' });
const deck = (n: number) => Array.from({ length: n }, (_, i) => deckCard(`d${i}`));
const planet = (i: number) => card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'p' });

function table(
  hand: CardInstance[],
  opts: { discard?: CardInstance[]; drawDeck?: CardInstance[]; dilemmaPile?: CardInstance[] } = {},
): TableState {
  return {
    ...initialTableState,
    hand,
    drawDeck: opts.drawDeck ?? deck(5),
    dilemmaPile: opts.dilemmaPile ?? [],
    discard: opts.discard ?? [],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: planet(i), ships: [], awayTeam: [], underMission: [] })),
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const AWAY_TEAM = { zone: 'missionPile', missionIndex: 2, pile: 'awayTeam' } as const;
const play = (t: TableState, id: string): GameState => send(initialGameState(t), { type: 'move', id, to: AWAY_TEAM });
const model = (name: string): PlayModel => playModelOf(name)!;
const stages = (name: string, choices: number[] = []) =>
  playStagesOf(model(name), choices).map((s) => ({ step: recordStepName(s.lead), may: s.may }));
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
const sorted = (cards: CardInstance[]) => ids(cards).sort();

const AJUR = 'Ajur Temporal Thief';
const BORATUS = 'Boratus Temporal Thief';
const KIRA = 'Kira Nerys Rescuer';

describe('the "when you play" clauses of #2911', () => {
  it.each([
    [
      AJUR,
      'When you play this personnel, you may search your dilemma pile for a dilemma that costs 3 or more and set it aside. Shuffle and replace your dilemma pile and place that dilemma on top of your dilemma pile.',
    ],
    [
      BORATUS,
      'When you play this personnel, you may search your dilemma pile for a dilemma that costs 3 or less and set it aside. Shuffle and replace your dilemma pile and place that dilemma on top of your dilemma pile.',
    ],
    [
      KIRA,
      'When you play this personnel, you may choose one: take up to two of your [Baj] personnel from your discard pile into hand; or place the bottom two cards of your deck in your discard pile.',
    ],
  ])('%s quotes its clause in a play ability', (title, clause) => {
    expect(cardDefinitionOf(title)?.abilities.some((a) => a.clause === clause && a.model?.concern === 'play')).toBe(true);
  });

  describe('the fixed cost bounds of the search', () => {
    const pile = [dilemma('c1', 1), dilemma('c3', 3), dilemma('c5', 5), dilemma('c0', 0)];
    const t = table([], { dilemmaPile: pile });

    it('"3 or more" takes the dilemmas of cost 3 and up, "3 or less" those of cost 3 and down', () => {
      expect(ids(searchDilemmaCandidates(t, { kind: 'searchDilemmaPile', costAtLeast: 3 }, []))).toEqual(['c3', 'c5']);
      expect(ids(searchDilemmaCandidates(t, { kind: 'searchDilemmaPile', costAtMost: 3 }, []))).toEqual(['c1', 'c3', 'c0']);
      expect(ids(searchDilemmaCandidates(t, { kind: 'searchDilemmaPile' }, []))).toEqual(['c1', 'c3', 'c5', 'c0']);
    });
  });

  describe(AJUR, () => {
    const ajur = () => personnel('p', AJUR, { icons: '[Cmd][Fut]' });
    const played = (dilemmaPile: CardInstance[]) => play(table([ajur()], { dilemmaPile }), 'p');

    it('a "may" search', () => {
      expect(stages(AJUR)).toEqual([{ step: 'searchDilemmas', may: true }]);
    });

    it('places the picked dilemma of cost 3 or more on top of the shuffled pile, and refuses a cheaper one', () => {
      const pile = [dilemma('c1', 1), dilemma('c2', 2), dilemma('c4', 4), dilemma('c3', 3)];
      const game = played(pile);
      expect(pendingPlayEffectOf(game)?.stage.lead.kind).toBe('searchDilemmaPile');
      expect(panelOf(game)).toMatchObject({ step: 'searchDilemmaPile', choosable: ['c4', 'c3'] });
      expect(send(game, { type: 'effectStep', ids: ['c2'] })).toBe(game);
      const searched = send(game, { type: 'effectStep', ids: ['c4'] });
      expect(searched.table.dilemmaPile[0].id).toBe('c4');
      expect(sorted(searched.table.dilemmaPile)).toEqual(sorted(pile));
      expect(pendingPlayEffectOf(searched)).toBeNull();
    });

    it('a declined "may" moves nothing', () => {
      const pile = [dilemma('c1', 1), dilemma('c4', 4)];
      const skipped = send(played(pile), { type: 'effectSkip' });
      expect(pendingPlayEffectOf(skipped)).toBeNull();
      expect(ids(skipped.table.dilemmaPile)).toEqual(['c1', 'c4']);
    });

    it('with no dilemma of cost 3 or more, takes no pick and still shuffles the pile', () => {
      const pile = [dilemma('c1', 1), dilemma('c2', 2)];
      const game = played(pile);
      expect(panelOf(game)).toMatchObject({ step: 'searchDilemmaPile', choosable: [] });
      expect(send(game, { type: 'effectStep', ids: ['c1'] })).toBe(game);
      const searched = send(game, { type: 'effectStep', ids: [] });
      expect(pendingPlayEffectOf(searched)).toBeNull();
      expect(sorted(searched.table.dilemmaPile)).toEqual(['c1', 'c2']);
    });
  });

  describe(BORATUS, () => {
    const played = (dilemmaPile: CardInstance[]) => play(table([personnel('p', BORATUS, { icons: '[Cmd][Fut]' })], { dilemmaPile }), 'p');

    it('places the picked dilemma of cost 3 or less on top, and refuses a costlier one', () => {
      const pile = [dilemma('c5', 5), dilemma('c4', 4), dilemma('c3', 3)];
      const game = played(pile);
      expect(stages(BORATUS)).toEqual([{ step: 'searchDilemmas', may: true }]);
      expect(send(game, { type: 'effectStep', ids: ['c4'] })).toBe(game);
      const searched = send(game, { type: 'effectStep', ids: ['c3'] });
      expect(searched.table.dilemmaPile[0].id).toBe('c3');
      expect(sorted(searched.table.dilemmaPile)).toEqual(sorted(pile));
    });
  });

  describe('the bottom of the draw deck, discarded', () => {
    it('takes the bottom cards in the deck order, as many as the deck holds, with no pick', () => {
      const t = table([], { drawDeck: deck(5) });
      expect(ids(discardedCardsOf(t, { kind: 'drawDeckBottom', count: 2 }, []))).toEqual(['d3', 'd4']);
      expect(ids(discardedCardsOf(table([], { drawDeck: deck(1) }), { kind: 'drawDeckBottom', count: 2 }, []))).toEqual(['d0']);
      expect(isAutomaticInstruction({ kind: 'discard', of: { kind: 'drawDeckBottom', count: 2 } })).toBe(true);
    });
  });

  describe(KIRA, () => {
    const kira = () => personnel('p', KIRA, { affiliation: 'bajoran', icons: '[Cmd][DS9]' });
    const baj1 = personnel('b1', 'Invented Militia', { affiliation: 'bajoran' });
    const baj2 = personnel('b2', 'Invented Vedek', { affiliation: 'bajoran' });
    const baj3 = personnel('b3', 'Invented Farmer', { affiliation: 'bajoran' });
    const fed = personnel('f1', 'Invented Ensign', { affiliation: 'federation' });
    const EVENT = card('ev', { type: 'event', name: 'invented event', originalName: 'Invented Event' });
    const played = (opts: { discard?: CardInstance[]; drawDeck?: CardInstance[] } = {}) => play(table([kira()], opts), 'p');

    it('a "may" choice, then the stage of the option picked', () => {
      expect(stages(KIRA)).toEqual([{ step: 'option', may: true }]);
      expect(stages(KIRA, [0])).toEqual([
        { step: 'option', may: true },
        { step: 'fromDiscard', may: false },
      ]);
      expect(stages(KIRA, [1])).toEqual([
        { step: 'option', may: true },
        { step: 'discard', may: false },
      ]);
    });

    it('a declined "may" moves nothing', () => {
      const game = played({ discard: [baj1, fed] });
      const skipped = send(game, { type: 'effectSkip' });
      expect(pendingPlayEffectOf(skipped)).toBeNull();
      expect(ids(skipped.table.discard)).toEqual(['b1', 'f1']);
      expect(ids(skipped.table.drawDeck)).toEqual(ids(game.table.drawDeck));
    });

    it('takes up to two [Baj] personnel from the discard pile into hand, and refuses another card', () => {
      const chose = send(played({ discard: [baj1, fed, EVENT, baj2, baj3] }), { type: 'effectStep', option: 0 });
      expect(send(chose, { type: 'effectStep', ids: ['f1'] })).toBe(chose);
      expect(send(chose, { type: 'effectStep', ids: ['b1', 'b2', 'b3'] })).toBe(chose);
      const took = send(chose, { type: 'effectStep', ids: ['b1', 'b3'] });
      expect(sorted(took.table.hand)).toEqual(['b1', 'b3']);
      expect(ids(took.table.discard)).toEqual(['f1', 'ev', 'b2']);
      expect(pendingPlayEffectOf(took)).toBeNull();
    });

    it('with no [Baj] personnel in the discard pile, takes none', () => {
      const chose = send(played({ discard: [fed] }), { type: 'effectStep', option: 0 });
      const took = send(chose, { type: 'effectStep', ids: [] });
      expect(pendingPlayEffectOf(took)).toBeNull();
      expect(took.table.hand).toEqual([]);
      expect(ids(took.table.discard)).toEqual(['f1']);
    });

    it('or places the bottom two cards of the deck in the discard pile', () => {
      const chose = send(played({ drawDeck: deck(5) }), { type: 'effectStep', option: 1 });
      expect(panelOf(chose)).toMatchObject({ step: 'orderCost', task: 'Discard the bottom 2 cards of your deck', noPick: true });
      const discarded = send(chose, { type: 'effectStep' });
      expect(ids(discarded.table.drawDeck)).toEqual(['d0', 'd1', 'd2']);
      expect(sorted(discarded.table.discard)).toEqual(['d3', 'd4']);
      expect(pendingPlayEffectOf(discarded)).toBeNull();
    });
  });
});
