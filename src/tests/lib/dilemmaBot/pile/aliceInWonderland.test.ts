import { seededRandom } from '../../../../lib/dilemmaBot/simulator';
import { PlayEffect } from '../../../../lib/dilemmaBot/pile/model';
import { playPileStack } from '../../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../../lib/dilemmaBot/pile/registry';
import { pileResolveOf, PileResolveWhere } from '../../../../lib/dilemmaBot/pile/resolve';
import { pileAttemptOf, PileTableInput } from '../../../../lib/dilemmaBot/pile/tableAttempt';

// Issue #3310: Alice in Wonderland, "Randomly select three personnel. You may exchange them with an equal number of your
// personnel aboard your ship at this mission whose total cost is less than or equal to the total cost of the selected
// personnel. If no personnel were exchanged by this dilemma, the selected personnel are stopped."

const ALICE = 'Alice in Wonderland';
const card = { originalName: ALICE, type: 'dilemma', cost: '2' } as never;

const row = (name: string, cost: number) => ({
  name,
  originalName: name,
  type: 'personnel',
  cost: String(cost),
  integrity: '5',
  cunning: '5',
  strength: '5',
  skills: '',
});
const crew = (...people: [string, number][]) => people.map(([id, cost]) => ({ card: row(id, cost), id }));

// Three attempting personnel of cost 3 each: the selected total is 9.
const input = (ships: PileTableInput['aboardShips']): PileTableInput => ({
  cards: crew(['a', 3], ['b', 3], ['c', 3]),
  mission: { originalName: 'Moab IV', type: 'mission', missiontype: 'p', skills: 'Cunning>0' } as never,
  placedOn: [],
  underMission: [],
  missions: [],
  hand: [],
  discard: [],
  turn: 1,
  ...(ships ? { aboardShips: ships } : {}),
});

const ENTERPRISE = { id: 'ent', name: 'Enterprise', crew: crew(['x', 1], ['y', 4], ['z', 4], ['w', 4]) };
const DEFIANT = { id: 'def', name: 'Defiant', crew: crew(['p', 1], ['q', 1], ['r', 1]) };

const where = (id: string): PileResolveWhere =>
  ['a', 'b', 'c'].includes(id) ? { at: 'row', stopped: false } : { at: 'zone', zone: 'crew' };

function resolve(ships: PileTableInput['aboardShips'], selected: string[] = []) {
  const { attempt, personnelIds, shipIds } = pileAttemptOf(input(ships));
  const r = pileResolveOf(card, attempt, {
    personnelIds,
    shipIds,
    snapshotIds: ['a', 'b', 'c'],
    where,
    revealPicks: [['a', 'b', 'c']],
    selected,
  });
  if (!r.resolvable) throw new Error(r.reason);
  return r;
}

describe('Alice in Wonderland reads the personnel aboard the ships at the mission', () => {
  it('after the attempting personnel, by ship, with their ids', () => {
    const { attempt, personnelIds, shipIds } = pileAttemptOf(input([ENTERPRISE, DEFIANT]));
    expect(attempt.personnel.map((p) => p.name)).toEqual(['a', 'b', 'c']);
    expect(attempt.aboardShips?.map((s) => s.name)).toEqual(['Enterprise', 'Defiant']);
    expect(personnelIds).toEqual(['a', 'b', 'c', 'x', 'y', 'z', 'w', 'p', 'q', 'r']);
    expect(shipIds).toEqual(['ent', 'def']);
    expect(pileAttemptOf(input(undefined)).attempt.aboardShips).toBeUndefined();
  });
});

describe("Alice in Wonderland's Resolve (#3310)", () => {
  it('exchanges the selected personnel for a legal pick: nobody is stopped', () => {
    const r = resolve([ENTERPRISE], ['x', 'y', 'z']);
    expect(r.pending).toBeUndefined();
    expect(r.changes).toEqual([
      { op: 'aboard', ids: ['a', 'b', 'c'], ship: 'ent' },
      { op: 'joinFromShip', ids: ['x', 'y', 'z'], ship: 'ent' },
    ]);
    expect(r.actions?.map((a) => a.kind)).toEqual(['select', 'exchange', 'exchange', 'overcome']);
    expect(r.preview).not.toMatch(/stops/i);
  });

  it('stops the selected personnel with nothing picked, and names the exchange it offers', () => {
    const r = resolve([ENTERPRISE]);
    expect(r.pending).toBeUndefined();
    expect(r.changes).toEqual([{ op: 'stop', ids: ['a', 'b', 'c'] }]);
    expect(r.preview).toMatch(/^Stops (3|all) \(or select 3 personnel aboard Enterprise to exchange\)/);
    expect(r.optional?.candidates).toEqual(['x', 'y', 'z', 'w']);
  });

  it('names no ship when two offer an exchange', () => {
    expect(resolve([ENTERPRISE, DEFIANT]).preview).toMatch(/\(or select 3 personnel aboard one ship to exchange\)/);
  });

  it.each([
    ['two picked', [ENTERPRISE], ['x', 'y'], /^Select 3 personnel to exchange/],
    ['a higher total cost', [ENTERPRISE], ['y', 'z', 'w'], /^The total cost of the personnel to exchange must be 9 or less/],
    ['two ships', [ENTERPRISE, DEFIANT], ['x', 'p', 'q'], /^The personnel to exchange must be aboard one ship/],
  ])('refuses %s: the Resolve waits', (_, ships, selected, preview) => {
    const r = resolve(ships, selected);
    expect(r.pending).toBeDefined();
    expect(r.changes).toEqual([]);
    expect(r.preview).toMatch(preview);
  });

  it.each([
    ['no ship personnel', undefined],
    ['none cheap enough', [{ id: 'ent', name: 'Enterprise', crew: crew(['x', 4], ['y', 4], ['z', 4]) }]],
    ['too few aboard', [{ id: 'ent', name: 'Enterprise', crew: crew(['x', 1], ['y', 1]) }]],
  ])('stops the three with %s, and offers nothing', (_, ships) => {
    const r = resolve(ships);
    expect(r.changes).toEqual([{ op: 'stop', ids: ['a', 'b', 'c'] }]);
    expect(r.preview).not.toMatch(/exchange/);
    expect(r.optional).toBeUndefined();
  });
});

describe("Alice in Wonderland in the bot's search and label", () => {
  it('stops the three with no choice supplied, though an exchange is possible', () => {
    const { attempt } = pileAttemptOf(input([ENTERPRISE]));
    const effects: PlayEffect[] = [];
    const result = playPileStack(attempt, [REGISTRY.get(ALICE)!], seededRandom(1), undefined, 0, { effects: (e) => effects.push(e) });
    expect(result.stopped).toBe(3);
    expect(effects.some((e) => e.op === 'aboard' || e.op === 'joinFromShip')).toBe(false);
    // With no recorder, as the search plays.
    expect(playPileStack(attempt, [REGISTRY.get(ALICE)!], seededRandom(1)).stopped).toBe(3);
  });
});
