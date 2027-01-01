// Issue #2307 (part 1 of #2293): the show primitive, the verbs examine and reveal on it with their selectors, and their
// events. Glossary › examine (p. 17): "that card is shown only to that player. … If you are not told where to place the
// card afterward, return it to where it came from." Glossary › reveal (p. 19): "that card is shown to all players."
// The records keep the shapes of the kinds they replace (`examineStack`, `examineUnchosen`, `revealHand`), so a save
// from before loads and prints the same lines. The cards are invented.
import { examinedByAbility } from '../../../app/decks/practice/game/examine';
import { examineRecordName, runExamineInPlace } from '../../../app/decks/practice/game/instructions/examine';
import { revealRecordName, runReveal } from '../../../app/decks/practice/game/instructions/reveal';
import { isPlayEffectRecord, type EffectStepRecord, type RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { runStage } from '../../../app/decks/practice/game/runStage';
import { showCards, shownCardsOf } from '../../../app/decks/practice/game/show';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { examineCards, examinesDrawDeck, examineReplace, revealCards } from '../../../lib/effectSteps';
import { STEP_OF_EVENT } from '../../../lib/triggers/model';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string, face: 'up' | 'down' = 'down'): CardInstance => ({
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
  } as CardInstance['card'],
  face,
});
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

// The hand h1, h2; the draw deck k1, k2, k3; the dilemma stack s1 (face up), s2, s3; the dilemma pile p1, p2, u1, u2,
// where u1 and u2 are the unchosen dilemmas of the event, and u3, unchosen too, has left the pile.
function table(): TableState {
  return {
    ...initialTableState,
    hand: [card('h1', 'interrupt'), card('h2', 'event')],
    drawDeck: [card('k1', 'event'), card('k2', 'event'), card('k3', 'event')],
    dilemmaStack: [card('s1', 'dilemma', 'up'), card('s2', 'dilemma'), card('s3', 'dilemma')],
    dilemmaPile: [card('p1', 'dilemma'), card('p2', 'dilemma'), card('u1', 'dilemma'), card('u2', 'dilemma')],
    missions: Array.from({ length: MISSION_SLOTS }, () => ({ mission: null, ships: [], awayTeam: [], underMission: [] })),
  };
}

const target = { entry: 0, source: 'src', row: 0, event: { kind: 'dilemmasChosen' as const, n: 0 } };
const used: RecordEntry = { kind: 'triggerUsed', turn: 1, target, card: 'src', effect: { steps: [] }, eventUnchosen: ['u1', 'u3', 'u2'] };
const effect = (...steps: EffectStepRecord[]) => ({ steps });

describe('the show primitive (#2307)', () => {
  it('shows the cards to whom the verb says and, told nowhere, leaves them where they came from', () => {
    const t = table();
    expect(showCards(t, ['s2', 's3'], 'player')).toEqual({ table: t, shown: { ids: ['s2', 's3'], to: 'player' } });
    expect(showCards(t, ['h1'], 'allPlayers')?.shown.to).toBe('allPlayers');
  });

  it('hands an "afterwards" to the move primitive, and keeps the table when a move does not happen', () => {
    const t = table();
    const ran = showCards(t, ['k1'], 'player', { to: 'drawDeck', position: 'bottom' })!;
    expect(ids(ran.table.drawDeck)).toEqual(['k2', 'k3', 'k1']);
    expect(showCards(t, ['gone'], 'player', { to: 'discard' })).toBeNull();
  });
});

describe('the selectors resolve the cards the old kinds read (#2307)', () => {
  const t = table();

  it('the top N of the draw deck, as `examine` sliced it', () => {
    expect(ids(shownCardsOf(t, { kind: 'drawDeckTop' }, { count: 2 }))).toEqual(ids(t.drawDeck.slice(0, 2)));
  });

  it('the dilemma stack, whole as `examineStack` showed it, or its top card as `examineTopDilemma` read it', () => {
    expect(ids(shownCardsOf(t, { kind: 'dilemmaStack' }))).toEqual(ids(t.dilemmaStack));
    expect(ids(shownCardsOf(t, { kind: 'dilemmaStack', top: true }))).toEqual([t.dilemmaStack[0].id]);
    expect(examinedByAbility(t, { kind: 'examine', of: { kind: 'dilemmaStack', top: true } })?.id).toBe('s1');
  });

  it("the unchosen dilemmas of the trigger's event still on the pile, in the pile's order, as `examineUnchosen` read them", () => {
    expect(ids(shownCardsOf(t, { kind: 'unchosenDilemmas' }, { used }))).toEqual(['u1', 'u2']);
    expect(shownCardsOf(t, { kind: 'unchosenDilemmas' })).toEqual([]);
  });

  it('the hand, as `revealHand` named it', () => {
    expect(ids(shownCardsOf(t, { kind: 'hand' }))).toEqual(ids(t.hand));
  });
});

describe('the verbs keep the record shapes of the kinds they replace (#2307)', () => {
  it('an examine of the dilemma stack moves nothing and counts it, as `examineStack` did', () => {
    const t = table();
    const step = examineCards({ kind: 'dilemmaStack' });
    expect(examinesDrawDeck(step)).toBe(false);
    expect(examineRecordName(step)).toBe('examineStack');
    expect(runExamineInPlace(t, undefined, step)).toEqual({ table: t, record: { step: 'examineStack', count: 3 } });
  });

  it('an examine of the unchosen dilemmas counts those on the pile, as `examineUnchosen` did, in a trigger only', () => {
    const t = table();
    const step = examineCards({ kind: 'unchosenDilemmas' });
    expect(examineRecordName(step)).toBe('examineUnchosen');
    expect(runExamineInPlace(t, used, step)).toEqual({ table: t, record: { step: 'examineUnchosen', count: 2 } });
    expect(runExamineInPlace(t, undefined, step)).toBeNull();
  });

  it('a reveal of the hand names its cards, as `revealHand` did', () => {
    const t = table();
    const step = revealCards({ kind: 'hand' });
    expect(revealRecordName(step)).toBe('revealHand');
    expect(runReveal(t, step)).toEqual({ table: t, record: { step: 'revealHand', cards: ['h1', 'h2'] } });
  });

  it('an examine of the draw deck stays the default, with no selector on the row', () => {
    const step = examineReplace(3, 'topOrdered');
    expect(step).not.toHaveProperty('of');
    expect(examinesDrawDeck(step)).toBe(true);
    expect(examineRecordName(step)).toBe('examine');
  });

  it('runs a trigger stage of each verb to the old record', () => {
    const t = table();
    const game = { ...initialGameState(t), log: [used] };
    for (const [step, record] of [
      [examineCards({ kind: 'dilemmaStack' }), { step: 'examineStack', count: 3 }],
      [examineCards({ kind: 'unchosenDilemmas' }), { step: 'examineUnchosen', count: 2 }],
      [revealCards({ kind: 'hand' }), { step: 'revealHand', cards: ['h1', 'h2'] }],
    ] as const) {
      const stage = { index: 0, lead: step, steps: [step], may: true };
      const subject = { kind: 'trigger', pending: { entry: 0, stage }, stage } as unknown as Parameters<typeof runStage>[1];
      const ran = runStage(game, subject, {})!;
      expect(ran.record).toMatchObject(record);
      expect(ran.table).toEqual(t);
    }
  });

  it('keeps the old records valid, with their log lines', () => {
    for (const record of [
      { step: 'examineStack', count: 3 },
      { step: 'examineUnchosen', count: 2 },
      { step: 'revealHand', cards: ['h1', 'h2'] },
    ] as EffectStepRecord[]) {
      expect(isPlayEffectRecord(effect(record))).toBe(true);
      const entry: RecordEntry = { kind: 'triggerEffect', turn: 1, target, card: 'src', effect: effect(record) };
      expect(logEntryText(entry)).not.toBe('');
    }
  });
});

describe('the events cardsExamined and cardsRevealed (#2307)', () => {
  const t = table();
  const shownOf = (entry: RecordEntry) => gameEventsOf(entry, t).filter((e) => e.kind === 'cardsExamined' || e.kind === 'cardsRevealed');

  it("are their own steps of the timing sequences, not the bot attempt's dilemmaRevealed", () => {
    expect(STEP_OF_EVENT.cardsExamined).toBe('cards.examined');
    expect(STEP_OF_EVENT.cardsRevealed).toBe('cards.revealed');
    expect(STEP_OF_EVENT.dilemmaRevealed).not.toBe(STEP_OF_EVENT.cardsRevealed);
  });

  it('give one event for each use of a verb, an examine of dilemmas with a count and no name', () => {
    const entry: RecordEntry = {
      kind: 'triggerEffect',
      turn: 1,
      target,
      card: 'src',
      effect: effect({ step: 'examineStack', count: 3 }, { step: 'examineUnchosen', count: 2 }),
    };
    const events = shownOf(entry);
    expect(events).toEqual([
      { kind: 'cardsExamined', from: 'dilemmaStack', count: 3, step: 'cards.examined' },
      { kind: 'cardsExamined', from: 'unchosenDilemmas', count: 2, step: 'cards.examined' },
    ]);
    expect(JSON.stringify(events)).not.toMatch(/"s[123]"|"u[12]"|name/);
  });

  it("give an attempt ability's examine of the top dilemma by its id alone", () => {
    const entry: RecordEntry = {
      kind: 'attemptAbilityUsed',
      turn: 1,
      id: 'src',
      card: 'src',
      ability: 0,
      target: 'src',
      changes: {},
      dilemmaId: 's1',
      examinedTop: true,
    };
    expect(shownOf(entry)).toEqual([{ kind: 'cardsExamined', from: 'dilemmaStack', count: 1, ids: ['s1'], step: 'cards.examined' }]);
    const other: RecordEntry = { ...entry, examinedTop: undefined };
    expect(shownOf(other)).toEqual([]);
  });

  it('give a reveal with its cards named and found in the hand', () => {
    const entry: RecordEntry = {
      kind: 'triggerUsed',
      turn: 1,
      target,
      card: 'src',
      effect: effect({ step: 'revealHand', cards: ['h1', 'h2'] }),
    };
    expect(shownOf(entry)).toEqual([
      {
        kind: 'cardsRevealed',
        from: 'hand',
        cards: [
          { id: 'h1', name: 'h1' },
          { id: 'h2', name: 'h2' },
        ],
        step: 'cards.revealed',
      },
    ]);
  });

  it("give an examine of the draw deck from an order's record, and none for a skipped stage", () => {
    const entry: RecordEntry = {
      kind: 'orderUsed',
      turn: 1,
      id: 'src',
      card: 'src',
      order: 0,
      effect: effect({ step: 'examine', taken: ['k1'], bottom: 2 }),
    };
    expect(shownOf(entry)).toEqual([{ kind: 'cardsExamined', from: 'drawDeckTop', count: 3, step: 'cards.examined' }]);
    const skipped: RecordEntry = { ...entry, effect: effect({ step: 'examineStack', skipped: true } as EffectStepRecord) };
    expect(shownOf(skipped)).toEqual([]);
  });
});
