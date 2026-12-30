import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import ts from 'typescript';
import { DEFINITIONS_BY_SET } from '../../lib/cards';
import { cardSlugOf } from '../../lib/cards/slug';

// Issue #2265: the layout of `src/lib/cards/`. A folder per set holds one file per card, named by the slug of its
// title, a `shared.ts` for the helpers several of its cards use, and an `index.ts` that lists every card file once.
// `cardDefinitions.test.ts` pins each definition to the set of its first row in the card data; this test pins the
// folder to that set.

const CARDS = join(__dirname, '..', '..', 'lib', 'cards');
/** The modules at the top of the folder: the shared helpers, the model, the slug rule and the index. */
const TOP_LEVEL = [
  'actionAbilities.ts',
  'costAbilities.ts',
  'effectAbilities.ts',
  'index.ts',
  'missionAbilities.ts',
  'model.ts',
  'modifierAbilities.ts',
  'placeAbilities.ts',
  'slug.ts',
];
const NOT_CARDS = new Set(['index.ts', 'shared.ts']);

const sourceOf = (file: string) => ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);

/** The titles of the `defineCard` calls in `file`. */
function definedTitles(file: string): string[] {
  const titles: string[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'defineCard') {
      const t = n.arguments[0];
      titles.push(ts.isStringLiteralLike(t) ? t.text : `<not a literal: ${t.getText()}>`);
    }
    ts.forEachChild(n, visit);
  };
  visit(sourceOf(file));
  return titles;
}

/** The relative modules `index.ts` imports, in order. */
const importsOf = (file: string): string[] =>
  sourceOf(file).statements.flatMap((s) =>
    ts.isImportDeclaration(s) && ts.isStringLiteral(s.moduleSpecifier) && s.moduleSpecifier.text.startsWith('./')
      ? [s.moduleSpecifier.text.slice(2)]
      : [],
  );

const folders = readdirSync(CARDS).filter((f) => statSync(join(CARDS, f)).isDirectory());
const cardFilesOf = (folder: string) => readdirSync(join(CARDS, folder)).filter((f) => f.endsWith('.ts') && !NOT_CARDS.has(f));

describe('the card definition files', () => {
  it('leaves at the top of the folder no file but the shared modules', () => {
    expect(readdirSync(CARDS).filter((f) => f.endsWith('.ts'))).toEqual(TOP_LEVEL);
  });

  it('has one folder per set of DEFINITIONS_BY_SET, named by the set in lower case', () => {
    expect(folders.sort()).toEqual(
      Object.keys(DEFINITIONS_BY_SET)
        .map((s) => s.toLowerCase())
        .sort(),
    );
  });

  it('holds one defineCard call per card file, in the file named by the slug of its title', () => {
    for (const folder of folders)
      for (const f of cardFilesOf(folder)) {
        const titles = definedTitles(join(CARDS, folder, f));
        expect([folder, f, titles.length]).toEqual([folder, f, 1]);
        expect([folder, f]).toEqual([folder, `${cardSlugOf(titles[0])}.ts`]);
      }
  });

  it('holds no defineCard call in a set index or a shared module', () => {
    for (const folder of folders)
      for (const f of NOT_CARDS)
        if (readdirSync(join(CARDS, folder)).includes(f))
          expect([folder, f, definedTitles(join(CARDS, folder, f))]).toEqual([folder, f, []]);
  });

  it("lists every card file of a folder once in the folder's index, and the set's definitions in that order", () => {
    for (const [set, defs] of Object.entries(DEFINITIONS_BY_SET)) {
      const folder = set.toLowerCase();
      const listed = importsOf(join(CARDS, folder, 'index.ts')).filter((m) => m !== 'shared');
      expect([folder, [...listed].sort()]).toEqual([
        folder,
        cardFilesOf(folder)
          .map((f) => f.slice(0, -3))
          .sort(),
      ]);
      expect([folder, new Set(listed).size]).toEqual([folder, listed.length]);
      expect([folder, defs.map((d) => cardSlugOf(d.title))]).toEqual([folder, listed]);
    }
  });
});
