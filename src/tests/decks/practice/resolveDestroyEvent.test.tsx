import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import type { CardInstance } from '../../../app/decks/practice/tableReducer';
import { ResolvingPanel, ResolveStep } from '../../../app/decks/practice/ResolvingPanel';

// Issue #2014: the panel of the step "destroy an event", one pick of the events in play, or Done with none.
// With invented events.

const event = (id: string, name: string): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    type: 'event',
    name: name.toLowerCase(),
    originalName: name,
    cost: '0',
  } as CardInstance['card'],
  face: 'up',
});
const SOURCE = event('src', 'Invented Saboteur');

const panel = (step: ResolveStep) =>
  render(
    <DndContext>
      <ResolvingPanel instance={SOURCE} hidden={false} escapeActive={false} onViewTable={jest.fn()} step={step} />
    </DndContext>,
  );

describe('the destroy-event panel (#2014)', () => {
  it('destroys the one event picked', () => {
    const onDestroy = jest.fn();
    panel({ step: 'destroyEvent', events: [event('a', 'Invented Banner'), event('b', 'Mission Event')], onDestroy });
    const button = screen.getByTestId('resolve-destroy-event');
    expect(button).toBeDisabled();
    const cards = screen.getAllByTestId('resolve-destroy-event-card');
    expect(cards).toHaveLength(2);
    fireEvent.click(cards[0]);
    fireEvent.click(cards[1]);
    expect(button).toHaveTextContent('Destroy Mission Event');
    fireEvent.click(button);
    expect(onDestroy).toHaveBeenCalledWith('b');
  });

  it('says there is no event to destroy, and Done sends no pick', () => {
    const onDestroy = jest.fn();
    panel({ step: 'destroyEvent', events: [], onDestroy });
    expect(screen.getByTestId('resolve-step-destroy-event')).toHaveTextContent('No event to destroy');
    fireEvent.click(screen.getByTestId('resolve-destroy-event'));
    expect(onDestroy).toHaveBeenCalledWith();
  });
});
