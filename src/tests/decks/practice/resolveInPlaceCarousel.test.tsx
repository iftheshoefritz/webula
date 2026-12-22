// Issue #2464: on `?fixture=costs`, Second Edition's download chooses in the carousel with "Choose cards in a carousel"
// on, with no resolving panel, and in the panel with it off. The drag handlers are driven directly, as in
// playTarget.test.tsx: jsdom has no pointer geometry.
let mockSearchParamsValue = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: () => mockSearchParamsValue,
}));

// The rows are read by hand, normalised as `parseCardData` does: Jest does not load the real d3.
const mockData: any[] = (() => {
  const { readFileSync } = jest.requireActual('fs');
  const { join } = jest.requireActual('path');
  const [head, ...rows] = (readFileSync(join(process.cwd(), 'public', 'cards_with_processed_columns.txt'), 'utf-8') as string)
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t').map((cell) => cell.replace(/^"|"$/g, '')));
  return rows.map((r) => {
    const row: any = Object.fromEntries(head.map((h, i) => [h.toLowerCase(), (r[i] ?? '').toLowerCase()]));
    row.collectorsinfo = row.collectorsinfo.replace(/(^|[^0-9])0+(\d+)/g, '$1$2');
    row.originalName = r[head.indexOf('Name')];
    row.missiontype = row.type === 'mission' ? row.mission : '';
    return row;
  });
})();
jest.mock('../../../hooks/useDataFetching', () => ({
  __esModule: true,
  default: () => ({ data: mockData, loading: false }),
}));

jest.mock('next-auth/react', () => ({
  getSession: jest.fn().mockResolvedValue(null),
  signIn: jest.fn(),
}));

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

jest.mock('next/link', () => {
  return function MockLink({ children, href }: { children: React.ReactNode; href: string }) {
    return <a href={href}>{children}</a>;
  };
});

let mockOnDragStart: ((event: any) => void) | null = null;
let mockOnDragMove: ((event: any) => void) | null = null;
let mockOnDragEnd: ((event: any) => void) | null = null;
jest.mock('@dnd-kit/core', () => {
  const actual = jest.requireActual('@dnd-kit/core');
  return {
    ...actual,
    DndContext: ({ children, onDragStart, onDragMove, onDragEnd }: any) => {
      mockOnDragStart = onDragStart;
      mockOnDragMove = onDragMove;
      mockOnDragEnd = onDragEnd;
      return children;
    },
    DragOverlay: ({ children }: any) => <div data-testid="drag-overlay">{children}</div>,
    useDraggable: () => ({ attributes: {}, listeners: {}, setNodeRef: () => {}, transform: null, isDragging: false }),
    useDroppable: () => ({ setNodeRef: () => {}, isOver: false }),
  };
});

import React from 'react';
import { render, act, fireEvent, screen } from '@testing-library/react';
import PracticeDrawPage, { PILE_CAROUSEL_KEY } from '../../../app/decks/practice/PracticeTable';

const KEY = 'practiceGame:fixture=costs';
const saved = () => JSON.parse(localStorage.getItem(KEY)!);
const nameOf = (c: any): string => saved().dealtDeck[c.key].row.originalName;
const handIdOf = (name: string): string => saved().table.hand.find((c: any) => nameOf(c) === name).id;
const PRESS = { clientX: 300, clientY: 560 };

// Plays the card of the hand onto the Play target, into the resolving zone.
function play(id: string) {
  act(() => mockOnDragStart!({ active: { id, data: { current: {} } }, activatorEvent: PRESS }));
  act(() => mockOnDragMove!({ active: { id }, delta: { x: 0, y: 100 - PRESS.clientY } }));
  act(() => mockOnDragEnd!({ active: { id }, over: { id: 'resolving' }, delta: { x: 0, y: 100 - PRESS.clientY } }));
}

describe('Second Edition on ?fixture=costs (#2464)', () => {
  let rectSpy: jest.SpyInstance;
  const clientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
  const clientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');

  const renderTable = async (carouselOn: boolean) => {
    localStorage.clear();
    localStorage.setItem(PILE_CAROUSEL_KEY, String(carouselOn));
    localStorage.setItem('practice-turn-counters', 'true');
    localStorage.setItem('practice-resolve-events', 'true');
    mockSearchParamsValue = new URLSearchParams('fixture=costs&reset=1&menu=0');
    await act(async () => {
      render(<PracticeDrawPage />);
    });
  };

  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1280 });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 600 });
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: jest.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
      })),
    });
    rectSpy = jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      top: 500,
      bottom: 580,
      left: 0,
      right: 800,
      width: 800,
      height: 80,
      x: 0,
      y: 500,
      toJSON: () => ({}),
    } as DOMRect);
  });

  afterEach(() => {
    rectSpy.mockRestore();
    if (clientWidth) Object.defineProperty(HTMLElement.prototype, 'clientWidth', clientWidth);
    if (clientHeight) Object.defineProperty(HTMLElement.prototype, 'clientHeight', clientHeight);
  });

  const carousel = () => screen.getByTestId('pile-carousel');

  it('with the carousel on: the download chooses in the carousel with no panel, a personnel with no copy dimmed', async () => {
    await renderTable(true);
    const id = handIdOf('Second Edition');
    play(id);
    expect(saved().table.resolving[0].id).toBe(id);
    expect(screen.queryByTestId('resolving-panel')).toBeNull();
    expect(carousel()).toHaveAttribute('data-pile', 'resolveChoice');
    expect(screen.getByTestId('pile-carousel-task')).toHaveTextContent('download a copy from the draw deck');
    expect(screen.getByTestId('pile-carousel-confirm')).toBeDisabled();
    // A personnel with no copy takes no tap.
    const middle = () => carousel().querySelector('[data-carousel-distance="0"] button') as HTMLElement;
    expect(middle()).toHaveAttribute('data-available', 'false');
    fireEvent.click(middle());
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('0 of 1');
    // Step to the next card until one with a copy is in the middle, and pick it.
    const seen = new Set<string>();
    for (let i = 0; i < 40 && middle().getAttribute('data-available') !== 'true'; i++) {
      seen.add(middle().getAttribute('data-choice-id')!);
      const next = Array.from(carousel().querySelectorAll<HTMLElement>('[data-carousel-distance="1"] button')).find(
        (b) => !seen.has(b.getAttribute('data-choice-id')!),
      );
      fireEvent.click(next!);
    }
    expect(middle()).toHaveAttribute('data-available', 'true');
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent('copy in deck');
    fireEvent.click(middle());
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('1 of 1');
    const handBefore = saved().table.hand.length;
    const logBefore = saved().log.length;
    fireEvent.click(screen.getByTestId('pile-carousel-confirm'));
    expect(saved().table.hand.length).toBeGreaterThan(handBefore);
    expect(saved().log.length).toBe(logBefore + 1);
    expect(screen.queryByTestId('pile-carousel')).toBeNull();
    // One undo takes it back, to the download in the carousel with no pick.
    act(() => screen.getByTestId('undo-button').click());
    expect(saved().log.length).toBe(logBefore);
    expect(saved().table.resolving[0].id).toBe(id);
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('0 of 1');
    expect(screen.queryByTestId('resolving-panel')).toBeNull();
  });

  it('collapses to the small card on Escape, and a tap on it reopens the carousel, not the panel', async () => {
    await renderTable(true);
    play(handIdOf('Second Edition'));
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(screen.queryByTestId('pile-carousel')).toBeNull();
    act(() => screen.getByTestId('resolving-mini').querySelector('button')!.click());
    expect(carousel()).toBeInTheDocument();
    expect(screen.queryByTestId('resolving-panel')).toBeNull();
  });

  it('with the carousel off: the panel shows the download as before', async () => {
    await renderTable(false);
    play(handIdOf('Second Edition'));
    expect(screen.getByTestId('resolving-panel')).toBeInTheDocument();
    expect(screen.getByTestId('resolve-step-download')).toBeInTheDocument();
    expect(screen.queryByTestId('pile-carousel')).toBeNull();
  });
});
