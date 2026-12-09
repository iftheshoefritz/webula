// The pages the service worker serves offline, and the key of each in its shell cache (#2254).
import { SHELL_PATHS, shellPathOf } from '../../app/decks/practice/offlineCache';

describe('shellPathOf', () => {
  it('serves the search, the deck builder and the practice table', () => {
    expect(SHELL_PATHS).toEqual(['/', '/decks', '/decks/practice']);
    for (const path of SHELL_PATHS) expect(shellPathOf(`https://webula.app${path}`)).toBe(path);
  });

  it('maps every query of a page to the page', () => {
    expect(shellPathOf('https://webula.app/?q=n:picard')).toBe('/');
    expect(shellPathOf('https://webula.app/decks?fixture=1')).toBe('/decks');
    expect(shellPathOf('https://webula.app/decks/practice?fixture=piles&reset=1&menu=0')).toBe('/decks/practice');
    expect(shellPathOf(new URL('https://webula.app/decks?share=abc#top'))).toBe('/decks');
  });

  it('takes a path with no origin', () => {
    expect(shellPathOf('/decks?fixture=1')).toBe('/decks');
  });

  it('serves no other page offline', () => {
    expect(shellPathOf('https://webula.app/stats')).toBeNull();
    expect(shellPathOf('https://webula.app/decks/')).toBeNull();
    expect(shellPathOf('https://webula.app/playtest/admin')).toBeNull();
    expect(shellPathOf('https://webula.app/privacy')).toBeNull();
  });
});
