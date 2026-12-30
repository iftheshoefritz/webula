// The custom properties of the `@theme` block of `src/styles/globals.css` (#3136), for the tests of the theme.

import { readFileSync } from 'fs';
import { join } from 'path';

const ROOT = join(__dirname, '..', '..');

/** The body of the `@theme` block, with its comments and nested blocks (the `@keyframes`) removed. */
function themeBody(css: string): string {
  const start = css.search(/@theme\s*\{/);
  if (start < 0) throw new Error('globals.css has no @theme block');
  let depth = 0;
  let body = '';
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    const c = css[i];
    if (c === '{') depth++;
    else if (c === '}' && --depth === 0) break;
    else if (depth === 1) body += c;
  }
  return body.replace(/\/\*[\s\S]*?\*\//g, '');
}

/** Every `--name: value` of the theme, in the order of the file. */
export function themeVariables(css = readFileSync(join(ROOT, 'src', 'styles', 'globals.css'), 'utf8')): Map<string, string> {
  return new Map(Array.from(themeBody(css).matchAll(/(--[\w-]+)\s*:\s*([^;]*);/g), (m) => [m[1], m[2].trim()]));
}

/** The names `<name>` of the theme's `--<namespace>-<name>` variables, with no `--` sub-variable such as `--line-height`. */
export function themeNames(namespace: string, variables = themeVariables()): string[] {
  const prefix = `--${namespace}-`;
  return [...variables.keys()]
    .filter((key) => key.startsWith(prefix) && !key.slice(prefix.length).includes('--'))
    .map((key) => key.slice(prefix.length));
}
