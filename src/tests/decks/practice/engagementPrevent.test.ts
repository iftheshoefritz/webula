import { renderHook } from '@testing-library/react';
import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { pendingOrderOf, pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { spansOf } from '../../../app/decks/practice/timing';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
import { CARD_DEFINITIONS } from '../../../lib/cards';

// Issue #3069: the prevents of an engagement at its begin (Malcolm Reed Damaged Security Officer, Rachel Garrett Restoring
// the Past) and Elim Garak Cold-Blooded Mastermind's response to a won one. "Sometimes a response action prevents another
// action before its effect takes place. When this happens, any costs of the prevented action remain paid." (Glossary ›
// actions › Response actions, p. 15) The engagement is BaH!'s (#2650); the ships, the missions, the dilemmas and the
// other personnel are invented.

const REED = 'Malcolm Reed Damaged Security Officer';
const RACHEL = 'Rachel Garrett Restoring the Past';
const GARAK = 'Elim Garak Cold-Blooded Mastermind';

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, icons: string, opts: { title?: string; affiliation?: string; stopped?: boolean } = {}): CardInstance =>
  card(
    id,
    {
      type: 'personnel',
      name: (opts.title ?? `invented ${id}`).toLowerCase(),
      originalName: opts.title ?? `Invented ${id}`,
      affiliation: opts.affiliation ?? 'klingon',
      icons,
      skills: 'Officer',
      integrity: '5',
      cunning: '5',
      strength: '5',
    },
    opts.stopped ? { stopped: true } : {},
  );
const ship = (id: string, crew: CardInstance[], icons = ''): CardInstance =>
  card(
    id,
    {
      type: 'ship',
      name: `invented ship ${id}`,
      originalName: `Invented Ship ${id}`,
      affiliation: 'klingon',
      icons,
      staff: '[Cmd][Stf]',
      range: '7',
      weapons: '8',
      shields: '7',
    },
    { crew },
  );
const mission = (id: string, name: string, missiontype: string, region = '') =>
  card(id, {
    type: 'mission',
    name: name.toLowerCase(),
    originalName: name,
    missiontype,
    quadrant: 'a',
    keywords: region ? `Region: ${region}.` : '',
  });
const BAH = card('bah', {
  type: 'event',
  name: 'bah!',
  originalName: 'BaH!',
  keywords: 'Maneuver.',
  gametext:
    'Plays in your core. Order - Destroy this event to begin an engagement involving your [Kli] ship. That ship is Weapons +1. If you win, score 10 points.',
});
const filler = (id: string) => card(id, { type: 'event', name: `invented ${id}`, originalName: `Invented ${id}` });
const dilemma = (id: string) => card(id, { type: 'dilemma', name: `invented ${id}`, originalName: `Invented ${id}` }, { face: 'down' });

// Mission 0 a space mission with `ships`, in `region`; mission 1 a headquarters; mission 2 a planet mission.
function table(ships: CardInstance[], opts: { hand?: CardInstance[]; region?: string } = {}): TableState {
  const missions = [
    mission('m0', 'Invented Nebula', 's', opts.region),
    mission('hq', 'Invented Headquarters', 'h'),
    mission('m2', 'Invented Moon', 'p'),
  ];
  return {
    ...initialTableState,
    segment: 'orders',
    core: [BAH],
    hand: opts.hand ?? [filler('h1'), filler('h2')],
    dilemmaPile: [dilemma('d1'), dilemma('d2'), dilemma('d3')],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: missions[i] ?? null,
      ships: i === 0 ? ships : [],
      awayTeam: [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const next: GameAction = { type: 'effectStep' };
const begun = (t: TableState) =>
  run(initialGameState(t), { type: 'useOrder', id: 'bah', order: 0 }, { type: 'effectStep', missionIndex: 0, shipId: 'k1' });
const offers = (s: GameState) => pendingTriggersOf(s).map((o) => o.name);
const use = (s: GameState, name: string, ids?: string[]): GameState => {
  const offer = pendingTriggersOf(s).find((o) => o.name === name);
  expect(offer).toBeDefined();
  return run(s, { type: 'useTrigger', target: offer!.target, ...(ids ? { ids } : {}) });
};
const finish = (s: GameState): GameState => {
  let done = s;
  for (let i = 0; i < 6 && done.table.effect?.order; i++) done = run(done, next);
  expect(done.table.effect?.order).toBeUndefined();
  return done;
};
const stopped = (s: GameState, id: string) => {
  const found = s.table.missions[0].ships.find((x) => x.id === id)!;
  return [found, ...(found.crew ?? [])].map((c) => [c.id, !!c.stopped]);
};
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const orderTask = (game: GameState) =>
  JSON.stringify(
    renderHook(() =>
      useEffectStages({
        table: game.table,
        game,
        data: [],
        dispatch: jest.fn(),
        nameCardOptionsOf: () => ({ what: '', titles: [] }),
        setOpenHand: jest.fn(),
      }),
    ).result.current,
  );

it.each([
  [REED, 'engagement.begins'],
  [RACHEL, 'engagement.begins'],
  [GARAK, 'engagement.result'],
])('models the clause of %s', (title, when) => {
  const definition = CARD_DEFINITIONS.find((d) => d.title === title);
  expect(definition?.abilities.map((a) => a.opens)).toEqual([{ when }]);
});

describe('Malcolm Reed Damaged Security Officer (#3069)', () => {
  const reed = (stop = false) => person('reed', '[Stf][Pa]', { title: REED, affiliation: 'starfleet', stopped: stop });
  const K1 = (stop = false) => ship('k1', [person('c', '[Cmd]'), person('s', '[Stf]'), reed(stop)]);
  const K2 = () => ship('k2', [person('c2', '[Cmd]'), person('s2', '[Stf]')]);
  const REGION = 'Delphic Expanse';

  it('is offered for an engagement that involves him at a Delphic Expanse mission, with a card to discard', () => {
    expect(offers(begun(table([K1()], { region: REGION })))).toEqual([REED]);
    expect(offers(begun(table([K1()])))).toEqual([]);
    expect(offers(begun(table([K1()], { region: 'Badlands' })))).toEqual([]);
    expect(offers(begun(table([K1()], { region: REGION, hand: [] })))).toEqual([]);
    // Aboard another ship at the mission: he is not involved.
    const beside = ship('k3', [person('c3', '[Cmd]'), person('s3', '[Stf]'), reed()]);
    const without = ship('k1', [person('c', '[Cmd]'), person('s', '[Stf]')]);
    expect(offers(begun(table([without, beside], { region: REGION })))).toEqual([]);
    // Once the totals are compared, there is no engagement to prevent.
    expect(offers(run(begun(table([K1()], { region: REGION })), { type: 'effectStep', opponentTotal: 3 }))).toEqual([]);
  });

  it('prevents the engagement: no totals, no win, and the ship and each personnel involved are stopped', () => {
    const start = begun(table([K1(), K2()], { region: REGION }));
    const used = use(start, REED, ['h2']);
    expect(ids(used.table.hand)).toEqual(['h1']);
    expect(pendingTriggerOf(used)).toBeNull();
    // The effect that began it goes on to its end: no result is asked for, and "If you win" does not run.
    expect(pendingOrderOf(used)?.stage.lead).toMatchObject({ kind: 'combat', stage: 'end' });
    expect(offers(used)).toEqual([]);
    expect(orderTask(used)).toContain(`${REED} prevented the engagement.`);
    expect(logEntryText(used.log.at(-1)!)).toContain('prevented the engagement at Invented Nebula');
    const done = finish(used);
    expect(done.table.score).toBe(0);
    expect(stopped(done, 'k1')).toEqual([
      ['k1', true],
      ['c', true],
      ['s', true],
      ['reed', true],
    ]);
    expect(stopped(done, 'k2').every(([, s]) => !s)).toBe(true);
    // "Any costs of the prevented action remain paid": BaH! stays destroyed.
    expect(ids(done.table.discard)).toEqual(['bah', 'h2']);
    expect(spansOf(done.table)).toEqual([]);
  });

  it('keeps the engagement when the offer is skipped', () => {
    const start = begun(table([K1()], { region: REGION }));
    const skipped = run(start, { type: 'skipTrigger', target: pendingTriggersOf(start)[0].target });
    const done = finish(run(skipped, { type: 'effectStep', opponentTotal: 1 }));
    expect(done.table.score).toBe(10);
  });

  it('keeps the prevent through an undo, a redo and a reload', () => {
    const start = begun(table([K1()], { region: REGION }));
    const used = use(start, REED, ['h1']);
    const undone = run(used, { type: 'undo' });
    expect(undone.table).toEqual(start.table);
    expect(offers(undone)).toEqual([REED]);
    const saved = JSON.parse(JSON.stringify(run(undone, { type: 'redo' })));
    expect(saved.log.every(isRecordEntry)).toBe(true);
    const restored = run(initialGameState(initialTableState), { type: 'restore', state: saved.table, log: saved.log });
    const done = finish(restored);
    expect(done.table.score).toBe(0);
    expect(stopped(done, 'k1').every(([, s]) => s)).toBe(true);
  });
});

describe('Rachel Garrett Restoring the Past (#3069)', () => {
  const rachel = () => person('rachel', '[Cmd][TNG][Pa]', { title: RACHEL, affiliation: 'federation' });

  it('is offered aboard an involved ship that has both icons', () => {
    const crew = () => [rachel(), person('s', '[Stf]')];
    expect(offers(begun(table([ship('k1', crew(), '[Pa][TNG]')])))).toEqual([RACHEL]);
    expect(offers(begun(table([ship('k1', crew(), '[TNG]')])))).toEqual([]);
    expect(offers(begun(table([ship('k1', crew(), '[Pa]')])))).toEqual([]);
    const plain = ship('k1', [person('c', '[Cmd]'), person('s1', '[Stf]')], '[Pa][TNG]');
    expect(offers(begun(table([plain, ship('k2', crew(), '[Pa][TNG]')])))).toEqual([]);
  });

  it('kills her and prevents the engagement, though her ship is left with no [Cmd]', () => {
    const used = use(begun(table([ship('k1', [rachel(), person('s', '[Stf]')], '[Pa][TNG]')])), RACHEL);
    expect(ids(used.table.discard)).toEqual(['bah', 'rachel']);
    const done = finish(used);
    expect(done.table.score).toBe(0);
    expect(stopped(done, 'k1')).toEqual([
      ['k1', true],
      ['s', true],
    ]);
    expect(done.table.discard.every((c) => !c.stopped)).toBe(true);
  });
});

describe('Elim Garak Cold-Blooded Mastermind (#3069)', () => {
  const garak = () => person('garak', '[Cmd][DS9]', { title: GARAK, affiliation: 'cardassian' });
  const crew = (...more: CardInstance[]) => [garak(), person('c', '[Cmd]'), person('s', '[Stf]'), ...more];
  // The result of the engagement, 9 Weapons against `opponent`, the offers of the win open.
  const fought = (t: TableState, opponent: number) => run(begun(t), { type: 'effectStep', opponentTotal: opponent });
  const offered = (s: GameState) => {
    let at = s;
    for (let i = 0; i < 5 && !offers(at).length && at.table.effect?.order; i++) at = run(at, next);
    return at;
  };

  it('is offered on a won engagement with two non-[Car] personnel present, and is no "may"', () => {
    const won = offered(fought(table([ship('k1', crew())]), 1));
    expect(offers(won)).toEqual([GARAK]);
    expect(pendingTriggersOf(won)[0].row.may).toBeFalsy();
    expect(offers(offered(fought(table([ship('k1', crew())]), 20)))).toEqual([]);
    expect(offers(offered(fought(table([ship('k1', crew())]), 9)))).toEqual([]);
    // One non-[Car] personnel present only: the cost cannot be paid.
    const few = [garak(), person('car', '[Cmd]', { affiliation: 'cardassian' }), person('s', '[Stf]')];
    expect(offers(offered(fought(table([ship('k1', few)]), 1)))).toEqual([]);
    // A personnel stopped before the engagement is not present; those its end stops are, as at the win.
    const early = [
      garak(),
      person('c', '[Cmd]'),
      person('car', '[Stf]', { affiliation: 'cardassian' }),
      person('x', '[Stf]', { stopped: true }),
    ];
    expect(offers(offered(fought(table([ship('k1', early)]), 1)))).toEqual([]);
  });

  it('kills two, shuffles him into the deck and places the top two dilemmas beneath a non-headquarters mission', () => {
    const car = person('car', '[Stf]', { affiliation: 'cardassian' });
    const won = offered(fought(table([ship('k1', crew(car))]), 1));
    // Neither one alone, nor himself, nor another [Car] personnel.
    for (const bad of [['c'], ['c', 'garak'], ['c', 'car'], ['c', 'c']]) expect(use(won, GARAK, bad)).toBe(won);
    const used = use(won, GARAK, ['c', 's']);
    expect(ids(used.table.discard)).toEqual(['bah', 'c', 's']);
    expect(ids(used.table.drawDeck)).toEqual(['garak']);
    // A headquarters mission is refused.
    expect(run(used, { type: 'effectStep', missionIndex: 1 }).table).toBe(used.table);
    const placed = run(used, { type: 'effectStep', missionIndex: 2 });
    expect(pendingTriggerOf(placed)).toBeNull();
    expect(placed.table.missions[2].underMission.map((c) => [c.id, c.face])).toEqual([
      ['d1', 'up'],
      ['d2', 'up'],
    ]);
    expect(ids(placed.table.dilemmaPile)).toEqual(['d3']);
    expect(placed.log.every(isRecordEntry)).toBe(true);
    const undone = run(placed, { type: 'undo' });
    expect(undone.table).toEqual(won.table);
  });

  it('is shuffled among the cards of the deck, not left on its bottom', () => {
    const t = { ...table([ship('k1', crew())]), drawDeck: ['a', 'b', 'e'].map(filler) };
    const won = offered(fought(t, 1));
    const take: GameAction = { type: 'useTrigger', target: pendingTriggersOf(won)[0].target, ids: ['c', 's'] };
    const { order } = withShuffleOrders(won.table, take, won.log) as { order?: string[] };
    expect([...(order ?? [])].sort()).toEqual(['a', 'b', 'e', 'garak']);
    const used = run(won, { ...take, order: ['b', 'garak', 'e', 'a'] });
    expect(ids(used.table.drawDeck)).toEqual(['b', 'garak', 'e', 'a']);
  });
});
