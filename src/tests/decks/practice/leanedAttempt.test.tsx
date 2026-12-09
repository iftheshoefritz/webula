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
import PracticeDrawPage from '../../../app/decks/practice/PracticeTable';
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
import { LEAN_IN_KEY, leanFitWidth, leanStackSlot } from '../../../app/decks/practice/useLeanCamera';
import { LEANED_PLACED_ON_STRIP_OVERLAP, PLACED_ON_STRIP_OVERHANG, placedOnStripLayout } from '../../../app/decks/practice/MissionRow';
import { leanedStackSizes } from '../../../app/decks/practice/tableScale';
import { BOARD_PERSPECTIVE, BOARD_TILT_DEG } from '../../../app/decks/practice/table3d';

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
    await dealWithStack();
    await act(async () => {
      fireEvent.click(screen.getByTestId('attempt-face-dilemmas'));
    });
    expect(screen.queryByTestId('dilemma-stack-end-labels')).toBeNull();
    const zone = screen.getByTestId('lean-stack').querySelector('[data-zone="dilemmaStack"]');
    expect(zone).not.toBeNull();
    expect(zone).toHaveTextContent('2');
  });

  it('leans back with View full table, and in again with Back to attempt', async () => {
    localStorage.setItem(LEAN_IN_KEY, 'true');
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
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    await renderPage();
    await act(async () => {
      fireEvent.click(screen.getByTestId('attempt-done'));
    });
    expect(screen.queryByTestId('attempt-strip')).toBeNull();
    expect(screen.queryByTestId('lean-stack')).toBeNull();
    expect(screen.getByTestId('tilted-board').style.transform).toBe(REST_TRANSFORM);
  });
});

describe('the leaned layout, pure (#2247)', () => {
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
