import { rectIntersection, ClientRect, DroppableContainer } from '@dnd-kit/core';
import { collisionDetection } from '../../../app/decks/practice/collisionDetection';
import { VIEW_FULL_TABLE_HOLD_ID } from '../../../app/decks/practice/viewFullTableHold';

// A ship's crew zone (34x26 px) sits nested inside its ship row, which sits inside a mission
// column. `rectIntersection`'s own ranking, by overlap ratio, favours whichever enclosing zone
// the dragged card overlaps more of in absolute terms, which is usually the bigger one — the
// #645 bug: a personnel card aimed squarely at a ship still filed into the mission's personnel
// pile. `collisionDetection` re-ranks the same overlap set by area, smallest first, so the ship
// wins whenever the dragged card's rect touches it at all, not only when the pointer's exact
// coordinate falls inside its tiny rect.
const rect = (left: number, top: number, width: number, height: number): ClientRect => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
});

const droppableContainer = (id: string): DroppableContainer => ({ id }) as DroppableContainer;

// `pointerCoordinates` defaults to null, which is the drag state where the pointer sits inside no
// zone at all — the gaps between a mission's zone, its ship row, and the bottom row below the
// viewport's edge. Pass a coordinate to exercise the `pointerWithin` stage instead.
const argsFor = (
  collisionRect: ClientRect,
  rects: Record<string, ClientRect>,
  pointerCoordinates: { x: number; y: number } | null = null,
): Parameters<typeof collisionDetection>[0] => ({
  active: { id: 'dragged-card' } as never,
  collisionRect,
  droppableContainers: Object.keys(rects).map(droppableContainer),
  droppableRects: new Map(Object.entries(rects)) as never,
  pointerCoordinates,
});

describe('collisionDetection', () => {
  it('picks the smallest-area zone a dragged card overlaps, not the one with the greatest overlap ratio', () => {
    const rects = {
      'crew-ship-1': rect(100, 100, 34, 26), // nested inside the ship row
      'ship-row-0': rect(90, 90, 72, 46), // encloses the crew zone
    };
    // The dragged card's rect overlaps the ship row more (in absolute area) than it overlaps the
    // small crew zone nested inside it.
    const collisionRect = rect(70, 62, 56, 78);

    // Plain `rectIntersection` ranks the bigger ship row first: this is the bug (#645).
    const plain = rectIntersection(argsFor(collisionRect, rects));
    expect(plain[0].id).toBe('ship-row-0');

    // `collisionDetection` ranks the smaller, nested crew zone first instead.
    const result = collisionDetection(argsFor(collisionRect, rects));
    expect(result[0].id).toBe('crew-ship-1');
  });

  it('leaves a card that only overlaps the ship row (not any ship) routed to the ship row', () => {
    const rects = {
      'crew-ship-1': rect(100, 100, 34, 26),
      'ship-row-0': rect(90, 90, 72, 46),
    };
    // The dragged card's rect does not reach the ship's own footprint (100,100)-(134,126) at all.
    const collisionRect = rect(90, 90, 8, 8);

    const result = collisionDetection(argsFor(collisionRect, rects));
    expect(result[0].id).toBe('ship-row-0');
  });

  // The two tests below cover the `pointerWithin` stage. Without it, area ranking alone boards the
  // ship for any drop in the row, because a ship is only 34x26 px inside a 72x26 px row and the
  // dragged card's rect touches it almost anywhere (#645's third acceptance check).
  it('keeps a drop aimed at the ship row, off any ship, on the ship row', () => {
    const rects = {
      'crew-ship-1': rect(107, 90, 34, 26), // the ship, inside the row
      'ship-row-0': rect(88, 90, 72, 26),
    };
    // The dragged card is far wider than the row's 19 px of clear space, so its rect covers the
    // ship as well. Only the pointer says where the player aimed: x=96, left of the ship's x=107.
    const collisionRect = rect(68, 64, 56, 78);

    const result = collisionDetection(argsFor(collisionRect, rects, { x: 96, y: 103 }));
    expect(result[0].id).toBe('ship-row-0');
  });

  it('boards the ship when the pointer is inside the ship itself', () => {
    const rects = {
      'crew-ship-1': rect(107, 90, 34, 26),
      'ship-row-0': rect(88, 90, 72, 26),
    };
    const collisionRect = rect(96, 64, 56, 78);

    const result = collisionDetection(argsFor(collisionRect, rects, { x: 124, y: 103 }));
    expect(result[0].id).toBe('crew-ship-1');
  });

  it('breaks a tie between equal-area zones by the greater overlap ratio', () => {
    const rects = {
      'dilemma-pile-top': rect(0, 0, 56, 40),
      'dilemma-pile-bottom': rect(0, 40, 56, 40),
    };
    // The dragged card sits mostly over the bottom half.
    const collisionRect = rect(0, 30, 56, 40);

    const result = collisionDetection(argsFor(collisionRect, rects));
    expect(result[0].id).toBe('dilemma-pile-bottom');
  });

  it('returns no collisions when the dragged card overlaps nothing', () => {
    const rects = { 'ship-row-0': rect(90, 90, 72, 46) };
    const collisionRect = rect(0, 0, 10, 10);

    const result = collisionDetection(argsFor(collisionRect, rects));
    expect(result).toHaveLength(0);
  });

  it('returns a single collision unchanged', () => {
    const rects = { 'ship-row-0': rect(90, 90, 72, 46) };
    const collisionRect = rect(90, 90, 72, 46);

    const result = collisionDetection(argsFor(collisionRect, rects));
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('ship-row-0');
  });

  describe('the View full table hold over the attempt strip (#1368)', () => {
    const rects = {
      [VIEW_FULL_TABLE_HOLD_ID]: rect(60, 0, 600, 44),
      'mission-under-2': rect(60, 52, 100, 70),
    };

    it('returns the hold while the pointer is inside the strip', () => {
      const result = collisionDetection(argsFor(rect(200, 10, 56, 78), rects, { x: 228, y: 20 }));
      expect(result.map((c) => c.id)).toEqual([VIEW_FULL_TABLE_HOLD_ID]);
    });

    it('returns nothing when the pointer is in a gap and the card rect touches only the strip', () => {
      const result = collisionDetection(argsFor(rect(300, 10, 56, 78), rects, { x: 328, y: 48 }));
      expect(result).toEqual([]);
    });

    it('returns only the real zone when the card rect touches the strip and that zone', () => {
      const result = collisionDetection(argsFor(rect(120, 10, 56, 78), rects, { x: 170, y: 48 }));
      expect(result.map((c) => c.id)).toEqual(['mission-under-2']);
    });
  });
});

// #1489: the closed hand is a small fan on top of the core and the brig, and a drop target over the
// box of its visible cards only.
describe('collisionDetection with the closed hand over the core', () => {
  const rects = {
    core: rect(100, 500, 300, 80),
    'on-card-7': rect(100, 500, 90, 80),
    hand: rect(100, 530, 180, 50),
  };

  it('puts the hand first when the pointer is on the small fan', () => {
    const result = collisionDetection(argsFor(rect(120, 520, 56, 78), rects, { x: 150, y: 560 }));
    expect(result[0].id).toBe('hand');
  });

  it('leaves the core first beside the small fan', () => {
    const result = collisionDetection(argsFor(rect(300, 500, 56, 78), rects, { x: 330, y: 560 }));
    expect(result.map((c) => c.id)).toEqual(['core']);
  });

  // The Play target (#1729) covers the table above the bottom row, so it ranks before the mission and
  // ship targets inside it in both stages.
  it('puts the Play target first when the pointer is inside it and a ship', () => {
    const rects = {
      'crew-ship-1': rect(100, 100, 34, 26),
      'ship-row-0': rect(90, 90, 72, 46),
      resolving: rect(0, 0, 800, 400),
    };
    const result = collisionDetection(argsFor(rect(90, 80, 56, 78), rects, { x: 110, y: 110 }));
    expect(result[0].id).toBe('resolving');
  });

  it('puts the Play target first in the area-ranked stage too', () => {
    const rects = {
      'crew-ship-1': rect(100, 100, 34, 26),
      resolving: rect(0, 0, 800, 400),
    };
    const result = collisionDetection(argsFor(rect(90, 80, 56, 78), rects));
    expect(result.map((collision) => collision.id)).toEqual(['resolving', 'crew-ship-1']);
  });
});

describe('collisionDetection on the leaned table (#2247)', () => {
  it('skips the droppables of a mission behind the veil, and keeps the dilemma stack over it', () => {
    const veiled = document.createElement('div');
    veiled.setAttribute('data-lean-veiled', 'true');
    const under = document.createElement('div');
    veiled.appendChild(under);
    const stack = document.createElement('div');
    const container = (id: string, node: HTMLElement) => ({ id, node: { current: node } }) as unknown as DroppableContainer;
    const rects = {
      'mission-on-2': rect(0, 0, 100, 100),
      dilemmaStack: rect(10, 0, 80, 100),
    };
    const args = {
      ...argsFor(rect(40, 40, 20, 20), rects, { x: 50, y: 50 }),
      droppableContainers: [container('mission-on-2', under), container('dilemmaStack', stack)],
    };
    expect(collisionDetection(args).map((c) => c.id)).toEqual(['dilemmaStack']);
  });
});
