// Issue #3066 (19b-1 of #2758): four Hand Weapons, "While in combat, each of your … personnel present is Strength +1."
// Vidiian Harvester (63V007), Bajoran Phaser Pistol (1U062), Resistance Rifle (23V013) and TR-116 Rifle (41V008), each
// its row of the card data, in an away team whose combat Just Like Old Times begins (#2649). "The combat involves all of
// your unstopped personnel there" (Other Important Rules › Combat, p. 13), here the Bajoran Resistance ones; the
// personnel are invented. A combat is not an engagement (Combat and Engagements, pp. 13–14).
import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { personnelAttributesOnTable } from '../../../app/decks/practice/attributeModels';
import { tableReadOf } from '../../../app/decks/practice/tableView';
import { CARD_DEFINITIONS } from '../../../lib/cards';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, opts: Record<string, unknown> = {}): CardInstance =>
  card(id, {
    type: 'personnel',
    name: `invented ${id}`,
    originalName: `Invented ${id}`,
    affiliation: 'bajoran',
    species: 'Bajoran',
    keywords: 'Bajoran Resistance.',
    skills: 'Officer',
    integrity: '5',
    cunning: '5',
    strength: '5',
    ...opts,
  });
const weapon = (title: string): CardInstance => ({
  id: 'w',
  card: cardData.find((r) => r.originalName === title)!,
  face: 'up',
});
const mission = card('m0', { type: 'mission', name: 'invented world', originalName: 'Invented World', missiontype: 'p', quadrant: 'a' });
const jlot = card('j', {
  type: 'event',
  name: 'just like old times',
  originalName: 'Just Like Old Times',
  gametext:
    'Plays in your core. Order - Destroy this event to begin combat involving your Bajoran Resistance personnel. If you win, score 15 points.',
});

const table = (team: CardInstance[]): TableState => ({
  ...initialTableState,
  segment: 'orders',
  core: [jlot],
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i === 0 ? mission : null,
    ships: [],
    awayTeam: i === 0 ? team : [],
    underMission: [],
  })),
});

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const begun = (team: CardInstance[]) =>
  run(initialGameState(table(team)), { type: 'useOrder', id: 'j', order: 0 }, { type: 'effectStep', missionIndex: 0 });
const enter = (opponentTotal: number): GameAction => ({ type: 'effectStep', opponentTotal });
const resultOf = (s: GameState) => s.table.effect?.order?.steps.at(-1);
const strengthOf = (t: TableState, id: string) =>
  personnelAttributesOnTable(
    t,
    t.missions[0].awayTeam.find((c) => c.id === id)!,
  ).strength;

const CARDS: [title: string, clause: string, member: Record<string, unknown>, other: Record<string, unknown>][] = [
  [
    'Vidiian Harvester',
    'While in combat, each of your [Vid] personnel present is Strength +1.',
    { affiliation: 'vidiian' },
    { affiliation: 'federation' },
  ],
  ['Bajoran Phaser Pistol', 'While in combat, each of your [Baj] personnel present is Strength +1.', {}, { affiliation: 'federation' }],
  [
    'Resistance Rifle',
    'While in combat, each of your Bajoran Resistance personnel present is Strength +1.',
    {},
    // Not Bajoran Resistance, so Just Like Old Times does not involve it either.
    { keywords: '' },
  ],
  [
    'TR-116 Rifle',
    'While in combat, each of your [Fed] Treachery personnel present is Strength +1.',
    { affiliation: 'federation', skills: 'Treachery' },
    { affiliation: 'federation', skills: 'Officer' },
  ],
];

describe.each(CARDS)('%s (#3066)', (title, clause, member, other) => {
  it('quotes its clause', () => {
    const definition = CARD_DEFINITIONS.find((d) => d.title === title);
    expect(definition?.abilities.map((a) => a.clause)).toContain(clause);
    expect(cardData.find((r) => r.originalName === title)!.gametext).toContain(clause.toLowerCase().slice(0, 40));
  });

  it('is Strength +1 to each such personnel present while the combat is in progress, in the total of the result', () => {
    const team = [person('a', member), person('b', other), weapon(title)];
    // Not in combat: no change.
    expect(strengthOf(table(team), 'a')).toBe(5);
    const combat = begun(team);
    expect(strengthOf(combat.table, 'a')).toBe(6);
    expect(strengthOf(combat.table, 'b')).toBe(5);
    // The total of the result stage reads it: 6 (and 5 when b is involved) against 6.
    const involved = (combat.table.effect?.order?.steps[0] as { involved: string[] }).involved;
    const total = 6 + (involved.includes('b') ? 5 : 0);
    expect(resultOf(run(combat, enter(6)))).toMatchObject({ step: 'combatResult', total });
    // Without the weapon, one less.
    const bare = begun([person('a', member), person('b', other)]);
    expect(resultOf(run(bare, enter(6)))).toMatchObject({ total: total - 1 });
  });
});

describe('in combat (#3066)', () => {
  const team = [person('a'), weapon('Bajoran Phaser Pistol')];

  it('holds for the involved personnel until the combat ends, and not after', () => {
    const combat = begun(team);
    expect(tableReadOf(combat.table).view.inCombat).toEqual({ personnel: ['a'], ships: [] });
    expect(tableReadOf(combat.table).view.inEngagement).toBeUndefined();
    // The result, then each stage to the end of the order: the end of combat stops the personnel.
    let ended = run(combat, enter(1));
    for (let i = 0; i < 5 && ended.table.effect?.order; i++) ended = run(ended, { type: 'effectStep' });
    expect(ended.table.effect?.order).toBeFalsy();
    expect(tableReadOf(ended.table).view.inCombat).toBeUndefined();
    expect(strengthOf(ended.table, 'a')).toBe(5);
  });

  it('does not hold in an engagement', () => {
    const combat = begun(team);
    const order = combat.table.effect!.order!;
    const engagement: TableState = {
      ...combat.table,
      effect: { ...combat.table.effect!, order: { ...order, steps: [{ ...order.steps[0], ships: ['ship'] } as (typeof order.steps)[0]] } },
    };
    expect(tableReadOf(engagement).view.inEngagement).toEqual({ personnel: ['a'], ships: ['ship'] });
    expect(tableReadOf(engagement).view.inCombat).toBeUndefined();
    expect(strengthOf(engagement, 'a')).toBe(5);
  });
});
