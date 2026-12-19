import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { costCandidates, orderCardOf, payableCostOptions } from '../../../app/decks/practice/orders';
import { destroyEvent } from '../../../lib/effectSteps';
import { costPickCount, type CostStep } from '../../../lib/costSteps';
import { orderModelsOf, type OrderModel } from '../../../lib/orderModels';

// Issue #2016: the cost part `discardFromHandChoice`, one of several `discardFromHand` options, each with its own count
// and test, which the player chooses before the cards. Its shape is Dukat Cardassian Representative's, "Discard three
// non-personnel cards (or two [TN] cards) from hand to destroy an event"; the order, its card and the hand are invented.

const COST: CostStep = {
  kind: 'discard',
  of: {
    kind: 'fromHandChoice',
    options: [
      { count: 3, test: [{ types: ['ship', 'equipment', 'event', 'interrupt'] }], text: 'three non-personnel cards' },
      { count: 2, test: [{ icons: ['[tn]'] }], text: 'two [TN] cards' },
    ],
  },
};
const ORDER: OrderModel = {
  title: 'Invented Representative',
  index: 0,
  text: 'Discard three non-personnel cards (or two [TN] cards) from hand to destroy an event.',
  cost: [COST],
  steps: [destroyEvent()],
};

jest.mock('../../../lib/orderModels', () => {
  const actual = jest.requireActual('../../../lib/orderModels');
  const orderModelsOf = (name: string) => (name === 'Invented Representative' ? [ORDER] : actual.orderModelsOf(name));
  return {
    ...actual,
    orderModelsOf,
    orderModelOf: (name: string, index: number) => orderModelsOf(name).find((m: OrderModel) => m.index === index),
  };
});

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', icons: '', ...row } as CardInstance['card'],
  face: 'up',
});
const named = (id: string, type: string, name: string, icons = '') =>
  card(id, { type, name: name.toLowerCase(), originalName: name, icons });
const REP = card('rep', {
  type: 'personnel',
  name: 'invented representative',
  originalName: 'Invented Representative',
  affiliation: 'cardassian',
  integrity: '4',
  cunning: '6',
  strength: '6',
});
const N1 = named('n1', 'event', 'Hand Event');
const N2 = named('n2', 'ship', 'Hand Ship');
const N3 = named('n3', 'equipment', 'Hand Tool');
const T1 = named('t1', 'personnel', 'Rebel Helper', '[TN]');
const T2 = named('t2', 'ship', 'Rebel Ship', '[TN]');
const BANNER = named('banner', 'event', 'Invented Banner');
const planet = card('m0', { type: 'mission', name: 'moab iv', originalName: 'Moab IV', missiontype: 'p', quadrant: 'a' });

function table(hand: CardInstance[] = [N1, N2, N3, T1, T2]): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    hand,
    core: [BANNER],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? planet : null,
      ships: [],
      awayTeam: i === 0 ? [REP] : [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const use = (option: number | undefined, pick: string[]): GameAction => ({
  type: 'useOrder',
  id: 'rep',
  order: 0,
  ids: pick,
  ...(option !== undefined ? { option } : {}),
});

describe('a discard cost with an alternative (#2016)', () => {
  it("gives each option's candidates and count, and none with no option chosen", () => {
    const t = table();
    expect(ids(costCandidates(t, COST, 'rep', undefined, 0))).toEqual(['n1', 'n2', 'n3', 't2']);
    expect(ids(costCandidates(t, COST, 'rep', undefined, 1))).toEqual(['t1', 't2']);
    expect(costCandidates(t, COST, 'rep')).toEqual([]);
    expect([costPickCount(COST, 0), costPickCount(COST, 1), costPickCount(COST)]).toEqual([3, 2, 0]);
  });

  it('offers only the options the hand can pay', () => {
    expect(payableCostOptions(table(), COST, 'rep')).toEqual([0, 1]);
    // Two non-personnel cards: only the [TN] option.
    expect(payableCostOptions(table([N1, T1, T2]), COST, 'rep')).toEqual([1]);
    // One [TN] card: only the non-personnel option.
    expect(payableCostOptions(table([N1, N2, N3, T1]), COST, 'rep')).toEqual([0]);
    expect(payableCostOptions(table([N1, T1]), COST, 'rep')).toEqual([]);
    // The order is offered even so, as a cost of too few cards is: its panel says there is none to choose.
    expect(availableOrdersOf(initialGameState(table([N1, T1]))).map((o) => o.instance.id)).toEqual(['rep']);
  });

  it('refuses a pick with no option, of the wrong count, that mixes the options, or of an option the hand cannot pay', () => {
    const start = initialGameState(table());
    const refused: GameAction[] = [
      use(undefined, ['t1', 't2']),
      use(5, ['t1', 't2']),
      use(-1, ['t1', 't2']),
      use(1, ['t1', 't2', 'n1']),
      use(1, ['t2']),
      use(0, ['n1', 'n2']),
      use(0, ['n1', 'n2', 't1']),
      use(1, ['t1', 'n1']),
      use(0, ['n1', 'n1', 'n2']),
      { type: 'useOrder', id: 'rep', order: 0, picks: [['t1'], ['t2']], option: 1 },
    ];
    for (const action of refused) expect(run(start, action)).toBe(start);
    const short = initialGameState(table([N1, N2, T1, T2]));
    expect(run(short, use(0, ['n1', 'n2', 't2']))).not.toBe(short);
    const noTn = initialGameState(table([N1, N2, N3, T1]));
    expect(run(noTn, use(1, ['t1', 'n1']))).toBe(noTn);
  });

  it('pays the [TN] option, destroys an event, and one undo takes back the cost and the step', () => {
    const start = initialGameState(table());
    const used = run(start, use(1, ['t1', 't2']));
    expect(ids(used.table.hand)).toEqual(['n1', 'n2', 'n3']);
    expect(ids(used.table.discard)).toEqual(['t1', 't2']);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('destroy');
    const done = run(used, { type: 'effectStep', ids: ['banner'] });
    expect(done.table.core).toEqual([]);
    expect(ids(done.table.discard)).toEqual(['t1', 't2', 'banner']);
    expect(done.log).toHaveLength(1);
    expect(logEntryText(done.log[0])).toBe(
      "Used Invented Representative's order: discarded Rebel Helper and Rebel Ship (two [TN] cards), destroyed Invented Banner",
    );
    expect(run(done, { type: 'undo' }).table).toBe(start.table);
  });

  it('pays the non-personnel option and names it in the log', () => {
    const used = run(initialGameState(table()), use(0, ['n1', 't2', 'n3']));
    expect(ids(used.table.hand)).toEqual(['n2', 't1']);
    expect(logEntryText(used.log[0])).toBe(
      "Used Invented Representative's order: discarded Hand Event, Rebel Ship and Hand Tool (three non-personnel cards)",
    );
  });

  it('restores a log with the option, and a malformed option shows no words and does not throw', () => {
    const done = run(initialGameState(table()), use(1, ['t1', 't2']), { type: 'effectStep', ids: ['banner'] });
    const restored = JSON.parse(JSON.stringify(done.log[0]));
    expect(restored.cost).toEqual({ discarded: ['Rebel Helper', 'Rebel Ship'], option: 'two [TN] cards' });
    expect(isRecordEntry(restored)).toBe(true);
    expect(logEntryText(restored)).toBe(logEntryText(done.log[0]));
    expect(logEntryText({ ...restored, cost: { discarded: ['Rebel Helper'], option: 7 } })).toBe(
      "Used Invented Representative's order: discarded Rebel Helper, destroyed Invented Banner",
    );
  });

  it("models Dukat Cardassian Representative's order, both printings, with the step destroy an event", () => {
    for (const name of ['Dukat Cardassian Representative', 'Dukat Cardassian Representative (SS)']) {
      const [row] = orderModelsOf(name);
      expect(row.cost).toMatchObject([
        { kind: 'discard', of: { kind: 'fromHandChoice', options: [{ count: 3 }, { count: 2, test: [{ icons: ['[tn]'] }] }] } },
      ]);
      expect(row.steps).toEqual([destroyEvent()]);
    }
    expect(orderCardOf(table(), 'rep', 0)?.model.cost).toEqual([COST]);
  });
});
