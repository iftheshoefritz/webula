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
import PracticeDrawPage from '../../../app/decks/practice/PracticeTable';
import { drawOpeningHand } from '../../fixtures/drawOpeningHand';
import useDataFetching from '../../../hooks/useDataFetching';
import { deckFromTsv, extractDrawDeck, shuffleArray } from '../../../app/decks/deckBuilderUtils';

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

const mockEventCard = {
  collectorsinfo: '1U002',
  originalName: 'Distress Call',
  type: 'event',
  name: 'distress call',
  imagefile: 'distress_call',
  pile: 'drawDeck',
  count: 1,
};

const mockPersonnelCard = {
  collectorsinfo: '2C002',
  originalName: 'Data',
  type: 'personnel',
  name: 'data',
  imagefile: 'data',
  pile: 'drawDeck',
  count: 1,
};

const mockShipCard = {
  collectorsinfo: '1R900',
  originalName: 'U.S.S. Relativity',
  type: 'ship',
  name: 'u.s.s. relativity',
  imagefile: 'relativity',
  pile: 'drawDeck',
  count: 1,
};

const mockManyDeck = {
  [mockEventCard.collectorsinfo]: { count: 1, row: mockEventCard },
  [mockPersonnelCard.collectorsinfo]: { count: 1, row: mockPersonnelCard },
  [mockShipCard.collectorsinfo]: { count: 1, row: mockShipCard },
};

describe('Practice draw: dropping cards on the core and the brig (#603)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDraggableIds.length = 0;
    mockOnDragStart = null;
    mockOnDragEnd = null;
    mockOnDragCancel = null;
    mockSearchParamsValue = new URLSearchParams();
    localStorage.clear();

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

  it('shows an event dragged from the hand face up in the core', async () => {
    await setupOpenHand([mockEventCard]);
    const [draggedId] = mockDraggableIds;

    await act(async () => {
      mockOnDragStart!({ active: { id: draggedId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: draggedId }, over: { id: 'core' } });
    });

    const coreZone = document.body.querySelector('[data-zone="core"]');
    expect(coreZone).not.toBeNull();
    const card = screen.getByRole('button', { name: 'Distress Call' });
    expect(coreZone!.contains(card)).toBe(true);
  });

  it('shows a personnel card dragged from the hand face up in the brig', async () => {
    await setupOpenHand([mockPersonnelCard]);
    const [draggedId] = mockDraggableIds;

    await act(async () => {
      mockOnDragStart!({ active: { id: draggedId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: draggedId }, over: { id: 'brig' } });
    });

    const brigZone = document.body.querySelector('[data-zone="brig"]');
    expect(brigZone).not.toBeNull();
    const card = screen.getByRole('button', { name: 'Data' });
    expect(brigZone!.contains(card)).toBe(true);
  });

  it('shows a personnel card dragged from a crew row face up in the brig', async () => {
    await setupOpenHand([mockShipCard, mockPersonnelCard]);
    const [shipId, personnelId] = mockDraggableIds;

    // Place the ship on a mission's ship row.
    await act(async () => {
      mockOnDragStart!({ active: { id: shipId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: shipId }, over: { id: 'mission-under-0' } });
    });

    // Re-open the hand (drag start closed it) and board the personnel card as crew.
    // #740 keeps a hand open after a drag out of it, so this tap only runs when the
    // hand is closed — after a drag that emptied it, or a drag that started elsewhere.
    const closedHandButton = screen.queryByRole('button', { name: /^hand, 1 card, tap to open$/i });
    if (closedHandButton) {
      await act(async () => {
        fireEvent.click(closedHandButton);
      });
    }
    await act(async () => {
      mockOnDragStart!({ active: { id: personnelId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: personnelId }, over: { id: `crew-${shipId}` } });
    });

    // Drag the crew member off the ship and into the brig.
    await act(async () => {
      mockOnDragStart!({ active: { id: personnelId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: personnelId }, over: { id: 'brig' } });
    });

    const brigZone = document.body.querySelector('[data-zone="brig"]');
    expect(brigZone!.querySelector(`[data-card-id="${personnelId}"]`)).not.toBeNull();
  });

  it('removes a card from the brig when it is dragged to the discard pile', async () => {
    await setupOpenHand([mockPersonnelCard]);
    const [draggedId] = mockDraggableIds;

    // Drop into the brig first.
    await act(async () => {
      mockOnDragStart!({ active: { id: draggedId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: draggedId }, over: { id: 'brig' } });
    });
    const brigZone = document.body.querySelector('[data-zone="brig"]');
    expect(brigZone!.querySelector(`[data-card-id="${draggedId}"]`)).not.toBeNull();

    // Then drag it out to the discard pile.
    await act(async () => {
      mockOnDragStart!({ active: { id: draggedId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: draggedId }, over: { id: 'discard' } });
    });

    expect(document.body.querySelector('[data-zone="brig"] [data-card-id]')).toBeNull();
    expect(screen.getByAltText('Discard pile')).toBeInTheDocument();
  });

  it('opens a card list panel listing every card in the core when a card there is tapped (#640)', async () => {
    await setupOpenHand([mockEventCard, mockPersonnelCard]);
    const [firstId, secondId] = mockDraggableIds;

    await act(async () => {
      mockOnDragStart!({ active: { id: firstId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: firstId }, over: { id: 'core' } });
    });
    // #740 keeps a hand open after a drag out of it, so this tap only runs when the
    // hand is closed — after a drag that emptied it, or a drag that started elsewhere.
    const closedHandButton = screen.queryByRole('button', { name: /^hand, 1 card, tap to open$/i });
    if (closedHandButton) {
      await act(async () => {
        fireEvent.click(closedHandButton);
      });
    }
    await act(async () => {
      mockOnDragStart!({ active: { id: secondId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: secondId }, over: { id: 'core' } });
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Distress Call' }));
    });

    const panel = document.body.querySelector('[data-testid="card-list-panel-core"]');
    expect(panel).not.toBeNull();
    expect(panel!.querySelectorAll('[data-card-id]')).toHaveLength(2);
    expect(screen.queryByTestId('card-preview')).toBeNull();
  });

  it('selects a card tapped inside the core card list panel, and a second tap clears it (#764)', async () => {
    await setupOpenHand([mockEventCard]);
    const [draggedId] = mockDraggableIds;

    await act(async () => {
      mockOnDragStart!({ active: { id: draggedId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: draggedId }, over: { id: 'core' } });
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Distress Call' }));
    });

    const panel = document.body.querySelector('[data-testid="card-list-panel-core"]') as HTMLElement;
    const card = within(panel).getByRole('button', { name: 'Distress Call' });
    await act(async () => {
      fireEvent.click(card);
    });

    expect(within(panel).getByRole('button', { name: 'Deselect Distress Call' })).toHaveAttribute('aria-pressed', 'true');
    expect(card).toHaveClass('ring-2');
    expect(screen.queryByTestId('card-preview')).toBeNull();

    await act(async () => {
      fireEvent.click(card);
    });
    expect(within(panel).queryByRole('button', { name: 'Deselect Distress Call' })).toBeNull();
    expect(card).not.toHaveClass('ring-2');
  });

  it('closes the core card list panel when its backdrop is tapped (#640)', async () => {
    await setupOpenHand([mockEventCard]);
    const [draggedId] = mockDraggableIds;

    await act(async () => {
      mockOnDragStart!({ active: { id: draggedId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: draggedId }, over: { id: 'core' } });
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Distress Call' }));
    });
    expect(document.body.querySelector('[data-testid="card-list-panel-core"]')).not.toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Close core' }));
    });

    expect(document.body.querySelector('[data-testid="card-list-panel-core"]')).toBeNull();
  });

  it('moves a card dragged out of the core card list panel onto a mission pile, and closes the panel (#640)', async () => {
    await setupOpenHand([mockPersonnelCard]);
    const [draggedId] = mockDraggableIds;

    await act(async () => {
      mockOnDragStart!({ active: { id: draggedId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: draggedId }, over: { id: 'core' } });
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Data' }));
    });
    expect(document.body.querySelector('[data-testid="card-list-panel-core"]')).not.toBeNull();

    await act(async () => {
      mockOnDragStart!({ active: { id: draggedId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: draggedId }, over: { id: 'mission-on-0' } });
    });

    expect(document.body.querySelector('[data-testid="card-list-panel-core"]')).toBeNull();
    expect(screen.getByRole('button', { name: /^Away team, 1 card, tap to open$/i })).toBeInTheDocument();
  });

  it('keeps the core card list panel open, showing the remaining card, after a card dragged from it is dropped elsewhere (#675)', async () => {
    await setupOpenHand([mockEventCard, mockPersonnelCard]);
    const [firstId, secondId] = mockDraggableIds;

    await act(async () => {
      mockOnDragStart!({ active: { id: firstId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: firstId }, over: { id: 'core' } });
    });
    // #740 keeps a hand open after a drag out of it, so this tap only runs when the
    // hand is closed — after a drag that emptied it, or a drag that started elsewhere.
    const closedHandButton = screen.queryByRole('button', { name: /^hand, 1 card, tap to open$/i });
    if (closedHandButton) {
      await act(async () => {
        fireEvent.click(closedHandButton);
      });
    }
    await act(async () => {
      mockOnDragStart!({ active: { id: secondId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: secondId }, over: { id: 'core' } });
    });

    // Open the core panel: it lists both cards.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Distress Call' }));
    });
    let panel = document.body.querySelector('[data-testid="card-list-panel-core"]') as HTMLElement;
    expect(panel.querySelectorAll('[data-card-id]')).toHaveLength(2);

    // Drag one of the two cards out of the panel, onto the discard pile.
    await act(async () => {
      mockOnDragStart!({ active: { id: firstId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: firstId }, over: { id: 'discard' } });
    });

    // The panel is still open, now showing only the card that is still in the core.
    panel = document.body.querySelector('[data-testid="card-list-panel-core"]') as HTMLElement;
    expect(panel).not.toBeNull();
    expect(panel.querySelectorAll('[data-card-id]')).toHaveLength(1);
    expect(panel.querySelector(`[data-card-id="${secondId}"]`)).not.toBeNull();

    // Drag the last card out too: now the panel closes, since the core is empty.
    await act(async () => {
      mockOnDragStart!({ active: { id: secondId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: secondId }, over: { id: 'discard' } });
    });
    expect(document.body.querySelector('[data-testid="card-list-panel-core"]')).toBeNull();
  });

  it('keeps the core card list panel open after a drag out of it is cancelled (#675)', async () => {
    await setupOpenHand([mockEventCard, mockPersonnelCard]);
    const [firstId, secondId] = mockDraggableIds;

    await act(async () => {
      mockOnDragStart!({ active: { id: firstId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: firstId }, over: { id: 'core' } });
    });
    // #740 keeps a hand open after a drag out of it, so this tap only runs when the
    // hand is closed — after a drag that emptied it, or a drag that started elsewhere.
    const closedHandButton = screen.queryByRole('button', { name: /^hand, 1 card, tap to open$/i });
    if (closedHandButton) {
      await act(async () => {
        fireEvent.click(closedHandButton);
      });
    }
    await act(async () => {
      mockOnDragStart!({ active: { id: secondId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: secondId }, over: { id: 'core' } });
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Distress Call' }));
    });

    await act(async () => {
      mockOnDragStart!({ active: { id: firstId } });
    });
    await act(async () => {
      mockOnDragCancel!();
    });

    const panel = document.body.querySelector('[data-testid="card-list-panel-core"]');
    expect(panel).not.toBeNull();
    expect(panel!.querySelectorAll('[data-card-id]')).toHaveLength(2);
  });

  it('closes the core card list panel after a drag that did not start from it, even while the panel is open (#675)', async () => {
    await setupOpenHand([mockEventCard, mockPersonnelCard]);
    const [firstId, secondId] = mockDraggableIds;

    await act(async () => {
      mockOnDragStart!({ active: { id: firstId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: firstId }, over: { id: 'core' } });
    });
    // #740 keeps a hand open after a drag out of it, so this tap only runs when the
    // hand is closed — after a drag that emptied it, or a drag that started elsewhere.
    const closedHandButton = screen.queryByRole('button', { name: /^hand, 1 card, tap to open$/i });
    if (closedHandButton) {
      await act(async () => {
        fireEvent.click(closedHandButton);
      });
    }

    // Open the core panel (it lists the one card already there).
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Distress Call' }));
    });
    expect(document.body.querySelector('[data-testid="card-list-panel-core"]')).not.toBeNull();

    // Drag a different card, straight from the hand, to the brig — not from the core panel.
    await act(async () => {
      mockOnDragStart!({ active: { id: secondId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: secondId }, over: { id: 'brig' } });
    });

    expect(document.body.querySelector('[data-testid="card-list-panel-core"]')).toBeNull();
  });

  it('opens a card list panel for the brig when a card there is tapped, and closes it on backdrop tap (#640)', async () => {
    await setupOpenHand([mockPersonnelCard]);
    const [draggedId] = mockDraggableIds;

    await act(async () => {
      mockOnDragStart!({ active: { id: draggedId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: draggedId }, over: { id: 'brig' } });
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Data' }));
    });

    const panel = document.body.querySelector('[data-testid="card-list-panel-brig"]');
    expect(panel).not.toBeNull();
    expect(panel!.querySelectorAll('[data-card-id]')).toHaveLength(1);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Close brig' }));
    });

    expect(document.body.querySelector('[data-testid="card-list-panel-brig"]')).toBeNull();
  });

  // #635: the dashed outline helped the player see the drop target before a card was ever put there.
  // Once the zone held a card, it disappeared outside a drag. Since #1425 the outline shows at all
  // times, at the zone's share of the bottom row. These checks put a card in the zone first, then
  // start a second drag mid-flight (mockOnDragStart with no mockOnDragEnd, the zoneHighlight.test.tsx
  // pattern) to inspect the outline and size while that drag is still active.
  it("shows the core's outline and full box size while a second card is dragged, after a card already sits there", async () => {
    await setupOpenHand([mockEventCard, mockPersonnelCard]);
    const [firstId, secondId] = mockDraggableIds;

    await act(async () => {
      mockOnDragStart!({ active: { id: firstId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: firstId }, over: { id: 'core' } });
    });

    const coreZone = () => document.body.querySelector('[data-zone="core"]') as HTMLElement;
    expect(coreZone().className).toEqual(expect.stringContaining('outline-dashed'));
    const widthBeforeDrag = coreZone().style.width;

    // Re-open the hand (the first drag start closed it) and start dragging the second card.
    // #740 keeps a hand open after a drag out of it, so this tap only runs when the
    // hand is closed — after a drag that emptied it, or a drag that started elsewhere.
    const closedHandButton = screen.queryByRole('button', { name: /^hand, 1 card, tap to open$/i });
    if (closedHandButton) {
      await act(async () => {
        fireEvent.click(closedHandButton);
      });
    }
    await act(async () => {
      mockOnDragStart!({ active: { id: secondId } });
    });

    expect(coreZone().className).toEqual(expect.stringContaining('outline-dashed'));
    expect(coreZone().style.width).toBe(widthBeforeDrag);
    // jsdom has no layout, so the core takes its unmeasured width (#1425), one card and a little more.
    expect(coreZone().style.width).toBe('110px');
    expect(coreZone().style.height).toBe('80px');
  });

  it("shows the brig's outline and full box size while a second card is dragged, after a card already sits there", async () => {
    await setupOpenHand([mockPersonnelCard, mockEventCard]);
    const [firstId, secondId] = mockDraggableIds;

    await act(async () => {
      mockOnDragStart!({ active: { id: firstId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: firstId }, over: { id: 'brig' } });
    });

    const brigZone = () => document.body.querySelector('[data-zone="brig"]') as HTMLElement;
    expect(brigZone().className).toEqual(expect.stringContaining('outline-dashed'));
    const widthBeforeDrag = brigZone().style.width;

    // Re-open the hand (the first drag start closed it) and start dragging the second card.
    // #740 keeps a hand open after a drag out of it, so this tap only runs when the
    // hand is closed — after a drag that emptied it, or a drag that started elsewhere.
    const closedHandButton = screen.queryByRole('button', { name: /^hand, 1 card, tap to open$/i });
    if (closedHandButton) {
      await act(async () => {
        fireEvent.click(closedHandButton);
      });
    }
    await act(async () => {
      mockOnDragStart!({ active: { id: secondId } });
    });

    expect(brigZone().className).toEqual(expect.stringContaining('outline-dashed'));
    expect(brigZone().style.width).toBe(widthBeforeDrag);
    expect(brigZone().style.width).toBe('90px');
    expect(brigZone().style.height).toBe('80px');
  });

  // #1029: the core and the brig grow to make room for each new card, into the free space of the
  // bottom row. jsdom has no layout, so the test gives the shared box a measured width.
  it('grows the core with each card up to the 4th, and the brig with its cards, into the free space (#1029)', async () => {
    const clientWidth = jest.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.dataset.testid === 'flat-rows' ? 600 : 0;
    });
    const mockEventCards = [1, 2, 3, 4].map((n) => ({
      collectorsinfo: `1U10${n}`,
      originalName: `Event ${n}`,
      type: 'event',
      name: `event ${n}`,
      imagefile: `event${n}`,
      pile: 'drawDeck',
      count: 1,
    }));

    await setupOpenHand(mockEventCards);
    // Capture each card's stable instance id right after the hand first renders, before any
    // further renders can push duplicate entries onto the mocked useDraggable id list.
    const cardIds = Array.from(new Set(mockDraggableIds));

    const coreZone = () => document.body.querySelector('[data-zone="core"]') as HTMLElement;
    const brigZone = () => document.body.querySelector('[data-zone="brig"]') as HTMLElement;
    const emptyBrigWidth = brigZone().style.width;
    const coreWidths: number[] = [];

    for (let i = 0; i < cardIds.length; i++) {
      // Each drag start closes the hand (except the first, which setupOpenHand already opened),
      // so it must be reopened before the next drag.
      if (i > 0) {
        const remaining = cardIds.length - i;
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
      await act(async () => {
        mockOnDragStart!({ active: { id: cardIds[i] } });
      });
      await act(async () => {
        mockOnDragEnd!({ active: { id: cardIds[i] }, over: { id: 'core' } });
      });

      coreWidths.push(parseFloat(coreZone().style.width));
      // #1425: the two zones and the 8px gap fill the shared box.
      expect(parseFloat(coreZone().style.width) + 8 + parseFloat(brigZone().style.width)).toBe(600);
    }
    // The core takes more of the box with each card, at least as wide as its 90px art crops
    // (#1234), 92px apart, with no overlap, and no cap at three cards.
    expect(coreWidths.every((width, i) => i === 0 || width > coreWidths[i - 1])).toBe(true);
    coreWidths.forEach((width, i) => expect(width).toBeGreaterThanOrEqual(90 + 92 * i));

    // The brig, unaffected by #676, holds cards the same way: drag two of the same cards back out
    // of the core and into the brig instead.
    for (let i = 0; i < 2; i++) {
      await act(async () => {
        mockOnDragStart!({ active: { id: cardIds[i] } });
      });
      await act(async () => {
        mockOnDragEnd!({ active: { id: cardIds[i] }, over: { id: 'brig' } });
      });
    }
    // 2 cards in each zone: an even split again, wide enough for 2 cards side by side.
    expect(brigZone().style.width).toBe(emptyBrigWidth);
    expect(parseFloat(brigZone().style.width)).toBeGreaterThanOrEqual(182);
    expect(parseFloat(coreZone().style.width) + 8 + parseFloat(brigZone().style.width)).toBe(600);
    clientWidth.mockRestore();
  });
});
