// Issue #3068 (19c-1 of #2833): orders and a permission that begin a combat or an engagement. "You cannot begin combat
// at a headquarters mission." "You cannot begin an engagement at a headquarters mission." "When combat ends, all your
// personnel who were involved are stopped." (Other Important Rules › Combat and Engagements, pp. 13–14.) Combat is
// played by hand: the player enters the opponent's total (#2648). The cards under test are their real rows of the card
// data; every other card is invented.
import { renderHook } from '@testing-library/react';
import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { engagementShipsOf } from '../../../app/decks/practice/game/combat';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
import { orderModelOf } from '../../../lib/orderModels';
import { cardDefinitionOf } from '../../../lib/cards';
import { engagesAtHeadquartersOf } from '../../../lib/modifiers';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const real = (id: string, name: string, extra: Partial<CardInstance> = {}): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up', ...extra };
};
const person = (id: string, affiliation: string, icons: string): CardInstance =>
  card(id, {
    type: 'personnel',
    name: `invented ${id}`,
    originalName: `Invented ${id}`,
    affiliation,
    icons,
    skills: 'Security',
    cost: '2',
    integrity: '5',
    cunning: '5',
    strength: '5',
  });
const ship = (id: string, affiliation: string, staff: string, crew: CardInstance[]): CardInstance =>
  card(
    id,
    {
      type: 'ship',
      name: `invented ship ${id}`,
      originalName: `Invented Ship ${id}`,
      affiliation,
      staff,
      range: '7',
      weapons: '8',
      shields: '7',
    },
    { crew },
  );
const mission = (id: string, missiontype: string) =>
  card(id, { type: 'mission', name: `invented mission ${id}`, originalName: `Invented Mission ${id}`, missiontype, quadrant: 'a' });
// A staffed [Fed] ship of its own [Cmd] and [Stf] personnel.
const fedShip = (id: string) =>
  ship(id, 'federation', '[Cmd][Stf]', [person(`${id}c`, 'federation', '[Cmd]'), person(`${id}s`, 'federation', '[Stf]')]);

// Mission 0 `m0` (a space mission by default), 1 a headquarters, 2 a space mission; the ships and away teams of each.
function table(opts: { m0?: CardInstance; ships?: CardInstance[][]; awayTeams?: CardInstance[][]; core?: CardInstance[] }): TableState {
  const missions = [opts.m0 ?? mission('m0', 's'), mission('hq', 'h'), mission('m2', 's')];
  return {
    ...initialTableState,
    segment: 'orders',
    core: opts.core ?? [],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: missions[i] ?? null,
      ships: opts.ships?.[i] ?? [],
      awayTeam: opts.awayTeams?.[i] ?? [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const next: GameAction = { type: 'effectStep' };
const result = (opponentTotal: number): GameAction => ({ type: 'effectStep', opponentTotal });
const offered = (t: TableState, id: string) => availableOrdersOf(initialGameState(t)).some((o) => o.instance.id === id);
const quotes = (title: string, clause: string) => cardDefinitionOf(title)?.abilities.some((a) => a.clause === clause);
const finish = (s: GameState): GameState => {
  let done = s;
  for (let i = 0; i < 10 && done.table.effect; i++) done = run(done, next);
  return done;
};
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
  ).result.current;
type BeginPanel = { task: string; options: { text: string }[] };

describe('Metreon Cloud Engage Enemy Ship (#3068)', () => {
  const NAME = 'Metreon Cloud Engage Enemy Ship';
  const TEXT = 'Begin an engagement at this mission. The winner scores 5 points. Any player may execute this order during their turn.';
  const metreon = () => real('mc', NAME);

  it('quotes its order, an engagement at this mission with a score of 5 on a win', () => {
    expect(quotes(NAME, `Order - ${TEXT}`)).toBe(true);
    expect(orderModelOf(NAME, 0)?.steps).toEqual([
      {
        kind: 'combat',
        involving: { testText: 'ship', test: [{ types: ['ship'] }], count: 1 },
        source: 'atMission',
        ifWin: [{ kind: 'score', points: 5 }],
        engagement: {},
      },
    ]);
  });

  it('is offered only while a staffed ship of the player is at this mission', () => {
    expect(offered(table({ m0: metreon(), ships: [[fedShip('a')]] }), 'mc')).toBe(true);
    // A staffed ship at another mission does not begin an engagement at this one.
    expect(offered(table({ m0: metreon(), ships: [[], [], [fedShip('b')]] }), 'mc')).toBe(false);
    expect(offered(table({ m0: metreon(), ships: [[ship('u', 'federation', '[Cmd][Stf]', [])]] }), 'mc')).toBe(false);
  });

  it('offers the ships at this mission alone, and scores 5 on a win', () => {
    const t = table({ m0: metreon(), ships: [[fedShip('a')], [], [fedShip('b')]] });
    const used = run(initialGameState(t), { type: 'useOrder', id: 'mc', order: 0 });
    const panel = panelOf(used).orderStep as unknown as BeginPanel;
    expect(panel.task).toContain('at this mission');
    expect(panel.options.map((o) => o.text)).toEqual([expect.stringContaining('Invented Ship a')]);
    // The ship at mission 2 is refused.
    expect(run(used, { type: 'effectStep', missionIndex: 2, shipId: 'b' }).table).toBe(used.table);
    const begun = run(used, { type: 'effectStep', missionIndex: 0, shipId: 'a' });
    const won = finish(run(begun, result(5)));
    expect(won.table.score).toBe(t.score + 5);
    expect(won.table.missions[0].ships[0].stopped).toBe(true);
  });

  it('scores nothing on a loss or a tie', () => {
    const t = table({ m0: metreon(), ships: [[fedShip('a')]] });
    for (const opponent of [8, 12]) {
      const used = run(initialGameState(t), { type: 'useOrder', id: 'mc', order: 0 }, { type: 'effectStep', missionIndex: 0, shipId: 'a' });
      expect(finish(run(used, result(opponent))).table.score).toBe(t.score);
    }
  });
});

describe("Queen's Borg Cube (#3068)", () => {
  const NAME = "Queen's Borg Cube";
  const CLAUSE = 'You may use a card which begins an engagement to begin one involving this ship even if it is at a headquarters mission.';
  const drones = (p: string) => ['1', '2', '3', '4', '5'].map((n) => person(`${p}${n}`, 'borg', '[Stf]'));
  const cube = () => real('qbc', NAME, { crew: drones('d') });
  const other = () => ship('ob', 'borg', '[Stf]', [person('od', 'borg', '[Stf]')]);
  const will = () => real('wotc', 'The Will of the Collective');

  it('quotes its permission, a row of the ship itself', () => {
    expect(quotes(NAME, CLAUSE)).toBe(true);
    expect(engagesAtHeadquartersOf(cube().card)).toBe(true);
    expect(engagesAtHeadquartersOf(other().card)).toBe(false);
  });

  it('keeps this ship, and no other, among the engagement ships at a headquarters mission', () => {
    const t = table({ ships: [[], [cube(), other()]] });
    const step = { involving: { testText: '[Bor] personnel', test: [{ types: ['personnel'], affiliations: ['borg'] }], count: 1 } };
    expect(engagementShipsOf(t, step).map((g) => [g.missionIndex, g.shipId])).toEqual([[1, 'qbc']]);
  });

  it('begins the engagement of The Will of the Collective at the headquarters mission', () => {
    const t = table({ ships: [[], [cube()]], core: [will()] });
    expect(offered(t, 'wotc')).toBe(true);
    // Another Borg ship at the headquarters does not offer the order.
    expect(offered(table({ ships: [[], [other()]], core: [will()] }), 'wotc')).toBe(false);
    const chosen = run(initialGameState(t), { type: 'useOrder', id: 'wotc', order: 0 }, { type: 'effectStep', option: 1 });
    const begun = run(chosen, { type: 'effectStep', missionIndex: 1, shipId: 'qbc' });
    expect(begun.table).not.toBe(chosen.table);
    const done = finish(run(begun, result(1)));
    expect(done.table.missions[1].ships[0].stopped).toBe(true);
  });
});

describe("Limara'Son Fierce Soldier (#3068)", () => {
  const NAME = "Limara'Son Fierce Soldier";
  const TEXT =
    "Begin combat involving this personnel. If you win, randomly kill an opponent's personnel involved. Place this personnel in his owner's discard pile after combat.";
  const limara = () => real('ls', NAME);
  const dom = (id: string) => person(id, 'dominion', '[Stf]');

  it('quotes its order: combat involving him, the kill by hand, then the place in the discard pile', () => {
    expect(quotes(NAME, `Order - ${TEXT}`)).toBe(true);
    expect(orderModelOf(NAME, 0)?.steps).toEqual([
      {
        kind: 'combat',
        involving: { testText: 'personnel', test: [{ types: ['personnel'] }], count: 1 },
        source: 'involved',
        ifWin: [],
        ifWinByHand: "randomly kill an opponent's personnel involved",
      },
      { kind: 'place', of: { kind: 'selected', of: { kind: 'thisCard' }, text: 'this personnel' }, to: { kind: 'discardPile' } },
    ]);
  });

  it('is offered only at a mission that is no headquarters', () => {
    expect(offered(table({ awayTeams: [[limara(), dom('d1')]] }), 'ls')).toBe(true);
    expect(offered(table({ awayTeams: [[], [limara(), dom('d1')]] }), 'ls')).toBe(false);
  });

  it('offers only the group he is in', () => {
    const t = table({ awayTeams: [[dom('d1')], [], [limara(), dom('d2')]] });
    const used = run(initialGameState(t), { type: 'useOrder', id: 'ls', order: 0 });
    const panel = panelOf(used).orderStep as unknown as BeginPanel;
    expect(panel.task).toContain('involving this personnel');
    expect(panel.options).toHaveLength(1);
    expect(run(used, { type: 'effectStep', missionIndex: 0 }).table).toBe(used.table);
    expect(run(used, { type: 'effectStep', missionIndex: 2 }).table).not.toBe(used.table);
  });

  it.each([
    ['a win', 1],
    ['a loss', 20],
    ['a tie', 13],
  ])('places him in the discard pile after the combat ends, on %s', (_what, opponent) => {
    const t = table({ awayTeams: [[limara(), dom('d1')]] });
    const begun = run(initialGameState(t), { type: 'useOrder', id: 'ls', order: 0 }, { type: 'effectStep', missionIndex: 0 });
    const done = finish(run(begun, result(opponent)));
    expect(done.table.effect).toBeUndefined();
    expect(done.table.discard.map((c) => c.id)).toEqual(['ls']);
    // The other involved personnel is stopped at the end, and stays.
    expect(done.table.missions[0].awayTeam.map((c) => [c.id, c.stopped])).toEqual([['d1', true]]);
  });
});
