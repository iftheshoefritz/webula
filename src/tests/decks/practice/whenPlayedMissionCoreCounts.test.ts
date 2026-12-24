import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { playModelOf, PlayModel, playStagesOf } from '../../../lib/playModels';
import { cardDefinitionOf } from '../../../lib/cards';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { renderHook } from '@testing-library/react';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #2875 (part of #2787, #2761): "When you play this personnel" clauses of the shipped decks that count the
// player's missions or read a card of the core. The titles and their texts are real; every other card is invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, cost: '2', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const personnel = (id: string, name: string, row: Record<string, unknown> = {}) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, affiliation: 'non-aligned', ...row });
const deckCard = (id: string, name: string, row: Record<string, unknown>) =>
  card(id, { name: name.toLowerCase(), originalName: name, ...row }, { face: 'down' });
// Slot 4 is the headquarters; the others are planets that require `requirements`.
const mission = (i: number, requirements: string) =>
  card(`m${i}`, {
    type: 'mission',
    name: `mission ${i}`,
    originalName: `Mission ${i}`,
    missiontype: i === 4 ? 'h' : 'p',
    skills: i === 4 ? '' : requirements,
  });

function table(hand: CardInstance[], extra: Partial<TableState> = {}, requirements: string[] = []): TableState {
  return {
    ...initialTableState,
    hand,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: mission(i, requirements[i] ?? 'Diplomacy + Integrity>30'),
      ships: [],
      awayTeam: [],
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
const status = (game: GameState) => pendingPlayEffectOf(game)?.condition?.status;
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

describe('the "when you play" counts of missions and of the core of #2875', () => {
  it.each([
    [
      'Crom Open-minded',
      'When you play this personnel, if you command four missions that require Strength, you may download up to three [Dom] personnel of different species.',
    ],
    [
      'Drapanas Outbreak Historian',
      'When you play this personnel, you may draw a card for each incomplete non-headquarters mission you command, then discard two cards from hand for each completed mission you command.',
    ],
    [
      "B'Etor Ambitious Renegade",
      'When you play this personnel, reveal cards from the top of your deck equal to the cost of an event in your core. Take each Treachery personnel revealed into your hand. Replace the remaining cards in the same order.',
    ],
  ])('%s quotes its clause in a play ability', (title, clause) => {
    expect(cardDefinitionOf(title)?.abilities.some((a) => a.clause === clause && a.model?.concern === 'play')).toBe(true);
    expect(model(title).condition?.kind ?? 'table').toBe('table');
  });

  describe('Crom Open-minded', () => {
    const CROM = personnel('crom', 'Crom Open-minded', { title: 'Crom', affiliation: 'dominion', species: 'breen' });
    const dom = (id: string, species: string) => deckCard(id, `Invented ${id}`, { type: 'personnel', affiliation: 'dominion', species });
    const DECK = [
      dom('v1', 'vorta'),
      dom('v2', 'vorta'),
      dom('j1', "jem'hadar"),
      dom('c1', 'changeling'),
      deckCard('k1', 'Invented Klingon', { type: 'personnel', affiliation: 'klingon', species: 'klingon' }),
    ];
    const STRENGTH = ['Strength + Security', 'Leadership or Strength>40', 'Strength + Honor', 'Strength + Navigation'];
    const played = (requirements = STRENGTH) => play(table([CROM], { drawDeck: DECK }, requirements), 'crom');

    it('downloads as a "may", and the shuffle runs with it', () => {
      expect(stages('Crom Open-minded')).toEqual([{ step: 'download', may: true, steps: 2 }]);
    });

    it('the condition counts the missions whose requirements name Strength', () => {
      expect(status(played())).toBe('met');
      expect(status(played(['Strength + Security', 'Strength', 'Strength', 'Diplomacy']))).toBe('notMet');
    });

    it('the panel lists the [Dom] personnel and refuses a second of one species', () => {
      const step = panelOf(played());
      expect(step).toMatchObject({ step: 'downloadCards', max: 3 });
      if (step?.step !== 'downloadCards') return;
      expect(ids(step.cards)).toEqual(['v1', 'v2', 'j1', 'c1']);
      const [v1, v2, j1] = step.cards;
      expect(step.allows?.([v1, j1])).toBe(true);
      expect(step.allows?.([v1, v2])).toBe(false);
    });

    it('downloads three of different species, and refuses two of one species', () => {
      const game = played();
      expect(send(game, { type: 'effectStep', ids: ['v1', 'v2'] }).table).toBe(game.table);
      const ran = send(game, { type: 'effectStep', ids: ['v1', 'j1', 'c1'] });
      expect(ids(ran.table.hand).sort()).toEqual(['c1', 'j1', 'v1']);
      expect(pendingPlayEffectOf(ran)).toBeNull();
    });
  });

  describe('Drapanas Outbreak Historian', () => {
    const DRAPANAS = personnel('dra', 'Drapanas Outbreak Historian', { title: 'Drapanas', affiliation: 'vidiian' });
    const DECK = ['a', 'b', 'c', 'd', 'e'].map((id) => deckCard(id, `Invented ${id}`, { type: 'event' }));
    // Slots 0 to 3 are planets, slot 4 the headquarters; `completed` marks the first slots completed.
    const played = (completed: number, hand: CardInstance[] = []) => {
      const t = table([DRAPANAS, ...hand], { drawDeck: DECK });
      t.missions = t.missions.map((m, i) => (i < completed ? { ...m, completed: true } : m));
      return play(t, 'dra');
    };

    it('draws as a "may", and the discard is a stage of its own after it', () => {
      expect(stages('Drapanas Outbreak Historian')).toEqual([
        { step: 'draw', may: true, steps: 1 },
        { step: 'discard', may: false, steps: 1 },
      ]);
    });

    it('draws one card for each incomplete non-headquarters mission, then discards two for each completed one', () => {
      const start = played(1);
      expect(panelOf(start)).toMatchObject({ step: 'draw', fixed: 3 });
      const drawn = send(start, { type: 'effectStep' });
      expect(ids(drawn.table.hand)).toEqual(['a', 'b', 'c']);
      const step = panelOf(drawn);
      expect(step).toMatchObject({ step: 'discardFromHand', count: 2 });
      expect(send(drawn, { type: 'effectStep', ids: ['a'] }).table).toBe(drawn.table);
      const ran = send(drawn, { type: 'effectStep', ids: ['a', 'c'] });
      expect(ids(ran.table.hand)).toEqual(['b']);
      expect(ids(ran.table.discard)).toEqual(['a', 'c']);
      expect(pendingPlayEffectOf(ran)).toBeNull();
    });

    it('with no completed mission, draws four and discards none', () => {
      const drawn = send(played(0), { type: 'effectStep' });
      expect(ids(drawn.table.hand)).toEqual(['a', 'b', 'c', 'd']);
      expect(panelOf(drawn)).toMatchObject({ step: 'discardFromHand', count: 0 });
      const ran = send(drawn, { type: 'effectStep', ids: [] });
      expect(ids(ran.table.hand)).toEqual(['a', 'b', 'c', 'd']);
      expect(pendingPlayEffectOf(ran)).toBeNull();
    });

    it('with fewer cards in hand than the count, discards the whole hand', () => {
      const drawn = send(played(2), { type: 'effectStep' });
      expect(ids(drawn.table.hand)).toEqual(['a', 'b']);
      expect(panelOf(drawn)).toMatchObject({ step: 'discardFromHand', count: 2 });
      const ran = send(drawn, { type: 'effectStep', ids: ['a', 'b'] });
      expect(ids(ran.table.hand)).toEqual([]);
    });

    it('a Skip draws nothing and discards nothing', () => {
      const held = personnel('h1', 'Invented Held Personnel');
      const skipped = send(played(1, [held]), { type: 'effectSkip' });
      expect(pendingPlayEffectOf(skipped)).toBeNull();
      expect(ids(skipped.table.hand)).toEqual(['h1']);
      expect(ids(skipped.table.discard)).toEqual([]);
    });
  });

  describe("B'Etor Ambitious Renegade", () => {
    const BETOR = personnel('betor', "B'Etor Ambitious Renegade", { title: "B'Etor", affiliation: 'klingon' });
    const treachery = (id: string) => deckCard(id, `Invented ${id}`, { type: 'personnel', skills: 'Security 2 Treachery' });
    const DECK = [
      deckCard('e1', 'Invented e1', { type: 'event' }),
      treachery('t1'),
      deckCard('p1', 'Invented p1', { type: 'personnel', skills: 'Honor' }),
      treachery('t2'),
      treachery('t3'),
    ];
    const coreEvent = (id: string, cost: string) => card(id, { type: 'event', name: id, originalName: `Invented ${id}`, cost });
    const CORE = [coreEvent('four', '4'), coreEvent('zero', '0'), card('eq', { type: 'equipment', name: 'eq', originalName: 'Eq' })];
    const played = (core = CORE, drawDeck = DECK) => play(table([BETOR], { core, drawDeck }), 'betor');
    const lastText = (game: GameState) => game.log.map(logEntryText).join('\n');

    it('is one stage, not a "may"', () => {
      expect(stages("B'Etor Ambitious Renegade")).toEqual([{ step: 'revealTop', may: false, steps: 1 }]);
    });

    it('the panel asks for one event of the core', () => {
      const step = panelOf(played());
      expect(step).toMatchObject({ step: 'orderCost', action: 'Reveal', count: 1 });
      if (step?.step === 'orderCost') expect(ids(step.cards)).toEqual(['four', 'zero']);
    });

    it('reveals as many cards as the cost, takes each Treachery personnel, and leaves the rest in order', () => {
      const ran = send(played(), { type: 'effectStep', ids: ['four'] });
      expect(ids(ran.table.hand)).toEqual(['t1', 't2']);
      expect(ids(ran.table.drawDeck)).toEqual(['e1', 'p1', 't3']);
      expect(pendingPlayEffectOf(ran)).toBeNull();
      expect(lastText(ran)).toContain(
        'revealed the top of the draw deck for the cost of Invented four: Invented e1, Invented t1, Invented p1 and Invented t2',
      );
      expect(lastText(ran)).toContain('took Invented t1 and Invented t2 into hand');
    });

    it('refuses no pick, two picks and a card that is no event of the core', () => {
      const game = played();
      for (const pick of [[], ['four', 'zero'], ['eq'], ['e1']])
        expect(send(game, { type: 'effectStep', ids: pick }).table).toBe(game.table);
    });

    it('reveals a short deck whole, and none for an event of cost 0', () => {
      const short = send(played(CORE, DECK.slice(0, 2)), { type: 'effectStep', ids: ['four'] });
      expect(ids(short.table.hand)).toEqual(['t1']);
      expect(ids(short.table.drawDeck)).toEqual(['e1']);
      const none = send(played(), { type: 'effectStep', ids: ['zero'] });
      expect(ids(none.table.drawDeck)).toEqual(ids(DECK));
      expect(lastText(none)).toContain('revealed no card for the cost of Invented zero');
    });

    it('with no event in the core, a confirm reveals nothing', () => {
      const game = played([]);
      expect(panelOf(game)).toMatchObject({ step: 'orderCost', action: 'Done', count: 0, noPick: true });
      const ran = send(game, { type: 'effectStep', ids: [] });
      expect(ids(ran.table.drawDeck)).toEqual(ids(DECK));
      expect(pendingPlayEffectOf(ran)).toBeNull();
      expect(lastText(ran)).toContain('revealed no card: no event in the core');
    });
  });
});
