// The deck builder's dialogs take their colours from the theme (#3130): no stock Tailwind `gray-*` or `blue-*`.
// `DeckBuilderClient.tsx` holds three of them inline, and its other parts are out of scope, so the test reads only
// the source of those three dialogs there, from the share warning to the end of the import results.

import { readFileSync } from 'fs';
import { join } from 'path';

const ROOT = join(__dirname, '..', '..');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');
const STOCK = /\b(?:[a-z-]+:)*(?:bg|text|border|ring|from|to)-(?:gray|blue)-\d+/g;

describe("the deck builder's dialogs use the theme colours (#3130)", () => {
  const client = read('src/components/DeckBuilderClient.tsx');
  const start = client.indexOf('{pendingShareWarning && (');
  const sources: [string, string][] = [
    ['src/components/SaveAsDialog.tsx', read('src/components/SaveAsDialog.tsx')],
    ['src/components/DrivePickerModal.tsx', read('src/components/DrivePickerModal.tsx')],
    ['src/components/DriveConflictDialog.tsx', read('src/components/DriveConflictDialog.tsx')],
    ['src/components/drivePicker/DriveModalShell.tsx', read('src/components/drivePicker/DriveModalShell.tsx')],
    ['DeckBuilderClient.tsx, its dialogs', client.slice(start)],
  ];

  it('finds the inline dialogs', () => {
    expect(start).toBeGreaterThan(0);
    expect(client.slice(start)).toContain('Importing decks from disk');
  });

  it.each(sources)('%s names no gray-* or blue-* class', (_, text) => {
    expect(text.match(STOCK) ?? []).toEqual([]);
  });

  it('catches a stock colour', () => {
    expect('className="bg-gray-800 hover:bg-blue-500"'.match(STOCK)).toEqual(['bg-gray-800', 'hover:bg-blue-500']);
  });
});
