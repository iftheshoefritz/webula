// #2684: with "Choose cards in a carousel" on, the middle card of a crew or an away team carousel shows the uses of the
// table, its orders among them, as the grid does, and a tap on the badge starts the order and selects no card. The
// page set-up is `pileCarouselCrew.test.tsx`'s.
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
import { render, screen, act, fireEvent, within } from '@testing-library/react';
import PracticeDrawPage, { PILE_CAROUSEL_KEY } from '../../../app/decks/practice/PracticeTable';

const tap = async (element: Element) => {
  await act(async () => {
    fireEvent.click(element);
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

const saved = (fixture: string) => JSON.parse(localStorage.getItem(`practiceGame:fixture=${fixture}`)!);
const nameOf = (fixture: string, c: { key: string }) => saved(fixture).dealtDeck[c.key].row.originalName as string;

const renderFixture = async (fixture: string) => {
  localStorage.setItem(PILE_CAROUSEL_KEY, 'true');
  mockSearchParamsValue = new URLSearchParams(`fixture=${fixture}&reset=1&menu=0`);
  await act(async () => {
    render(<PracticeDrawPage />);
  });
};

// Brings the card `id` to the middle with the slider, and returns the uses its middle card shows.
const middleUses = (cards: { id: string }[], id: string) => {
  act(() => {
    fireEvent.change(screen.getByTestId('pile-carousel-slider'), { target: { value: String(cards.findIndex((c) => c.id === id)) } });
  });
  const middle = document.querySelector('[data-testid="pile-carousel-card"][data-carousel-distance="0"]')!;
  expect(middle.querySelector(`[data-card-id="${id}"]`)).not.toBeNull();
  return Array.from(middle.querySelectorAll('[data-testid="table-card-use"]'));
};

describe('Practice table: the uses of a card in the crew and away team carousels (#2684)', () => {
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

  it('shows the order of a crew member in the crew carousel, and a tap starts it without a selection', async () => {
    await renderFixture('orders');
    const ship = saved('orders')
      .table.missions.flatMap((m: { ships: { id: string; key: string }[] }) => m.ships)
      .find((s: { key: string }) => nameOf('orders', s).startsWith('U.S.S. Relativity'));
    const crew: { id: string; key: string }[] = ship.crew;
    const drone = crew.find((c) => nameOf('orders', c).startsWith('Two of Nine'))!;

    await tap(document.querySelector(`[data-zone="crew-${ship.id}"] [data-card-id="${ship.id}"]`)!);
    expect(screen.getByTestId('pile-carousel')).toHaveAttribute('data-pile', 'crew');
    // Before the orders, no card offers its order.
    expect(middleUses(crew, drone.id)).toHaveLength(0);

    await tap(within(screen.getByTestId('pile-carousel')).getByTestId('panel-close'));
    await tap(screen.getByRole('button', { name: 'Go to orders' }));
    await tap(document.querySelector(`[data-zone="crew-${ship.id}"] [data-card-id="${ship.id}"]`)!);
    const uses = middleUses(crew, drone.id);
    expect(uses).toHaveLength(1);
    expect(uses[0]).toHaveTextContent('Order');
    expect(uses[0].getAttribute('aria-label')).toMatch(/^Order of Two of Nine Transtator Drone:/);

    await tap(middleUses(crew, drone.id)[0]);
    expect(screen.queryByTestId('pile-carousel')).toBeNull();
    expect(screen.getByRole('button', { name: /draw three cards/i })).toBeInTheDocument();
  });

  it('shows the order of a personnel in the away team carousel, and a tap starts it', async () => {
    await renderFixture('piles');
    const awayTeam: { id: string; key: string }[] = saved('piles').table.missions[0].awayTeam;
    const doctor = awayTeam.find((c) => nameOf('piles', c).startsWith('Revised Doctor'))!;

    await tap(screen.getByRole('button', { name: 'Go to orders' }));
    await tap(screen.getByTestId('mission-pile-awayTeam-0'));
    expect(screen.getByTestId('pile-carousel')).toHaveAttribute('data-pile', 'awayTeam');
    const uses = middleUses(awayTeam, doctor.id);
    expect(uses).toHaveLength(1);
    expect(uses[0]).toHaveTextContent('Order');

    await tap(uses[0]);
    expect(screen.queryByTestId('pile-carousel')).toBeNull();
    expect(saved('piles').table.missions[0].awayTeam.length).toBe(awayTeam.length);
  });
});
