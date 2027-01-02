import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  TableCardUseBadge,
  TableCardUseMark,
  TableCardUseProvider,
  type TableCardUse,
} from '../../../app/decks/practice/TableCardUseContext';

// A card with two orders (#2023, Seven of Nine Efficient Analyst) shows an icon for each, and each icon uses its own.
// #3258: an amber border and an icon with no word; the ability's text is only the icon's `aria-label`.

describe('TableCardUseBadge', () => {
  it('shows a border and one icon with no text for a card with one use', () => {
    const onUse = jest.fn();
    render(
      <TableCardUseProvider value={new Map([['c1', { label: 'Order of A: draw', short: 'Order', onUse }]])}>
        <TableCardUseBadge id="c1" />
      </TableCardUseProvider>,
    );
    const button = screen.getByTestId('table-card-use');
    expect(button.textContent).toBe('');
    expect(button).toHaveAttribute('aria-label', 'Order of A: draw');
    expect(button).not.toHaveAttribute('title');
    expect(screen.getByTestId('table-card-use-border')).toHaveClass('ring-amber-400', 'pointer-events-none');
    fireEvent.click(screen.getByRole('button', { name: 'Order of A: draw' }));
    expect(onUse).toHaveBeenCalledTimes(1);
  });

  it('shows a numbered icon for each use of a card with several, and a tap takes that one', () => {
    const first = jest.fn();
    const second = jest.fn();
    const use: TableCardUse = {
      label: 'Order of A: examine',
      short: 'Order 1',
      onUse: first,
      more: [{ label: 'Order of A: exchange', short: 'Order 2', onUse: second }],
    };
    render(
      <TableCardUseProvider value={new Map([['c1', use]])}>
        <TableCardUseBadge id="c1" />
      </TableCardUseProvider>,
    );
    expect(screen.getAllByTestId('table-card-use').map((b) => b.textContent)).toEqual(['1', '2']);
    expect(screen.getAllByTestId('table-card-use-border')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Order of A: exchange' }));
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });

  it('hangs over the lower edge of a ship, so a tap on the centre of a small ship is not a use (#3284)', () => {
    render(
      <TableCardUseProvider value={new Map([['s1', { label: 'Chaotic Space: spend 4', counters: 4, onUse: jest.fn() }]])}>
        <TableCardUseBadge id="s1" corner="bottomLeft" />
      </TableCardUseProvider>,
    );
    const button = screen.getByTestId('table-card-use');
    expect(button.textContent).toBe('4');
    expect(button).toHaveClass('-bottom-2.5');
  });

  it('draws nothing for a card with no use', () => {
    render(
      <TableCardUseProvider value={new Map()}>
        <TableCardUseBadge id="c1" />
        <TableCardUseMark id="c1" />
      </TableCardUseProvider>,
    );
    expect(screen.queryByTestId('table-card-use-border')).toBeNull();
    expect(screen.queryByTestId('table-card-use')).toBeNull();
    expect(screen.queryByTestId('table-card-use-mark')).toBeNull();
  });

  it('marks a card of the closed hand with the border and the icon, no text', () => {
    render(
      <TableCardUseProvider value={new Map([['c1', { label: 'Levin: draw', onUse: jest.fn() }]])}>
        <TableCardUseMark id="c1" />
      </TableCardUseProvider>,
    );
    expect(screen.getByTestId('table-card-use-mark').textContent).toBe('');
    expect(screen.getByTestId('table-card-use-border')).toBeInTheDocument();
  });
});
