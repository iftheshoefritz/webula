// `?fixture=resolving` with "Choose cards in a carousel" on (#2380): These Are The Voyages' draw step chooses
// in the choice mode of the carousel, and the bottom step keeps the prompt bar and the hand arc.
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
import { render, act, fireEvent, screen, within } from '@testing-library/react';
import PracticeDrawPage, { PILE_CAROUSEL_KEY } from '../../../app/decks/practice/PracticeTable';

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

const saved = () => JSON.parse(localStorage.getItem('practiceGame:fixture=resolving')!);
const handIds = (): string[] => saved().table.hand.map((c: any) => c.id);
const carousel = () => screen.getByTestId('pile-carousel');
const middleCard = () => carousel().querySelector('[data-carousel-distance="0"] button') as HTMLElement;
const sideCard = () => carousel().querySelector('[data-carousel-distance="1"] button') as HTMLElement;
// The cost of a personnel of the table, from the save.
const costOf = (id: string) => {
  const all = saved().table.missions.flatMap((m: any) => [...m.awayTeam, ...m.ships.flatMap((s: any) => s.crew ?? [])]);
  const instance = all.find((i: any) => i.id === id);
  return Number(saved().dealtDeck[instance.key].row.cost) || 0;
};

describe('?fixture=resolving with the carousel on (#2380)', () => {
  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem('practice-turn-counters', 'true');
    localStorage.setItem(PILE_CAROUSEL_KEY, 'true');
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: jest.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
      })),
    });
    mockSearchParamsValue = new URLSearchParams('fixture=resolving&reset=1&menu=0');
    await act(async () => {
      render(<PracticeDrawPage />);
    });
  });

  it('chooses in the carousel, not the candidate row or the prompt bar, with the task, 0 of 1 and a disabled Draw', () => {
    expect(carousel()).toHaveAttribute('data-pile', 'resolveChoice');
    expect(screen.queryByTestId('resolve-candidates')).toBeNull();
    expect(screen.queryByTestId('resolve-prompt')).toBeNull();
    expect(screen.queryByTestId('resolving-panel')).toBeNull();
    expect(screen.getByTestId('pile-carousel-task')).toHaveTextContent('Choose one of your personnel: draw its cost');
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('0 of 1');
    expect(screen.getByTestId('pile-carousel-confirm')).toHaveTextContent('Draw');
    expect(screen.getByTestId('pile-carousel-confirm')).toBeDisabled();
    expect(screen.getByTestId('pile-carousel-cancel')).toBeInTheDocument();
    // The middle card is no draggable, and its label reads its place and cost.
    expect(middleCard()).not.toHaveAttribute('data-card-id');
    const id = middleCard().getAttribute('data-choice-id')!;
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent(`cost ${costOf(id)}`);
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent('Moab IV Avert Danger');
  });

  it('brings a side card to the middle, picks it, replaces the pick, and draws its cost; the bottom step shows the prompt bar', () => {
    const first = middleCard().getAttribute('data-choice-id')!;
    fireEvent.click(middleCard());
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('1 of 1');
    fireEvent.click(sideCard());
    const second = middleCard().getAttribute('data-choice-id')!;
    expect(second).not.toBe(first);
    fireEvent.click(middleCard());
    expect(middleCard()).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('1 of 1');
    const cost = costOf(second);
    const confirm = screen.getByTestId('pile-carousel-confirm');
    expect(confirm).toHaveTextContent(`Draw ${cost}`);
    const before = handIds().length;
    fireEvent.click(confirm);
    expect(handIds()).toHaveLength(before + cost);
    expect(screen.queryByTestId('pile-carousel')).toBeNull();
    expect(screen.getByTestId('resolve-prompt')).toHaveAttribute('data-step', 'bottom');
    expect(screen.getByTestId('hand-arc')).toBeInTheDocument();
  });

  it('collapses to the small card on Escape and on Close, keeping the pick, and never cancels', () => {
    fireEvent.click(middleCard());
    const picked = middleCard().getAttribute('data-choice-id');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('pile-carousel')).toBeNull();
    expect(saved().table.resolving).not.toEqual([]);
    fireEvent.click(screen.getByTestId('resolving-mini').querySelector('button')!);
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('1 of 1');
    expect(carousel().querySelector(`[data-choice-id="${picked}"]`)).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(screen.getByTestId('pile-carousel-top')).getByRole('button', { name: /close/i }));
    expect(screen.queryByTestId('pile-carousel')).toBeNull();
    expect(saved().table.resolving).not.toEqual([]);
  });

  it('leaves Escape to the game menu while it is open, even when the setting turns on under it', () => {
    // Turn the setting off and on again from the menu, so the carousel mounts after the menu.
    fireEvent.click(screen.getByRole('button', { name: 'Game menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Settings & help' }));
    fireEvent.click(screen.getByRole('button', { name: /^Choose cards in a carousel: On/ }));
    expect(screen.queryByTestId('pile-carousel')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Choose cards in a carousel: Off/ }));
    expect(screen.getByTestId('pile-carousel')).toBeInTheDocument();
    // Escape leaves Settings & help, then closes the menu; the carousel stays open.
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('button', { name: 'Game menu' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByTestId('pile-carousel')).toBeInTheDocument();
  });

  it('cancels the event with Cancel', () => {
    const id = saved().table.resolving[0].id;
    fireEvent.click(screen.getByTestId('pile-carousel-cancel'));
    expect(saved().table.resolving).toEqual([]);
    expect(handIds()).toContain(id);
    expect(screen.queryByTestId('pile-carousel')).toBeNull();
  });
});
