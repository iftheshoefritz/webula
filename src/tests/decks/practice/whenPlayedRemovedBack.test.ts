import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { recordStepName } from '../../../app/decks/practice/game/runStage';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
import { takenEventsOf } from '../../../app/decks/practice/game/events/cardVerbs';
import { playModelOf, playStagesOf } from '../../../lib/playModels';
import { downloadMayTakeNone } from '../../../lib/effectSteps';
import { cardDefinitionOf } from '../../../lib/cards';

// Issue #2879 (part of #2796, #2760): Benjamin Sisko Man of Two Worlds, a "may" download and/or a take of each personnel
// removed from the game back into the discard pile. The title and its text are real; every other card is invented.

const SISKO = 'Benjamin Sisko Man of Two Worlds';
const CLAUSE =
  'When you play this personnel, you may download a Prophet card and/or take each personnel you own that has been removed from the game and place them in your discard pile.';

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, cost: '2', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const personnel = (id: string, name: string, extra: Partial<CardInstance> = {}) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, affiliation: 'bajoran' }, extra);
const mission = (i: number) =>
  card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: i === 4 ? 'h' : 'p' });

const DECK = [
  card(
    'prophet',
    { type: 'event', name: 'invented prophet event', originalName: 'Invented Prophet Event', keywords: 'Prophet.' },
    { face: 'down' },
  ),
  card('other', { type: 'event', name: 'invented event', originalName: 'Invented Event' }, { face: 'down' }),
];

const DISCARD = [
  personnel('gone1', 'Invented Exile', { removedFromGame: true }),
  card('goneEvent', { type: 'event', name: 'invented lost event', originalName: 'Invented Lost Event' }, { removedFromGame: true }),
  personnel('dead', 'Invented Casualty'),
  personnel('gone2', 'Invented Wanderer', { removedFromGame: true }),
];

function table(): TableState {
  return {
    ...initialTableState,
    hand: [personnel('p', SISKO)],
    drawDeck: DECK,
    discard: DISCARD,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: mission(i), ships: [], awayTeam: [], underMission: [] })),
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const played = () =>
  send(initialGameState(table()), { type: 'move', id: 'p', to: { zone: 'missionPile', missionIndex: 4, pile: 'awayTeam' } });
const removed = (t: TableState) => t.discard.filter((c) => c.removedFromGame).map((c) => c.id);
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

describe('Benjamin Sisko Man of Two Worlds (#2879)', () => {
  it('quotes its clause in a play ability of two "may" stages', () => {
    expect(cardDefinitionOf(SISKO)?.abilities.some((a) => a.clause === CLAUSE && a.model?.concern === 'play')).toBe(true);
    expect(playStagesOf(playModelOf(SISKO)!).map((s) => ({ step: recordStepName(s.lead), may: s.may }))).toEqual([
      { step: 'download', may: true },
      { step: 'fromDiscard', may: true },
    ]);
  });

  it('downloads a Prophet card, then places each personnel removed from the game in the discard pile', () => {
    const game = played();
    expect(downloadMayTakeNone(pendingPlayEffectOf(game)!.stage)).toBe(true);
    const took = send(game, { type: 'effectStep', ids: ['prophet'] });
    expect(ids(took.table.hand)).toEqual(['prophet']);
    expect(pendingPlayEffectOf(took)?.stage.lead.kind).toBe('take');
    const back = send(took, { type: 'effectStep', ids: ['gone1', 'gone2'] });
    expect(pendingPlayEffectOf(back)).toBeNull();
    // The personnel are back in the game, where they lay; the event removed from the game stays removed.
    expect(ids(back.table.discard)).toEqual(['gone1', 'goneEvent', 'dead', 'gone2']);
    expect(removed(back.table)).toEqual(['goneEvent']);
    const effect = back.table.effect?.plays?.at(-1);
    expect(takenEventsOf(back.table, effect)).toEqual([
      {
        kind: 'taken',
        cards: [
          { id: 'gone1', name: 'Invented Exile' },
          { id: 'gone2', name: 'Invented Wanderer' },
        ],
        to: 'discardPile',
      },
    ]);
    expect(gameLogText(back.log)).toContain('placed Invented Exile and Invented Wanderer removed from the game in the discard pile');
  });

  it('"and/or": takes no Prophet card and still places the personnel back', () => {
    const none = send(played(), { type: 'effectStep', ids: [] });
    expect(ids(none.table.drawDeck).sort()).toEqual(['other', 'prophet']);
    const back = send(none, { type: 'effectStep', ids: ['gone1', 'gone2'] });
    expect(removed(back.table)).toEqual(['goneEvent']);
  });

  it('a Skip of the take leaves the cards removed from the game', () => {
    const took = send(played(), { type: 'effectStep', ids: ['prophet'] });
    const skipped = send(took, { type: 'effectSkip' });
    expect(pendingPlayEffectOf(skipped)).toBeNull();
    expect(removed(skipped.table)).toEqual(['gone1', 'goneEvent', 'gone2']);
    expect(gameLogText(skipped.log)).toContain('skipped the move from the discard pile');
  });

  it('a Skip of the download runs nothing after it', () => {
    const skipped = send(played(), { type: 'effectSkip' });
    expect(pendingPlayEffectOf(skipped)).toBeNull();
    expect(skipped.table.effect?.plays?.at(-1)?.steps.every((s) => 'skipped' in s)).toBe(true);
    expect(removed(skipped.table)).toEqual(['gone1', 'goneEvent', 'gone2']);
    expect(ids(skipped.table.drawDeck)).toEqual(['prophet', 'other']);
  });

  it('refuses a take of only some of the personnel', () => {
    const took = send(played(), { type: 'effectStep', ids: ['prophet'] });
    const some = send(took, { type: 'effectStep', ids: ['gone1'] });
    expect(removed(some.table)).toEqual(['gone1', 'goneEvent', 'gone2']);
  });
});
