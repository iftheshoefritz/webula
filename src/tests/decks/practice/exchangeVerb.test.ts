// Issue #2302 (part 2a of #2292): the move primitive of the shared interpreter, and the verb exchange on it. Glossary ›
// exchange (p. 17): "When one card is exchanged for another, any effects that were about to happen to the original card
// are transferred to the replacement." The tables are invented. The cards' own tests (`trialNeverEnded.test.ts`,
// `aboutToFaceCards.test.ts`, `exchangeTopOrder.test.ts`, `resolveExchange.test.tsx`) replay the saved inputs of each
// stage (`ids`, `handId`, `handId` and `tableId`) through the game reducer.
import { moveCards } from '../../../app/decks/practice/game/move';
import { exchangeRecordName, runExchange } from '../../../app/decks/practice/game/instructions/exchange/run';
import { isPlayEffectRecord, type EffectStepRecord, type RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import {
  initialTableState,
  MISSION_SLOTS,
  type Attempt,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import {
  exchangeWithPileTop,
  exchangePersonnelFromHand,
  exchangeWithDualUnder,
  exchangeWithTop,
  isAutomaticInstruction,
} from '../../../lib/effectSteps';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string, extra: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    gametext: '',
    cost: '1',
    type,
    name: id,
    originalName: id,
    ...extra,
  } as CardInstance['card'],
  face: type === 'mission' || type === 'personnel' ? 'up' : 'down',
});
const dilemma = (id: string, dilemmatype = 'd') => card(id, 'dilemma', { dilemmatype });
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

const attempt: Attempt = { missionIndex: 0, personnel: 1, subtract: 0, phase: 'face', drawn: 0, draw: 0, spend: 0 };

// A table with an attempt at the rock: `stack` in the dilemma stack, `under` beneath the rock, `pile` the dilemma pile.
function attemptTable(
  over: { stack?: CardInstance[]; under?: CardInstance[]; pile?: CardInstance[]; attempt?: Partial<Attempt> } = {},
): TableState {
  return {
    ...initialTableState,
    dilemmaStack: over.stack ?? [],
    dilemmaPile: over.pile ?? [],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? card('rock', 'mission', { missiontype: 'p' }) : null,
      ships: [],
      awayTeam: i === 0 ? [card('ann', 'personnel', { affiliation: 'vidiian' })] : [],
      underMission: i === 0 ? (over.under ?? []) : [],
    })),
    attempt: { ...attempt, ...over.attempt },
  };
}

const target = { entry: 0, source: 'src', row: 0, event: { kind: 'aboutToOvercome' as const, n: 0 } };
const used = (fields: { dilemmaId?: string; eventDilemma?: string }): RecordEntry => ({
  kind: 'triggerUsed',
  turn: 1,
  target,
  card: 'src',
  effect: { steps: [] },
  ...fields,
});

describe('the move primitive (#2302)', () => {
  const table: TableState = {
    ...initialTableState,
    hand: [card('h1', 'event'), card('h2', 'event')],
    drawDeck: [card('d1', 'event'), card('d2', 'event')],
  };

  it('moves cards to a zone, on top or at the bottom', () => {
    expect(ids(moveCards(table, ['h1'], { to: 'drawDeck', position: 'top' })!.drawDeck)).toEqual(['h1', 'd1', 'd2']);
    expect(ids(moveCards(table, ['h1', 'h2'], { to: 'drawDeck', position: 'bottom' })!.drawDeck)).toEqual(['d1', 'd2', 'h1', 'h2']);
  });

  it('moves a card to a MoveTarget', () => {
    const t = attemptTable({ stack: [dilemma('pit')] });
    const moved = moveCards(t, ['pit'], { to: { zone: 'missionPile', missionIndex: 0, pile: 'underMission' } })!;
    expect(ids(moved.missions[0].underMission)).toEqual(['pit']);
    expect(moved.dilemmaStack).toEqual([]);
  });

  it('turns the card face up or down', () => {
    const t = attemptTable({ under: [{ ...dilemma('pit'), face: 'up' }] });
    expect(moveCards(t, ['pit'], { to: 'dilemmaStack', position: 'top', face: 'down' })!.dilemmaStack[0].face).toBe('down');
    expect(moveCards(t, ['pit'], { to: 'dilemmaStack', position: 'top', face: 'up' })!.dilemmaStack[0].face).toBe('up');
  });

  it('fails as a whole when a move does not happen, and changes nothing', () => {
    expect(moveCards(table, ['h1', 'gone'], { to: 'drawDeck', position: 'top' })).toBeNull();
    expect(ids(table.hand)).toEqual(['h1', 'h2']);
  });
});

describe('the verb exchange (#2302)', () => {
  it('is automatic exactly when neither side has a pick', () => {
    expect(isAutomaticInstruction(exchangeWithPileTop())).toBe(true);
    for (const step of [exchangeWithDualUnder(), exchangeWithTop(), exchangePersonnelFromHand()])
      expect(isAutomaticInstruction(step)).toBe(false);
  });

  it('records each pair of places in the shape it had before the verb', () => {
    expect(
      [exchangeWithPileTop(), exchangeWithDualUnder(), exchangeWithTop(), exchangePersonnelFromHand()].map(exchangeRecordName),
    ).toEqual(['exchangeDilemma', 'exchangeFacedDilemma', 'exchangeTop', 'exchange']);
  });

  describe('the dilemma about to be overcome with the top of the dilemma pile', () => {
    const t = attemptTable({
      stack: [{ ...dilemma('pit'), face: 'up' }, dilemma('wall')],
      pile: [dilemma('snare'), dilemma('trap')],
      attempt: { revealSnapshot: { dilemmaId: 'pit', personnel: [] } },
    });

    it('puts the dilemma on top of the pile and the top card beneath the mission, overcome, its snapshot resolved', () => {
      const ran = runExchange(t, [], used({ eventDilemma: 'pit', dilemmaId: 'pit' }), exchangeWithPileTop(), {})!;
      expect(ids(ran.table.dilemmaPile)).toEqual(['pit', 'trap']);
      expect(ids(ran.table.missions[0].underMission)).toEqual(['snare']);
      expect(ids(ran.table.dilemmaStack)).toEqual(['wall']);
      expect(ran.table.attempt!.revealSnapshot!.resolved).toBe(true);
      expect(ran.record).toEqual({ step: 'exchangeDilemma', card: 'pit', took: 'snare', mission: 'rock' });
    });

    it('has no effect with an empty pile, or the dilemma no longer in the stack', () => {
      const cases: [TableState, string][] = [
        [{ ...t, dilemmaPile: [] }, 'pit'],
        [t, 'gone'],
      ];
      for (const [table, id] of cases) {
        const ran = runExchange(table, [], used({ eventDilemma: id }), exchangeWithPileTop(), {})!;
        expect(ran.table).toBe(table);
        expect(ran.record).toEqual({ step: 'exchangeDilemma' });
      }
    });

    it('is refused outside a trigger', () => {
      expect(runExchange(t, [], undefined, exchangeWithPileTop(), {})).toBeNull();
    });
  });

  describe('the dilemma about to be faced with a dual one beneath the mission', () => {
    const t = attemptTable({
      stack: [{ ...dilemma('pit'), face: 'up' }, dilemma('wall')],
      under: [
        { ...dilemma('maze'), face: 'up' },
        { ...dilemma('fog', 'p'), face: 'up' },
      ],
      attempt: { revealSnapshot: { dilemmaId: 'pit', personnel: [] }, botRevealed: ['pit'] },
    });
    const faced = used({ dilemmaId: 'pit' });

    it('puts the picked one on top of the stack face down and the faced one beneath, dropping the snapshot', () => {
      const ran = runExchange(t, [], faced, exchangeWithDualUnder(), { ids: ['maze'] })!;
      expect(ids(ran.table.dilemmaStack)).toEqual(['maze', 'wall']);
      expect(ran.table.dilemmaStack[0].face).toBe('down');
      expect(ids(ran.table.missions[0].underMission)).toEqual(['fog', 'pit']);
      expect(ran.table.attempt!.revealSnapshot).toBeUndefined();
      expect(ran.table.attempt!.botRevealed).toEqual([]);
      expect(ran.record).toEqual({ step: 'exchangeFacedDilemma', card: 'pit', took: 'maze', mission: 'rock' });
    });

    it('takes only a dual dilemma, one at most', () => {
      expect(runExchange(t, [], faced, exchangeWithDualUnder(), { ids: ['fog'] })).toBeNull();
      expect(runExchange(t, [], faced, exchangeWithDualUnder(), { ids: ['maze', 'maze'] })).toBeNull();
    });

    it('has no effect with no pick, or the faced dilemma no longer on top', () => {
      expect(runExchange(t, [], faced, exchangeWithDualUnder(), { ids: [] })).toEqual({
        table: t,
        record: { step: 'exchangeFacedDilemma' },
      });
      const moved = { ...t, dilemmaStack: [...t.dilemmaStack].reverse() };
      expect(runExchange(moved, [], faced, exchangeWithDualUnder(), { ids: ['maze'] })).toEqual({
        table: moved,
        record: { step: 'exchangeFacedDilemma' },
      });
    });
  });

  describe('a hand card with the top of the draw deck', () => {
    const t: TableState = {
      ...initialTableState,
      hand: [card('h1', 'event'), card('h2', 'event')],
      drawDeck: [card('d1', 'event'), card('d2', 'event')],
    };

    it('reads the top card before either move', () => {
      const ran = runExchange(t, [], undefined, exchangeWithTop(), { handId: 'h2' })!;
      expect(ids(ran.table.hand)).toEqual(['h1', 'd1']);
      expect(ids(ran.table.drawDeck)).toEqual(['h2', 'd2']);
      expect(ran.record).toEqual({ step: 'exchangeTop', card: 'h2' });
    });

    it('needs the pick, and takes none with an empty side', () => {
      expect(runExchange(t, [], undefined, exchangeWithTop(), {})).toBeNull();
      const empty = { ...t, drawDeck: [] };
      expect(runExchange(empty, [], undefined, exchangeWithTop(), {})).toEqual({ table: empty, record: { step: 'exchangeTop' } });
      expect(runExchange(empty, [], undefined, exchangeWithTop(), { handId: 'h1' })).toBeNull();
    });
  });

  describe('a personnel the player commands with one of the hand', () => {
    const t: TableState = { ...attemptTable(), attempt: undefined, hand: [card('bo', 'personnel', { affiliation: 'vidiian' })] };

    it('puts the hand one where the other was, and the other in the hand or the discard pile', () => {
      const ran = runExchange(t, [], undefined, exchangePersonnelFromHand({ affiliation: 'vidiian' }), { handId: 'bo', tableId: 'ann' })!;
      expect(ids(ran.table.missions[0].awayTeam)).toEqual(['bo']);
      expect(ids(ran.table.hand)).toEqual(['ann']);
      expect(ran.record).toEqual({ step: 'exchange', fromHand: 'bo', fromTable: 'ann' });
      const crossed = runExchange(t, [], undefined, exchangePersonnelFromHand({ toDiscard: true }), { handId: 'bo', tableId: 'ann' })!;
      expect(ids(crossed.table.discard)).toEqual(['ann']);
      expect(crossed.record).toEqual({ step: 'exchange', fromHand: 'bo', fromTable: 'ann', replaced: true });
    });

    it('is refused without both picks, or with another affiliation', () => {
      expect(runExchange(t, [], undefined, exchangePersonnelFromHand({ affiliation: 'vidiian' }), { handId: 'bo' })).toBeNull();
      expect(
        runExchange(t, [], undefined, exchangePersonnelFromHand({ affiliation: 'romulan' }), { handId: 'bo', tableId: 'ann' }),
      ).toBeNull();
    });
  });
});

describe('the record shapes of a save from before the verb (#2302)', () => {
  const records: [EffectStepRecord, string][] = [
    [{ step: 'exchangeTop', card: 'h2' }, 'put h2 on top of the draw deck and took the top card into hand'],
    [
      { step: 'exchangeDilemma', card: 'pit', took: 'snare', mission: 'rock' },
      'exchanged pit with snare from the top of the dilemma pile; snare is overcome beneath rock',
    ],
    [
      { step: 'exchangeFacedDilemma', card: 'pit', took: 'maze', mission: 'rock' },
      'exchanged pit with maze from beneath rock; pit goes beneath it',
    ],
    [{ step: 'exchange', fromHand: 'bo', fromTable: 'ann' }, 'exchanged bo for ann'],
  ];

  it.each(records)('validates %o and renders its log line', (record, text) => {
    expect(isPlayEffectRecord({ steps: [record] })).toBe(true);
    const entry: RecordEntry = { kind: 'triggerUsed', turn: 1, target, card: 'src', effect: { steps: [record] } };
    expect(logEntryText(entry)).toContain(text);
  });

  it('gives the exchanged overcome of an exchangeDilemma record', () => {
    const table = attemptTable({ under: [dilemma('snare')] });
    const entry: RecordEntry = { kind: 'triggerUsed', turn: 1, target, card: 'src', effect: { steps: [records[1][0]] } };
    expect(gameEventsOf(entry, table)).toContainEqual(
      expect.objectContaining({ kind: 'dilemmaOvercome', how: 'exchanged', dilemma: expect.objectContaining({ id: 'snare' }) }),
    );
  });
});
