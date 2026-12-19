let mockOverId: string | null = null;
jest.mock('@dnd-kit/core', () => ({
  useDraggable: () => ({ attributes: {}, listeners: {}, setNodeRef: () => {}, transform: null, isDragging: false }),
  useDroppable: ({ id }: { id: string }) => ({ setNodeRef: () => {}, isOver: id === mockOverId }),
}));

import React from 'react';
import { render } from '@testing-library/react';
import FlatCardRow from '../../../app/decks/practice/FlatCardRow';
import { DraggedCardTypeProvider } from '../../../app/decks/practice/DraggedCardTypeContext';
import { NO_PLACE_ON_HOLD, PlaceOnHold, PlaceOnHoldProvider } from '../../../app/decks/practice/PlaceOnHoldContext';
import { CardInstance } from '../../../app/decks/practice/tableReducer';
import {
  FLAT_CARD_WIDTH,
  FLAT_ROW_GAP,
  UNMEASURED_FLAT_ROW_WIDTHS,
  flatCardWidth,
  flatRowWidths,
} from '../../../app/decks/practice/flatRowWidths';

const card = (id: string, name: string): CardInstance => ({
  id,
  card: { name, imagefile: id, type: 'event' },
  face: 'up',
});

// #831: a drop on a card in the core or the brig places the dragged card on it. The card must stay
// under the pointer when the row grows for the drag, and it must show that it is the target.
describe('FlatCardRow', () => {
  const renderRow = (zone: 'core' | 'brig', draggedType: string | null, hold: PlaceOnHold = NO_PLACE_ON_HOLD) =>
    render(
      <DraggedCardTypeProvider value={draggedType}>
        <PlaceOnHoldProvider value={hold}>
          <FlatCardRow
            zone={zone}
            label={zone}
            cards={[card('card-1', 'Host'), card('card-2', 'Other')]}
            maxWidth={200}
            maxOffset={40}
            onOpen={() => {}}
            onOpenPlacedOn={() => {}}
          />
        </PlaceOnHoldProvider>
      </DraggedCardTypeProvider>,
    );
  const host = () => document.querySelector('[data-zone="on-card-1"]') as HTMLElement;
  const row = (zone: string) => document.querySelector(`[data-zone="${zone}"]`) as HTMLElement;

  afterEach(() => {
    mockOverId = null;
  });

  // #1029: a drop on a card that the hold has not armed adds the dragged card to the zone, so the
  // zone shows the highlight, and the card shows none.
  it.each(['core', 'brig'] as const)('highlights the %s, and not the card, while the drag is over a card it has not held', (zone) => {
    mockOverId = 'on-card-1';
    renderRow(zone, 'personnel', { overTargetId: 'card-1', armedTargetId: null });

    expect(row(zone)).toHaveAttribute('data-highlight', 'over');
    expect(host()).not.toHaveAttribute('data-highlight');
    expect(document.querySelector('[data-zone="on-card-2"]')).not.toHaveAttribute('data-highlight');
  });

  it.each(['core', 'brig'] as const)('highlights a %s card the drag has held over, and not the row', (zone) => {
    mockOverId = 'on-card-1';
    renderRow(zone, 'personnel', { overTargetId: 'card-1', armedTargetId: 'card-1' });

    expect(host()).toHaveAttribute('data-highlight', 'over');
    expect(host()).toHaveClass('ring-2', 'ring-accent');
    expect(row(zone)).not.toHaveAttribute('data-highlight', 'over');
    expect(document.querySelector('[data-zone="on-card-2"]')).not.toHaveAttribute('data-highlight');
  });

  it('shows no highlight on a card when nothing is dragged', () => {
    renderRow('core', null);

    expect(host()).not.toHaveAttribute('data-highlight');
  });

  // The table's bottom row is `items-end`, so the row grows upward during a drag. A card anchored
  // at the bottom edge stays where it was; a card at the top edge jumps up out from under the
  // pointer.
  it.each([null, 'event'])('anchors each card at the row bottom (dragged type %s)', (draggedType) => {
    renderRow('core', draggedType);

    for (const id of ['card-1', 'card-2']) {
      const slot = document.querySelector(`[data-zone="on-${id}"]`)!.parentElement!;
      expect(slot).toHaveClass('bottom-0');
      expect(slot).not.toHaveClass('top-0');
    }
  });

  // #1234: the core and the brig show the art crop, as tall as the draw deck's card (80 px).
  it.each(['core', 'brig'] as const)('shows the art crop in the %s, as tall as the draw deck', (zone) => {
    renderRow(zone, null);

    const img = document.querySelector('[data-card-id="card-1"] img') as HTMLElement;
    expect(img).toHaveClass('object-cover');
    expect(img).not.toHaveClass('object-contain');
    expect(img.parentElement!.parentElement).toHaveStyle({ height: '80px' });
    // 80 px tall at the crop's 72:64 ratio.
    expect(document.querySelector('[data-card-id="card-1"]')).toHaveStyle({ width: '90px' });
    expect(row(zone)).toHaveStyle({ height: '80px' });
  });

  // #1425: the zone is as wide as its share of the bottom row and always draws its dashed outline,
  // with or without cards, with or without a drag, at the same size.
  it.each([
    ['empty', [] as CardInstance[]],
    ['with cards', [card('card-1', 'Host'), card('card-2', 'Other')]],
  ])('draws the outline at the width it was given, %s, with no drag and during one', (_, cards) => {
    for (const draggedType of [null, 'event']) {
      const { unmount } = render(
        <DraggedCardTypeProvider value={draggedType}>
          <PlaceOnHoldProvider value={NO_PLACE_ON_HOLD}>
            <FlatCardRow zone="core" label="Core" cards={cards} maxWidth={240} maxOffset={92} onOpen={() => {}} onOpenPlacedOn={() => {}} />
          </PlaceOnHoldProvider>
        </DraggedCardTypeProvider>,
      );
      expect(row('core')).toHaveClass('outline-dashed');
      expect(row('core')).toHaveStyle({ width: '240px', height: '80px' });
      unmount();
    }
  });

  it('centres the label of an empty zone, and shows none with cards', () => {
    const { rerender } = render(
      <DraggedCardTypeProvider value={null}>
        <PlaceOnHoldProvider value={NO_PLACE_ON_HOLD}>
          <FlatCardRow zone="brig" label="Brig" cards={[]} maxWidth={240} maxOffset={92} onOpen={() => {}} onOpenPlacedOn={() => {}} />
        </PlaceOnHoldProvider>
      </DraggedCardTypeProvider>,
    );
    expect(row('brig')).toHaveTextContent('Brig');
    rerender(
      <DraggedCardTypeProvider value={null}>
        <PlaceOnHoldProvider value={NO_PLACE_ON_HOLD}>
          <FlatCardRow
            zone="brig"
            label="Brig"
            cards={[card('card-1', 'Host')]}
            maxWidth={240}
            maxOffset={92}
            onOpen={() => {}}
            onOpenPlacedOn={() => {}}
          />
        </PlaceOnHoldProvider>
      </DraggedCardTypeProvider>,
    );
    expect(row('brig')).not.toHaveTextContent('Brig');
  });

  it('draws the attribute band of a personnel in the brig, and none on an event', () => {
    const personnel: CardInstance = {
      id: 'card-3',
      card: { name: 'Worf', imagefile: 'card-3', type: 'personnel', integrity: '6', cunning: '5', strength: '8' },
      face: 'up',
    };
    const { container } = render(
      <DraggedCardTypeProvider value={null}>
        <PlaceOnHoldProvider value={NO_PLACE_ON_HOLD}>
          <FlatCardRow
            zone="brig"
            label="brig"
            cards={[personnel, card('card-4', 'Event')]}
            maxWidth={200}
            maxOffset={40}
            onOpen={() => {}}
            onOpenPlacedOn={() => {}}
          />
        </PlaceOnHoldProvider>
      </DraggedCardTypeProvider>,
    );

    const band = (id: string) => container.querySelector(`[data-card-id="${id}"] [data-testid="personnel-attributes"]`);
    expect(band('card-3')).toBeInTheDocument();
    expect(band('card-4')).toBeNull();
  });
});

// #1029: the core and the brig grow into the free space of the bottom row, and overlap past it.
describe('flatRowWidths', () => {
  it('stands in the bounds of #927 and #928 until the space is measured', () => {
    expect(flatRowWidths(0, 4, 3)).toEqual(UNMEASURED_FLAT_ROW_WIDTHS);
  });

  it('lets both rows grow with no extra overlap when they fit, and fills the box', () => {
    const { core, brig } = flatRowWidths(700, 4, 3);
    // 4 core cards take 366px and 3 brig cards 274px, with no overlap past the usual gap.
    expect(core).toBeGreaterThanOrEqual(366);
    expect(brig).toBeGreaterThanOrEqual(274);
    expect(core + FLAT_ROW_GAP + brig).toBe(700);
  });

  // #1425: the two outlines and the gap fill the box between the hand and the dilemma pile.
  it('splits the box evenly between two empty zones', () => {
    expect(flatRowWidths(300, 0, 0)).toEqual({ core: 146, brig: 146 });
  });

  it.each([
    [260, 0, 0],
    [261, 0, 0],
    [400, 1, 0],
    [700, 2, 1],
    [260, 4, 3],
  ])('fills a box of %ipx with %i core and %i brig cards', (width, coreCount, brigCount) => {
    const { core, brig } = flatRowWidths(width, coreCount, brigCount);
    expect(core + FLAT_ROW_GAP + brig).toBe(width);
  });

  it('gives the zone with more cards more of the slack', () => {
    const { core, brig } = flatRowWidths(500, 2, 0);
    expect(core).toBeGreaterThan(brig);
    // 2 core cards take 182px with no overlap.
    expect(core).toBeGreaterThanOrEqual(182);
  });

  it('splits a small space between the two rows, so they fit it', () => {
    // About the space the 667 px table leaves the two rows.
    const { core, brig } = flatRowWidths(260, 4, 3);
    expect(core + brig + FLAT_ROW_GAP).toBeLessThanOrEqual(260);
    expect(core).toBeGreaterThan(brig);
  });
});

// #1465: on a large screen the bottom row grows by the bottom-row scale.
describe('the bottom-row scale', () => {
  it('leaves flatRowWidths as it was at a scale of 1', () => {
    expect(flatRowWidths(0, 4, 3, 1)).toEqual(UNMEASURED_FLAT_ROW_WIDTHS);
    expect(flatRowWidths(700, 4, 3, 1)).toEqual(flatRowWidths(700, 4, 3));
  });

  it('scales the widths a row of cards wants', () => {
    expect(flatCardWidth(1.5)).toBeGreaterThan(FLAT_CARD_WIDTH);
    expect(flatRowWidths(0, 4, 3, 1.5).brig).toBe(flatCardWidth(1.5));
    // In a box with room, the two core cards take two cards' width at the scale, and the empty
    // brig at least one, and the two still fill the box.
    const { core, brig } = flatRowWidths(1000, 2, 0, 2);
    expect(core).toBeGreaterThanOrEqual(2 * flatCardWidth(2) + 2);
    expect(brig).toBeGreaterThanOrEqual(112);
    expect(core + FLAT_ROW_GAP + brig).toBe(1000);
  });

  it('draws the box and its cards at the scale', () => {
    render(
      <DraggedCardTypeProvider value={null}>
        <PlaceOnHoldProvider value={NO_PLACE_ON_HOLD}>
          <FlatCardRow
            zone="core"
            label="Core"
            cards={[card('card-1', 'Host')]}
            maxWidth={300}
            maxOffset={100}
            onOpen={() => {}}
            onOpenPlacedOn={() => {}}
            rowScale={1.5}
          />
        </PlaceOnHoldProvider>
      </DraggedCardTypeProvider>,
    );
    expect((document.querySelector('[data-zone="core"]') as HTMLElement).style.height).toBe('120px');
  });
});
