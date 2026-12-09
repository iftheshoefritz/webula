// The worker's rule for the one stored copy of the card data (#2253).
import { cardDataChanged, versionOf } from '../../app/decks/practice/offlineCache';

const headers = (init: Record<string, string>) => new Headers(init);

describe('cardDataChanged', () => {
  it('stores an answer when there is no stored copy', () => {
    expect(cardDataChanged(headers({ ETag: '"a"' }), undefined)).toBe(true);
  });

  it('stores nothing when the version is the same', () => {
    expect(cardDataChanged(headers({ ETag: '"a"' }), headers({ ETag: '"a"' }))).toBe(false);
    const date = 'Tue, 01 Dec 2026 10:00:00 GMT';
    expect(cardDataChanged(headers({ 'Last-Modified': date }), headers({ 'Last-Modified': date }))).toBe(false);
  });

  it('replaces the stored copy when the version changed', () => {
    expect(cardDataChanged(headers({ ETag: '"b"' }), headers({ ETag: '"a"' }))).toBe(true);
  });

  it('stores an answer that names no version', () => {
    expect(cardDataChanged(headers({}), headers({}))).toBe(true);
  });

  it('reads the ETag first, then the Last-Modified', () => {
    expect(versionOf(headers({ ETag: '"a"', 'Last-Modified': 'x' }))).toBe('"a"');
    expect(versionOf(headers({ 'Last-Modified': 'x' }))).toBe('x');
    expect(versionOf(undefined)).toBe('');
  });
});
