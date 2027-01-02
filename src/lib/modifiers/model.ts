// The kind of a static modifier (#1887): a row of plain data, with no function of the registry, so the card
// definitions of `src/lib/cards/` build their rows from it with no import of `index.ts`, which imports them.

import type { CostFacts, CostPlay, ModelCost } from '../costModels/model';
import type { DownloadTest } from '../effectSteps';
import type { DilemmaImmunity, KeywordChange, MissionCondition, SelfGain, SkillLoss } from '../dilemmaBot/gains';
import type { SelectionChange } from '../dilemmaBot/pile/model';
import type {
  Condition,
  MissionQuery,
  TableSource,
  TableView,
  TraitQuery,
  ViewCard,
  ViewMission,
  ViewShip,
  ViewTableCard,
} from '../tableView';
import type { CrewedCard } from './words';

/** A personnel's attributes. */
export type PersonnelQuantity = 'integrity' | 'cunning' | 'strength';
/** A ship's attributes: its Range, its Weapons and its Shields. */
export type ShipQuantity = 'range' | 'weapons' | 'shields';
/** A quantity a row adds to: summed, then floored at 0. */
export type AmountQuantity = PersonnelQuantity | ShipQuantity;
/**
 * Every quantity: the amounts, the span total of a move and the 2 between quadrants it adds, the cost of a play
 * and the counters of the turn (#1888).
 */
export type Quantity =
  | AmountQuantity
  | 'span'
  | 'quadrantWaiver'
  | 'cost'
  | 'counterLimit'
  | 'skills'
  | 'selfGain'
  | 'skillLoss'
  | 'keywords'
  | 'icons'
  | 'staffedByTitle'
  | 'staffing'
  | 'commandsShipAboard'
  | 'hqEngagement'
  | 'regions'
  | 'consume'
  | 'hqPlacement'
  | 'beneath'
  | 'points'
  | 'requirementAttributes'
  | 'byDilemmas'
  | 'facedSelection'
  | 'asIfInCombat'
  | PermissionQuantity;

/**
 * The actions a permission allows or forbids (#1915): the play of the card ("To play this event, you must …"), the
 * place it plays to ("may (and must) play to …"), a mission attempt ("cannot attempt missions") and a spend of
 * counters to draw ("You cannot spend counters to draw cards"), and a stop of the card itself ("he cannot be stopped",
 * #2167), which the dilemma bot reads while the card faces a dilemma (`cannotBeStoppedOf`), and a loss of command of the
 * card itself ("Cards you own cannot make you lose command of this event", #2448), which every take of command reads
 * (`mayLoseCommandTo`), and a play of the cards placed on the card as if they were in hand (`playFrom`, #2517, "you may
 * play interrupts on this event as if they were in hand"), or of the card itself from on a core card (#2518, "you may
 * play this interrupt from on your {Watch Dog}"), which the offers of the hand's interrupts read (`asIfInHandOf`), and
 * a ship's move to a different mission (`move`, #3283, Chaotic Space's "This ship cannot move to (or be placed at) a
 * different mission"), which `ruleWarningsOf` reads. A permission has no number: it is in no amount's sum.
 */
export type PermissionQuantity = 'play' | 'playPlace' | 'attempt' | 'spendToDraw' | 'stop' | 'loseCommand' | 'playFrom' | 'move';

export const PERMISSION_QUANTITIES: readonly PermissionQuantity[] = [
  'play',
  'playPlace',
  'attempt',
  'spendToDraw',
  'stop',
  'loseCommand',
  'playFrom',
  'move',
];

/**
 * A permission's change: `forbid`, the action breaks the rule unless the row's condition holds; `allow`, the action
 * is open where the row says, a place a play may go to.
 */
export type Permission = 'allow' | 'forbid';

export const PERSONNEL_QUANTITIES: readonly PersonnelQuantity[] = ['integrity', 'cunning', 'strength'];
/** The quantities of `ATTRIBUTE_REGISTRY`: a personnel's attributes and a ship's Weapons and Shields. */
export const ATTRIBUTE_QUANTITIES: readonly AmountQuantity[] = ['integrity', 'cunning', 'strength', 'weapons', 'shields'];

/**
 * Where the source card must stand for its row to apply:
 * - `self`: the card is its own target: a personnel in an away team or a crew, a ship on a ship row (for its
 *   Range, a ship anywhere);
 * - `group`: a personnel or an equipment of an away team or a crew;
 * - `aboard`: a personnel of a ship's crew;
 * - `placedOnShip`: placed on a ship;
 * - `placedOnCore`: placed on a core card, of the title `onTitle` when the row names one (#2518);
 * - `shipRow`: a ship on a ship row;
 * - `missionCard`: placed on a mission card;
 * - `mission`: the mission card of a slot;
 * - `core`: the core;
 * - `commanded`: an unstopped personnel in an away team or a crew;
 * - `moveMission`: the card of either mission of a move;
 * - `moveShip`: the moving ship;
 * - `played`: the card being played, for its own cost (#1888);
 * - `unstopped`: an unstopped personnel of an away team or a crew, never the brig (#1888);
 * - `attempt`: no card: an earlier dilemma of the attempt (#1889). No evaluator reads it.
 *
 * A personnel or a ship at any of these places must be unstopped (#1942, Glossary › "stopped", p. 20); an
 * equipment never stops.
 *
 * A cost row of `core` reads its title in the core, and one of `mission` the mission card of one of the player's
 * slots, asked with its slot.
 */
export type SourcePlace =
  | 'self'
  | 'group'
  | 'aboard'
  | 'placedOnShip'
  | 'placedOnCore'
  | 'shipRow'
  | 'missionCard'
  | 'mission'
  | 'core'
  | 'commanded'
  | 'moveMission'
  | 'moveShip'
  | 'played'
  | 'unstopped'
  | 'attempt';

/**
 * The cards a row changes, relative to its source: the source itself (`self`), each card of its away team or crew,
 * the source counting or not as the change says (`group`), the crew of the source ship (`crew`), the ship the
 * source is aboard or placed on (`itsShip`), every ship on a ship row (`shipsOnRows`), any card, a card off the
 * table too (`any`), or a move: its two missions and its ship (`move`), the card being played (`play`, #1888), or
 * the counters the player may spend this turn (`turnLimit`, #1888); for an `attempt` row, every attempting
 * personnel (`attempting`) or the one card of `targetId` (`card`), which no evaluator reads (#1889); every personnel
 * the player commands, in an away team or a crew, a stopped one too (`commanded`, #2111); the cards placed on the
 * source (`placedOn`, #2517); every personnel at the source's mission, in its away team or a crew there (`atMission`,
 * #2837); every attempting personnel the player commands but does not own (`notOwned`, #2462).
 */
export type TargetRelation =
  | 'self'
  | 'group'
  | 'crew'
  | 'itsShip'
  | 'shipsOnRows'
  | 'any'
  | 'move'
  | 'play'
  | 'turnLimit'
  | 'attempting'
  | 'card'
  | 'commanded'
  | 'atMission'
  | 'placedOn'
  | 'itsMission'
  | 'notOwned';

/**
 * How long a row applies: while its source stands in its place, for the next play of the turn that passes its
 * test (`nextPlay`, #1888: "the next … you play this turn"), a discount the card's own play leaves, which the log
 * keeps (`pendingDiscountsOf`), or for the rest of the attempt (`thisAttempt`, #1889), the bonus and the losses of
 * the bot's `PileModifiers`, never in the registry.
 */
export type Scope = 'whileInPlay' | 'nextPlay' | 'thisAttempt';

/** A card a row reads: a view card, with its crew for a ship. */
export type ModifierCard = CrewedCard;

/** What a change of an amount reads. */
export interface AmountContext {
  view: TableView;
  /** The card of the row. */
  source: ModifierCard;
  /** The card it changes. */
  target: ModifierCard;
  /**
   * The slot of the source's place (`mission`, `missionCard`, `shipRow`), or of the target's group (`self`,
   * `group`), or of a ship on a ship row (`self`); absent elsewhere.
   */
  slot?: ViewMission;
  /** The away team or the crew of the target (`self` of a personnel, `group`). */
  group?: ViewTableCard[];
  /** The ship whose crew is the group (`group`, `self` of a personnel), or the target ship. */
  ship?: ViewShip;
  /** The Range of a ship on the table, the card text on. */
  rangeOf: (ship: ModifierCard) => number;
}

/**
 * A counted change (#1833): `per` for each of `count` items, capped by the signed `limit` the card prints, "+1 for
 * each Cadet aboard (limit +4)" is `{ count, per: 1, limit: 4 }`, "Integrity -1 for each … (limit -3)" `{ per: -1,
 * limit: -3 }`. The evaluator applies the limit; a row never writes it.
 */
export interface CountedChange<C> {
  count: (c: C) => number;
  per: number;
  limit?: number;
}

/**
 * A change of an amount: a number, one read from the table, a counted change, or the sum of several, as a ship's
 * Range less 3 when crowded beside its capped count.
 */
export type Delta = number | ((c: AmountContext) => number) | CountedChange<AmountContext> | readonly Delta[];

/** `per` for each of `count`, at most `limit` (signed). */
export const counted = <C>(count: (c: C) => number, per: number, limit?: number): CountedChange<C> =>
  limit === undefined ? { count, per } : { count, per, limit };

/** `total` capped by the signed `limit`: at most a positive one, at least a negative one. */
export const clampToLimit = (total: number, limit: number | undefined): number =>
  limit === undefined ? total : limit >= 0 ? Math.min(total, limit) : Math.max(total, limit);

/** The value of a counted change. */
export const countedAmount = <C>(change: CountedChange<C>, c: C): number => clampToLimit(change.count(c) * change.per, change.limit);

/**
 * What a change of the span total reads: the source card, the move and the table (#2154), so a row can read whether
 * a mission is complete, which ships stand at the destination, or every mission's Regions. The moving ship still
 * stands at `from` in it.
 */
export interface MoveContext {
  source: ViewCard;
  from: ViewCard;
  to: ViewCard;
  ship: ModifierCard;
  view: TableView;
}

/**
 * A change of the span total: a reduction, before the floor, or the total a move requires, last. A reduction with
 * `onceEachTurn` ("You may do this only once each turn.") applies to the first move of the turn it reduces, and to none
 * after it that turn: the move records it (`spanOnceKeyOf` in `TableView.spanOnce`).
 */
export type SpanChange = { reduce: (m: MoveContext) => number; onceEachTurn?: true } | { set: (m: MoveContext, total: number) => number };

/** What a change of a play's cost reads (#1888): the play, the facts of the table and their source. */
export interface CostContext {
  play: CostPlay;
  facts: CostFacts;
  source: TableSource;
  /** The slot of the mission card of a `mission` row. */
  slot?: number;
  /** The words of the row's condition, which held; '' for a row with none. */
  because: string;
}

/**
 * A change of a play's cost (#1888): the cost it sets, with its reason, or null where it changes nothing. A change
 * that sets the printed cost is still a part of the charge.
 */
export type CostChange = ((c: CostContext) => ModelCost | null) & {
  /** The counted change the function applies to the printed cost, for a reader of its limit (#1833). */
  counted?: CountedChange<CostContext>;
};

/** A discount for the next play of the turn whose card passes `applies` (`nextPlay`): its label and its counters. */
export interface NextPlayDiscount {
  label: string;
  amount: number;
  applies: (play: CostPlay) => boolean;
}

/** What a change of the turn's counters reads (#1888): the facts of the table and their source. */
export interface LimitContext {
  facts: CostFacts;
  source: TableSource;
  because: string;
}

/** The counters a row adds to the turn's limit, or the most it may reach (#1888), with why, or null. */
export type LimitChange =
  | { grant: (c: LimitContext) => { amount: number; reason: string } | null; cap?: undefined }
  | { cap: (c: LimitContext) => { amount: number; reason: string } | null; grant?: undefined };

/**
 * The skills a row gives (#1836), added to a personnel's printed skills: "Each of your non-unique Science personnel
 * present gains Exobiology, Programming, and Transporters." `gain` spells each skill as the card data does, once
 * per level; `who` is the printed traits a target must have, and `unique` its uniqueness; `where` any other test,
 * over the target and its place.
 */
export interface SkillGain {
  gain: string[];
  who?: TraitQuery & { unique?: boolean };
  where?: (c: AmountContext) => boolean;
}

/**
 * A change of the icons of the personnel the player commands (#2570), plain data: "Each unique personnel you command
 * gains [AU]." `who` is over the printed traits; the icons are tokens, lowercased: "[cmd]".
 */
export interface IconChange {
  who: TraitQuery & { unique?: boolean };
  gain?: string[];
  lose?: string[];
  /**
   * Of a ship's row for its crew (#2840): the change holds while an unstopped personnel aboard is the ship's Commander
   * (`isCommanderOf`): "While your corresponding Commander is aboard this ship, …".
   */
  commanderAboard?: true;
}

/**
 * A change of a ship's staffing requirements (#3271), plain data: "Add [Cmd] to the staffing requirements of each of
 * your ships", "subtract a [Cmd] icon from that ship's staffing requirements". The icons are tokens, lowercased:
 * "[cmd]". `shipClass`, lowercased as the `class` column reads, limits it to the ships of that class: "your
 * Defiant-class ship" is "defiant class".
 */
export interface StaffingChange {
  add?: string[];
  subtract?: string[];
  shipClass?: string;
}

/** What a row changes: each quantity with its own change. One shared change is the same function under each. */
export interface ModifierChanges extends Partial<Record<AmountQuantity, Delta>>, Partial<Record<PermissionQuantity, Permission>> {
  span?: SpanChange;
  /** Whether a move between different quadrants adds no 2. */
  quadrantWaiver?: (m: MoveContext) => boolean;
  /** The cost of a play: a change while the source stands, or the discount of the next play (`nextPlay`). */
  cost?: CostChange | NextPlayDiscount;
  counterLimit?: LimitChange;
  /** The skills it gives (#1836). */
  skills?: SkillGain;
  /**
   * A personnel's gain to itself (#2109), read by the dilemma bot's `personnelGainsOf` of `gains.ts`, and by
   * `attributeOf` and `skillsGainedOf` for the gains the table counts (`tableCountsGain`, #2110).
   */
  selfGain?: SelfGain;
  /** A personnel's loss of all of its skills (#1360, #2109), the dilemma bot's, read by `personnelLossOf`. */
  skillLoss?: SkillLoss;
  /**
   * The keywords the targets gain and lose (#1363, #2111), read by `keywordChangesOn` for the dilemma bot's table
   * facts, and by `keywordChangesInForce` for the dilemma lab's decks. No other trait reader of the table reads it.
   */
  keywords?: KeywordChange;
  /**
   * The icons the targets gain and lose (#2570): "Each of your [Stf] personnel loses [Stf] and gains [Cmd]." Read by
   * `iconChangesOfCore` while the table view builds each personnel in play, so every reader of its icons sees them.
   */
  icons?: IconChange;
  /**
   * What staffs the ship whatever its staffing requirements (#2840): "While your Borg Queen is aboard this ship, it is
   * staffed", an unstopped personnel aboard of this card title, lowercased, the subtitle never read (Glossary › naming
   * cards, p. 18). Read by `isStaffed` through `staffedByTitleOf`.
   */
  staffedByTitle?: string;
  /** The icons added to and subtracted from a ship's staffing requirements (#3271), read by `isStaffed` through `staffingChangesOf`. */
  staffing?: StaffingChange;
  /**
   * The personnel is the corresponding Commander of the ship it is aboard (#3091), a non-unique ship of this affiliation,
   * lowercased: "This personnel is the corresponding Commander of your non-unique [Baj] ship that he is aboard." Read by
   * `rowAboard`, which names that ship in the row's keywords, so every reader of a Commander (`isCommanderOf`) sees it.
   */
  commandsShipAboard?: { nonUnique: true; affiliation: string };
  /**
   * A begin of an engagement involving the ship at a headquarters mission (#3068): Queen's Borg Cube's "You may use a
   * card which begins an engagement to begin one involving this ship even if it is at a headquarters mission", which
   * lifts "You cannot begin an engagement at a headquarters mission." (Other Important Rules › Engagements, p. 14) for
   * this ship only. Read by `engagementShipsOf` through `engagesAtHeadquartersOf`.
   */
  hqEngagement?: true;
  /**
   * The Regions the mission card it is placed on gains (#2571), as the card data writes them: "This mission gains
   * Region: Delphic Expanse" is `['Delphic Expanse']`. Read by `regionsGainedOf` where a mission's row in play is built
   * (`inPlayRowOf`), so every reader of its Regions sees them.
   */
  regions?: string[];
  /**
   * The change of a revealed Consume dilemma's count at the source's mission (#2485), "place one less dilemma under this
   * mission than that Consume dilemma indicates": -1. Read by `consumeChangeAt`; the count is floored at 0.
   */
  consume?: number;
  /**
   * Another destination for a place "on/at your headquarters mission" (#2487), read by `headquartersPlacementsOf` for
   * the resolver of that destination (`headquartersDestinationsOf`): "that personnel may be placed aboard your [Voy] ship
   * instead" (Finding Our Way). A "may": the resolver adds the destination beside the headquarters missions.
   */
  hqPlacement?: HeadquartersPlacement;
  /**
   * The rules of the cards placed beneath the mission card the row stands on (#2863), read by `beneathRulesOf`: Ferenginar
   * Financial Hub's "When you place a card beneath this mission, place it face down. Dilemmas cannot be placed beneath
   * this mission."
   */
  beneath?: BeneathRules;
  /**
   * The change of a mission's points (#2926), "this mission is worth 10 more points", read by `pointsChangeOf` where the
   * table view builds its missions, so the view's `points`, the mission row's point box and every "worth 40 or more"
   * reader see the current value. A standing change; one "while your personnel are attempting this mission" reads the
   * view's `attempt`, so it lasts until the end of the attempt.
   */
  points?: (c: PointsContext) => number;
  /**
   * The reduction of each attribute requirement of a mission, the number after `>` (#2928), "reduce its attribute
   * requirements by 2 (limit 10)", read by `requirementAttributesReductionOf` where the practice attempt builds the
   * attempted mission's row (`missionRowOnTable`), so the bot's search and the cover step read it. A counted change, so
   * its "limit" caps it (`rowLimits`); one "until the end of that mission attempt" counts nothing outside the attempt.
   */
  requirementAttributes?: CountedChange<PointsContext>;
  /**
   * A standing protection of the target from dilemmas while the row holds (#2920): "this personnel cannot be killed or
   * stopped by dilemmas" (Mullibok Gnarled and Battered Old Tree), read by `cannotBeStoppedByDilemmasOf` and
   * `cannotBeKilledByDilemmasOf` where the practice attempt builds the personnel the dilemma bot reads, as the timed mark
   * of a `forbid` step is (#2685). One that holds only
   * against some dilemmas or beside some personnel (#2824, `DilemmaImmunity.when`) goes to the bot as it is, and the play
   * reads it for each dilemma (`facedImmunitiesOf`). A stop or kill by the failed attempt is not by a dilemma, and still applies.
   */
  byDilemmas?: DilemmaImmunity;
  /**
   * A change of the selections of each dilemma the target faces, while the row holds (#2827), read by `facedSelectionsOf`
   * where the practice attempt builds the play of the faced dilemma, as the timed changes of an ability's use are.
   */
  facedSelection?: FacedSelection;
  /**
   * The personnel that count as in combat for the cards of one keyword only (#3272), "he and each of your [TOS] personnel
   * present may use Hand Weapons as if they were in combat": the source itself and each other of its group that passes
   * `who`. Read by `asIfInCombatOf` while the table view is built, into the view's `asIfInCombat`.
   */
  asIfInCombat?: AsIfInCombat;
}

/** The change of `asIfInCombat` (#3272): the keyword of the cards it is for, lowercased, and the test of the others. */
export interface AsIfInCombat {
  keyword: string;
  who: (p: ViewCard) => boolean;
}

/**
 * What a `facedSelection` change does (#2827): `excludeChosen`, "he and each Honor personnel present cannot be randomly
 * selected by that dilemma" (Klag Second Officer), the source and each personnel facing it with the skill `withSkill`; or
 * `randomIsPlayerChoice`, "each random selection made by the faced dilemma is your choice" (Jonathan Archer Novice
 * Mediator). It holds for a dilemma that requires one of `requires`, a lower-case skill, and at a mission of `mission`.
 */
export type FacedSelection = { requires?: string[]; mission?: MissionCondition } & (
  { to: 'excludeChosen'; withSkill: string } | { to: 'randomIsPlayerChoice' }
);

/** What a change of a mission's points reads (#2926): the view, the source mission card and its slot, and the target slot. */
export interface PointsContext {
  view: TableView;
  source: ViewCard;
  /** The slot of the source mission card. */
  slot: ViewMission;
  /** The slot whose points it changes. */
  mission: ViewMission;
}

/** The rules of the cards placed beneath one mission (#2863, `ModifierChanges`); each field it has holds. */
export interface BeneathRules {
  /** A card placed beneath it goes face down. */
  faceDown?: true;
  /** No dilemma is placed beneath it. */
  noDilemmas?: true;
}

/**
 * Where a card that a place puts "on your headquarters mission" may go instead (#2487, `ModifierChanges`): aboard a ship
 * (`aboard`), or (#2863) at the mission card the row stands on (`here`), Caretaker's Array's "that ship may be placed
 * here instead", or (#2959) for an event placed on a mission card, at that mission, To Rule in Hell's "that personnel
 * may be placed at this mission"; or (#2959) for a card's own row (`self`), at each of the player's missions that pass
 * `at`, U.S.S. Relativity's "When a card instructs you to place this ship at your headquarters mission, you may place it
 * at your [Fed] space mission".
 */
export type HeadquartersPlacement = {
  /** The types of the placed card it covers, lowercased: "personnel". */
  types: string[];
  /** Its words for the panel: "your [Voy] ship". */
  text: string;
} & (
  | {
      /** Aboard one of the player's ships that passes the test (by its printed card): "your [Voy] ship". */
      aboard: DownloadTest[];
      here?: never;
      at?: never;
    }
  | { here: true; aboard?: never; at?: never }
  | { at: MissionQuery; aboard?: never; here?: never }
);

export interface ModifierRow {
  /** The title, less its version suffix, as the card data names it ("U.S.S. Enterprise-J"). */
  title: string;
  source: SourcePlace;
  target: TargetRelation;
  changes: ModifierChanges;
  /** The row applies only while it holds, read from the view. */
  condition?: Condition;
  scope: Scope;
  /**
   * Each title counts once for a target, however many copies stand there: the cost rows of the player's missions
   * and personnel (#1888), asked once per title.
   */
  eachTitleOnce?: boolean;
  /** The name a cost row's suggestions show, when it is not the title: "Seska" (#1888). */
  label?: string;
  /** The card id of a `card` target. */
  targetId?: string;
  /**
   * A permission's words when no condition gives them (#1917): "personnel aboard this ship cannot attempt missions",
   * as its warning reads them.
   */
  words?: string;
  /** The mission a `playPlace` row names (#1917), as a brace reference: "Ba'ku Planet", matched as `titleMatches` matches it. */
  playTo?: string;
  /** An `attempt` row of the core (#1917): the fewest personnel an attempt may begin with. */
  minAttempting?: number;
  /**
   * The causes a `loseCommand` row refuses (#2448): `owned`, a card that the card's own commander owns ("Cards you own
   * cannot make you lose command of this event"). A row without it refuses every cause.
   */
  refuses?: 'owned';
  /**
   * The title of the core card a `placedOnCore` source must stand on (#2518), as a brace reference: "Watch Dog" of Lustful
   * Distraction's "you may play this interrupt from on your {Watch Dog}".
   */
  onTitle?: string;
}

/** Each copy of the title `title` in `source` changes `changes` of `target`, while `whileInPlay`. */
export const row = (
  title: string,
  source: SourcePlace,
  target: TargetRelation,
  changes: ModifierChanges,
  extra: Partial<ModifierRow> = {},
): ModifierRow => ({
  title,
  source,
  target,
  changes,
  scope: 'whileInPlay',
  ...extra,
});

/** One change under each of `quantities`: "this ship is attributes +2" changes its Range, Weapons and Shields. */
export const each = (quantities: readonly AmountQuantity[], delta: Delta): ModifierChanges =>
  Object.fromEntries(quantities.map((q) => [q, delta]));

const isCounted = (d: Delta): d is CountedChange<AmountContext> => typeof d === 'object' && !Array.isArray(d);

// The limits of a delta, each part of a sum.
const deltaLimits = (d: Delta | undefined): number[] =>
  d === undefined || typeof d !== 'object'
    ? []
    : Array.isArray(d)
      ? d.flatMap(deltaLimits)
      : isCounted(d) && d.limit !== undefined
        ? [d.limit]
        : [];

/**
 * The signed limits of a row's counted changes (#1833), each quantity's and its cost's, in quantity order: what
 * the registry test checks against the "(limit …)" its card prints.
 */
export function rowLimits(r: Pick<ModifierRow, 'changes'>): number[] {
  const amounts: readonly AmountQuantity[] = [...PERSONNEL_QUANTITIES, 'range', 'weapons', 'shields'];
  const limits = amounts.flatMap((q) => deltaLimits(r.changes[q]));
  const cost = r.changes.cost;
  if (typeof cost === 'function' && cost.counted?.limit !== undefined) limits.push(cost.counted.limit);
  if (r.changes.requirementAttributes?.limit !== undefined) limits.push(r.changes.requirementAttributes.limit);
  if (r.changes.selfGain?.limit !== undefined) limits.push(r.changes.selfGain.limit);
  return limits;
}

/**
 * The exception of a loss of all skills (#3273), "lose all his skills (except Honor)": the skills it keeps, each spelled
 * as `SKILLS` spells it. "Whenever "all skills" are … subtracted from a card, all levels of those skills are …
 * subtracted" (Glossary › skills, p. 19), so a kept skill keeps every level, printed, given by the table and gained. The
 * one shape of the cost step `lose` of `allSkills`, the attempt step `LoseStep` and `TimedChange.keptSkills`.
 */
export type SkillsKept = string[];

/**
 * A change an effect made for the rest of the attempt (#1835): "make the ship he is aboard Weapons +5 until the end
 * of this mission attempt". Plain numbers, so the save keeps it on `Attempt.timed` and `endAttempt` ends it; the
 * view carries it (`TableView.timed`), and `attributeOf` and `rangeOf` add it to the card of `targetId`.
 */
export interface TimedChange {
  /** The title of the card whose ability made it. */
  title: string;
  /** The instance id of that card. */
  sourceId: string;
  /** The instance id of the card it changes. */
  targetId: string;
  changes: Partial<Record<AmountQuantity, number>>;
  /**
   * The skills it gains (#1958), each spelled as `SKILLS` spells it, once per level; absent: none, as in a save from
   * before #1958. A gained skill is not a listed skill, and a skill it already has is one more level (Rulebook v4,
   * "Important Game Terms" › Skills, p. 9: "New skills that are gained are not "listed skills". If a personnel gains a
   * skill he or she already has, it increases his or her level of that skill.").
   */
  skills?: string[];
  /** The keywords it gains (#2398), lowercased, as `keywordsOf` reads them; absent: none. */
  keywords?: string[];
  /**
   * The species the target becomes while it lasts (#2945, Juliana Tainer Unknowing Automaton's "become a species of
   * your choice until the end of that dilemma"), spelled as the card data spells it ("Romulan"). It replaces the printed
   * species and adds none; the latest such change wins (`timedSpeciesOf`). Absent: none.
   */
  species?: string;
  /**
   * The target loses all of its skills while it lasts (#2399, Stricken Dumb): printed, given by the table and gained, so
   * the readers of its skills read none, save those of `keptSkills`. Absent: none lost.
   */
  losesSkills?: true;
  /**
   * The exception of `losesSkills` (#3273, Forra Gegen Unorthodox Theorist's "lose all his skills (except Honor)"): the
   * skills the loss keeps, every level of each (`SkillsKept`). It means nothing without `losesSkills`. Absent: none kept.
   */
  keptSkills?: SkillsKept;
  /**
   * The skills the target loses while it lasts (#2610, Reconfigure, Deleted Subroutines), each spelled as `SKILLS`
   * spells it: every level of each, printed, given by the table and gained, so the readers of its skills read none of
   * them. Absent: none lost.
   */
  lostSkills?: string[];
  /** The keywords the target loses while it lasts (#2610), lowercased, as `keywordsOf` reads them; absent: none. */
  lostKeywords?: string[];
  /**
   * The levels of skills the target loses while it lasts (#2984, Chang Gorkon's Chief of Staff's "have him lose 2
   * Treachery"), each spelled as `SKILLS` spells it, once per level: one level of the skill gone for each, printed,
   * given by the table or gained. "When a skill is lost (subtracted), only one level of that skill is lost." (Glossary ›
   * skills, p. 19). A loss of a specific amount is a reduction (Glossary › modifications, 3, p. 18). Absent: none.
   */
  reducedSkills?: string[];
  /**
   * The target cannot use its abilities, attributes and skills while it lasts (#2483, Deal With the Count Man): its
   * modifier rows apply nowhere, it offers no order, attempt ability or trigger, its Integrity, Cunning and Strength are
   * 0 and it has no skill, as for `losesSkills`. Its other characteristics stay usable. The nearest rule is Glossary ›
   * stopped (p. 20): "You cannot use the game text, attributes, icons, or any other characteristic of any of your
   * personnel or ships that are stopped". Absent: none.
   */
  cannotUse?: true;
  /**
   * The ship's own "you may play … aboard this ship. You may do this only once each turn." is used up this turn (#3091,
   * U.S.S. Enterprise-C Temporal Linchpin): `placeTableOf` reads it, so the crew is no place of that clause. Absent: none.
   */
  hostUsed?: true;
  /**
   * The target cannot be stopped by dilemmas while it lasts (#2685, Leap of Faith, a `forbid` step): the dilemma bot's
   * `PilePersonnel.cannotBeStopped` and `stoppableFacingDilemma` read it, as they read Lore The One's own permission.
   * Absent: none.
   */
  cannotBeStoppedByDilemmas?: true;
  /**
   * The target cannot be stopped at all while it lasts (#3090, Jeffrey Pierce On The Edge, a `forbid` step by
   * `anything`), beside `cannotBeStoppedByDilemmas`: no effect, no end of a combat and no failed attempt stops it, and it
   * pays no cost that stops it (`cannotBeStoppedOn`). The player's own stop by hand still does. Absent: none.
   */
  cannotBeStopped?: true;
  /**
   * The target cannot be killed by dilemmas while it lasts (#2869, George Primmin Starfleet Security, a `forbid` step
   * with `kill`): the dilemma bot's `PilePersonnel.cannotBeKilled` reads it. Absent: none.
   */
  cannotBeKilledByDilemmas?: true;
  /**
   * The mission card `targetId` cannot be attempted while it lasts (#2671, Indomitable, a `forbid` step of the verb
   * attempt): `attemptWarningsOf` warns on an attempt there. Absent: none.
   */
  cannotBeAttempted?: true;
  /**
   * The player can begin no combat and no engagement while it lasts (#3070, Maleth, a `forbid` step of the verb begin
   * combat), keyed to its source card: `beginGroupsOf` reads it. Absent: none.
   */
  cannotBeginCombat?: true;
  /**
   * A change of the requirements of the dilemma `targetId` (#2400): every level of `skill` replaced with `level` of
   * `with`, both spelled as `SKILLS` spells them, keyed to that dilemma (`untilDilemma`). No reader of a card's numbers
   * or skills reads it; the bot's play of that dilemma does (`PileAttempt.faceRequirementChanges`). Its attribute form
   * (#2609): the attribute requirements on `attributes` met with `with`, each spelled Integrity, Cunning or Strength.
   * Its subtract form (#2672): one level of the skill `subtract` lost from the requirements of the mission card
   * `targetId`, to the end of the attempt (`coverChoiceOf`). Its reduce form (#2919, Sinaren): each attribute requirement
   * of the dilemma `targetId` changed by `reduceAttributes` (negative: reduced), keyed to that dilemma; keyed to a mission card
   * (#2954, Chakotay Steadfast Commander), each attribute requirement of that mission, to the end of the attempt
   * (`requirementAttributesReductionOf`). Absent: none.
   */
  requirement?:
    | { skill: string; with: string; level: number }
    | { attributes: string[]; with: string }
    | { subtract: string }
    | { reduceAttributes: number };
  /**
   * The target has gained the text "… may be excluded from random selections" while it lasts (#2913, James T. Kirk
   * Experienced Commander, a `modify` step with `grantsExclusionFromRandomSelections`): no reader of a card's numbers
   * reads it; the condition `mayExcludeFromRandomSelections` of the card's attempt ability row does. Absent: none.
   */
  mayExcludeFromRandomSelections?: true;
  /**
   * A change of who makes the selections of the dilemma `targetId` (#2435, `SelectionChange`): Overrun's "each random
   * selection made by that dilemma your choice", to the end of the attempt, or Rousing Reminiscence's "make the selection
   * random instead", keyed to that dilemma (`untilDilemma`). The bot's play of that dilemma reads it
   * (`PileAttempt.faceSelectionChanges`). Absent: none.
   */
  selection?: SelectionChange;
  /**
   * The personnel an `excludeChosen` change leaves out of the random selections of the dilemma `targetId` (#2611,
   * Shrouded in Light), by instance id; on the table's `turnTimed` (#2919, Dereth Determined Honatta), of every dilemma
   * faced this turn; keyed to that personnel itself (`targetId`) on the attempt (#2950, Fennim Incisive Physician), of
   * every dilemma of the attempt. Absent: none.
   */
  excluded?: string;
  /**
   * The card id of the dilemma it lasts for (#1956), "until the end of that dilemma": the table drops the change as
   * soon as that dilemma is no longer the one being faced (`pruneDilemmaTimed`), before `endAttempt`, and it does not
   * come back when the card returns to the top. Absent: until the end of the attempt, as in a save from before #1956.
   */
  untilDilemma?: string;
}
