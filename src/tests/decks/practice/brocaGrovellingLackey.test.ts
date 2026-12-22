// Issue #2665: Broca Grovelling Lackey, "Order - Discard a card from hand and reveal an event from hand to download a
// copy of that event. You may do this only once each turn." The second user of a cost's reveal of a card of the hand
// (Discreet Inquiry is the first). The revealed event stays in the hand (Glossary › reveal, p. 19), and the download
// takes a card of its card title (Other Important Rules › Uniqueness, p. 13). Broca is the published card; every other
// card is invented.
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { orderModelsOf } from '../../../lib/orderModels';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string, row: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, cost: '1', type, name: id, originalName: id, gametext: '', ...row } as CardInstance['card'],
  face: 'up',
});
const BROCA = card('broca', 'personnel', {
  name: 'broca grovelling lackey',
  originalName: 'Broca Grovelling Lackey',
  title: 'Broca',
  gametext:
    'Order - Discard a card from hand and reveal an event from hand to download a copy of that event. You may do this only once each turn.',
});
const event = (id: string, title: string) => card(id, 'event', { name: title.toLowerCase(), originalName: title, title });
const ids = (cards: CardInstance[] | undefined) => (cards ?? []).map((c) => c.id);

const table = (over: Partial<TableState> = {}): TableState => ({
  ...initialTableState,
  segment: 'orders',
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: card(`m${i}`, 'mission', { name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'p' }),
    ships: [],
    awayTeam: i === 0 ? [BROCA] : [],
    underMission: [],
  })),
  ...over,
});

const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
  gameReducer(game, withShuffleOrders(game.table, action, game.log));
const offered = (game: GameState) => availableOrdersOf(game).some((o) => o.instance.id === 'broca' && o.model.index === 0);

describe("Broca Grovelling Lackey's order (#2665)", () => {
  const start = () =>
    initialGameState(
      table({
        hand: [card('junk', 'equipment'), event('gambit', 'Invented Gambit')],
        drawDeck: [event('other', 'Invented Ruse'), event('copy', 'Invented Gambit'), card('eq', 'equipment')],
      }),
    );

  it('discards a card, reveals an event that stays in the hand, and downloads a copy of it; once each turn', () => {
    const [model] = orderModelsOf('Broca Grovelling Lackey');
    expect(model.cost.map((s) => s.kind)).toEqual(['discard', 'reveal']);
    const s = start();
    expect(offered(s)).toBe(true);
    // The revealed card must be an event.
    expect(dispatch(s, { type: 'useOrder', id: 'broca', order: 0, picks: [['gambit'], ['junk']] })).toBe(s);
    const used = dispatch(s, { type: 'useOrder', id: 'broca', order: 0, picks: [['junk'], ['gambit']] });
    expect(ids(used.table.discard)).toEqual(['junk']);
    expect(ids(used.table.hand)).toEqual(['gambit']);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('download');
    expect(dispatch(used, { type: 'effectStep', ids: ['other'] })).toBe(used);
    const done = dispatch(used, { type: 'effectStep', ids: ['copy'] });
    expect(ids(done.table.hand).sort()).toEqual(['copy', 'gambit']);
    expect(pendingOrderOf(done)).toBeNull();
    expect(isRecordEntry(JSON.parse(JSON.stringify(done.log[0])))).toBe(true);
    expect(logEntryText(done.log[0])).toContain('discarded junk, revealed Invented Gambit from the hand');
    expect(offered(done)).toBe(false);
  });
});
