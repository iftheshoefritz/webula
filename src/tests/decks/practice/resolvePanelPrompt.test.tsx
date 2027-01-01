// Issue #2660: the resolve panel shows the step's short prompt beside the card, never the card's game text, as the
// attempt panel does for a dilemma. A subject with no step shows one line of the panel's own. Alternate Identity is the
// real card; the personnel are invented.
import { render, renderHook, screen, within } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { ResolvingPanel, type PlayedSubject, type ResolveStep } from '../../../app/decks/practice/ResolvingPanel';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, name: string) =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    affiliation: 'romulan',
    integrity: '5',
    cunning: '5',
    strength: '5',
  });
const ALTERNATE_IDENTITY = card('ai', { type: 'interrupt', name: 'alternate identity', originalName: 'Alternate Identity' });

const played: PlayedSubject = { condition: null, started: false, endable: true, skippable: true, onEnd: jest.fn() };

const renderPanel = (step: ResolveStep | undefined, subject: PlayedSubject = played) =>
  render(
    <DndContext>
      <ResolvingPanel
        instance={ALTERNATE_IDENTITY}
        hidden={false}
        escapeActive={false}
        onViewTable={jest.fn()}
        step={step}
        played={subject}
      />
    </DndContext>,
  );

describe('the resolve panel shows the prompt, not the game text (#2660)', () => {
  it("Alternate Identity's order shows the exchange prompt once, and no clause", () => {
    const table: TableState = {
      ...initialTableState,
      segment: 'orders',
      hand: [ALTERNATE_IDENTITY, person('hr', 'Invented Hand Romulan')],
      missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
        mission:
          i === 0 ? card('m0', { type: 'mission', name: 'invented planet', originalName: 'Invented Planet', missiontype: 'P' }) : null,
        ships: [],
        awayTeam: i === 0 ? [person('tr', 'Invented Table Romulan')] : [],
        underMission: [],
      })),
    };
    const start = initialGameState(table);
    const action = { type: 'useOrder', id: 'ai', order: 0 } as const;
    const game = gameReducer(start, withShuffleOrders(start.table, action, start.log));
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
    renderPanel(result.current.orderStep, { ...played, condition: { shown: 'Condition met', label: 'Condition met: x' } });
    const panel = screen.getByTestId('resolving-panel');
    // #2661: the [Rom] token shows as the Romulan icon.
    expect(screen.getAllByText(/^Replace a personnel you command/)).toHaveLength(1);
    expect(within(panel).getAllByRole('img', { name: 'Rom' })).toHaveLength(1);
    expect(panel).not.toHaveTextContent('Place the personnel you replaced in your discard pile.');
    expect(panel).not.toHaveTextContent('Order -');
    expect(screen.queryByTestId('resolve-play-text')).toBeNull();
    // #3261: the status shows, and the condition's words, which the card shows, are a screen reader's only.
    const line = screen.getByTestId('resolve-condition');
    expect(line.querySelector('[aria-hidden="true"]')).toHaveTextContent(/^Condition met$/);
    expect(line.querySelector('.sr-only')).toHaveTextContent('Condition met: x');
    expect(screen.queryByTestId('resolve-by-hand')).toBeNull();
  });

  it('a subject with no step shows one line of the panel, then Done or Skip', () => {
    renderPanel(undefined);
    expect(screen.getByTestId('resolve-by-hand')).toHaveTextContent('Resolve this by hand, then tap Done');
    expect(screen.getByTestId('resolving-skip')).toBeInTheDocument();
  });
});
