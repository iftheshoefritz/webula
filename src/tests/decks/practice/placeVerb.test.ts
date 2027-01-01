// Issue #2316 (part 4b of #2294): the verb place on the move primitive, beneath a mission (Oo-mox) and to the bottom of
// the dilemma pile (Shran In Archer's Debt). Glossary › play and place (p. 18): "When you "place" a card somewhere in
// play … you have not "played" that card." So a place is its own event, `placed`, derived from the verb's record, and
// never `played`. The records keep their names and shapes, so a saved game reads the same. The cards are invented.
import { placeRecordName, runPlace } from '../../../app/decks/practice/game/instructions/place';
import type { EffectStepRecord, RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { beneathMission, isAutomaticInstruction, overcomeDilemmaToPile, topOnThis, unchosenOnThis } from '../../../lib/effectSteps';
import { STEP_OF_EVENT } from '../../../lib/triggers/model';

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
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

// The core holds the event ev; mission 1 is Rock, with the overcome dilemma pit beneath it; the dilemma pile top.
function table(): TableState {
  return {
    ...initialTableState,
    core: [card('ev', 'event')],
    dilemmaPile: [card('top', 'dilemma')],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 1 ? card('rock', 'mission', { name: 'Rock', originalName: 'Rock' }) : null,
      ships: [],
      awayTeam: [],
      underMission: i === 1 ? [card('pit', 'dilemma')] : [],
    })),
  };
}

const target = { entry: 0, source: 'ev', row: 0, event: { kind: 'played' as const, n: 0 } };
const used = (record: EffectStepRecord, eventDilemma?: string): RecordEntry => ({
  kind: 'triggerUsed',
  turn: 1,
  target,
  card: 'ev',
  effect: { steps: [record] },
  ...(eventDilemma ? { eventDilemma } : {}),
});

describe('the verb place (#2316)', () => {
  it('is a row of a selector and a destination, needs no input, and records the shape of the kind it replaced', () => {
    expect(beneathMission('Rock')).toEqual({ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'beneathMission', title: 'Rock' } });
    expect(overcomeDilemmaToPile()).toEqual({ kind: 'place', of: { kind: 'overcomeDilemma' }, to: { kind: 'dilemmaPileBottom' } });
    expect(isAutomaticInstruction(beneathMission('Rock'))).toBe(true);
    expect(isAutomaticInstruction(overcomeDilemmaToPile())).toBe(true);
    expect(placeRecordName(beneathMission('Rock'))).toBe('beneath');
    expect(placeRecordName(overcomeDilemmaToPile())).toBe('overcomeToPile');
    expect(STEP_OF_EVENT.placed).toBe('cards.placed');
  });

  it("places the trigger's card beneath the mission of the title, and emits a place event and no played event", () => {
    const ran = runPlace(table(), undefined, 'ev', beneathMission('Rock'))!;
    expect(ids(ran.table.core)).toEqual([]);
    expect(ids(ran.table.missions[1].underMission)).toEqual(['pit', 'ev']);
    expect(ran.record).toEqual({ step: 'beneath', card: 'ev', mission: 'Rock' });
    const events = gameEventsOf(used(ran.record), ran.table);
    expect(events.filter((e) => e.kind === 'placed')).toEqual([
      { kind: 'placed', cards: [{ id: 'ev', name: 'ev' }], to: 'beneathMission', missionIndex: 1, step: 'cards.placed' },
    ]);
    expect(events.some((e) => e.kind === 'played')).toBe(false);
    expect(logEntryText(used(ran.record))).toContain('placed ev beneath Rock');
  });

  it('places the overcome dilemma on the bottom of the dilemma pile, and emits a place event and no played event', () => {
    const ran = runPlace(table(), used({ step: 'overcomeToPile' }, 'pit'), undefined, overcomeDilemmaToPile())!;
    expect(ids(ran.table.missions[1].underMission)).toEqual([]);
    expect(ids(ran.table.dilemmaPile)).toEqual(['top', 'pit']);
    expect(ran.record).toEqual({ step: 'overcomeToPile', card: 'pit', mission: 'Rock' });
    const events = gameEventsOf(used(ran.record, 'pit'), ran.table);
    expect(events.filter((e) => e.kind === 'placed')).toEqual([
      { kind: 'placed', cards: [{ id: 'pit', name: 'pit' }], to: 'dilemmaPileBottom', step: 'cards.placed' },
    ]);
    expect(events.some((e) => e.kind === 'played')).toBe(false);
  });

  it('has no effect, and no event, with no card or no destination', () => {
    const t = table();
    // No mission of that title.
    const noMission = runPlace(t, undefined, 'ev', beneathMission('Elsewhere'))!;
    expect(noMission).toEqual({ table: t, record: { step: 'beneath', card: 'ev' } });
    // The card left the core.
    const gone = { ...t, core: [], discard: [card('ev', 'event')] };
    expect(runPlace(gone, undefined, 'ev', beneathMission('Rock'))).toEqual({ table: gone, record: { step: 'beneath', card: 'ev' } });
    // The dilemma is not beneath a mission, or the event names none.
    expect(runPlace(t, used({ step: 'overcomeToPile' }, 'top'), undefined, overcomeDilemmaToPile())).toEqual({
      table: t,
      record: { step: 'overcomeToPile' },
    });
    expect(runPlace(t, used({ step: 'overcomeToPile' }), undefined, overcomeDilemmaToPile())).toEqual({
      table: t,
      record: { step: 'overcomeToPile' },
    });
    for (const record of [noMission.record, { step: 'overcomeToPile' } as const]) {
      expect(gameEventsOf(used(record), t).filter((e) => e.kind === 'placed')).toEqual([]);
    }
  });

  it("refuses a place of this card for a stage with no trigger's card", () => {
    expect(runPlace(table(), undefined, undefined, beneathMission('Rock'))).toBeNull();
  });

  // Issue #2317 (part 4c): the destination "on this card", with the top of the draw deck or the unchosen dilemmas.
  describe('on this card (#2317)', () => {
    const deck = (): TableState => ({ ...table(), drawDeck: [card('d1', 'personnel'), card('d2', 'ship'), card('d3', 'event')] });
    const onEv = (t: TableState) => ids(t.core.find((c) => c.id === 'ev')?.placedOn ?? []);

    it('is a row of a selector and a destination, and records the shape of the kind it replaced', () => {
      expect(topOnThis(2)).toEqual({ kind: 'place', of: { kind: 'drawDeckTop', count: 2 }, to: { kind: 'onThis' } });
      expect(unchosenOnThis(1, 'unused planet dilemma', ['planet'])).toEqual({
        kind: 'place',
        of: { kind: 'unchosenDilemmas', upTo: 1, testText: 'unused planet dilemma', dilemmaTypes: ['planet'] },
        to: { kind: 'onThis' },
      });
      expect(isAutomaticInstruction(topOnThis(2))).toBe(true);
      expect(isAutomaticInstruction(unchosenOnThis('any', 'unchosen dilemmas'))).toBe(false);
      expect(placeRecordName(topOnThis(2))).toBe('topOnThis');
      expect(placeRecordName(unchosenOnThis('any', 'unchosen dilemmas'))).toBe('unchosenOnThis');
    });

    it("places the top of the draw deck on the trigger's card, and emits a place event and no played event", () => {
      const ran = runPlace(deck(), undefined, 'ev', topOnThis(2))!;
      expect(onEv(ran.table)).toEqual(['d1', 'd2']);
      expect(ids(ran.table.drawDeck)).toEqual(['d3']);
      expect(ran.record).toEqual({ step: 'topOnThis', cards: ['d1', 'd2'] });
      const events = gameEventsOf(used(ran.record), ran.table);
      expect(events.filter((e) => e.kind === 'placed')).toEqual([
        {
          kind: 'placed',
          cards: [
            { id: 'd1', name: 'd1' },
            { id: 'd2', name: 'd2' },
          ],
          to: 'onThis',
          step: 'cards.placed',
        },
      ]);
      expect(events.some((e) => e.kind === 'played')).toBe(false);
      expect(logEntryText(used(ran.record))).toContain('placed d1 and d2 from the top of the draw deck on this card');
    });

    it('places what a short draw deck holds, and none when the card left the core', () => {
      const short = { ...deck(), drawDeck: [card('d1', 'personnel')] };
      expect(runPlace(short, undefined, 'ev', topOnThis(2))!.record).toEqual({ step: 'topOnThis', cards: ['d1'] });
      const gone = { ...deck(), core: [] };
      expect(runPlace(gone, undefined, 'ev', topOnThis(2))).toEqual({ table: gone, record: { step: 'topOnThis', cards: [] } });
      expect(gameEventsOf(used({ step: 'topOnThis', cards: [] }), gone).filter((e) => e.kind === 'placed')).toEqual([]);
    });

    it("places the picked unchosen dilemmas on the trigger's card, and refuses a pick off the candidates", () => {
      const t = table();
      const candidates = t.dilemmaPile;
      const ran = runPlace(t, undefined, 'ev', unchosenOnThis(1, 'unchosen dilemma'), { ids: ['top'], candidates })!;
      expect(onEv(ran.table)).toEqual(['top']);
      expect(ids(ran.table.dilemmaPile)).toEqual([]);
      expect(ran.record).toEqual({ step: 'unchosenOnThis', cards: ['top'] });
      expect(gameEventsOf(used(ran.record), ran.table).filter((e) => e.kind === 'placed')).toEqual([
        { kind: 'placed', cards: [{ id: 'top', name: 'top' }], to: 'onThis', step: 'cards.placed' },
      ]);
      // A pick of none places none; a pick of a card that is no candidate, or too many, is refused.
      expect(runPlace(t, undefined, 'ev', unchosenOnThis(1, 'unchosen dilemma'), { ids: [], candidates })).toEqual({
        table: t,
        record: { step: 'unchosenOnThis', cards: [] },
      });
      expect(runPlace(t, undefined, 'ev', unchosenOnThis(1, 'unchosen dilemma'), { ids: ['pit'], candidates })).toBeNull();
      expect(runPlace(t, undefined, 'ev', unchosenOnThis(0, 'unchosen dilemma'), { ids: ['top'], candidates })).toBeNull();
      expect(runPlace({ ...t, core: [] }, undefined, 'ev', unchosenOnThis(1, 'unchosen dilemma'), { ids: ['top'], candidates })).toBeNull();
    });
  });
});
