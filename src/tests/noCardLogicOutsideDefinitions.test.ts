// Card logic only in its definition (#2105, the check of #2096): a card's behaviour lives in its `defineCard`
// block in `src/lib/cards/`, or for a dilemma in its pile model in `src/lib/dilemmaBot/pile/titles/`, and no
// other module names a card. The test parses every module of `src/` with the TypeScript compiler, so comments
// and JSX text drop out, and fails on a string literal that equals a card's title or its full name
// ("Title: Subtitle"), in any case and with any version suffix, or on the argument of a `.startsWith(…)` that
// a title starts with (`startsWith('Chula')`). It holds no list of files beyond the definitions, the tests and
// the deck data of the fixtures: a literal that is also an ordinary word goes on `WORDS`, with its reason.

import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import ts from 'typescript';
import { cardTitleOf } from '../lib/cardTitle';
import { SETS, SHIP_CLASSES, SPECIES } from '../lib/missionRequirements';

const ROOT = join(__dirname, '..', '..');

/** The paths that hold card definitions, tests or deck data, scanned not at all. */
const SKIPPED = [
  'src/lib/cards/',
  'src/lib/dilemmaBot/pile/titles/',
  'src/tests/',
  'src/lib/practiceDeck.ts',
  'src/lib/trekccImportFixture.ts',
];

/** The modules whose fixture constants deal a fixture's table: only those declarations are skipped. */
const FIXTURE_MODULES = ['src/app/decks/practice/attempt.ts', 'src/app/decks/practice/tableReducer.ts'];
const isFixtureConstant = (name: string) => /^FIXTURE_|_FIXTURES?$/.test(name);

/**
 * The literals that equal a card title and are not a card: each word with the reason it is in the code.
 * A set, a ship class or a species of `missionRequirements.ts` that a card shares is accepted too.
 */
const WORDS = new Map<string, string>([
  ['escape', 'the key name of the keyboard handlers'],
  ['one', "a ship label tier ('three' | 'one' | 'none')"],
  ['first', 'a word of a UI string, `Resolve … first`'],
  ['revealed', 'a word of the log text'],
  ['rom', 'the Romulan affiliation code of the icon table'],
  ['earth', 'the old spend kind that the migration of `savedGame.ts` reads'],
]);
const CATEGORIES = new Set([...SETS.flatMap((s) => [s.label, s.value]), ...SHIP_CLASSES, ...SPECIES].map((v) => String(v).toLowerCase()));

const filesUnder = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : /\.tsx?$/.test(name) && !/\.d\.ts$/.test(name) ? [path] : [];
  });

/** The card titles and the full names of the card data, lowercased and less their version suffix. */
function cardNames(): Set<string> {
  const [header, ...rows] = readFileSync(join(ROOT, 'public/cards_with_processed_columns.txt'), 'utf8').split('\n');
  const columns = header.split('\t');
  const titleAt = columns.indexOf('Title');
  const subtitleAt = columns.indexOf('Subtitle');
  const unquote = (cell: string | undefined) =>
    (cell ?? '')
      .trim()
      .replace(/^"(.*)"$/, '$1')
      .trim();
  const names = new Set<string>();
  for (const row of rows) {
    const cells = row.split('\t');
    const title = unquote(cells[titleAt]);
    if (!title) continue;
    const subtitle = unquote(cells[subtitleAt]);
    names.add(normalised(title));
    if (subtitle) names.add(normalised(`${title}: ${subtitle}`));
  }
  return names;
}

const normalised = (text: string) => cardTitleOf(text.trim()).toLowerCase();

interface Hit {
  file: string;
  line: number;
  literal: string;
  title: string;
}

/** The literals of one module that name a card. */
function hitsIn(file: string, source: string, names: Set<string>, titles: string[]): Hit[] {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const hits: Hit[] = [];
  const fixtures = FIXTURE_MODULES.includes(file);
  const report = (node: ts.Node, literal: string, title: string) =>
    hits.push({ file, line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, literal, title });
  const check = (node: ts.Node, text: string) => {
    const name = normalised(text);
    if (!name || WORDS.has(name) || CATEGORIES.has(name)) return;
    if (names.has(name)) {
      report(node, text, name);
      return;
    }
    const call = node.parent;
    const isStartsWith =
      ts.isCallExpression(call) &&
      call.arguments[0] === node &&
      ts.isPropertyAccessExpression(call.expression) &&
      call.expression.name.text === 'startsWith';
    if (!isStartsWith) return;
    const prefix = text.trim().toLowerCase();
    const title = titles.find((t) => t === prefix || (t.startsWith(prefix) && /^[\s:,.'-]/.test(t.slice(prefix.length))));
    if (title) report(node, text, title);
  };
  const visit = (node: ts.Node) => {
    if (fixtures && ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && isFixtureConstant(node.name.text)) return;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) check(node, node.text);
    else if (ts.isTemplateExpression(node)) {
      check(node.head, node.head.text);
      for (const span of node.templateSpans) check(span.literal, span.literal.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return hits;
}

describe('card logic outside the card definitions (#2105)', () => {
  const names = cardNames();
  const titles = [...names];
  const sources = filesUnder(join(ROOT, 'src'))
    .map((path) => relative(ROOT, path).split('\\').join('/'))
    .filter((file) => !SKIPPED.some((skipped) => file.startsWith(skipped)));

  it('finds the card titles of the card data', () => {
    expect(names.has('quintessence')).toBe(true);
    expect(names.has('odo: curzon odo')).toBe(true);
    expect(sources.length).toBeGreaterThan(100);
  });

  it('flags a literal that is a title, a full name or a startsWith prefix, and not a comment', () => {
    const source = [
      "// if (title === 'Quintessence')",
      "if (title === 'Quintessence') {}",
      "const a = 'Sylvia *VP';",
      "const b = name.startsWith('Chula');",
      'const c = `Odo: Curzon Odo`;',
      "const d = 'Escape';",
    ].join('\n');
    expect(hitsIn('src/lib/example.ts', source, names, titles).map((h) => `${h.line} ${h.title}`)).toEqual([
      '2 quintessence',
      '3 sylvia',
      expect.stringMatching(/^4 chula/),
      '5 odo: curzon odo',
    ]);
  });

  it('finds no card title in a module outside the definitions, the tests and the deck data', () => {
    const hits = sources.flatMap((file) => hitsIn(file, readFileSync(join(ROOT, file), 'utf8'), names, titles));
    const report = hits.map((h) => `${h.file}:${h.line}  '${h.literal}' = ${h.title}`).join('\n');
    expect(report).toBe('');
  });
});
