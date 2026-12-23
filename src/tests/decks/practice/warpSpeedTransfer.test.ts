// Issue #2674 (part B of #2612). Warp Speed Transfer: "While your personnel aboard a ship are facing a dilemma, move your
// staffed ship to that mission from a different mission and place one of your personnel aboard that ship aboard the
// ship attempting the mission. That personnel joins the mission attempt." An interrupt of the hand at the facing of a
// dilemma, on the table of `?fixture=bot-resolve-becalmed`: Becalmed revealed at Bilana System (slot 2), faced by the
// crew of the attempting ship. The interrupt is the real card; the second ship and its crew are invented.
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { abilityOfClause } from '../../../lib/modelCoverage';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealBotFixture, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TITLE = 'Warp Speed Transfer';
const TEXT =
  'While your personnel aboard a ship are facing a dilemma, move your staffed ship to that mission from a different mission and place one of your personnel aboard that ship aboard the ship attempting the mission. That personnel joins the mission attempt.';

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));
const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', cost: '1', gametext: '', ...row } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, stopped = false): CardInstance => ({
  ...card(id, { type: 'personnel', name: `invented ${id}`, originalName: `Invented ${id}`, integrity: '5', cunning: '5', strength: '5' }),
  ...(stopped ? { stopped: true } : {}),
});
const ship = (id: string, crew: CardInstance[]): CardInstance => ({
  ...card(id, { type: 'ship', name: `invented ship ${id}`, originalName: `Invented Ship ${id}`, range: '7' }),
  crew,
});

// The becalmed table with `ships` added to the ship row of their slots.
const deal = (ships: Record<number, CardInstance[]> = {}, edit: (t: TableState) => TableState = (t) => t): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-resolve-becalmed', true, { hand: rowsOf(TITLE) });
  const withShips = { ...table, missions: table.missions.map((m, i) => ({ ...m, ships: [...m.ships, ...(ships[i] ?? [])] })) };
  return initialGameState(edit(withShips));
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const press = (s: GameState) => run(s, botResolveStepOf(s)!.press);
const offersOf = (s: GameState) => pendingTriggersOf(s).filter((o) => o.name === TITLE);
const slotOf = (s: GameState, id: string) => s.table.missions.findIndex((m) => m.ships.some((c) => c.id === id));
const crewOf = (s: GameState, id: string) => s.table.missions.flatMap((m) => m.ships).find((c) => c.id === id)!.crew ?? [];
const attempting = (s: GameState) => attemptingCards(s.table, s.table.attempt!.missionIndex, s.table.attempt!.shipId)!.map((c) => c.id);

describe('Warp Speed Transfer (#2674)', () => {
  // A staffed ship at Moab IV (slot 0), with one unstopped and one stopped personnel aboard, and an unstaffed one there.
  const s = press(deal({ 0: [ship('far', [person('p'), person('q'), person('z', true)]), ship('empty', [])] }));
  const attempted = s.table.attempt!.missionIndex;
  const attemptShip = s.table.attempt!.shipId!;
  const use = (g: GameState) => run(g, { type: 'useTrigger', target: offersOf(g)[0].target });

  it('quotes its text as a "While" trigger row of the hand at the facing of a dilemma', () => {
    const [row] = triggerRowsOf(TITLE);
    expect(row.text).toBe(TEXT);
    expect(row).toMatchObject({ source: 'hand', event: { kind: 'facingDilemma' } });
    expect(cardDefinitionOf(TITLE)!.abilities[0].opens).toEqual({ while: 'personnelFacing', during: 'facingDilemma' });
    expect(abilityOfClause(cardDefinitionOf(TITLE)!, TEXT)).toBeDefined();
  });

  it('is offered while the crew of a ship faces a dilemma, and not in an away-team attempt or outside an attempt', () => {
    expect(offersOf(s)).toHaveLength(1);
    const away: GameState = { ...s, table: { ...s.table, attempt: { ...s.table.attempt!, shipId: undefined } } };
    expect(offersOf(away)).toEqual([]);
    expect(offersOf(initialGameState(dealBotFixture({ hand: rowsOf(TITLE) })))).toEqual([]);
  });

  it('moves a staffed ship from a different mission to the attempted one, and the picked personnel joins the attempt', () => {
    const used = use(s);
    const lead = pendingTriggerOf(used)!.stage.lead;
    expect(lead).toMatchObject({ kind: 'place', of: { kind: 'yourShip' } });
    // The unstaffed ship and the attempting ship itself are refused.
    expect(run(used, { type: 'effectStep', shipId: 'empty' })).toBe(used);
    expect(run(used, { type: 'effectStep', shipId: attemptShip })).toBe(used);
    // The mission is the attempted one, with no pick: another is refused.
    expect(run(used, { type: 'effectStep', shipId: 'far', missionIndex: 1 })).toBe(used);
    const moved = run(used, { type: 'effectStep', shipId: 'far' });
    expect(slotOf(moved, 'far')).toBe(attempted);
    expect(pendingTriggerOf(moved)!.stage.lead).toMatchObject({ kind: 'place', of: { kind: 'placedShipCrew' } });
    // A stopped personnel cannot be picked, nor two, nor none while one can be.
    expect(run(moved, { type: 'effectStep', ids: ['z'] })).toBe(moved);
    expect(run(moved, { type: 'effectStep', ids: ['p', 'q'] })).toBe(moved);
    expect(run(moved, { type: 'effectStep', ids: [] })).toBe(moved);
    const done = run(moved, { type: 'effectStep', ids: ['p'] });
    expect(pendingTriggerOf(done)).toBeNull();
    expect(crewOf(done, attemptShip).map((c) => c.id)).toContain('p');
    expect(attempting(done)).toContain('p');
    expect(crewOf(done, 'far').map((c) => c.id)).toEqual(['q', 'z']);
    expect(done.table.discard.map((c) => c.card?.originalName)).toContain(TITLE);
    const text = logEntryText(done.log.at(-1)!);
    expect(text).toContain('placed Invented Ship far at');
    expect(text).toContain('placed Invented p from Invented Ship far in the mission attempt');
  });

  it('does nothing when no other staffed ship exists', () => {
    const lone = press(deal({ 0: [ship('empty', [])] }));
    const used = use(lone);
    const moved = run(used, { type: 'effectStep' });
    const done = pendingTriggerOf(moved) ? run(moved, { type: 'effectStep', ids: [] }) : moved;
    expect(pendingTriggerOf(done)).toBeNull();
    expect(slotOf(done, 'empty')).toBe(0);
    expect(attempting(done)).toEqual(attempting(lone));
  });
});
