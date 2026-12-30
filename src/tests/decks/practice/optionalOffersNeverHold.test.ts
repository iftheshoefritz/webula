// Issue #3138: an optional offer never holds the player's next step. The step declines the optional offers that stand,
// as Pass does, in its own entry (`declined`), so one undo brings them back; a mandatory offer still holds it.
//
// Empok Nor Deadly Salvage's 3.g row (`?fixture=bot-about-to-face`) and Cardassian Protectorate's counter-draw row are
// mandatory, as their cards read: no "may". The tests of an optional offer read them as optional through `mockOptional`,
// since no card of the card data has an optional row at those moments.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { initialTableState, type CardInstance } from '../../../app/decks/practice/tableReducer';
import {
  aboutToDrawCardTriggersOf,
  aboutToFaceTriggersOf,
  botResolveOffersOf,
  pendingTriggersOf,
  stepHeldBy,
  triggerWindowOf,
} from '../../../app/decks/practice/triggers';
import type { TriggerRow } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// The titles whose rows read as optional in a test.
const mockOptional = new Set<string>();
jest.mock('../../../lib/triggers', () => {
  const actual = jest.requireActual('../../../lib/triggers');
  return new Proxy(actual, {
    get: (target, key) =>
      key === 'responseOfRow'
        ? (row: TriggerRow) => {
            const response = target.responseOfRow(row);
            return mockOptional.has(row.title) ? { ...response, mandatory: false } : response;
          }
        : target[key],
  });
});

const EMPOK_NOR = 'Empok Nor Deadly Salvage';
const PROTECTORATE = 'Cardassian Protectorate';

const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((g, a) => gameReducer(g, withShuffleOrders(g.table, a, g.log)), s);

afterEach(() => mockOptional.clear());

describe('the Resolve at 3.g (#3138)', () => {
  // The fixture's top card, turned face down, then revealed by a logged flip, as in a game: the 3.g offers stand at it.
  const deal = () => {
    const { table } = dealRevealFixtureWithDeck('bot-about-to-face', true);
    const [top, ...rest] = table.dilemmaStack;
    const before = {
      ...table,
      dilemmaStack: [{ ...top, face: 'down' as const }, ...rest],
      attempt: { ...table.attempt!, botRevealed: [], revealSnapshot: undefined },
    };
    return run(initialGameState(before), { type: 'flip', id: top.id });
  };

  it('is held by a mandatory offer, which it names', () => {
    const s = deal();
    expect(stepHeldBy(s, botResolveOffersOf)?.name).toBe(EMPOK_NOR);
    expect(run(s, botResolveStepOf(s)!.press)).toBe(s);
  });

  it('declines an optional offer and resolves the dilemma, in one entry that one undo takes back', () => {
    mockOptional.add(EMPOK_NOR);
    const s = deal();
    expect(triggerWindowOf(s)?.pass.map((o) => o.name)).toEqual([EMPOK_NOR]);
    expect(stepHeldBy(s, botResolveOffersOf)).toBeNull();
    const pressed = run(s, botResolveStepOf(s)!.press);
    expect(pressed.log).toHaveLength(s.log.length + 1);
    const entry = pressed.log.at(-1)!;
    expect(entry).toMatchObject({ kind: 'dilemmaResolved', declined: { cards: [EMPOK_NOR] } });
    expect(entry.declined?.targets).toEqual([aboutToFaceTriggersOf(s)[0].target]);
    expect(logEntryText(entry)).toMatch(new RegExp(`^Passed: ${EMPOK_NOR}; Resolved Chula: Echoes`));
    // No one was killed: the offer was declined, not used.
    expect(pressed.table.discard.filter((c) => c.card?.type === 'personnel')).toEqual([]);
    expect(aboutToFaceTriggersOf(pressed)).toEqual([]);
    const undone = run(pressed, { type: 'undo' });
    expect(undone.log).toEqual(s.log);
    expect(undone.table).toEqual(s.table);
    expect(aboutToFaceTriggersOf(undone).map((o) => o.name)).toEqual([EMPOK_NOR]);
    // A redo keeps the decline.
    const redone = run(undone, { type: 'redo' });
    expect(redone.log).toEqual(pressed.log);
    expect(aboutToFaceTriggersOf(redone)).toEqual([]);
  });
});

describe('the held counter draw (#3138)', () => {
  const real = (id: string, name: string): CardInstance => ({
    id,
    card: { ...cardData.find((r) => r.originalName === name)!, count: 1 },
    face: 'up',
  });
  const deckCard = (id: string): CardInstance => ({
    id,
    card: { collectorsinfo: id, imagefile: id, type: 'event', name: id, originalName: id, cost: '1' } as CardInstance['card'],
    face: 'up',
  });
  const DRAW: GameAction = { type: 'drawCard', from: 'drawDeck', to: 'hand' };
  const held = () =>
    run(
      initialGameState({
        ...initialTableState,
        segment: 'playAndDraw',
        core: [real('cp', PROTECTORATE)],
        drawDeck: ['d1', 'd2', 'd3'].map(deckCard),
      }),
      DRAW,
    );

  it('is held by a mandatory offer', () => {
    const s = held();
    expect(s.table.heldDraw).toBe(true);
    expect(stepHeldBy(s, aboutToDrawCardTriggersOf)?.name).toBe(PROTECTORATE);
    expect(run(s, DRAW)).toBe(s);
  });

  it('completes on the next draw, which declines an optional offer; one undo holds it again with its offer', () => {
    mockOptional.add(PROTECTORATE);
    const s = held();
    const drew = run(s, DRAW);
    expect(drew.table.heldDraw).toBeUndefined();
    expect(drew.table.hand.map((c) => c.id)).toEqual(['d1']);
    expect(drew.log).toHaveLength(s.log.length + 1);
    expect(logEntryText(drew.log.at(-1)!)).toMatch(new RegExp(`^Passed: ${PROTECTORATE}; Drew a card`));
    expect(pendingTriggersOf(drew)).toEqual([]);
    const undone = run(drew, { type: 'undo' });
    expect(undone.table).toEqual(s.table);
    expect(aboutToDrawCardTriggersOf(undone).map((o) => o.name)).toEqual([PROTECTORATE]);
  });
});
