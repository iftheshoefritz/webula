// The classes of our own families are defined (#3128). Nothing defined `btn-secondary`, so 13 buttons that
// used it got no button style and no check said so. The test reads the class selectors of `globals.css` of
// the families below, then parses every `.tsx` module of `src/` with the TypeScript compiler, so comments and
// JSX text drop out (`page-view` in a sentence is no class), and fails on a whole token of a string literal or
// a template part that starts with a family prefix and that `globals.css` does not define. A variant prefix
// (`hover:`, `lg:`) and an important marker (`!px-2`) are stripped first. It holds no allowlist.

import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import ts from 'typescript';

const ROOT = join(__dirname, '..', '..');
const FAMILIES = ['btn-', 'input-', 'surface-', 'syntax-panel-', 'filter-chip-', 'page-'];
const inFamily = (name: string) => FAMILIES.some((prefix) => name.startsWith(prefix));

const filesUnder = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : /\.tsx$/.test(name) ? [path] : [];
  });

/** The class selectors of the families that a stylesheet defines. */
function definedClasses(css: string): Set<string> {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return new Set([...withoutComments.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]).filter(inFamily));
}

interface Hit {
  file: string;
  line: number;
  name: string;
}

/** The family classes of one module's string literals that `defined` lacks. */
function undefinedClassesIn(file: string, source: string, defined: Set<string>): Hit[] {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const hits: Hit[] = [];
  const check = (node: ts.Node, text: string) => {
    for (const token of text.split(/\s+/)) {
      const name = token.replace(/^.*:/, '').replace(/^!|!$/g, '');
      if (inFamily(name) && !defined.has(name))
        hits.push({ file, line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, name });
    }
  };
  const visit = (node: ts.Node) => {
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

describe('the classes of our own families are defined in globals.css (#3128)', () => {
  const defined = definedClasses(readFileSync(join(ROOT, 'src/styles/globals.css'), 'utf8'));
  const sources = filesUnder(join(ROOT, 'src'))
    .map((path) => relative(ROOT, path).split('\\').join('/'))
    .filter((file) => !file.startsWith('src/tests/'));

  it('reads the classes of globals.css and the modules of src', () => {
    expect([...defined]).toEqual(expect.arrayContaining(['btn-primary', 'btn-icon', 'btn-icon-sm', 'surface-hover', 'page-container']));
    expect(defined.has('btn-secondary')).toBe(false);
    expect(sources.length).toBeGreaterThan(50);
  });

  it('flags an undefined class of a family in a literal or a template, and not in a comment or JSX text', () => {
    const source = [
      '// <button className="btn-foo" />',
      'const a = <button className="btn-secondary w-full" />;',
      "const b = <button className={`btn-icon ${x ? 'surface-bogus' : ''}`} />;",
      'const c = <p>page-view counts</p>;',
      'const d = <div className="hover:!btn-icon-sm lg:page-header input-search-icon" />;',
      'const e = `x ${y} input-nope`;',
    ].join('\n');
    expect(undefinedClassesIn('src/example.tsx', source, defined).map((h) => `${h.line} ${h.name}`)).toEqual([
      '2 btn-secondary',
      '3 surface-bogus',
      '6 input-nope',
    ]);
  });

  it('finds no undefined class of a family in a .tsx module of src', () => {
    const hits = sources.flatMap((file) => undefinedClassesIn(file, readFileSync(join(ROOT, file), 'utf8'), defined));
    expect(hits.map((h) => `${h.file}:${h.line}  ${h.name}`).join('\n')).toBe('');
  });
});
