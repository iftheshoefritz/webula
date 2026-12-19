import {
  ARC_ANGLE_PER_CARD,
  ARC_DESKTOP_RAISE,
  ARC_MAX_ANGLE,
  ARC_SAG,
  ARC_TOUCH_MIN_VISIBLE,
  ARC_TOUCH_OPTIONS,
  ArcLayout,
  CLOSED_FAN_CARD_SHARE,
  CLOSED_FAN_CORE_CARDS,
  CLOSED_FAN_VISIBLE,
  arcTouchMinVisible,
  arcVisibleBox,
  handArcLayout,
} from '../../../app/decks/practice/handArc';

// Half the width a card covers once turned, as the layout computes it.
const halfExtent = (width: number, height: number, angle: number) => {
  const rad = (Math.abs(angle) * Math.PI) / 180;
  return (width / 2) * Math.cos(rad) + (height / 2) * Math.sin(rad);
};

// A corner of a card, from its local offset, once turned clockwise around its centre.
const corner = (card: { centerX: number; centerY: number; angle: number }, dx: number, dy: number) => {
  const rad = (card.angle * Math.PI) / 180;
  return {
    x: card.centerX + dx * Math.cos(rad) - dy * Math.sin(rad),
    y: card.centerY + dx * Math.sin(rad) + dy * Math.cos(rad),
  };
};

// Whether point `p` lies inside a card, on its left side of the card's right edge (side 1) or on its
// right side of the card's left edge (side -1).
const insideEdge = (
  card: { centerX: number; centerY: number; angle: number },
  width: number,
  p: { x: number; y: number },
  side: 1 | -1,
) => {
  const rad = (card.angle * Math.PI) / 180;
  const localX = (p.x - card.centerX) * Math.cos(rad) + (p.y - card.centerY) * Math.sin(rad);
  return side === 1 ? localX <= width / 2 + 0.01 : localX >= -width / 2 - 0.01;
};

const expectNeighboursTouch = (layout: ArcLayout) => {
  const { cardWidth: w, cardHeight: h, cards } = layout;
  for (let i = 0; i + 1 < cards.length; i++) {
    // The facing edges cross at or above both top corners, so no gap shows below them.
    expect(insideEdge(cards[i], w, corner(cards[i + 1], -w / 2, -h / 2), 1)).toBe(true);
    expect(insideEdge(cards[i + 1], w, corner(cards[i], w / 2, -h / 2), -1)).toBe(true);
    // The visible tops overlap: the top-right corner of a card is right of its neighbour's top-left.
    expect(corner(cards[i], w / 2, -h / 2).x).toBeGreaterThanOrEqual(corner(cards[i + 1], -w / 2, -h / 2).x);
  }
};

describe('handArcLayout (#1125)', () => {
  it('keeps every turned card between the two piles', () => {
    // About the gap between the draw deck and the dilemma pile at 667 x 375.
    const layout = handArcLayout({ count: 7, cardWidth: 126, maxStep: 135, left: 230, right: 590, bottom: 375 });
    for (const card of layout.cards) {
      const extent = halfExtent(layout.cardWidth, layout.cardHeight, card.angle);
      expect(card.centerX - extent).toBeGreaterThanOrEqual(230 - 0.01);
      expect(card.centerX + extent).toBeLessThanOrEqual(590 + 0.01);
    }
  });

  it('puts each card about half below the bottom edge, on average', () => {
    const layout = handArcLayout({ count: 7, cardWidth: 126, maxStep: 135, left: 230, right: 590, bottom: 375 });
    const mean = layout.cards.reduce((sum, card) => sum + card.centerY, 0) / layout.cards.length;
    expect(mean).toBeCloseTo(375);
  });

  it('turns the ends outward and sets them lower than the middle', () => {
    const { cards } = handArcLayout({ count: 5, cardWidth: 108, maxStep: 116, left: 0, right: 1000, bottom: 600 });
    expect(cards[0].angle).toBeLessThan(0);
    expect(cards[4].angle).toBeGreaterThan(0);
    expect(cards[2].angle).toBe(0);
    expect(cards[0].centerY).toBeGreaterThan(cards[2].centerY);
    expect(cards[4].centerY).toBeGreaterThan(cards[2].centerY);
  });

  it('centres the hand in the gap and spaces no two cards wider than the largest step', () => {
    const { cards } = handArcLayout({ count: 3, cardWidth: 108, maxStep: 116, left: 100, right: 1100, bottom: 600 });
    expect(cards[1].centerX).toBe(600);
    expect(cards[1].centerX - cards[0].centerX).toBeLessThanOrEqual(116);
    // A small maxStep still wins over the touching step.
    const tight = handArcLayout({
      count: 3,
      cardWidth: 108,
      maxStep: 50,
      left: 100,
      right: 1100,
      bottom: 600,
    });
    expect(tight.cards[1].centerX - tight.cards[0].centerX).toBe(50);
  });

  it('spaces a small hand no wider than a card, so no gap shows between neighbours (#1153)', () => {
    for (let count = 2; count <= 7; count++) {
      // About the open card width at 667 x 375, and its old largest step, in a gap too wide to limit it.
      const layout = handArcLayout({
        count,
        cardWidth: 97,
        maxStep: 104,
        left: 0,
        right: 2000,
        bottom: 375,
      });
      expect(layout.cardWidth).toBe(97);
      const step = layout.cards[1].centerX - layout.cards[0].centerX;
      expect(step).toBeLessThanOrEqual(layout.cardWidth);
      expect(step).toBeGreaterThan(0.8 * layout.cardWidth);
      expectNeighboursTouch(layout);
    }
  });

  it('caps the step by the width it draws, not the width it was asked for (#1153)', () => {
    // A turned card of 126 px does not fit in 100 px, so the arc draws a narrower one.
    const layout = handArcLayout({
      count: 2,
      cardWidth: 126,
      maxStep: 135,
      left: 0,
      right: 100,
      bottom: 375,
    });
    expect(layout.cardWidth).toBeLessThan(126);
    const step = layout.cards[1].centerX - layout.cards[0].centerX;
    expect(step).toBeLessThanOrEqual(layout.cardWidth);
    expectNeighboursTouch(layout);
  });

  it('spaces a long hand in a narrow gap by the gap, as before (#1153)', () => {
    const layout = handArcLayout({
      count: 7,
      cardWidth: 126,
      maxStep: 135,
      left: 230,
      right: 590,
      bottom: 375,
    });
    const extent = halfExtent(layout.cardWidth, layout.cardHeight, ARC_MAX_ANGLE);
    expect(layout.cards[1].centerX - layout.cards[0].centerX).toBeCloseTo((360 - 2 * extent) / 6);
  });

  it('sags the ends by about half of what #1125 drew (#1132)', () => {
    expect(ARC_SAG).toBe(0.06);
    expect(ARC_MAX_ANGLE).toBe(14);
    expect(ARC_ANGLE_PER_CARD).toBe(3);
    // The share of a card's bounding box below the bottom edge, as getBoundingClientRect measures it.
    const layout = handArcLayout({ count: 7, cardWidth: 126, maxStep: 135, left: 0, right: 2000, bottom: 375 });
    const share = (card: { centerY: number; angle: number }) => {
      const rad = (Math.abs(card.angle) * Math.PI) / 180;
      const half = (layout.cardHeight / 2) * Math.cos(rad) + (layout.cardWidth / 2) * Math.sin(rad);
      return (card.centerY + half - 375) / (2 * half);
    };
    const shares = layout.cards.map(share);
    // 0.56 vs 0.45 before, a difference of 0.11.
    expect(shares[0] - shares[3]).toBeGreaterThan(0.04);
    expect(shares[0] - shares[3]).toBeLessThan(0.07);
    const mean = shares.reduce((sum, s) => sum + s, 0) / shares.length;
    expect(mean).toBeGreaterThan(0.48);
    expect(mean).toBeLessThan(0.52);
  });

  it('draws a narrower card when the gap is narrower than one card', () => {
    const layout = handArcLayout({ count: 1, cardWidth: 126, maxStep: 135, left: 0, right: 80, bottom: 375 });
    expect(layout.cardWidth).toBe(80);
    expect(layout.cards[0].angle).toBe(0);
  });
});

describe('handArcLayout lower (#1149)', () => {
  it('moves every card down by a part of the visible height, and nothing else', () => {
    const input = { count: 7, cardWidth: 126, maxStep: 135, left: 230, right: 590, bottom: 375 };
    const plain = handArcLayout(input);
    const lowered = handArcLayout({ ...input, lower: 0.2 });
    const drop = 0.2 * plain.visibleHeight;
    expect(drop).toBeGreaterThan(0);
    expect(lowered.cardWidth).toBe(plain.cardWidth);
    expect(lowered.cardHeight).toBe(plain.cardHeight);
    lowered.cards.forEach((card, i) => {
      expect(card.centerX).toBeCloseTo(plain.cards[i].centerX);
      expect(card.angle).toBeCloseTo(plain.cards[i].angle);
      expect(card.centerY).toBeCloseTo(plain.cards[i].centerY + drop);
    });
    expect(lowered.visibleHeight).toBeCloseTo(0.8 * plain.visibleHeight);
  });
});

describe('handArcLayout on a desktop (#1495)', () => {
  const input = { count: 7, cardWidth: 170, maxStep: 180, left: 300, right: 980, bottom: 800 };

  it('moves every card up by a part of the visible height, and nothing else, where no card would leave the edge', () => {
    const plain = handArcLayout(input);
    const raised = handArcLayout({ ...input, lower: -0.5 });
    const rise = 0.5 * plain.visibleHeight;
    expect(raised.cardWidth).toBe(plain.cardWidth);
    expect(raised.cardHeight).toBe(plain.cardHeight);
    raised.cards.forEach((card, i) => {
      expect(card.centerX).toBeCloseTo(plain.cards[i].centerX);
      expect(card.angle).toBeCloseTo(plain.cards[i].angle);
      expect(card.centerY).toBeCloseTo(plain.cards[i].centerY - rise);
    });
    expect(raised.visibleHeight).toBeCloseTo(1.5 * plain.visibleHeight);
  });

  // Issue #1542: 25% more of the arc shows than at the raise of #1495, 0.5.
  it('shows 25% more than the raise of #1495, where no card would leave the edge', () => {
    const before = handArcLayout({ ...input, count: 2, lower: -0.5 });
    const raised = handArcLayout({ ...input, count: 2, lower: -ARC_DESKTOP_RAISE });
    expect(raised.visibleHeight).toBeCloseTo(1.25 * before.visibleHeight, 0);
  });

  it.each([1, 3, 7, 12])('shows most of the middle card of %i, and keeps every bottom edge at or below the screen', (count) => {
    const raised = handArcLayout({ ...input, count, lower: -ARC_DESKTOP_RAISE });
    const middle = raised.cards[Math.floor((count - 1) / 2)];
    const shown = (input.bottom - (middle.centerY - raised.cardHeight / 2)) / raised.cardHeight;
    expect(shown).toBeGreaterThan(0.9);
    for (const card of raised.cards) {
      const bottomEdge = Math.min(
        corner(card, -raised.cardWidth / 2, raised.cardHeight / 2).y,
        corner(card, raised.cardWidth / 2, raised.cardHeight / 2).y,
      );
      expect(bottomEdge).toBeGreaterThanOrEqual(input.bottom - 0.01);
    }
  });

  it('caps the rise at maxVisible, and never draws the arc below the plain arc', () => {
    const plain = handArcLayout(input);
    const capped = handArcLayout({ ...input, lower: -ARC_DESKTOP_RAISE, maxVisible: plain.visibleHeight + 20 });
    expect(capped.visibleHeight).toBeCloseTo(plain.visibleHeight + 20);
    const floor = handArcLayout({ ...input, lower: -ARC_DESKTOP_RAISE, maxVisible: plain.visibleHeight - 50 });
    expect(floor).toEqual(plain);
  });
});

// How far above `bottom` each card's lowest top corner sits.
const topClearances = (layout: ArcLayout, bottom: number) =>
  layout.cards.map((card) =>
    Math.min(
      bottom - corner(card, -layout.cardWidth / 2, -layout.cardHeight / 2).y,
      bottom - corner(card, layout.cardWidth / 2, -layout.cardHeight / 2).y,
    ),
  );

describe('handArcLayout on a touch screen (#1380)', () => {
  const highestCorner = (layout: ArcLayout, bottom: number) =>
    Math.max(
      ...layout.cards.flatMap((card) =>
        [-1, 1].map((side) => bottom - corner(card, (side * layout.cardWidth) / 2, -layout.cardHeight / 2).y),
      ),
    );

  it.each([2, 7, 12])('keeps both top corners of every card of %i at least the floor above the edge, at 667 x 375', (count) => {
    const layout = handArcLayout({ count, cardWidth: 126, maxStep: 135, left: 230, right: 590, bottom: 375, ...ARC_TOUCH_OPTIONS });
    for (const clearance of topClearances(layout, 375)) expect(clearance).toBeGreaterThanOrEqual(ARC_TOUCH_MIN_VISIBLE - 0.01);
    for (const card of layout.cards) {
      const extent = halfExtent(layout.cardWidth, layout.cardHeight, card.angle);
      expect(card.centerX - extent).toBeGreaterThanOrEqual(230 - 0.01);
      expect(card.centerX + extent).toBeLessThanOrEqual(590 + 0.01);
    }
    expectNeighboursTouch(layout);
    expect(layout.visibleHeight).toBeCloseTo(highestCorner(layout, 375));
  });

  it('shows no outer card less than the middle card shows', () => {
    const layout = handArcLayout({ count: 7, cardWidth: 126, maxStep: 135, left: 230, right: 590, bottom: 375, ...ARC_TOUCH_OPTIONS });
    const clearances = topClearances(layout, 375);
    // The plain #1149 touch arc showed the ends 28 px less than the middle.
    expect(clearances[3] - clearances[0]).toBeLessThan(12);
  });

  it('lifts small cards to the floor, but never lifts a card off the bottom edge', () => {
    const layout = handArcLayout({ count: 7, cardWidth: 126, maxStep: 135, left: 0, right: 160, bottom: 375, ...ARC_TOUCH_OPTIONS });
    const clearances = topClearances(layout, 375);
    for (const card of layout.cards) {
      // The highest point of the card's bottom edge stays at or below the screen's bottom edge.
      const bottomEdge = Math.min(
        corner(card, -layout.cardWidth / 2, layout.cardHeight / 2).y,
        corner(card, layout.cardWidth / 2, layout.cardHeight / 2).y,
      );
      expect(bottomEdge).toBeGreaterThanOrEqual(375 - 0.01);
    }
    const floorOrBottom = clearances.every((c) => c >= ARC_TOUCH_MIN_VISIBLE - 0.01) || layout.cardHeight < ARC_TOUCH_MIN_VISIBLE * 1.5;
    expect(floorOrBottom).toBe(true);
    expect(layout.visibleHeight).toBeCloseTo(highestCorner(layout, 375));
    expect(Math.min(...clearances)).toBeGreaterThan(
      Math.min(
        ...topClearances(handArcLayout({ count: 7, cardWidth: 126, maxStep: 135, left: 0, right: 160, bottom: 375, lower: 0.2 }), 375),
      ),
    );
  });

  it('leaves the desktop arc as it was', () => {
    const input = { count: 7, cardWidth: 126, maxStep: 135, left: 230, right: 590, bottom: 375 };
    expect(handArcLayout(input)).toEqual(handArcLayout({ ...input, lower: 0, sag: ARC_SAG, maxAngle: ARC_MAX_ANGLE, minVisible: 0 }));
  });
});

// Issue #1383: the touch floor follows the bottom safe-area inset, the home indicator's.
// Issue #1542: the touch arc shows 25% more of itself than the arc of #1149, 20% lower.
describe('the touch arc of #1542', () => {
  // The touch floor lifts the old arc of a long hand a little, so it gains a little less than 25%.
  it.each([1, 7])('shows about 25%% more of %i cards than the arc 20%% lower', (count) => {
    const input = { count, cardWidth: 127, maxStep: 135, left: 150, right: 560, bottom: 375, ...ARC_TOUCH_OPTIONS };
    const ratio = handArcLayout(input).visibleHeight / handArcLayout({ ...input, lower: 0.2 }).visibleHeight;
    expect(ratio).toBeGreaterThan(1.18);
    expect(ratio).toBeLessThanOrEqual(1.25 + 0.001);
  });
});

describe('arcTouchMinVisible (#1383)', () => {
  it('keeps the 20 px band as a minimum and adds the 44 px of a touch target', () => {
    expect(arcTouchMinVisible(0)).toBe(64);
    expect(arcTouchMinVisible(10)).toBe(64);
    expect(arcTouchMinVisible(34)).toBe(78);
    expect(ARC_TOUCH_MIN_VISIBLE).toBe(arcTouchMinVisible(0));
    expect(ARC_TOUCH_OPTIONS.minVisible).toBe(ARC_TOUCH_MIN_VISIBLE);
  });

  it.each([2, 7, 12])('keeps both top corners of every card of %i at least 78 px above the edge at an inset of 34', (count) => {
    const floor = arcTouchMinVisible(34);
    const layout = handArcLayout({
      count,
      cardWidth: 126,
      maxStep: 135,
      left: 230,
      right: 590,
      bottom: 375,
      ...ARC_TOUCH_OPTIONS,
      minVisible: floor,
    });
    for (const clearance of topClearances(layout, 375)) expect(clearance).toBeGreaterThanOrEqual(floor - 0.01);
  });
});

// #1489: the closed hand, a small fan of pile cards over at most two core cards.
describe('the closed fan', () => {
  const open = handArcLayout({ count: 7, cardWidth: 126, maxStep: 135, left: 150, right: 560, bottom: 375 });
  // Issue #1872: a closed card is `CLOSED_FAN_CARD_SHARE` of the open card.
  const closedWidth = Math.round(CLOSED_FAN_CARD_SHARE * 126);
  const closedHeight = Math.round((closedWidth * 167) / 120);
  const closedOptions = { count: 7, cardWidth: closedWidth, maxStep: 135, left: 220, right: 220 + CLOSED_FAN_CORE_CARDS * 90, bottom: 375 };
  const half = Math.round(CLOSED_FAN_VISIBLE * closedHeight);

  it('is narrower than the open arc of the same hand', () => {
    const closed = handArcLayout({ ...closedOptions, minVisible: half });
    const closedBox = arcVisibleBox(closed, 375);
    const openBox = arcVisibleBox(open, 375);
    expect(closedBox.right - closedBox.left).toBeLessThan(openBox.right - openBox.left);
    expect(closedBox.right - closedBox.left).toBeLessThanOrEqual(CLOSED_FAN_CORE_CARDS * 90 + 0.01);
    expect(closedBox.top).toBeCloseTo(375 - closed.visibleHeight);
  });

  // Issue #1872: the closed fan shows about half of each card, lower than the open arc, and its cards
  // sit closer together.
  it.each([
    ['with no floor', {}, 0],
    ['on a touch screen', { sag: ARC_TOUCH_OPTIONS.sag, maxAngle: ARC_TOUCH_OPTIONS.maxAngle }, ARC_TOUCH_MIN_VISIBLE],
  ])('shows about half of each card %s, lower and tighter than the open arc', (_label, fan, floor) => {
    const closed = handArcLayout({ ...closedOptions, ...fan, minVisible: Math.max(half, floor) });
    const openArc = handArcLayout({ count: 7, cardWidth: 126, maxStep: 135, left: 150, right: 560, bottom: 375, ...fan });
    // The lowest top corner shows half the card, or the floor; the middle rises by the arc's sag.
    expect(Math.min(...topClearances(closed, 375))).toBeCloseTo(Math.max(half, floor), 0);
    expect(closed.visibleHeight).toBeLessThan(closed.cardHeight * 0.75);
    expect(closed.visibleHeight).toBeLessThan(openArc.visibleHeight);
    const step = (layout: typeof closed) => layout.cards[1].centerX - layout.cards[0].centerX;
    expect(step(closed)).toBeLessThan(step(openArc));
  });

  it('keeps every card above the touch floor on a touch screen', () => {
    const floor = arcTouchMinVisible(34);
    const closed = handArcLayout({
      ...closedOptions,
      sag: ARC_TOUCH_OPTIONS.sag,
      maxAngle: ARC_TOUCH_OPTIONS.maxAngle,
      minVisible: Math.max(half, floor),
    });
    for (const clearance of topClearances(closed, 375)) expect(clearance).toBeGreaterThanOrEqual(floor - 0.01);
  });
});
