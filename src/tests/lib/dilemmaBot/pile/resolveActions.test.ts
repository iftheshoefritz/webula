// Issue #2059: a dilemma's Resolve as an ordered list of actions (Execute Orders › Facing Dilemmas, p. 11;
// Glossary › attempting missions, 3.i and 4.a, p. 16), and a re-play from a progress that keeps the
// actions already applied.
import { PileAction, PileResolve, PileResolveWhere, isPileAction, pileResolveOf } from '../../../../lib/dilemmaBot/pile/resolve';
import { PileCardRow, PileTableInput, pileAttemptOf } from '../../../../lib/dilemmaBot/pile/tableAttempt';

const mission: PileCardRow = {
  type: 'mission',
  name: 'mission p',
  originalName: 'Mission p',
  missiontype: 'p',
  skills: 'Physics',
  points: 35,
  span: 3,
};
const IDS = ['card-1', 'card-2', 'card-3', 'card-4'];
const inRow = (): PileResolveWhere => ({ at: 'row', stopped: false });

// A fresh attempt for every play, as `revealedPlayOf` builds one: the play caches profiles by attempt.
function resolve(
  title: string,
  skills: string[],
  options: { revealPicks?: string[][]; applied?: PileAction[]; integrity?: number } = {},
): PileResolve {
  const input: PileTableInput = {
    cards: IDS.map((id, i) => ({
      id,
      card: {
        type: 'personnel',
        name: `p${i}`,
        originalName: `P${i}`,
        skills: skills[i],
        integrity: options.integrity ?? 5,
        cunning: 5,
        strength: 5,
        cost: 2,
      },
    })),
    mission,
    placedOn: [],
    underMission: [],
    missions: [{ mission }],
    hand: [],
    discard: [],
    turn: 3,
  };
  const { attempt, personnelIds } = pileAttemptOf(input);
  const { revealPicks, applied } = options;
  return pileResolveOf({ originalName: title }, attempt, {
    personnelIds,
    snapshotIds: IDS,
    where: inRow,
    ...(revealPicks ? { revealPicks } : {}),
    ...(applied ? { applied } : {}),
  });
}

function actionsOf(r: PileResolve): PileAction[] {
  if (!r.resolvable) throw new Error(r.reason);
  return r.actions ?? [];
}

const kinds = (r: PileResolve) => actionsOf(r).map((a) => a.kind);
const PLAIN = IDS.map(() => 'Physics');

describe('the actions of a dilemma (#2059)', () => {
  it('lists an all-stop as one stop of every personnel, then the overcome', () => {
    const r = resolve('No Kill I', PLAIN);
    expect(actionsOf(r)).toEqual([
      { kind: 'stop', op: 'stop', ids: IDS },
      { kind: 'overcome', ids: [] },
    ]);
  });

  it('lists a random kill as the select, the kill, then the overcome', () => {
    const r = resolve('Environmental Contaminants', PLAIN, { revealPicks: [['card-2', 'card-4']] });
    expect(actionsOf(r)).toEqual([
      { kind: 'select', ids: ['card-2', 'card-4'] },
      { kind: 'kill', op: 'kill', ids: ['card-2', 'card-4'] },
      { kind: 'overcome', ids: [] },
    ]);
  });

  it('lists a dilemma with a check as the select, the check, the kill, then the overcome', () => {
    const r = resolve('Emergency Surgery', PLAIN, { revealPicks: [['card-1', 'card-2', 'card-3']] });
    expect(kinds(r)).toEqual(['select', 'check', 'kill', 'overcome']);
    const check = actionsOf(r)[1];
    expect(check).toEqual({ kind: 'check', ids: ['card-1', 'card-2', 'card-3'], met: [], text: 'Biology or Medical' });
    // The changes and the steps come from the list, as before.
    if (!r.resolvable) return;
    expect(r.changes).toEqual([{ op: 'kill', ids: actionsOf(r)[2].ids }]);
    expect(r.steps).toEqual({
      selects: [['card-1', 'card-2', 'card-3']],
      checks: [{ ids: check.ids, met: [], text: 'Biology or Medical' }],
    });
  });

  it('lists no action for a modifier, a continuous effect (3.i)', () => {
    const r = resolve('Accelerated Aging', PLAIN);
    if (!r.resolvable) throw new Error(r.reason);
    expect(r.modifiers).toBeDefined();
    expect(kinds(r)).toEqual(['overcome']);
  });

  it('reads a saved action, and refuses a malformed one', () => {
    for (const a of actionsOf(resolve('Emergency Surgery', PLAIN, { revealPicks: [['card-1', 'card-2', 'card-3']] })))
      expect(isPileAction(a)).toBe(true);
    expect(isPileAction({ kind: 'dance', ids: [] })).toBe(false);
    expect(isPileAction({ kind: 'check', ids: ['card-1'], met: [1] })).toBe(false);
    expect(isPileAction({ kind: 'place', ids: [], op: 'move' })).toBe(false);
  });
});

describe('a re-play from a progress keeps the applied actions (#2059)', () => {
  // Divergent Goals: "Unless the selected have Anthropology, Geology, and Integrity>17 or your unselected
  // personnel have Biology, Officer, and 2 Transporters, all your personnel are stopped". Two checks.
  const TITLE = 'Divergent Goals';
  const picks = [['card-1', 'card-2', 'card-3']];
  const GAINED = ['Physics Anthropology Geology', 'Physics', 'Physics', 'Biology Officer 2 Transporters'];

  it('keeps an applied check as recorded, and counts a skill gained since for a later check', () => {
    const before = resolve(TITLE, PLAIN, { revealPicks: picks, integrity: 7 });
    expect(kinds(before)).toEqual(['select', 'check', 'check', 'stop', 'overcome']);
    const applied = actionsOf(before).slice(0, 2);
    expect(applied[1]).toMatchObject({ kind: 'check', met: [] });

    // With no progress, the gain meets the first check: no effect.
    const fresh = resolve(TITLE, GAINED, { revealPicks: picks, integrity: 7 });
    expect(actionsOf(fresh)[1]).toMatchObject({ kind: 'check', met: picks[0] });
    expect(kinds(fresh)).toEqual(['select', 'check', 'overcome']);

    // From a progress of the select and the check: the check stays unmet, and the later check reads the gain.
    const after = resolve(TITLE, GAINED, { revealPicks: picks, integrity: 7, applied });
    expect(actionsOf(after).slice(0, 2)).toEqual(applied);
    expect(actionsOf(after)[2]).toMatchObject({ kind: 'check', ids: ['card-4'], met: ['card-4'] });
    expect(kinds(after)).toEqual(['select', 'check', 'check', 'overcome']);
    if (!after.resolvable) return;
    expect(after.changes).toEqual([]);
  });
});
