// The builders of the modifier rows of the card definitions (#2000): a row with no title, which `defineCard` stamps,
// the changes several cards share, and the play requirements in the words of their cards. It is a leaf, as
// `model.ts` and `words.ts` are: the registry (`index.ts`) imports `src/lib/cards/`, so a card file that imported the
// registry would be a cycle.

import { AFFILIATION_ABBREVIATIONS } from '../missionRequirements';
import {
  commands,
  missions as viewMissions,
  personnel,
  regionsOf,
  type Condition,
  type PersonnelQuery,
  type TableView,
  type ViewCard,
} from '../tableView';
import { counted, each, PERSONNEL_QUANTITIES } from './model';
import type {
  AmountContext,
  AmountQuantity,
  Delta,
  ModifierCard,
  ModifierChanges,
  ModifierRow,
  MoveContext,
  SourcePlace,
  TargetRelation,
} from './model';
import { crewPersonnel, hasKeyword, hasWholeIcon, hasWord, inCombat, inCombatFor, isPersonnel, othersIn, rowQuadrant } from './words';
import { isHeadquarters } from '../playPlaces/words';

/** A row before `defineCard` stamps its title. */
export type ModifierRowInput = Omit<ModifierRow, 'title'>;

/** Each copy of the card in `source` changes `changes` of `target`, while `whileInPlay`: `row` of `model.ts`, less the title. */
export const rowAt = (
  source: SourcePlace,
  target: TargetRelation,
  changes: ModifierChanges,
  extra: Partial<ModifierRowInput> = {},
): ModifierRowInput => ({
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

/**
 * "While in combat, each of your … personnel present is Strength +1." (#3066), a Hand Weapon's row: Strength +1 to each
 * personnel of the equipment's group (Other Important Rules › Present, p. 13) that passes `test` and is involved in the
 * combat in progress (`inCombat`). An engagement is not a combat (Combat and Engagements, pp. 13–14), and a personnel of
 * the group that the combat does not involve gets nothing. A personnel that may use this card as if in combat
 * (`inCombatFor`, #3272) counts as involved.
 */
export const strengthInCombat = (test: (p: ViewCard) => boolean): ModifierRowInput =>
  rowAt('group', 'group', {
    strength: when(
      ({ view, source, target }) => isPersonnel(target) && test(target) && (inCombat(view, target) || inCombatFor(view, source, target)),
      1,
    ),
  });

/**
 * "While this personnel is attempting a mission, he and each of your `icon` personnel present may use `keyword`s as if
 * they were in combat." (#3272): the source and each other attempting personnel of its group with the whole icon, as
 * Nog's reads it (`hasWholeIcon`), count as in combat for the cards of `keyword` (`asIfInCombatOf`).
 */
export const asIfInCombat = (keyword: string, icon: string): ModifierRowInput =>
  rowAt('unstopped', 'group', { asIfInCombat: { keyword: keyword.toLowerCase(), who: (p) => hasWholeIcon(p, icon) } });

/** The others of the source's group that pass `test`. */
export const others = ({ source, group }: AmountContext, test: Parameters<typeof othersIn>[2]) =>
  othersIn(source, group ?? [], test).length;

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
export const qelPohRange = ({ view }: AmountContext) => (viewMissions(view).filter((m) => m.points >= 40).length >= 2 ? 2 : 0);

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
  commands({ of: 'personnel', ...iconQuery(icons) }, `${icons} personnel`, {
    min: n,
    text: `you must command ${COUNT_WORDS[n]} ${icons} personnel`,
  });

/** The clause "To play this `type`, you must command `n` `icons` personnel." */
export const mustCommandClause = (type: string, n: number, icons: string): string =>
  `To play this ${type}, you must command ${COUNT_WORDS[n]} ${icons} personnel.`;

/** The row of a play requirement: the play of the card breaks the rule unless `condition` holds. */
export const toPlay = (condition: Condition): ModifierRowInput => rowAt('played', 'play', { play: 'forbid' }, { condition });

// The tests of the "about to move" rows (#2154): a span row reads its move through them, and names no card.

/** Whether the mission card `m` has the keyword "Region: `region`", `region` lowercased. */
export const inRegion = (m: ViewCard, region: string): boolean => regionsOf(String(m.row?.keywords ?? '')).includes(region);

/** Whether the mission card `m` is a headquarters mission. */
export const isHeadquartersCard = (m: ViewCard): boolean => isHeadquarters(m.row);

/** The quadrant letter of the mission card `m`, lowercased: "a", "g", "d". */
export const quadrantOf = (m: ViewCard): string => rowQuadrant(m.row);

/** Whether the move is between a mission that passes `a` and one that passes `b`, either way. */
export const movesBetween = ({ from, to }: MoveContext, a: (m: ViewCard) => boolean, b: (m: ViewCard) => boolean): boolean =>
  (a(from) && b(to)) || (a(to) && b(from));

/** For a `moveMission` row: the other mission of the move, the one that is not the row's card. */
export const otherEnd = ({ source, from, to }: MoveContext): ViewCard => (from.id === source.id ? to : from);

/** The ships of the slot of the mission card `m`, the moving ship left out. */
export const shipsAt = ({ view, ship }: MoveContext, m: ViewCard) =>
  view.missions.find((slot) => slot.card?.id === m.id)?.ships.filter((s) => s.id !== ship.id) ?? [];

/** The slot of the mission card `m` of the move's table, for its type and whether it is complete. */
export const slotOf = ({ view }: MoveContext, m: ViewCard) => view.missions.find((slot) => slot.card?.id === m.id);

/**
 * "subtract `n` from the Range required" when `holds`: a span reduction. With `onceEachTurn`, "You may do this only
 * once each turn." (#2957): the first move of the turn it reduces records it, and it reduces no later move that turn.
 */
export const subtractWhen = (holds: (m: MoveContext) => boolean, n: number, opts: { onceEachTurn?: true } = {}): ModifierChanges => ({
  span: { reduce: (m) => (holds(m) ? n : 0), ...opts },
});
