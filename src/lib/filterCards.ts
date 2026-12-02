import searchQueryParser from 'search-query-parser';
import { textColumns, textAbbreviations, numericColumns, numericAbbreviations } from './constants';
import { AFFILIATION_ABBREVIATIONS } from './missionRequirements';
import { getReportsToOptions, reportsToMatches } from './reportsToOptions';
import { deckPlaceTableOf, playableOnDeck } from './playPlaces/deck';
import type { PlaceTable } from './playPlaces';
import { isPlaytestCard } from './cardImageUrl';

const QUOTE_CHARS_REGEX = /[""«»\u2018\u2019\u201C\u201D]/g;

type CardRow = Record<string, any>;

interface RangeValue {
  from?: string;
  to?: string;
}

interface ParsedQuery {
  text?: string | string[];
  exclude?: Record<string, string | string[]>;
  [key: string]: string | string[] | RangeValue | Record<string, string | string[]> | undefined;
}

function isAnyAffiliationMatch(row: CardRow): boolean {
  return row.affiliation.includes('any affiliation');
}

// `playable:currentDeck` matches whichever HQ/no-HQ scenario(s) the deck
// currently qualifies for (see reportsToOptions.ts), OR-ed with the play-place
// model on a table built from the deck (see playPlaces/deck.ts): a card whose
// own text, or a ship's or mission's text in the deck, gives it a place there.
// Without deckRows (e.g. on the home page, which never passes deckRows), both
// are empty, so `playable:currentDeck` matches nothing there.
function playableMatches(row: CardRow, match: string, currentDeckReportsToValues: string[], deckTable: PlaceTable | null): boolean {
  if (match !== 'currentdeck') return false;
  return currentDeckReportsToValues.some((value) => reportsToMatches(row, value)) ||
    (!!deckTable && playableOnDeck(row, deckTable));
}

function getReportsToSortRank(card: CardRow): number {
  const na = card.affiliation.includes('non-aligned');
  if (card.type === 'personnel') return na ? 1 : 0;
  if (card.type === 'ship') return na ? 3 : 2;
  if (card.type === 'equipment') return 4;
  return 5;
}

function getAffiliationSortRank(card: CardRow): number {
  const isAny = isAnyAffiliationMatch(card);
  const baseRank = isAny ? 4 : 0;
  if (card.type === 'personnel') return baseRank + 0;
  if (card.type === 'ship') return baseRank + 1;
  if (card.type === 'equipment') return baseRank + 2;
  return baseRank + 3;
}

function skillTokens(skillsCell: string): string[] {
  return skillsCell
    .split(/\s+/)
    .map((token) => token.replace(/^[(),]+|[<>]=?\d+|[(),]+$/g, ''))
    .filter((token) => token !== '' && !/^\d+$/.test(token));
}

function toArray(item: string | string[]): string[] {
  if (Array.isArray(item)) {
    return item;
  } else {
    return [item];
  }
}

const colInQuery = (col: string, parsedQuery: ParsedQuery): string => {
  if (parsedQuery[col]) return col;
  if (parsedQuery.exclude && parsedQuery.exclude[col]) return col;
  return textAbbreviations[col] || numericAbbreviations[col];
}

export function filterCards(data: CardRow[], columns: string[], searchQuery: string, deckRows?: CardRow[]): CardRow[] {
  let filtered: CardRow[];
  const currentDeckReportsToValues = deckRows ? getReportsToOptions(deckRows).map((option) => option.value) : [];
  const deckTable = deckRows ? deckPlaceTableOf(deckRows) : null;

  const parsedQuery: ParsedQuery = searchQueryParser.parse((searchQuery.toLowerCase() || '').replace(QUOTE_CHARS_REGEX, '"'), {
    keywords: textColumns.concat(Object.values(textAbbreviations)),
    ranges: numericColumns.concat(Object.values(numericAbbreviations)),
    offsets: false,
  }) as ParsedQuery;

  if (typeof parsedQuery === 'string') {
    filtered = data.filter((row) => {
      return row.name.includes((parsedQuery as unknown as string).toLowerCase());
    });
  } else {
    textColumns.forEach((column) => {
      const fullOrAbbreviatedColumn = colInQuery(column, parsedQuery);
      const colValue = parsedQuery[fullOrAbbreviatedColumn];
      if (colValue) {
        parsedQuery[fullOrAbbreviatedColumn] = toArray(colValue as string | string[])
          .map((term) => term.toLowerCase());
      }
      if (parsedQuery.exclude && parsedQuery.exclude[fullOrAbbreviatedColumn]) {
        parsedQuery.exclude[fullOrAbbreviatedColumn] = toArray(parsedQuery.exclude[fullOrAbbreviatedColumn] as string | string[])
          .map((term) => term.toLowerCase());
      }
    });

    const withoutExcluded = data.filter((row) => {
      return textColumns.concat(numericColumns).every((column) => {
        const fullOrAbbreviatedColumn = colInQuery(column, parsedQuery);
        if (parsedQuery.exclude && parsedQuery.exclude[fullOrAbbreviatedColumn]) {
          if (textColumns.includes(column)) {
            return (parsedQuery.exclude[fullOrAbbreviatedColumn] as string[]).every((match) => {
              if (column === 'affiliation') {
                const abbrev = AFFILIATION_ABBREVIATIONS[match];
                const affiliationText = row[column].replace(/\(except[^)]*\)/g, '');
                return !affiliationText.includes(match) && !(abbrev && affiliationText.includes(abbrev));
              }
              if (column === 'reportsto') {
                return !reportsToMatches(row, match);
              }
              if (column === 'playable') {
                return !playableMatches(row, match, currentDeckReportsToValues, deckTable);
              }
              if (column === 'skills') {
                return !skillTokens(row[column]).includes(match);
              }
              // A playtest set's name matches on its whole value only, so `set:a` finds no
              // `testseta` card (#1644).
              if (column === 'set' && isPlaytestCard(row)) return row[column] !== match;
              return !row[column].includes(match);
            });
          }
        }
        return true;
      });
    });

    filtered = withoutExcluded.filter((row) => {
      return textColumns.concat(numericColumns).every((column) => {
        const fullOrAbbreviatedColumn = colInQuery(column, parsedQuery);
        if (parsedQuery[fullOrAbbreviatedColumn]) {
          if (textColumns.includes(column)) {
            return (parsedQuery[fullOrAbbreviatedColumn] as string[]).every((match) => {
              if (column === 'affiliation') {
                const abbrev = AFFILIATION_ABBREVIATIONS[match];
                const exceptMatch = row[column].match(/\(except([^)]*)\)/i);
                const affiliationText = row[column].replace(/\(except[^)]*\)/g, '');
                if (affiliationText.includes('any affiliation')) {
                  if (!exceptMatch) return true;
                  const exceptText = exceptMatch[1].toLowerCase();
                  return !exceptText.includes(match) && !(abbrev && exceptText.includes(abbrev));
                }
                return affiliationText.includes(match) || (abbrev && affiliationText.includes(abbrev));
              }
              if (column === 'reportsto') {
                return reportsToMatches(row, match);
              }
              if (column === 'playable') {
                return playableMatches(row, match, currentDeckReportsToValues, deckTable);
              }
              if (column === 'skills') {
                return skillTokens(row[column]).includes(match);
              }
              if (column === 'set' && isPlaytestCard(row)) return row[column] === match;
              return row[column].includes(match);
            });
          } else if (numericColumns.includes(column)) {
            const range = parsedQuery[fullOrAbbreviatedColumn] as RangeValue;
            const rowValue = parseFloat(row[column]);
            const fromValue = (range.from !== '' && range.from !== undefined) ? parseFloat(range.from) : -Infinity;
            const toValue = range.to !== '' && range.to !== undefined ? parseFloat(range.to) : Infinity;
            return rowValue >= fromValue && rowValue <= toValue;
          }
        }
        return true;
      });
    });

    // Apply free-text portion (e.g. "Ezri" in "-type:mission -type:dilemma Ezri")
    if (parsedQuery.text) {
      const textTerms = (Array.isArray(parsedQuery.text) ? parsedQuery.text : [parsedQuery.text]);
      filtered = filtered.filter((row) =>
        textTerms.every((term) => row.name.includes(term.toLowerCase()))
      );
    }
  }

  const affiliationCol = colInQuery('affiliation', parsedQuery);
  if (typeof parsedQuery !== 'string' && parsedQuery[affiliationCol]) {
    filtered = [...filtered].sort((a, b) => getAffiliationSortRank(a) - getAffiliationSortRank(b));
  }

  const reportstoCol = colInQuery('reportsto', parsedQuery);
  if (typeof parsedQuery !== 'string' && parsedQuery[reportstoCol]) {
    filtered = [...filtered].sort((a, b) => getReportsToSortRank(a) - getReportsToSortRank(b));
  }

  const playableCol = colInQuery('playable', parsedQuery);
  if (typeof parsedQuery !== 'string' && parsedQuery[playableCol]) {
    filtered = [...filtered].sort((a, b) => getReportsToSortRank(a) - getReportsToSortRank(b));
  }

  return filtered;
}
