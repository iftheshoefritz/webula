// Issue #2658: the exchange step of a personnel names the affiliation of its step, never a fixed one. Alternate
// Identity, "Order - Replace a [Rom] personnel you command with a [Rom] personnel from your hand. Place the personnel
// you replaced in your discard pile.", showed the [Vid] words of Vidiian Organ Bank (#1765). Alternate Identity is the
// real card; the personnel are invented.
import { render, renderHook, screen, within } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { affiliationIconText, ResolvingPanel, type ResolveStep } from '../../../app/decks/practice/ResolvingPanel';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, name: string, affiliation: string) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, affiliation, integrity: '5', cunning: '5', strength: '5' });
const ALTERNATE_IDENTITY = card('ai', { type: 'interrupt', name: 'alternate identity', originalName: 'Alternate Identity' });

function table(hand: CardInstance[], awayTeam: CardInstance[]): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    hand,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission:
        i === 0
          ? card('m0', { type: 'mission', name: 'invented planet', originalName: 'Invented Planet', missiontype: 'P', quadrant: 'A' })
          : null,
      ships: [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, action: GameAction) => gameReducer(state, withShuffleOrders(state.table, action, state.log));

function orderStepOf(game: GameState): ResolveStep {
  const { result } = renderHook(() =>
    useEffectStages({
      table: game.table,
      game,
      data: [],
      dispatch: jest.fn(),
      nameCardOptionsOf: () => ({ what: '', titles: [] }),
      setOpenHand: jest.fn(),
    }),
  );
  const step = result.current.orderStep;
  if (!step) throw new Error('no order step');
  return step;
}

const renderPanel = (step: ResolveStep) =>
  render(
    <DndContext>
      <ResolvingPanel
        instance={ALTERNATE_IDENTITY}
        hidden={false}
        escapeActive={false}
        onDiscard={jest.fn()}
        onCancel={jest.fn()}
        onViewTable={jest.fn()}
        step={step}
      />
    </DndContext>,
  );

describe('the exchange step of Alternate Identity (#2658)', () => {
  const used = (hand: CardInstance[], awayTeam: CardInstance[]) =>
    run(initialGameState(table([ALTERNATE_IDENTITY, ...hand], awayTeam)), { type: 'useOrder', id: 'ai', order: 0 });

  it('names [Rom] personnel, never [Vid], and sends the replaced one to the discard pile', () => {
    const step = orderStepOf(used([person('hr', 'Invented Hand Romulan', 'romulan')], [person('tr', 'Invented Table Romulan', 'romulan')]));
    expect(step).toMatchObject({ step: 'exchange', affiliation: 'romulan', toDiscard: true });
    renderPanel(step);
    const panel = screen.getByTestId('resolve-step-exchange');
    // #2661: the [Rom] token shows as the Romulan icon, not as text.
    expect(panel).toHaveTextContent('Replace a personnel you command with one of your hand');
    expect(within(panel).getByRole('img', { name: 'Rom' })).toBeInTheDocument();
    expect(panel).not.toHaveTextContent('[Rom]');
    expect(within(panel).queryByRole('img', { name: 'Vid' })).toBeNull();
    expect(screen.getByTestId('resolve-exchange')).toHaveTextContent('Replace');
    expect(screen.getByTestId('resolve-personnel')).toHaveTextContent('to the discard pile');
  });

  it('says no [Rom] personnel is in the hand', () => {
    renderPanel(orderStepOf(used([person('hf', 'Invented Hand Fed', 'federation')], [person('tr', 'Invented Table Romulan', 'romulan')])));
    const empty = screen.getByTestId('resolve-exchange-empty');
    expect(empty).toHaveTextContent('No personnel in your hand: nothing to replace.');
    expect(within(empty).getByRole('img', { name: 'Rom' })).toBeInTheDocument();
  });

  it('says no unstopped [Rom] personnel is commanded', () => {
    renderPanel(orderStepOf(used([person('hr', 'Invented Hand Romulan', 'romulan')], [person('tf', 'Invented Table Fed', 'federation')])));
    const empty = screen.getByTestId('resolve-exchange-empty');
    expect(empty).toHaveTextContent('No unstopped personnel you command: nothing to replace.');
    expect(within(empty).getByRole('img', { name: 'Rom' })).toBeInTheDocument();
  });
});

describe('affiliationIconText (#2658)', () => {
  it('writes the icon as game text does', () => {
    expect(affiliationIconText('romulan')).toBe('[Rom]');
    expect(affiliationIconText('vidiian')).toBe('[Vid]');
    expect(affiliationIconText('starfleet')).toBe('[SF]');
    expect(affiliationIconText('non-aligned')).toBe('[NA]');
    expect(affiliationIconText('xindi')).toBe('[Xin]');
    expect(affiliationIconText('invented')).toBe('Invented');
  });
});
