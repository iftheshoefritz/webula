import { renderHook } from '@testing-library/react';
import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf, pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
import { CARD_DEFINITIONS } from '../../../lib/cards';

// Issue #3070: Maleth, whose response to a won combat or engagement unstops the involved cards, and Omnipotent
// Armament, an equipment whose order begins combat. "When combat ends, all your personnel who were involved are
// stopped." (Other Important Rules › Combat, p. 14). The engagement is BaH!'s (#2650); the ships, the missions, the
// dilemmas, the Q events and the other personnel are invented.

const MALETH = 'Maleth';
const ARMAMENT = 'Omnipotent Armament';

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

const CONQUEST = card('conquest', {
  type: 'event',
  name: 'born for conquest',
  originalName: 'Born for Conquest',
  gametext:
    "Plays in your core. Order - Destroy this event to begin combat involving your [Kli] Officer personnel. If you win, score 10 points and randomly kill an opponent's personnel involved.",
});
const qEvent = (id: string, cost: string, keywords = 'Q. Temporal.') =>
  card(id, { type: 'event', name: `invented ${id}`, originalName: `Invented ${id}`, keywords, cost });

// Mission 0 a space mission with `ships`; mission 1 a headquarters; mission 2 a planet mission with `awayTeam`.
function table(opts: { ships?: CardInstance[]; awayTeam?: CardInstance[]; core?: CardInstance[]; dilemmas?: number } = {}): TableState {
  const missions = [
    mission('m0', 'Invented Nebula', 's'),
    mission('hq', 'Invented Headquarters', 'h'),
    mission('m2', 'Invented Moon', 'p'),
  ];
  return {
    ...initialTableState,
    segment: 'orders',
    core: opts.core ?? [BAH, CONQUEST],
    dilemmaPile: Array.from({ length: opts.dilemmas ?? 4 }, (_, i) => dilemma(`d${i + 1}`)),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: missions[i] ?? null,
      ships: i === 0 ? (opts.ships ?? []) : [],
      awayTeam: i === 2 ? (opts.awayTeam ?? []) : [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const next: GameAction = { type: 'effectStep' };
const offers = (s: GameState) => pendingTriggersOf(s).map((o) => o.name);
const use = (s: GameState, name: string): GameState => {
  const offer = pendingTriggersOf(s).find((o) => o.name === name);
  expect(offer).toBeDefined();
  return run(s, { type: 'useTrigger', target: offer!.target });
};
const finish = (s: GameState): GameState => {
  let done = s;
  for (let i = 0; i < 6 && done.table.effect?.order; i++) done = run(done, next);
  expect(done.table.effect?.order).toBeUndefined();
  return done;
};
const engaged = (t: TableState, opponentTotal: number) =>
  finish(
    run(
      initialGameState(t),
      { type: 'useOrder', id: 'bah', order: 0 },
      { type: 'effectStep', missionIndex: 0, shipId: 'k1' },
      { type: 'effectStep', opponentTotal },
    ),
  );
const fought = (t: TableState, opponentTotal: number) =>
  finish(
    run(
      initialGameState(t),
      { type: 'useOrder', id: 'conquest', order: 0 },
      { type: 'effectStep', missionIndex: 2 },
      { type: 'effectStep', opponentTotal },
    ),
  );
const allOf = (s: GameState) => s.table.missions.flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((x) => [x, ...(x.crew ?? [])])]);
const stoppedIds = (s: GameState) => allOf(s).flatMap((c) => (c.stopped ? [c.id] : []));
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const orders = (s: GameState) => availableOrdersOf(s).map((o) => o.instance.id);
const panel = (game: GameState) =>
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
  [MALETH, [{ when: 'combat.result' }, { when: 'engagement.result' }]],
  [ARMAMENT, [{ order: true }]],
])('models the clause of %s', (title, opens) => {
  expect(CARD_DEFINITIONS.find((d) => d.title === title)?.abilities.map((a) => a.opens)).toEqual(opens);
});

describe('Maleth (#3070)', () => {
  const maleth = (stop = false) => person('maleth', '[Cmd]', { title: MALETH, affiliation: 'vidiian', stopped: stop });
  const K1 = () => ship('k1', [maleth(), person('c', '[Cmd]'), person('s', '[Stf]'), person('x', '[Stf]', { stopped: true })]);
  const K2 = () => ({ ...ship('k2', [person('c2', '[Cmd]'), person('s2', '[Stf]')]), stopped: true });
  const start = () => ({ ...table({ ships: [K1(), K2()], awayTeam: [person('a', '[Stf]')] }), rangeUsed: { k1: 4, k2: 3 } });

  it('is offered after the end of a won engagement he is involved in, not of a lost or a tied one', () => {
    const won = engaged(start(), 1);
    expect(offers(won)).toEqual([MALETH]);
    expect(pendingTriggersOf(won)[0].row.may).toBe(true);
    expect(stoppedIds(won)).toEqual(['k1', 'maleth', 'c', 's', 'x', 'k2']);
    expect(offers(engaged(start(), 9))).toEqual([]);
    expect(offers(engaged(start(), 20))).toEqual([]);
    const elsewhere = table({ ships: [ship('k1', [person('c', '[Cmd]'), person('s', '[Stf]')])], awayTeam: [maleth()] });
    expect(offers(engaged(elsewhere, 1))).toEqual([]);
    const early = table({ ships: [ship('k1', [maleth(true), person('c', '[Cmd]'), person('s', '[Stf]')])] });
    expect(offers(engaged(early, 1))).toEqual([]);
  });

  it('unstops the ship and the personnel involved alone, and restores the Range of that ship alone', () => {
    const used = use(engaged(start(), 1), MALETH);
    expect(pendingTriggerOf(used)).toBeNull();
    // The one stopped before the engagement was not involved, nor the other ship.
    expect(stoppedIds(used)).toEqual(['x', 'k2']);
    expect(used.table.rangeUsed).toEqual({ k2: 3 });
    const text = logEntryText(used.log.at(-1)!);
    expect(text).toContain('unstopped');
    expect(text).toContain('restored the Range Invented Ship k1 used this turn');
    expect(text).toContain('no other combat or engagement can begin this turn');
  });

  it('lets no combat and no engagement begin until the turn ends', () => {
    const won = engaged(start(), 1);
    expect(orders(run(won, { type: 'skipTrigger', target: pendingTriggersOf(won)[0].target }))).toContain('conquest');
    // The same engagement card again, which the unstopped ship could begin, and a combat of the away team.
    const again = use(engaged({ ...start(), core: [BAH, CONQUEST, { ...BAH, id: 'bah2' }] }, 1), MALETH);
    expect(orders(again)).not.toContain('conquest');
    expect(orders(again)).not.toContain('bah2');
    const later = run(again, { type: 'nextTurn' });
    expect(later.table.turnTimed).toBeUndefined();
  });

  it('unstops the away team of a won combat, and restores no Range', () => {
    const t = { ...table({ ships: [K2()], awayTeam: [maleth(), person('a', '[Stf]')] }), rangeUsed: { k2: 3 } };
    const won = fought(t, 1);
    expect(offers(won)).toEqual([MALETH]);
    expect(stoppedIds(won)).toEqual(['k2', 'maleth', 'a']);
    const used = use(won, MALETH);
    expect(stoppedIds(used)).toEqual(['k2']);
    expect(used.table.rangeUsed).toEqual({ k2: 3 });
    expect(offers(fought(t, 100))).toEqual([]);
  });

  it('holds through an undo, a redo and a reload', () => {
    const won = engaged({ ...start(), core: [BAH, CONQUEST] }, 1);
    const used = use(won, MALETH);
    const undone = run(used, { type: 'undo' });
    expect(undone.table).toEqual(won.table);
    const saved = JSON.parse(JSON.stringify(run(undone, { type: 'redo' })));
    expect(saved.log.every(isRecordEntry)).toBe(true);
    const restored = run(initialGameState(initialTableState), { type: 'restore', state: saved.table, log: saved.log });
    expect(stoppedIds(restored)).toEqual(['x', 'k2']);
    expect(orders(restored)).not.toContain('conquest');
  });
});

describe('Omnipotent Armament (#3070)', () => {
  const armament = () =>
    card('arm', { type: 'equipment', name: ARMAMENT.toLowerCase(), originalName: ARMAMENT, keywords: 'Hand Weapon.', cost: '3' });
  const q = [qEvent('q3', '3'), qEvent('q2', '2'), qEvent('e4', '4', 'Temporal.')];
  const set = (core = q, awayTeam = [person('a', '[Stf]'), person('b', '[Cmd]'), armament()], dilemmas = 4) =>
    initialGameState(table({ core, awayTeam, dilemmas }));
  const pay = (s: GameState, event = 'q3') => run(s, { type: 'useOrder', id: 'arm', order: 0, ids: [event] });

  it('takes a Q event of a cost of 3 or more alone, and needs a group that may begin combat', () => {
    expect(orders(set())).toEqual(['arm']);
    expect(orders(set(q, [person('a', '[Stf]', { stopped: true }), armament()]))).toEqual([]);
    const s = set();
    for (const bad of ['q2', 'e4']) expect(pay(s, bad)).toBe(s);
  });

  it('pays with the event and itself, and a win places the top three dilemmas beneath the picked mission', () => {
    const paid = pay(set());
    expect(ids(paid.table.core)).toEqual(['q2', 'e4']);
    expect(ids(paid.table.discard)).toContain('q3');
    expect(ids(paid.table.missions[2].awayTeam)).toEqual(['a', 'b']);
    expect(pendingOrderOf(paid)?.name).toBe(ARMAMENT);
    expect(logEntryText(paid.log.at(-1)!)).toContain(`removed ${ARMAMENT} from the game`);
    const won = run(paid, { type: 'effectStep', missionIndex: 2 }, { type: 'effectStep', opponentTotal: 1 });
    expect(panel(won)).not.toContain('By hand');
    expect(run(won, { type: 'effectStep', missionIndex: 1 }).table).toBe(won.table);
    const done = finish(run(won, { type: 'effectStep', missionIndex: 0 }));
    expect(ids(done.table.missions[0].underMission)).toEqual(['d1', 'd2', 'd3']);
    expect(ids(done.table.dilemmaPile)).toEqual(['d4']);
    expect(stoppedIds(done)).toEqual(['a', 'b']);
    expect(done.log.every(isRecordEntry)).toBe(true);
  });

  it.each([
    ['a loss', 50],
    ['a tie', 10],
  ])('tells the player to lose the game by hand on %s', (_what, opponentTotal) => {
    const lost = run(pay(set()), { type: 'effectStep', missionIndex: 2 }, { type: 'effectStep', opponentTotal });
    expect(panel(lost)).toContain('By hand: you lose the game');
    expect(logEntryText(lost.log.at(-1)!)).toContain('by hand, you lose the game');
    const done = finish(lost);
    expect(done.table.dilemmaPile).toHaveLength(4);
    expect(stoppedIds(done)).toEqual(['a', 'b']);
  });
});
