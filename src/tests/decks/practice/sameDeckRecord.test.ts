// The record that stands for the builder's deck when the builder's deck is not available offline
// (#2285): by Drive file id, by name with no Drive id on either side, never a bot-only record.
jest.mock('posthog-js', () => ({
  __esModule: true,
  default: { capture: jest.fn(), init: jest.fn() },
}));

import { OfflineDeck, sameDeckRecord } from '../../../app/decks/practice/offlineDecks';

const record = (fingerprint: string, name: string, extra: Partial<OfflineDeck> = {}): OfflineDeck => ({
  fingerprint,
  name,
  deck: {},
  urls: [],
  bytes: 0,
  dataVersion: '',
  savedAt: '2026-12-01T00:00:00.000Z',
  ...extra,
});

describe('sameDeckRecord (#2285)', () => {
  const klingons = record('k', 'My Klingons', { driveFileId: 'drive-k' });
  const romulans = record('r', 'My Romulans', { driveFileId: 'drive-r' });
  const local = record('l', 'Local deck');

  it('matches the record of the builder\'s Drive file', () => {
    expect(sameDeckRecord([romulans, klingons, local], { driveFileId: 'drive-k', title: 'Renamed' })).toBe(klingons);
  });

  it('matches by name only when neither side has a Drive id', () => {
    expect(sameDeckRecord([klingons, local], { driveFileId: null, title: 'Local deck' })).toBe(local);
    expect(sameDeckRecord([klingons, local], { driveFileId: null, title: 'My Klingons' })).toBeUndefined();
    expect(sameDeckRecord([klingons, local], { driveFileId: 'drive-x', title: 'Local deck' })).toBeUndefined();
  });

  it('never matches a bot-only record', () => {
    const botOnly = record('b', 'Local deck', { botOnly: true });
    const botOnlyDrive = record('bd', 'My Klingons', { botOnly: true, driveFileId: 'drive-k' });
    expect(sameDeckRecord([botOnly, botOnlyDrive], { title: 'Local deck' })).toBeUndefined();
    expect(sameDeckRecord([botOnly, botOnlyDrive], { driveFileId: 'drive-k' })).toBeUndefined();
  });

  it('matches no record of another deck, nor a builder deck with no title', () => {
    expect(sameDeckRecord([klingons, local], { title: 'Another deck' })).toBeUndefined();
    expect(sameDeckRecord([klingons, local], { driveFileId: 'drive-other' })).toBeUndefined();
    expect(sameDeckRecord([local], { title: '' })).toBeUndefined();
  });
});
