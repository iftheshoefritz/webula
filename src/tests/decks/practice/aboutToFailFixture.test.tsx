// `?fixture=about-to-fail` (#2196) deals an attempt in facing at Archer IV Survey New World, in place of Moab IV, with
// Five of Twelve Secondary Adjunct of Trimatrix 942 in the away team that attempts it.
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
import { render, act } from '@testing-library/react';
import PracticeDrawPage from '../../../app/decks/practice/PracticeTable';

describe('?fixture=about-to-fail (#2196)', () => {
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

  it('deals Archer IV in the attempted slot and Five of Twelve in the away team of the attempt', async () => {
    mockSearchParamsValue = new URLSearchParams('fixture=about-to-fail&reset=1&menu=0');
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    const saved = JSON.parse(localStorage.getItem('practiceGame:fixture=about-to-fail')!);
    const nameOf = (c: { key: string }) => saved.dealtDeck[c.key].row.originalName;
    const attempt = saved.table.attempt;
    expect(attempt).toMatchObject({ missionIndex: 0, phase: 'face', personnel: 21 });
    expect(attempt.shipId).toBeUndefined();
    const slot = saved.table.missions[0];
    expect(nameOf(slot.mission)).toBe('Archer IV Survey New World');
    expect(slot.awayTeam.map(nameOf)).toContain('Five of Twelve Secondary Adjunct of Trimatrix 942');
    expect(saved.table.missions[2].ships[0].crew.map(nameOf)).not.toContain('Five of Twelve Secondary Adjunct of Trimatrix 942');
    expect(saved.table.dilemmaStack).toHaveLength(4);
  });
});
