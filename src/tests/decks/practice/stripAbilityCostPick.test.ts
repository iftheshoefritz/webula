// Issue #2963: a button of the attempt strip whose ability has a cost the player picks opens the pick first. Goval
// Follower of the One's ability gains no skill, so its button dispatched the use with no payment, which the reducer
// refuses: nothing happened. B-4 Dangerous Simpleton's (#2962) gains named skills, the other path to the same pick.
import { act, renderHook } from '@testing-library/react';
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { useEffectOffers } from '../../../app/decks/practice/useEffectOffers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

const page = (title: string, hand: string[]) => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, { crew: rowsOf(title), hand: rowsOf(...hand) });
  // Only the cards of the test in the hand, not the fixture's own events.
  let game: GameState = initialGameState({ ...table, hand: table.hand.filter((c) => hand.includes(c.card!.originalName!)) });
  const dispatch = jest.fn((action: GameAction) => {
    game = gameReducer(game, action);
  });
  const view = renderHook(() => useEffectOffers({ table: game.table, game, dispatch } as never));
  const offer = () => view.result.current.abilityOffers.find((o) => o.name.startsWith(title));
  return { view, dispatch, offer, game: () => game };
};

describe('an ability of the attempt strip with a picked cost (#2963)', () => {
  it.each([
    ['Goval Follower of the One', ['Martial Law', 'Alternate Identity'], ['Martial Law']],
    [
      'B-4 Dangerous Simpleton',
      ['Data Commanding Officer', 'Data Pinocchio', 'Lal Beloved', 'Martial Law'],
      ['Data Commanding Officer', 'Data Pinocchio', 'Lal Beloved'],
    ],
  ])('%s: its button asks for the cards of the cost, and the pick pays the use', (title, hand, paying) => {
    const p = page(title, hand);
    act(() => p.view.result.current.takeStripAbility(p.offer()!));
    expect(p.dispatch).not.toHaveBeenCalled();
    const step = p.view.result.current.abilityCostStep;
    if (step?.step !== 'orderCost') throw new Error('no cost pick');
    expect(step.cards.map((c) => c.card!.originalName)).toEqual(paying);
    act(() => step.onPay(step.cards.map((c) => c.id)));
    expect(p.dispatch).toHaveBeenCalledTimes(1);
    expect(p.game().log.at(-1)).toMatchObject({ kind: 'attemptAbilityUsed' });
    p.view.rerender();
    expect(p.view.result.current.abilityCostStep).toBeUndefined();
  });
});
