import { cardDefinitionOf } from '../cards';
import type { Span } from '../cards/model';
import { cardTitleOf } from '../cardTitle';
import type { PersonnelQuantity, SourcePlace, TargetRelation } from '../modifiers/model';
import type { TraitQuery } from '../tableView';
import { BOT_SKILLS, SKILL_INDEX } from './requirements';

// The skills and attributes a personnel gains from its own game text (#1349, #1350, parts 1 and 2 of
// #1340): "while this personnel is facing a dilemma, …" and "while this personnel is attempting a
// mission, …", each perhaps narrowed to a kind of mission, and "while this personnel is present with
// <partner>, …" (#1356, part 3a), and the heads that read the player's own table: completed missions,
// the discard pile and the core (#1352, part 4), and the loss of every skill "while you command a [bor]
// non-dissident personnel" (#1360). Each clause is a row of its card's definition (#2109): a `SelfGain`
// or a `SkillLoss` on a modifier row, which `personnelGainsOf` and `personnelLossOf` read. The gain and
// the loss are plain data: they cross into the search Web Worker with the `PileAttempt`.

/**
 * When a gain applies. `'facing'`: in every check of a dilemma the personnel faces, and not in the
 * mission-requirements check after the last dilemma. `'attempting'`: in both, for the whole attempt.
 */
export type GainCondition = 'facing' | 'attempting';

/**
 * The kind of mission a gain needs, from "at a [dq] mission", "attempting a space mission" or
 * "attempting a mission worth 50 or more points". Each field set must hold.
 */
export interface MissionCondition {
  /** `'p'` planet or `'s'` space, as `missiontype`. */
  missiontype?: 'p' | 's';
  /** `'a'`, `'d'` or `'g'`, as `quadrant`. */
  quadrant?: 'a' | 'd' | 'g';
  minPoints?: number;
  maxPoints?: number;
  /**
   * The mission's icons, lowercased bracket tokens, each of which it must print: "a [SF] mission" is `['[sf]']`. A
   * mission prints its affiliation icons in its `affiliation` field, "[Fed][SF]" (#2739: a mission's mark is an icon).
   */
  missionIcons?: string[];
  /** "if there are three or less dilemmas beneath that mission": the dilemmas beneath it are at most this many. */
  maxBeneath?: number;
  /**
   * "if there are three or more dilemmas overcome beneath that mission" (#2826): at least this many. A dilemma overcome in
   * the attempt counts from then on, so the gain is settled again after each one (`LivePartnerGain.afterOvercome`).
   */
  minBeneath?: number;
  /** "if your staffed ship is at this mission": a ship of the player's with a crew is at the attempted mission. */
  staffedShip?: true;
  /**
   * "a space mission that requires Acquisition or Treachery" (#2967): the mission's requirements, as the cards in
   * play change them, name one of these skills, lowercased as `BOT_SKILLS`.
   */
  requiresAnySkill?: string[];
}

/**
 * The fields of the attempted mission's row that a `MissionCondition` reads, and the facts of the table at it that the
 * practice attempt adds (`pileAttemptOf`). The dilemma lab has no table and gives none: a condition on one holds, and a
 * counted gain (`GainCount`) counts 0.
 */
export interface AttemptedMission {
  missiontype?: string | number;
  quadrant?: string | number;
  points?: string | number;
  /** Its span, a `GainCount` `missionSpan` (#2826). */
  span?: string | number;
  /** The icons the mission prints, "[Fed][SF]". */
  affiliation?: string | number;
  /** The mission's requirements, its `skills` field: "Acquisition, Treachery, and Cunning>32". Absent: not known. */
  requirements?: string | number;
  /** The number of dilemmas beneath the mission as the attempt starts, a `GainCount` `dilemmasBeneath` too. Absent: not known. */
  beneath?: number;
  /** Whether a ship of the player's with a crew is at the mission. Absent: not known. */
  staffedShip?: boolean;
  /** The equipment of the attempting group as the attempt starts (`GainCount` `equipment`). Absent: not known. */
  equipment?: number;
}

/**
 * One test a partner must pass, a conjunction of printed traits: "a [rom] dissident" is the
 * affiliation and the keyword. Each field set must hold.
 */
export interface PartnerTest {
  /** An affiliation as the `affiliation` field reads it, from a bracket token: "[rom]" is "romulan". */
  affiliation?: string;
  /** "non-[na]": the partner's affiliation is not this one. */
  notAffiliation?: string;
  /** Card icons, the bracket tokens that are not an affiliation: "[pa]", "[cmd]", "[maq]". */
  icons?: string[];
  /** Words the partner's keywords or species must each hold: "dissident", "android". */
  traits?: string[];
  /** "non-dissident": words the partner's keywords and species must not hold. */
  notTraits?: string[];
  /** Skills the partner's base skills must each hold, indexed as `BOT_SKILLS`: "honor". */
  skills?: number[];
  /**
   * The partner's card title, lowercased, from "{odo}": equal to its `cardTitle`, the subtitle never read. "When
   * you name a card, you do so by card title only, not subtitle." (Glossary › naming cards, p. 18).
   */
  title?: string;
  /** The card is a personnel: "personnel" in a test of the discard pile, which holds every type. */
  personnel?: boolean;
  /** "each of your unique personnel" (#2966): the card is unique, its `Unique` column `Y`. */
  unique?: true;
  /**
   * "your corresponding Commander is present and aboard his or her ship" (#2973): the partner is aboard the ship whose
   * Commander it is (`isCommanderOf`), so the group it is present with is that ship's crew. `PartnerTraits.commandsItsShip`.
   */
  commandsItsShip?: true;
  /** "who has a cost of 4 or more" (#2824): its printed cost. */
  minCost?: number;
}

/** "present with <partner>": `count` different other personnel, each passing one of `anyOf`. */
export interface PartnerRequirement {
  anyOf: PartnerTest[];
  count: number;
  /** "a [Fed] personnel, a [Kli] personnel, and a [Rom] personnel" (#2824): the others required beside this one, each of them. */
  and?: PartnerRequirement[];
}

/**
 * When a personnel's protection from dilemmas holds (#2824), read for each dilemma it faces: every field set must hold. A
 * condition on what the player commands is the row's own `condition`, which the table view answers.
 */
export interface FacedImmunityWhen {
  /** "dilemmas that cost 3 or more", "3 or less": the cost of the faced dilemma as it is revealed. */
  minCost?: number;
  maxCost?: number;
  /** "a non-Consume dilemma": it has no keyword Consume. */
  notConsume?: true;
  /** "a dilemma that does not require a skill": its checks read no skill (`requiredSkillsOf`). */
  requiresNoSkill?: true;
  /** "facing that dilemma": the one the personnel's order named (`nameCard`, `ViewCard.named`). */
  named?: true;
  /** "at a [DQ] mission", "at a mission worth 50 or more points". */
  mission?: MissionCondition;
  /** "aboard your [Kli] ship": the affiliation of the attempting ship. An away team never has it. */
  shipAffiliation?: string;
  /** "present with two [SF] personnel or two Vulcans": one of these requirements, of the other unstopped personnel. */
  present?: PartnerRequirement[];
}

/** What a `byDilemmas` change forbids (#2920): a stop by dilemmas, a kill by dilemmas, or both, always or only `when` (#2824). */
export interface DilemmaImmunity {
  stop?: true;
  kill?: true;
  when?: FacedImmunityWhen;
  /** It is the "next ability" of the card's `SkillLoss`, lost while the loss holds (#2824). */
  nextAbility?: true;
}

/** The printed traits of a personnel that a `PartnerTest` reads: never its gains. */
export interface PartnerTraits {
  /** The lowercased name, title and subtitle together. */
  name: string;
  /** The card title alone, lowercased (`rowCardTitleOf`, #1986): "odo". Absent, it is `cardTitleOf` of `name`. */
  cardTitle?: string;
  affiliation: string;
  species: string[];
  keywords: string[];
  icons: string[];
  /** The base skills, indexed as `BOT_SKILLS`. */
  skills: number[];
  /** The card type, for a card of the discard pile (`BotTableFacts`); a `personnel` test reads it. */
  type?: string;
  /** The printed cost; a `minCost` test reads it. */
  printedCost?: number;
  /** Whether the card is unique; a `unique` test reads it. */
  unique?: boolean;
  /**
   * Whether the personnel is aboard the ship it is the Commander of (#2973), which the practice attempt reads of the table
   * (`personnelRowOnTable`). The dilemma lab has no ship: there a personnel with a "Commander:" keyword is (`labRowOf`).
   * Absent: it is not.
   */
  commandsItsShip?: boolean;
}

/**
 * A condition of a gain on the player's own table (#1352): the number of completed missions (perhaps
 * of one `missiontype`), of the discard pile's cards that pass one of `anyOf`, of the events in the
 * core, or of the personnel the player commands that pass one of `anyOf` (#1360), is at least `min`
 * and at most `max`. `'firstCompleted'` (#2964) counts the first mission the player completed this game, 1 when it is
 * of `missiontype` and 0 otherwise or with none: "if the first mission you completed this game was a space mission"
 * is `{ count: 'firstCompleted', missiontype: 's', min: 1 }`. `'hand'` (#2838) counts the cards in the player's hand, and
 * `'captives'` the personnel in the player's brig: "While you have a captive". An `anyOf` of `'coreEvents'` counts only the
 * events that pass one of its tests: "an Assault or Maneuver event".
 */
export interface TableCondition {
  count: 'completedMissions' | 'discardPile' | 'coreEvents' | 'commanded' | 'firstCompleted' | 'hand' | 'captives';
  missiontype?: 'p' | 's';
  /** `'discardPile'`, `'commanded'` and `'coreEvents'`: the tests a counted card passes one of. `[{}]` counts every card. */
  anyOf?: PartnerTest[];
  min?: number;
  max?: number;
}

/**
 * What the table conditions read of the player's table as an attempt starts (#1352), built by the
 * practice table. The dilemma lab has no table and passes none: every table condition then holds.
 */
export interface BotTableFacts {
  /** The `missiontype` of each completed mission. */
  completedMissions: string[];
  /** The printed traits and the type of each card of the discard pile. */
  discardPile: PartnerTraits[];
  /** The number of events in the core. */
  coreEvents: number;
  /** The printed traits of each event in the core, the events the player commands (`GainCount` `coreEvents`). */
  events: PartnerTraits[];
  /**
   * The traits of each personnel the player commands (#1360): every away team and every ship's crew,
   * at every mission. The brig does not count. They are the printed traits, after the keyword changes in force on the
   * table (#1363, #2111): `keywordChangesOn` of `src/lib/modifiers`.
   */
  commanded: PartnerTraits[];
  /** The number of cards in the player's hand (#2838). */
  hand: number;
  /**
   * The number of the player's captives (#2838), the personnel in the brig, as `youHaveACaptive` reads them: the table does
   * not know whose card the brig holds.
   */
  captives: number;
  /** The `missiontype` of the first mission the player completed this game (#2964), from the log. Absent: none known. */
  firstCompletedMissionType?: string;
}

/**
 * What a counted gain counts, "for each …" (#2965): `partners`, the other personnel of the attempting group that pass
 * one of `anyOf`, settled by the group step; `coreEvents`, the events the player commands that pass one of `anyOf`
 * (`BotTableFacts.events`); `equipment`, the equipment present with the attempting group; `dilemmasBeneath`, the
 * dilemmas beneath the attempted mission; `missionSpan`, the span of the attempted mission (#2826). Each is read once, as the attempt starts, and a dilemma overcome during the
 * attempt does not raise it. With no facts or no count, the dilemma lab's case, the count is 0.
 */
export interface GainCount {
  count: 'partners' | 'coreEvents' | 'equipment' | 'dilemmasBeneath' | 'missionSpan';
  anyOf?: PartnerTest[];
}

export interface PersonnelGain {
  condition: GainCondition;
  /** Absent: the gain is its `attrs` once. Present: `attrs` for each one counted, each capped at `limit`. */
  per?: GainCount;
  /** The cap of a counted gain's change of each attribute, "(limit +3)". */
  limit?: number;
  /** Absent: the gain holds at every mission. */
  mission?: MissionCondition;
  /** Absent: the gain needs no partner. Present: the group step `withPartnerGains` settles it. */
  partner?: PartnerRequirement;
  /** Absent: the gain needs nothing of the table. Present: it holds while `tableConditionHolds`. */
  table?: TableCondition;
  /** The levels gained of each skill, indexed as `BOT_SKILLS`; negative for a level lost (#2837), `SelfGain.loses`. */
  skills: number[];
  /** The change of Integrity, Cunning, Strength. */
  attrs: [number, number, number];
  /** The gain is the "next ability" of a `SkillLoss`: it is lost with the skills while the loss holds. */
  nextAbility?: true;
  /**
   * A `'facing'` gain only against a dilemma whose requirements name one of these skills (#2973), indexed as `BOT_SKILLS`,
   * `SelfGain.dilemmaRequires`: the play settles it as each dilemma is faced (`dilemmaGains` of `botPersonnelOf`).
   */
  dilemmaRequires?: number[];
  /**
   * The gain is the personnel's grant to the others present (#2966), `SelfGain.to`: the group step `partnerGroupOf`
   * gives it to each personnel of the attempting group that passes this test, the source too if it passes.
   */
  grant?: PartnerTest;
  /** The grant leaves its source out (#2971), `SelfGain.others`. */
  grantOthers?: true;
  /** The attribute requirements it lets the group meet with another attribute (#3020), `SelfGain.meets`: no change of a profile. */
  meets?: AttributeMeet;
  /** Its attribute `from` added to its attribute `to` after its other gains (#2826), `SelfGain.adds`, as indexes. */
  adds?: { from: number; to: number };
  /** While its `partner` holds, every skill is 0 (#2838): a `SkillLoss` with a partner, after every gain. */
  noSkills?: true;
}

/** An attribute requirement met with the total of another attribute (#3020), as indexes: 0 Integrity, 1 Cunning, 2 Strength. */
export interface AttributeMeet {
  required: number[];
  by: number;
  /** The personnel whose attribute `by` counts, those that pass one of the tests. Absent: every one. */
  who?: PartnerTest | PartnerTest[];
  /** Each personnel of `who` its own `by`, the others their own `required` (#2826). */
  each?: true;
  /** The mission's requirements only (#2826). */
  missionOnly?: true;
}

/**
 * "While you command a [bor] non-dissident personnel, this personnel loses all of his skills and his
 * next ability" (#1360): while `table` holds, every skill of the personnel is 0 in both profiles, and,
 * with `nextAbility`, the gains marked `nextAbility` do not count. The printed skills of its
 * `PartnerTraits` stay. A loss has a `table` condition or a `partner` one (#2838): "While this personnel is present with
 * your non-[Baj] personnel, he cannot use his skills", which the group step settles as a partner gain, over the unstopped
 * personnel of the group, so the skills come back when a dilemma stops the partner.
 */
export interface SkillLoss {
  table?: TableCondition;
  partner?: PartnerRequirement;
  nextAbility: boolean;
}

/** The span of a `SelfGain`: `facingDilemma` is the gain `'facing'`, `attemptingMission` the gain `'attempting'`. */
export type GainSpan = Extract<Span, 'facingDilemma' | 'attemptingMission'>;

/**
 * A personnel's gain to itself, a change of a modifier row of its card (#2109): "While this personnel is facing a
 * dilemma, he is attributes +1 and gains Diplomacy." Plain data, with no function, so the bot reads it in the worker
 * and the lab reads it with no table view. The span says when the bot counts the gain, not when the table shows it:
 * a table or partner head with no facing wording is `attemptingMission`.
 */
export interface SelfGain {
  span: GainSpan;
  /**
   * The skills gained, each spelled as `SKILLS` spells it, once per level. A gained skill is one more level and is not
   * a listed skill (Rulebook v4, "Important Game Terms" › Skills, p. 9).
   */
  skills?: string[];
  /**
   * The skills lost, each spelled as `SKILLS` spells it, once per level (#2837): "he loses Honor and gains Navigation and
   * Treachery". "When a skill is lost, only one level of that skill is lost" (Rulebook v4, Glossary › skills, p. 19). A
   * skill the personnel does not have stays at none.
   */
  loses?: string[];
  attrs?: Partial<Record<PersonnelQuantity, number>>;
  /** "attributes +1 for each …": `attrs` for each one `per` counts, at most `limit` (#2965). The bot counts it, the table does not. */
  per?: GainCount;
  limit?: number;
  mission?: MissionCondition;
  partner?: PartnerRequirement;
  table?: TableCondition;
  /** The gain is the next ability of the card's `SkillLoss`. */
  nextAbility?: true;
  /**
   * The gain holds only while the personnel attempts a mission, though no `mission` names a kind of mission (#2964):
   * "When this personnel is attempting a mission, if the first mission you completed this game was a space mission".
   * The table, which knows no attempt, does not count it (`tableCountsGain`); the bot counts it as any gain.
   */
  attempting?: true;
  /**
   * The gain holds while the personnel is at a mission of its `mission`, attempting it or not (#2837): "While this personnel
   * is at a [DQ] mission", "While this personnel is on a planet", which with `missiontype: 'p'` asks for an away team. So
   * the table counts it too (`tableCountsGain`).
   */
  here?: true;
  /**
   * The crew a ship's gain reaches (#2967, `crewAttemptGain`): "each [Fer] personnel aboard this ship" is
   * `{ affiliation: 'ferengi' }`. Absent: every personnel aboard. A personnel's own gain has none.
   */
  who?: PartnerTest;
  /**
   * The gain goes to each personnel of the source's attempting group that passes this test, the source too if it passes,
   * not to the source alone (#2966): "While this personnel is attempting a mission, each of your unique personnel present
   * is attributes +1" is `{ span: 'attemptingMission', attrs, to: { unique: true } }`, and "each of your personnel
   * present" `to: {}`. Its `mission` and `table` read the source's attempt, as an own gain's do. Personnel "present" are
   * those on the same planet or aboard the same ship ("Other Important Rules" › Present, p. 13): the attempting group. The gain holds while the
   * source is unstopped: a source stopped during the attempt gives no more. The table shows none of it.
   */
  to?: PartnerTest;
  /** With `to`, the source is not one of them (#2971): "each of your other [Maq] personnel present is attributes +1." */
  others?: true;
  /**
   * "While this personnel is facing a dilemma that requires Officer or Security" (#2973): a `facingDilemma` gain that holds
   * only against a dilemma whose requirements name one of these skills, spelled as `SKILLS`. Each other gain is settled as
   * the attempt starts, before a dilemma is known; this one the bot's play settles as it faces each dilemma, from the
   * skills that dilemma's own checks read (`requiredSkillsOf` of `pile/play.ts`), as a dilemma "requires a skill" (#1761).
   */
  dilemmaRequires?: string[];
  /**
   * "While this personnel is attempting a mission, you may meet Integrity requirements with Strength instead." (#3020): each
   * requirement on the attribute `required`, of a dilemma or of the mission, may be met with the total of `by`, of the
   * personnel that pass `who` when it is present ("using the Integrity of your [TOS] personnel involved"). The gain
   * changes no attribute; the play reads it while its personnel is unstopped (`attributeMeets.ts`).
   */
  meets?: {
    required: PersonnelQuantity | PersonnelQuantity[];
    by: PersonnelQuantity;
    /** Of a list, one of the tests is enough: "each Kai, Prylar, and Vedek". */
    who?: PartnerTest | PartnerTest[];
    /**
     * "each Kai, Prylar, and Vedek … may meet Cunning and Strength requirements … using Integrity" (#2826): each personnel of
     * `who` counts its own `by` in place of its own `required`, and every other one its own `required`.
     */
    each?: true;
    /** "requirements of that mission": the mission's requirements only, not a dilemma's (#2826). */
    missionOnly?: true;
  };
  /**
   * "adds his or her Cunning to his or her Integrity" (#2826): the personnel's attribute `from`, after its other gains, is
   * added to its attribute `to`. With `to` of the gain, each personnel it reaches adds its own.
   */
  adds?: { from: PersonnelQuantity; to: PersonnelQuantity };
}

/**
 * A change of the keywords of the personnel the player commands (#1363, #2111), a change of a modifier row: "While
 * each of your missions is a [DQ] mission, each {Drone} you own gains Dissident and loses Drone." Plain data, with no
 * function, so the dilemma lab reads it with no table view, over a deck's list (`keywordChangesInForce`).
 */
export interface KeywordChange {
  /** The printed traits a target must have: "{Drone}" is `{ keyword: 'drone' }`. */
  who: TraitQuery;
  /** The keywords it gains, lowercased. */
  gain?: string[];
  /** The keywords it loses, lowercased. */
  lose?: string[];
  /** The change holds while each of the player's missions, the headquarters too, passes it, and the player has one. */
  eachMission?: MissionCondition;
  /** The change holds while the table's condition does (#2838), read for a personnel's change of its own keywords. */
  table?: TableCondition;
  /**
   * The change holds while the personnel is present with these others (#3067), read for a personnel's change of its own
   * keywords as a partner gain's `partner` is (`selfGainsOn`): "If this personnel is present with three or more Holograms".
   */
  partner?: PartnerRequirement;
}

/** Whether `change` holds over the player's `missions`, each row's fields (`attemptedMissionOf`). */
export function keywordChangeHolds(change: KeywordChange, missions: readonly AttemptedMission[]): boolean {
  const need = change.eachMission;
  return !need || (missions.length > 0 && missions.every((m) => missionPasses(need, m)));
}

/** `keywords` after `changes`, each in turn: the lost keywords leave, then each gained one not there joins at the end. */
export function withKeywordChanges(keywords: readonly string[], changes: readonly KeywordChange[]): string[] {
  let out = keywords.slice();
  for (const c of changes) {
    out = out.filter((k) => !c.lose?.includes(k));
    for (const k of c.gain ?? []) if (!out.includes(k)) out.push(k);
  }
  return out;
}

/**
 * Whether the keyword changes in force for a deck suspend `loss` (#1363, #2111), the dilemma lab's rule: the lab has no
 * table, so it assumes the loss holds, unless a change in force gains a trait that the loss's `commanded` test
 * excludes. "Dissident" is the trait a "[Bor] non-Dissident" test excludes.
 */
export function lossSuspendedBy(loss: SkillLoss | null | undefined, changes: readonly KeywordChange[]): boolean {
  if (loss?.table?.count !== 'commanded') return false;
  const excluded = (loss.table.anyOf ?? []).flatMap((t) => t.notTraits ?? []);
  return changes.some((c) => (c.gain ?? []).some((k) => excluded.includes(k)));
}

/** Whether a personnel with `traits` passes `test`. A partner test reads printed traits and base skills only. */
export function passesPartnerTest(test: PartnerTest, traits: PartnerTraits): boolean {
  return (
    (!test.affiliation || traits.affiliation.includes(test.affiliation)) &&
    (!test.notAffiliation || !traits.affiliation.includes(test.notAffiliation)) &&
    (!test.icons || test.icons.every((icon) => traits.icons.includes(icon))) &&
    (!test.traits || test.traits.every((word) => traits.keywords.includes(word) || traits.species.includes(word))) &&
    (!test.notTraits || !test.notTraits.some((word) => traits.keywords.includes(word) || traits.species.includes(word))) &&
    (!test.skills || test.skills.every((i) => traits.skills[i] > 0)) &&
    (!test.title || (traits.cardTitle ?? cardTitleOf(traits.name)) === test.title) &&
    (!test.personnel || traits.type === 'personnel') &&
    (!test.unique || traits.unique === true) &&
    (!test.commandsItsShip || traits.commandsItsShip === true) &&
    (test.minCost === undefined || (traits.printedCost ?? 0) >= test.minCost)
  );
}

/** Whether `condition` holds on the table of `facts`. With no facts, the dilemma lab's case, it holds. */
export function tableConditionHolds(condition: TableCondition, facts?: BotTableFacts): boolean {
  if (!facts) return true;
  const n =
    condition.count === 'completedMissions'
      ? facts.completedMissions.filter((t) => !condition.missiontype || t === condition.missiontype).length
      : condition.count === 'discardPile'
        ? facts.discardPile.filter((card) => condition.anyOf!.some((test) => passesPartnerTest(test, card))).length
        : condition.count === 'commanded'
          ? facts.commanded.filter((card) => condition.anyOf!.some((test) => passesPartnerTest(test, card))).length
          : condition.count === 'firstCompleted'
            ? Number(facts.firstCompletedMissionType !== undefined && facts.firstCompletedMissionType === condition.missiontype)
            : condition.count === 'hand'
              ? facts.hand
              : condition.count === 'captives'
                ? facts.captives
                : condition.anyOf
                  ? facts.events.filter((card) => condition.anyOf!.some((test) => passesPartnerTest(test, card))).length
                  : facts.coreEvents;
  return (condition.min === undefined || n >= condition.min) && (condition.max === undefined || n <= condition.max);
}

/** Whether `gain` holds at `mission`. With no mission, only a gain with no mission condition holds. */
/**
 * The dilemmas still to overcome before `gain` holds at `mission` (#2826, `MissionCondition.minBeneath`): 0 when enough lie
 * beneath it, or when the count is not known.
 */
export function overcomesNeeded(gain: PersonnelGain, mission?: AttemptedMission): number {
  const need = gain.mission?.minBeneath;
  return need === undefined || mission?.beneath === undefined ? 0 : Math.max(0, need - mission.beneath);
}

export function gainHoldsAt(gain: PersonnelGain, mission?: AttemptedMission): boolean {
  const need = gain.mission;
  if (!need) return true;
  if (!mission) return false;
  return missionPasses(need, mission);
}

/** Whether `mission` passes each field set of `need`. */
export function missionPasses(need: MissionCondition, mission: AttemptedMission): boolean {
  const points = Number(mission.points);
  return (
    (!need.missiontype || mission.missiontype === need.missiontype) &&
    (!need.quadrant || mission.quadrant === need.quadrant) &&
    (need.minPoints === undefined || points >= need.minPoints) &&
    (need.maxPoints === undefined || points <= need.maxPoints) &&
    (need.maxBeneath === undefined || mission.beneath === undefined || mission.beneath <= need.maxBeneath) &&
    (need.minBeneath === undefined || mission.beneath === undefined || mission.beneath >= need.minBeneath) &&
    (!need.staffedShip || mission.staffedShip !== false) &&
    (!need.requiresAnySkill ||
      mission.requirements === undefined ||
      need.requiresAnySkill.some((skill) => new RegExp(`\\b${skill}\\b`).test(String(mission.requirements).toLowerCase()))) &&
    (!need.missionIcons ||
      need.missionIcons.every((icon) =>
        String(mission.affiliation ?? '')
          .toLowerCase()
          .includes(icon),
      ))
  );
}

/** The fields of a lowercased mission row that the gains read: the table and the lab both pass these. */
export function attemptedMissionOf(row: AttemptedMission & { skills?: string | number }): AttemptedMission {
  return {
    missiontype: row.missiontype,
    quadrant: row.quadrant,
    points: row.points,
    span: row.span,
    affiliation: row.affiliation,
    ...(row.skills !== undefined ? { requirements: row.skills } : {}),
  };
}

/**
 * The number a counted gain counts that the personnel's own row can read (#2965): at `mission`, over `facts`. A
 * `partners` count needs the group: `partnerGroupOf` counts it.
 */
export function gainCountOf(per: GainCount, mission?: AttemptedMission, facts?: BotTableFacts): number {
  if (per.count === 'dilemmasBeneath') return mission?.beneath ?? 0;
  if (per.count === 'missionSpan') return Number(mission?.span) || 0;
  if (per.count === 'equipment') return mission?.equipment ?? 0;
  if (per.count === 'coreEvents')
    return (facts?.events ?? []).filter((e) => (per.anyOf ?? [{}]).some((t) => passesPartnerTest(t, e))).length;
  return 0;
}

/** `gain` counted `n` times, each attribute's change capped at its `limit`: the gain a counted gain gives. */
export function countedGainOf(gain: PersonnelGain, n: number): PersonnelGain {
  const capped = (d: number) =>
    gain.limit === undefined ? d * n : gain.limit >= 0 ? Math.min(d * n, gain.limit) : Math.max(d * n, gain.limit);
  return { ...gain, skills: gain.skills.map((k) => k * n), attrs: gain.attrs.map(capped) as [number, number, number] };
}

const CONDITION_OF_SPAN: Record<GainSpan, GainCondition> = { facingDilemma: 'facing', attemptingMission: 'attempting' };

const ATTRIBUTE_INDEX: Record<PersonnelQuantity, number> = { integrity: 0, cunning: 1, strength: 2 };

/** The `PersonnelGain` the bot reads of a `SelfGain` row (#2109). */
export function personnelGainOf(row: SelfGain): PersonnelGain {
  const skills = new Array(BOT_SKILLS.length).fill(0);
  for (const skill of row.skills ?? []) skills[SKILL_INDEX[skill.toLowerCase()]] += 1;
  for (const skill of row.loses ?? []) skills[SKILL_INDEX[skill.toLowerCase()]] -= 1;
  const attrs = row.attrs ?? {};
  return {
    condition: CONDITION_OF_SPAN[row.span],
    ...(row.per ? { per: row.per } : {}),
    ...(row.limit !== undefined ? { limit: row.limit } : {}),
    ...(row.mission ? { mission: row.mission } : {}),
    ...(row.partner ? { partner: row.partner } : {}),
    ...(row.table ? { table: row.table } : {}),
    skills,
    attrs: [attrs.integrity ?? 0, attrs.cunning ?? 0, attrs.strength ?? 0],
    ...(row.nextAbility ? { nextAbility: true as const } : {}),
    ...(row.meets
      ? {
          meets: {
            required: [row.meets.required].flat().map((a) => ATTRIBUTE_INDEX[a]),
            by: ATTRIBUTE_INDEX[row.meets.by],
            ...(row.meets.who ? { who: row.meets.who } : {}),
            ...(row.meets.each ? { each: true as const } : {}),
            ...(row.meets.missionOnly ? { missionOnly: true as const } : {}),
          },
        }
      : {}),
    ...(row.adds ? { adds: { from: ATTRIBUTE_INDEX[row.adds.from], to: ATTRIBUTE_INDEX[row.adds.to] } } : {}),
    ...(row.to ? { grant: row.to, ...(row.others ? { grantOthers: true as const } : {}) } : {}),
    ...(row.dilemmaRequires ? { dilemmaRequires: row.dilemmaRequires.map((skill) => SKILL_INDEX[skill.toLowerCase()]) } : {}),
  };
}

/**
 * The modifier changes of a card's definition, looked up by its name less the version suffix (`cardDefinitionOf`):
 * a reprint ("*VP", "(Promo)", "(SS)") shares the definition of its title.
 */
const rowsOf = (card: { name: string; originalName?: string }) =>
  (cardDefinitionOf(String(card.originalName ?? card.name))?.abilities ?? []).flatMap((a) =>
    a.model?.concern === 'modifier' ? [a.model.row] : [],
  );

const changesOf = (card: { name: string; originalName?: string }) => rowsOf(card).map((r) => r.changes);

/** The gains of a card row (#2109): the `selfGain` rows of its definition, in their order. A card with none gives `[]`. */
export function personnelGainsOf(card: { name: string; originalName?: string }): PersonnelGain[] {
  return changesOf(card).flatMap((c) => (c.selfGain ? [personnelGainOf(c.selfGain)] : []));
}

/**
 * The gains the player's core events give each attempting personnel (#2565): the `selfGain` rows
 * of each event's definition, in core order. The practice attempt adds them to each attempting personnel's own.
 */
export function coreAttemptGainsOf(core: ReadonlyArray<{ name: string; originalName?: string; type?: unknown }>): PersonnelGain[] {
  return core.filter((c) => String(c.type ?? '').toLowerCase() === 'event').flatMap(personnelGainsOf);
}

/** The gains of the `selfGain` rows of `card`'s definition from `source` to `target` that a personnel with `traits` passes. */
const gainsTo = (card: { name: string; originalName?: string }, source: SourcePlace, target: TargetRelation, traits: PartnerTraits) =>
  rowsOf(card).flatMap((r) => {
    const g = r.source === source && r.target === target ? r.changes.selfGain : undefined;
    const test = g?.who ?? g?.to;
    return g && (!test || passesPartnerTest(test, traits)) ? [personnelGainOf({ ...g, to: undefined })] : [];
  });

/**
 * The gains a ship gives a personnel aboard it in an attempt (#2967): the `selfGain` rows of the ship's definition from
 * its ship row to its crew, those whose `who` the personnel's `traits` pass, in their order. The practice attempt adds
 * them to the personnel's own gains while the ship is unstopped, so the bot checks their mission conditions as it
 * checks an own gain's, and the gains end with the attempt, as every gain the bot counts does.
 */
export function shipCrewGainsOf(ship: { name: string; originalName?: string }, traits: PartnerTraits): PersonnelGain[] {
  return gainsTo(ship, 'shipRow', 'crew', traits);
}

/**
 * The gains an equipment gives a personnel present with it (#2972, `equipmentFacingGain`): the `selfGain` rows of its
 * definition to its group whose `who` the personnel's `traits` pass. An equipment is never stopped, so the gain holds
 * for the whole attempt.
 */
export function presentEquipmentGainsOf(equipment: { name: string; originalName?: string }, traits: PartnerTraits): PersonnelGain[] {
  return gainsTo(equipment, 'group', 'group', traits);
}

/**
 * The gains a personnel gives each personnel the player commands that passes its `to` (#2972, `commandedFacingGain`),
 * as own gains of a personnel with `traits`. The practice attempt reads them of an unstopped source outside the attempting
 * group; inside it, the group step gives them as a grant (`partnerGroupOf`).
 */
export function commandedGainsOf(card: { name: string; originalName?: string }, traits: PartnerTraits): PersonnelGain[] {
  return gainsTo(card, 'commanded', 'commanded', traits);
}

/**
 * Whether a card row cannot be stopped while it faces a dilemma (#2167): a `stop` row of its definition that forbids
 * the stop ("While this personnel is facing a dilemma, he cannot be stopped", Lore The One).
 */
export function cannotBeStoppedOf(card: { name: string; originalName?: string }): boolean {
  return rowsOf(card).some((r) => r.target === 'self' && r.changes.stop === 'forbid');
}

/** The protections from dilemmas of a card row that hold only `when` (#2824): the `byDilemmas` rows of its definition with one. */
export function facedImmunitiesOf(card: { name: string; originalName?: string }): (DilemmaImmunity & { when: FacedImmunityWhen })[] {
  return changesOf(card).flatMap(({ byDilemmas: b }) => (b?.when ? [{ ...b, when: b.when }] : []));
}

/** Whether the dilemma faced passes the cost, the keyword and the name of `when` (#2824). */
export function facedPasses(when: FacedImmunityWhen, faced: { title: string; cost: number; consume: boolean }, named?: string): boolean {
  return (
    (when.minCost === undefined || faced.cost >= when.minCost) &&
    (when.maxCost === undefined || faced.cost <= when.maxCost) &&
    (!when.notConsume || !faced.consume) &&
    (!when.named || named?.toLowerCase() === faced.title.toLowerCase())
  );
}

/** Whether `count` of the personnel of `others` pass a test of `need`, and those of each requirement of its `and` (#2824). */
export function partnersMeet(need: PartnerRequirement, others: ReadonlyArray<PartnerTraits>): boolean {
  return (
    others.filter((t) => need.anyOf.some((test) => passesPartnerTest(test, t))).length >= need.count &&
    (need.and ?? []).every((n) => partnersMeet(n, others))
  );
}

/**
 * Whether a card row, an unstopped personnel facing a dilemma, makes each attempting personnel the player commands but
 * does not own unable to be stopped (#2462): a `stop` row of its definition that forbids the stop of `notOwned` ("While
 * this personnel is facing a dilemma, each personnel you command but do not own cannot be stopped", Borg Queen
 * Perfectionist).
 */
export function grantsStopImmunityOf(card: { name: string; originalName?: string }): boolean {
  return rowsOf(card).some((r) => r.target === 'notOwned' && r.changes.stop === 'forbid');
}

/** The skill loss of a card row (#1360): the `skillLoss` row of its definition, or null. */
export function personnelLossOf(card: { name: string; originalName?: string }): SkillLoss | null {
  return changesOf(card).find((c) => c.skillLoss)?.skillLoss ?? null;
}
