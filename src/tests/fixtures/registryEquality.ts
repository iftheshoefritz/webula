// The equality harness of the card definitions (#1997): a registry before and after a migration of #1996 moves its
// rows into `defineCard` blocks holds the same rows. The "before" list no longer exists in the source, so a test
// rebuilds it: the registry less the titles of the derived index, plus the moved rows written the old way.

/** A function of a row is compared by its outputs on these argument lists, the registry's own fixtures. */
export interface RegistryEquality<T> {
  /** The title of a row; absent: its `title`. */
  titleOf?: (row: T) => string;
  args?: readonly (readonly unknown[])[];
  /**
   * Why no reader depends on the order of the rows across titles. Absent: the titles must come in the same order.
   * Within a title the rows must always keep their order.
   */
  orderFree?: string;
}

const plain = (v: unknown): unknown => (v === undefined ? null : JSON.parse(JSON.stringify(v)));

/** `value` with each function replaced by its outputs on `args`, or the message it throws; nested once. */
function shapeOf(value: unknown, args: readonly (readonly unknown[])[], depth = 0): unknown {
  if (typeof value === 'function') {
    if (depth > 0) return '[function]';
    return {
      outputs: args.map((a) => {
        try {
          return shapeOf(value(...a), args, depth + 1);
        } catch (e) {
          return { throws: String(e) };
        }
      }),
    };
  }
  if (Array.isArray(value)) return value.map((v) => shapeOf(v, args, depth));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shapeOf(v, args, depth)]));
  }
  return plain(value);
}

/** The rows of `rows` by title, in order, each in its shape. */
function byTitle<T>(rows: readonly T[], titleOf: (r: T) => string, args: readonly (readonly unknown[])[]): Map<string, unknown[]> {
  const map = new Map<string, unknown[]>();
  for (const r of rows) map.set(titleOf(r), [...(map.get(titleOf(r)) ?? []), shapeOf(r, args)]);
  return map;
}

/** Expects `after` to hold the rows of `before`: the same titles, the same rows of each, and the same order. */
export function expectSameRegistry<T>(before: readonly T[], after: readonly T[], options: RegistryEquality<T> = {}): void {
  const titleOf = options.titleOf ?? ((r: T) => (r as { title: string }).title);
  const args = options.args ?? [];
  expect(after.map(titleOf).sort()).toEqual(before.map(titleOf).sort());
  const a = byTitle(after, titleOf, args);
  for (const [title, rows] of byTitle(before, titleOf, args)) expect([title, a.get(title)]).toEqual([title, rows]);
  if (!options.orderFree) expect(after.map(titleOf)).toEqual(before.map(titleOf));
}

/** The rows of `registry` less those of the titles `derived`: its hand-written part. */
export const handWritten = <T>(registry: readonly T[], derived: readonly T[], titleOf = (r: T) => (r as { title: string }).title): T[] => {
  const titles = new Set(derived.map(titleOf));
  return registry.filter((r) => !titles.has(titleOf(r)));
};
