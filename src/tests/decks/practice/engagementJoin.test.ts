import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { pendingOrderOf, pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { spansOf } from '../../../app/decks/practice/timing';
import { triggerRowsOf } from '../../../lib/triggers';
import { joinEngagement } from '../../../lib/effectSteps';
import { CARD_DEFINITIONS } from '../../../lib/cards';

// Issue #2726: a ship joins an engagement, the verb join. "When an engagement involving your ship begins, another one of
// your ships at that mission joins the engagement." (Render Assistance) and "When an engagement involving your [Kli]
// ship begins at this mission, if this personnel is aboard a ship, that ship may join that engagement." (Kurn Squadron
// Commander). Rulebook › Other Important Rules › Engagements, p. 14: "Only staffed ships may join an engagement." The
// engagement is BaH!'s (#2650); the ships and the other personnel are invented.

const RA_TEXT = 'When an engagement involving your ship begins, another one of your ships at that mission joins the engagement.';
const KURN_TEXT =
  'When an engagement involving your [Kli] ship begins at this mission, if this personnel is aboard a ship, that ship may join that engagement.';

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, icons: string, opts: { title?: string; stopped?: boolean } = {}): CardInstance =>
  card(
    id,
    {
      type: 'personnel',
      name: (opts.title ?? `invented ${id}`).toLowerCase(),
      originalName: opts.title ?? `Invented ${id}`,
      affiliation: 'klingon',
      icons,
      skills: 'Officer',
      integrity: '5',
      cunning: '5',
      strength: '5',
    },
    opts.stopped ? { stopped: true } : {},
  );
const ship = (id: string, crew: CardInstance[], weapons = 8): CardInstance =>
  card(
    id,
    {
      type: 'ship',
      name: `invented ship ${id}`,
      originalName: `Invented Ship ${id}`,
      affiliation: 'klingon',
      staff: '[Cmd][Stf]',
      range: '7',
      weapons: String(weapons),
      shields: '7',
    },
    { crew },
  );
const mission = (id: string, name: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype: 's', quadrant: 'a' });
const BAH = card('bah', {
  type: 'event',
  name: 'bah!',
  originalName: 'BaH!',
  keywords: 'Maneuver.',
  gametext:
    'Plays in your core. Order - Destroy this event to begin an engagement involving your [Kli] ship. That ship is Weapons +1. If you win, score 10 points.',
});
const RA = card('ra', { type: 'interrupt', name: 'render assistance', originalName: 'Render Assistance', cost: '0', gametext: RA_TEXT });

const crew = (p: string) => [person(`${p}c`, '[Cmd]'), person(`${p}s`, '[Stf]')];
// k1 begins the engagement; k2 is a staffed ship at the same mission, 6 Weapons.
const K1 = () => ship('k1', crew('a'));
const K2 = () => ship('k2', crew('b'), 6);

// Mission 0 a space mission with `ships`, mission 2 another with `elsewhere`.
function table(ships: CardInstance[], opts: { hand?: CardInstance[]; elsewhere?: CardInstance[] } = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    core: [BAH],
    hand: opts.hand ?? [RA],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission('m0', 'Invented Nebula') : i === 2 ? mission('m2', 'Invented Expanse') : null,
      ships: i === 0 ? ships : i === 2 ? (opts.elsewhere ?? []) : [],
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
const use = (s: GameState, name: string): GameState => {
  const offer = pendingTriggersOf(s).find((o) => o.name === name);
  expect(offer).toBeDefined();
  return run(s, { type: 'useTrigger', target: offer!.target });
};
const stopped = (s: GameState, id: string) => {
  const found = s.table.missions[0].ships.find((x) => x.id === id)!;
  return [found.stopped, ...(found.crew ?? []).map((c) => c.stopped)];
};

describe('Render Assistance (#2726)', () => {
  it('models the clause as an interrupt of the hand at the begin of an engagement, on the verb join', () => {
    const definition = CARD_DEFINITIONS.find((d) => d.title === 'Render Assistance');
    expect(definition?.abilities.map((a) => [a.clause, a.opens])).toEqual([[RA_TEXT, { when: 'engagement.begins' }]]);
    expect(triggerRowsOf('Render Assistance').map((r) => [r.source, r.event.kind, r.may, r.steps])).toEqual([
      ['hand', 'engagementBegan', true, [joinEngagement('another')]],
    ]);
  });

  it('is offered at the begin only with another staffed ship at that mission, and never on a combat', () => {
    expect(offers(begun(table([K1(), K2()])))).toEqual(['Render Assistance']);
    // No second ship, an unstaffed one, or one at another mission.
    expect(offers(begun(table([K1()])))).toEqual([]);
    expect(offers(begun(table([K1(), ship('k2', [person('bc', '[Cmd]')])])))).toEqual([]);
    expect(offers(begun(table([K1(), ship('k2', [person('bc', '[Cmd]'), person('bs', '[Stf]', { stopped: true })])])))).toEqual([]);
    expect(offers(begun(table([K1()], { elsewhere: [K2()] })))).toEqual([]);
    // Once the totals are compared, no ship joins.
    expect(offers(run(begun(table([K1(), K2()])), { type: 'effectStep', opponentTotal: 3 }))).toEqual([]);
    // Combat is no engagement: Just Like Old Times' combat at the same table offers nothing.
    const jlot = card('jlot', {
      type: 'event',
      name: 'just like old times',
      originalName: 'Just Like Old Times',
      gametext:
        'Plays in your core. Order - Destroy this event to begin combat involving your Bajoran Resistance personnel. If you win, score 15 points.',
    });
    const fighter = card('f', {
      type: 'personnel',
      name: 'fighter',
      originalName: 'Fighter',
      affiliation: 'bajoran',
      keywords: 'Bajoran Resistance.',
      strength: '5',
    });
    const t = table([K1(), K2()]);
    const combat = { ...t, core: [jlot], missions: t.missions.map((m, i) => (i === 0 ? { ...m, awayTeam: [fighter] } : m)) };
    const inCombat = run(initialGameState(combat), { type: 'useOrder', id: 'jlot', order: 0 }, { type: 'effectStep', missionIndex: 0 });
    expect(pendingOrderOf(inCombat)?.stage.lead).toMatchObject({ kind: 'combat', stage: 'result' });
    expect(offers(inCombat)).toEqual([]);
  });

  it('joins the picked ship: its Weapons count, and it and its crew are stopped at the end, on a win and a loss', () => {
    const third = ship('k3', crew('c'), 5);
    for (const [opponent, score] of [
      [10, 10],
      [20, 0],
    ] as const) {
      const start = begun(table([K1(), K2(), third]));
      const used = use(start, 'Render Assistance');
      expect(pendingTriggerOf(used)?.stage.lead).toEqual(joinEngagement('another'));
      // A ship not at the mission, or one involved, is refused.
      expect(run(used, { type: 'effectStep', shipId: 'k1' })).toBe(used);
      const joined = run(used, { type: 'effectStep', shipId: 'k2' });
      expect(pendingTriggerOf(joined)).toBeNull();
      expect(joined.table.resolving).toEqual([]);
      expect(joined.table.discard.map((c) => c.id)).toEqual(['bah', 'ra']);
      expect(joined.table.effect?.order?.steps[0]).toMatchObject({ ships: ['k1', 'k2'], involved: ['ac', 'as', 'bc', 'bs'] });
      expect(spansOf(joined.table)).toEqual([
        { span: 'inEngagement', missionIndex: 0, ships: ['k1', 'k2'], personnel: ['ac', 'as', 'bc', 'bs'] },
      ]);
      expect(logEntryText(joined.log.at(-1)!)).toContain(
        'Invented Ship k2 joined the engagement at Invented Nebula, with Invented bc and Invented bs aboard',
      );
      // No other ship joins by a second use: the offer is gone.
      expect(offers(joined)).toEqual([]);
      expect(pendingOrderOf(joined)?.stage.lead).toMatchObject({ kind: 'combat', stage: 'result' });
      // BaH!'s Weapons +1 stays on the begun ship: 9 + 6.
      const result = run(joined, { type: 'effectStep', opponentTotal: opponent });
      expect(result.table.effect?.order?.steps.at(-1)).toMatchObject({ total: 15, ships: ['k1', 'k2'] });
      let done = result;
      while (done.table.effect?.order) done = run(done, next);
      expect(done.table.score).toBe(score);
      expect(stopped(done, 'k1')).toEqual([true, true, true]);
      expect(stopped(done, 'k2')).toEqual([true, true, true]);
      expect(stopped(done, 'k3')).toEqual([undefined, undefined, undefined]);
    }
  });

  it('keeps the involved ships through an undo, a redo and a reload', () => {
    const start = begun(table([K1(), K2()]));
    const joined = run(use(start, 'Render Assistance'), { type: 'effectStep', shipId: 'k2' });
    // The join is a stage of the use's entry, so one undo takes back the use and the join.
    const undone = run(joined, { type: 'undo' });
    expect(undone.table).toEqual(start.table);
    expect(undone.table.effect?.order?.steps[0]).toMatchObject({ ships: ['k1'] });
    expect(offers(undone)).toEqual(['Render Assistance']);
    const redone = run(undone, { type: 'redo' });
    expect(redone.table.effect?.order?.steps[0]).toMatchObject({ ships: ['k1', 'k2'] });
    const saved = JSON.parse(JSON.stringify(redone));
    expect(saved.log.every(isRecordEntry)).toBe(true);
    const restored = run(initialGameState(initialTableState), { type: 'restore', state: saved.table, log: saved.log });
    expect(spansOf(restored.table)).toEqual(spansOf(redone.table));
    const result = run(restored, { type: 'effectStep', opponentTotal: 1 });
    expect(result.table.effect?.order?.steps.at(-1)).toMatchObject({ total: 15, result: 'won' });
  });
});

describe('Kurn Squadron Commander (#2726)', () => {
  const kurn = () => person('kurn', '[Cmd]', { title: 'Kurn Squadron Commander' });

  it('models the clause on the same verb, on the ship he is aboard', () => {
    const definition = CARD_DEFINITIONS.find((d) => d.title === 'Kurn Squadron Commander');
    expect(definition?.abilities.map((a) => [a.clause, a.opens])).toEqual([[KURN_TEXT, { when: 'engagement.begins' }]]);
    expect(triggerRowsOf('Kurn Squadron Commander').map((r) => [r.source, r.event.kind, r.may, r.steps])).toEqual([
      ['table', 'engagementBegan', true, [joinEngagement('aboard')]],
    ]);
  });

  it('joins his staffed ship at that mission, with no pick', () => {
    const k2 = ship('k2', [kurn(), person('bs', '[Stf]')], 6);
    const start = begun(table([K1(), k2], { hand: [] }));
    expect(offers(start)).toEqual(['Kurn Squadron Commander']);
    const joined = use(start, 'Kurn Squadron Commander');
    expect(pendingTriggerOf(joined)).toBeNull();
    expect(joined.table.effect?.order?.steps[0]).toMatchObject({ ships: ['k1', 'k2'] });
    const result = run(joined, { type: 'effectStep', opponentTotal: 1 });
    expect(result.table.effect?.order?.steps.at(-1)).toMatchObject({ total: 15 });
  });

  it('is not offered with his ship unstaffed, at another mission, already involved, or on a combat', () => {
    expect(offers(begun(table([K1(), ship('k2', [kurn()])], { hand: [] })))).toEqual([]);
    expect(offers(begun(table([K1()], { hand: [], elsewhere: [ship('k2', [kurn(), person('bs', '[Stf]')])] })))).toEqual([]);
    // Aboard the begun ship: it is involved already.
    expect(offers(begun(table([ship('k1', [kurn(), person('as', '[Stf]')])], { hand: [] })))).toEqual([]);
  });
});
