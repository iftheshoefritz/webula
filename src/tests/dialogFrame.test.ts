// The one dialog frame (#3129): only the shared `Dialog` renders a modal backdrop, so every dialog closes, sizes
// and scrolls the same way. The test reads every module of `src/` but the tests, and fails on one that names
// `LAYER_MODAL_BACKDROP` other than the layer list, the dialog, and the files of `ALLOWED`.
//
// Since #3155 it also fails on a backdrop of any layer: a JSX tag that covers the whole of its box (`inset-0`) and
// closes on a tap (`onClick`), in a file other than `FrameParts.tsx` (the backdrop of `Dialog` and `Popover`) and the
// files of `OWN_BACKDROPS`. A new view that closes on a tap outside renders through `Dialog` or `Popover`.

import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

const ROOT = join(__dirname, '..', '..');

const OWNERS = ['src/lib/layers.ts', 'src/components/Dialog.tsx'];

/** The files that still draw a backdrop of their own, each with the issue that moves it onto `Dialog`. */
const ALLOWED = new Map<string, string>([]);

const BACKDROP_OWNERS = ['src/components/FrameParts.tsx'];

/** The files that keep a tap-to-close element of their own, each with the reason. */
const OWN_BACKDROPS = new Map<string, string>([
  ['src/app/decks/practice/CardHand.tsx', 'the open hand: a press on its backdrop also holds the card under it, for a preview'],
  ['src/app/decks/practice/CardListPanel.tsx', 'the card list panel: a press on its backdrop also starts a box selection'],
  ['src/app/decks/practice/PileCarousel.tsx', 'the carousel of a pile: a full-screen view of the cards, not a box'],
  ['src/app/decks/practice/DilemmaStack.tsx', 'not a backdrop: the button covers the card-sized box of the dilemma stack'],
  ['src/components/CardPreviewModal.tsx', "the deck builder's large card, which fills the screen"],
]);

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

/** The opening JSX tags of `text` that hold `inset-0` and an `onClick`. */
function tapToCloseTags(text: string): string[] {
  const tags: string[] = [];
  for (let at = text.indexOf('inset-0'); at >= 0; at = text.indexOf('inset-0', at + 1)) {
    let start = text.lastIndexOf('<', at);
    while (start > 0 && !/[A-Za-z]/.test(text[start + 1])) start = text.lastIndexOf('<', start - 1);
    if (start < 0) continue;
    // The end of the tag: the first `>` outside braces that is not an arrow.
    let depth = 0;
    let end = start;
    for (; end < text.length; end++) {
      const c = text[end];
      if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0 && text[end - 1] !== '=') break;
    }
    const tag = text.slice(start, end);
    if (end > at && /\bonClick\b/.test(tag)) tags.push(tag);
  }
  return tags;
}

function strayTapToClose(files: { path: string; text: string }[]): string[] {
  return files
    .filter(({ path, text }) => !BACKDROP_OWNERS.includes(path) && !OWN_BACKDROPS.has(path) && tapToCloseTags(text).length > 0)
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

  it('draws a tap-to-close backdrop in no other module (#3155)', () => {
    for (const path of [...BACKDROP_OWNERS, ...OWN_BACKDROPS.keys()]) expect(files.map((f) => f.path)).toContain(path);
    expect(strayTapToClose(files)).toEqual([]);
    for (const path of OWN_BACKDROPS.keys()) expect(tapToCloseTags(files.find((f) => f.path === path)!.text)).not.toEqual([]);
  });

  it('fails on a backdrop of its own, on any layer (#3155)', () => {
    const stray = {
      path: 'src/app/decks/practice/Stray.tsx',
      text: 'const Stray = ({ onClose }) => <div className={`fixed inset-0 ${LAYER_TRIGGER_OFFERS}`} onClick={() => onClose()} />;',
    };
    expect(strayTapToClose([...files, stray])).toEqual([stray.path]);
  });
});
