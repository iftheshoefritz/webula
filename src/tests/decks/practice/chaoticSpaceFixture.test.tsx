// `?fixture=chaotic-space` (#3284) deals the piles table with Chaotic Space placed on the crewed ship at Bilana System.
// With the default settings the crew opens in the carousel, which shows no placed card, so the spend of four counters
// shows on the ship itself.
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

import React from 'react';
import { render, act, fireEvent, screen } from '@testing-library/react';
import PracticeDrawPage from '../../../app/decks/practice/PracticeTable';

describe('?fixture=chaotic-space (#3284)', () => {
  beforeEach(() => {
    localStorage.clear();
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

  it('shows the spend on the ship on the table with the default settings; taking it removes the card from the game', async () => {
    mockSearchParamsValue = new URLSearchParams('fixture=chaotic-space&reset=1&menu=0');
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    const saved = () => JSON.parse(localStorage.getItem('practiceGame:fixture=chaotic-space')!).table;
    const ship = saved().missions[2].ships[0];
    const placed = ship.placedOn[ship.placedOn.length - 1].id;
    const icons = () => screen.queryAllByTestId('table-card-use').filter((b) => b.dataset.useCard === ship.id);
    expect(icons()).toHaveLength(1);
    expect(icons()[0].textContent).toBe('4');
    expect(icons()[0].getAttribute('aria-label')).toMatch(/^Chaotic Space on .+: spend 4 counters to remove it from the game$/);
    await act(async () => {
      fireEvent.click(icons()[0]);
    });
    expect(icons()).toHaveLength(0);
    expect((saved().missions[2].ships[0].placedOn ?? []).map((c: { id: string }) => c.id)).not.toContain(placed);
  });
});
