// The shared builders and conditions of the "when you play" rows (#1998): the card definitions of `src/lib/cards/`
// call them, so a templated card stays one short ability. A leaf: it imports the effect steps and the table view,
// never `../cards` or a registry, since a registry imports `../cards` (`cards/model.ts` says why).

import { discardFromHand, score, shuffle, type DownloadTest, type Instruction } from '../effectSteps';
import { atThisMission, commands, missionRequires, missions, type Condition, type MissionQuery, type TableReader } from '../tableView';
import type { PlayCondition, PlayModel, TableCondition } from './index';

/** A play row before `defineCard` stamps its title. */
export type PlayRow = Omit<PlayModel, 'title'>;

/** "You may download <testText>", up to `upTo` cards, into hand, then the shuffle of the draw deck (#1810). */
export const downloadSteps = (upTo: number, testText: string, test: DownloadTest[]): Instruction[] => [
  { kind: 'download', of: { kind: 'test', test, testText }, upTo, to: { kind: 'hand' }, may: true },
  shuffle(),
];

/** A plain "When you play this …, you may download <testText>." (#1810), one card. */
export const playDownload = (testText: string, ...test: DownloadTest[]): PlayRow => ({
  steps: downloadSteps(1, testText, test),
  text: `You may download ${testText}.`,
});

/** The download of one card or another of these titles, "{Engage Cloak}". */
export const titled = (...titles: string[]): DownloadTest => ({ titles: titles.map((t) => t.toLowerCase()) });

/** A whole "When you play this personnel" clause of "discard a card from hand" (#1808), no "may". */
export const discardACard = (): PlayRow => ({ steps: [discardFromHand(1)], text: 'Discard a card from hand.' });

/** "Score 5 points." when `condition` holds (#1812), "You may score 5 points." with `may`. */
export const scoreFive = (condition: PlayCondition, may = false): PlayRow => ({
  steps: [score(5)],
  condition,
  text: may ? 'You may score 5 points.' : 'Score 5 points.',
});

// The conditions (#1877), each a shared condition of the table view. "You command" counts the unstopped
// personnel (`commanded`), as the cost models do (#1751). A non-headquarters mission is one with a type: the
// facts of a test may hold a slot with a name and no type, which is no mission.
export const tableCondition = (c: Condition): TableCondition => ({ kind: 'table', holds: c.holds, text: c.text });

/** Each of `facts`' typed non-headquarters missions. */
export const NON_HEADQUARTERS: MissionQuery = { headquarters: false, where: (m) => m.type !== '' };

/** "If each of your non-headquarters missions requires <skill>": with no such mission it holds. */
export const nonHeadquartersRequire = (skill: string): TableCondition =>
  tableCondition(missionRequires(skill, { each: true, query: NON_HEADQUARTERS }));

/** "If each of your non-headquarters missions is an [AQ] mission." */
export const nonHeadquartersInAlpha: TableCondition = {
  kind: 'table',
  holds: (r: TableReader) => missions(r, NON_HEADQUARTERS).every((m) => m.quadrant === 'a'),
  text: () => 'each of your non-headquarters missions is an [AQ] mission',
};

/** "If your non-<species> is at this mission" (#1810): another personnel at the played card's slot, stopped ones too. */
export const otherSpeciesHere = (species: string, name: string): TableCondition =>
  tableCondition(atThisMission({ unstopped: false, where: (p) => !(p.species ?? []).includes(species) }, `your non-${name} is`));

/**
 * "If {<title>} is at this mission" (#2874, Vash Treasure Hunter): a personnel of that card title, any subtitle ("When you
 * name a card, you do so by card title only, not subtitle.", Glossary › naming cards, p. 18), at the played card's slot,
 * stopped ones too.
 */
export const titledAtThisMission = (title: string): Condition =>
  atThisMission({ unstopped: false, where: (p) => p.cardTitle === title.toLowerCase() }, `{${title}} is`);

export const threeFerengi = commands({ of: 'personnel', unstopped: true, affiliation: 'ferengi' }, 'three [Fer] personnel', {
  min: 3,
  text: 'you command three [Fer] personnel',
});

export const commandsA = (species: string): Condition => commands({ of: 'personnel', unstopped: true, species }, `a ${species}`);
