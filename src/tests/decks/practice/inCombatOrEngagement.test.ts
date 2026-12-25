// Issue #3067 (19b-2 of #2758): a personnel and two ships while in combat or an engagement. Satan's Robot Dangerous
// Minion (56V062), I.K.S. Chontay On the Hunt (49V053) and I.K.S. Lukara (1U400), each its row of the card data. The
// combats are Brutal Struggle's and Let Honor Guide You's, the engagement BaH!'s (Other Important Rules › Combat and
// Engagements, pp. 13–14); the other personnel and ships are invented.
import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { personnelAttributesOnTable, shipAttributesOnTable } from '../../../app/decks/practice/attributeModels';
import { tableReadOf } from '../../../app/decks/practice/tableView';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { keywordsOf } from '../../../lib/modifiers';
import { triggerRowsOf } from '../../../lib/triggers';
import { CARD_DEFINITIONS } from '../../../lib/cards';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const ROBOT = "Satan's Robot Dangerous Minion";
const CHONTAY = 'I.K.S. Chontay On the Hunt';
const LUKARA = 'I.K.S. Lukara';

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const real = (id: string, title: string, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: cardData.find((r) => r.originalName === title)!,
  face: 'up',
  ...extra,
});
const person = (id: string, opts: Record<string, unknown> = {}): CardInstance =>
  card(id, {
    type: 'personnel',
    name: `invented ${id}`,
    originalName: `Invented ${id}`,
    affiliation: 'non-aligned',
    species: 'Hologram',
    skills: 'Leadership',
    integrity: '5',
    cunning: '5',
    strength: '5',
    ...opts,
  });
const klingon = (id: string, icons = '[Stf]', opts: Record<string, unknown> = {}) =>
  person(id, { affiliation: 'klingon', species: 'Klingon', icons, keywords: 'Honor.', skills: 'Officer', ...opts });
const ship = (id: string, crew: CardInstance[]): CardInstance =>
  card(
    id,
    {
      type: 'ship',
      name: `invented ship ${id}`,
      originalName: `Invented Ship ${id}`,
      affiliation: 'klingon',
      staff: '[Stf][Stf][Stf]',
      range: '7',
      weapons: '7',
      shields: '7',
    },
    { crew },
  );
const event = (id: string, title: string, text: string) =>
  card(id, { type: 'event', name: title.toLowerCase(), originalName: title, gametext: `Plays in your core. Order - ${text}` });
const BRUTAL = event(
  'bs',
  'Brutal Struggle',
  "Destroy this event to begin combat involving your Leadership personnel. If you win, randomly kill an opponent's personnel involved.",
);
const HONOR = event(
  'lh',
  'Let Honor Guide You',
  "Destroy this event to begin combat involving your [Kli] Honor personnel. If you win, randomly kill an opponent's personnel involved.",
);
const BAH = event(
  'bah',
  'BaH!',
  'Destroy this event to begin an engagement involving your [Kli] ship. That ship is Weapons +1. If you win, score 10 points.',
);
const mission = (id: string, missiontype: string) =>
  card(id, { type: 'mission', name: `invented world ${id}`, originalName: `Invented World ${id}`, missiontype, quadrant: 'a' });

const table = (slots: { awayTeam?: CardInstance[]; ships?: CardInstance[] }[], core: CardInstance[]): TableState => ({
  ...initialTableState,
  segment: 'orders',
  core,
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: slots[i] ? mission(`m${i}`, slots[i].ships?.length && !slots[i].awayTeam?.length ? 's' : 'p') : null,
    ships: slots[i]?.ships ?? [],
    awayTeam: slots[i]?.awayTeam ?? [],
    underMission: [],
  })),
});

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const begin = (t: TableState, id: string, at: GameAction = { type: 'effectStep', missionIndex: 0 }) =>
  run(initialGameState(t), { type: 'useOrder', id, order: 0 }, at);
const enter = (opponentTotal: number): GameAction => ({ type: 'effectStep', opponentTotal });
const resultOf = (s: GameState) => s.table.effect?.order?.steps.at(-1);
const inPlay = (t: TableState, id: string) =>
  t.missions.flatMap((m) => [...m.awayTeam, ...m.ships, ...m.ships.flatMap((s) => s.crew ?? [])]).find((c) => c.id === id)!;
const strengthOf = (t: TableState, id: string) => personnelAttributesOnTable(t, inPlay(t, id)).strength;
const weaponsOf = (t: TableState, id: string) => shipAttributesOnTable(t, inPlay(t, id)).weapons;

const quotes = (title: string, clause: string) => {
  expect(CARD_DEFINITIONS.find((d) => d.title === title)?.abilities.map((a) => a.clause)).toContain(clause);
  expect(cardData.find((r) => r.originalName === title)!.gametext).toContain(clause.toLowerCase());
};

describe("Satan's Robot Dangerous Minion (#3067)", () => {
  const STRENGTH = 'While in combat, each of your Holograms present is Strength +1.';
  const GAIN = 'If this personnel is present with three or more Holograms, it gains Hand Weapon.';

  it('quotes its two clauses', () => {
    quotes(ROBOT, STRENGTH);
    quotes(ROBOT, GAIN);
  });

  it('is Strength +1 to each Hologram present, itself too, while the combat is in progress, in the total', () => {
    const team = [real('r', ROBOT), person('h'), person('x', { species: 'Human' })];
    const t = table([{ awayTeam: team }], [BRUTAL]);
    // Not in combat: printed.
    expect([strengthOf(t, 'r'), strengthOf(t, 'h'), strengthOf(t, 'x')]).toEqual([10, 5, 5]);
    const combat = begin(t, 'bs');
    expect(tableReadOf(combat.table).view.inCombat?.personnel.sort()).toEqual(['h', 'r', 'x']);
    expect([strengthOf(combat.table, 'r'), strengthOf(combat.table, 'h'), strengthOf(combat.table, 'x')]).toEqual([11, 6, 5]);
    // 11 + 6 + 5 against 21.
    expect(resultOf(run(combat, enter(21)))).toMatchObject({ step: 'combatResult', total: 22, result: 'won' });
  });

  it('gains Hand Weapon while present with three other Holograms, a stopped one too, in or out of combat', () => {
    const keywords = (t: TableState) =>
      keywordsOf(
        tableReadOf(t).view,
        tableReadOf(t).view.missions[0].awayTeam.find((c) => c.id === 'r')!,
      );
    const three = table([{ awayTeam: [real('r', ROBOT), person('a'), person('b'), { ...person('c'), stopped: true }] }], []);
    expect(keywords(three)).toContain('hand weapon');
    // Two Holograms and a Human: "present with three or more Holograms" counts the others, not itself (Present, p. 13).
    const two = table([{ awayTeam: [real('r', ROBOT), person('a'), person('b'), person('c', { species: 'Human' })] }], []);
    expect(keywords(two)).not.toContain('hand weapon');
    // The gain is its own: an other Hologram gains nothing.
    const other = tableReadOf(three).view.missions[0].awayTeam.find((c) => c.id === 'a')!;
    expect(keywordsOf(tableReadOf(three).view, other)).not.toContain('hand weapon');
  });
});

describe('I.K.S. Chontay On the Hunt (#3067)', () => {
  const CLAUSE = 'While this ship is in an engagement, it is Weapons +1.';
  const crew = () => [klingon('a', '[Cmd]'), klingon('b'), klingon('c')];

  it('quotes its clause', () => quotes(CHONTAY, CLAUSE));

  it('is Weapons +1 while an engagement in progress involves it, in the total, and printed in combat', () => {
    const chontay = real('k1', CHONTAY, { crew: crew() });
    const t = table([{ ships: [chontay] }], [BAH]);
    expect(weaponsOf(t, 'k1')).toBe(7);
    const engagement = begin(t, 'bah', { type: 'effectStep', missionIndex: 0, shipId: 'k1' });
    expect(tableReadOf(engagement.table).view.inEngagement?.ships).toEqual(['k1']);
    // Its own +1, and BaH!'s "That ship is Weapons +1".
    expect(weaponsOf(engagement.table, 'k1')).toBe(9);
    expect(resultOf(run(engagement, enter(8)))).toMatchObject({ total: 9, result: 'won' });
    // An invented ship of the same Weapons totals one less.
    const plain = begin(table([{ ships: [ship('k1', crew())] }], [BAH]), 'bah', { type: 'effectStep', missionIndex: 0, shipId: 'k1' });
    expect(resultOf(run(plain, enter(8)))).toMatchObject({ total: 8, result: 'tied' });
    // A combat of its crew is no engagement.
    const combat = begin(table([{ ships: [real('k1', CHONTAY, { crew: crew() })] }], [HONOR]), 'lh', {
      type: 'effectStep',
      missionIndex: 0,
      shipId: 'k1',
    });
    expect(tableReadOf(combat.table).view.inCombat).toBeDefined();
    expect(weaponsOf(combat.table, 'k1')).toBe(7);
  });
});

describe('I.K.S. Lukara (#3067)', () => {
  const CLAUSE = "While your [Kli] personnel at this mission is in combat, you may add this ship's Weapons to your total Strength.";
  const lukara = (id = 'l') => real(id, LUKARA, { crew: [] });
  const offers = (s: GameState) => pendingTriggersOf(s).map((o) => o.name);
  const use = (s: GameState) => {
    const offer = pendingTriggersOf(s).find((o) => o.name === LUKARA);
    expect(offer).toBeDefined();
    return run(s, { type: 'useTrigger', target: offer!.target });
  };

  it('quotes its clause, a "may" row of the ship on the table during a combat', () => {
    quotes(LUKARA, CLAUSE);
    expect(CARD_DEFINITIONS.find((d) => d.title === LUKARA)?.abilities.map((a) => a.opens)).toEqual([
      { while: 'personnelInCombat', during: 'inCombat' },
    ]);
    expect(triggerRowsOf(LUKARA).map((r) => [r.source, r.event.kind, r.may])).toEqual([['table', 'inCombat', true]]);
  });

  it('adds its Weapons as the table reads them to the total of a combat of a [Kli] personnel at its mission, once', () => {
    const t = table([{ awayTeam: [klingon('a'), klingon('b')], ships: [lukara()] }], [HONOR]);
    expect(offers(initialGameState(t))).toEqual([]);
    const combat = begin(t, 'lh');
    expect(offers(combat)).toEqual([LUKARA]);
    const used = use(combat);
    expect(pendingTriggerOf(used)?.stage.lead).toMatchObject({ kind: 'modify', of: { kind: 'combatTotal' }, byOwnAttribute: 'weapons' });
    const added = run(used, { type: 'effectStep' });
    expect(pendingTriggerOf(added)).toBeNull();
    expect(logEntryText(added.log.at(-1)!)).toContain('added 8 Strength of I.K.S. Lukara to the total of the combat');
    // Once each combat: the ship stays in play, and is not offered again.
    expect(offers(added)).toEqual([]);
    // 5 + 5 + 8 against 17.
    expect(resultOf(run(added, enter(17)))).toMatchObject({ total: 18, added: 8, result: 'won' });
    // Skipped, it adds nothing.
    expect(resultOf(run(combat, enter(17)))).toMatchObject({ total: 10, result: 'lost' });
  });

  it('is not offered for a combat at another mission, or with no [Kli] personnel in it', () => {
    const elsewhere = table([{ awayTeam: [klingon('a')] }, { ships: [lukara()] }], [HONOR]);
    expect(offers(begin(elsewhere, 'lh'))).toEqual([]);
    const holograms = table([{ awayTeam: [person('h')], ships: [lukara()] }], [BRUTAL]);
    expect(offers(begin(holograms, 'bs'))).toEqual([]);
  });
});
