// Issue #2524: the bot's label on the faced dilemma (#1519) is worked out once per revealed card, but a change of who
// makes its selections works it out again. Rousing Reminiscence makes the bot's choice of The Oracle's Punishment
// random: the label then names the kept roll the Resolve stops, and an undo brings back the bot's choice.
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
import { render, screen, act, fireEvent } from '@testing-library/react';
import { getSession } from 'next-auth/react';
import PracticeDrawPage from '../../../app/decks/practice/PracticeTable';
import useDataFetching from '../../../hooks/useDataFetching';
import { cardData } from '../../fixtures/botFixtureTables';

const renderPage = async () => {
  await act(async () => {
    render(<PracticeDrawPage />);
  });
  await act(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  });
};

const click = async (el: HTMLElement) => {
  await act(async () => {
    fireEvent.click(el);
  });
};

const label = () => screen.getByTestId('dilemma-bot-label').getAttribute('aria-label');
const resolvePreview = () =>
  Array.from(document.querySelectorAll('button'))
    .map((b) => b.getAttribute('aria-label') ?? '')
    .find((t) => t.startsWith('Resolve:'));

describe("the bot's label after Rousing Reminiscence (#2524)", () => {
  beforeEach(() => {
    localStorage.clear();
    (useDataFetching as jest.Mock).mockReturnValue({ data: cardData, loading: false });
    (getSession as jest.Mock).mockResolvedValue(null);
  });

  it('names the kept roll after the use, and the bot’s choice again after an undo', async () => {
    mockSearchParamsValue = new URLSearchParams('fixture=bot-rousing&reset=1&menu=0');
    await renderPage();
    const chosen = label();
    expect(chosen).toMatch(/^Bot's choice: Chose /);
    const before = resolvePreview();

    await click(screen.getByRole('button', { name: 'Rousing Reminiscence', expanded: false }));
    await click(screen.getByRole('button', { name: /^The Oracle's Punishment: Opponent's choice is random/ }));
    expect(label()).toMatch(/^Bot's choice: Selected at random: /);
    expect(resolvePreview()).not.toBe(before);

    await click(screen.getByRole('button', { name: /^Undo: Rousing Reminiscence/ }));
    expect(label()).toBe(chosen);
    expect(resolvePreview()).toBe(before);
  });
});
