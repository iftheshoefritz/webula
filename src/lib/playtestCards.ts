// Turns the playtest TSV the owner uploads into TSV text in the columns of
// `public/cards_with_processed_columns.txt`, so `parseCardData` and
// `useDataFetching` read it unchanged (#1611). Pure: no network, no `fs`, no d3.
import { cardTitleByRule } from './cardTitleRule.js';

export const PLAYTEST_COLUMNS = [
  'Name',
  'Set',
  'ImageFile',
  'Rarity',
  'Unique',
  'CollectorsInfo',
  'Type',
  'Cost',
  'Mission/DilemmaType',
  'Span',
  'Points',
  'Quadrant',
  'Affiliation',
  'Icons',
  'Staff',
  'Keywords',
  'Class',
  'Species',
  'Skills',
  'Integrity/Range',
  'Cunning/Weapons',
  'Strength/Shields',
  'Text',
] as const;

// The header of `public/cards_with_processed_columns.txt`, in its order.
export const CARD_DATA_COLUMNS = [
  'Name',
  'Set',
  'ImageFile',
  'Rarity',
  'Unique',
  'CollectorsInfo',
  'Type',
  'Cost',
  'Mission',
  'DilemmaType',
  'Span',
  'Points',
  'Quadrant',
  'Affiliation',
  'Icons',
  'Staff',
  'Keywords',
  'Class',
  'Species',
  'Skills',
  'Integrity',
  'Range',
  'Cunning',
  'Weapons',
  'Strength',
  'Shields',
  'gametext',
  'HoF',
  'Title',
  'Subtitle',
  'Requirements',
] as const;

const KNOWN_TYPES = new Set(['personnel', 'ship', 'mission', 'dilemma', 'equipment', 'event', 'interrupt']);

export const PLAYTEST_PREFIX = 'PT-';

export interface Problem {
  // The 1-based line of the input where the row starts.
  line: number;
  // The card's `Name`, when the row has one.
  card?: string;
  message: string;
}

export interface PlaytestResult {
  tsv: string;
  cards: number;
  errors: Problem[];
  warnings: Problem[];
}

type PlaytestColumn = (typeof PLAYTEST_COLUMNS)[number];
type CardDataColumn = (typeof CARD_DATA_COLUMNS)[number];
type PlaytestRow = { line: number; fields: Record<PlaytestColumn, string> };

// The key `parseCardData` makes of a `CollectorsInfo`: it strips leading zeros.
export const playtestDeckKey = (collectorsInfo: string) =>
  `${PLAYTEST_PREFIX}${collectorsInfo}`.replace(/(^|[^0-9])0+(\d+)/g, '$1$2').toLowerCase();

const joinBrackets = (value: string) => value.replace(/\]\s+\[/g, '][').trim();

// Every field of the card data is in double quotes, and a quote inside is doubled.
const quote = (value: string) => `"${value.replace(/"/g, '""')}"`;

/**
 * The cards of the other playtest sets in testing (#1644), by set name: a deck resolves a card by
 * its name and keys it by its `CollectorsInfo`, so no two sets may share either.
 */
export interface OtherPlaytestSets {
  /** The card name, to the name of the set that holds it. */
  names: Map<string, string>;
  /** The deck key of a `CollectorsInfo` (`playtestDeckKey`), to the name of the set that holds it. */
  keys: Map<string, string>;
}

const NO_OTHER_SETS: OtherPlaytestSets = { names: new Map(), keys: new Map() };

/**
 * The abbreviation of a playtest set's name in the suffix of a reprint (#2206): its capital letters
 * and digits in order (`TestSetA` is `TSA`), or, when they are fewer than two, its first three
 * letters and digits uppercased (`delta` is `DEL`).
 */
export function playtestSetAbbreviation(setName: string): string {
  const capitals = setName.replace(/[^A-Z0-9]/g, '');
  return capitals.length >= 2
    ? capitals
    : setName
        .replace(/[^A-Za-z0-9]/g, '')
        .slice(0, 3)
        .toUpperCase();
}

/**
 * The name a playtest reprint of a real card publishes under (#2206): `Name (PT-<ABBR>)`.
 * `VERSION_SUFFIX` of `cardTitleRule.js` reads the suffix as a version suffix, so the card shows its
 * plain name and a deck line falls back to the real printing for a user who is not a playtester.
 */
export const playtestReprintName = (name: string, setName: string) => `${name} (${PLAYTEST_PREFIX}${playtestSetAbbreviation(setName)})`;

export interface NormaliseOptions {
  /**
   * The set name the owner typed on the admin page (#2155). It replaces the `Set` of every row, so
   * the rows may name no set or several.
   */
  setName?: string;
}

/** The set the rows publish under: the override, or the single `Set` the rows name, or null. */
function finalSetName(rows: PlaytestRow[], setName: string | undefined): string | null {
  if (setName !== undefined) return setName || null;
  const names = [...new Set(rows.map(({ fields }) => fields.Set))];
  return names.length === 1 && names[0] ? names[0] : null;
}

export function normalisePlaytestTsv(
  text: string,
  realNames: Set<string>,
  others: OtherPlaytestSets = NO_OTHER_SETS,
  realTitles: Iterable<string> = [],
  options: NormaliseOptions = {},
): PlaytestResult {
  const errors: Problem[] = [];
  const warnings: Problem[] = [];
  const lines = text
    .split('\n')
    .map((line, i) => ({ line: i + 1, text: line.replace(/\r/g, '') }))
    .filter(({ text: line }) => line.trim() !== '');

  const empty: PlaytestResult = { tsv: `${CARD_DATA_COLUMNS.join('\t')}\n`, cards: 0, errors, warnings };
  if (lines.length === 0) {
    errors.push({ line: 1, message: 'The file is empty' });
    return empty;
  }

  const header = lines[0].text.split('\t').map((field) => field.trim());
  if (header.length !== PLAYTEST_COLUMNS.length || header.some((name, i) => name !== PLAYTEST_COLUMNS[i])) {
    errors.push({
      line: lines[0].line,
      message: `The header must be the ${PLAYTEST_COLUMNS.length} columns ${PLAYTEST_COLUMNS.join(', ')}`,
    });
    return empty;
  }

  const rows: PlaytestRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const start = lines[i].line;
    let fields = lines[i].text.split('\t');
    // A row broken across lines: join the next line with a space until it has 23 fields.
    while (fields.length < PLAYTEST_COLUMNS.length && i + 1 < lines.length) {
      i++;
      const next = lines[i].text.split('\t');
      fields = [...fields.slice(0, -1), `${fields[fields.length - 1]} ${next[0]}`, ...next.slice(1)];
    }
    const name = fields[0]?.trim() || undefined;
    if (fields.length !== PLAYTEST_COLUMNS.length) {
      errors.push({
        line: start,
        card: name,
        message: `The row has ${fields.length} fields, not ${PLAYTEST_COLUMNS.length}`,
      });
      continue;
    }
    const row = Object.fromEntries(PLAYTEST_COLUMNS.map((column, j) => [column, fields[j].trim()])) as Record<PlaytestColumn, string>;
    if (options.setName !== undefined) row.Set = options.setName.trim();
    rows.push({ line: start, fields: row });
  }
  const setName = finalSetName(rows, options.setName?.trim());

  // `{9003}` names the card whose `CollectorsInfo` is 9003 with a letter suffix.
  const namesByNumber = new Map<string, string[]>();
  for (const { fields } of rows) {
    const number = fields.CollectorsInfo.replace(/[A-Za-z]+$/, '');
    if (!number || !fields.Name) continue;
    namesByNumber.set(number, [...(namesByNumber.get(number) ?? []), fields.Name]);
  }

  // The split of a card's name by the rule of `data/card_titles.tsv` (#1971): the known titles are
  // the titles of the real cards and of the cards of this set before it.
  const knownTitles = new Set(realTitles);

  const seenKeys = new Set<string>();
  const seenNames = new Set<string>();
  const output: string[] = [CARD_DATA_COLUMNS.join('\t')];

  for (const { line, fields: input } of rows) {
    const fields = { ...input };
    const card = fields.Name || undefined;
    const rowErrors: string[] = [];
    for (const column of ['Name', 'Type', 'ImageFile'] as const) {
      if (!fields[column]) rowErrors.push(`The ${column} is missing`);
    }
    if (fields.CollectorsInfo) {
      const key = playtestDeckKey(fields.CollectorsInfo);
      if (seenKeys.has(key)) rowErrors.push(`The CollectorsInfo ${fields.CollectorsInfo} is used by another card`);
      else if (others.keys.has(key)) {
        rowErrors.push(`The CollectorsInfo ${fields.CollectorsInfo} is used by a card of the playtest set ${others.keys.get(key)}`);
      }
      seenKeys.add(key);
    }
    if (card) {
      // A reprint of a real card publishes under a suffixed name (#2206): a deck line resolves to the
      // first row of its exact name, and the real rows come first, so the plain name would load the
      // real card. Every later check runs on the suffixed name.
      let name = card;
      if (realNames.has(card) && setName === null) {
        rowErrors.push('The name is the name of a real card; name the set to publish it as a reprint');
      } else {
        if (realNames.has(card)) {
          name = playtestReprintName(card, setName!);
          fields.Name = name;
        }
        const named = name !== card ? ` ${name}` : '';
        if (name !== card && realNames.has(name)) rowErrors.push(`The name${named} is the name of a real card`);
        else if (seenNames.has(name)) rowErrors.push(`The name${named} is used by another playtest card`);
        else if (others.names.has(name)) rowErrors.push(`The name${named} is used by a card of the playtest set ${others.names.get(name)}`);
        else if (name !== card) warnings.push({ line, card, message: `the name of a real card, published as ${name}` });
      }
      seenNames.add(name);
    }
    if (rowErrors.length > 0) {
      rowErrors.forEach((message) => errors.push({ line, card, message }));
      continue;
    }

    const type = fields.Type.toLowerCase();
    if (!KNOWN_TYPES.has(type)) warnings.push({ line, card, message: `The Type ${fields.Type} is unknown` });
    const isShip = type === 'ship';
    if (isShip && !fields.Class.endsWith(' Class')) {
      warnings.push({ line, card, message: `The Class "${fields.Class}" does not end in " Class"` });
    }

    const gametext = fields.Text.replace(/\{(\d+)\}/g, (reference, number: string) => {
      const names = namesByNumber.get(number);
      if (!names) {
        warnings.push({ line, card, message: `The reference ${reference} names no card` });
        return reference;
      }
      if (names.length > 1) {
        warnings.push({ line, card, message: `The reference ${reference} names more than one card; it reads ${names[0]}` });
      }
      return names[0];
    });

    const { Title, Subtitle } = cardTitleByRule(fields.Name, fields.Type, knownTitles);
    knownTitles.add(Title);

    const mapped: Record<CardDataColumn, string> = {
      Name: fields.Name,
      Set: fields.Set,
      ImageFile: fields.ImageFile,
      Rarity: fields.Rarity,
      Unique: fields.Unique === '1' ? 'Y' : 'N',
      CollectorsInfo: `${PLAYTEST_PREFIX}${fields.CollectorsInfo}`,
      Type: fields.Type,
      Cost: fields.Cost,
      Mission: fields['Mission/DilemmaType'],
      DilemmaType: fields['Mission/DilemmaType'],
      Span: fields.Span,
      Points: fields.Points,
      Quadrant: fields.Quadrant,
      Affiliation: fields.Affiliation,
      Icons: joinBrackets(fields.Icons),
      Staff: joinBrackets(fields.Staff),
      Keywords: fields.Keywords,
      Class: fields.Class,
      Species: fields.Species,
      Skills: fields.Skills,
      Integrity: isShip ? '' : fields['Integrity/Range'],
      Range: isShip ? fields['Integrity/Range'] : '',
      Cunning: isShip ? '' : fields['Cunning/Weapons'],
      Weapons: isShip ? fields['Cunning/Weapons'] : '',
      Strength: isShip ? '' : fields['Strength/Shields'],
      Shields: isShip ? fields['Strength/Shields'] : '',
      gametext,
      HoF: 'N',
      Title,
      Subtitle,
      // No playtest card is in data/dilemma_requirements.tsv, so it reads the plain-text rule (#1978).
      Requirements: '',
    };
    output.push(CARD_DATA_COLUMNS.map((column) => quote(mapped[column])).join('\t'));
  }

  return { tsv: `${output.join('\n')}\n`, cards: output.length - 1, errors, warnings };
}
