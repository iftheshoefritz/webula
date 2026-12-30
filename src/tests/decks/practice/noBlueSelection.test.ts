import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

// #3131: green (`accent`) marks every selected item on the practice table, so no module of the practice table, nor
// the shared `ChoiceOption`, uses a blue Tailwind class.

const BLUE = /\b(?:bg|border|text|ring|from|to|via|outline|fill|stroke|shadow|divide|decoration|accent|caret)-blue-\d/;

function modulesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return modulesUnder(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('the practice table has no blue class', () => {
  const files = [...modulesUnder(join(__dirname, '../../../app/decks/practice')), join(__dirname, '../../../components/ChoiceOption.tsx')];

  it('reads the modules', () => {
    expect(files.length).toBeGreaterThan(20);
    expect(files.some((f) => f.endsWith('ResolvingPanel.tsx'))).toBe(true);
  });

  it.each(files)('%s has no blue class', (file) => {
    const blue = readFileSync(file, 'utf8')
      .split('\n')
      .filter((line) => BLUE.test(line));
    expect(blue).toEqual([]);
  });
});
