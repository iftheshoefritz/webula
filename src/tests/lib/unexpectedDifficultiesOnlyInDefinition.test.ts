// Card logic only in its definition (#2113, part 2 of #2100): no interpreter names Unexpected Difficulties. Its
// definition is in `src/lib/cards/en.ts`; the old save flag `botUsedUnexpectedDifficulties` survives only as a
// migration on load, in `savedGame.ts`, as does the pile flag of before #1906 (`migratedBotPile` in `botPiles.ts`),
// and the deck import fixture lists the card as deck data.

import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

const ROOT = join(__dirname, '..', '..', '..');
const filesUnder = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : /\.tsx?$/.test(name) ? [path] : [];
  });
const sources = ['src/app', 'src/lib'].flatMap((dir) => filesUnder(join(ROOT, dir))).map((path) => relative(ROOT, path));

describe('Unexpected Difficulties outside its definition (#2113)', () => {
  it('is named by no file of src/app or src/lib but its definition, the migrations and the import fixture', () => {
    const naming = sources.filter((path) =>
      /Unexpected ?Difficulties|UNEXPECTED_DIFFICULTIES/i.test(readFileSync(join(ROOT, path), 'utf8')),
    );
    expect(naming.filter((path) => !/^src\/lib\/cards\//.test(path))).toEqual([
      'src/app/decks/practice/savedGame.ts',
      'src/lib/dilemmaBot/botPiles.ts',
      'src/lib/trekccImportFixture.ts',
    ]);
  });

  it('keeps the old save flag only as the migration of savedGame.ts', () => {
    const saved = readFileSync(join(ROOT, 'src/app/decks/practice/savedGame.ts'), 'utf8');
    expect(saved.match(/botUsedUnexpectedDifficulties/g)).toHaveLength(3);
    expect(saved).toMatch(/delete \(table as \{ botUsedUnexpectedDifficulties\?: unknown \}\)\.botUsedUnexpectedDifficulties;/);
  });
});
