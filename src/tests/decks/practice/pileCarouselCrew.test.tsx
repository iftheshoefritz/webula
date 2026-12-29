// #2249: with "Choose cards in a carousel" on, a tap on a ship opens its crew in the carousel, and a
// tap on an away team opens the away team there, with the actions of their panels less
// Download. A stopped card is greyed. With the setting off the grid panels open as before.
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

const saved = () => JSON.parse(localStorage.getItem('practiceGame:fixture=piles')!);

const renderPiles = async (carousel: boolean) => {
  localStorage.setItem(PILE_CAROUSEL_KEY, JSON.stringify(carousel));
  mockSearchParamsValue = new URLSearchParams('fixture=piles&reset=1&menu=0');
  await act(async () => {
    render(<PracticeDrawPage />);
  });
};

// The ship of the crewed ship at Bilana System (mission 2).
const tapShip = async () => {
  const shipId: string = saved().table.missions[2].ships[0].id;
  const ship = document.querySelector(`[data-zone="crew-${shipId}"] [data-card-id="${shipId}"]`);
  if (!ship) throw new Error('No ship');
  await tap(ship);
};

const tapAwayTeam = async () => {
  await tap(screen.getByTestId('mission-pile-awayTeam-0'));
};

const title = () => screen.getByTestId('pile-carousel-top').querySelector('h2')!.textContent;

const carouselButton = (name: string) => within(screen.getByTestId('pile-carousel-actions')).queryByRole('button', { name });

describe('Practice table: the crew and the away team in the carousel (#2249)', () => {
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

  it('opens the crew in the carousel, with its actions and Shuffle, and no Download', async () => {
    await renderPiles(true);
    await tapShip();
    const carousel = screen.getByTestId('pile-carousel');
    expect(carousel).toHaveAttribute('data-pile', 'crew');
    expect(title()).toBe(`Crew · ${saved().table.missions[2].ships[0].crew.length} cards`);
    expect(screen.getByTestId('card-list-panel-crew')).toBeInTheDocument();
    for (const name of ['Stop', 'Stop all', 'Select all', 'Select at random', 'Discard']) expect(carouselButton(name)).not.toBeNull();
    expect(within(carousel).queryByRole('button', { name: 'Shuffle' })).not.toBeNull();
    for (const name of ['Download', 'Flip']) expect(within(carousel).queryByRole('button', { name })).toBeNull();
  });

  it('opens the away team in the carousel, with Flip too', async () => {
    await renderPiles(true);
    await tapAwayTeam();
    expect(screen.getByTestId('pile-carousel')).toHaveAttribute('data-pile', 'awayTeam');
    expect(title()).toBe(`Away team · ${saved().table.missions[0].awayTeam.length} cards`);
    expect(screen.getByTestId('attempt-button')).toBeInTheDocument();
    expect(carouselButton('Flip')).not.toBeNull();
    expect(within(screen.getByTestId('pile-carousel')).queryByRole('button', { name: 'Shuffle' })).not.toBeNull();
  });

  it('stops every personnel with Stop all and greys them', async () => {
    await renderPiles(true);
    await tapAwayTeam();
    const middle = () => document.querySelector('[data-testid="pile-carousel-card"][data-carousel-distance="0"] img') as HTMLImageElement;
    const middleId = document
      .querySelector('[data-testid="pile-carousel-card"][data-carousel-distance="0"] [data-card-id]')!
      .getAttribute('data-card-id');
    const middleCard = saved().table.missions[0].awayTeam.find((c: { id: string }) => c.id === middleId);
    expect(saved().dealtDeck[middleCard.key].row.type).toBe('personnel');
    expect(middle().className).not.toMatch(/grayscale/);
    await tap(carouselButton('Stop all')!);
    const personnel = saved().table.missions[0].awayTeam.filter((c: { key: string }) => saved().dealtDeck[c.key].row.type === 'personnel');
    expect(personnel.length).toBeGreaterThan(0);
    expect(personnel.every((c: { stopped?: boolean }) => c.stopped)).toBe(true);
    expect(carouselButton('Unstop all')).not.toBeNull();
    expect(middle().className).toMatch(/grayscale opacity-50/);
  });

  it('selects every card with Select all', async () => {
    await renderPiles(true);
    await tapShip();
    await tap(carouselButton('Select all')!);
    expect(screen.getByTestId('pile-carousel-count')).toHaveTextContent(`${saved().table.missions[2].ships[0].crew.length} selected`);
    expect(carouselButton('Select none')).not.toBeNull();
  });

  // #3118: a dilemma's "randomly select" by hand.
  const teamIds = () => saved().table.missions[0].awayTeam.map((c: { id: string }) => c.id) as string[];

  it('shuffles the away team, and an undo gives the old order back', async () => {
    const random = jest.spyOn(Math, 'random').mockReturnValue(0);
    await renderPiles(true);
    await tapAwayTeam();
    const before = teamIds();
    await tap(within(screen.getByTestId('pile-carousel')).getByRole('button', { name: 'Shuffle' }));
    random.mockRestore();
    expect(teamIds()).not.toEqual(before);
    expect([...teamIds()].sort()).toEqual([...before].sort());
    await tap(screen.getByRole('button', { name: /^undo/i }));
    expect(teamIds()).toEqual(before);
  });

  it('selects one more personnel at each tap on Select at random, and none is left once all are selected', async () => {
    await renderPiles(true);
    await tapAwayTeam();
    const personnel = saved().table.missions[0].awayTeam.filter((c: { key: string }) => saved().dealtDeck[c.key].row.type === 'personnel');
    for (let n = 1; n <= personnel.length; n++) {
      await tap(carouselButton('Select at random')!);
      expect(screen.getByTestId('pile-carousel-count')).toHaveTextContent(`${n} selected`);
    }
    expect(carouselButton('Select at random')).toBeDisabled();
  });

  it('shows no Select at random in the search of the draw deck', async () => {
    await renderPiles(true);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^download from the draw deck$/i }));
    });
    expect(screen.getByTestId('pile-carousel')).toHaveAttribute('data-pile', 'drawDeck');
    expect(carouselButton('Select at random')).toBeNull();
  });

  it('opens the grid panels with the setting off', async () => {
    await renderPiles(false);
    await tapShip();
    expect(screen.queryByTestId('pile-carousel')).toBeNull();
    expect(screen.getByTestId('card-list-panel-crew')).toBeInTheDocument();
  });

  // #2061: the setting no longer governs the three piles, which search in the carousel whatever it says.
  it('still searches the draw deck in the carousel with the setting off', async () => {
    await renderPiles(false);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^download from the draw deck$/i }));
    });
    expect(screen.getByTestId('pile-carousel')).toHaveAttribute('data-pile', 'drawDeck');
  });
});
