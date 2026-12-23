import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { costCandidates } from '../../../app/decks/practice/orders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { orderModelOf } from '../../../lib/orderModels';
import { CARD_DEFINITIONS } from '../../../lib/cards';

// Issue #2737: The Killers Are Here, "Order - Kill your [TOS] Assassin aboard your [TOS] ship to begin an engagement
// involving that ship. If you win, choose an opponent's personnel involved to be killed. Otherwise, destroy this event.
// You may do this only once each turn." The kill is the cost (Glossary › actions › Costs, p. 15); the engagement
// involves the ship of the paid kill; "The engagement involves one of your ships (which must be staffed)" and "You
// cannot begin an engagement at a headquarters mission." (Other Important Rules › Engagements, p. 14). The ships and
// personnel are invented.

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TEXT =
  "Kill your [TOS] Assassin aboard your [TOS] ship to begin an engagement involving that ship. If you win, choose an opponent's personnel involved to be killed. Otherwise, destroy this event. You may do this only once each turn.";
const BY_HAND = "choose an opponent's personnel involved to be killed";

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, icons: string, keywords = ''): CardInstance =>
  card(id, {
    type: 'personnel',
    name: `invented ${id}`,
    originalName: `Invented ${id}`,
    affiliation: 'federation',
    icons,
    keywords,
    skills: 'Security',
    integrity: '5',
    cunning: '5',
    strength: '5',
  });
const ship = (id: string, crew: CardInstance[], icons = '[TOS]'): CardInstance =>
  card(
    id,
    {
      type: 'ship',
      name: `invented ship ${id}`,
      originalName: `Invented Ship ${id}`,
      affiliation: 'federation',
      icons,
      staff: '[Cmd][Stf]',
      range: '7',
      weapons: '8',
      shields: '7',
    },
    { crew },
  );
const mission = (id: string, name: string, missiontype: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype, quadrant: 'a' });
const KILLERS = card('tk', {
  type: 'event',
  name: 'the killers are here',
  originalName: 'The Killers Are Here',
  keywords: 'Maneuver. Paranoia.',
  cost: '2',
  gametext: `Order - ${TEXT}`,
});

// A staffed crew with a [TOS] Assassin who is not needed to staff it.
const ASSASSIN = (id = 'as') => person(id, '[TOS][Stf]', 'Assassin.');
const CREW = (n = '') => [person(`cm${n}`, '[Cmd]'), person(`sf${n}`, '[Stf]')];

// Mission 0 a space mission with `ships`; mission 1 a headquarters with `hqShips`.
function table(ships: CardInstance[], hqShips: CardInstance[] = []): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    core: [KILLERS],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission('m0', 'Invented Nebula', 's') : i === 1 ? mission('hq', 'Earth', 'h') : null,
      ships: i === 0 ? ships : i === 1 ? hqShips : [],
      awayTeam: [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const use = (killed: string): GameAction => ({ type: 'useOrder', id: 'tk', order: 0, ids: [killed] });
const begin = (shipId = 's1'): GameAction => ({ type: 'effectStep', missionIndex: 0, shipId });
const result = (opponentTotal: number): GameAction => ({ type: 'effectStep', opponentTotal });
const next: GameAction = { type: 'effectStep' };
const offered = (s: GameState) => availableOrdersOf(s).some((o) => o.instance.id === 'tk');
const killable = (t: TableState) => costCandidates(t, orderModelOf('The Killers Are Here', 0)!.cost[0], 'tk').map((c) => c.id);
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

describe('The Killers Are Here (#2737)', () => {
  it('models the order with its card text, the kill as its cost, and the once-each-turn limit', () => {
    expect(CARD_DEFINITIONS.find((d) => d.title === 'The Killers Are Here')?.abilities.map((a) => a.clause)).toEqual([`Order - ${TEXT}`]);
    const model = orderModelOf('The Killers Are Here', 0);
    expect(model?.text).toBe(TEXT);
    expect(model?.limit).toBeDefined();
    expect(model?.steps).toEqual([
      {
        kind: 'combat',
        involving: { testText: '[TOS] ship', test: [{ types: ['ship'], icons: ['[tos]'] }], count: 1 },
        engagement: { costShip: true },
        ifWin: [],
        ifWinByHand: BY_HAND,
        otherwise: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
      },
    ]);
  });

  it('kills only a [TOS] Assassin aboard a [TOS] ship that stays staffed, at no headquarters', () => {
    // A non-Assassin, an Assassin with no [TOS], an Assassin aboard a non-[TOS] ship are never candidates.
    const t = table([
      ship('s1', [ASSASSIN(), person('x', '[TOS][Stf]'), person('nt', '[Stf]', 'Assassin.'), ...CREW()]),
      ship('s2', [ASSASSIN('a2'), ...CREW('2')], '[SF]'),
    ]);
    expect(killable(t)).toEqual(['as']);
    expect(offered(initialGameState(t))).toBe(true);
    // The kill would leave the ship unstaffed: no [Stf] but the Assassin.
    const unstaffed = table([ship('s1', [ASSASSIN(), person('cm', '[Cmd]')])]);
    expect(killable(unstaffed)).toEqual([]);
    expect(offered(initialGameState(unstaffed))).toBe(false);
    // The only such ship is at a headquarters mission.
    const atHq = table([], [ship('s1', [ASSASSIN(), ...CREW()])]);
    expect(killable(atHq)).toEqual([]);
    expect(offered(initialGameState(atHq))).toBe(false);
  });

  it('begins an engagement involving the ship of the killed Assassin, and no other', () => {
    const s = initialGameState(table([ship('s1', [ASSASSIN(), ...CREW()]), ship('s2', [ASSASSIN('a2'), ...CREW('2')])]));
    const used = run(s, use('as'));
    expect(ids(used.table.discard)).toEqual(['as']);
    expect(ids(used.table.core)).toEqual(['tk']);
    expect(pendingOrderOf(used)?.ship).toBe('s1');
    // The other [TOS] ship may not begin it.
    expect(run(used, begin('s2')).table).toEqual(used.table);
    const begun = run(used, begin('s1'));
    expect(begun.table.effect?.order?.steps.at(-1)).toMatchObject({ step: 'combat', ships: ['s1'] });
  });

  it('on a win, tells the player to kill an opponent’s personnel by hand; the event stays in the core', () => {
    const s = initialGameState(table([ship('s1', [ASSASSIN(), ...CREW()])]));
    const won = run(s, use('as'), begin(), result(7));
    expect(won.table.effect?.order?.steps.at(-1)).toMatchObject({ result: 'won', total: 8, byHand: BY_HAND });
    expect(logEntryText(won.log.at(-1)!)).toContain(`won the engagement, 8 to 7: by hand, ${BY_HAND}`);
    const done = run(won, next);
    expect(pendingOrderOf(done)).toBeNull();
    expect(ids(done.table.core)).toEqual(['tk']);
    const s1 = done.table.missions[0].ships[0];
    expect([s1.stopped, ...(s1.crew ?? []).map((c) => c.stopped)]).toEqual([true, true, true]);
  });

  it('on a loss or a tie, destroys the event', () => {
    for (const opponent of [9, 8]) {
      const s = initialGameState(table([ship('s1', [ASSASSIN(), ...CREW()])]));
      const after = run(s, use('as'), begin(), result(opponent), next);
      expect(ids(after.table.core)).toEqual([]);
      expect(ids(after.table.discard)).toEqual(['as', 'tk']);
    }
  });

  it('may be used only once each turn, and again the next turn', () => {
    const s = initialGameState(table([ship('s1', [ASSASSIN(), ...CREW()]), ship('s2', [ASSASSIN('a2'), ...CREW('2')])]));
    const done = run(s, use('as'), begin('s1'), result(7), next);
    expect(ids(done.table.core)).toEqual(['tk']);
    expect(offered(done)).toBe(false);
    expect(run(done, use('a2'))).toBe(done);
    const nextTurn = { ...done, table: { ...done.table, turn: done.table.turn + 1 } };
    expect(offered(nextTurn)).toBe(true);
  });
});
