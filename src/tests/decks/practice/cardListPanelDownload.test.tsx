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

// Mock deckBuilderUtils so the test controls extractDrawDeck and sees each shuffleArray call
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

// See coreBrigDrop.test.tsx: mocks just enough of dnd-kit to drive `onDragStart`/`onDragEnd`
// directly, since jsdom has no real pointer geometry for dnd-kit to detect drop targets with.
const mockDraggableIds: string[] = [];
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
    useDraggable: ({ id }: { id: string }) => {
      mockDraggableIds.push(id);
      return { attributes: {}, listeners: {}, setNodeRef: () => {}, transform: null, isDragging: false };
    },
    useDroppable: () => ({ setNodeRef: () => {}, isOver: false }),
  };
});

import React from 'react';
import { render, screen, act, fireEvent, within } from '@testing-library/react';
import PracticeDrawPage from '../../../app/decks/practice/PracticeTable';
import { drawOpeningHand } from '../../fixtures/drawOpeningHand';
import { enterDilemmaChoice, mockAttemptMission } from '../../fixtures/enterAttempt';
import useDataFetching from '../../../hooks/useDataFetching';
import { deckFromTsv, extractDrawDeck, shuffleArray } from '../../../app/decks/deckBuilderUtils';

const card = (collectorsinfo: string, name: string, type: string, pile: string) => ({
  collectorsinfo,
  originalName: name,
  type,
  name,
  imagefile: name,
  pile,
  count: 1,
});

// The test draws seven cards into the hand, so ten leave three in the draw deck.
const drawCards = Array.from({ length: 10 }, (_, i) => card(`1U0${10 + i}`, `draw ${i + 1}`, 'equipment', 'draw'));
const dilemmaCards = [1, 2, 3].map((n) => card(`1U10${n}`, `dilemma ${n}`, 'dilemma', 'dilemma'));
// A mission for the dilemma choice, the only place the dilemma hand shows (#1223).
const allCards = [...drawCards, ...dilemmaCards, mockAttemptMission];
const mockDeck = Object.fromEntries(allCards.map((c) => [c.collectorsinfo, { count: 1, row: c }]));

const handCount = (label: string): number | null => {
  const badge = screen.queryByRole('button', { name: new RegExp(`^${label}, \\d+ cards?, tap to open$`, 'i') });
  if (!badge) return null;
  return Number(badge.getAttribute('aria-label')!.match(/, (\d+) card/)![1]);
};

const click = async (name: string | RegExp) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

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

// The search of the three piles is the carousel (#2061).
const carousel = () => screen.queryByTestId('pile-carousel');

const middleCard = () => {
  const middle = document.querySelector('[data-testid="pile-carousel-card"][data-carousel-distance="0"] button');
  if (!middle) throw new Error('No middle card');
  return middle as HTMLButtonElement;
};

const middleName = () =>
  middleCard()
    .getAttribute('aria-label')!
    .replace(/^(Select|Deselect) /, '');

const slideTo = async (index: number) => {
  await act(async () => {
    fireEvent.change(screen.getByTestId('pile-carousel-slider'), { target: { value: String(index) } });
  });
};

// The names of the pile's cards, top first, read from the middle card at each place of the slider.
const pileNames = async (count: number) => {
  const names: string[] = [];
  for (let i = 0; i < count; i += 1) {
    await slideTo(i);
    names.push(middleName());
  }
  await slideTo(0);
  return names;
};

const tapMiddle = async () => {
  await act(async () => {
    fireEvent.click(middleCard());
  });
};

// #827: the draw deck's and the dilemma pile's searches have a Download button. It moves the
// selected cards into the matching hand, closes the search, clears the selection, and then
// shuffles the rest of the pile. The hand stays closed. The dilemma hand shows only in the dilemma
// choice of an attempt (#1223), so the tests open the search there.
describe.each([
  { pile: 'drawDeck', label: 'draw deck', hand: 'hand', otherHand: 'dilemma hand' },
  { pile: 'dilemmaPile', label: 'dilemma pile', hand: 'dilemma hand', otherHand: 'hand' },
])('Practice table: the $label panel Download button (#827)', ({ pile, label, hand, otherHand }) => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDraggableIds.length = 0;
    mockOnDragStart = null;
    mockOnDragEnd = null;
    mockSearchParamsValue = new URLSearchParams();
    localStorage.clear();

    (deckFromTsv as jest.Mock).mockReturnValue({});
    (shuffleArray as jest.Mock).mockImplementation((arr) => arr);
    (useDataFetching as jest.Mock).mockReturnValue({ data: allCards, loading: false });
    (extractDrawDeck as jest.Mock).mockReturnValue(drawCards);
    localStorage.setItem('currentDeck', JSON.stringify(mockDeck));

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

  const openPanel = async () => {
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    await drawOpeningHand();
    await enterDilemmaChoice(<PracticeDrawPage />);
    mockDraggableIds.length = 0;
    await click(`Download from the ${label}`);
  };

  it('shows a disabled Download button until a card is selected', async () => {
    await openPanel();
    expect(carousel()).toHaveAttribute('data-pile', pile);
    expect(screen.getByTestId('pile-size')).toHaveTextContent('3 cards');

    expect(screen.getByRole('button', { name: 'Download' })).toBeDisabled();
    await tapMiddle();
    expect(screen.getByRole('button', { name: 'Download' })).toBeEnabled();
    await slideTo(1);
    await tapMiddle();
    expect(screen.getByRole('button', { name: 'Download' })).toBeEnabled();
    expect(carousel()).toBeInTheDocument();
  });

  it('moves the selected cards into the hand, closes the panel, and shuffles the rest of the pile', async () => {
    await openPanel();
    const names = await pileNames(3);
    const handBefore = handCount(hand)!;
    const otherHandBefore = handCount(otherHand)!;

    await tapMiddle();
    await slideTo(2);
    await tapMiddle();
    (shuffleArray as jest.Mock).mockClear();
    await click('Download');

    // The search closed, and the hand stayed closed with two more cards.
    expect(carousel()).toBeNull();
    expect(handCount(hand)).toBe(handBefore + 2);
    expect(handCount(otherHand)).toBe(otherHandBefore);

    // The shuffle ran once, over the one card left in the pile.
    expect(shuffleArray).toHaveBeenCalledTimes(1);
    const shuffled = (shuffleArray as jest.Mock).mock.calls[0][0] as { card: { name: string } }[];
    expect(shuffled.map((c) => c.card.name)).toEqual([names[1]]);
    const pileArt =
      pile === 'drawDeck' ? screen.getAllByTestId('pile-art')[0] : within(screen.getByTestId('dilemma-pile')).getByTestId('pile-art');
    expect(pileArt).toHaveAttribute('data-shuffled', 'true');

    // The cards are in the hand, face up.
    await click(new RegExp(`^${hand}, \\d+ cards?, tap to open$`, 'i'));
    expect(screen.getByRole('img', { name: names[0]! })).toHaveAttribute('src', `/cardimages/${names[0]}.jpg`);
    expect(screen.getByRole('img', { name: names[2]! })).toHaveAttribute('src', `/cardimages/${names[2]}.jpg`);

    // The selection cleared: the search reopens with nothing selected.
    await click(`Close ${hand}`);
    await click(`Download from the ${label}`);
    expect(screen.getByTestId('pile-size')).toHaveTextContent('1 card');
    expect(middleCard()).toHaveAccessibleName(`Select ${names[1]}`);
    expect(screen.getByRole('button', { name: 'Download' })).toBeDisabled();
  });
});

describe('Practice table: searches with no Download button (#827)', () => {
  beforeEach(() => {
    localStorage.clear();
    (deckFromTsv as jest.Mock).mockReturnValue({});
    (shuffleArray as jest.Mock).mockImplementation((arr) => arr);
    (useDataFetching as jest.Mock).mockReturnValue({ data: allCards, loading: false });
    (extractDrawDeck as jest.Mock).mockReturnValue(drawCards);
    localStorage.setItem('currentDeck', JSON.stringify(mockDeck));
  });

  it('shows none in the discard pile search', async () => {
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    await drawOpeningHand();
    mockDraggableIds.length = 0;
    await click('Download from the draw deck');
    await tapMiddle();
    await click(/^discard$/i);
    await click('Close draw deck');
    await act(async () => {
      fireEvent.click(screen.getByAltText('Discard pile').parentElement!);
    });
    expect(carousel()).toHaveAttribute('data-pile', 'discard');
    expect(screen.queryByRole('button', { name: 'Download' })).toBeNull();
  });

  // The dilemma pile's Download moves cards into the dilemma hand, which the full table does not
  // show (#1223), so its search lists the pile with no Download button there.
  it('shows none in the dilemma pile search on the full table', async () => {
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    await drawOpeningHand();
    await click('Download from the dilemma pile');
    expect(screen.getByTestId('pile-size')).toHaveTextContent('3 cards');
    await tapMiddle();
    expect(screen.queryByRole('button', { name: 'Download' })).toBeNull();
  });
});
