import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

// #1473: WebKit on iPadOS takes the table out of element fullscreen when the page shows a native dialog, so the
// practice table confirms with its in-page confirm (`TableConfirm.tsx`), never `window.confirm`,
// and tells with its notice (#3186), never `window.alert`.
const PRACTICE_DIR = join(__dirname, '../../../app/decks/practice');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const callsNativeDialog = (text: string) =>
  text
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .some((line) => /window\.(confirm|alert)\s*\(/.test(line));

describe('the practice table shows no native dialog (#1473)', () => {
  it('calls no window.confirm or window.alert', () => {
    const offenders = sourceFiles(PRACTICE_DIR).filter((path) => callsNativeDialog(readFileSync(path, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('finds a call, so the scan is not empty', () => {
    expect(sourceFiles(PRACTICE_DIR).length).toBeGreaterThan(10);
    expect(callsNativeDialog("  if (!window.confirm('Load?')) return;")).toBe(true);
    expect(callsNativeDialog('  if (refused) window.alert(`Cannot complete: ${refused}`);')).toBe(true);
    expect(callsNativeDialog('  // in place of `window.confirm(`')).toBe(false);
  });
});
