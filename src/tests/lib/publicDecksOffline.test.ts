import {
  CHAMPIONSHIP_DECKS_INDEX_URL,
  isPublicDeckPath,
  staleChampionshipFiles,
} from '../../app/decks/practice/offlineCache';
import {
  LAST_SESSION_EMAIL_KEY,
  championshipFilterEmail,
  rememberSessionEmail,
  rememberedSessionEmail,
  warmPublicDecks,
} from '../../lib/publicDecksOffline';

describe('the public decks offline (#2256)', () => {
  beforeEach(() => localStorage.clear());

  it('the worker caches the public deck paths and nothing else', () => {
    expect(isPublicDeckPath('/beginner-decks/index.json')).toBe(true);
    expect(isPublicDeckPath('/beginner-decks/Some%20Deck.txt')).toBe(true);
    expect(isPublicDeckPath('/api/championship-decks')).toBe(true);
    expect(isPublicDeckPath('/api/championship-decks/A%20Deck.txt')).toBe(true);
    expect(isPublicDeckPath('/api/championship-decks-other')).toBe(false);
    expect(isPublicDeckPath('/api/drive')).toBe(false);
  });

  it('a new Championship index drops the cached files it no longer lists', () => {
    const kept = `${CHAMPIONSHIP_DECKS_INDEX_URL}/${encodeURIComponent('Kept Deck – é.txt')}`;
    const dropped = `${CHAMPIONSHIP_DECKS_INDEX_URL}/${encodeURIComponent('Hidden Deck.txt')}`;
    expect(staleChampionshipFiles(
      [CHAMPIONSHIP_DECKS_INDEX_URL, kept, dropped, '/beginner-decks/x.txt'],
      ['Kept Deck – é.txt'],
    )).toEqual([dropped]);
  });

  it('remembers the email of the last online session', () => {
    expect(rememberedSessionEmail()).toBe('');
    rememberSessionEmail('early@example.com');
    expect(localStorage.getItem(LAST_SESSION_EMAIL_KEY)).toBe('early@example.com');
    expect(rememberedSessionEmail()).toBe('early@example.com');
  });

  it('the Championship filter uses the remembered email only offline with no session', () => {
    expect(championshipFilterEmail('', false, 'early@example.com')).toBe('early@example.com');
    expect(championshipFilterEmail('', true, 'early@example.com')).toBe('');
    expect(championshipFilterEmail('now@example.com', false, 'early@example.com')).toBe('now@example.com');
  });

  it('warms both indexes and every file they list', async () => {
    const fetchMock = jest.fn((url: string) => {
      if (url === '/beginner-decks/index.json') {
        return Promise.resolve({ ok: true, json: () => Promise.resolve([{ file: 'B 1.txt' }]) });
      }
      if (url === '/api/championship-decks') {
        return Promise.resolve({ ok: true, json: () => Promise.resolve([{ file: 'C 1.txt' }, { file: 'C 2.txt' }]) });
      }
      return Promise.resolve({ ok: true, text: () => Promise.resolve('') });
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    await warmPublicDecks();
    expect(fetchMock.mock.calls.map(([url]) => url).sort()).toEqual([
      '/api/championship-decks',
      '/api/championship-decks/C%201.txt',
      '/api/championship-decks/C%202.txt',
      '/beginner-decks/B%201.txt',
      '/beginner-decks/index.json',
    ]);
  });
});
