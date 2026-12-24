import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { pendingDiscountsOf, turnCounters, turnPlaysOf } from '../../../app/decks/practice/game/record/facts';
import { isEffectStepRecord } from '../../../app/decks/practice/game/record/entries';
import { pendingDiscountText } from '../../../lib/costModels/registry';
import type { PendingDiscount } from '../../../lib/costModels/model';
import { costFactsOf } from '../../../app/decks/practice/costFacts';
import { moveCharge } from '../../../lib/playCost';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { playModelOf, PlayModel, playStagesOf } from '../../../lib/playModels';
import { cardDefinitionOf } from '../../../lib/cards';
import { renderHook } from '@testing-library/react';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #2912 (3c-1 of #2812, part of #2762): the "when you play" effects of the shipped decks that needed a concept the
// engine lacked: a play from the discard pile as if in hand, and a dilemma beneath a mission returned to the dilemma pile. The titles and their texts are real; every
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

function table(
  hand: CardInstance[],
  opts: { underMission?: CardInstance[][]; dilemmaPile?: CardInstance[]; discard?: CardInstance[] } = {},
): TableState {
  return {
    ...initialTableState,
    hand,
    drawDeck: deck(4),
    dilemmaPile: opts.dilemmaPile ?? [],
    discard: opts.discard ?? [],
    segment: 'playAndDraw',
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
const KORTAR = 'Kortar Slayer of Gods';
const SISKO = 'Benjamin Sisko Master Chef';

describe('the "when you play" clauses of #2912', () => {
  it.each([
    [
      SAREK,
      'When you play this personnel, each player takes a Consume or Persistent dilemma he or she owns from beneath a mission and returns it to his or her dilemma pile.',
    ],
    [KORTAR, 'When you play this personnel, you may play up to two Klingon personnel from your discard pile as if they were in your hand.'],
    [SISKO, 'When you play this personnel, you may play an Artifact from your discard pile as if it were in your hand.'],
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

  describe(KORTAR, () => {
    const klingon = (id: string, row: Record<string, unknown> = {}) =>
      personnel(id, `Invented ${id}`, { species: 'Klingon', affiliation: 'klingon', ...row });
    const removed = { ...klingon('gone'), removedFromGame: true };
    // `fed` is Klingon by species with another affiliation; `rom` is of the affiliation and another species.
    const discard = [
      klingon('k1', { cost: '3' }),
      klingon('fed', { affiliation: 'federation' }),
      personnel('rom', 'Invented rom', { species: 'Romulan', affiliation: 'klingon' }),
      klingon('k3', { cost: '1' }),
      card('klship', { type: 'ship', name: 'invented klship', originalName: 'Invented klship' }),
      removed,
    ];
    const played = (cards = discard, hand: CardInstance[] = []) =>
      play(table([personnel('p', KORTAR, { species: 'Klingon', affiliation: 'klingon' }), ...hand], { discard: cards }), 'p');
    const opened = (game = played()) => send(game, { type: 'effectStep' });
    const team = (id: string): GameAction => ({ type: 'move', id, to: AWAY_TEAM });
    const waiting = (game: GameState) => pendingDiscountsOf(game.log, game.table.turn);
    const spent = (game: GameState) => turnCounters(game.log, game.table.turn).spent;

    it('is a "may" that opens up to two plays of the Klingon personnel of the discard pile, and moves no card', () => {
      expect(stages(KORTAR)).toEqual([{ step: 'playAsIfInHand', may: true }]);
      const game = played();
      expect(panelOf(game)).toMatchObject({ step: 'orderCost', action: 'Play', count: 0, noPick: true });
      const after = opened(game);
      expect(ids(after.table.discard)).toEqual(ids(discard));
      expect(pendingPlayEffectOf(after)).toBeNull();
      expect(waiting(after).map(pendingDiscountText)).toEqual([
        `${KORTAR}: play up to 2 Klingon personnel from your discard pile as if in hand`,
      ]);
      expect(logEntryText(after.log.at(-1)!)).toContain(
        'may play up to 2 Klingon personnel from the discard pile as if in hand: Invented k1, Invented fed and Invented k3',
      );
      expect(isEffectStepRecord({ step: 'playAsIfInHand', cards: ['a'], ids: [], upTo: 2, testText: 'x' })).toBe(false);
    });

    it('charges each of the two plays as from the hand, and a third move out of the discard pile is no play', () => {
      let game = opened();
      const before = spent(game);
      game = send(game, team('k1'));
      expect(spent(game)).toBe(before + 3);
      expect(waiting(game)[0].fromDiscardPile).toEqual({ left: 1 });
      expect(game.table.missions[2].awayTeam.map((c) => c.id)).toEqual(['p', 'k1']);
      expect(turnPlaysOf(game.log, game.table.turn)).toHaveLength(2);
      game = send(game, team('fed'));
      expect(spent(game)).toBe(before + 5);
      expect(waiting(game)).toEqual([]);
      expect(spent(send(game, team('k3')))).toBe(before + 5);
    });

    it('a card the text does not take, and one removed from the game, are no play', () => {
      const game = opened();
      expect(spent(send(game, team('rom')))).toBe(spent(game));
      expect(spent(send(game, team('gone')))).toBe(spent(game));
      expect(waiting(send(game, team('rom')))[0].fromDiscardPile).toEqual({ left: 2 });
    });

    it('two plays of one batch use both, and an undo gives them back', () => {
      const game = opened();
      const both = send(game, { type: 'batch', actions: [team('k1'), team('k3')] } as GameAction);
      expect(spent(both)).toBe(spent(game) + 4);
      expect(waiting(both)).toEqual([]);
      expect(waiting(send(both, { type: 'undo' }))[0].fromDiscardPile).toEqual({ left: 2 });
    });

    it('a skip opens no play, a dismiss ends them, and the next turn has none', () => {
      expect(waiting(send(played(), { type: 'effectSkip' }))).toEqual([]);
      const game = opened();
      expect(waiting(send(game, { type: 'dismissDiscount', target: waiting(game)[0].origin }))).toEqual([]);
      expect(pendingDiscountsOf(game.log, game.table.turn + 1)).toEqual([]);
    });

    it('a Kortar in the discard pile runs his own "when you play" when he is played so', () => {
      const second = opened(played([personnel('p2', KORTAR, { species: 'Klingon', cost: '2' }), klingon('k1')]));
      expect(pendingPlayEffectOf(send(second, team('p2')))?.name).toBe(KORTAR);
    });

    it('with no Klingon personnel in the discard pile, says so and opens nothing', () => {
      const game = played([discard[2]]);
      expect(panelOf(game)).toMatchObject({ task: 'Your discard pile has no Klingon personnel to play', action: 'Done' });
      expect(waiting(opened(game))).toEqual([]);
    });
  });

  describe(SISKO, () => {
    const artifact = card('art', { type: 'equipment', name: 'invented relic', originalName: 'Invented Relic', keywords: 'Artifact.' });
    const eventArtifact = card('evt', {
      type: 'event',
      name: 'invented flute',
      originalName: 'Invented Flute',
      keywords: 'Artifact.',
      gametext: 'Plays in your core.',
      cost: '3',
    });
    const plain = card('tool', { type: 'equipment', name: 'invented tool', originalName: 'Invented Tool' });
    const opened = () =>
      send(play(table([personnel('p', SISKO)], { discard: [artifact, plain, eventArtifact] }), 'p'), { type: 'effectStep' });
    const spent = (game: GameState) => turnCounters(game.log, game.table.turn).spent;

    it('opens one play of an Artifact of any type, an event to the core included', () => {
      expect(stages(SISKO)).toEqual([{ step: 'playAsIfInHand', may: true }]);
      const game = opened();
      expect(spent(send(game, { type: 'move', id: 'tool', to: AWAY_TEAM }))).toBe(spent(game));
      const flute = send(game, { type: 'move', id: 'evt', to: 'core' });
      expect(ids(flute.table.core)).toEqual(['evt']);
      expect(spent(flute)).toBe(spent(game) + 3);
      // One only: the other Artifact is no play now.
      expect(spent(send(flute, { type: 'move', id: 'art', to: AWAY_TEAM }))).toBe(spent(flute));
    });
  });

  it('the play takes a pending discount of the hand too, and names both (#1656)', () => {
    const waiting: PendingDiscount[] = [
      { title: 'Invented Discount', label: 'next personnel', amount: 2, origin: { entry: 3 }, applies: () => true },
      {
        title: KORTAR,
        label: 'as if in hand',
        amount: 0,
        origin: { entry: 1 },
        applies: (p) => p.id === 'k1',
        fromDiscardPile: { left: 1 },
      },
    ];
    const facts = costFactsOf(table([]), waiting, []);
    const row = { type: 'personnel', cost: '3', originalName: 'Invented k1', name: 'invented k1' };
    expect(moveCharge('playAndDraw', 'discard', 'awayTeam', row, facts, 'k1')).toMatchObject({
      cost: 1,
      source: { title: 'Invented Discount', discount: { entry: 3 }, asIfInHand: { entry: 1 } },
    });
    expect(moveCharge('playAndDraw', 'discard', 'awayTeam', row, facts, 'k2')).toBeNull();
    // The permission takes nothing off a play from the hand, and is not used by one.
    expect(moveCharge('playAndDraw', 'hand', 'awayTeam', row, { ...facts, pending: [waiting[1]] }, 'k1')).toEqual({
      kind: 'play',
      cost: 3,
    });
  });
});
