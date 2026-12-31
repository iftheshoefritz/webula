// The layers of the game (#2214, #2219): the game model (`src/app/decks/practice/game/`), the record of the
// game (`game/record/`) and the text of the game log (`gameLogText.ts`). The text only reports: the model,
// the record, the rules modules and `src/lib/` never import it, directly or through another module. The
// record never imports the model, but for the registry of the instruction kinds' game halves (#3217), which holds the
// check of a moved kind's record beside its kind. The test parses the imports of every module of `src/` with the TypeScript
// compiler and follows them.

import { readdirSync, readFileSync, statSync } from 'fs';
import { dirname, join, relative, resolve } from 'path';
import ts from 'typescript';

const ROOT = join(__dirname, '..', '..', '..', '..');
const PRACTICE = 'src/app/decks/practice/';
const TEXT = `${PRACTICE}gameLogText.ts`;

/** The rules modules beside the model: they read the record or the model, never the text. */
const RULES = ['triggers.ts', 'timing.ts', 'attemptAbilities.ts', 'gameEvents.ts', 'completionEffects.ts'].map((f) => PRACTICE + f);

const isModel = (path: string) => path.startsWith(`${PRACTICE}game/`);
const isRecord = (path: string) => path.startsWith(`${PRACTICE}game/record/`);
const RECORD_REGISTRY = `${PRACTICE}game/instructions/index.ts`;
const mustNotReachText = (path: string) => isModel(path) || RULES.includes(path) || path.startsWith('src/lib/');

interface Import {
  to: string;
  typeOnly: boolean;
}

const EXTENSIONS = ['.ts', '.tsx', '/index.ts', '/index.tsx'];

function resolveSpecifier(from: string, specifier: string, exists: (path: string) => boolean): string | null {
  if (!specifier.startsWith('.')) return null;
  const base = relative(ROOT, resolve(ROOT, dirname(from), specifier));
  if (exists(base) && /\.tsx?$/.test(base)) return base;
  return EXTENSIONS.map((e) => base + e).find(exists) ?? null;
}

/** The modules of `src/` that a module's source imports or re-exports, and whether only its types. */
function importsOf(path: string, source: string, exists: (path: string) => boolean): Import[] {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, false, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: Import[] = [];
  const add = (specifier: ts.Expression | undefined, typeOnly: boolean) => {
    if (!specifier || !ts.isStringLiteral(specifier)) return;
    const to = resolveSpecifier(path, specifier.text, exists);
    if (to) out.push({ to, typeOnly });
  };
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      const named = clause?.namedBindings && ts.isNamedImports(clause.namedBindings) ? clause.namedBindings.elements : null;
      const typeOnly = !!clause && (clause.isTypeOnly || (!clause.name && !!named && named.length > 0 && named.every((e) => e.isTypeOnly)));
      add(node.moduleSpecifier, typeOnly);
    } else if (ts.isExportDeclaration(node)) {
      add(node.moduleSpecifier, node.isTypeOnly);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      add(node.arguments[0], false);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return out;
}

/** The modules a module reaches through its imports, itself left out. */
function reachable(graph: Map<string, Import[]>, start: string): Set<string> {
  const seen = new Set<string>();
  const stack = [start];
  while (stack.length) {
    const path = stack.pop()!;
    for (const { to } of graph.get(path) ?? []) {
      if (!seen.has(to)) {
        seen.add(to);
        stack.push(to);
      }
    }
  }
  return seen;
}

/** Each module that breaks a rule of the layers, with the rule. */
function layerViolations(graph: Map<string, Import[]>): string[] {
  const out: string[] = [];
  for (const [path, imports] of graph) {
    if (mustNotReachText(path) && reachable(graph, path).has(TEXT)) out.push(`${path} reaches ${TEXT}`);
    if (isRecord(path)) {
      for (const { to, typeOnly } of imports) {
        if (isModel(to) && !isRecord(to) && to !== RECORD_REGISTRY && !typeOnly) out.push(`${path} imports the model ${to}`);
      }
    }
  }
  return out;
}

const walk = (dir: string): string[] =>
  readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    if (statSync(join(ROOT, path)).isDirectory()) return walk(path);
    return /\.tsx?$/.test(name) && !name.endsWith('.d.ts') ? [path] : [];
  });

const exists = (path: string) => {
  try {
    return statSync(join(ROOT, path)).isFile();
  } catch {
    return false;
  }
};

const sourceGraph = (): Map<string, Import[]> =>
  new Map(
    walk('src')
      .filter((p) => !p.startsWith('src/tests/'))
      .map((p) => [p, importsOf(p, readFileSync(join(ROOT, p), 'utf8'), exists)]),
  );

describe('the layers of the game', () => {
  it('finds the model, the record and the text', () => {
    const graph = sourceGraph();
    expect(graph.has(TEXT)).toBe(true);
    expect(graph.has(`${PRACTICE}game/gameReducer.ts`)).toBe(true);
    expect(graph.has(`${PRACTICE}game/record/entries.ts`)).toBe(true);
    for (const rule of RULES) expect(graph.has(rule)).toBe(true);
  });

  it('keeps the text of the log out of the model, the record, the rules and src/lib', () => {
    expect(layerViolations(sourceGraph())).toEqual([]);
  });

  it('keeps no gameLog.ts', () => {
    expect(exists(`${PRACTICE}gameLog.ts`)).toBe(false);
  });

  describe('the check', () => {
    const files = new Set([
      TEXT,
      `${PRACTICE}game/gameReducer.ts`,
      `${PRACTICE}game/record/facts.ts`,
      `${PRACTICE}triggers.ts`,
      `${PRACTICE}helper.ts`,
      'src/lib/useLimit.ts',
    ]);
    const has = (path: string) => files.has(path);
    const graphOf = (sources: Record<string, string>) => new Map([...files].map((p) => [p, importsOf(p, sources[p] ?? '', has)]));

    it('fails when a rules module imports the text', () => {
      const graph = graphOf({ [`${PRACTICE}triggers.ts`]: "import { gameLogText } from './gameLogText';" });
      expect(layerViolations(graph)).toEqual([`${PRACTICE}triggers.ts reaches ${TEXT}`]);
    });

    it('fails when a module of the model reaches the text through another module', () => {
      const graph = graphOf({
        [`${PRACTICE}game/gameReducer.ts`]: "import { help } from '../helper';",
        [`${PRACTICE}helper.ts`]: "export { logEntryText } from './gameLogText';",
      });
      expect(layerViolations(graph)).toEqual([`${PRACTICE}game/gameReducer.ts reaches ${TEXT}`]);
    });

    it('fails when src/lib or the record imports the text, even only its types', () => {
      const graph = graphOf({
        'src/lib/useLimit.ts': "import type { SegmentCounters } from '../app/decks/practice/gameLogText';",
        [`${PRACTICE}game/record/facts.ts`]: "import { placeText } from '../../gameLogText';",
      });
      expect(layerViolations(graph).sort()).toEqual([
        `${PRACTICE}game/record/facts.ts reaches ${TEXT}`,
        `src/lib/useLimit.ts reaches ${TEXT}`,
      ]);
    });

    it('fails when the record imports the model, but not for its types alone', () => {
      expect(layerViolations(graphOf({ [`${PRACTICE}game/record/facts.ts`]: "import { gameReducer } from '../gameReducer';" }))).toEqual([
        `${PRACTICE}game/record/facts.ts imports the model ${PRACTICE}game/gameReducer.ts`,
      ]);
      expect(layerViolations(graphOf({ [`${PRACTICE}game/record/facts.ts`]: "import type { GameState } from '../gameReducer';" }))).toEqual(
        [],
      );
    });

    it('lets the views import the text', () => {
      expect(layerViolations(graphOf({ [`${PRACTICE}helper.ts`]: "import { gameLogText } from './gameLogText';" }))).toEqual([]);
    });
  });
});
