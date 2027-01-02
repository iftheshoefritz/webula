// Issue #3300 (batch 6b of #3184): the kind `aboutTo`, a dilemma's pending action, joins the module of the facing of a
// dilemma. Its window `aboutToEventOf` and its cost group are in the game half, `game/events/dilemmaFacing.ts`, and
// `triggerCostGroupOf` finds the group through the registry, as it found it by its own branch before.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { eventModuleOf } from '../../../app/decks/practice/game/events';
import { aboutToEventOf, dilemmaFacingModule, facingDilemmaEventOf } from '../../../app/decks/practice/game/events/dilemmaFacing';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards } from '../../../app/decks/practice/tableReducer';
import { triggerCostGroupOf } from '../../../app/decks/practice/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);

// Space Seed revealed at Moab IV, with Borg Nanoprobes from the hand in its away team (`borgNanoprobes.test.ts`): one
// press of Resolve leaves its take of command pending.
const pending = (): GameState => {
  const nanoprobes = cardData.find((r) => r.originalName === 'Borg Nanoprobes')!;
  const { table } = dealRevealFixtureWithDeck('bot-space-seed-nanoprobes', true, { hand: [{ ...nanoprobes, count: 1 }] });
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  const s: GameState = { ...initialGameState(table), log: [flip] };
  return run(s, botResolveStepOf(s)!.press);
};

describe('the module of an aboutTo (#3300)', () => {
  it('is the module of the facing of a dilemma', () => {
    expect(eventModuleOf('aboutTo')).toBe(dilemmaFacingModule);
  });

  it('gives the attempting group as the cost group of a pending action', () => {
    const { table } = pending();
    const event = aboutToEventOf(table)!;
    expect(event.kind).toBe('aboutTo');
    const attempt = table.attempt!;
    const group = attemptingCards(table, attempt.missionIndex, attempt.shipId);
    expect(group?.length).toBeGreaterThan(0);
    expect(triggerCostGroupOf(table, event)).toEqual(group);
  });

  it('gives no cost group for a moment of the facing', () => {
    const { table } = pending();
    const facing = facingDilemmaEventOf(table)!;
    expect(facing.kind).toBe('facingDilemma');
    expect(triggerCostGroupOf(table, facing)).toBeUndefined();
  });
});
