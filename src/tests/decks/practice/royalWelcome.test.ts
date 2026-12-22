// Issue #2698 (part of #2656): A Royal Welcome's order.
// "Order - Destroy your event that has a cost of 3 or more to make your opponent name a skill (except Acquisition,
// Intelligence, Law, or Telepathy). You may download a personnel who has that skill and place him or her at your
// headquarters mission where that personnel could be played. That personnel is attributes +1 until the end of this turn."
// The interrupt and Earth are the published cards; every other card is invented.
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { chooseSkillOptions } from '../../../app/decks/practice/orders';
import { personnelAttributesOnTable } from '../../../app/decks/practice/attributeModels';
import {
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { orderModelsOf } from '../../../lib/orderModels';
import { cardDefinitionOf } from '../../../lib/cards';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TEXT =
  'Order - Destroy your event that has a cost of 3 or more to make your opponent name a skill (except Acquisition, Intelligence, Law, or Telepathy). You may download a personnel who has that skill and place him or her at your headquarters mission where that personnel could be played. That personnel is attributes +1 until the end of this turn.';
const EXCLUDED = ['Acquisition', 'Intelligence', 'Law', 'Telepathy'];

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', cost: '1', gametext: '', ...row } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, affiliation: string, skills: string, icons = '') =>
  card(id, {
    type: 'personnel',
    name: `invented ${id}`,
    originalName: `Invented ${id}`,
    affiliation,
    skills,
    icons,
    integrity: '5',
    cunning: '5',
    strength: '5',
  });
const event = (id: string, cost: string) => card(id, { type: 'event', name: `invented ${id}`, originalName: `Invented ${id}`, cost });
const WELCOME = card('arw', { type: 'interrupt', name: 'a royal welcome', originalName: 'A Royal Welcome', cost: '0', gametext: TEXT });
// Earth admits [TNG] cards (`printedHeadquartersRule`), not a plain [Rom] personnel.
const EARTH = card('earth', {
  type: 'mission',
  name: 'earth cradle of the federation',
  originalName: 'Earth Cradle of the Federation',
  missiontype: 'h',
});

const DECK = [
  person('medRom', 'romulan', 'Medical'),
  person('medTng', 'federation', 'Medical', '[tng]'),
  person('sciTng', 'federation', 'Science', '[tng]'),
];

function table(core: CardInstance[]): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    hand: [WELCOME],
    core,
    drawDeck: DECK,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? EARTH : null,
      ships: [],
      awayTeam: [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, ...actions: GameAction[]) =>
  actions.reduce((s, a) => gameReducer(s, withShuffleOrders(s.table, a, s.log)), state);
const offered = (state: GameState) => availableOrdersOf(state).some((o) => o.instance.id === 'arw');
const at = (state: GameState, id: string) => {
  const p = state.table.missions[0].awayTeam.find((c) => c.id === id);
  if (!p) throw new Error(`${id} is not at Earth`);
  return personnelAttributesOnTable(state.table, p);
};

describe('A Royal Welcome (#2698)', () => {
  it('quotes its card text and models the whole order', () => {
    expect(cardDefinitionOf('A Royal Welcome')?.abilities.map((a) => a.clause)).toEqual([TEXT]);
    const [row] = orderModelsOf('A Royal Welcome');
    expect(row.cost).toEqual([
      {
        kind: 'destroy',
        of: { kind: 'commanded', test: [{ types: ['event'], costAtLeast: 3 }], text: 'your event that has a cost of 3 or more' },
      },
    ]);
    expect(row.steps.map((s) => s.kind)).toEqual(['chooseValue', 'download', 'modify']);
  });

  it('takes only an event of cost 3 or more for its cost', () => {
    const cheap = initialGameState(table([event('cheap', '2')]));
    expect(run(cheap, { type: 'useOrder', id: 'arw', order: 0, ids: ['cheap'] })).toBe(cheap);
    expect(offered(initialGameState(table([event('costly', '3')])))).toBe(true);
  });

  it('cannot name the four excluded skills', () => {
    const used = run(initialGameState(table([event('costly', '3')])), { type: 'useOrder', id: 'arw', order: 0, ids: ['costly'] });
    expect(used.table.discard.map((c) => c.id)).toEqual(['costly']);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('chooseValue');
    const options = chooseSkillOptions(used.table, 'arw', {
      kind: 'skill',
      exclude: EXCLUDED,
      anySkill: true,
    });
    expect(options).toContain('Medical');
    for (const skill of EXCLUDED) {
      expect(options).not.toContain(skill);
      expect(run(used, { type: 'effectStep', skill })).toBe(used);
    }
  });

  it('downloads only a personnel with the named skill that Earth admits, attributes +1 until the end of the turn', () => {
    const used = run(initialGameState(table([event('costly', '4')])), { type: 'useOrder', id: 'arw', order: 0, ids: ['costly'] });
    const named = run(used, { type: 'effectStep', skill: 'Medical' });
    expect(pendingOrderOf(named)?.stage.lead.kind).toBe('download');
    // Neither a personnel of another skill, nor one that Earth does not admit.
    expect(run(named, { type: 'effectStep', ids: ['sciTng'] })).toBe(named);
    expect(run(named, { type: 'effectStep', ids: ['medRom'] })).toBe(named);
    const done = run(named, { type: 'effectStep', ids: ['medTng'] });
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['medTng']);
    expect(done.table.discard.map((c) => c.id)).toEqual(['costly', 'arw']);
    expect(at(done, 'medTng')).toMatchObject({ integrity: 6, cunning: 6, strength: 6 });
    const text = logEntryText(done.log[0]);
    expect(text).toContain('named Medical for the opponent');
    expect(text).toContain('placed it at Earth');
    expect(text).toContain('made Invented medTng attributes +1');
    const next = { ...done, table: tableReducer(done.table, { type: 'nextTurn' }) };
    expect(at(next, 'medTng')).toMatchObject({ integrity: 5, cunning: 5, strength: 5 });
  });

  it('may download no personnel', () => {
    const used = run(initialGameState(table([event('costly', '3')])), { type: 'useOrder', id: 'arw', order: 0, ids: ['costly'] });
    const named = run(used, { type: 'effectStep', skill: 'Medical' });
    const skipped = run(named, { type: 'effectSkip' });
    expect(pendingOrderOf(skipped)).toBeNull();
    expect(skipped.table.drawDeck.map((c) => c.id)).toEqual(DECK.map((c) => c.id));
  });
});
