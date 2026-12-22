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

// Issue #2647: while one ability's picks are open, the buttons of the other abilities are hidden, so the
// list takes the height they leave.

const top: CardInstance = { id: 'd1', card: { name: 'Invented Dilemma', imagefile: 'x', backimagefile: '' }, face: 'up' };

const ability = (key: string, picks: number) => ({
  key,
  name: key,
  title: key,
  picks: Array.from({ length: picks }, (_, i) => ({ key: `${key}-${i}`, text: `${key} offer ${i}`, onPick: jest.fn() })),
});

function renderStack(abilities: ReturnType<typeof ability>[]) {
  const props = {
    stack: [top],
    onOpen: () => {},
    onReveal: () => {},
    visible: true,
    width: 200,
    height: 200,
    cardWidth: 100,
  };
  const view = render(<DilemmaStackPile {...props} abilities={abilities} />);
  return { rerender: (next: ReturnType<typeof ability>[]) => view.rerender(<DilemmaStackPile {...props} abilities={next} />) };
}

const buttons = () => screen.queryAllByTestId('dilemma-ability').map((b) => b.textContent);

describe('the open ability hides the other ability buttons (#2647)', () => {
  it('hides the others while a list is open, and brings them back when it closes', () => {
    renderStack([ability('Shady', 39), ability('Ascertain', 2), ability('Drills', 3)]);
    expect(buttons()).toEqual(['Shady', 'Ascertain', 'Drills']);
    fireEvent.click(screen.getByText('Shady'));
    expect(buttons()).toEqual(['Shady']);
    expect(screen.getAllByTestId('dilemma-ability-pick')).toHaveLength(39);
    fireEvent.click(screen.getByText('Shady'));
    expect(buttons()).toEqual(['Shady', 'Ascertain', 'Drills']);
    expect(screen.queryByTestId('dilemma-ability-picks')).toBeNull();
  });

  it('brings them back after the use of a pick', () => {
    const abilities = [ability('Shady', 39), ability('Ascertain', 2)];
    renderStack(abilities);
    fireEvent.click(screen.getByText('Ascertain'));
    expect(buttons()).toEqual(['Ascertain']);
    fireEvent.click(screen.getByText('Ascertain offer 1'));
    expect(abilities[1].picks[1].onPick).toHaveBeenCalled();
    expect(buttons()).toEqual(['Shady', 'Ascertain']);
  });

  it('brings them back when the open ability is no longer offered', () => {
    const { rerender } = renderStack([ability('Shady', 39), ability('Ascertain', 2)]);
    fireEvent.click(screen.getByText('Shady'));
    expect(buttons()).toEqual(['Shady']);
    rerender([ability('Ascertain', 2), ability('Drills', 3)]);
    expect(buttons()).toEqual(['Ascertain', 'Drills']);
    expect(screen.queryByTestId('dilemma-ability-picks')).toBeNull();
  });
});
