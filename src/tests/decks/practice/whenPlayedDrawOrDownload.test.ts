import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { downloadTakes, playModelOf, PlayModel, playStagesOf } from '../../../lib/playModels';
import { instructionOf } from '../../../lib/effectSteps';
import { cardDefinitionOf } from '../../../lib/cards';

// Issue #2785 (part of #2761): eleven "When you play this personnel" clauses of the shipped decks, a draw or a
// download, some with a condition of what the player commands. The titles and their texts are real; every other
// card is invented.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, cost: '2', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const personnel = (id: string, name: string, row: Record<string, unknown> = {}) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, affiliation: 'non-aligned', ...row });
const deckCard = (id: string, name: string, type: string, row: Record<string, unknown> = {}) =>
  card(id, { type, name: name.toLowerCase(), originalName: name, ...row }, { face: 'down' });
const mission = (i: number, row: Record<string, unknown> = {}) =>
  card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: i === 4 ? 'h' : 'p', ...row });

const DECK = [
  deckCard('d1', 'Invented Interrupt', 'interrupt'),
  deckCard('d2', 'Invented Maneuver Event', 'event', { keywords: 'Maneuver.' }),
  deckCard('d3', 'Invented Pursuit Interrupt', 'interrupt', { keywords: 'Pursuit.' }),
  deckCard('d4', 'Invented Assault Event', 'event', { keywords: 'Assault.' }),
  deckCard('d5', 'Invented Ship', 'ship'),
  deckCard('motura', 'Motura Desperate Researcher', 'personnel', { title: 'Motura' }),
  deckCard('transporters', 'Temporal Transporters', 'event', { title: 'Temporal Transporters' }),
  deckCard('enterprise', 'U.S.S. Enterprise-A Olive Branch', 'ship', { title: 'U.S.S. Enterprise-A' }),
];

function table(hand: CardInstance[], missions: (i: number) => Partial<TableState['missions'][number]> = () => ({})): TableState {
  return {
    ...initialTableState,
    hand: [...hand, card('h1', { type: 'equipment', name: 'tricorder', originalName: 'Tricorder', cost: '1' })],
    drawDeck: DECK,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: mission(i),
      ships: [],
      awayTeam: [],
      underMission: [],
      ...missions(i),
    })),
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const AWAY_TEAM = { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } as const;
const play = (t: TableState, id: string): GameState => send(initialGameState(t), { type: 'move', id, to: AWAY_TEAM });
const model = (name: string): PlayModel => playModelOf(name)!;
const stages = (name: string) => playStagesOf(model(name)).map((s) => ({ step: recordStepName(s.lead), may: s.may }));
const passing = (name: string) => {
  const of = instructionOf(model(name).steps, 'download')?.of;
  return DECK.filter((c) => of?.kind === 'test' && downloadTakes(of, c.card)).map((c) => c.id);
};
const conditionOf = (game: GameState) => pendingPlayEffectOf(game)?.condition?.status;
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

describe('the "when you play" draws and downloads of #2785', () => {
  it.each([
    ['Li Nalas Legend of Bajor', 'When you play this personnel, you may draw a card.'],
    [
      'Nel Apgar Temperamental Researcher',
      'When you play this personnel, you may draw three cards, then place three cards from hand on the bottom of your deck in any order.',
    ],
    ['Simmons', 'When you play this personnel, you may draw three cards and discard two cards from hand.'],
    ['Heler', 'When you play this personnel, you may draw a card for each mission you command that requires Strength.'],
    ['Hophalin', 'When you play this personnel, if you command a completed mission, you may download a Maneuver or Pursuit card.'],
    [
      'Nadirum Grim Reaper',
      'When you play this personnel, if you command a completed mission, you may download an Assault or Maneuver event.',
    ],
    ['Dereth Justifying the Means', 'When you play this personnel, if you do not command a completed mission, you may download {Motura}.'],
    [
      'Jean-Luc Picard Battleship Captain',
      'When you play this personnel, if you command two [TNG] personnel who each have a cost of 4 or more, you may download a card.',
    ],
    [
      'Seven of Nine Undercover Operative',
      'When you play this personnel, if you command a Temporal ship, you may download {Temporal Transporters}.',
    ],
    [
      'Harcourt Fenton Mudd Swindler, Conman, Liar, Rogue',
      'When you play this personnel, if you command three Androids, you may download a ship.',
    ],
    [
      'Spock Statesman',
      'When you play this personnel, if each of your non-headquarters missions is a [Kli] mission, you may download {U.S.S. Enterprise-A}.',
    ],
  ])('%s quotes its clause in a play ability', (title, clause) => {
    expect(cardDefinitionOf(title)?.abilities.some((a) => a.clause === clause && a.model?.concern === 'play')).toBe(true);
    expect(model(title).condition?.kind ?? 'table').toBe('table');
  });

  it('Li Nalas draws one card, a "may"', () => {
    expect(stages('Li Nalas Legend of Bajor')).toEqual([{ step: 'draw', may: true }]);
  });

  describe.each([
    ['Nel Apgar Temperamental Researcher', 'bottom'],
    ['Simmons', 'discard'],
  ])('%s', (title, then) => {
    const PLAYED = personnel('p', title);
    const played = () => play(table([PLAYED]), 'p');

    it('draws three as a "may", then a stage of the hand that is no "may"', () => {
      expect(stages(title).map((s) => s.may)).toEqual([true, false]);
      expect(stages(title)[1].step).toBe(then);
    });

    it('a Skip of the draw skips the cards from hand too: nothing is drawn and nothing leaves the hand', () => {
      const skipped = send(played(), { type: 'effectSkip' });
      expect(pendingPlayEffectOf(skipped)).toBeNull();
      expect(skipped.table.effect?.plays?.[0].steps).toHaveLength(2);
      expect(skipped.table.effect?.plays?.[0].steps.every((s) => 'skipped' in s)).toBe(true);
      expect(ids(skipped.table.hand)).toEqual(['h1']);
      expect(ids(skipped.table.drawDeck)).toEqual(ids(DECK));
    });

    it('a draw of three leaves the hand stage pending', () => {
      const drew = send(played(), { type: 'effectStep' });
      expect(ids(drew.table.hand)).toEqual(['h1', 'd1', 'd2', 'd3']);
      expect(pendingPlayEffectOf(drew)?.stage.lead.kind).toBe(then === 'bottom' ? 'place' : 'discard');
    });
  });

  it('Heler draws a card for each mission that requires Strength, a "may"', () => {
    expect(stages('Heler')).toEqual([{ step: 'draw', may: true }]);
    const strength = (i: number) => ({ mission: mission(i, { skills: i < 2 ? 'Strength>30' : 'Diplomacy' }) });
    const drew = send(play(table([personnel('heler', 'Heler')], strength), 'heler'), { type: 'effectStep' });
    expect(ids(drew.table.hand)).toEqual(['h1', 'd1', 'd2']);
  });

  it('Hophalin and Nadirum download when the player commands a completed mission, and not before', () => {
    expect(passing('Hophalin')).toEqual(['d2', 'd3']);
    expect(passing('Nadirum Grim Reaper')).toEqual(['d2', 'd4']);
    const none = play(table([personnel('p', 'Hophalin')]), 'p');
    expect(conditionOf(none)).toBe('notMet');
    const completed = play(
      table([personnel('p', 'Nadirum Grim Reaper')], (i) => (i === 1 ? { completed: true } : {})),
      'p',
    );
    expect(conditionOf(completed)).toBe('met');
    expect(pendingPlayEffectOf(completed)?.condition?.text).toBe('you command a completed mission');
  });

  it('Dereth downloads Motura only while the player commands no completed mission', () => {
    expect(passing('Dereth Justifying the Means')).toEqual(['motura']);
    const p = personnel('p', 'Dereth Justifying the Means');
    expect(conditionOf(play(table([p]), 'p'))).toBe('met');
    expect(
      conditionOf(
        play(
          table([p], (i) => (i === 2 ? { completed: true } : {})),
          'p',
        ),
      ),
    ).toBe('notMet');
  });

  it('Picard counts himself and one other unstopped [TNG] personnel of printed cost 4 or more', () => {
    expect(passing('Jean-Luc Picard Battleship Captain')).toEqual(ids(DECK));
    const picard = personnel('p', 'Jean-Luc Picard Battleship Captain', { icons: '[Cmd][TNG][AU]', cost: '4', affiliation: 'federation' });
    const crew = (other: CardInstance) => (i: number) => (i === 0 ? { awayTeam: [other] } : {});
    const tng = (cost: string, extra: Partial<CardInstance> = {}) => ({
      ...personnel('o', 'Invented Officer', { icons: '[TNG]', cost, affiliation: 'federation' }),
      ...extra,
    });
    expect(conditionOf(play(table([picard]), 'p'))).toBe('notMet');
    expect(conditionOf(play(table([picard], crew(tng('3'))), 'p'))).toBe('notMet');
    expect(conditionOf(play(table([picard], crew(tng('4', { stopped: true }))), 'p'))).toBe('notMet');
    expect(conditionOf(play(table([picard], crew(tng('5'))), 'p'))).toBe('met');
  });

  it('Seven of Nine downloads Temporal Transporters while the player commands a Temporal ship', () => {
    expect(passing('Seven of Nine Undercover Operative')).toEqual(['transporters']);
    const seven = personnel('p', 'Seven of Nine Undercover Operative');
    const ship = (keywords: string) => (i: number) =>
      i === 0 ? { ships: [card('s', { type: 'ship', name: 'invented ship', originalName: 'Invented Ship', keywords })] } : {};
    expect(conditionOf(play(table([seven], ship('')), 'p'))).toBe('notMet');
    expect(conditionOf(play(table([seven], ship('Temporal.')), 'p'))).toBe('met');
  });

  it('Harcourt Fenton Mudd downloads a ship while the player commands three Androids', () => {
    expect(passing('Harcourt Fenton Mudd Swindler, Conman, Liar, Rogue')).toEqual(['d5', 'enterprise']);
    const mudd = personnel('p', 'Harcourt Fenton Mudd Swindler, Conman, Liar, Rogue', { species: 'Human' });
    const androids = (n: number) => (i: number) =>
      i === 0 ? { awayTeam: Array.from({ length: n }, (_, k) => personnel(`a${k}`, `Invented Android ${k}`, { species: 'Android' })) } : {};
    expect(conditionOf(play(table([mudd], androids(2)), 'p'))).toBe('notMet');
    expect(conditionOf(play(table([mudd], androids(3)), 'p'))).toBe('met');
  });

  it('Spock downloads U.S.S. Enterprise-A while each non-headquarters mission is a [Kli] mission', () => {
    expect(passing('Spock Statesman')).toEqual(['enterprise']);
    const spock = personnel('p', 'Spock Statesman');
    const klingon = (allBut?: number) => (i: number) => (i === 4 || i === allBut ? {} : { mission: mission(i, { affiliation: '[Kli]' }) });
    expect(conditionOf(play(table([spock], klingon()), 'p'))).toBe('met');
    expect(conditionOf(play(table([spock], klingon(3)), 'p'))).toBe('notMet');
  });
});
