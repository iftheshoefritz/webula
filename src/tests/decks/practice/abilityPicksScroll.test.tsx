import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { AbilityPicks } from '../../../app/decks/practice/DilemmaStack';

// Issue #2632: the open list of an ability's picks, such as Shady Resources' 39 offers, grew up off the
// top of the screen. The list is a scrolling container, capped at the height between its bottom and the
// top of the visible table, less the buttons above it in the same column.

function rect(top: number, bottom: number): DOMRect {
  return { top, bottom, height: bottom - top, left: 0, right: 100, width: 100, x: 0, y: top, toJSON: () => ({}) };
}

function renderPicks(count: number, onTablePointerDown = jest.fn()) {
  render(
    <div data-testid="table" style={{ overflowY: 'hidden' }} onPointerDown={onTablePointerDown}>
      <div data-testid="column">
        <button type="button">Shady Resources</button>
        <AbilityPicks>
          {Array.from({ length: count }, (_, i) => (
            <button key={i} type="button" data-testid="dilemma-ability-pick">
              Offer {i}
            </button>
          ))}
        </AbilityPicks>
      </div>
    </div>,
  );
  return screen.getByTestId('dilemma-ability-picks');
}

describe('the open list of an ability picks (#2632)', () => {
  afterEach(() => jest.restoreAllMocks());

  it('caps a long list at the height between its bottom and the top of the visible table', () => {
    jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const id = this.getAttribute('data-testid');
      // The table's visible box starts at 50; the column's ability button is 20 tall above the list, whose
      // full height of 1265 px puts its top far above the screen.
      if (id === 'table') return rect(50, 550);
      if (id === 'column') return rect(-735, 530);
      if (id === 'dilemma-ability-picks') return rect(-715, 530);
      return rect(0, 0);
    });
    const list = renderPicks(39);
    // 530 - 50 - 20 - 4
    expect(list.style.maxHeight).toBe('456px');
    expect(list.className).toContain('overflow-y-auto');
    expect(list.className).toContain('overscroll-contain');
    expect(list.className).toContain('touch-pan-y');
    // Every offer stays in the list, in order.
    expect(screen.getAllByTestId('dilemma-ability-pick').map((b) => b.textContent)).toEqual(
      Array.from({ length: 39 }, (_, i) => `Offer ${i}`),
    );
  });

  it('keeps no cap where there is no layout', () => {
    const list = renderPicks(2);
    expect(list.style.maxHeight).toBe('');
  });

  it('keeps a press inside the list from reaching the table', () => {
    const onTablePointerDown = jest.fn();
    const list = renderPicks(39, onTablePointerDown);
    fireEvent.pointerDown(list);
    expect(onTablePointerDown).not.toHaveBeenCalled();
  });
});
