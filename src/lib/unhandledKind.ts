// The exhaustive check of a place that must handle every kind of a union (#3166): the `default` of a `switch` on the
// kind, or the last statement of a chain of `if` blocks, hands the value here. Its parameter is `never`, so a new kind
// that the place does not name fails the type check there, instead of falling through silently.
//
// At run time it returns and does not throw: the steps of a pending stage come from the saved game, so a kind the code
// no longer knows keeps today's result at each place (`undefined`, `false`, `null`, or the loop goes on).

/** Marks `value` as a kind that no branch handled; a type error unless every kind was narrowed away. */
export function unhandledKind(value: never): undefined {
  void value;
  return undefined;
}
