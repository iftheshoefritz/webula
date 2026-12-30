// The file name of a card definition (#2265): `src/lib/cards/<set>/<slug>.ts`, where the slug is of the title passed to
// `defineCard`. Accents fold to their letters, apostrophes and quotes drop with no separator, every other run of
// characters outside `a-z0-9` becomes one hyphen, and hyphens at either end drop: `I.K.S. Qel'Poh` → `i-k-s-qelpoh`.

/** The slug of a card definition's title, the name of its file. */
export const cardSlugOf = (title: string): string =>
  title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['"‘’“”`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
