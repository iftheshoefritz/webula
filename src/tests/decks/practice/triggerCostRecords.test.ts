// Issue #2341 (part 6b of #2296): the trigger costs are cost steps, and the payment folds what the steps did into the
// flat `TriggerCostRecord` the trigger costs wrote before the steps (`triggerCostRecordOf`). A log written before the
// change holds those records, so it must render the same log lines and derive the same game events, and a use paid on
// the steps today must write the same record as before.
import type { CostStepPaid } from '../../../app/decks/practice/game/costs';
import type { RecordEntry, TriggerCostRecord } from '../../../app/decks/practice/game/record/entries';
import { triggerCostRecordOf } from '../../../app/decks/practice/game/uses';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import type { CostStep } from '../../../lib/costSteps';

const card = (id: string, name: string, type: string): CardInstance => ({ id, card: { name, originalName: name, type }, face: 'up' });
const paid = (step: CostStep, names: string[] = [], extra: Partial<CostStepPaid> = {}): CostStepPaid => ({ step, names, ...extra });

const THIS: { kind: 'thisCard' } = { kind: 'thisCard' };
const INVENTED_SISKO = card('sisko', 'Invented Intercessor', 'personnel');
const INVENTED_SNAG = card('snag', 'Invented Snag', 'interrupt');
const INVENTED_LEVIN = card('levin', 'Invented Levin', 'event');
const INVENTED_DEVICE = card('device', 'Invented Device', 'equipment');

// The entry of a use, as a log written before the change holds it.
const used = (cardName: string, cost: TriggerCostRecord): Extract<RecordEntry, { kind: 'triggerUsed' }> => ({
  kind: 'triggerUsed',
  target: { entry: 0, source: 'src', row: 0, event: { kind: 'played', n: 0 } },
  card: cardName,
  cost,
  effect: { steps: [] },
  turn: 1,
  segment: 'orders',
});

const table = (extra: Partial<TableState> = {}): TableState => ({ ...initialTableState, ...extra });

describe('the trigger costs on the cost steps keep the records of before (#2341)', () => {
  // The records of a log written before the change, the steps that pay the same cost today, and the table they left.
  const cases: { name: string; old: TriggerCostRecord; steps: CostStepPaid[]; start: TableState; source: CardInstance | null }[] = [
    {
      // "stop him and discard a Prophet card from hand" (#2186).
      name: 'a stop of the card itself and a discard from hand',
      old: { stopped: true, discarded: ['Invented Prophet'] },
      steps: [
        paid({ kind: 'stop', of: THIS }, ['Invented Intercessor']),
        paid({ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }, ['Invented Prophet']),
      ],
      start: table(),
      source: INVENTED_SISKO,
    },
    {
      // "To play this interrupt, you must discard the top three cards of your deck." (#2152), played from the hand.
      name: 'a discard of the interrupt itself and of the top of the deck',
      old: { destroyed: true, discardedTop: ['Deck 1', 'Deck 2', 'Deck 3'] },
      steps: [
        paid({ kind: 'discard', of: THIS }, ['Invented Snag']),
        paid({ kind: 'discard', of: { kind: 'drawDeckTop', count: 3 } }, ['Deck 1', 'Deck 2', 'Deck 3']),
      ],
      start: table({ hand: [INVENTED_SNAG] }),
      source: INVENTED_SNAG,
    },
    {
      // "randomly select a personnel involved to be placed on the bottom of their owner's deck" (#2196).
      name: 'a personnel involved at random to the bottom of the deck',
      old: { bottomOfDeck: ['Invented Ensign'] },
      steps: [paid({ kind: 'place', of: { kind: 'randomInvolved' }, to: { kind: 'drawDeckBottom' } }, ['Invented Ensign'])],
      start: table(),
      source: null,
    },
    {
      name: 'a random discard from hand',
      old: { discarded: ['Invented Tricorder'] },
      steps: [paid({ kind: 'discard', of: { kind: 'randomFromHand' } }, ['Invented Tricorder'])],
      start: table(),
      source: INVENTED_SNAG,
    },
    {
      name: 'a stop of a personnel aboard',
      old: { stoppedPersonnel: ['Invented Trader'] },
      steps: [
        paid({ kind: 'stop', of: { kind: 'yourPersonnel', test: [], text: 'one of your personnel aboard', present: true } }, [
          'Invented Trader',
        ]),
      ],
      start: table(),
      source: null,
    },
    {
      name: 'lost points, at a score of 0 too',
      old: { lostPoints: 0 },
      steps: [paid({ kind: 'score', points: -5 }, [], { lostPoints: 0 })],
      start: table(),
      source: INVENTED_SISKO,
    },
  ];

  it.each(cases)('$name: the steps fold into the record of before', ({ old, steps, start, source }) => {
    expect(triggerCostRecordOf(steps, start, source)).toEqual(old);
  });

  it.each(cases)('$name: the old entry renders the same log line and derives the same game events', ({ old, steps, start, source }) => {
    const before = used('Invented Card', old);
    const now = used('Invented Card', triggerCostRecordOf(steps, start, source));
    expect(logEntryText(now)).toBe(logEntryText(before));
    expect(gameEventsOf(now, start)).toEqual(gameEventsOf(before, start));
  });

  it('renders the log lines of an old save as before', () => {
    expect(logEntryText(used('Invented Intercessor', { stopped: true, discarded: ['Invented Prophet'] }))).toBe(
      'Invented Intercessor: stopped it, then discarded Invented Prophet',
    );
    expect(logEntryText(used('Invented Snag', { destroyed: true, discardedTop: ['Deck 1', 'Deck 2', 'Deck 3'] }))).toBe(
      'Invented Snag: destroyed it, then discarded Deck 1, Deck 2 and Deck 3 from the top of the draw deck',
    );
    expect(logEntryText(used('Invented Mission', { bottomOfDeck: ['Invented Ensign'] }))).toBe(
      'Invented Mission: placed Invented Ensign on the bottom of the draw deck',
    );
  });

  // The rule of `discardSelf` (#2148, #2195): where the card was and its type, never the verb's name.
  it.each([
    ['an interrupt from the hand', INVENTED_SNAG, table({ hand: [INVENTED_SNAG] }), { destroyed: true }],
    ['an event from the hand', INVENTED_LEVIN, table({ hand: [INVENTED_LEVIN] }), { discarded: ['Invented Levin'] }],
    ['a personnel on the table', INVENTED_SISKO, table(), { discarded: ['Invented Intercessor'] }],
    ['an equipment in the core', INVENTED_DEVICE, table({ core: [INVENTED_DEVICE] }), { destroyed: true }],
  ])('a discard of the card itself, %s, keeps the record of before', (_name, source, start, record) => {
    expect(triggerCostRecordOf([paid({ kind: 'discard', of: THIS }, [source.card.name])], start, source)).toEqual(record);
  });

  it('records a destroy, a kill, a removal and a reveal of the card itself as before', () => {
    const start = table({ hand: [INVENTED_LEVIN] });
    expect(triggerCostRecordOf([paid({ kind: 'destroy', of: THIS }, ['Invented Device'])], start, INVENTED_DEVICE)).toEqual({
      destroyed: true,
    });
    expect(triggerCostRecordOf([paid({ kind: 'kill', of: THIS }, ['Invented Intercessor'])], start, INVENTED_SISKO)).toEqual({
      killed: true,
    });
    expect(triggerCostRecordOf([paid({ kind: 'remove', of: THIS }, ['Invented Intercessor'])], start, INVENTED_SISKO)).toEqual({
      removed: true,
    });
    expect(triggerCostRecordOf([paid({ kind: 'reveal', of: THIS }, ['Invented Levin'])], start, INVENTED_LEVIN)).toEqual({
      revealed: 'Invented Levin',
    });
    expect(
      triggerCostRecordOf(
        [paid({ kind: 'place', of: { kind: 'fromHand', count: 1, text: 'a card' }, to: { kind: 'onThis' } }, ['Invented Levin'])],
        start,
        INVENTED_DEVICE,
      ),
    ).toEqual({ placedOnThis: ['Invented Levin'] });
  });
});
