import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ChargeChip, chargeHasChoice, type ChargeChipProps } from '../../../app/decks/practice/TurnCounters';
import type { RecordCharge } from '../../../app/decks/practice/game/record/facts';

// #3139: the floating chip is one line, closed, with the card and its cost; a tap opens the full content.

const charge: RecordCharge = { target: { entry: 0, move: 0, card: 0 }, card: 'Invented Officer', draw: false, cost: 3 };

function Chip(props: Partial<ChargeChipProps>) {
  const [open, setOpen] = React.useState(false);
  return (
    <ChargeChip
      charges={[charge]}
      onCorrect={jest.fn()}
      onRaiseLimit={jest.fn()}
      {...props}
      open={open}
      escapeActive
      onOpen={() => setOpen(true)}
      onClose={() => setOpen(false)}
    />
  );
}

describe('the closed charge line (#3139)', () => {
  it('shows the card and its cost, and no controls', () => {
    render(<Chip />);
    const chip = screen.getByTestId('charge-chip');
    expect(chip).toHaveAttribute('role', 'status');
    expect(screen.getByTestId('charge-line-label')).toHaveTextContent('Invented Officer');
    expect(screen.getByTestId('charge-line-cost')).toHaveTextContent('3');
    expect(screen.queryByTestId('charge-free')).toBeNull();
    expect(screen.queryByTestId('charge-chip-open')).toBeNull();
    expect(screen.queryByTestId('charge-line-mark')).toBeNull();
    expect(screen.getByTestId('charge-chip-line')).toHaveAccessibleName('Invented Officer 3. Show the cost');
  });

  it('opens on a tap, with Free, minus and plus, and closes on Escape and on a tap outside', () => {
    const onCorrect = jest.fn();
    render(<Chip onCorrect={onCorrect} />);
    fireEvent.click(screen.getByTestId('charge-chip-line'));
    expect(screen.getByTestId('charge-chip-open')).toBeInTheDocument();
    expect(screen.getByTestId('charge-free')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('charge-plus'));
    expect(onCorrect).toHaveBeenCalledWith(charge.target, 4);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('charge-chip-open')).toBeNull();
    expect(screen.getByTestId('charge-chip-line')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('charge-chip-line'));
    fireEvent.click(screen.getByTestId('charge-chip-backdrop'));
    expect(screen.queryByTestId('charge-chip-open')).toBeNull();
  });

  // #3155: the open view is the shared popover, with the shared X; the closed line keeps its status box.
  it('opens into a popover titled Cost, with the shared X, that does not dim', () => {
    render(<Chip />);
    fireEvent.click(screen.getByTestId('charge-chip-line'));
    const view = screen.getByRole('dialog', { name: 'Cost' });
    expect(view).toBe(screen.getByTestId('charge-chip-open'));
    expect(screen.getByRole('heading', { name: 'Cost' })).toBeInTheDocument();
    expect(screen.getByTestId('charge-chip')).toHaveAttribute('role', 'status');
    expect(screen.getByTestId('charge-chip')).not.toContainElement(view);
    expect(screen.getByTestId('charge-chip-backdrop')).not.toHaveClass('bg-black/40');
    fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    expect(screen.queryByTestId('charge-chip-open')).toBeNull();
    expect(screen.getByTestId('charge-chip-line')).toBeInTheDocument();
  });

  it('shows a broken rule in the closed line, with or without a charge', () => {
    const { rerender } = render(<Chip warnings={[{ rule: 'unique', title: 'Invented Officer' }]} />);
    expect(screen.getByTestId('charge-line-warning')).toHaveTextContent('Unique: Invented Officer is already in play');
    expect(screen.getByTestId('charge-chip-line')).toHaveAccessibleName(
      'Invented Officer 3. Unique: Invented Officer is already in play. Show the cost',
    );
    rerender(<Chip charges={[]} warnings={[{ rule: 'unique', title: 'Invented Officer' }]} />);
    expect(screen.queryByTestId('charge-line-label')).toBeNull();
    expect(screen.getByTestId('charge-line-warning')).toBeInTheDocument();
  });

  it('keeps every cost of an entry with several charges', () => {
    render(<Chip charges={[charge, { ...charge, target: { entry: 0, move: 1, card: 0 }, card: 'Invented Ship', cost: 0 }]} />);
    expect(screen.getAllByTestId('charge-line-cost').map((c) => c.textContent)).toEqual(['3', '0']);
  });

  it('marks a choice to take', () => {
    render(<Chip charges={[{ ...charge, uses: [{ id: 'u', label: 'Use Invented Aide', used: false }] } as RecordCharge]} />);
    expect(screen.getByTestId('charge-line-mark')).toBeInTheDocument();
    expect(screen.getByTestId('charge-chip-line')).toHaveAccessibleName('Invented Officer 3. a choice is available. Show the cost');
  });
});

describe('chargeHasChoice (#3139)', () => {
  const source = (choice: object) => ({ title: 'Invented Model', reason: 'invented', choice });
  it('is false for a plain charge, a taken choice and a used use', () => {
    expect(chargeHasChoice({ charges: [charge] })).toBe(false);
    expect(
      chargeHasChoice({ charges: [{ ...charge, source: source({ label: 'Free', cost: 0 }), choiceTaken: true } as RecordCharge] }),
    ).toBe(false);
    expect(chargeHasChoice({ charges: [{ ...charge, uses: [{ id: 'u', label: 'Use', used: true }] } as RecordCharge] })).toBe(false);
  });
  it('is true for an untaken choice, an unused use and a mission spend', () => {
    expect(chargeHasChoice({ charges: [{ ...charge, source: source({ label: 'Free', cost: 0 }) } as RecordCharge] })).toBe(true);
    expect(chargeHasChoice({ charges: [{ ...charge, uses: [{ id: 'u', label: 'Use', used: false }] } as RecordCharge] })).toBe(true);
    expect(chargeHasChoice({ charges: [charge], missionSpend: { label: 'Spend', short: 'Spend 1', onSpend: () => {} } })).toBe(true);
  });
});
