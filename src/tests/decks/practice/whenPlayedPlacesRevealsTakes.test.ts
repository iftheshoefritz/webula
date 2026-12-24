import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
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

// Issue #2874 (part of #2787, #2761): three "When you play this personnel" clauses of the shipped decks, a place, a
// reveal and a take, each with a new count, pick or condition. The titles and their texts are real; every other card is
// invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, cost: '2', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const personnel = (id: string, name: string, row: Record<string, unknown> = {}) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, affiliation: 'non-aligned', ...row });
const deckCard = (id: string, name: string, type: string) =>
  card(id, { type, name: name.toLowerCase(), originalName: name }, { face: 'down' });
const mission = (i: number) =>
  card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: i === 4 ? 'h' : 'p' });

const DECK = [
  deckCard('d1', 'Invented Event', 'event'),
  deckCard('d2', 'Invented Interrupt', 'interrupt'),
  deckCard('d3', 'Invented Ship', 'ship'),
];
const DISCARD = [personnel('x1', 'Invented Discarded Personnel'), card('x2', { type: 'event', name: 'invented old event' })];

function table(hand: CardInstance[], extra: Partial<TableState> = {}, awayTeam: CardInstance[] = []): TableState {
  return {
    ...initialTableState,
    hand,
    drawDeck: DECK,
    discard: DISCARD,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: mission(i),
      ships: [],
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
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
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

describe('the "when you play" places, reveals and takes of #2874', () => {
  it.each([
    [
      'Vash Treasure Hunter',
      'When you play this personnel, you may place a card from your discard pile on the bottom of your deck, then draw a card (or, if {Jean-Luc Picard} is at this mission, draw two cards instead).',
    ],
    [
      'Rata Profiteer',
      'When you play this personnel, you may reveal the top card of your deck. If it is an event, you may draw two cards.',
    ],
    [
      'Nanu Ari',
      'When you play this personnel, if you have spent all your counters this turn, you may take a personnel from your discard pile into your hand.',
    ],
  ])('%s quotes its clause in a play ability', (title, clause) => {
    expect(cardDefinitionOf(title)?.abilities.some((a) => a.clause === clause && a.model?.concern === 'play')).toBe(true);
    expect(model(title).condition?.kind ?? 'table').toBe('table');
  });

  describe('Vash Treasure Hunter', () => {
    const VASH = personnel('vash', 'Vash Treasure Hunter', { title: 'Vash' });
    const PICARD = personnel('jlp', 'Jean-Luc Picard Invented Subtitle', { title: 'Jean-Luc Picard' });
    const played = (awayTeam: CardInstance[] = []) => play(table([VASH], {}, awayTeam), 'vash');

    it('places as a "may", and the draw runs in the same stage', () => {
      expect(stages('Vash Treasure Hunter')).toEqual([{ step: 'fromDiscard', may: true, steps: 2 }]);
    });

    it('places the picked card on the bottom of the deck, then draws one card', () => {
      const ran = send(played(), { type: 'effectStep', ids: ['x2'] });
      expect(ids(ran.table.hand)).toEqual(['d1']);
      expect(ids(ran.table.drawDeck)).toEqual(['d2', 'd3', 'x2']);
      expect(ids(ran.table.discard)).toEqual(['x1']);
      expect(pendingPlayEffectOf(ran)).toBeNull();
    });

    it('draws two when a Jean-Luc Picard of any subtitle is at this mission', () => {
      const ran = send(played([PICARD]), { type: 'effectStep', ids: ['x1'] });
      expect(ids(ran.table.hand)).toEqual(['d1', 'd2']);
      expect(ids(ran.table.drawDeck)).toEqual(['d3', 'x1']);
    });

    it('draws one when Jean-Luc Picard is at another mission', () => {
      const elsewhere = table([VASH]);
      elsewhere.missions[1] = { ...elsewhere.missions[1], awayTeam: [PICARD] };
      const ran = send(play(elsewhere, 'vash'), { type: 'effectStep', ids: ['x1'] });
      expect(ids(ran.table.hand)).toEqual(['d1']);
    });

    it('the panel asks for exactly one card of the discard pile', () => {
      const step = panelOf(played());
      expect(step).toMatchObject({
        step: 'orderCost',
        task: 'Take a card from your discard pile and place it on the bottom of your deck',
        action: 'Place',
        count: 1,
      });
      expect(step).not.toHaveProperty('upTo');
    });

    it('with an empty discard pile none is placed, and the draw still runs', () => {
      const game = play(table([VASH], { discard: [] }), 'vash');
      expect(panelOf(game)).toMatchObject({ step: 'orderCost', count: 0, upTo: true, cards: [] });
      const ran = send(game, { type: 'effectStep', ids: [] });
      expect(ids(ran.table.hand)).toEqual(['d1']);
      expect(pendingPlayEffectOf(ran)).toBeNull();
    });

    it('a pick must be exactly one card of the discard pile', () => {
      const game = played();
      expect(send(game, { type: 'effectStep', ids: [] }).table).toBe(game.table);
    });

    it('a Skip places nothing and draws nothing', () => {
      const skipped = send(played([PICARD]), { type: 'effectSkip' });
      expect(pendingPlayEffectOf(skipped)).toBeNull();
      expect(ids(skipped.table.hand)).toEqual([]);
      expect(ids(skipped.table.drawDeck)).toEqual(ids(DECK));
      expect(ids(skipped.table.discard)).toEqual(ids(DISCARD));
    });
  });

  describe('Rata Profiteer', () => {
    const RATA = personnel('rata', 'Rata Profiteer', { title: 'Rata', affiliation: 'ferengi' });
    const played = (drawDeck = DECK) => play(table([RATA], { drawDeck }), 'rata');

    it('reveals as a "may", and the draw runs with the reveal', () => {
      expect(stages('Rata Profiteer')).toEqual([{ step: 'revealTop', may: true, steps: 2 }]);
    });

    it('the panel confirms the reveal, and names no card before it', () => {
      expect(panelOf(played())).toMatchObject({
        step: 'orderCost',
        task: 'Reveal the top card of your deck',
        action: 'Reveal',
        noPick: true,
        cards: [],
      });
    });

    it('an event on top: the reveal leaves it there, and the draw takes it and the card under it', () => {
      const ran = send(played(), { type: 'effectStep' });
      expect(ids(ran.table.hand)).toEqual(['d1', 'd2']);
      expect(ids(ran.table.drawDeck)).toEqual(['d3']);
      expect(ran.table.effect?.plays?.[0].steps).toEqual([{ step: 'revealTop', cards: ['Invented Event'], drew: 2 }]);
      expect(pendingPlayEffectOf(ran)).toBeNull();
    });

    it('another card on top: revealed, returned to the top, and no card drawn', () => {
      const deck = [DECK[1], DECK[0], DECK[2]];
      const ran = send(played(deck), { type: 'effectStep' });
      expect(ids(ran.table.hand)).toEqual([]);
      expect(ids(ran.table.drawDeck)).toEqual(ids(deck));
      expect(ran.table.effect?.plays?.[0].steps).toEqual([{ step: 'revealTop', cards: ['Invented Interrupt'] }]);
    });

    it('an empty deck reveals nothing and draws nothing', () => {
      const ran = send(played([]), { type: 'effectStep' });
      expect(ids(ran.table.hand)).toEqual([]);
      expect(ran.table.effect?.plays?.[0].steps).toEqual([{ step: 'revealTop', cards: [] }]);
    });

    it('a Skip reveals nothing and draws nothing', () => {
      const skipped = send(played(), { type: 'effectSkip' });
      expect(pendingPlayEffectOf(skipped)).toBeNull();
      expect(ids(skipped.table.hand)).toEqual([]);
      expect(ids(skipped.table.drawDeck)).toEqual(ids(DECK));
    });
  });

  describe('Nanu Ari', () => {
    // The turn's limit is 7 counters, so a cost of 7 spends them all and a cost of 2 does not.
    const nanu = (cost: string) => personnel('nanu', 'Nanu Ari', { title: 'Nanu Ari', cost });
    const played = (cost = '7', discard = DISCARD) => play(table([nanu(cost)], { discard }), 'nanu');
    const status = (game: GameState) => pendingPlayEffectOf(game)?.condition?.status;

    it('takes as a "may", one stage', () => {
      expect(stages('Nanu Ari')).toEqual([{ step: 'fromDiscard', may: true, steps: 1 }]);
    });

    it('the condition counts the cost of this play and of the plays before it', () => {
      expect(status(played('7'))).toBe('met');
      expect(status(played('2'))).toBe('notMet');
      const earlier = personnel('e', 'Invented Earlier Personnel', { cost: '5' });
      const first = play(table([earlier, nanu('2')]), 'e');
      expect(status(send(first, { type: 'move', id: 'nanu', to: AWAY_TEAM }))).toBe('met');
    });

    it('the panel lists the personnel of the discard pile alone', () => {
      const step = panelOf(played());
      expect(step).toMatchObject({ step: 'orderCost', action: 'Take', count: 1 });
      if (step?.step === 'orderCost') expect(ids(step.cards)).toEqual(['x1']);
    });

    it('takes the personnel into hand, and refuses another card', () => {
      const game = played();
      expect(send(game, { type: 'effectStep', ids: ['x2'] }).table).toBe(game.table);
      const ran = send(game, { type: 'effectStep', ids: ['x1'] });
      expect(ids(ran.table.hand)).toEqual(['x1']);
      expect(ids(ran.table.discard)).toEqual(['x2']);
      expect(pendingPlayEffectOf(ran)).toBeNull();
    });

    it('a Skip takes none', () => {
      const skipped = send(played(), { type: 'effectSkip' });
      expect(pendingPlayEffectOf(skipped)).toBeNull();
      expect(ids(skipped.table.discard)).toEqual(ids(DISCARD));
    });
  });
});
