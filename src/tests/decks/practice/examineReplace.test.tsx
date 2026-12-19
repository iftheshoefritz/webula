import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import { CardInstance } from '../../../app/decks/practice/tableReducer';
import { ResolvingPanel, ResolveStep } from '../../../app/decks/practice/ResolvingPanel';

// Issue #2017: the panel of an examine that puts the cards back, on top in the player's order (Seven of Nine
// Efficient Analyst) or each on the top or the bottom (Foresight). With invented cards.

const card = (id: string): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    type: 'event',
    name: `card ${id}`,
    originalName: `Card ${id}`,
    cost: '1',
  } as CardInstance['card'],
  face: 'down',
});
const SOURCE: CardInstance = { ...card('src'), face: 'up' };

function renderStep(step: Extract<ResolveStep, { step: 'examineReplace' }>) {
  render(
    <DndContext>
      <ResolvingPanel instance={SOURCE} hidden={false} escapeActive={false} onViewTable={jest.fn()} step={step} />
    </DndContext>,
  );
}
const apply = () => screen.getByTestId('resolve-examine-apply');

describe('the examine that puts the cards back on top (#2017)', () => {
  it('starts in the order of the deck, and sends the order the player sets', () => {
    const onApply = jest.fn();
    renderStep({ step: 'examineReplace', examined: [card('a'), card('b')], rest: 'topOrdered', onApply });
    const order = screen.getByTestId('resolve-order-top');
    expect(order.textContent).toContain('The first goes on top.');
    expect(apply().textContent).toBe('Put 2 back on top');
    fireEvent.click(within(order).getAllByTestId('resolve-order-down')[0]);
    fireEvent.click(apply());
    expect(onApply).toHaveBeenCalledWith(['b', 'a'], []);
  });

  it('puts a tapped card on the very top', () => {
    const onApply = jest.fn();
    renderStep({ step: 'examineReplace', examined: [card('a'), card('b')], rest: 'topOrdered', onApply });
    fireEvent.click(screen.getAllByTestId('resolve-examine-card')[1]);
    fireEvent.click(apply());
    expect(onApply).toHaveBeenCalledWith(['b', 'a'], []);
  });

  it('says so on an empty deck, and applies with nothing', () => {
    const onApply = jest.fn();
    renderStep({ step: 'examineReplace', examined: [], rest: 'topOrdered', onApply });
    expect(screen.getByTestId('resolve-step-examine-replace').textContent).toContain('Your draw deck is empty');
    fireEvent.click(apply());
    expect(onApply).toHaveBeenCalledWith([], []);
  });
});

describe('the examine that places a card on the top or the bottom (#2017)', () => {
  it('keeps the card on top until a tap sends it to the bottom', () => {
    const onApply = jest.fn();
    renderStep({ step: 'examineReplace', examined: [card('a')], rest: 'topOrBottom', onApply });
    expect(apply().textContent).toBe('Put 1 back on top');
    fireEvent.click(screen.getByTestId('resolve-examine-card'));
    expect(screen.queryByTestId('resolve-order-top')).toBeNull();
    expect(screen.getByTestId('resolve-order').textContent).toContain('The last goes to the very bottom.');
    expect(apply().textContent).toBe('Place 1 on bottom');
    fireEvent.click(apply());
    expect(onApply).toHaveBeenCalledWith([], ['a']);
  });
});
