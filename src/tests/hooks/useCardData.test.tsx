// The client's card data of `/` and `/decks` (#2253): the same rows as `loadCards()` for the same TSV,
// and "not available" when the fetch fails.
jest.mock('d3', () => ({
  tsvParse: (text: string) => {
    const lines = text.split('\n').filter(Boolean);
    if (lines.length < 2) return [];
    const headers = lines[0].split('\t');
    return lines.slice(1).map((line) => {
      const values = line.split('\t');
      return Object.fromEntries(headers.map((h, i) => [h, values[i] ?? '']));
    });
  },
}));
const mockReadFileSync = jest.fn();
jest.mock('fs', () => ({ readFileSync: (...args: unknown[]) => mockReadFileSync(...args) }));

import { renderHook, waitFor } from '@testing-library/react';
import { fetchCardData, resetCardDataForTests, useCardData } from '../../hooks/useCardData';
import { loadCards } from '../../lib/loadCards';
import { CARD_DATA_URL } from '../../app/decks/practice/offlineCache';

const TSV = [
  ['Name', 'Title', 'Subtitle', 'CollectorsInfo', 'Type', 'Keywords', 'ImageFile', 'Mission', 'DilemmaType'].join('\t'),
  ['Invented Officer', 'Invented Officer', '', '1R001', 'Personnel', 'U.S.S. Example', 'img1', '', ''].join('\t'),
  ['Invented Planet', 'Invented Planet', '', '1C002', 'Mission', '', 'front,back', 'Planet', ''].join('\t'),
].join('\n');

const answer = (text: string) => ({ ok: true, text: async () => text });

describe('the client card data', () => {
  beforeEach(() => {
    resetCardDataForTests();
    mockReadFileSync.mockReturnValue(TSV);
  });

  it('gives the same rows and columns as loadCards() for the same TSV', async () => {
    global.fetch = jest.fn().mockResolvedValue(answer(TSV)) as any;
    const set = await fetchCardData();
    expect(global.fetch).toHaveBeenCalledWith(CARD_DATA_URL);
    expect(set).toEqual(loadCards());
  });

  it('is null when the fetch rejects or answers an error', async () => {
    global.fetch = jest.fn().mockRejectedValue(new TypeError('Failed to fetch')) as any;
    expect(await fetchCardData()).toBeNull();
    global.fetch = jest.fn().mockResolvedValue({ ok: false, text: async () => '' }) as any;
    expect(await fetchCardData()).toBeNull();
  });

  it('is loading, then loaded', async () => {
    global.fetch = jest.fn().mockResolvedValue(answer(TSV)) as any;
    const { result } = renderHook(() => useCardData());
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('loaded'));
    expect(result.current.status === 'loaded' && result.current.data.map((r) => r.originalName)).toEqual([
      'Invented Officer',
      'Invented Planet',
    ]);
  });

  it('is not available when the fetch rejects, and tries again on the next mount', async () => {
    global.fetch = jest.fn().mockRejectedValue(new TypeError('Failed to fetch')) as any;
    const first = renderHook(() => useCardData());
    await waitFor(() => expect(first.result.current.status).toBe('unavailable'));
    global.fetch = jest.fn().mockResolvedValue(answer(TSV)) as any;
    const second = renderHook(() => useCardData());
    await waitFor(() => expect(second.result.current.status).toBe('loaded'));
  });

  it('fetches once for two pages', async () => {
    global.fetch = jest.fn().mockResolvedValue(answer(TSV)) as any;
    const first = renderHook(() => useCardData());
    await waitFor(() => expect(first.result.current.status).toBe('loaded'));
    const second = renderHook(() => useCardData());
    await waitFor(() => expect(second.result.current.status).toBe('loaded'));
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
});
