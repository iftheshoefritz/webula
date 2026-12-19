// The requirements of a dilemma (#1978): the runs of its game text in bold. Glossary › dilemmas, p. 17:
// "A dilemma's requirements are any skills, attributes, or characteristics that appear in boldface in
// its game text." The card data's `gametext` has no bold, so `data/dilemma_requirements.tsv` holds the
// runs, and `scripts/split_columns.js` writes them into the `Requirements` column of the card data.
// Plain CommonJS, like `cardTitleRule.js`, so that `node` runs it and the app bundles it.
//
// The file is tab-separated text with no quotes and the header `CollectorsInfo	Name	Requirements`.
// The key is `CollectorsInfo` and `Name` together, as the card data writes them. `Requirements` holds
// the bold runs in the order of the text, joined by ` | `; no run holds `|` or a tab, and each run is
// written exactly as the card's `Text` writes it, so it is a substring of that text. A dilemma with no
// bold has no row. The join adds no row: a person adds or corrects a row by hand, from the card image.

const { cardTitleKey } = require('./cardTitleRule.js');

/** @typedef {{ CollectorsInfo: string, Name: string, Requirements: string }} DilemmaRequirementsRow */
/** @typedef {{ CollectorsInfo: string, Name: string, Type: string, Text: string }} DilemmaRequirementsCard */

const DILEMMA_REQUIREMENTS_COLUMNS = ['CollectorsInfo', 'Name', 'Requirements'];

/** The separator of the runs in `Requirements`. */
const RUN_SEPARATOR = ' | ';

/** The runs of a `Requirements` value, empty ones removed. @param {string} value @returns {string[]} */
const requirementRuns = (value) =>
  value
    .split(RUN_SEPARATOR)
    .map((run) => run.trim())
    .filter((run) => run !== '');

/** The rows of `data/dilemma_requirements.tsv`. @param {string} text @returns {DilemmaRequirementsRow[]} */
function parseDilemmaRequirementsTsv(text) {
  return text
    .split(/\r?\n/)
    .slice(1)
    .filter((line) => line !== '')
    .map((line) => {
      const [CollectorsInfo = '', Name = '', Requirements = ''] = line.split('\t');
      return { CollectorsInfo, Name, Requirements };
    });
}

/** @param {DilemmaRequirementsRow[]} rows @returns {string} */
function formatDilemmaRequirementsTsv(rows) {
  return (
    [DILEMMA_REQUIREMENTS_COLUMNS, ...rows.map((row) => DILEMMA_REQUIREMENTS_COLUMNS.map((column) => row[column]))]
      .map((fields) => fields.join('\t'))
      .join('\n') + '\n'
  );
}

/**
 * The join of `rows` with `cards`. `byKey` holds the `Requirements` of each key a card has; `rows` is
 * `rows` in its order less the `dropped` ones, whose key no card has. A row with a run that is not a
 * substring of its card's `Text` is kept as it is, and the run is listed in `stale`. `missing` lists
 * each dilemma card with no row, once per key.
 * @param {DilemmaRequirementsCard[]} cards
 * @param {DilemmaRequirementsRow[]} rows
 * @returns {{
 *   byKey: Map<string, string>,
 *   rows: DilemmaRequirementsRow[],
 *   dropped: DilemmaRequirementsRow[],
 *   stale: { row: DilemmaRequirementsRow, run: string }[],
 *   missing: DilemmaRequirementsCard[],
 * }}
 */
function joinDilemmaRequirements(cards, rows) {
  /** @type {Map<string, DilemmaRequirementsCard>} */
  const cardsByKey = new Map();
  for (const card of cards) {
    const key = cardTitleKey(card.CollectorsInfo, card.Name);
    if (!cardsByKey.has(key)) cardsByKey.set(key, card);
  }
  /** @type {Map<string, string>} */
  const byKey = new Map();
  /** @type {DilemmaRequirementsRow[]} */
  const kept = [];
  /** @type {DilemmaRequirementsRow[]} */
  const dropped = [];
  /** @type {{ row: DilemmaRequirementsRow, run: string }[]} */
  const stale = [];
  for (const row of rows) {
    const key = cardTitleKey(row.CollectorsInfo, row.Name);
    const card = cardsByKey.get(key);
    if (!card || byKey.has(key)) {
      if (!card) dropped.push(row);
      continue;
    }
    byKey.set(key, row.Requirements);
    kept.push(row);
    for (const run of requirementRuns(row.Requirements)) {
      if (!card.Text.includes(run)) stale.push({ row, run });
    }
  }
  const missing = [...cardsByKey.entries()]
    .filter(([key, card]) => card.Type.trim().toLowerCase() === 'dilemma' && !byKey.has(key))
    .map(([, card]) => card);
  return { byKey, rows: kept, dropped, stale, missing };
}

module.exports = {
  RUN_SEPARATOR,
  formatDilemmaRequirementsTsv,
  joinDilemmaRequirements,
  parseDilemmaRequirementsTsv,
  requirementRuns,
};
