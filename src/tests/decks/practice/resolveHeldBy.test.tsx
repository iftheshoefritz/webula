jest.mock('@dnd-kit/core', () => ({
  ...jest.requireActual('@dnd-kit/core'),
  useDraggable: () => ({ attributes: {}, listeners: {}, setNodeRef: () => {}, transform: null, isDragging: false }),
  useDroppable: () => ({ setNodeRef: () => {}, isOver: false }),
  useDndContext: () => ({ active: null, over: null }),
}));

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { DilemmaStackPile } from '../../../app/decks/practice/DilemmaStack';
import { CardInstance } from '../../../app/decks/practice/tableReducer';

// Issue #3138: the bot's Resolve is enabled while only optional offers stand, as its press declines them, and a
// mandatory offer holds it, with the reason in the words of the turn button.

const top: CardInstance = { id: 'd1', card: { name: 'Invented Dilemma', imagefile: 'x', backimagefile: '' }, face: 'up' };

function renderStack(resolveHeldBy: string | null, onResolve = jest.fn()) {
  render(
    <DilemmaStackPile
      stack={[top]}
      onOpen={() => {}}
      onReveal={() => {}}
      visible
      width={200}
      height={200}
      cardWidth={100}
      resolvePreview="Stop 2 personnel"
      resolveHeldBy={resolveHeldBy}
      onResolve={onResolve}
    />,
  );
  return onResolve;
}

it('is enabled with no mandatory offer, and shows no reason', () => {
  const onResolve = renderStack(null);
  const button = screen.getByTestId('dilemma-resolve');
  expect(button).toBeEnabled();
  expect(screen.queryByTestId('dilemma-resolve-held')).toBeNull();
  fireEvent.click(button);
  expect(onResolve).toHaveBeenCalledTimes(1);
});

it('is disabled by a mandatory offer, and names it beside the preview and on the button', () => {
  renderStack('Resolve Invented Salvage first');
  const button = screen.getByTestId('dilemma-resolve');
  expect(button).toBeDisabled();
  expect(button).toHaveAccessibleName('Resolve Invented Salvage first');
  expect(screen.getByTestId('dilemma-resolve-held')).toHaveTextContent('Resolve Invented Salvage first');
  expect(screen.getByTestId('dilemma-resolve-preview')).toHaveTextContent('Stop 2 personnel');
});
