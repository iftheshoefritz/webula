// The count of the resolving zone (#2594): with more than one card in the zone, the top card shows it, in the panel
// and on the small card. One card shows none. There is no fanned stack. An invented card.
import React from 'react';
import { render, screen } from '@testing-library/react';
import { ResolvingMini, ResolvingPanel } from '../../../app/decks/practice/ResolvingPanel';
import { CardInstance } from '../../../app/decks/practice/tableReducer';

const top: CardInstance = {
  id: 'card-1',
  card: { collectorsinfo: '9V9', imagefile: '9V9', type: 'event', name: 'invented event', originalName: 'Invented Event' } as any,
  face: 'up',
};
const noop = () => {};
const panel = (count?: number) =>
  render(<ResolvingPanel instance={top} count={count} hidden={false} escapeActive={false} onCancel={noop} onViewTable={noop} />);

describe('the count of the resolving zone (#2594)', () => {
  it('shows on the panel card with two cards, and not with one', () => {
    const { unmount } = panel(2);
    expect(screen.getByTestId('resolving-card')).toHaveTextContent('2');
    unmount();
    panel(1);
    expect(screen.getByTestId('resolving-card')).not.toHaveTextContent('1');
  });

  it('shows on the small card with three cards, and not by default', () => {
    const { unmount } = render(<ResolvingMini instance={top} count={3} onOpen={noop} />);
    expect(screen.getByTestId('resolving-mini')).toHaveTextContent('3');
    unmount();
    render(<ResolvingMini instance={top} onOpen={noop} />);
    expect(screen.getByTestId('resolving-mini').textContent).toBe('');
  });
});
