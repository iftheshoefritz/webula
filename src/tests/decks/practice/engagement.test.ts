import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { isStaffed } from '../../../app/decks/practice/game/staffed';
import { shipAttributesOnTable } from '../../../app/decks/practice/attributeModels';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { spansOf } from '../../../app/decks/practice/timing';
import { stepOfEvent } from '../../../lib/triggers/model';
import { orderModelOf } from '../../../lib/orderModels';
import { CARD_DEFINITIONS } from '../../../lib/cards';

// Issue #2650: engagements between ships, resolved by hand, on the verb begin combat (#2649). "Order - Destroy this
// event to begin an engagement involving your [Kli] ship. That ship is Weapons +1. If you win, score 10 points." (BaH!)
// and "Order - Destroy this event to begin an engagement involving your [Kli] Officer personnel. If you win, score 10
// points and randomly kill and opponent's personnel involved." (We Will Not Surrender). Rulebook › Other Important
// Rules › Engagements, p. 14; "staffed": Execute Orders › Order – Move a Ship, p. 10. The ships and personnel are
// invented.

const BAH = 'Destroy this event to begin an engagement involving your [Kli] ship. That ship is Weapons +1. If you win, score 10 points.';
const WWNS =
  "Destroy this event to begin an engagement involving your [Kli] Officer personnel. If you win, score 10 points and randomly kill and opponent's personnel involved.";

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, icons: string, opts: { affiliation?: string; skills?: string; stopped?: boolean } = {}): CardInstance =>
  card(
    id,
    {
      type: 'personnel',
      name: `invented ${id}`,
      originalName: `Invented ${id}`,
      affiliation: opts.affiliation ?? 'klingon',
      icons,
      skills: opts.skills ?? 'Security',
      integrity: '5',
      cunning: '5',
      strength: '5',
    },
    opts.stopped ? { stopped: true } : {},
  );
const ship = (id: string, crew: CardInstance[], opts: { affiliation?: string; staff?: string; weapons?: number } = {}): CardInstance =>
  card(
    id,
    {
      type: 'ship',
      name: `invented ship ${id}`,
      originalName: `Invented Ship ${id}`,
      affiliation: opts.affiliation ?? 'klingon',
      staff: opts.staff ?? '[Cmd][Stf]',
      range: '7',
      weapons: String(opts.weapons ?? 8),
      shields: '7',
    },
    { crew },
  );
const mission = (id: string, name: string, missiontype: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype, quadrant: 'a' });
const event = (id: string, title: string, text: string) =>
  card(id, {
    type: 'event',
    name: title.toLowerCase(),
    originalName: title,
    keywords: 'Maneuver.',
    gametext: `Plays in your core. Order - ${text}`,
  });

const BAH_CARD = event('bah', 'BaH!', BAH);
const WWNS_CARD = event('wwns', 'We Will Not Surrender', WWNS);

// The crew of a staffed [Kli] ship: a [Kli] Officer with [Cmd], and a [Stf].
const OFFICER = () => person('of', '[Cmd]', { skills: 'Officer' });
const STAFF = () => person('st', '[Stf]');

// Mission 0 a space mission with `ships`; mission 1 a headquarters with `hqShips`.
function table(ships: CardInstance[], hqShips: CardInstance[] = [], core = [BAH_CARD, WWNS_CARD]): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    core,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission('m0', 'Invented Nebula', 's') : i === 1 ? mission('hq', 'Qo’noS', 'h') : null,
      ships: i === 0 ? ships : i === 1 ? hqShips : [],
      awayTeam: [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const use = (id: string): GameAction => ({ type: 'useOrder', id, order: 0 });
const begin = (shipId = 'k1'): GameAction => ({ type: 'effectStep', missionIndex: 0, shipId });
const result = (opponentTotal: number): GameAction => ({ type: 'effectStep', opponentTotal });
const next: GameAction = { type: 'effectStep' };
const offered = (t: TableState, id: string) => availableOrdersOf(initialGameState(t)).some((o) => o.instance.id === id);
const weaponsOf = (t: TableState, id: string) =>
  shipAttributesOnTable(
    t,
    t.missions[0].ships.find((s) => s.id === id)!,
  ).weapons;

describe('staffed (Execute Orders, p. 10)', () => {
  it('needs each staffing icon from its own unstopped personnel, [Cmd] for [Stf], and one of the ship’s affiliation', () => {
    expect(isStaffed(ship('k1', [OFFICER(), STAFF()]), { core: [] })).toBe(true);
    // A [Cmd] personnel can provide a [Stf], not the other way around.
    expect(isStaffed(ship('k1', [person('a', '[Cmd]'), person('b', '[Cmd]')]), { core: [] })).toBe(true);
    expect(isStaffed(ship('k1', [person('a', '[Stf]'), person('b', '[Stf]')]), { core: [] })).toBe(false);
    // Each personnel gives one icon.
    expect(isStaffed(ship('k1', [OFFICER()]), { core: [] })).toBe(false);
    // Stopped personnel give nothing.
    expect(isStaffed(ship('k1', [OFFICER(), person('st', '[Stf]', { stopped: true })]), { core: [] })).toBe(false);
    // No personnel of the ship's affiliation aboard.
    expect(
      isStaffed(ship('k1', [person('a', '[Cmd]', { affiliation: 'romulan' }), person('b', '[Stf]', { affiliation: 'romulan' })]), {
        core: [],
      }),
    ).toBe(false);
    expect(isStaffed(ship('k1', [person('a', '[Cmd]', { affiliation: 'romulan' }), STAFF()]), { core: [] })).toBe(true);
  });
});

describe('engagements between ships (#2650)', () => {
  it('models BaH! and We Will Not Surrender with their card text', () => {
    for (const [title, text] of [
      ['BaH!', BAH],
      ['We Will Not Surrender', WWNS],
    ]) {
      expect(CARD_DEFINITIONS.find((d) => d.title === title)?.abilities.map((a) => a.clause)).toEqual([`Order - ${text}`]);
      expect(orderModelOf(title, 0)?.text).toBe(text);
      expect(orderModelOf(title, 0)?.cost).toEqual([{ kind: 'destroy', of: { kind: 'thisCard' } }]);
    }
    expect(orderModelOf('BaH!', 0)?.steps).toEqual([
      {
        kind: 'combat',
        involving: { testText: '[Kli] ship', test: [{ types: ['ship'], affiliations: ['klingon'] }], count: 1 },
        engagement: { weapons: 1 },
        ifWin: [{ kind: 'score', points: 10 }],
      },
    ]);
    expect(orderModelOf('We Will Not Surrender', 0)?.steps).toEqual([
      {
        kind: 'combat',
        involving: {
          testText: '[Kli] Officer personnel',
          test: [{ types: ['personnel'], affiliations: ['klingon'], skills: ['officer'] }],
          count: 1,
        },
        engagement: {},
        ifWin: [{ kind: 'score', points: 10 }],
        ifWinByHand: "randomly kill an opponent's personnel involved",
      },
    ]);
  });

  it('is offered only with a staffed ship that meets the text at a mission that is no headquarters', () => {
    expect(offered(table([ship('k1', [OFFICER(), STAFF()])]), 'bah')).toBe(true);
    expect(offered(table([ship('k1', [OFFICER(), STAFF()])]), 'wwns')).toBe(true);
    // An unstaffed ship.
    expect(offered(table([ship('k1', [OFFICER()])]), 'bah')).toBe(false);
    // "You cannot begin an engagement at a headquarters mission." (p. 14)
    expect(offered(table([], [ship('k1', [OFFICER(), STAFF()])]), 'bah')).toBe(false);
    // BaH!: no [Kli] ship.
    const romulans = [
      person('a', '[Cmd]', { affiliation: 'romulan', skills: 'Officer' }),
      person('b', '[Stf]', { affiliation: 'romulan' }),
    ];
    expect(offered(table([ship('r1', romulans, { affiliation: 'romulan' })]), 'bah')).toBe(false);
    // We Will Not Surrender: the only [Kli] Officer is on another, unstaffed ship, or stopped.
    const noOfficer = ship('k1', [person('a', '[Cmd]'), STAFF()]);
    expect(offered(table([noOfficer, ship('k2', [OFFICER()])]), 'wwns')).toBe(false);
    expect(
      offered(table([ship('k1', [person('of', '[Cmd]', { skills: 'Officer', stopped: true }), STAFF(), person('c', '[Cmd]')])]), 'wwns'),
    ).toBe(false);
  });

  it('BaH!: Weapons +1 for the engagement only, scores 10 on a win, and stops the ship and its crew', () => {
    const resting = person('re', '[Stf]', { stopped: true });
    const used = run(
      initialGameState(table([ship('k1', [OFFICER(), STAFF(), resting]), ship('k2', [person('x', '[Cmd]'), person('y', '[Stf]')])])),
      use('bah'),
    );
    expect(used.table.discard.map((c) => c.id)).toEqual(['bah']);
    // A headquarters or an unstaffed ship is refused.
    expect(run(used, { type: 'effectStep', missionIndex: 1, shipId: 'k1' })).toBe(used);
    const begun = run(used, begin());
    expect(begun.table.effect?.order?.steps).toEqual([
      {
        step: 'combat',
        missionIndex: 0,
        mission: 'Invented Nebula',
        ship: 'Invented Ship k1',
        involved: ['of', 'st'],
        cards: ['Invented of', 'Invented st'],
        ships: ['k1'],
        weapons: 1,
      },
    ]);
    expect(weaponsOf(begun.table, 'k1')).toBe(9);
    expect(weaponsOf(begun.table, 'k2')).toBe(8);
    expect(spansOf(begun.table)).toEqual([{ span: 'inEngagement', missionIndex: 0, ships: ['k1'], personnel: ['of', 'st', 're'] }]);
    expect(run(begun, { type: 'advanceSegment' })).toBe(begun);
    const won = run(begun, result(7));
    expect(won.table.effect?.order?.steps.at(-1)).toEqual({
      step: 'combatResult',
      engagement: true,
      missionIndex: 0,
      total: 9,
      opponent: 7,
      result: 'won',
      involved: ['of', 'st'],
      cards: ['Invented of', 'Invented st'],
      ships: ['k1'],
    });
    const scored = run(won, next);
    expect(scored.table.score).toBe(10);
    expect(pendingOrderOf(scored)?.stage.lead).toMatchObject({ kind: 'combat', stage: 'end' });
    const done = run(scored, next);
    expect(pendingOrderOf(done)).toBeNull();
    expect(spansOf(done.table)).toEqual([]);
    // The +1 ends with the engagement.
    expect(weaponsOf(done.table, 'k1')).toBe(8);
    expect(done.table.turnTimed ?? []).toEqual([]);
    const k1 = done.table.missions[0].ships[0];
    expect([k1.stopped, ...(k1.crew ?? []).map((c) => c.stopped)]).toEqual([true, true, true, true]);
    // The other ship was not involved.
    expect(done.table.missions[0].ships[1].stopped).toBeFalsy();
    expect(done.log.map(logEntryText)).toEqual([
      "Used BaH!'s order: destroyed BaH!",
      expect.stringContaining(
        'began an engagement at Invented Nebula with Invented Ship k1 (Weapons +1), involving Invented of and Invented st',
      ),
      expect.stringContaining('won the engagement, 9 to 7'),
      expect.stringContaining('scored 10 points'),
      expect.stringContaining('engagement ended: stopped Invented Ship k1, Invented of and Invented st'),
    ]);
    // Each stage has its undo.
    expect(run(done, { type: 'undo' }).table).toEqual(scored.table);
    expect(run(won, { type: 'undo' }).table).toEqual(begun.table);
    expect(run(begun, { type: 'undo' }).table).toEqual(used.table);
  });

  it('counts every Weapons change in effect, and leaves the changes of other cards', () => {
    // An invented order's Weapons +2 until the end of the turn.
    const t = table([ship('k1', [OFFICER(), STAFF()])]);
    const changed = { ...t, turnTimed: [{ title: 'Invented', sourceId: 'x', targetId: 'k1', changes: { weapons: 2 } }] };
    const won = run(initialGameState(changed), use('bah'), begin(), result(10));
    expect(won.table.effect?.order?.steps.at(-1)).toMatchObject({ total: 11, result: 'won' });
    const done = run(won, next, next);
    expect(done.table.turnTimed).toEqual(changed.turnTimed);
  });

  it('runs no win step on a loss or a tie, and still stops the ship and its crew', () => {
    for (const [opponent, outcome] of [
      [10, 'lost'],
      [8, 'tied'],
    ] as const) {
      const after = run(initialGameState(table([ship('k1', [OFFICER(), STAFF()])])), use('wwns'), begin(), result(opponent));
      expect(after.table.effect?.order?.steps.at(-1)).toMatchObject({ step: 'combatResult', result: outcome, total: 8 });
      expect(after.table.effect?.order?.steps.at(-1)).not.toHaveProperty('byHand');
      const done = run(after, next);
      expect(done.table.score).toBe(0);
      const k1 = done.table.missions[0].ships[0];
      expect([k1.stopped, ...(k1.crew ?? []).map((c) => c.stopped)]).toEqual([true, true, true]);
    }
  });

  it('We Will Not Surrender: a win scores 10 and tells the player to kill an opponent’s personnel by hand', () => {
    const won = run(initialGameState(table([ship('k1', [OFFICER(), STAFF()])])), use('wwns'), begin(), result(2));
    expect(won.table.effect?.order?.steps.at(-1)).toMatchObject({
      result: 'won',
      total: 8,
      byHand: "randomly kill an opponent's personnel involved",
    });
    expect(logEntryText(won.log.at(-1)!)).toContain("won the engagement, 8 to 2: by hand, randomly kill an opponent's personnel involved");
    expect(run(won, next).table.score).toBe(10);
  });

  it('gives the engagement events, and no combat event', () => {
    const begun = run(initialGameState(table([ship('k1', [OFFICER(), STAFF()])])), use('bah'), begin());
    const won = run(begun, result(3));
    const done = run(won, next, next);
    const events = (state: GameState, i: number) => gameEventsOf(state.log[i], state.table, state.log[i - 1]);
    expect(events(begun, 1)).toEqual([
      {
        kind: 'engagementBegan',
        missionIndex: 0,
        ships: [{ id: 'k1', name: 'Invented Ship k1' }],
        personnel: [
          { id: 'of', name: 'Invented of' },
          { id: 'st', name: 'Invented st' },
        ],
        step: 'engagement.begins',
      },
    ]);
    expect(events(won, 2)).toEqual([
      {
        kind: 'engagementResult',
        missionIndex: 0,
        result: 'won',
        total: 9,
        opponent: 3,
        ships: [{ id: 'k1', name: 'Invented Ship k1' }],
        personnel: [
          { id: 'of', name: 'Invented of' },
          { id: 'st', name: 'Invented st' },
        ],
        step: 'engagement.result',
      },
    ]);
    expect(events(done, 4).map((e) => e.kind)).toEqual(['engagementEnded', 'stopped']);
    expect(stepOfEvent({ kind: 'engagementEnded', missionIndex: 0, ships: [], personnel: [] })).toBe('engagement.ends');
  });

  it('loads a save made mid-engagement and carries on', () => {
    const begun = run(initialGameState(table([ship('k1', [OFFICER(), STAFF()])])), use('bah'), begin());
    const saved = JSON.parse(JSON.stringify(begun));
    expect(saved.log.every(isRecordEntry)).toBe(true);
    const restored = run(initialGameState(initialTableState), { type: 'restore', state: saved.table, log: saved.log });
    expect(pendingOrderOf(restored)?.stage.lead).toMatchObject({ kind: 'combat', stage: 'result' });
    expect(weaponsOf(restored.table, 'k1')).toBe(9);
    const won = run(restored, result(1));
    expect(won.table.effect?.order?.steps.at(-1)).toMatchObject({ total: 9 });
  });
});
