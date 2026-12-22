import React from 'react';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { AbilityPicks } from '../../../app/decks/practice/DilemmaStack';

// Issue #2632: the open list of an ability's picks, such as Shady Resources' 39 offers, grew up off the
// top of the screen. The list is a scrolling container beside the column of buttons (#2647), capped at the
// height between the column's bottom and the top of the visible table.

function rect(top: number, bottom: number, left = 0, right = 100): DOMRect {
  return { top, bottom, height: bottom - top, left, right, width: right - left, x: left, y: top, toJSON: () => ({}) };
}

function layout(column: DOMRect) {
  jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const id = this.getAttribute('data-testid');
    // The table's visible box starts at 50.
    if (id === 'table') return rect(50, 550, 0, 800);
    if (id === 'column') return column;
    return rect(0, 0);
  });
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
    layout(rect(400, 530, 680, 780));
    const list = renderPicks(39);
    // 530 - 50 - 4
    expect(list.style.maxHeight).toBe('476px');
    expect(list.className).toContain('overflow-y-auto');
    expect(list.className).toContain('overscroll-contain');
    expect(list.className).toContain('touch-pan-y');
    // Every offer stays in the list, in order.
    expect(screen.getAllByTestId('dilemma-ability-pick').map((b) => b.textContent)).toEqual(
      Array.from({ length: 39 }, (_, i) => `Offer ${i}`),
    );
  });

  it('opens on the side of the column with more room, no wider than that room', () => {
    layout(rect(400, 530, 680, 780));
    const atRight = renderPicks(2);
    expect([atRight.style.right, atRight.style.left]).toEqual(['calc(100% + 4px)', '']);
    expect(atRight.style.maxWidth).toBe('240px');
    cleanup();
    layout(rect(400, 530, 20, 640));
    const atLeft = renderPicks(2);
    expect([atLeft.style.right, atLeft.style.left]).toEqual(['', 'calc(100% + 4px)']);
    // 800 - 640 - 2 * 4
    expect(atLeft.style.maxWidth).toBe('152px');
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
