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

// See dilemmaStackDrop.test.tsx: mocks just enough of dnd-kit to drive `onDragStart`/
// `onDragEnd` directly, since jsdom has no real pointer geometry for dnd-kit to detect drop
// targets with.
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
import { render, screen, act, fireEvent, within } from '@testing-library/react';
import PracticeDrawPage, { PILE_CAROUSEL_KEY } from '../../../app/decks/practice/PracticeTable';
import { drawOpeningHand } from '../../fixtures/drawOpeningHand';
import useDataFetching from '../../../hooks/useDataFetching';
import { extractDrawDeck } from '../../../app/decks/deckBuilderUtils';

// #1015: an unselected panel card shows no checkbox, so a test selects it with a tap on the card
// itself, the one inside the open card list panel rather than its copy on the table.
const panelCard = (name: string) => {
  const card = screen.getAllByRole('button', { name }).find((button) => button.closest('[data-testid^="card-list-panel-"]'));
  if (!card) throw new Error(`No card named ${name} in an open card list panel`);
  return card;
};

const makePersonnel = (n: number) => ({
  collectorsinfo: `2C10${n}`,
  originalName: `Personnel ${n}`,
  type: 'personnel',
  name: `personnel ${n}`,
  imagefile: `personnel_${n}`,
  pile: 'drawDeck',
  count: 1,
});

const mockPersonnelCards = [1, 2].map(makePersonnel);

// jsdom lays nothing out: give every element a size, so the carousel has room for its cards.
const clientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
const clientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1280 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 600 });
});
afterAll(() => {
  if (clientWidth) Object.defineProperty(HTMLElement.prototype, 'clientWidth', clientWidth);
  if (clientHeight) Object.defineProperty(HTMLElement.prototype, 'clientHeight', clientHeight);
});

// #787: a "Discard" button beside "Stop" and "Flip" moves every selected card of a card list panel to
// the discard pile, in the panel's order. The selection clears, and the panel stays open until its
// zone runs empty.
describe('Practice table: the card list panel Discard button (#787)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDraggableIds.length = 0;
    mockOnDragStart = null;
    mockOnDragEnd = null;
    mockSearchParamsValue = new URLSearchParams();
    localStorage.clear();
    // These tests check the grid panel of the away team (#2061).
    localStorage.setItem(PILE_CAROUSEL_KEY, 'false');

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

  const renderWithDeck = async (cards: any[], dilemmas: any[] = []) => {
    const deck = Object.fromEntries([...cards, ...dilemmas].map((c) => [c.collectorsinfo, { count: 1, row: c }]));
    localStorage.setItem('currentDeck', JSON.stringify(deck));
    (extractDrawDeck as jest.Mock).mockReturnValue(cards);

    await act(async () => {
      render(<PracticeDrawPage />);
    });
    await drawOpeningHand();
    mockDraggableIds.length = 0;
  };

  const openClosedHand = async (pattern: RegExp) => {
    const closedHand = screen.queryByRole('button', { name: pattern });
    if (closedHand) {
      await act(async () => {
        fireEvent.click(closedHand);
      });
    }
  };

  const cardIdFor = (name: string): string => {
    const panel = document.body.querySelector('[data-testid^="card-list-panel-"]');
    const scope = panel ? within(panel as HTMLElement) : screen;
    return scope.getByRole('button', { name }).getAttribute('data-card-id')!;
  };

  const drop = async (id: string, over: string) => {
    await act(async () => {
      mockOnDragStart!({ active: { id } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id }, over: { id: over } });
    });
  };

  const click = async (name: string | RegExp) => {
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name }));
    });
  };

  // Drops both personnel cards from the hand onto the first mission, where they go face down into
  // its Away team, and opens that pile's panel.
  const openPersonnelPile = async () => {
    await renderWithDeck(mockPersonnelCards);
    for (const name of ['Personnel 1', 'Personnel 2']) {
      await openClosedHand(/^hand, \d+ cards?, tap to open$/i);
      await drop(cardIdFor(name), 'mission-under-0');
    }
    await click(/Away team, 2 cards, tap to open/i);
  };

  // The draw deck and the discard pile open the carousel (#2061), where a tap on the middle card selects it.
  const tapMiddleCard = async () => {
    const middle = document.querySelector('[data-testid="pile-carousel-card"][data-carousel-distance="0"] button');
    await act(async () => {
      fireEvent.click(middle!);
    });
  };

  const discardCount = () => String(JSON.parse(localStorage.getItem('practiceGame')!).table.discard.length);

  // #902: the button shows without a selection too, disabled, like the Download button, and a
  // press on it moves nothing.
  it('shows a disabled Discard button without a selection, and a press on it does nothing', async () => {
    await openPersonnelPile();
    const button = screen.getByRole('button', { name: /^discard$/i });
    expect(button).toBeDisabled();

    await act(async () => {
      fireEvent.click(button);
    });

    const panel = document.body.querySelector('[data-testid="card-list-panel-awayTeam"]') as HTMLElement;
    expect(within(panel).getByRole('button', { name: 'Personnel 1' })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Personnel 2' })).toBeInTheDocument();
  });

  it('discards one selected card, keeps the panel open, and clears the selection', async () => {
    await openPersonnelPile();

    await act(async () => {
      fireEvent.click(panelCard('Personnel 1'));
    });
    await click(/^discard$/i);

    expect(screen.getByRole('button', { name: /^close away team$/i })).toBeInTheDocument();
    const panel = document.body.querySelector('[data-testid="card-list-panel-awayTeam"]') as HTMLElement;
    expect(within(panel).queryByRole('button', { name: 'Personnel 1' })).not.toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: 'Deselect Personnel 2' })).toBeNull();
    expect(screen.getByRole('button', { name: /^discard$/i })).toBeDisabled();
    expect(discardCount()).toContain('1');
    expect(screen.getByAltText('Discard pile')).toHaveAttribute('src', '/cardimages/personnel_1.jpg');
  });

  it('discards every selected card in the panel order, and closes the panel once it is empty', async () => {
    await openPersonnelPile();

    await act(async () => {
      fireEvent.click(panelCard('Personnel 2'));
    });
    await act(async () => {
      fireEvent.click(panelCard('Personnel 1'));
    });
    await click(/^discard$/i);

    expect(screen.queryByRole('button', { name: /^close away team$/i })).not.toBeInTheDocument();
    expect(document.body.querySelector('[data-testid="card-list-panel-awayTeam"]')).toBeNull();
    expect(discardCount()).toContain('2');
    expect(screen.getByAltText('Discard pile')).toHaveAttribute('src', '/cardimages/personnel_2.jpg');
  });

  it('shows no Discard button in the search of the discard pile', async () => {
    await openPersonnelPile();
    await act(async () => {
      fireEvent.click(panelCard('Personnel 1'));
    });
    await click(/^discard$/i);

    await click('Close away team');
    await act(async () => {
      fireEvent.click(screen.getByAltText('Discard pile').parentElement!);
    });
    await tapMiddleCard();

    expect(screen.getByTestId('pile-carousel')).toHaveAttribute('data-pile', 'discard');
    expect(screen.queryByRole('button', { name: /^discard$/i })).not.toBeInTheDocument();
  });

  // #902: a card in a deck pile is never stopped, so the draw deck's search has no Stop button,
  // with a personnel selected or without. Its Discard button shows, disabled until a selection.
  it('shows no Stop button in the search of the draw deck', async () => {
    await renderWithDeck(Array.from({ length: 10 }, (_, i) => makePersonnel(i + 1)));
    await click('Download from the draw deck');

    expect(screen.getByTestId('pile-carousel')).toHaveAttribute('data-pile', 'drawDeck');
    expect(screen.queryByRole('button', { name: /^(un)?stop$/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^discard$/i })).toBeDisabled();

    await tapMiddleCard();

    expect(screen.queryByRole('button', { name: /^(un)?stop$/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^discard$/i })).toBeEnabled();
  });

  it('still shows the Stop button in the panel of the away team', async () => {
    await openPersonnelPile();
    await act(async () => {
      fireEvent.click(panelCard('Personnel 1'));
    });
    expect(screen.getByRole('button', { name: /^stop$/i })).toBeInTheDocument();
  });
});
