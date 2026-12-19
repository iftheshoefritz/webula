// Issue #1564: the look of a card removed from the game.
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import CardListPanel from '../../../app/decks/practice/CardListPanel';
import { STOPPED_IMAGE_CLASSNAME } from '../../../app/decks/practice/TableCard';

const instance = (id: string, type: string, removedFromGame?: boolean) =>
  ({
    id,
    face: 'up',
    removedFromGame,
    card: { collectorsinfo: id, originalName: id, type, name: id, imagefile: id, pile: 'draw', count: 1 },
  }) as any;

// The discard pile opens the carousel (#2061), which holds the Remove from game button and has its tests
// in pileCarousel.test.tsx. A removed card keeps its look in any grid panel it shows in.
describe('CardListPanel: a card removed from the game (#1564)', () => {
  it('draws a removed card with the stopped look and the label', () => {
    render(
      <CardListPanel
        location="core"
        cards={[instance('a', 'event', true), instance('b', 'event')]}
        onClose={() => {}}
        selectedIds={[]}
        onToggleSelect={() => {}}
      />,
    );
    const removed = screen.getByRole('button', { name: 'a' });
    expect(removed.querySelector('img')!.className).toContain(STOPPED_IMAGE_CLASSNAME);
    expect(within(removed).getByTestId('removed-from-game-label')).toHaveTextContent('Removed from game');
    const plain = screen.getByRole('button', { name: 'b' });
    expect(plain.querySelector('img')!.className).not.toContain(STOPPED_IMAGE_CLASSNAME);
    expect(within(plain).queryByTestId('removed-from-game-label')).toBeNull();
  });
});
