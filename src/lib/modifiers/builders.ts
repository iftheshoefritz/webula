// The builders of the modifier rows of the card definitions (#2000): a row with no title, which `defineCard` stamps,
// the changes several cards share, and the play requirements in the words of their cards. It is a leaf, as
// `model.ts` and `words.ts` are: the registry (`index.ts`) imports `src/lib/cards/`, so a set file that imported the
// registry would be a cycle.

import { AFFILIATION_ABBREVIATIONS } from '../missionRequirements';
import { commands, missions as viewMissions, personnel, type Condition, type PersonnelQuery, type TableView, type ViewCard } from '../tableView';
import { counted, each, PERSONNEL_QUANTITIES } from './model';
import type { AmountContext, AmountQuantity, Delta, ModifierCard, ModifierChanges, ModifierRow, SourcePlace, TargetRelation } from './model';
import { crewPersonnel, hasKeyword, hasWholeIcon, hasWord, othersIn } from './words';

/** A row before `defineCard` stamps its title. */
export type ModifierRowInput = Omit<ModifierRow, 'title'>;

/** Each copy of the card in `source` changes `changes` of `target`, while `whileInPlay`: `row` of `model.ts`, less the title. */
export const rowAt = (source: SourcePlace, target: TargetRelation, changes: ModifierChanges, extra: Partial<ModifierRowInput> = {}): ModifierRowInput => ({
  source,
  target,
  changes,
  scope: 'whileInPlay',
  ...extra,
});

/** Each of a personnel's attributes +`n`, "attributes +n". */
export const attributes = (n: Delta) => each(PERSONNEL_QUANTITIES, n);

const SHIP_ATTRIBUTES: readonly AmountQuantity[] = ['range', 'weapons', 'shields'];
/** A ship's attributes +`n`: its Range, its Weapons and its Shields. */
export const shipAttributes = (n: Delta) => each(SHIP_ATTRIBUTES, n);
/** A ship's Weapons and Shields +`n`, its attributes but its Range. */
export const weaponsAndShields = (n: Delta) => each(['weapons', 'shields'], n);

/** `n` while `holds`, else 0. */
export const when = (holds: (c: AmountContext) => boolean, n: number) => (c: AmountContext) => (holds(c) ? n : 0);

/** The others of the source's group that pass `test`. */
export const others = ({ source, group }: AmountContext, test: Parameters<typeof othersIn>[2]) => othersIn(source, group ?? [], test).length;

/** The other personnel the player commands that pass `test`, stopped ones too. */
export const otherCommanded = ({ view, source }: AmountContext, test: (p: ViewCard) => boolean) =>
  personnel(view, { unstopped: false }).filter((p) => p.id !== source.id && test(p)).length;

/** The completed missions the player commands, and the space ones among them. */
export const completedCount = (view: TableView, type?: string) => viewMissions(view, { completed: true, type }).length;

/** The incomplete missions the player commands that are not a headquarters. */
export const incompleteNonHeadquarters = (view: TableView) => viewMissions(view, { completed: false, headquarters: false }).length;

/** A keyword or a species, as the partner tests of `gains.ts` read "an Android" or "an Honor Klingon". */
export const hasTrait = (p: ViewCard, trait: string) => hasKeyword(p, trait) || hasWord(p.row?.species, trait);

/** A ship's Range less `n` while more than `limit` personnel are aboard: the Shuttlepods, Ganges, Rio Grande. */
export const crowded = (ship: ModifierCard, limit: number, n: number) => (crewPersonnel(ship).length > limit ? -n : 0);

/** "This ship is attributes +1 for each [DS9] personnel aboard (limit +5)." The icon is read whole, as for Nog. */
export const ganges = counted(({ source }: AmountContext) => crewPersonnel(source).filter((p) => hasWholeIcon(p, '[ds9]')).length, 1, 5);

/** "While you have a captive, this ship is attributes +2." A captive is a personnel in the brig. */
export const qelPohCaptive = ({ view }: AmountContext) => (view.brig.some((c) => c.type === 'personnel') ? 2 : 0);

/**
 * "While you command two missions that are worth 40 points or more, this ship is Range +2." Read as two missions
 * each worth 40 or more. In a solo game the player commands every mission. (both I.K.S. Qel'Poh)
 */
export const qelPohRange = ({ view }: AmountContext) => (viewMissions(view).filter((m) => (Number(m.card?.row?.points) || 0) >= 40).length >= 2 ? 2 : 0);

// The completed missions the player commands (the Vidiian ships).
const completed = ({ view }: AmountContext) => viewMissions(view, { completed: true }).length;
/** "This ship is Range -1 and Weapons +1 for each completed mission you command." (Vidiian Cruiser, Vidiian Interceptor) */
export const vidiian = { range: (c: AmountContext) => -completed(c), weapons: completed };

const COUNT_WORDS = ['', 'a', 'two', 'three', 'four', 'five', 'six'];

// The affiliation of a bracket token, "[bor]" is "borg"; any other token is an icon.
const AFFILIATIONS: Record<string, string> = Object.fromEntries(Object.entries(AFFILIATION_ABBREVIATIONS).map(([a, token]) => [token, a]));

/** The personnel of the icons `icons` as the card text writes them, "[Pa][Kli]": one affiliation and one icon at most. */
function iconQuery(icons: string): PersonnelQuery {
  const q: PersonnelQuery = { unstopped: true };
  for (const token of icons.toLowerCase().match(/\[[a-z0-9]+\]/g) ?? []) {
    const affiliation = AFFILIATIONS[token];
    if (affiliation ? q.affiliation : q.icon) throw new Error(`"${icons}" names two affiliations or two icons`);
    if (affiliation) q.affiliation = affiliation;
    else q.icon = token;
  }
  return q;
}

/** "You must command `n` `icons` personnel": the requirement of a play, in the words of the card. */
export const mustCommandPersonnel = (n: number, icons: string): Condition =>
  commands({ of: 'personnel', ...iconQuery(icons) }, `${icons} personnel`, { min: n, text: `you must command ${COUNT_WORDS[n]} ${icons} personnel` });

/** The clause "To play this `type`, you must command `n` `icons` personnel." */
export const mustCommandClause = (type: string, n: number, icons: string): string => `To play this ${type}, you must command ${COUNT_WORDS[n]} ${icons} personnel.`;

/** The row of a play requirement: the play of the card breaks the rule unless `condition` holds. */
export const toPlay = (condition: Condition): ModifierRowInput => rowAt('played', 'play', { play: 'forbid' }, { condition });
