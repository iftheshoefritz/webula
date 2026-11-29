import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { TableCardUseBadge, TableCardUseProvider, type TableCardUse } from '../../../app/decks/practice/TableCardUseContext';

// A card with two orders (#2023, Seven of Nine Efficient Analyst) shows a badge for each, and each badge uses its own.

describe('TableCardUseBadge', () => {
  it('shows one badge for a card with one use', () => {
    const onUse = jest.fn();
    render(
      <TableCardUseProvider value={new Map([['c1', { label: 'Order of A: draw', short: 'Order', onUse }]])}>
        <TableCardUseBadge id="c1" />
      </TableCardUseProvider>,
    );
    expect(screen.getAllByTestId('table-card-use').map((b) => b.textContent)).toEqual(['Order']);
    fireEvent.click(screen.getByTestId('table-card-use'));
    expect(onUse).toHaveBeenCalledTimes(1);
  });

  it('shows a badge for each use of a card with several, and a tap takes that one', () => {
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
    expect(screen.getAllByTestId('table-card-use').map((b) => b.textContent)).toEqual(['Order 1', 'Order 2']);
    fireEvent.click(screen.getByRole('button', { name: 'Order of A: exchange' }));
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });
});
