// Mock next/navigation hooks (required for App Router hooks in Jest/jsdom)
let mockSearchParamsValue = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: () => mockSearchParamsValue,
}));

// Mock useDataFetching hook
jest.mock('../../../hooks/useDataFetching', () => ({
  __esModule: true,
  default: jest.fn(),
}));

// Mock deckBuilderUtils to spy on deckFromTsv and extractDrawDeck
jest.mock('../../../app/decks/deckBuilderUtils', () => ({
  ...jest.requireActual('../../../app/decks/deckBuilderUtils'),
  deckFromTsv: jest.fn(),
  extractDrawDeck: jest.fn(),
  shuffleArray: jest.fn((arr) => arr),
}));

// Mock react-icons to avoid jsdom noise
jest.mock('react-icons/fa', () => ({
  FaRedo: () => null,
  FaLayerGroup: () => null,
  FaMobileAlt: () => null,
  FaForward: () => null,
}));

// Mock next/link
jest.mock('next/link', () => {
  return function MockLink({ children, href }: { children: React.ReactNode; href: string }) {
    return <a href={href}>{children}</a>;
  };
});

// See discardDrop.test.tsx: mocks just enough of dnd-kit to drive `onDragStart`/`onDragEnd`
// directly and to capture the ids each draggable table card registers, since jsdom has no real
// pointer geometry for dnd-kit to detect drop targets with.
const mockDraggableIds: string[] = [];
let mockOnDragStart: ((event: { active: { id: string } }) => void) | null = null;
let mockOnDragEnd: ((event: { active: { id: string }; over: { id: string } | null }) => void) | null = null;
let mockOnDragCancel: (() => void) | null = null;
jest.mock('@dnd-kit/core', () => {
  const actual = jest.requireActual('@dnd-kit/core');
  return {
    ...actual,
    DndContext: ({ children, onDragStart, onDragEnd, onDragCancel }: any) => {
      mockOnDragStart = onDragStart;
      mockOnDragEnd = onDragEnd;
      mockOnDragCancel = onDragCancel;
      return children;
    },
    DragOverlay: ({ children }: any) => <div data-testid="drag-overlay">{children}</div>,
    useDraggable: ({ id }: { id: string }) => {
      mockDraggableIds.push(id);
      return { attributes: {}, listeners: {}, setNodeRef: () => {}, transform: null, isDragging: false };
    },
    useDroppable: () => ({ setNodeRef: () => {}, isOver: false }),
  };
});

import React from 'react';
import { render, screen, within, act, fireEvent } from '@testing-library/react';
import PracticeDrawPage, { PILE_CAROUSEL_KEY } from '../../../app/decks/practice/PracticeTable';
import { drawOpeningHand } from '../../fixtures/drawOpeningHand';
import useDataFetching from '../../../hooks/useDataFetching';
import { deckFromTsv, extractDrawDeck, shuffleArray } from '../../../app/decks/deckBuilderUtils';

// #1015: an unselected panel card shows no checkbox, so a test selects it with a tap on the card
// itself, the one inside the open card list panel rather than its copy on the table.
const panelCard = (name: string) => {
  const card = screen.getAllByRole('button', { name }).find((button) => button.closest('[data-testid^="card-list-panel-"]'));
  if (!card) throw new Error(`No card named ${name} in an open card list panel`);
  return card;
};

const mockCardData = [
  {
    collectorsinfo: '1U001',
    originalName: 'Tricorder',
    type: 'equipment',
    name: 'tricorder',
    imagefile: 'tricorder',
    pile: 'drawDeck',
    count: 1,
  },
];

const makePersonnel = (n: number) => ({
  collectorsinfo: `2C10${n}`,
  originalName: `Personnel ${n}`,
  type: 'personnel',
  name: `personnel ${n}`,
  imagefile: `personnel_${n}`,
  pile: 'drawDeck',
  count: 1,
});

const mockPersonnelCards = [1, 2, 3, 4].map(makePersonnel);

const mockManyDeck = Object.fromEntries(mockPersonnelCards.map((c) => [c.collectorsinfo, { count: 1, row: c }]));

describe('Practice draw: selecting more than one card in a card list panel and dragging them together (#677)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDraggableIds.length = 0;
    mockOnDragStart = null;
    mockOnDragEnd = null;
    mockOnDragCancel = null;
    mockSearchParamsValue = new URLSearchParams();
    localStorage.clear();
    // These tests check the grid panels of the crews, the away teams and the choices (#2061).
    localStorage.setItem(PILE_CAROUSEL_KEY, 'false');

    (deckFromTsv as jest.Mock).mockReturnValue({});
    (shuffleArray as jest.Mock).mockImplementation((arr) => arr);
    (useDataFetching as jest.Mock).mockReturnValue({ data: [], loading: false });

    Object.defineProperty(screen, 'orientation', {
      value: { lock: jest.fn().mockResolvedValue(undefined), unlock: jest.fn() },
      writable: true,
      configurable: true,
    });

    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: jest.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: jest.fn(),
        removeListener: jest.fn(),
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
        dispatchEvent: jest.fn(),
      })),
    });
  });

  // Renders the page with the given deck and opens the hand, so its cards are draggable.
  const setupOpenHand = async (cards: any[]) => {
    localStorage.setItem('currentDeck', JSON.stringify(mockManyDeck));
    (useDataFetching as jest.Mock).mockReturnValue({ data: mockCardData, loading: false });
    (extractDrawDeck as jest.Mock).mockReturnValue(cards);

    await act(async () => {
      render(<PracticeDrawPage />);
    });
    await drawOpeningHand();
    mockDraggableIds.length = 0;

    // #740 keeps a hand open after a drag out of it, so this tap only runs when the
    // hand is closed — after a drag that emptied it, or a drag that started elsewhere.
    const closedHandButton = screen.queryByRole('button', { name: /^hand, \d+ cards?, tap to open$/i });
    if (closedHandButton) {
      await act(async () => {
        fireEvent.click(closedHandButton);
      });
    }
  };

  // Reads a rendered card's own instance id straight off its `data-card-id` attribute, found by
  // its (distinct, in these tests) name, rather than relying on `mockDraggableIds`' push order,
  // which shifts across re-renders. The panel stays mounted over the flat zone it opened from (see
  // CardListPanel.tsx's header comment), so once a panel is open, the same card name matches both its
  // panel button and its (hidden but still present) flat-row button; scope the query to the panel.
  const cardIdFor = (name: string): string => {
    const panel = document.body.querySelector('[data-testid^="card-list-panel-"]');
    const scope = panel ? within(panel as HTMLElement) : screen;
    return scope.getByRole('button', { name }).getAttribute('data-card-id')!;
  };

  // Drags every named card, one at a time, from the open hand into the core, reopening the hand
  // between drags — a drag start always closes it (see coreBrigDrop.test.tsx).
  const dealIntoCore = async (names: string[]) => {
    for (let i = 0; i < names.length; i++) {
      if (i > 0) {
        const remaining = names.length - i;
        // #740 keeps a hand open after a drag out of it, so this tap only runs when the
        // hand is closed.
        const closedHandButton = screen.queryByRole('button', {
          name: new RegExp(`^hand, ${remaining} cards?, tap to open$`, 'i'),
        });
        if (closedHandButton) {
          await act(async () => {
            fireEvent.click(closedHandButton);
          });
        }
      }
      const id = cardIdFor(names[i]);
      await act(async () => {
        mockOnDragStart!({ active: { id } });
      });
      await act(async () => {
        mockOnDragEnd!({ active: { id }, over: { id: 'core' } });
      });
    }
  };

  const openCorePanel = async (nameOfCardInCore: string) => {
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: nameOfCardInCore }));
    });
  };

  const selectCard = async (name: string) => {
    await act(async () => {
      fireEvent.click(panelCard(name));
    });
  };

  it('shows the checkbox of a card only while the card is selected, and a tap on it deselects (#1015)', async () => {
    await setupOpenHand(mockPersonnelCards.slice(0, 2));
    await dealIntoCore(['Personnel 1', 'Personnel 2']);
    await openCorePanel('Personnel 1');

    // No card of the panel shows a checkbox while nothing is selected.
    expect(screen.queryByRole('button', { name: /^(Select|Deselect) personnel/ })).toBeNull();

    await selectCard('Personnel 1');

    expect(screen.getByRole('button', { name: 'Deselect Personnel 1' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: /^(Select|Deselect) Personnel 2$/ })).toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Deselect Personnel 1' }));
    });

    expect(screen.queryByRole('button', { name: /^(Select|Deselect) personnel/ })).toBeNull();
  });

  it('drags every selected card together, leaving the rest of the pile behind', async () => {
    await setupOpenHand(mockPersonnelCards);
    await dealIntoCore(['Personnel 1', 'Personnel 2', 'Personnel 3', 'Personnel 4']);
    await openCorePanel('Personnel 1');

    await selectCard('Personnel 1');
    await selectCard('Personnel 2');
    await selectCard('Personnel 3');

    // Drag one of the three selected cards — the other two go along with it.
    const draggedId = cardIdFor('Personnel 2');
    await act(async () => {
      mockOnDragStart!({ active: { id: draggedId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: draggedId }, over: { id: 'discard' } });
    });

    const coreZone = document.body.querySelector('[data-zone="core"]') as HTMLElement;
    expect(coreZone.querySelectorAll('[data-card-id]')).toHaveLength(1);
    expect(within(coreZone).getByRole('button', { name: 'Personnel 4' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('practiceGame')!).table.discard).toHaveLength(3);
  });

  it('drags only the touched card when it is not part of the selection', async () => {
    await setupOpenHand(mockPersonnelCards.slice(0, 3));
    await dealIntoCore(['Personnel 1', 'Personnel 2', 'Personnel 3']);
    await openCorePanel('Personnel 1');

    await selectCard('Personnel 1');
    await selectCard('Personnel 2');

    // Personnel 3 is not selected: dragging it moves only itself.
    const draggedId = cardIdFor('Personnel 3');
    await act(async () => {
      mockOnDragStart!({ active: { id: draggedId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: draggedId }, over: { id: 'discard' } });
    });

    const coreZone = document.body.querySelector('[data-zone="core"]') as HTMLElement;
    expect(coreZone.querySelectorAll('[data-card-id]')).toHaveLength(2);
    expect(within(coreZone).getByRole('button', { name: 'Personnel 1' })).toBeInTheDocument();
    expect(within(coreZone).getByRole('button', { name: 'Personnel 2' })).toBeInTheDocument();
  });

  it('shows the number of cards carried in the drag overlay for a multi-card drag', async () => {
    await setupOpenHand(mockPersonnelCards.slice(0, 3));
    await dealIntoCore(['Personnel 1', 'Personnel 2', 'Personnel 3']);
    await openCorePanel('Personnel 1');

    await selectCard('Personnel 1');
    await selectCard('Personnel 2');

    const draggedId = cardIdFor('Personnel 1');
    await act(async () => {
      mockOnDragStart!({ active: { id: draggedId } });
    });

    expect(screen.getByTestId('drag-overlay')).toHaveTextContent('2');
  });

  it('does not show a card count in the drag overlay for a single-card drag', async () => {
    await setupOpenHand(mockPersonnelCards.slice(0, 2));
    await dealIntoCore(['Personnel 1', 'Personnel 2']);
    await openCorePanel('Personnel 1');

    const draggedId = cardIdFor('Personnel 1');
    await act(async () => {
      mockOnDragStart!({ active: { id: draggedId } });
    });

    const overlay = screen.getByTestId('drag-overlay');
    expect(overlay.textContent).toBe('');
  });

  it('keeps the selected cards in their panel order when they land in a mission pile', async () => {
    await setupOpenHand(mockPersonnelCards.slice(0, 3));
    await dealIntoCore(['Personnel 1', 'Personnel 2', 'Personnel 3']);
    await openCorePanel('Personnel 1');

    await selectCard('Personnel 2');
    await selectCard('Personnel 3');
    const id2 = cardIdFor('Personnel 2');
    const id3 = cardIdFor('Personnel 3');

    await act(async () => {
      mockOnDragStart!({ active: { id: id2 } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: id2 }, over: { id: 'mission-under-0' } });
    });

    const personnelBadge = screen.getByRole('button', { name: /Away team, 2 cards, tap to open/i });
    await act(async () => {
      fireEvent.click(personnelBadge);
    });

    const panel = document.body.querySelector('[data-testid="card-list-panel-awayTeam"]') as HTMLElement;
    const ids = Array.from(panel.querySelectorAll('[data-card-id]')).map((el) => el.getAttribute('data-card-id'));
    expect(ids).toEqual([id2, id3]);
  });

  it('clears the selection when the panel is closed', async () => {
    await setupOpenHand(mockPersonnelCards.slice(0, 2));
    await dealIntoCore(['Personnel 1', 'Personnel 2']);
    await openCorePanel('Personnel 1');
    await selectCard('Personnel 1');
    expect(screen.getByRole('button', { name: 'Deselect Personnel 1' })).toHaveAttribute('aria-pressed', 'true');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Close core' }));
    });
    await openCorePanel('Personnel 1');

    expect(screen.queryByRole('button', { name: 'Deselect Personnel 1' })).toBeNull();
  });

  it('clears a card out of the selection once it moves away, even while the panel stays open (#675)', async () => {
    await setupOpenHand(mockPersonnelCards.slice(0, 2));
    await dealIntoCore(['Personnel 1', 'Personnel 2']);
    await openCorePanel('Personnel 1');
    await selectCard('Personnel 1');

    const draggedId = cardIdFor('Personnel 1');
    await act(async () => {
      mockOnDragStart!({ active: { id: draggedId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: draggedId }, over: { id: 'mission-under-0' } });
    });

    // The core panel stays open (#675: the core still holds "Personnel 2"). Re-selecting the
    // card that stayed behind should start from unselected, not carry over stale state from the
    // card that already left.
    const panel = document.body.querySelector('[data-testid="card-list-panel-core"]') as HTMLElement;
    expect(panel).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Deselect Personnel 2' })).toBeNull();
  });
});
