// Issue #2611: Change of Heart, an interrupt. "To play this interrupt, you must command three [Rom] personnel. When a
// random selection is made by a dilemma, you may ignore its results and select again." The `selectAgain` step of Let's
// Try That Again, Shall We? (#1847), from the hand and on any dilemma whose roll is kept, taken on the revealed card's
// own button before the dilemma's first action. Its use rolls the kept roll again and sends it to the discard pile.
import { botResolveOf, revealPicksOf } from '../../../app/decks/practice/attempt';
import { practiceFixtureOf } from '../../../app/decks/practice/practiceFixtures';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { selectAgainEventOf, type TableState } from '../../../app/decks/practice/tableReducer';
import { cardDefinitionOf } from '../../../lib/cards';
import { BOT_CHANGE_OF_HEART_CREW, CHANGE_OF_HEART_TITLE } from '../../../lib/practiceDeck';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const rowOf = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no card ${name}`);
  return row;
};
const gametextOf = (title: string) => String(rowOf(title).gametext).replace(/""/g, '"');
const REQUIREMENT = 'To play this interrupt, you must command three [Rom] personnel.';

// A revealed dilemma with its roll kept, Change of Heart at the end of the hand and `rom` [Rom] personnel at the end of
// Bilana System's crew.
const deal = (fixture: string, rom = 3, extras: { core?: any[] } = {}): TableState =>
  dealRevealFixtureWithDeck(fixture, true, {
    hand: [rowOf(CHANGE_OF_HEART_TITLE)],
    crew: BOT_CHANGE_OF_HEART_CREW.slice(0, rom).map(rowOf),
    ...extras,
  }).table;

// A seeded random function, so each roll is the same on every run.
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

describe('the rows (#2611)', () => {
  it('quote its game text: the play requirement, and a row of the hand on any revealed dilemma with a kept roll', () => {
    expect(cardDefinitionOf(CHANGE_OF_HEART_TITLE)!.abilities.map((a) => a.clause)).toEqual([
      REQUIREMENT,
      'When a random selection is made by a dilemma, you may ignore its results and select again.',
    ]);
    const [row] = triggerRowsOf(CHANGE_OF_HEART_TITLE);
    expect(gametextOf(CHANGE_OF_HEART_TITLE)).toBe(`${REQUIREMENT} ${row.text}`.toLowerCase());
    expect([row.source, row.event.kind, row.may, row.steps]).toEqual(['hand', 'dilemmaRevealed', true, [{ kind: 'selectAgain' }]]);
    expect(row.condition).toBeDefined();
  });
});

describe('Change of Heart (#2611)', () => {
  it('is offered on a revealed dilemma with a kept roll, with three [Rom] personnel and not with two', () => {
    const table = deal('bot-change-of-heart');
    expect(table.dilemmaStack[0].card?.originalName).toBe('Hard of Heart');
    expect(table.attempt!.revealSnapshot!.picks!.flat()).toHaveLength(2);
    expect(selectAgainEventOf(table)?.card?.originalName).toBe(CHANGE_OF_HEART_TITLE);
    expect(selectAgainEventOf(deal('bot-change-of-heart', 2))).toBeUndefined();
  });

  it("is offered on a dilemma that is not a planet one, unlike Let's Try That Again", () => {
    const table = deal('bot-resolve-becalmed', 3, { core: [rowOf("Let's Try That Again, Shall We?")] });
    expect(table.dilemmaStack[0].card?.dilemmatype).not.toBe('p');
    expect(selectAgainEventOf(table)?.card?.originalName).toBe(CHANGE_OF_HEART_TITLE);
    expect(selectAgainEventOf(deal('bot-resolve-becalmed', 0, { core: [rowOf("Let's Try That Again, Shall We?")] }))).toBeUndefined();
  });

  it('is not offered once an action of the dilemma is applied', () => {
    const table = deal('bot-change-of-heart');
    const applied: TableState = {
      ...table,
      attempt: { ...table.attempt!, revealSnapshot: { ...table.attempt!.revealSnapshot!, applied: [{ op: 'stop', ids: [] }] as any } },
    };
    expect(selectAgainEventOf(applied)).toBeUndefined();
  });

  it('rolls the selection again and sends the interrupt to the discard pile, and one undo restores both', () => {
    const table = deal('bot-change-of-heart');
    const card = selectAgainEventOf(table)!;
    const before = table.attempt!.revealSnapshot!.picks!;
    let picks: string[][] | undefined;
    for (let seed = 1; seed < 50 && !picks; seed++) {
      const roll = revealPicksOf(table, seeded(seed * 31));
      if (roll && JSON.stringify(roll) !== JSON.stringify(before)) picks = roll;
    }
    expect(picks).toBeDefined();
    const game = gameReducer(initialGameState(table), { type: 'selectAgain', eventId: card.id, picks });
    expect(game.table.attempt!.revealSnapshot!.picks).toEqual(picks);
    expect(game.table.hand.some((c) => c.id === card.id)).toBe(false);
    expect(game.table.discard.at(-1)!.id).toBe(card.id);
    expect(logEntryText(game.log.at(-1)!)).toBe(
      `${CHANGE_OF_HEART_TITLE}: Hard of Heart selected again, and ${CHANGE_OF_HEART_TITLE} went to the discard pile`,
    );
    const resolve = botResolveOf(game.table);
    expect(resolve.resolvable && resolve.changes.flatMap((c) => c.ids).every((id) => picks!.flat().includes(id))).toBe(true);
    // Once used, it is in the discard pile and offers nothing more.
    expect(selectAgainEventOf(game.table)).toBeUndefined();
    const undone = gameReducer(game, { type: 'undo' });
    expect(undone.table.attempt!.revealSnapshot!.picks).toEqual(before);
    expect(undone.table.hand.some((c) => c.id === card.id)).toBe(true);
  });
});

describe('?fixture=bot-change-of-heart (#2611)', () => {
  it('adds Change of Heart to the hand and three [Rom] personnel to the crew', () => {
    const fixture = practiceFixtureOf('bot-change-of-heart')!;
    const extras = fixture.extras(cardData)!;
    expect(fixture).toMatchObject({ bot: true });
    expect(extras.lateHand.map((r: any) => r.originalName)).toEqual([CHANGE_OF_HEART_TITLE]);
    expect(extras.crew.map((r: any) => r.originalName)).toEqual(BOT_CHANGE_OF_HEART_CREW);
    expect(extras.crew.every((r: any) => r.type === 'personnel' && r.affiliation === 'romulan')).toBe(true);
    expect(extras.core).toEqual([]);
  });
});
