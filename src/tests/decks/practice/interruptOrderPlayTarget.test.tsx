// Issue #2659: an interrupt's order plays as an event does, by a drop on the Play target, and shows in the resolving
// panel with Resolved → Discard and, before its first step, Cancel. The interrupt has no Order badge in the hand; a card
// in play keeps its badge. On `?fixture=orders`, whose hand holds Defend It and Hope. The page set-up is
// `orderFromPanel.test.tsx`'s.
let mockSearchParamsValue = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: () => mockSearchParamsValue,
}));

// The rows are read by hand, normalised as `parseCardData` does: Jest does not load the real d3.
// One stable array: a fresh `data` each render would rerun the page's deck load forever.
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

let mockOnDragStart: ((event: { active: { id: string } }) => void) | null = null;
let mockOnDragEnd: ((event: { active: { id: string }; over: { id: string } | null; delta: { x: number; y: number } }) => void) | null =
  null;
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
import { render, act, cleanup, fireEvent, screen } from '@testing-library/react';
import PracticeDrawPage, { PILE_CAROUSEL_KEY } from '../../../app/decks/practice/PracticeTable';

const KEY = 'practiceGame:fixture=orders';
const saved = () => JSON.parse(localStorage.getItem(KEY)!);
const nameOf = (c: { key: string }) => saved().dealtDeck[c.key].row.originalName as string;

describe("an interrupt's order played by the Play target (#2659)", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(PILE_CAROUSEL_KEY, 'false');
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: jest.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
      })),
    });
  });

  const setup = async () => {
    mockSearchParamsValue = new URLSearchParams('fixture=orders&reset=1&menu=0');
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Go to orders' }));
    });
    return saved().table.hand.find((c: { key: string }) => nameOf(c) === 'Defend It and Hope') as { id: string };
  };

  it('shows no Order badge on the interrupt in the open hand, while a crew card keeps its own', async () => {
    await setup();
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /^hand, \d+ cards?, tap to open$/i }));
    });
    expect(screen.queryByRole('button', { name: /^Order of Defend It and Hope/ })).toBeNull();
    const ship = saved()
      .table.missions.flatMap((m: { ships: { id: string; key: string }[] }) => m.ships)
      .find((s: { key: string }) => nameOf(s).startsWith('U.S.S. Relativity'));
    act(() => {
      fireEvent.click(document.querySelector(`[data-card-id="${ship.id}"]`)!);
    });
    expect(screen.getByRole('button', { name: /^Order of Two of Nine Transtator Drone:/ })).toBeTruthy();
  });

  it('uses the order on a drop on the Play target, then Cancel takes the use back', async () => {
    const defend = await setup();
    const handBefore = saved().table.hand.map((c: { id: string }) => c.id);
    const logBefore = saved().log.length;
    await act(async () => {
      mockOnDragStart!({ active: { id: defend.id } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: defend.id }, over: { id: 'resolving' }, delta: { x: 0, y: -200 } });
    });
    // The cost, a stop of a Leadership personnel, is picked in the panel first.
    if (screen.queryByTestId('resolve-step-order-cost')) {
      act(() => {
        fireEvent.click(screen.getAllByTestId('resolve-order-cost-card')[0]);
      });
      act(() => {
        fireEvent.click(screen.getByTestId('resolve-order-cost'));
      });
    }
    expect(saved().table.resolving.map((c: { id: string }) => c.id)).toEqual([defend.id]);
    expect(saved().log.length).toBe(logBefore + 1);
    expect(screen.getByTestId('resolving-discard').textContent).toBe('Resolved → Discard');
    expect(screen.queryByTestId('resolving-skip')).toBeNull();
    act(() => {
      fireEvent.click(screen.getByTestId('resolving-cancel'));
    });
    expect(saved().table.resolving).toEqual([]);
    expect(saved().table.hand.map((c: { id: string }) => c.id)).toEqual(handBefore);
    expect(saved().log.length).toBe(logBefore);
  });

  // Warrior's Resolve (#2689): the end button names the place the interrupt goes to, and ends it there.
  it('ends an order that places its interrupt on the bottom of the deck with Resolved → Bottom of deck', async () => {
    const defend = await setup();
    cleanup();
    const save = saved();
    const { key } = save.table.hand.find((c: { id: string }) => c.id === defend.id);
    save.dealtDeck[key].row = mockData.find((r) => r.originalName === "Warrior's Resolve");
    localStorage.setItem(KEY, JSON.stringify(save));
    mockSearchParamsValue = new URLSearchParams('fixture=orders&menu=0');
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    await act(async () => {
      mockOnDragStart!({ active: { id: defend.id } });
    });
    await act(async () => {
      mockOnDragEnd!({ active: { id: defend.id }, over: { id: 'resolving' }, delta: { x: 0, y: -200 } });
    });
    expect(screen.queryByTestId('resolving-discard')).toBeNull();
    const end = screen.getByTestId('resolving-deck-bottom');
    expect(end.textContent).toBe('Resolved → Bottom of deck');
    act(() => {
      fireEvent.click(end);
    });
    expect(saved().table.resolving).toEqual([]);
    expect(saved().table.drawDeck.at(-1).id).toBe(defend.id);
  });
});
