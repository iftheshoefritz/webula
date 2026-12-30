// The one dialog frame (#3129): only the shared `Dialog` renders a modal backdrop, so every dialog closes, sizes
// and scrolls the same way. The test reads every module of `src/` but the tests, and fails on one that names
// `LAYER_MODAL_BACKDROP` other than the layer list, the dialog, and the files of `ALLOWED`.

import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

const ROOT = join(__dirname, '..', '..');

const OWNERS = ['src/lib/layers.ts', 'src/components/Dialog.tsx'];

/** The files that still draw a backdrop of their own, each with the issue that moves it onto `Dialog`. */
const ALLOWED = new Map<string, string>([['src/components/drivePicker/DriveModalShell.tsx', '#3130 moves the deck builder onto Dialog']]);

function modules(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'tests' ? [] : modules(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

function strayBackdrops(files: { path: string; text: string }[]): string[] {
  return files
    .filter(({ path, text }) => text.includes('LAYER_MODAL_BACKDROP') && !OWNERS.includes(path) && !ALLOWED.has(path))
    .map(({ path }) => path);
}

describe('The one dialog frame (#3129)', () => {
  const files = modules(join(ROOT, 'src')).map((path) => ({
    path: relative(ROOT, path).split('\\').join('/'),
    text: readFileSync(path, 'utf8'),
  }));

  it('scans the dialog and the layers', () => {
    const paths = files.map((f) => f.path);
    for (const owner of OWNERS) expect(paths).toContain(owner);
    for (const path of ALLOWED.keys()) expect(paths).toContain(path);
  });

  it('names LAYER_MODAL_BACKDROP in no other module', () => {
    expect(strayBackdrops(files)).toEqual([]);
  });

  it('fails on a stray use', () => {
    const stray = { path: 'src/app/decks/practice/Stray.tsx', text: "import { LAYER_MODAL_BACKDROP } from '../../../lib/layers';" };
    expect(strayBackdrops([...files, stray])).toEqual([stray.path]);
  });
});
