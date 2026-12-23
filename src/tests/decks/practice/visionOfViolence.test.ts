import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { pendingOrderOf, pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { combatKeyOf, strengthCombatOf } from '../../../app/decks/practice/game/combat';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { triggerRowsOf } from '../../../lib/triggers';
import { CARD_DEFINITIONS } from '../../../lib/cards';

// Issue #2655: Vision of Violence, an interrupt of the hand used while a combat waits for its result (Rulebook › Other
// Important Rules › Combat, pp. 13–14). It adds the printed Strength of a [Baj] personnel of the discard pile to the
// player's total of that combat only. The combat is Just Like Old Times' (#2649); the personnel are invented.

const TEXT = 'When your [Baj] personnel is in combat, add the Strength of a [Baj] personnel in your discard pile to your total Strength.';

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, strength: number, opts: Record<string, unknown> = {}, extra: Partial<CardInstance> = {}): CardInstance =>
  card(
    id,
    {
      type: 'personnel',
      name: `invented ${id}`,
      originalName: `Invented ${id}`,
      affiliation: 'bajoran',
      species: 'Bajoran',
      keywords: 'Bajoran Resistance.',
      skills: 'Officer',
      integrity: '5',
      cunning: '5',
      strength: String(strength),
      ...opts,
    },
    extra,
  );
const mission = card('m0', { type: 'mission', name: 'invented world', originalName: 'Invented World', missiontype: 'p', quadrant: 'a' });
const event = (id: string, title: string, text: string) =>
  card(id, { type: 'event', name: title.toLowerCase(), originalName: title, gametext: text });
const jlot = (id: string) =>
  event(
    id,
    'Just Like Old Times',
    'Plays in your core. Order - Destroy this event to begin combat involving your Bajoran Resistance personnel. If you win, score 15 points.',
  );
const vision = (id = 'v') =>
  card(id, {
    type: 'interrupt',
    name: 'vision of violence',
    originalName: 'Vision of Violence',
    cost: '0',
    keywords: 'Prophet.',
    gametext: TEXT,
  });

const table = (
  opts: { team?: CardInstance[]; hand?: CardInstance[]; discard?: CardInstance[]; core?: CardInstance[] } = {},
): TableState => ({
  ...initialTableState,
  segment: 'orders',
  core: opts.core ?? [jlot('j')],
  hand: opts.hand ?? [vision()],
  discard: opts.discard ?? [person('d', 6)],
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: i === 0 ? mission : null,
    ships: [],
    awayTeam: i === 0 ? (opts.team ?? [person('a', 5), person('b', 4)]) : [],
    underMission: [],
  })),
});

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const begin = (s: GameState, id = 'j') => run(s, { type: 'useOrder', id, order: 0 }, { type: 'effectStep', missionIndex: 0 });
const begun = (t: TableState) => begin(initialGameState(t));
const offers = (s: GameState) => pendingTriggersOf(s).map((o) => o.name);
const use = (s: GameState): GameState => {
  const offer = pendingTriggersOf(s).find((o) => o.name === 'Vision of Violence');
  expect(offer).toBeDefined();
  return run(s, { type: 'useTrigger', target: offer!.target });
};
const pick = (...ids: string[]): GameAction => ({ type: 'effectStep', ids });
const enter = (opponentTotal: number): GameAction => ({ type: 'effectStep', opponentTotal });
const resultOf = (s: GameState) => s.table.effect?.order?.steps.at(-1);

describe('Vision of Violence (#2655)', () => {
  it('models the clause as an interrupt of the hand during a combat', () => {
    const definition = CARD_DEFINITIONS.find((d) => d.title === 'Vision of Violence');
    expect(definition?.abilities.map((a) => [a.clause, a.opens])).toEqual([[TEXT, { while: 'personnelInCombat', during: 'inCombat' }]]);
    expect(triggerRowsOf('Vision of Violence').map((r) => [r.source, r.event.kind, r.may])).toEqual([['hand', 'inCombat', true]]);
  });

  it('is offered only while a combat with a [Baj] personnel waits for its result', () => {
    expect(offers(initialGameState(table()))).toEqual([]);
    const combat = begun(table());
    expect(offers(combat)).toEqual(['Vision of Violence']);
    expect(offers(run(combat, enter(3)))).toEqual([]);
    // A Bajoran Resistance personnel of another affiliation begins the combat: no [Baj] personnel is in it.
    const other = begun(table({ team: [person('a', 5, { affiliation: 'federation' })] }));
    expect(pendingOrderOf(other)?.stage.lead).toMatchObject({ kind: 'combat', stage: 'result' });
    expect(offers(other)).toEqual([]);
  });

  it('is not offered in a combat that totals cost', () => {
    const brawl = card('bb', {
      type: 'interrupt',
      name: 'bar brawl',
      originalName: 'Bar Brawl',
      gametext: 'Order - Begin combat involving your three [Pa] Klingon personnel, comparing total cost instead of Strength.',
    });
    const team = ['a', 'b', 'c'].map((id) => person(id, 5, { species: 'Klingon', icons: '[Pa]' }));
    // The same three personnel in a combat of Strength are offered it.
    const strength = begun(table({ team }));
    expect(offers(strength)).toEqual(['Vision of Violence']);
    expect(strengthCombatOf(strength.table)).toMatchObject({ involved: ['a', 'b', 'c'] });
    const cost = begin(initialGameState(table({ team, hand: [brawl, vision()] })), 'bb');
    expect(cost.table.effect?.order?.steps[0]).toMatchObject({ step: 'combat', compare: 'cost' });
    expect(offers(cost)).toEqual([]);
    expect(strengthCombatOf(cost.table)).toBeNull();
  });

  it('adds the Strength of the picked personnel to the total, so a loss becomes a win, and leaves it in the discard pile', () => {
    // 5 + 4 against 12 is a loss; with 6 more it is a win.
    expect(resultOf(run(begun(table()), enter(12)))).toMatchObject({ total: 9, result: 'lost' });
    const used = use(
      begun(
        table({ discard: [person('d', 6), person('k', 7, { affiliation: 'klingon' }), person('x', 8, {}, { removedFromGame: true })] }),
      ),
    );
    expect(pendingTriggerOf(used)?.stage.lead).toMatchObject({ kind: 'modify', of: { kind: 'combatTotal' } });
    // No other offer stands while the pick waits, and a card that is no [Baj] personnel of the pile, or none, is refused.
    expect(offers(used)).toEqual([]);
    for (const wrong of [pick('k'), pick('x'), pick('a'), pick()]) expect(run(used, wrong)).toBe(used);
    const added = run(used, pick('d'));
    expect(pendingTriggerOf(added)).toBeNull();
    expect(added.table.discard.map((c) => c.id)).toEqual(['d', 'k', 'x', 'j', 'v']);
    expect(logEntryText(added.log.at(-1)!)).toContain('added 6 Strength of Invented d to the total of the combat');
    const won = run(added, enter(12));
    expect(resultOf(won)).toMatchObject({ total: 15, added: 6, opponent: 12, result: 'won' });
    expect(logEntryText(won.log.at(-1)!)).toContain('won the combat, 15 to 12 (6 added to the total)');
    let done = won;
    while (done.table.effect?.order) done = run(done, { type: 'effectStep' });
    expect(done.table.score).toBe(15);
    expect(done.table.combatTotals).toBeUndefined();
    expect(done.table.missions[0].awayTeam.map((c) => c.stopped)).toEqual([true, true]);
  });

  it('has no effect with no [Baj] personnel in the discard pile', () => {
    const added = run(use(begun(table({ discard: [] }))), pick());
    expect(added.table.discard.map((c) => c.id)).toEqual(['j', 'v']);
    expect(resultOf(run(added, enter(9)))).toMatchObject({ total: 9, result: 'tied' });
  });

  it('adds for that combat only, once for each copy', () => {
    const start = begun(table({ hand: [vision('v'), vision('w')], core: [jlot('j'), jlot('j2')] }));
    const once = run(use(start), pick('d'));
    expect(offers(once)).toEqual(['Vision of Violence']);
    const twice = run(use(once), pick('d'));
    expect(offers(twice)).toEqual([]);
    let done = run(twice, enter(30));
    expect(resultOf(done)).toMatchObject({ total: 21, added: 12 });
    while (done.table.effect?.order) done = run(done, { type: 'effectStep' });
    // A second combat of the turn with the same personnel, back unstopped, starts with none.
    const fresh = {
      ...done.table,
      missions: done.table.missions.map((m) => ({ ...m, awayTeam: m.awayTeam.map((c) => ({ ...c, stopped: undefined })) })),
    };
    const second = begin({ ...done, table: fresh }, 'j2');
    expect(resultOf(run(second, enter(1)))).toMatchObject({ total: 9 });
  });

  it('keeps its combat after a ship joins, and through an undo and a redo', () => {
    expect(combatKeyOf({ missionIndex: 0, ships: ['s', 't'], involved: ['a', 'b'] })).toBe(
      combatKeyOf({ missionIndex: 0, ships: ['s'], involved: ['a'] }),
    );
    const added = run(use(begun(table())), pick('d'));
    const undone = run(added, { type: 'undo' });
    expect(undone.table.combatTotals).toBeUndefined();
    const redone = run(undone, { type: 'redo' });
    expect(resultOf(run(redone, enter(12)))).toMatchObject({ total: 15, result: 'won' });
  });
});
