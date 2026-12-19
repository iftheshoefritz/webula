// Issue #2038: an order used from a card list panel closes the panel, so the resolving panel's step under it can take a
// tap. On `?fixture=orders`, from the crew of U.S.S. Relativity. The page set-up is `playableFixture.test.tsx`'s.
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
let mockOnDragCancel: (() => void) | null = null;
jest.mock('@dnd-kit/core', () => {
  const actual = jest.requireActual('@dnd-kit/core');
  return {
    ...actual,
    DndContext: ({ children, onDragStart, onDragCancel }: any) => {
      mockOnDragStart = onDragStart;
      mockOnDragCancel = onDragCancel;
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

describe('an order used from the crew panel (#2038)', () => {
  beforeEach(() => {
    localStorage.clear();
    // These tests check the grid panels of the crews, the away teams and the choices (#2061).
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

  it('closes the crew panel, and the step of the order takes a tap', async () => {
    mockSearchParamsValue = new URLSearchParams('fixture=orders&reset=1&menu=0');
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    const saved = JSON.parse(localStorage.getItem('practiceGame:fixture=orders')!);
    const nameOf = (c: { key: string }) => saved.dealtDeck[c.key].row.originalName as string;
    const ship = saved.table.missions
      .flatMap((m: { ships: { id: string; key: string }[] }) => m.ships)
      .find((s: { key: string }) => nameOf(s).startsWith('U.S.S. Relativity'));
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Go to orders' }));
    });
    act(() => {
      fireEvent.click(document.querySelector(`[data-card-id="${ship.id}"]`)!);
    });
    expect(screen.getByTestId('card-list-panel-crew')).toBeTruthy();

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /^Order of Two of Nine Transtator Drone:/ }));
    });
    expect(screen.queryByTestId('card-list-panel-crew')).toBeNull();
    const draw = screen.getByRole('button', { name: /draw three cards/i });
    const hand = () => JSON.parse(localStorage.getItem('practiceGame:fixture=orders')!).table.hand.length;
    const before = hand();
    act(() => {
      fireEvent.click(draw);
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Draw 3' }));
    });
    expect(hand()).toBe(before + 3);
  });
});
