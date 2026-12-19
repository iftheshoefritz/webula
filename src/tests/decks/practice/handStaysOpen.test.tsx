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
// directly, since jsdom has no real pointer geometry for dnd-kit to detect drop targets with.
const mockDraggableIds: string[] = [];
let mockOnDragStart: ((event: { active: { id: string } }) => void) | null = null;
let mockOnDragEnd: ((event: { active: { id: string }; over: { id: string } | null }) => void) | null = null;
jest.mock('@dnd-kit/core', () => {
  const actual = jest.requireActual('@dnd-kit/core');
  return {
    ...actual,
    DndContext: ({ children, onDragStart, onDragEnd, onDragCancel }: any) => {
      mockOnDragStart = onDragStart;
      mockOnDragEnd = onDragEnd;
      void onDragCancel;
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
import { render, screen, act, fireEvent } from '@testing-library/react';
import PracticeDrawPage from '../../../app/decks/practice/PracticeTable';
import { dilemmaHandIds, drawChoiceDilemma, enterDilemmaChoice, mockAttemptMission } from '../../fixtures/enterAttempt';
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

const makePersonnel = (n: number) => ({
  collectorsinfo: `2C10${n}`,
  originalName: `Personnel ${n}`,
  type: 'personnel',
  name: `personnel ${n}`,
  imagefile: `personnel_${n}`,
  pile: 'drawDeck',
  count: 1,
});

const mockPersonnelCards = [1, 2, 3].map(makePersonnel);

const mockEventCard = {
  collectorsinfo: '1U002',
  originalName: 'Distress Call',
  type: 'event',
  name: 'distress call',
  imagefile: 'distress_call',
  pile: 'drawDeck',
  count: 1,
};

const mockDilemmaCard = {
  collectorsinfo: '1R100',
  originalName: 'Cardassian Trap',
  type: 'dilemma',
  name: 'cardassian trap',
  imagefile: 'cardassian_trap',
  pile: 'dilemmaPile',
  count: 2,
};

// Issue #740: the open hand (and the open dilemma hand) used to close as soon as a drag started
// from it (`handleDragStart`), and nothing ever reopened it — unlike the four card list panels, which
// #675 already taught to stay open after a drag out of them, if they still hold a card.
describe('Practice draw: the open hand stays open after a drag out of it (#740)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDraggableIds.length = 0;
    mockOnDragStart = null;
    mockOnDragEnd = null;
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

  it('stays open, showing the remaining cards, after one of three cards is dragged to the core', async () => {
    const deck = Object.fromEntries(mockPersonnelCards.map((c) => [c.collectorsinfo, { count: 1, row: c }]));
    localStorage.setItem('currentDeck', JSON.stringify(deck));
    (useDataFetching as jest.Mock).mockReturnValue({ data: mockCardData, loading: false });
    (extractDrawDeck as jest.Mock).mockReturnValue(mockPersonnelCards);

    await act(async () => {
      render(<PracticeDrawPage />);
    });
    await drawOpeningHand();
    mockDraggableIds.length = 0;

    // #740 keeps a hand open after a drag out of it, so this tap only runs when the
    // hand is closed.
    const closedHand = screen.queryByRole('button', { name: /^hand, 3 cards, tap to open$/i });
    if (closedHand) {
      await act(async () => {
        fireEvent.click(closedHand);
      });
    }
    const [firstId] = mockDraggableIds;

    await act(async () => {
      mockOnDragStart!({ active: { id: firstId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: firstId }, over: { id: 'core' } });
    });

    // The hand is still open — its backdrop close button is present — and shows the two cards
    // still in it.
    expect(screen.getByRole('button', { name: /^close hand$/i })).toBeInTheDocument();
    const fan = document.body.querySelector('[data-zone="hand"]') as HTMLElement;
    expect(fan).not.toBeNull();
    expect(fan.querySelectorAll('[data-card-id]')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Personnel 2' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Personnel 3' })).toBeInTheDocument();
  });

  it('closes once the last card is dragged out of a hand that held only one', async () => {
    const deck = { [mockPersonnelCards[0].collectorsinfo]: { count: 1, row: mockPersonnelCards[0] } };
    localStorage.setItem('currentDeck', JSON.stringify(deck));
    (useDataFetching as jest.Mock).mockReturnValue({ data: mockCardData, loading: false });
    (extractDrawDeck as jest.Mock).mockReturnValue([mockPersonnelCards[0]]);

    await act(async () => {
      render(<PracticeDrawPage />);
    });
    await drawOpeningHand();
    mockDraggableIds.length = 0;

    // #740 keeps a hand open after a drag out of it, so this tap only runs when the
    // hand is closed.
    const closedHand2 = screen.queryByRole('button', { name: /^hand, 1 card, tap to open$/i });
    if (closedHand2) {
      await act(async () => {
        fireEvent.click(closedHand2);
      });
    }
    const [firstId] = mockDraggableIds;

    await act(async () => {
      mockOnDragStart!({ active: { id: firstId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: firstId }, over: { id: 'core' } });
    });

    expect(screen.queryByRole('button', { name: /^close hand$/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^hand, 0 cards, tap to open$/i })).toBeInTheDocument();
  });

  it('stays open, showing the remaining dilemma, after one of two dilemmas is dragged onto a mission', async () => {
    // The dilemma hand shows only in the dilemma choice of an attempt (#1223), which needs a mission.
    const deck = {
      [mockDilemmaCard.collectorsinfo]: { count: 2, row: mockDilemmaCard },
      [mockAttemptMission.collectorsinfo]: { count: 1, row: mockAttemptMission },
    };
    localStorage.setItem('currentDeck', JSON.stringify(deck));
    (useDataFetching as jest.Mock).mockReturnValue({ data: mockCardData, loading: false });
    (extractDrawDeck as jest.Mock).mockReturnValue([]);

    await act(async () => {
      render(<PracticeDrawPage />);
    });
    await enterDilemmaChoice(<PracticeDrawPage />);

    await drawChoiceDilemma();
    await drawChoiceDilemma();

    // #740 keeps a hand open after a drag out of it, so this tap only runs when the
    // hand is closed.
    const closedHand3 = screen.queryByRole('button', { name: /^dilemma hand, 2 cards, tap to open$/i });
    if (closedHand3) {
      await act(async () => {
        fireEvent.click(closedHand3);
      });
    }
    const [firstId] = dilemmaHandIds();

    await act(async () => {
      mockOnDragStart!({ active: { id: firstId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: firstId }, over: { id: 'mission-under-0' } });
    });

    expect(screen.getByRole('button', { name: /^close dilemma hand$/i })).toBeInTheDocument();
    const fan = document.body.querySelector('[data-zone="dilemmaHand"]') as HTMLElement;
    expect(fan).not.toBeNull();
    expect(fan.querySelectorAll('[data-card-id]')).toHaveLength(1);
  });

  it('opens the dilemma hand as an arc, the same as the hand (#1150)', async () => {
    // The dilemma hand shows only in the dilemma choice of an attempt (#1223), which needs a mission.
    const deck = {
      [mockDilemmaCard.collectorsinfo]: { count: 2, row: mockDilemmaCard },
      [mockAttemptMission.collectorsinfo]: { count: 1, row: mockAttemptMission },
    };
    localStorage.setItem('currentDeck', JSON.stringify(deck));
    (useDataFetching as jest.Mock).mockReturnValue({ data: mockCardData, loading: false });
    (extractDrawDeck as jest.Mock).mockReturnValue([]);

    await act(async () => {
      render(<PracticeDrawPage />);
    });
    await enterDilemmaChoice(<PracticeDrawPage />);

    await drawChoiceDilemma();
    await drawChoiceDilemma();
    // Draw dilemma opened the dilemma hand (#1191); close it, so a tap opens it again.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Close dilemma hand' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^dilemma hand, 2 cards, tap to open$/i }));
    });

    const arc = screen.getByTestId('dilemmaHand-arc');
    expect(arc).toHaveAttribute('data-zone', 'dilemmaHand');
    expect(arc).toHaveAttribute('data-hand-arc', 'true');
    expect(arc.querySelectorAll('[data-card-id]')).toHaveLength(2);
  });

  it('closes if a drag starts from an open card list panel while the hand is open, unchanged from before #740', async () => {
    const deck = {
      [mockPersonnelCards[0].collectorsinfo]: { count: 1, row: mockPersonnelCards[0] },
      [mockEventCard.collectorsinfo]: { count: 1, row: mockEventCard },
    };
    localStorage.setItem('currentDeck', JSON.stringify(deck));
    (useDataFetching as jest.Mock).mockReturnValue({ data: mockCardData, loading: false });
    (extractDrawDeck as jest.Mock).mockReturnValue([mockPersonnelCards[0], mockEventCard]);

    await act(async () => {
      render(<PracticeDrawPage />);
    });
    await drawOpeningHand();
    mockDraggableIds.length = 0;

    // Open the hand and drag the event card to the core (a drag from the hand closes it).
    // #740 keeps a hand open after a drag out of it, so this tap only runs when the
    // hand is closed.
    const closedHand4 = screen.queryByRole('button', { name: /^hand, 2 cards, tap to open$/i });
    if (closedHand4) {
      await act(async () => {
        fireEvent.click(closedHand4);
      });
    }
    const [, eventId] = mockDraggableIds;
    await act(async () => {
      mockOnDragStart!({ active: { id: eventId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: eventId }, over: { id: 'core' } });
    });

    // Reopen the hand — it still holds the personnel card.
    // #740 keeps a hand open after a drag out of it, so this tap only runs when the
    // hand is closed.
    const closedHand5 = screen.queryByRole('button', { name: /^hand, 1 card, tap to open$/i });
    if (closedHand5) {
      await act(async () => {
        fireEvent.click(closedHand5);
      });
    }
    expect(screen.getByRole('button', { name: /^close hand$/i })).toBeInTheDocument();

    // Open the core's own card list panel, and drag out of it — this drag starts from the panel, not
    // from the hand, even though the hand is still open.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Distress Call' }));
    });
    expect(document.body.querySelector('[data-testid="card-list-panel-core"]')).not.toBeNull();

    await act(async () => {
      mockOnDragStart!({ active: { id: eventId } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: eventId }, over: null });
    });

    expect(screen.queryByRole('button', { name: /^close hand$/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^hand, 1 card, tap to open$/i })).toBeInTheDocument();
  });
});
