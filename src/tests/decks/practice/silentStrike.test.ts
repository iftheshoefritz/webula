import { initialTableState, tableReducer, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf, pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { forbiddenBy } from '../../../lib/modifiers';
import { cardDefinitionOf } from '../../../lib/cards';

// Issue #2738: Silent Strike (14U050), "To play this interrupt, you must command a staffed ship that has been on
// {Engage Cloak} since the start of your turn. Order - Take your staffed ship off Engage Cloak to place it at a
// non-headquarters mission where an opponent's ship is at and begin an engagement involving your personnel aboard that
// ship. If you win, randomly kill two opponent's personnel involved." Rulebook › Other Important Rules › Engagements,
// p. 14. Engage Cloak has no model: the ship is put on it by a move. Silent Strike and Render Assistance are the real
// cards; the ships, the personnel and the missions are invented.

const SS_TEXT =
  "Take your staffed ship off Engage Cloak to place it at a non-headquarters mission where an opponent's ship is at and begin an engagement involving your personnel aboard that ship. If you win, randomly kill two opponent's personnel involved.";

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, icons: string, stopped = false): CardInstance =>
  card(
    id,
    {
      type: 'personnel',
      name: `invented ${id}`,
      originalName: `Invented ${id}`,
      affiliation: 'romulan',
      icons,
      skills: 'Officer',
      integrity: '5',
      cunning: '5',
      strength: '5',
    },
    stopped ? { stopped: true } : {},
  );
const ship = (id: string, crew: CardInstance[], weapons = 8): CardInstance =>
  card(
    id,
    {
      type: 'ship',
      name: `invented ship ${id}`,
      originalName: `Invented Ship ${id}`,
      affiliation: 'romulan',
      staff: '[Cmd][Stf]',
      keywords: 'Cloaking Device.',
      range: '7',
      weapons: String(weapons),
      shields: '7',
    },
    crew.length ? { crew } : {},
  );
const crew = (p: string) => [person(`${p}c`, '[Cmd]'), person(`${p}s`, '[Stf]')];
const mission = (id: string, name: string, type: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype: type, quadrant: 'a' });
const SS = card('ss', { type: 'interrupt', name: 'silent strike', originalName: 'Silent Strike', cost: '0' });
const RA = card('ra', { type: 'interrupt', name: 'render assistance', originalName: 'Render Assistance', cost: '0' });
const cloak = (on: CardInstance[]) => card('ec', { type: 'event', name: 'engage cloak', originalName: 'Engage Cloak' }, { placedOn: on });
// The cloaked ship, placed on Engage Cloak in turn 1; the table is at turn 2.
const CLOAKED = () => ({ ...ship('k1', crew('a')), placedTurn: 1 });

// Mission 0 a headquarters mission, mission 1 a space mission with `ships` (a staffed ship of 6 Weapons by default),
// mission 2 another space mission.
function table(on: CardInstance[] = [CLOAKED()], ships: CardInstance[] = [ship('k2', crew('b'), 6)]): TableState {
  const types = ['H', 'S', 'S'];
  const names = ['Invented Homeworld', 'Invented Nebula', 'Invented Expanse'];
  return {
    ...initialTableState,
    turn: 2,
    segment: 'orders',
    core: [cloak(on)],
    hand: [SS, RA],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i < 3 ? mission(`m${i}`, names[i], types[i]) : null,
      ships: i === 1 ? ships : [],
      awayTeam: [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const next: GameAction = { type: 'effectStep' };
const offered = (state: GameState) => availableOrdersOf(state).some((o) => o.instance.id === 'ss');
const holds = (t: TableState) => forbiddenBy(tableViewOf(t), SS.card, 'played', 'play').length === 0;
const used = (t: TableState = table()) => run(initialGameState(t), { type: 'useOrder', id: 'ss', order: 0 });
const placed = (t?: TableState) => run(used(t), { type: 'effectStep', shipId: 'k1', missionIndex: 1 });
const begun = (t?: TableState) => run(placed(t), { type: 'effectStep', missionIndex: 1, shipId: 'k1' });
const shipAt = (s: GameState, id: string) => s.table.missions.flatMap((m) => m.ships).find((x) => x.id === id)!;
const stopped = (s: GameState, id: string) => {
  const found = shipAt(s, id);
  return [found.stopped, ...(found.crew ?? []).map((c) => c.stopped)];
};

describe('Silent Strike (#2738)', () => {
  it('models the play requirement and the order', () => {
    expect(cardDefinitionOf('Silent Strike')?.abilities.map((a) => a.model?.concern ?? null)).toEqual(['modifier', 'order']);
    expect(cardDefinitionOf('Silent Strike')?.abilities[1].clause).toBe(`Order - ${SS_TEXT}`);
  });

  it('requires a staffed ship on Engage Cloak since an earlier turn', () => {
    expect(holds(table())).toBe(true);
    // No ship on it; an unstaffed ship; a ship placed this turn.
    expect(holds(table([]))).toBe(false);
    expect(holds(table([{ ...ship('k1', [person('ac', '[Cmd]')]), placedTurn: 1 }]))).toBe(false);
    expect(holds(table([{ ...CLOAKED(), placedTurn: 2 }]))).toBe(false);
    // A ship of a save from before #2738 has no turn recorded: placed earlier.
    expect(holds(table([ship('k1', crew('a'))]))).toBe(true);
    expect(offered(initialGameState(table()))).toBe(true);
    expect(pendingOrderOf(used(table([])))?.condition?.status).toBe('notMet');
  });

  it('places a ship on Engage Cloak with its crew and its turn, which holds once the turn ends', () => {
    const start = table([], [ship('k1', crew('a')), ship('k2', crew('b'), 6)]);
    const onCloak = tableReducer(start, { type: 'move', id: 'k1', to: { zone: 'on', targetId: 'ec' } });
    const k1 = onCloak.core[0].placedOn?.[0];
    expect([k1?.id, k1?.crew?.map((c) => c.id), k1?.placedTurn, k1?.notInPlay]).toEqual(['k1', ['ac', 'as'], 2, undefined]);
    expect(holds(onCloak)).toBe(false);
    expect(holds(tableReducer(onCloak, { type: 'nextTurn' }))).toBe(true);
  });

  it('loses no crew of a ship on Engage Cloak: they leave play with the ship or the event, and unstop with the turn', () => {
    const start = table([], [ship('k1', [person('ac', '[Cmd]', true), person('as', '[Stf]')])]);
    const onCloak = tableReducer(start, { type: 'move', id: 'k1', to: { zone: 'on', targetId: 'ec' } });
    expect(onCloak.core[0].placedOn?.[0].crew?.map((c) => !!c.stopped)).toEqual([true, false]);
    expect(tableReducer(onCloak, { type: 'nextTurn' }).core[0].placedOn?.[0].crew?.map((c) => !!c.stopped)).toEqual([false, false]);
    const shipGone = tableReducer(onCloak, { type: 'move', id: 'k1', to: 'discard' });
    expect(shipGone.discard.map((c) => [c.id, c.crew])).toEqual(['k1', 'ac', 'as'].map((id) => [id, undefined]));
    const eventGone = tableReducer(onCloak, { type: 'move', id: 'ec', to: 'discard' });
    expect(eventGone.discard.map((c) => [c.id, c.crew])).toEqual(['ec', 'k1', 'ac', 'as'].map((id) => [id, undefined]));
  });

  it('places the ship with its crew at the picked non-headquarters mission, uses no Range, and begins its engagement', () => {
    const s = used();
    expect(s.table.resolving.map((c) => c.id)).toEqual(['ss']);
    expect(pendingOrderOf(s)?.condition?.status).toBe('met');
    // The headquarters mission is refused.
    expect(run(s, { type: 'effectStep', shipId: 'k1', missionIndex: 0 })).toBe(s);
    const p = placed();
    expect(p.table.core[0].placedOn).toBeUndefined();
    expect(shipAt(p, 'k1')).toMatchObject({ crew: [{ id: 'ac' }, { id: 'as' }] });
    expect(shipAt(p, 'k1').placedTurn).toBeUndefined();
    expect(p.table.rangeUsed?.k1).toBeUndefined();
    // Only the placed ship begins the engagement, not the other staffed ship at that mission.
    expect(run(p, { type: 'effectStep', missionIndex: 1, shipId: 'k2' })).toBe(p);
    const b = begun();
    expect(b.table.effect?.order?.steps.at(-1)).toMatchObject({ step: 'combat', ships: ['k1'], involved: ['ac', 'as'] });
  });

  it('on a win records the kill by hand, and stops the ship and its crew', () => {
    const result = run(begun(), { type: 'effectStep', opponentTotal: 3 });
    expect(result.table.effect?.order?.steps.at(-1)).toMatchObject({
      total: 8,
      result: 'won',
      byHand: "randomly kill two opponent's personnel involved",
    });
    let done = result;
    while (done.table.effect?.order) done = run(done, next);
    expect(done.log.map(logEntryText).join('\n')).toContain("randomly kill two opponent's personnel involved");
    expect(stopped(done, 'k1')).toEqual([true, true, true]);
    expect(stopped(done, 'k2')).toEqual([undefined, undefined, undefined]);
    expect(done.table.discard.map((c) => c.id)).toEqual(['ss']);
  });

  it('offers Render Assistance while the interrupt resolves: the joined ship counts in the total and is stopped at the end', () => {
    const b = begun();
    expect(b.table.resolving.map((c) => c.id)).toEqual(['ss']);
    expect(pendingTriggersOf(b).map((o) => o.name)).toEqual(['Render Assistance']);
    const offer = pendingTriggersOf(b)[0];
    const joining = run(b, { type: 'useTrigger', target: offer.target });
    expect(pendingTriggerOf(joining)).not.toBeNull();
    const joined = run(joining, { type: 'effectStep', shipId: 'k2' });
    expect(joined.table.effect?.order?.steps.at(-1)).toMatchObject({ ships: ['k1', 'k2'], involved: ['ac', 'as', 'bc', 'bs'] });
    const result = run(joined, { type: 'effectStep', opponentTotal: 13 });
    expect(result.table.effect?.order?.steps.at(-1)).toMatchObject({ total: 14, result: 'won' });
    let done = result;
    while (done.table.effect?.order) done = run(done, next);
    expect(stopped(done, 'k1')).toEqual([true, true, true]);
    expect(stopped(done, 'k2')).toEqual([true, true, true]);
  });
});
