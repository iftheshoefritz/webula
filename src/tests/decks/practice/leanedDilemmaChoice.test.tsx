// Issue #2250: in the leaned attempt, where no personnel row shows, a tap on the preview of a Resolve that
// waits for the player's choice opens the eligible personnel in the carousel. Its title is the preview, a
// tap on the middle card selects it, and a close keeps the selection, so the Resolve reads it as the choice.
let mockSearchParamsValue = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: () => mockSearchParamsValue,
}));

jest.mock('../../../hooks/useDataFetching', () => ({
  __esModule: true,
  default: jest.fn(),
}));

jest.mock('next-auth/react', () => ({
  getSession: jest.fn(),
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
import { getSession } from 'next-auth/react';
import PracticeDrawPage, { PILE_CAROUSEL_KEY } from '../../../app/decks/practice/PracticeTable';
import useDataFetching from '../../../hooks/useDataFetching';
import { LEAN_IN_KEY } from '../../../app/decks/practice/useLeanCamera';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { findInstanceAnywhere, TableState } from '../../../app/decks/practice/tableReducer';
import { fromSavedGame } from '../../../app/decks/practice/savedGame';
import { cardData } from '../../fixtures/botFixtureTables';

const renderPage = async () => {
  let result: ReturnType<typeof render> | undefined;
  await act(async () => {
    result = render(<PracticeDrawPage />);
  });
  await act(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  });
  return result!;
};

// The table the page saved for the fixture.
const savedTable = (fixture: string): TableState => {
  const json = localStorage.getItem(`practiceGame:fixture=${fixture}`)!;
  return fromSavedGame(json, JSON.parse(json).dealtDeck)!.table;
};

// The ids of the carousel's cards, read from the middle card as the slider moves over the pile: only the
// middle card carries its id.
const carouselIds = async () => {
  const count = Number(screen.getByTestId('pile-carousel-slider').getAttribute('max') ?? 0) + 1;
  const ids: string[] = [];
  for (let i = 0; i < count; i++) {
    await act(async () => {
      fireEvent.change(screen.getByTestId('pile-carousel-slider'), { target: { value: String(i) } });
    });
    ids.push(middleId());
  }
  return ids;
};

const middleId = () =>
  document.querySelector('[data-testid="pile-carousel-card"][data-carousel-distance="0"] [data-card-id]')!.getAttribute('data-card-id')!;

const middleCard = () =>
  document.querySelector('[data-testid="pile-carousel-card"][data-carousel-distance="0"] button') as HTMLButtonElement;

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

const openChoice = async () => {
  await act(async () => {
    fireEvent.click(screen.getByTestId('dilemma-resolve-preview'));
  });
  return screen.getByTestId('pile-carousel');
};

describe("the faced dilemma's choice in the carousel of a leaned attempt (#2250)", () => {
  let offsetParent: jest.SpyInstance;
  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
    (useDataFetching as jest.Mock).mockReturnValue({ data: cardData, loading: false });
    (getSession as jest.Mock).mockResolvedValue(null);
    // jsdom lays nothing out and gives no offset parent; the parent stands in for it.
    offsetParent = jest.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (this: HTMLElement) {
      return this.parentElement;
    });
  });
  afterEach(() => offsetParent.mockRestore());

  const leanIn = () => {
    localStorage.setItem(LEAN_IN_KEY, 'true');
    localStorage.setItem(PILE_CAROUSEL_KEY, 'true');
  };

  it('opens the kept roll of A Pattern of Lies, titled with the preview; a choice and a close make Resolve live', async () => {
    leanIn();
    mockSearchParamsValue = new URLSearchParams('fixture=bot-resolve-pattern&reset=1&menu=0');
    // A roll of the fixture's crew with two species, so the dilemma waits for the choice.
    const random = jest.spyOn(Math, 'random').mockReturnValue(0);
    await renderPage();
    random.mockRestore();
    const table = savedTable('bot-resolve-pattern');
    const picks = [...new Set(table.attempt!.revealSnapshot!.picks!.flat())];
    expect(picks).toHaveLength(3);
    expect(screen.getByTestId('dilemma-resolve')).toBeDisabled();
    expect(screen.getByTestId('dilemma-resolve-preview').tagName).toBe('BUTTON');

    const carousel = await openChoice();
    expect(carousel).toHaveAttribute('data-pile', 'dilemmaChoice');
    expect(within(carousel).getByRole('heading')).toHaveTextContent('Choose 1 of the selected to be stopped · 3 cards');
    expect([...(await carouselIds())].sort()).toEqual([...picks].sort());
    // No pile action.
    expect(within(carousel).queryByRole('button', { name: 'Shuffle' })).toBeNull();
    expect(within(carousel).queryByRole('button', { name: /^Stop/ })).toBeNull();
    expect(within(carousel).queryByRole('button', { name: 'Discard' })).toBeNull();

    // A tap on the middle card selects it; the cards stay while the player selects.
    const middle = middleId();
    await act(async () => {
      fireEvent.click(middleCard());
    });
    expect(screen.getByTestId('pile-carousel-selected-mark')).toBeInTheDocument();
    expect(screen.getByTestId('pile-size')).toHaveTextContent('3 cards');
    await act(async () => {
      fireEvent.click(within(carousel).getByRole('button', { name: 'Close eligible personnel' }));
    });
    expect(screen.queryByTestId('pile-carousel')).toBeNull();
    expect(screen.getByTestId('dilemma-resolve-preview')).toHaveTextContent('Stops 1');
    expect(screen.getByTestId('dilemma-resolve-preview').tagName).toBe('SPAN');
    const resolve = screen.getByTestId('dilemma-resolve');
    expect(resolve).toBeEnabled();
    await act(async () => {
      fireEvent.click(resolve);
    });
    expect(findInstanceAnywhere(savedTable('bot-resolve-pattern'), middle)?.instance.stopped).toBe(true);
  });

  it('opens only the personnel Covert Extraction allows', async () => {
    leanIn();
    mockSearchParamsValue = new URLSearchParams('fixture=bot-resolve-choice&reset=1&menu=0');
    await renderPage();
    const table = savedTable('bot-resolve-choice');
    const crew = (table.missions[2].ships[0].crew ?? []).filter((c) => c.card.type === 'personnel');
    const allowed = crew
      .map((c) => c.id)
      .filter((id) => {
        const r = botResolveOf(table, undefined, [id]);
        return r.resolvable && !r.pending;
      });
    expect(allowed.length).toBeGreaterThan(0);
    expect(allowed.length).toBeLessThan(crew.length);

    const carousel = await openChoice();
    expect(within(carousel).getByRole('heading')).toHaveTextContent('Choose 1 personnel to be stopped');
    expect([...(await carouselIds())].sort()).toEqual([...allowed].sort());
  });

  it('keeps the preview a label in the flat attempt layout', async () => {
    localStorage.setItem(PILE_CAROUSEL_KEY, 'true');
    mockSearchParamsValue = new URLSearchParams('fixture=bot-resolve-pattern&reset=1&menu=0');
    await renderPage();
    expect(screen.getByTestId('attempt-layout')).toBeInTheDocument();
    expect(screen.getByTestId('dilemma-resolve-preview').tagName).toBe('SPAN');
  });

  it('shows the flat attempt layout with the lean stored on and the carousel off', async () => {
    localStorage.setItem(LEAN_IN_KEY, 'true');
    localStorage.setItem(PILE_CAROUSEL_KEY, 'false');
    mockSearchParamsValue = new URLSearchParams('fixture=bot-resolve-pattern&reset=1&menu=0');
    await renderPage();
    expect(screen.getByTestId('attempt-layout')).toBeInTheDocument();
    expect(screen.queryByTestId('lean-stack')).toBeNull();
    expect(screen.getByTestId('dilemma-resolve-preview').tagName).toBe('SPAN');
  });
});
