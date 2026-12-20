// Issue #2485 (part B of #2438): Consume, and Debate Over Dinner's "one less".
//
// Rulebook v4, Glossary › dilemmas (p. 17): "Cave-In reads: Consume: 1. (Your opponent places the top card of his or her
// dilemma pile face up beneath this mission.)", and Glossary › Consume (p. 17): "X is determined by the number of cards
// actually placed underneath the mission by this text." Debate Over Dinner: "When a Consume dilemma is revealed at this
// mission, place one less dilemma under this mission than that Consume dilemma indicates." The dilemmas are the real
// ones of the card data, revealed at Moab IV's away team: Frozen in Place ("Consume: 2.") and Heart to Heart ("Consume:
// 1."). Consume acts as the first action of the dilemma's Resolve (the decision on #2438).
import { BOT_REVEAL_FIXTURES, botResolveOf, consumeOf, type BotRevealFixture } from '../../../app/decks/practice/attempt';
import { practiceFixtureOf } from '../../../app/decks/practice/practiceFixtures';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { tableReducer, type TableState } from '../../../app/decks/practice/tableReducer';
import { PRACTICE_BOT_CONSUME_TSV } from '../../../lib/practiceDeck';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const DEBATE = 'Debate Over Dinner';
const debateRow = cardData.find((r) => r.originalName === DEBATE);
const CONSUME_2: BotRevealFixture = { title: 'Frozen in Place', collectorsInfo: '67V007', awayTeamSlot: 0 };
const CONSUME_1: BotRevealFixture = { title: 'Heart to Heart', collectorsInfo: '7C006', awayTeamSlot: 0 };
const ids = (cards: { id: string }[]) => cards.map((c) => c.id);

// The revealed dilemma at Moab IV, with Debate Over Dinner placed on Moab IV when `onMission`: `?fixture=bot-consume`'s
// attempt places it from the hand, and the test moves it there for a dilemma of no fixture.
function deal(fixture: BotRevealFixture, onMission: boolean): GameState {
  let table = dealRevealFixtureWithDeck(fixture, true, onMission ? { hand: [debateRow] } : {}).table;
  const inHand = table.hand.find((c) => c.card?.originalName === DEBATE);
  const mission = table.missions[table.attempt!.missionIndex].mission!;
  if (inHand) table = tableReducer(table, { type: 'move', id: inHand.id, to: { zone: 'on', targetId: mission.id } });
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  return { ...initialGameState(table), log: [flip] };
}

// Every press of Resolve until the dilemma is resolved.
function resolveAll(game: GameState): GameState {
  let s = game;
  for (let i = 0; i < 10 && !s.table.attempt?.revealSnapshot?.resolved; i++) {
    const step = botResolveStepOf(s);
    if (!step) throw new Error('no Resolve');
    s = gameReducer(s, step.press);
  }
  return s;
}

const placedBeneath = (before: TableState, after: TableState) => {
  const slot = before.attempt!.missionIndex;
  const was = new Set(ids(before.missions[slot].underMission));
  return after.missions[slot].underMission.filter((c) => !was.has(c.id) && c.id !== before.dilemmaStack[0].id);
};

describe('Consume in a bot attempt (#2485)', () => {
  it('places the top two of the dilemma pile beneath the mission for "Consume: 2"', () => {
    const s = deal(CONSUME_2, false);
    expect(s.table.dilemmaStack[0].card?.keywords).toMatch(/consume: 2/i);
    const top2 = ids(s.table.dilemmaPile.slice(0, 2));
    expect(consumeOf(s.table)).toEqual({ indicated: 2, count: 2, ids: top2 });
    const resolve = botResolveOf(s.table);
    expect(resolve.resolvable && resolve.preview).toMatch(
      /^Consume 2: places 2 from the dilemma pile beneath Moab IV[^;]*; the selected personnel/,
    );
    const step = botResolveStepOf(s)!;
    expect(step.press.consumed).toEqual(top2);
    const after = resolveAll(s);
    expect(ids(placedBeneath(s.table, after.table))).toEqual(top2);
    expect(placedBeneath(s.table, after.table).every((c) => c.face === 'up')).toBe(true);
    expect(after.table.dilemmaPile.some((c) => top2.includes(c.id))).toBe(false);
    const entry = after.log.find((e) => e.kind === 'dilemmaResolved')!;
    expect(logEntryText(entry)).toMatch(/^Resolved Frozen in Place: consumed 2 from the dilemma pile; /);
  });

  it('places one with Debate Over Dinner on that mission', () => {
    const s = deal(CONSUME_2, true);
    const slot = s.table.attempt!.missionIndex;
    expect(s.table.missions[slot].mission?.placedOn?.map((c) => c.card?.originalName)).toEqual([DEBATE]);
    expect(consumeOf(s.table)).toMatchObject({ indicated: 2, count: 1 });
    const resolve = botResolveOf(s.table);
    expect(resolve.resolvable && resolve.preview).toMatch(/^Consume 1 \(2 indicated\): places 1 /);
    const after = resolveAll(s);
    expect(ids(placedBeneath(s.table, after.table))).toEqual(ids(s.table.dilemmaPile.slice(0, 1)));
  });

  it('places none for "Consume: 1" with Debate Over Dinner on that mission', () => {
    const s = deal(CONSUME_1, true);
    expect(s.table.dilemmaStack[0].card?.keywords).toMatch(/consume: 1/i);
    expect(consumeOf(s.table)).toEqual({ indicated: 1, count: 0, ids: [] });
    expect(botResolveStepOf(s)!.press.consumed).toBeUndefined();
    const after = resolveAll(s);
    expect(placedBeneath(s.table, after.table)).toEqual([]);
    expect(ids(after.table.dilemmaPile).slice(0, 3)).toEqual(ids(s.table.dilemmaPile).slice(0, 3));
  });

  it('places two with Debate Over Dinner on another mission', () => {
    const s = deal(CONSUME_2, true);
    const slot = s.table.attempt!.missionIndex;
    const debate = s.table.missions[slot].mission!.placedOn![0];
    const other = s.table.missions.findIndex((m, i) => i !== slot && m.mission);
    const table = tableReducer(s.table, { type: 'move', id: debate.id, to: { zone: 'on', targetId: s.table.missions[other].mission!.id } });
    expect(table.missions[other].mission?.placedOn?.map((c) => c.card?.originalName)).toEqual([DEBATE]);
    expect(consumeOf(table)).toMatchObject({ indicated: 2, count: 2 });
    const after = resolveAll({ ...s, table });
    expect(placedBeneath(table, after.table)).toHaveLength(2);
  });

  it('acts once, on the first press only: a Resolve that applied an action places none', () => {
    const s = deal(CONSUME_2, false);
    const snapshot = s.table.attempt!.revealSnapshot!;
    const resolve = botResolveOf(s.table);
    const applied = resolve.resolvable ? botResolveStepOf(s)!.press.actions!.slice(0, 1) : [];
    expect(applied).toHaveLength(1);
    const later = { ...s.table, attempt: { ...s.table.attempt!, revealSnapshot: { ...snapshot, applied } } };
    const after = botResolveOf(later);
    expect(after.resolvable && after.consumed).toBeFalsy();
    expect(after.resolvable && after.preview).not.toMatch(/Consume/);
  });

  it('places what the pile holds when it holds fewer', () => {
    const s = deal(CONSUME_2, false);
    const one = { ...s.table, dilemmaPile: s.table.dilemmaPile.slice(0, 1) };
    expect(consumeOf(one)).toEqual({ indicated: 2, count: 2, ids: ids(one.dilemmaPile) });
  });

  it('does not read "Consume: X", nor act in a solo game', () => {
    const s = deal(CONSUME_2, false);
    const [top, ...rest] = s.table.dilemmaStack;
    const x = { ...s.table, dilemmaStack: [{ ...top, card: { ...top.card!, keywords: 'Consume: X.' } }, ...rest] };
    expect(consumeOf(x)).toBeNull();
    const { opponent: _bot, ...solo } = s.table;
    expect(consumeOf(solo as TableState)).toBeNull();
  });
});

describe('?fixture=bot-consume (#2485)', () => {
  it('reveals Frozen in Place at Moab IV, and its extra is Debate Over Dinner at the end of the hand', () => {
    expect(BOT_REVEAL_FIXTURES['bot-consume']).toEqual({ ...CONSUME_2, onMission: DEBATE });
    expect(practiceFixtureOf('bot-consume')).toMatchObject({ bot: true, botReveal: BOT_REVEAL_FIXTURES['bot-consume'] });
    expect(PRACTICE_BOT_CONSUME_TSV).toBe(`1\t${DEBATE}`);
    const extras = practiceFixtureOf('bot-consume')!.extras(cardData)!;
    expect(extras.lateHand.map((r: any) => r.originalName)).toEqual([DEBATE]);
    const s = dealRevealFixtureWithDeck('bot-consume', true, { hand: [debateRow] }).table;
    expect(s.hand.some((c) => c.card?.originalName === DEBATE)).toBe(false);
    expect(consumeOf(s)).toMatchObject({ indicated: 2, count: 1 });
  });
});
