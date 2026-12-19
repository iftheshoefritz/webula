// #828: a card list panel anchors its bottom edge just above the bottom row and grows upward,
// instead of anchoring its top and leaving an empty band above the bottom row. jsdom has no
// layout, so these check the structure: the column justifies to the end, and the measured bottom
// inset reaches the inset box while the top stays `PANEL_TOP_INSET` (#1068).
jest.mock('@dnd-kit/core', () => ({
  useDraggable: () => ({ attributes: {}, listeners: {}, setNodeRef: () => {}, transform: null, isDragging: false }),
  useDroppable: () => ({ setNodeRef: () => {}, isOver: false }),
  useDndContext: () => ({ active: null, over: null }),
}));

import React from 'react';
import { render, renderHook } from '@testing-library/react';
import CardListPanel, { PanelLocation } from '../../../app/decks/practice/CardListPanel';
import { CardInstance } from '../../../app/decks/practice/tableReducer';
import { panelBottomInset, usePanelBottomInset } from '../../../app/decks/practice/panelBottomInset';
import { PANEL_TOP_INSET, VIEWER_TOP_INSET } from '../../../app/decks/practice/viewerCardSize';

const makeCard = (n: number): CardInstance =>
  ({
    id: `card-${n}`,
    stopped: false,
    card: { collectorsinfo: `1U0${n}`, originalName: `Card ${n}`, type: 'dilemma', name: `card ${n}`, imagefile: `card_${n}` },
  }) as unknown as CardInstance;

const cards = [makeCard(1), makeCard(2)];

function insetBoxFor(location: PanelLocation, bottomInset?: number): HTMLElement {
  render(
    <CardListPanel
      location={location}
      cards={cards}
      onClose={() => {}}
      selectedIds={[]}
      onToggleSelect={() => {}}
      bottomInset={bottomInset}
    />,
  );
  const grid = document.body.querySelector(`[data-testid="card-list-panel-${location}"]`) as HTMLElement;
  expect(grid).not.toBeNull();
  // The grid sits in the panel, and the panel in the inset box. A grid that may scroll sits in the
  // box of its scroll indicator first (#1544); the ordered dilemma stack never scrolls.
  const gridBox = location === 'dilemmaStack' ? grid : grid.parentElement!;
  return gridBox.parentElement!.parentElement as HTMLElement;
}

describe('Practice draw: a card list panel anchors its bottom just above the bottom row (#828)', () => {
  it.each<PanelLocation>(['core', 'dilemmaStack'])('justifies the %s panel to the end of its column', (location) => {
    const box = insetBoxFor(location);
    expect(box.className).toMatch(/\bflex-col\b/);
    expect(box.className).toMatch(/\bjustify-end\b/);
  });

  it('puts a given bottom inset on the inset box and keeps the top at PANEL_TOP_INSET', () => {
    const box = insetBoxFor('drawDeck', 120);
    expect(box.style.bottom).toBe('120px');
    expect(box.style.top).toBe(`${PANEL_TOP_INSET}px`);
    expect(box.style.left).toBe('8px');
    expect(box.style.right).toBe('8px');
  });

  it('keeps the old symmetric inset with no bottom inset given', () => {
    const box = insetBoxFor('discard');
    expect(box.style.bottom).toBe('8px');
    expect(box.style.top).toBe(`${PANEL_TOP_INSET}px`);
  });

  // #1068: iOS Safari takes a tap in a band at the top of the screen to show its toolbar, so the
  // panel's controls row starts below that band, not at the 8 px the open fan keeps.
  it('starts the panel lower than VIEWER_TOP_INSET, out of the band where iOS Safari takes a tap', () => {
    expect(PANEL_TOP_INSET).toBeGreaterThan(VIEWER_TOP_INSET);
    expect(PANEL_TOP_INSET).toBeGreaterThanOrEqual(44);
  });
});

describe('panelBottomInset (#828)', () => {
  it('is the distance from the bottom of the game layer to the top of the bottom row, plus a gap', () => {
    expect(panelBottomInset(320, 200)).toBe(128);
  });

  it('never drops below VIEWER_TOP_INSET', () => {
    expect(panelBottomInset(0, 0)).toBe(8);
  });
});

describe('usePanelBottomInset (#828)', () => {
  // A shrink of the viewport resizes the game layer first. The table above the bottom row shrinks
  // a render later, with the new scale, and that moves the row up without resizing the row or the
  // game layer. Only an observer on the table above the row sees that move (#876).
  it('observes the table above the bottom row, not only the game layer and the row', () => {
    const observed: Element[] = [];
    const original = global.ResizeObserver;
    global.ResizeObserver = jest.fn().mockImplementation(() => ({
      observe: (el: Element) => observed.push(el),
      unobserve: () => {},
      disconnect: () => {},
    }));
    try {
      const gameLayer = document.createElement('div');
      const table = document.createElement('div');
      const missions = document.createElement('div');
      const bottomRow = document.createElement('div');
      table.append(missions, bottomRow);
      gameLayer.append(table);
      renderHook(() => usePanelBottomInset(gameLayer, bottomRow));
      expect(observed).toContain(gameLayer);
      expect(observed).toContain(bottomRow);
      expect(observed).toContain(missions);
    } finally {
      global.ResizeObserver = original;
    }
  });
});
