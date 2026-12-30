// Issue #2247: with the setting "Lean in on a mission" on, an attempt happens on the leaned table: the
// table stays mounted, the other missions are veiled, the dilemma stack lies on the next slot, the
// attempt strip shows over the top and the turn column hides.
let mockSearchParamsValue = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: () => mockSearchParamsValue,
}));

jest.mock('../../../hooks/useDataFetching', () => ({
  __esModule: true,
  default: jest.fn(),
}));

jest.mock('../../../app/decks/deckBuilderUtils', () => ({
  ...jest.requireActual('../../../app/decks/deckBuilderUtils'),
  deckFromTsv: jest.fn(),
  extractDrawDeck: jest.fn(),
  shuffleArray: jest.fn((arr) => arr),
}));

jest.mock('next-auth/react', () => ({
  getSession: jest.fn(),
  signIn: jest.fn(),
}));

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

jest.mock('react-icons/fa', () => ({
  FaLayerGroup: () => null,
  FaMobileAlt: () => null,
  FaForward: () => null,
  FaTrash: () => null,
  FaFolder: () => null,
  FaFolderOpen: () => null,
  FaFolderPlus: () => null,
  FaSignInAlt: () => null,
  FaEdit: () => null,
  FaCheck: () => null,
  FaTimes: () => null,
  FaArrowLeft: () => null,
  FaExchangeAlt: () => null,
}));

jest.mock('next/link', () => {
  return function MockLink({ children, href }: { children: React.ReactNode; href: string }) {
    return <a href={href}>{children}</a>;
  };
});

// See crewDrop.test.tsx: drives `onDragStart`/`onDragEnd` directly.
let mockOnDragStart: ((event: { active: { id: string } }) => void) | null = null;
let mockOnDragEnd: ((event: { active: { id: string }; over: { id: string } | null }) => void) | null = null;
jest.mock('@dnd-kit/core', () => {
  const actual = jest.requireActual('@dnd-kit/core');
  return {
    ...actual,
    DndContext: ({ children, onDragStart, onDragEnd }: any) => {
      mockOnDragStart = onDragStart;
      mockOnDragEnd = onDragEnd;
      return children;
    },
    DragOverlay: ({ children }: any) => <div data-testid="drag-overlay">{children}</div>,
    useDraggable: () => ({ attributes: {}, listeners: {}, setNodeRef: () => {}, transform: null, isDragging: false }),
    useDroppable: () => ({ setNodeRef: () => {}, isOver: false }),
  };
});

import React from 'react';
import { render, screen, act, fireEvent } from '@testing-library/react';
import { getSession } from 'next-auth/react';
import PracticeDrawPage, { PILE_CAROUSEL_KEY } from '../../../app/decks/practice/PracticeTable';
import useDataFetching from '../../../hooks/useDataFetching';
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';

// The deck of the attempt fixture (#1169), as in savedGamePage.test.tsx.
const mockAttemptDeck = () => {
  const row = (id: string, type: string, extra: Record<string, unknown> = {}) => ({
    collectorsinfo: id,
    originalName: `Card ${id}`,
    name: `card ${id}`,
    imagefile: `card_${id}`,
    type,
    pile: type === 'mission' ? 'mission' : type === 'dilemma' ? 'dilemmaPile' : 'drawDeck',
    count: 1,
    ...extra,
  });
  const rows = [
    ...['p', 'p', 's', 'h', 'p'].map((t, i) => row(`M${i}`, 'mission', { missiontype: t })),
    ...Array.from({ length: 20 }, (_, i) => row(`P${i}`, 'personnel')),
    row('S0', 'ship'),
    row('S1', 'ship'),
    ...Array.from({ length: 6 }, (_, i) => row(`E${i}`, 'event')),
    ...Array.from({ length: 10 }, (_, i) => row(`K${i}`, 'equipment')),
    ...Array.from({ length: 10 }, (_, i) => row(`D${i}`, 'dilemma')),
  ];
  (deckFromTsv as jest.Mock).mockReturnValue(Object.fromEntries(rows.map((r) => [r.collectorsinfo, { count: 1, row: r }])));
  (extractDrawDeck as jest.Mock).mockImplementation((deck) =>
    Object.values(deck)
      .map((entry) => (entry as { row: { pile: string } }).row)
      .filter((r) => r.pile === 'drawDeck'),
  );
};
import { LEAN_IN_KEY, leanFitWidth, leanPlanetFitHeight, leanStackSlot } from '../../../app/decks/practice/useLeanCamera';
import {
  LEANED_PLACED_ON_STRIP_OVERLAP,
  PLACED_ON_STRIP_OVERHANG,
  leanedAwayTeamPileLayout,
  missionCardHeight,
  missionSpanLayout,
  placedOnStripLayout,
} from '../../../app/decks/practice/MissionRow';
import { leanedStackSizes } from '../../../app/decks/practice/tableScale';
import { BOARD_PERSPECTIVE, BOARD_TILT_DEG } from '../../../app/decks/practice/table3d';
import { answerTableConfirm } from '../../fixtures/tableConfirm';

const renderPage = async () => {
  let result: ReturnType<typeof render> | undefined;
  await act(async () => {
    result = render(<PracticeDrawPage />);
  });
  await act(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  });
  return result!;
};

// The camera at rest, as the lean setting writes it.
const REST_TRANSFORM = `perspective(${BOARD_PERSPECTIVE}px) translate3d(0px, 0px, 0px) rotateX(${BOARD_TILT_DEG}deg)`;

// Deals the choice fixture and moves two dilemmas from the dilemma pile into the stack, face up,
// before a remount, as attemptPhaseButton.test.tsx does.
const KEY = 'practiceGame:fixture=attempt-choose';
const dealWithStack = async () => {
  const first = await renderPage();
  first.unmount();
  const save = JSON.parse(localStorage.getItem(KEY)!);
  const moved = save.table.dilemmaPile.splice(0, 2);
  save.table.dilemmaStack = moved.map((c: object) => ({ ...c, face: 'up' }));
  localStorage.setItem(KEY, JSON.stringify(save));
  mockSearchParamsValue = new URLSearchParams('fixture=attempt-choose');
  await renderPage();
};

// Turns the choice fixture's attempt at Bilana System into an away team attempt at Moab IV, slot 0,
// a planet mission with the fixture's away team, before a remount.
const dealAwayTeamAttempt = async () => {
  const first = await renderPage();
  first.unmount();
  const save = JSON.parse(localStorage.getItem(KEY)!);
  save.table.attempt.missionIndex = 0;
  delete save.table.attempt.shipId;
  localStorage.setItem(KEY, JSON.stringify(save));
  mockSearchParamsValue = new URLSearchParams('fixture=attempt-choose');
  await renderPage();
  return save.table.missions[0].awayTeam.length as number;
};

describe('the attempt on the leaned table (#2247)', () => {
  let offsetParent: jest.SpyInstance;
  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
    (useDataFetching as jest.Mock).mockReturnValue({
      data: [{ collectorsinfo: '1U001', originalName: 'X', type: 'equipment', name: 'x', imagefile: 'x', pile: 'drawDeck', count: 1 }],
      loading: false,
    });
    (getSession as jest.Mock).mockResolvedValue(null);
    mockAttemptDeck();
    // jsdom lays nothing out and gives no offset parent; the parent stands in for it.
    offsetParent = jest.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (this: HTMLElement) {
      return this.parentElement;
    });
    // The attempt fixture: an attempt at Bilana System, slot 2, in the dilemma choice.
    mockSearchParamsValue = new URLSearchParams('fixture=attempt-choose&reset=1');
  });
  afterEach(() => offsetParent.mockRestore());

  it('keeps the flat attempt layout with the setting off', async () => {
    await renderPage();
    expect(screen.getByTestId('attempt-layout')).toBeInTheDocument();
    expect(screen.getByTestId('attempt-strip')).toBeInTheDocument();
    expect(screen.queryByTestId('tilted-board')).toBeNull();
    expect(screen.queryByTestId('lean-stack')).toBeNull();
  });

  it('leans in on the attempted mission, veils the others and lays the stack on the next slot', async () => {
    localStorage.setItem(LEAN_IN_KEY, 'true');
    localStorage.setItem(PILE_CAROUSEL_KEY, 'true');
    await dealWithStack();
    expect(screen.queryByTestId('attempt-layout')).toBeNull();
    const board = screen.getByTestId('tilted-board');
    expect(board.style.transform).toMatch(/translate3d/);
    expect(screen.getByTestId('attempt-strip')).toBeInTheDocument();
    expect(screen.queryByTestId('turn-score-column')).toBeNull();
    expect(screen.queryByTestId('lean-veil-2')).toBeNull();
    for (const i of [0, 1, 3, 4]) expect(screen.getByTestId(`lean-veil-${i}`)).toBeInTheDocument();
    expect(screen.getByTestId('mission-column-1')).toHaveAttribute('data-lean-veiled');
    expect(screen.getByTestId('mission-column-2')).not.toHaveAttribute('data-lean-veiled');
    // The stack lies in the plane, in the box of slot 3, and in the choice it is the face-up stack.
    const stack = screen.getByTestId('lean-stack');
    expect(board).toContainElement(stack);
    expect(stack.parentElement).toContainElement(screen.getByTestId('mission-column-3'));
    expect(stack.querySelector('[data-zone="dilemmaStack"]')).not.toBeNull();
    expect(screen.getByTestId('dilemma-stack-end-labels')).toBeInTheDocument();
    // No Back to attempt overlay while leaned.
    expect(screen.queryByTestId('attempt-back-to-attempt')).toBeNull();
  });

  it('draws the facing pile after Face dilemmas', async () => {
    localStorage.setItem(LEAN_IN_KEY, 'true');
    localStorage.setItem(PILE_CAROUSEL_KEY, 'true');
    await dealWithStack();
    await act(async () => {
      fireEvent.click(screen.getByTestId('attempt-face-dilemmas'));
    });
    expect(screen.queryByTestId('dilemma-stack-end-labels')).toBeNull();
    const zone = screen.getByTestId('lean-stack').querySelector('[data-zone="dilemmaStack"]');
    expect(zone).not.toBeNull();
    expect(zone).toHaveTextContent('2');
  });

  it('leans back with the eye button, and in again with Back to attempt', async () => {
    localStorage.setItem(LEAN_IN_KEY, 'true');
    localStorage.setItem(PILE_CAROUSEL_KEY, 'true');
    await renderPage();
    await act(async () => {
      fireEvent.click(screen.getByTestId('attempt-view-full-table'));
    });
    expect(screen.getByTestId('tilted-board').style.transform).toBe(REST_TRANSFORM);
    expect(screen.queryByTestId('attempt-strip')).toBeNull();
    expect(screen.queryByTestId('lean-stack')).toBeNull();
    expect(screen.queryByTestId('lean-veil-0')).toBeNull();
    expect(screen.getByTestId('turn-score-column')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByTestId('attempt-back-to-attempt'));
    });
    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    });
    expect(screen.getByTestId('attempt-strip')).toBeInTheDocument();
    expect(screen.getByTestId('tilted-board').style.transform).toMatch(/translate3d/);
  });

  it('leans back when the attempt is done', async () => {
    localStorage.setItem(LEAN_IN_KEY, 'true');
    localStorage.setItem(PILE_CAROUSEL_KEY, 'true');
    answerTableConfirm(true);
    await renderPage();
    await act(async () => {
      fireEvent.click(screen.getByTestId('attempt-done'));
    });
    expect(screen.queryByTestId('attempt-strip')).toBeNull();
    expect(screen.queryByTestId('lean-stack')).toBeNull();
    expect(screen.getByTestId('tilted-board').style.transform).toBe(REST_TRANSFORM);
  });
});

describe('the away team on the mission card of a leaned attempt (#2248)', () => {
  let offsetParent: jest.SpyInstance;
  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
    (useDataFetching as jest.Mock).mockReturnValue({
      data: [{ collectorsinfo: '1U001', originalName: 'X', type: 'equipment', name: 'x', imagefile: 'x', pile: 'drawDeck', count: 1 }],
      loading: false,
    });
    (getSession as jest.Mock).mockResolvedValue(null);
    mockAttemptDeck();
    offsetParent = jest.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (this: HTMLElement) {
      return this.parentElement;
    });
    mockSearchParamsValue = new URLSearchParams('fixture=attempt-choose&reset=1');
  });
  afterEach(() => offsetParent.mockRestore());

  it('lays the away team face down on the mission card, in place of its badge', async () => {
    localStorage.setItem(LEAN_IN_KEY, 'true');
    localStorage.setItem(PILE_CAROUSEL_KEY, 'true');
    const count = await dealAwayTeamAttempt();
    expect(count).toBeGreaterThan(0);
    const pile = screen.getByTestId('attempt-personnel-pile');
    expect(screen.getByTestId('mission-column-0')).toContainElement(pile);
    expect(pile).toHaveTextContent(String(count));
    expect(pile.querySelector('img')!.getAttribute('src')).toMatch(/cardback/);
    expect(screen.queryByTestId('mission-pile-awayTeam-0')).toBeNull();
    // Drawn after the strips and the span, so above them.
    const strips = screen.getByTestId('mission-strips-0');
    expect(strips.compareDocumentPosition(pile) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The bottom half reaches past the pile's bottom, half a card below the card, so a drop on the pile
    // is a drop on the mission card.
    const on = document.querySelector<HTMLElement>('[data-zone="mission-on-0"]')!;
    expect(-parseFloat(on.style.bottom)).toBeGreaterThan(parseFloat(pile.style.top));
  });

  it('opens the away team on a tap on the pile', async () => {
    localStorage.setItem(LEAN_IN_KEY, 'true');
    localStorage.setItem(PILE_CAROUSEL_KEY, 'true');
    await dealAwayTeamAttempt();
    expect(screen.queryByTestId('card-list-panel-awayTeam')).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByTestId('attempt-personnel-pile'));
    });
    expect(screen.getByTestId('card-list-panel-awayTeam')).toBeInTheDocument();
  });

  it('draws no pile on the card at a space attempt, and keeps the badge', async () => {
    localStorage.setItem(LEAN_IN_KEY, 'true');
    localStorage.setItem(PILE_CAROUSEL_KEY, 'true');
    await dealWithStack();
    expect(screen.queryByTestId('attempt-personnel-pile')).toBeNull();
  });

  it('draws no pile on the card with the setting off, only the flat choice pile', async () => {
    await dealAwayTeamAttempt();
    expect(screen.getByTestId('attempt-layout')).toContainElement(screen.getByTestId('attempt-personnel-pile'));
  });

  it('shows the badge again on the full table', async () => {
    localStorage.setItem(LEAN_IN_KEY, 'true');
    localStorage.setItem(PILE_CAROUSEL_KEY, 'true');
    await dealAwayTeamAttempt();
    await act(async () => {
      fireEvent.click(screen.getByTestId('attempt-view-full-table'));
    });
    expect(screen.queryByTestId('attempt-personnel-pile')).toBeNull();
    expect(screen.getByTestId('mission-pile-awayTeam-0')).toBeInTheDocument();
  });
});

describe('the leaned layout, pure (#2247)', () => {
  it('makes the away team pile as tall as the card, its top half way down, over the quadrant icon (#2248)', () => {
    for (const uncropped of [false, true]) {
      const pile = leanedAwayTeamPileLayout(1.17, uncropped);
      const cardHeight = missionCardHeight(1.17, uncropped);
      expect(pile.height).toBe(cardHeight);
      expect(pile.top).toBe(Math.round(cardHeight / 2));
      expect(pile.top + pile.height - cardHeight).toBe(pile.below);
    }
    // On the crop the pile covers the quadrant icon's centre and leaves the point box clear.
    const span = missionSpanLayout(1.17);
    const pile = leanedAwayTeamPileLayout(1.17, false);
    expect(pile.left).toBeLessThan(span.bandLeft);
    expect(pile.left).toBeGreaterThan(0);
    expect(pile.left + pile.width).toBeLessThan(span.width - span.bandLeft - span.chromeRadius);
  });

  it('fits the card and the pile below its middle at a planet (#2248)', () => {
    expect(leanPlanetFitHeight(64)).toBe(96);
  });

  it('lays the stack on the next slot, or on the left one for the last slot', () => {
    expect(leanStackSlot(0, 5)).toBe(1);
    expect(leanStackSlot(2, 5)).toBe(3);
    expect(leanStackSlot(4, 5)).toBe(3);
  });

  it('fits a width symmetric about the slot, so the stack slot shows on either side', () => {
    const slot = { x: 100, width: 72 };
    expect(leanFitWidth(slot, { x: 180, width: 72 })).toBe(2 * (180 + 72 - 136));
    expect(leanFitWidth(slot, { x: 20, width: 72 })).toBe(2 * (136 - 20));
  });

  it('moves the strips out so each overlaps the card by 10% of its width', () => {
    const flat = placedOnStripLayout(1.17);
    const leaned = placedOnStripLayout(1.17, true);
    expect(flat.overhang).toBe(PLACED_ON_STRIP_OVERHANG);
    expect(leaned.cardWidth).toBe(flat.cardWidth);
    expect(leaned.cardWidth - leaned.overhang).toBeCloseTo(leaned.cardWidth * LEANED_PLACED_ON_STRIP_OVERLAP, 0);
  });

  it('makes the stack as tall as the mission card', () => {
    expect(leanedStackSizes(1, false, 72).face.stackHeight).toBe(64);
    expect(leanedStackSizes(1, false, 72).choice.stackHeight).toBe(64);
    expect(leanedStackSizes(1, true, 100).face.stackHeight).toBe(leanedStackSizes(1, true, 100).choice.stackCardHeight);
  });
});
