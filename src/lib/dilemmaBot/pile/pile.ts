import {
  AttemptedMission,
  BotTableFacts,
  cannotBeStoppedOf,
  facedImmunitiesOf,
  missionPasses,
  personnelLossOf,
  tableConditionHolds,
} from '../gains';
import { BOT_SKILLS, SKILL_INDEX } from '../requirements';
import { TraitsRow, botPersonnelOf } from '../simulator';
import { PileHandPersonnel, PilePersonnel } from './model';
import { REGISTRY, pileTitleOf } from './registry';

// A dilemma pile as the pile bot reads it (#1320, the pilot), and a personnel row as its dilemmas read it.

export interface BotPile {
  /** One title per copy the bot can draw. */
  played: string[];
  /** The titles the registry marks `'ignore'`: they leave the pile when the game starts. */
  ignored: string[];
  /** The titles the registry lacks: they leave the pile too. */
  missing: string[];
}

/** The `Dilemmas:` section of a deck file, as titles: each version maps to one model, by its title. */
export function botPileOf(deckText: string): BotPile {
  const pile: BotPile = { played: [], ignored: [], missing: [] };
  let section = '';
  for (const line of deckText.split('\n')) {
    if (/^\w+:\s*$/.test(line)) {
      section = line.trim();
      continue;
    }
    const match = /^(\d+)\t(.+?)\s*$/.exec(line);
    if (!match || section !== 'Dilemmas:') continue;
    const title = pileTitleOf(match[2]);
    const model = REGISTRY.get(title);
    const into = !model ? pile.missing : model.status === 'ignore' ? pile.ignored : pile.played;
    for (let c = 0; c < Number(match[1]); c++) into.push(title);
  }
  return pile;
}

/** A card row as `botAffiliationsOf` reads it: the name with its subtitle, the type and the affiliation. */
export interface DeckCardRow {
  originalName: string;
  type: string;
  affiliation: string;
  /** `'p'`, `'s'` or `'h'` for a mission (#1846). */
  missiontype?: string;
  keywords?: string;
}

/** The rows of a deck file's lines in `section`, matched by `pileTitleOf`, a line with no row left out, one per line. */
function sectionRows(deckText: string, rows: ReadonlyArray<DeckCardRow>, wanted: string): DeckCardRow[] {
  const byTitle = new Map<string, DeckCardRow>();
  for (const row of rows) {
    const title = pileTitleOf(row.originalName);
    if (!byTitle.has(title)) byTitle.set(title, row);
  }
  const out: DeckCardRow[] = [];
  let section = '';
  for (const line of deckText.split('\n')) {
    if (/^\w+:\s*$/.test(line)) {
      section = line.trim();
      continue;
    }
    const match = /^(\d+)\t(.+?)\s*$/.exec(line);
    const row = match && section === wanted && Number(match[1]) > 0 ? byTitle.get(pileTitleOf(match[2])) : undefined;
    if (row) out.push(row);
  }
  return out;
}

/**
 * The bot's side for Interdimensional Aperture, Stupid Cave Mission and Status Report (#1846): the planet
 * and the space missions of a deck file's `Missions:` section, and the different Song cards of its
 * `Deck:` section, by title.
 */
export function botMissionsAndSongsOf(
  deckText: string,
  rows: ReadonlyArray<DeckCardRow>,
): { missions: { planet: number; space: number }; songCards: number } {
  const missions = sectionRows(deckText, rows, 'Missions:').filter((r) => r.type.toLowerCase() === 'mission');
  const songs = sectionRows(deckText, rows, 'Deck:').filter((r) =>
    String(r.keywords ?? '')
      .toLowerCase()
      .split('.')
      .some((w) => w.trim() === 'song'),
  );
  return {
    missions: {
      planet: missions.filter((r) => String(r.missiontype ?? '').toLowerCase() === 'p').length,
      space: missions.filter((r) => String(r.missiontype ?? '').toLowerCase() === 's').length,
    },
    songCards: new Set(songs.map((r) => pileTitleOf(r.originalName))).size,
  };
}

/**
 * The bot's side for Abrasive Allies (#1513): the different affiliations, lowercased, of the personnel of
 * a deck file's `Deck:` section. A deck line is a name and a subtitle, as the card data names a row, with
 * a version suffix, so each line is matched to its row by `pileTitleOf`. A line with no row is left out.
 */
export function botAffiliationsOf(deckText: string, rows: ReadonlyArray<DeckCardRow>): string[] {
  const byTitle = new Map<string, DeckCardRow>();
  for (const row of rows) {
    const title = pileTitleOf(row.originalName);
    if (!byTitle.has(title)) byTitle.set(title, row);
  }
  const out = new Set<string>();
  let section = '';
  for (const line of deckText.split('\n')) {
    if (/^\w+:\s*$/.test(line)) {
      section = line.trim();
      continue;
    }
    const match = /^(\d+)\t(.+?)\s*$/.exec(line);
    if (!match || section !== 'Deck:') continue;
    const row = byTitle.get(pileTitleOf(match[2]));
    if (row && row.type.toLowerCase() === 'personnel' && row.affiliation) out.add(row.affiliation.toLowerCase());
  }
  return Array.from(out).sort();
}

// `listedSkills`: the printed skills alone, when `skills` holds the skills the table gives it too (#1958).
type PersonnelRow = Parameters<typeof botPersonnelOf>[0] & TraitsRow & { listedSkills?: string };

/** The printed skills of a row, indexed as `BOT_SKILLS`, and the number of skill dots: one per skill line. */
function printedSkillsOf(text: string | number | undefined): { skills: number[]; dots: number; first?: number } {
  const skills = new Array(BOT_SKILLS.length).fill(0);
  let dots = 0;
  let first: number | undefined;
  const pattern = /(\d+\s+)?([a-z]+)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(String(text ?? '').toLowerCase())) !== null) {
    const i = SKILL_INDEX[match[2]];
    if (i === undefined) continue;
    skills[i] += match[1] ? parseInt(match[1], 10) : 1;
    dots++;
    first ??= i;
  }
  return { skills, dots, first };
}

/** The printed skill levels of a row, indexed as `BOT_SKILLS` (#2460): a personnel the bot commands, as Compromised Tactics reads it. */
export const pilePrintedSkillsOf = (row: { skills?: string | number }): number[] => printedSkillsOf(row.skills).skills;

/** A personnel of the player's hand as a dilemma that reveals the hand reads it (#1525): its printed skills, as indexes of `BOT_SKILLS`, and its Strength. */
export function pileHandPersonnelOf(row: { skills?: string | number; strength?: string | number }): PileHandPersonnel {
  const { skills } = printedSkillsOf(row.skills);
  return { skills: skills.flatMap((n, i) => (n ? [i] : [])), strength: Number(row.strength) || 0 };
}

/**
 * A personnel row as the pile's dilemmas read it: the bot's personnel, with its species, affiliation,
 * skill dots and printed profile, and whether a dilemma cannot stop it (#2167). Its first skill is the first of `listedSkills` when the row has them, the
 * printed skills that `skills` starts with, and `firstSkillLevel` its listed level. `lossSuspended` is `botPersonnelOf`'s: Sphere 117 holds (#1363).
 */
export function pilePersonnelOf(
  row: PersonnelRow,
  mission?: AttemptedMission,
  facts?: BotTableFacts,
  lossSuspended = false,
): PilePersonnel {
  const base = botPersonnelOf(row, mission, facts, lossSuspended);
  const { skills, dots, first: firstOfText } = printedSkillsOf(row.skills);
  const listed = row.listedSkills !== undefined ? printedSkillsOf(row.listedSkills) : undefined;
  const first = listed ? listed.first : firstOfText;
  const species = String(row.species ?? '')
    .toLowerCase()
    .split('/')
    .map((x) => x.trim())
    .filter(Boolean);
  // The "next ability" of a skill loss in force is lost with the skills (#1360, #2824), as `botPersonnelOf` leaves out a gain.
  const loss = row.loss !== undefined ? row.loss : personnelLossOf(row);
  const nextLost = !!loss?.nextAbility && !!loss.table && !lossSuspended && tableConditionHolds(loss.table, facts);
  const immunities = facedImmunitiesOf(row).filter(
    ({ when, nextAbility }) => !(nextAbility && nextLost) && (!when.mission || (!!mission && missionPasses(when.mission, mission))),
  );
  return {
    ...base,
    species,
    affiliation: String(row.affiliation ?? '').toLowerCase(),
    skillDots: dots,
    hologram: species.includes('hologram'),
    printed: {
      skills,
      attrs: [Number(row.integrity) || 0, Number(row.cunning) || 0, Number(row.strength) || 0],
    },
    ...(first !== undefined ? { firstSkill: first } : {}),
    ...(listed && first !== undefined ? { firstSkillLevel: listed.skills[first] } : {}),
    ...(cannotBeStoppedOf(row) ? { cannotBeStopped: true as const } : {}),
    ...(immunities.length ? { immunities } : {}),
  };
}
