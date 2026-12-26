import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import { ChargeChip, ResolvingCharge } from '../../../app/decks/practice/TurnCounters';
import { ResolvingPanel } from '../../../app/decks/practice/ResolvingPanel';
import type { CardInstance } from '../../../app/decks/practice/tableReducer';
import type { RecordCharge } from '../../../app/decks/practice/game/record/facts';

// #3106: while a resolving panel is open, the charge shows as a row inside it, in place of the floating chip.

const charge: RecordCharge = { target: { entry: 0, move: 0, card: 0 }, card: 'Invented Event', draw: false, cost: 2 };
const EVENT: CardInstance = {
  id: 'ev',
  card: { collectorsinfo: 'ev', imagefile: 'ev', type: 'event', name: 'invented event', originalName: 'Invented Event', cost: '2' },
  face: 'up',
} as CardInstance;
const props = {
  charges: [charge],
  warnings: [{ rule: 'unique' as const, title: 'Invented Event' }],
  onCorrect: jest.fn(),
  onRaiseLimit: jest.fn(),
};

describe('the charge in the resolving panel (#3106)', () => {
  it('holds what the chip holds, with its own test id', () => {
    const { unmount } = render(<ChargeChip {...props} />);
    const chip = screen.getByTestId('charge-chip');
    const chipButtons = within(chip)
      .getAllByRole('button')
      .map((b) => b.getAttribute('data-testid'));
    unmount();
    render(<ResolvingCharge {...props} />);
    expect(screen.queryByTestId('charge-chip')).toBeNull();
    const row = screen.getByTestId('resolving-charge');
    expect(row).toHaveAttribute('role', 'status');
    expect(
      within(row)
        .getAllByRole('button')
        .map((b) => b.getAttribute('data-testid')),
    ).toEqual(chipButtons);
    expect(within(row).getByTestId('charge-warning')).toHaveTextContent('Unique: Invented Event is already in play');
  });

  it('shows the row inside the panel of an event with no step, and no middle column without it', () => {
    const panel = (slot?: React.ReactNode) => (
      <DndContext>
        <ResolvingPanel instance={EVENT} hidden={false} escapeActive={false} onDiscard={jest.fn()} onViewTable={jest.fn()} charge={slot} />
      </DndContext>
    );
    const { rerender } = render(panel(<ResolvingCharge {...props} />));
    expect(within(screen.getByTestId('resolving-panel')).getByTestId('resolving-charge')).toBeInTheDocument();
    rerender(panel());
    expect(screen.queryByTestId('resolving-charge')).toBeNull();
    expect(screen.getByTestId('resolving-panel').children).toHaveLength(2);
  });
});
