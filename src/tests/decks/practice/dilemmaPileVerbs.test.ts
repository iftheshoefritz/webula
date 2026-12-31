// Issue #2348 (part 7d of #2297): the verbs remove from the game and remove damage on the move primitive. Glossary ›
// remove from the game (p. 19): "do not place it in any discard pile. Instead, separate it from all other cards in the
// game." Other Important Rules › Damage (p. 14): "When you remove a damage card, place it in its owner's discard pile.
// Exception: Any dilemma is returned face up to the bottom of its owner's dilemma pile." Each verb records the shape the
// step wrote before it, so a saved game reads the same, and emits its own event. The cards are invented.
import type { PendingOrder } from '../../../app/decks/practice/game/pending';
import { isPlayEffectRecord, type EffectStepRecord, type RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { runRemoveDamage } from '../../../app/decks/practice/game/instructions/removeDamage';
import { runRemoveFromGame } from '../../../app/decks/practice/game/instructions/removeFromGame';
import { removeFromGame } from '../../../app/decks/practice/game/removeFromGame';
import { recordStepName, runStage } from '../../../app/decks/practice/game/runStage';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import {
  isAutomaticInstruction,
  removeDamage,
  removeDilemmaFromGame,
  removeRevealedDilemmasFromGame,
  removeTopDilemmasFromGame,
  type EffectStage,
  type Instruction,
} from '../../../lib/effectSteps';
import { STEP_OF_EVENT } from '../../../lib/triggers/model';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string, extra: Record<string, unknown> = {}, more: Partial<CardInstance> = {}): CardInstance => ({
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
  ...more,
});
const damage = (id: string, type: 'dilemma' | 'event') =>
  card(id, type, { gametext: 'Place this on your ship. Damage - This ship is Range -2.' });
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

// The core holds the dilemma free and the dilemma covered with a card on it; the dilemma pile p1 to p3; at mission 1 the
// ship ship1 with the crew member eng, and on it the Damage cards rift (a dilemma) and scorch (an event) and the card
// boost, which is not one.
function table(): TableState {
  return {
    ...initialTableState,
    core: [card('free', 'dilemma'), { ...card('covered', 'dilemma'), placedOn: [card('on1', 'equipment')] }],
    dilemmaPile: ['p1', 'p2', 'p3'].map((id) => card(id, 'dilemma', {}, { face: 'down' })),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: card(`m${i}`, 'mission', { missiontype: 's' }),
      ships:
        i === 1
          ? [
              {
                ...card('ship1', 'ship'),
                crew: [card('eng', 'personnel')],
                placedOn: [card('boost', 'event'), damage('rift', 'dilemma'), damage('scorch', 'event')],
              },
            ]
          : [],
      awayTeam: [],
      underMission: [],
    })),
  };
}

const effect = (...steps: EffectStepRecord[]) => ({ steps });
const orderUsed = (record: EffectStepRecord): RecordEntry => ({
  kind: 'orderUsed',
  turn: 1,
  id: 'src',
  card: 'src',
  order: 0,
  effect: effect(record),
});
const kinds = (entry: RecordEntry, t: TableState) => gameEventsOf(entry, t).map((e) => e.kind);
const stage = (step: Instruction): EffectStage => ({ index: 0, lead: step, steps: [step], may: false });
const spend = (step: Instruction) => ({ kind: 'spend' as const, slot: 0, stage: stage(step) });
const order = (step: Instruction, id: string) => ({ kind: 'order' as const, pending: { id } as PendingOrder, stage: stage(step) });

describe('the verb remove from the game (#2297)', () => {
  it('is one verb with three selectors, and keeps the record name of the kind it replaced', () => {
    expect(removeDilemmaFromGame()).toEqual({ kind: 'removeFromGame', of: { kind: 'pickedDilemma' } });
    expect(removeTopDilemmasFromGame(2)).toEqual({ kind: 'removeFromGame', of: { kind: 'dilemmaPileTop', count: 2 } });
    expect(removeRevealedDilemmasFromGame('planet')).toEqual({
      kind: 'removeFromGame',
      of: { kind: 'revealedThisWay', withCopyBeneath: 'planet' },
    });
    expect(isAutomaticInstruction(removeDilemmaFromGame())).toBe(false);
    expect(isAutomaticInstruction(removeTopDilemmasFromGame(2))).toBe(true);
    expect(isAutomaticInstruction(removeRevealedDilemmasFromGame('planet'))).toBe(true);
    expect(recordStepName(removeDilemmaFromGame())).toBe('remove');
    expect(recordStepName(removeTopDilemmasFromGame(2))).toBe('remove');
    expect(STEP_OF_EVENT.removedFromGame).toBe('cards.removedFromGame');
  });

  it('removes the picked dilemma, flagged in the discard pile, and emits removedFromGame and no discarded', () => {
    const ran = runRemoveFromGame(table(), removeDilemmaFromGame(), ['free'], [])!;
    expect(ids(ran.table.core)).toEqual(['covered']);
    expect(ran.table.discard.map((c) => [c.id, c.removedFromGame])).toEqual([['free', true]]);
    expect(ran.record).toEqual({ step: 'remove', removed: 'free' });
    expect(gameEventsOf(orderUsed(ran.record!), ran.table)).toEqual([
      { kind: 'removedFromGame', from: 'pickedDilemma', cards: [{ id: 'free', name: 'free' }], step: 'cards.removedFromGame' },
    ]);
    expect(kinds(orderUsed(ran.record!), ran.table)).not.toContain('discarded');
  });

  it('removes the top of the dilemma pile with no pick, and none in a bot game', () => {
    const ran = runRemoveFromGame(table(), removeTopDilemmasFromGame(2), undefined, [])!;
    expect(ids(ran.table.dilemmaPile)).toEqual(['p3']);
    expect(ran.record).toEqual({ step: 'remove', cards: ['p1', 'p2'] });
    expect(gameEventsOf(orderUsed(ran.record!), ran.table)).toEqual([
      {
        kind: 'removedFromGame',
        from: 'dilemmaPileTop',
        cards: [
          { id: 'p1', name: 'p1' },
          { id: 'p2', name: 'p2' },
        ],
        step: 'cards.removedFromGame',
      },
    ]);
    const bot = { ...table(), opponent: 'bot' as const };
    const none = runRemoveFromGame(bot, removeTopDilemmasFromGame(2), undefined, [])!;
    expect(none.table).toBe(bot);
    expect(none.record).toEqual({ step: 'remove', cards: [] });
    expect(kinds(orderUsed(none.record!), none.table)).toEqual([]);
  });

  it('gives the cards revealed this way to the reveal, whose record gives the event', () => {
    const t = table();
    // No copy of p1 is beneath a planet mission, so the filter keeps none.
    const ran = runRemoveFromGame(t, removeRevealedDilemmasFromGame('planet'), undefined, [t.dilemmaPile[0]])!;
    expect(ran).toEqual({ table: t, removed: [] });
    // The reveal's record of a save names the removed card: the event reads it back.
    const removed = removeFromGame(t, ['p1'])!;
    const record = { step: 'revealDilemmas', cards: ['p1', 'p2'], removed: ['p1'] } as EffectStepRecord;
    expect(gameEventsOf(orderUsed(record), removed).filter((e) => e.kind === 'removedFromGame')).toEqual([
      { kind: 'removedFromGame', from: 'revealedThisWay', cards: [{ id: 'p1', name: 'p1' }], step: 'cards.removedFromGame' },
    ]);
  });

  it('refuses a pick that is not a candidate, and leaves the table unchanged', () => {
    const t = table();
    for (const pick of [['covered'], ['on1'], ['free', 'covered'], [], undefined])
      expect(runRemoveFromGame(t, removeDilemmaFromGame(), pick, [])).toBeNull();
    expect(runStage(initialGameState(t), spend(removeDilemmaFromGame()), { ids: ['covered'] })).toBeNull();
    expect(removeFromGame(t, ['gone'])).toBeNull();
  });

  it('replays a saved stage of the old shape to the same table, log line and the new event', () => {
    // A save from `main` holds the action `{ ids }` of a `removeDilemma` stage and the record `remove`.
    const t = table();
    const ran = runStage(initialGameState(t), spend(removeDilemmaFromGame()), { ids: ['free'] })!;
    expect(ids(ran.table.core)).toEqual(['covered']);
    expect(ran.table.discard.map((c) => [c.id, c.removedFromGame])).toEqual([['free', true]]);
    expect(ran.record).toMatchObject({ step: 'remove', removed: 'free' });
    const old = { step: 'remove', removed: 'free' } as EffectStepRecord;
    expect(isPlayEffectRecord(effect(old))).toBe(true);
    expect(logEntryText(orderUsed(old))).toContain('removed free from the game');
    expect(kinds(orderUsed(old), ran.table)).toEqual(['removedFromGame']);
    const top = { step: 'remove', cards: ['p1', 'p2'] } as EffectStepRecord;
    expect(logEntryText(orderUsed(top))).toContain('removed p1 and p2, the top of the dilemma pile, from the game');
    expect(runStage(initialGameState(t), spend(removeTopDilemmasFromGame(2)), {})!.record).toMatchObject(top);
  });
});

describe('the verb remove damage (#2297)', () => {
  it('is its own verb, with its own event', () => {
    expect(removeDamage()).toEqual({ kind: 'removeDamage' });
    expect(recordStepName(removeDamage())).toBe('removeDamage');
    expect(STEP_OF_EVENT.damageRemoved).toBe('damage.removed');
  });

  it('removes a dilemma to the bottom of the dilemma pile, and emits damageRemoved', () => {
    const ran = runRemoveDamage(table(), removeDamage(), 'eng', ['rift'])!;
    expect(ids(ran.table.missions[1].ships[0].placedOn ?? [])).toEqual(['boost', 'scorch']);
    expect(ids(ran.table.dilemmaPile)).toEqual(['p1', 'p2', 'p3', 'rift']);
    expect(ran.record).toEqual({ step: 'removeDamage', card: 'rift', ship: 'ship1', to: 'dilemmaPile' });
    expect(gameEventsOf(orderUsed(ran.record), ran.table)).toEqual([
      {
        kind: 'damageRemoved',
        cards: [{ id: 'rift', name: 'rift' }],
        ship: { id: 'ship1', name: 'ship1' },
        to: 'dilemmaPileBottom',
        step: 'damage.removed',
      },
    ]);
  });

  it('removes any other card to the discard pile, and its event is not a discard', () => {
    const ran = runRemoveDamage(table(), removeDamage(), 'eng', ['scorch'])!;
    expect(ids(ran.table.discard)).toEqual(['scorch']);
    expect(ran.record).toEqual({ step: 'removeDamage', card: 'scorch', ship: 'ship1', to: 'discard' });
    expect(kinds(orderUsed(ran.record), ran.table)).toEqual(['damageRemoved']);
  });

  it('takes no pick with no Damage card, and gives no event', () => {
    const t = table();
    const bare = {
      ...t,
      missions: t.missions.map((m, i) => (i === 1 ? { ...m, ships: [{ ...m.ships[0], placedOn: [card('boost', 'event')] }] } : m)),
    };
    const ran = runRemoveDamage(bare, removeDamage(), 'eng', [])!;
    expect(ran).toEqual({ table: bare, record: { step: 'removeDamage', ship: 'ship1' } });
    expect(kinds(orderUsed(ran.record), ran.table)).toEqual([]);
    expect(runRemoveDamage(bare, removeDamage(), 'eng', ['boost'])).toBeNull();
  });

  it('refuses a pick that is not a candidate, and leaves the table unchanged', () => {
    const t = table();
    for (const pick of [['boost'], ['rift', 'scorch'], [], ['p1']]) expect(runRemoveDamage(t, removeDamage(), 'eng', pick)).toBeNull();
    expect(runStage(initialGameState(t), order(removeDamage(), 'eng'), { ids: ['boost'] })).toBeNull();
  });

  it('replays a saved stage of the old shape to the same table, log line and the new event', () => {
    // A save from `main` holds the action `{ ids }` of the order's `removeDamage` stage and its record.
    const t = table();
    const ran = runStage(initialGameState(t), order(removeDamage(), 'eng'), { ids: ['rift'] })!;
    expect(ids(ran.table.dilemmaPile)).toEqual(['p1', 'p2', 'p3', 'rift']);
    const old = { step: 'removeDamage', card: 'rift', ship: 'ship1', to: 'dilemmaPile' } as EffectStepRecord;
    expect(ran.record).toMatchObject(old);
    expect(isPlayEffectRecord(effect(old))).toBe(true);
    expect(logEntryText(orderUsed(old))).toContain('removed rift from ship1 to the bottom of the dilemma pile');
    expect(kinds(orderUsed(old), ran.table)).toEqual(['damageRemoved']);
  });
});
