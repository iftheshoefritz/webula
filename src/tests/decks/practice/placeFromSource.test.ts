// Issue #2318 (part 4d of #2294): the bot's brig as one source, read by Kira Nerys Impassioned Major's take into hand
// and by Akritirian Detention Facility's place, the verb place aboard the player's ship at the trigger's mission. The
// record keeps the `fromBotBrig` name and shape, so a saved game reads the same. The cards are invented.
import { placeRecordName, runPlace } from '../../../app/decks/practice/game/instructions/place';
import type { EffectStepRecord, RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { sourceCardsOf } from '../../../app/decks/practice/game/select';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { takeCandidates } from '../../../app/decks/practice/game/instructions/take';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { cardSourceText, fromBotBrigPerUser, fromDiscardOrBotBrigToHand, isAutomaticInstruction } from '../../../lib/effectSteps';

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
  face: 'up',
});
const ids = (cards: CardInstance[] | undefined) => (cards ?? []).map((c) => c.id);

// Mission 1 is the trigger's mission card, akr, with two ships: one with ann aboard, then one with bo, a user.
function table(extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    opponent: 'bot',
    botBrig: ['p1', 'p2', 'p3'].map((id) => card(id, 'personnel')),
    discard: [card('dead', 'personnel')],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 1 ? card('akr', 'mission') : null,
      ships:
        i === 1
          ? [
              { ...card('first', 'ship'), crew: [card('ann', 'personnel')] },
              { ...card('second', 'ship'), crew: [card('bo', 'personnel')] },
            ]
          : [],
      awayTeam: [],
      underMission: [],
    })),
    ...extra,
  };
}

const used = (eventUsers: string[], record: EffectStepRecord = { step: 'fromBotBrig', cards: [] }): RecordEntry => ({
  kind: 'triggerUsed',
  turn: 1,
  target: { entry: 0, source: 'akr', row: 0, event: { kind: 'missionCompleted', n: 0 } },
  card: 'akr',
  effect: { steps: [record] },
  eventUsers,
});

describe("the bot's brig as one source (#2318)", () => {
  it("gives the bot's brig, the longest held first, to Kira Nerys's candidates after the discard pile", () => {
    expect(ids(sourceCardsOf(table(), { kind: 'botBrig' }))).toEqual(['p1', 'p2', 'p3']);
    const kira = fromDiscardOrBotBrigToHand(1, 'personnel', [{ types: ['personnel'] }]);
    expect(kira.of).toMatchObject({ source: { kind: 'discardPile' }, orFrom: { kind: 'botBrig' } });
    expect(ids(takeCandidates(table(), kira.of))).toEqual(['dead', 'p1', 'p2', 'p3']);
    expect(cardSourceText({ kind: 'botBrig' })).toBe("the opponent's brig");
  });

  it('gives none in a game by hand, whose bot brig is empty', () => {
    expect(sourceCardsOf({ ...initialTableState }, { kind: 'botBrig' })).toEqual([]);
  });
});

describe('Akritirian Detention Facility as the verb place (#2318)', () => {
  const step = fromBotBrigPerUser();

  it('is a place from the source, one for each user of the cover, aboard the ship here, with no input', () => {
    expect(step).toEqual({
      kind: 'place',
      of: { kind: 'fromSource', source: { kind: 'botBrig' }, onePer: { kind: 'coverUsers' } },
      to: { kind: 'aboardShipHere', prefer: { kind: 'coverUsers' } },
    });
    expect(isAutomaticInstruction(step)).toBe(true);
    expect(placeRecordName(step)).toBe('fromBotBrig');
  });

  it("places one of the brig for each user aboard a user's ship, and emits a place event and no played event", () => {
    const ran = runPlace(table(), used(['bo', 'cy']), 'akr', step)!;
    expect(ids(ran.table.botBrig)).toEqual(['p3']);
    expect(ids(ran.table.missions[1].ships[1].crew)).toEqual(['bo', 'p1', 'p2']);
    expect(ran.record).toEqual({ step: 'fromBotBrig', cards: ['p1', 'p2'], ship: 'second' });
    const events = gameEventsOf(used(['bo', 'cy'], ran.record), ran.table);
    expect(events.filter((e) => e.kind === 'placed')).toEqual([
      {
        kind: 'placed',
        cards: [
          { id: 'p1', name: 'p1' },
          { id: 'p2', name: 'p2' },
        ],
        to: 'aboardShipHere',
        missionIndex: 1,
        step: 'cards.placed',
      },
    ]);
    expect(events.some((e) => e.kind === 'played')).toBe(false);
  });

  it('places aboard the first ship there when no user is aboard one', () => {
    const ran = runPlace(table(), used(['cy']), 'akr', step)!;
    expect(ids(ran.table.missions[1].ships[0].crew)).toEqual(['ann', 'p1']);
    expect(ran.record).toEqual({ step: 'fromBotBrig', cards: ['p1'], ship: 'first' });
  });

  it('has no effect, and no event, with no ship there or an empty brig', () => {
    const noShip = table();
    noShip.missions[1] = { ...noShip.missions[1], ships: [] };
    const empty = table({ botBrig: [] });
    for (const t of [noShip, empty]) {
      const ran = runPlace(t, used(['bo']), 'akr', step);
      expect(ran).toEqual({ table: t, record: { step: 'fromBotBrig', cards: [] } });
      expect(gameEventsOf(used(['bo'], ran!.record), t).filter((e) => e.kind === 'placed')).toEqual([]);
    }
    expect(runPlace(table(), used(['bo']), undefined, step)).toBeNull();
  });

  it('reads a saved record of the old kind with the same log text', () => {
    expect(logEntryText(used(['bo'], { step: 'fromBotBrig', cards: ['p1', 'p2'], ship: 'second' }))).toContain(
      "took p1 and p2 from the opponent's brig aboard second",
    );
    expect(logEntryText(used(['bo'], { step: 'fromBotBrig', cards: [] }))).toContain("took no one from the opponent's brig");
  });
});
