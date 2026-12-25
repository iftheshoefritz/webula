// Issue #3062 (19a-2 of #2831): a win of an engagement places the top card of the dilemma pile beneath a mission, the
// shape of Ja'chuq (#2734). "The player with the higher total is the winner. If the totals are tied, there is no winner."
// (Other Important Rules › Combat and Engagements, p. 14.) On the solo table the dilemma pile is the one there is, the
// bot's in a bot game. The engagement is BaH!'s (#2650); the cards under test are their real rows of the card data, every
// other card is invented.
import { renderHook } from '@testing-library/react';
import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const real = (id: string, name: string): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up' };
};
// An invented [Kli] personnel; 'of' has [Cmd], so a crew of 'of' and 'st' staffs the ship.
const person = (id: string): CardInstance =>
  card(id, {
    type: 'personnel',
    name: `invented ${id}`,
    originalName: `Invented ${id}`,
    affiliation: 'klingon',
    icons: id === 'of' ? '[Cmd]' : '[Stf]',
    skills: 'Security',
    cost: '2',
    integrity: '5',
    cunning: '5',
    strength: '5',
  });
const mission = (id: string, name: string, missiontype: string, points = '30') =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype, quadrant: 'a', points });
const dilemma = (id: string): CardInstance => ({
  ...card(id, { type: 'dilemma', name: `dilemma ${id}`, originalName: `Dilemma ${id}` }),
  face: 'down',
});
const BAH = card('bah', {
  type: 'event',
  name: 'bah!',
  originalName: 'BaH!',
  keywords: 'Maneuver.',
  gametext:
    'Plays in your core. Order - Destroy this event to begin an engagement involving your [Kli] ship. That ship is Weapons +1. If you win, score 10 points.',
});

// Mission 0 a planet worth `points0`, 1 a headquarters, 2 a space mission with a staffed [Kli] ship of `crew`, and 3
// the mission `third`, a planet worth 30 by default.
function table(opts: { crew: CardInstance[]; points0?: string; third?: CardInstance }): TableState {
  const ship = card(
    'k1',
    {
      type: 'ship',
      name: 'invented ship',
      originalName: 'Invented Ship',
      affiliation: 'klingon',
      staff: '[Cmd][Stf]',
      range: '7',
      weapons: '8',
      shields: '7',
    },
    { crew: opts.crew },
  );
  const missions = [
    mission('m0', 'Invented Planet', 'p', opts.points0),
    mission('hq', 'Invented Headquarters', 'h', '0'),
    mission('m2', 'Invented Nebula', 's'),
    opts.third ?? mission('m3', 'Invented Moon', 'p'),
  ];
  return {
    ...initialTableState,
    segment: 'orders',
    core: [BAH],
    dilemmaPile: [dilemma('d1'), dilemma('d2')],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: missions[i] ?? null,
      ships: i === 2 ? [ship] : [],
      awayTeam: [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const next: GameAction = { type: 'effectStep' };
// An engagement of BaH! with ship k1 at mission 2; the ship's Weapons 9 (8 + 1) against `opponent`.
const engagement = (t: TableState, opponent: number): GameState => {
  const begun = run(initialGameState(t), { type: 'useOrder', id: 'bah', order: 0 }, { type: 'effectStep', missionIndex: 2, shipId: 'k1' });
  const after = run(begun, { type: 'effectStep', opponentTotal: opponent });
  return run(after, ...(opponent < 9 ? [next, next] : [next]));
};
const offers = (s: GameState) => pendingTriggersOf(s).map((o) => o.name);
const use = (s: GameState, name: string): GameState => {
  const offer = pendingTriggersOf(s).find((o) => o.name === name);
  expect(offer).toBeDefined();
  return run(s, { type: 'useTrigger', target: offer!.target });
};
const finish = (s: GameState): GameState => {
  let done = s;
  while (done.table.effect) done = run(done, next);
  return done;
};
const quotes = (title: string, clause: string) => cardDefinitionOf(title)?.abilities.some((a) => a.clause === clause);
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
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
type BeneathPanel = { step: string; atText: string; picked?: number; missions: { index: number }[] };

describe('Delta Pavonis Secure Expansion (#3062)', () => {
  const NAME = 'Delta Pavonis Secure Expansion';
  const CLAUSE =
    'When you win an engagement, the player to your left places the top card of his or her dilemma pile face up beneath this mission.';
  const crew = [person('of'), person('st')];
  const withDelta = () => table({ crew, third: real('dp', NAME) });

  it('quotes its clause, a row of the mission card at the result of an engagement, not a "may"', () => {
    expect(quotes(NAME, CLAUSE)).toBe(true);
    expect(triggerRowsOf(NAME).map((r) => [r.source, r.event.kind, r.may])).toEqual([['mission', 'engagementResult', false]]);
  });

  it('places the top dilemma face up beneath this mission, with no pick, on a win at another mission', () => {
    const done = engagement(withDelta(), 1);
    expect(offers(done)).toEqual([NAME]);
    const used = use(done, NAME);
    // The panel offers this mission alone, picked already.
    const panel = panelOf(used).triggerStep as unknown as BeneathPanel;
    expect(panel).toMatchObject({ step: 'placeShip', atText: 'this mission', picked: 3 });
    expect(panel.missions.map((m) => m.index)).toEqual([3]);
    const placed = finish(used);
    expect(placed.table.missions[3].underMission.map((c) => [c.id, c.face])).toEqual([['d1', 'up']]);
    expect(ids(placed.table.dilemmaPile)).toEqual(['d2']);
  });

  it('is not offered on a loss or a tie', () => {
    expect(offers(engagement(withDelta(), 12))).toEqual([]);
    expect(offers(engagement(withDelta(), 9))).toEqual([]);
  });
});

describe('Nine of Seventeen Multiplexor Drone (#3062)', () => {
  const NAME = 'Nine of Seventeen Multiplexor Drone';
  const CLAUSE =
    'When you win an engagement involving this personnel, the opponent on your left must place the top card of his or her dilemma pile beneath your mission worth 50 or more points.';

  it('quotes its clause, a row of the table at the result of an engagement, not a "may"', () => {
    expect(quotes(NAME, CLAUSE)).toBe(true);
    expect(triggerRowsOf(NAME).map((r) => [r.source, r.event.kind, r.may])).toEqual([['table', 'engagementResult', false]]);
  });

  it('places the top dilemma beneath the picked mission worth 50 or more, never one worth less', () => {
    const done = engagement(table({ crew: [real('n9', NAME), person('of')], points0: '50' }), 1);
    expect(offers(done)).toEqual([NAME]);
    const used = use(done, NAME);
    const panel = panelOf(used).triggerStep as unknown as BeneathPanel;
    expect(panel.missions.map((m) => m.index)).toEqual([0]);
    // Mission 3 is worth 30: refused.
    expect(run(used, { type: 'effectStep', missionIndex: 3 }).table).toBe(used.table);
    const placed = finish(run(used, { type: 'effectStep', missionIndex: 0 }));
    expect(ids(placed.table.missions[0].underMission)).toEqual(['d1']);
    expect(ids(placed.table.dilemmaPile)).toEqual(['d2']);
  });

  it('places nothing with no mission worth 50 or more', () => {
    const placed = finish(use(engagement(table({ crew: [real('n9', NAME), person('of')] }), 1), NAME));
    expect(placed.table.missions.every((m) => m.underMission.length === 0)).toBe(true);
    expect(ids(placed.table.dilemmaPile)).toEqual(['d1', 'd2']);
  });

  it('is not offered when he is not involved, nor on a loss', () => {
    expect(offers(engagement(table({ crew: [person('of'), person('st')], points0: '50' }), 1))).toEqual([]);
    expect(offers(engagement(table({ crew: [real('n9', NAME), person('of')], points0: '50' }), 12))).toEqual([]);
  });
});

describe('Kerla Military Advisor (#3062)', () => {
  const NAME = 'Kerla Military Advisor';
  const CLAUSE =
    "When you win an engagement involving this personnel, you may place him on the bottom of his owner's deck to choose one of your non-headquarters missions. The player on your left places the top card of his or her dilemma pile beneath that mission.";
  const withKerla = () => ({ ...table({ crew: [real('ke', NAME), person('of')] }), drawDeck: [person('dd')] });

  it('quotes its clause, a "may" of the table whose use cost places him on the bottom of the deck', () => {
    expect(quotes(NAME, CLAUSE)).toBe(true);
    expect(triggerRowsOf(NAME).map((r) => [r.source, r.event.kind, r.may, r.useCost])).toEqual([
      ['table', 'engagementResult', true, [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeckBottom' } }]],
    ]);
  });

  it('places him on the bottom of the deck, then the top dilemma beneath the picked non-headquarters mission', () => {
    const done = engagement(withKerla(), 1);
    expect(offers(done)).toEqual([NAME]);
    let used = use(done, NAME);
    while (used.table.effect && !used.table.drawDeck.some((c) => c.id === 'ke')) used = run(used, next);
    expect(ids(used.table.drawDeck)).toEqual(['dd', 'ke']);
    // The pick still finds its missions after he left play: never the headquarters (1).
    const panel = panelOf(used).triggerStep as unknown as BeneathPanel;
    expect(panel.missions.map((m) => m.index)).toEqual([0, 2, 3]);
    expect(run(used, { type: 'effectStep', missionIndex: 1 }).table).toBe(used.table);
    const placed = finish(run(used, { type: 'effectStep', missionIndex: 3 }));
    expect(ids(placed.table.missions[3].underMission)).toEqual(['d1']);
    expect(ids(placed.table.dilemmaPile)).toEqual(['d2']);
  });

  it('is skippable, and not offered when he is not involved, nor on a tie', () => {
    const done = engagement(withKerla(), 1);
    const offer = pendingTriggersOf(done).find((o) => o.name === NAME)!;
    const skipped = run(done, { type: 'skipTrigger', target: offer.target });
    expect(ids(skipped.table.missions[2].ships[0].crew ?? [])).toContain('ke');
    expect(offers(engagement(table({ crew: [person('of'), person('st')] }), 1))).toEqual([]);
    expect(offers(engagement(withKerla(), 9))).toEqual([]);
  });
});
