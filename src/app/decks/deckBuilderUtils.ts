import posthog from 'posthog-js';
import { CardDef, DeckList } from '../../types';
import { cardTitleOf } from '../../lib/cardTitle';
import { stripVersionSuffix, versionSuffixOf } from '../../lib/cardCount';
import { brokenDeckRules, type BrokenDeckRule } from '../../lib/deckRules';

export const numericCount = (withPotentialCount?: { count?: number }): number => withPotentialCount?.count ?? 0;

export const belowMaximumCount = (withPotentialCount?: { count?: number }, maxCount = 3): boolean =>
  numericCount(withPotentialCount) < maxCount;

// "You may use no more than three copies of each card title (ignoring subtitles). For example: you may
// have three copies of Jean-Luc Picard, Explorer in your deck, or you may have two copies of that card
// and one copy of Jean-Luc Picard, Argo Pilot." (Building a Deck, p. 13, #1972). The limit counts every
// line of the deck, in all three piles, whose card has the same title: its versions and its reprints
// (`*VP`, `*A`) too.
export const MAX_COPIES_PER_TITLE = 3;

// The card data row of a deck row, by `collectorsinfo`, for a row saved before #1971 gave rows a title.
const cardOf = (row: any, data: Array<any>) => data.find((card) => card.collectorsinfo === row?.collectorsinfo);

// The title key of a deck row: its `title`, else the title of its card in the card data, else the
// name less its version suffix. The name holds the subtitle, so the last is a fallback only.
export const titleKeyOf = (row: any, data: Array<any> = []): string =>
  row?.title || cardOf(row, data)?.title || cardTitleOf(row?.name ?? '');

// The title of a deck row in its printed case, for a message.
export const printedTitleOf = (row: any, data: Array<any> = []): string =>
  row?.originalTitle || cardOf(row, data)?.originalTitle || cardTitleOf(row?.originalName ?? row?.name ?? '');

// The copies of each title in the deck, summed over its lines, keyed by `titleKeyOf`.
export const titleCounts = (deck: DeckList, data: Array<any> = []): Map<string, number> => {
  const counts = new Map<string, number>();
  Object.values(deck).forEach((entry) => {
    if (!entry?.row) return;
    const key = titleKeyOf(entry.row, data);
    counts.set(key, (counts.get(key) ?? 0) + numericCount(entry));
  });
  return counts;
};

// The copies in the deck of the title of `row`, in all piles.
export const titleCountFor = (deck: DeckList, row: any, data: Array<any> = []): number =>
  titleCounts(deck, data).get(titleKeyOf(row, data)) ?? 0;

// The titles of the deck over the limit, in their printed case, in deck order.
export const titlesOverLimit = (deck: DeckList, data: Array<any> = []): Array<{ title: string; count: number }> => {
  const counts = titleCounts(deck, data);
  const over = new Map<string, { title: string; count: number }>();
  Object.values(deck).forEach((entry) => {
    if (!entry?.row || numericCount(entry) === 0) return;
    const key = titleKeyOf(entry.row, data);
    const count = counts.get(key) ?? 0;
    if (count > MAX_COPIES_PER_TITLE && !over.has(key)) {
      over.set(key, { title: printedTitleOf(entry.row, data), count });
    }
  });
  return [...over.values()];
};

export const titleLimitMessage = (title: string) => `${title}: no more than three copies of a card title`;

export const titlesOverLimitMessage = (over: Array<{ title: string; count: number }>) =>
  `More than three copies of a card title: ${over.map(({ title, count }) => `${title} (${count})`).join(', ')}`;

// The rules of a mission's text that the mission pile breaks (#3098), "You cannot command another headquarters
// mission" (`deckRules.ts`). A warning only: the deck saves, exports and plays as before.
export const brokenMissionRules = (deck: DeckList): BrokenDeckRule[] =>
  brokenDeckRules(
    Object.values(deck)
      .filter((entry) => entry?.row && numericCount(entry) > 0 && cardPileFor(entry.row) === 'mission')
      .map((entry) => entry.row),
  );

// One line per rule mission: "Unicomplex Root of the Hive Mind: you cannot command another Headquarters mission
// (Bajor Blessed of the Prophets)".
export const brokenMissionRulesMessage = (broken: BrokenDeckRule[]) =>
  broken
    .map(({ mission, text, breakers }) => {
      const rule = text.replace(/[{}]/g, '').replace(/\.$/, '');
      return `${mission}: ${rule.charAt(0).toLowerCase()}${rule.slice(1)} (${breakers.join(', ')})`;
    })
    .join('\n');

export const aboveMinimumCount = (withPotentialCount?: { count?: number }, minCount = 0): boolean =>
  numericCount(withPotentialCount) > minCount;

export const findExisting = (deck, row) => deck[row.collectorsinfo]?.row;

export const findExistingOrUseRow = (deck, row) => findExisting(deck, row) ?? row;

export const cardPileFor = (card: CardDef): DeckPile => {
  switch (card.type) {
    case 'mission':
      return 'mission';
    case 'dilemma':
      return 'dilemmaPile';
    default:
      return 'drawDeck';
  }
};

export const incrementedRow = (row) => ({ ...row, count: numericCount(row) + 1, pile: cardPileFor(row) });

export const decrementedRow = (row) => ({ ...row, count: numericCount(row) - 1 });

const LACKEY_PILE_HEADERS: Record<string, DeckPile> = {
  'deck:': 'drawDeck',
  'dilemmas:': 'dilemmaPile',
  'missions:': 'mission',
};

// The row of another printing of `name`'s card, for a deck line whose own printing `data` lacks.
const samePrintingFallback = (name: string, data: Array<any>) => {
  const base = stripVersionSuffix(name).toLowerCase();
  if (!base) return undefined;
  const matches = data.filter((row) => typeof row.originalName === 'string' && stripVersionSuffix(row.originalName).toLowerCase() === base);
  return matches.find((row) => versionSuffixOf(row.originalName) === '') ?? matches[0];
};

// The deck of the Lackey lines, and the cards it dropped because `data` has no card of that name
// (#1616): `missing` is the sum of the quantities of the card lines not found, and `missingByPile`
// splits it by the pile header the line sits under, so a load of some piles counts only theirs.
// The pile headers and blank lines are no card lines, so they never count.
// A line matches the row of its exact `originalName` first, so a printing the user chose loads as
// that printing. When no row has it, the line falls back to a row of the same card (#1994): one
// whose name less its version suffix (`stripVersionSuffix`) is the line's, case-insensitively, the
// base printing (no suffix) first, else the first in data order. Such a line is found, not missing.
// Two lines that land on one row add their counts.
export const parsedDeckWithMissing = (lines: Array<string>, data: Array<any>, report = true) => {
  const deck = {};
  let missing = 0;
  const missingByPile: Partial<Record<DeckPile, number>> = {};
  let header: DeckPile | undefined;
  for (const line of lines) {
    const [qty, uploadCardName] = line.split('\t').map((x) => x.trim());
    const headerPile = LACKEY_PILE_HEADERS[(qty ?? '').toLowerCase()];
    if (headerPile && !uploadCardName) header = headerPile;
    const found =
      data.find((row: CardDef) => row.originalName === uploadCardName) ??
      (uploadCardName ? samePrintingFallback(uploadCardName, data) : undefined);
    if (found) {
      const count = parseInt(qty) + (deck[found.collectorsinfo]?.count ?? 0);
      const card = { ...found, count, pile: cardPileFor(found) };
      deck[card.collectorsinfo] = {
        count,
        row: card,
      };
    } else {
      if (report) posthog.capture('deckBuilder.handleFileLoad.unknownCard', { card: uploadCardName });
      const count = parseInt(qty);
      if (uploadCardName && /^\d+$/.test(qty) && count > 0) {
        missing += count;
        if (header) missingByPile[header] = (missingByPile[header] ?? 0) + count;
      }
    }
  }
  return { deck, missing, missingByPile };
};

// The missing cards of the piles a load takes: every one for a whole deck.
export const missingInPiles = (parsed: { missing: number; missingByPile: Partial<Record<DeckPile, number>> }, piles?: DeckPile[]) =>
  piles ? piles.reduce((sum, pile) => sum + (parsed.missingByPile[pile] ?? 0), 0) : parsed.missing;

export const parsedDeck = (lines: Array<string>, data: Array<any>) => parsedDeckWithMissing(lines, data).deck;

export const deckFromTsv = (tsv: string, data: Array<any>) => parsedDeck(tsv.trim().split('\n'), data);

export const deckFromTsvWithMissing = (tsv: string, data: Array<any>) => parsedDeckWithMissing(tsv.trim().split('\n'), data);

// The cards a Lackey text names that `data` does not have, with no report, for a page that parses
// the deck itself with `deckFromTsv`.
export const missingCardsOf = (tsv: string, data: Array<any>) => {
  const { missing, missingByPile } = parsedDeckWithMissing(tsv.trim().split('\n'), data, false);
  return { missing, missingByPile };
};

// The warning of a load that dropped cards (#1616), the same words on the deck builder and the
// practice table.
export const missingCardsMessage = (missing: number) =>
  missing === 1 ? '1 card in this deck was not found' : `${missing} cards in this deck were not found`;

// The deck as a LackeyCCG deck file, the text that Save to Drive writes and `deckFromTsv` reads
// back. The practice table's Edit current deck (#1407) hands a dealt deck to the builder in it.
export const lackeyText = (deck: DeckList): string => {
  const lackeyPileNameFor: Record<string, string> = {
    mission: 'Missions:',
    dilemmaPile: 'Dilemmas:',
    drawDeck: 'Deck:',
  };
  const lackeyPileOrder: Record<string, number> = {
    drawDeck: 0,
    dilemmaPile: 1,
    mission: 2,
  };
  const tsvArray: string[] = [];
  let currentPile = '';

  const sortedCollectorsInfo = Object.keys(deck).sort((a, b) => lackeyPileOrder[deck[a].row.pile] - lackeyPileOrder[deck[b].row.pile]);
  for (const collectorsinfo of sortedCollectorsInfo) {
    const card = deck[collectorsinfo];
    if (card.row.pile !== currentPile) {
      currentPile = card.row.pile;
      tsvArray.push(lackeyPileNameFor[currentPile]);
    }
    if (card.count > 0) {
      tsvArray.push(`${card.count}\t${card.row.originalName}`);
    }
  }

  return tsvArray.join('\n');
};

const expandPile = (deck: DeckList, pile: DeckPile): any[] => {
  const result: any[] = [];
  for (const entry of Object.values(deck)) {
    if (cardPileFor(entry.row) === pile) {
      for (let i = 0; i < entry.count; i++) {
        result.push({ ...entry.row });
      }
    }
  }
  return result;
};

export const extractDrawDeck = (deck: DeckList): any[] => expandPile(deck, 'drawDeck');

// Pulls the deck's mission-pile entries in the same deck-iteration order extractDrawDeck uses, kept
// un-shuffled: the mission row deals a fixed set in deck order, not a random draw (practice
// page, #597).
export const extractMissions = (deck: DeckList): any[] => expandPile(deck, 'mission');

// Fills in `backimagefile` (#765) on card rows saved before the loaders kept it, from the freshly
// loaded card data. A row is matched by its front `imagefile`, which both rows of a double-sided
// mission share with their back. A row that already has the field, or has no match, is unchanged.
export const withBackImageFiles = (rows: any[], data: any[]): any[] => {
  const backs = new Map<string, string>();
  data.forEach((row) => {
    if (row.backimagefile) backs.set(row.imagefile, row.backimagefile);
  });
  return rows.map((row) => (row.backimagefile === undefined ? { ...row, backimagefile: backs.get(row.imagefile) ?? '' } : row));
};

// The dilemmas of the deck, one entry per copy (#604). Unlike a mission, a deck holds several
// copies of one dilemma, and `expandPile` already repeats an entry `count` times. The caller
// shuffles this list, because the dilemma pile starts shuffled like the draw pile.
export const extractDilemmas = (deck: DeckList): any[] => expandPile(deck, 'dilemmaPile');

// True when the loaded deck has no cards at all, across missions, dilemmas and draw combined —
// used for the practice page's empty state, which must stay hidden for a deck that has only
// missions and/or dilemmas (#597).
export const isDeckEmpty = (deck: DeckList): boolean => Object.values(deck).every((entry) => numericCount(entry) === 0);

export type DeckPile = 'mission' | 'dilemmaPile' | 'drawDeck';

// A deck saved before #837 holds `pile: 'dilemma'` or `pile: 'draw'` on its rows. The pile
// depends only on the card type, so the loader computes it again and ignores the saved value.
export const withCurrentPiles = (deck: DeckList): DeckList => {
  if (Object.values(deck).every((entry) => entry?.row?.pile === cardPileFor(entry.row))) return deck;
  return Object.fromEntries(
    Object.entries(deck).map(([key, entry]) => [
      key,
      entry?.row ? { ...entry, row: { ...entry.row, pile: cardPileFor(entry.row) } } : entry,
    ]),
  );
};

export function mergeDeckPiles(current: DeckList, incoming: DeckList, piles: DeckPile[]): DeckList {
  const kept = Object.fromEntries(Object.entries(current).filter(([, v]) => !piles.includes(cardPileFor(v.row))));
  const added = Object.fromEntries(Object.entries(incoming).filter(([, v]) => piles.includes(cardPileFor(v.row))));
  return { ...kept, ...added };
}

export type BulkImportFileInput = { name: string; content: string };
export type BulkImportPayload = { title: string; content: string };
export type BulkImportFailure = { name: string; error: string };

const stripTxtExtension = (name: string): string => name.replace(/\.txt$/i, '');

// De-duplicates titles that collide after stripping the file extension by appending a
// numeric suffix (e.g. "Deck (2)"), so the resulting Drive files and per-file result list
// stay distinguishable. Drive itself allows duplicate names across different files, so this
// is purely a within-batch concern — no check against a user's other saved decks is needed.
const deduplicateTitles = (titles: string[]): string[] => {
  const seenCounts: Record<string, number> = {};
  return titles.map((title) => {
    const count = (seenCounts[title] ?? 0) + 1;
    seenCounts[title] = count;
    return count === 1 ? title : `${title} (${count})`;
  });
};

// Builds the /api/drive/bulk payload for a batch of locally selected LackeyCCG export files.
// Each file is parsed with deckFromTsv against the loaded card data to confirm it's a
// recognizable LackeyCCG export before being included: deckFromTsv/parsedDeck silently drop
// unrecognized lines rather than throwing, so a non-LackeyCCG file parses to an empty deck.
// An empty parse is reported as a failure and excluded from the batch, rather than silently
// uploading an empty deck.
export const buildBulkImportPayloads = (
  files: BulkImportFileInput[],
  data: Array<any>,
): { payloads: BulkImportPayload[]; failures: BulkImportFailure[] } => {
  const failures: BulkImportFailure[] = [];
  const recognized = files.filter((file) => {
    const isEmpty = Object.keys(deckFromTsv(file.content, data)).length === 0;
    if (isEmpty) failures.push({ name: file.name, error: 'Not a recognized LackeyCCG deck file' });
    return !isEmpty;
  });

  const titles = deduplicateTitles(recognized.map((file) => stripTxtExtension(file.name)));
  const payloads = recognized.map((file, index) => ({ title: titles[index], content: file.content }));

  return { payloads, failures };
};

export const shuffleArray = <T>(arr: T[]): T[] => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};
