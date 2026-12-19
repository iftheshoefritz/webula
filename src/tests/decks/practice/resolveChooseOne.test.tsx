import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import type { CardInstance } from '../../../app/decks/practice/tableReducer';
import { ResolvingPanel } from '../../../app/decks/practice/ResolvingPanel';

// Issue #2018: the panel of the step "choose one", one button for each option. With an invented card.

const SOURCE: CardInstance = {
  id: 'src',
  card: {
    collectorsinfo: 'src',
    imagefile: 'src',
    type: 'personnel',
    name: 'invented chooser',
    originalName: 'Invented Chooser',
    cost: '2',
  } as CardInstance['card'],
  face: 'up',
};

describe('the choose-one panel (#2018)', () => {
  it('shows each option, and a tap sends its place', () => {
    const onChoose = jest.fn();
    render(
      <DndContext>
        <ResolvingPanel
          instance={SOURCE}
          hidden={false}
          escapeActive={false}
          onViewTable={jest.fn()}
          step={{ step: 'chooseOne', options: ['destroy an event', 'draw three cards'], onChoose }}
        />
      </DndContext>,
    );
    const buttons = screen.getAllByTestId('resolve-choose-option');
    expect(buttons.map((b) => b.textContent)).toEqual(['Destroy an event', 'Draw three cards']);
    fireEvent.click(buttons[1]);
    expect(onChoose).toHaveBeenCalledWith(1);
  });
});
