import { RequirementBranch } from '../requirements';
import { BotPersonnel, LivePartnerProfile, PlayerChoice, Profile, Rand } from '../simulator';
import type { DilemmaImmunity, FacedImmunityWhen } from '../gains';
import type { TimingEvent } from '../../cards/model';
import type { HandPick } from '../../costSteps';

// The model of a dilemma pile for the dilemma bot (#1320). It models any title as an entry of a registry,
// so the bot can play the Chula pile of #1282 and the Championship piles.

/** A personnel as the pile's dilemmas read it: the bot's personnel, and the traits the Chula pile never read. */
export interface PilePersonnel extends BotPersonnel {
  /** Lowercased, for example `['human']`. */
  species: string[];
  /** Lowercased, for example `'federation'`. */
  affiliation: string;
  /** The number of skill dots, `[SD]`: one per skill line, so "2 Treachery" is one dot. */
  skillDots: number;
  hologram: boolean;
  /** The printed skills and attributes, with no gain: what a personnel has while it "cannot use its abilities". */
  printed: Profile;
  /** The first-listed skill, as an index of `BOT_SKILLS` (Accelerated Aging). Absent: none is known. */
  firstSkill?: number;
  /**
   * The listed level of `firstSkill` (#1958), when the personnel gained levels of it on the table: what turning the
   * first skill off removes, so a gained level stays ("New skills that are gained are not "listed skills"", Rulebook
   * v4, "Important Game Terms" › Skills, p. 9). Absent: every level of it is listed.
   */
  firstSkillLevel?: number;
  /**
   * The personnel cannot be stopped while it faces a dilemma (#2167, Lore The One): a stop of it is ignored, and no
   * choice of a personnel to be stopped offers it (Execute Orders › Facing Dilemmas, p. 11).
   */
  cannotBeStopped?: true;
  /**
   * The personnel cannot be killed by dilemmas (#2869, George Primmin Starfleet Security's "cannot be killed or stopped
   * by dilemmas until the end of turn"): a kill of it is ignored, as a stop of a `cannotBeStopped` one is.
   */
  cannotBeKilled?: true;
  /**
   * Its protections from some dilemmas only (#2824, `facedImmunitiesOf`), those whose mission condition holds: the play
   * reads the rest of each for the dilemma faced and the personnel present (`PlayState.immuneTo`).
   */
  immunities?: (DilemmaImmunity & { when: FacedImmunityWhen })[];
  /** The dilemma its order named (#2024, `ViewCard.named`), for `FacedImmunityWhen.named`. */
  named?: string;
}

/** The ship of an attempt at a space mission. */
export interface PileShip {
  name: string;
  /** Its affiliation, lowercased (#2824). Absent: not known. */
  affiliation?: string;
  range: number;
  weapons: number;
  shields: number;
  /**
   * The staffing icons, lowercased, such as `['[cmd]', '[stf]', '[stf]']` (Rush Job). Absent:
   * `DEFAULT_STAFFING`, a [Cmd] and four icons in all.
   */
  staffing?: string[];
}

/** The staffing a ship with no `staffing` has: Rush Job then stops one personnel. */
export const DEFAULT_STAFFING = ['[cmd]', '[stf]', '[stf]', '[stf]'];

/** The facts of the player's side of the table that a dilemma reads. The table has all of them. */
export interface PileTable {
  /** The headquarters missions the player commands. */
  headquarters: number;
  /** The missions the player has completed. */
  completedMissions: number;
  completedSpaceMission: boolean;
  /** The cards in the player's hand. */
  handSize: number;
  /** Whether the player's hand holds a personnel with Cunning 7 or 11 (Royale Casino: Craps). */
  handHasCunning7Or11: boolean;
  /** The most copies of one card in the player's discard pile (Identity Theft). */
  discardCopiesMax: number;
  /** The title of the card with `discardCopiesMax` copies, the first in discard order (Identity Theft's label). Absent: none. */
  discardCopiesTitle?: string;
  /** For each of the player's missions, the skills it requires, as indexes of `BOT_SKILLS`. */
  missionSkills: number[][];
  /** The titles of the dilemmas already beneath the attempted mission. */
  underMission: string[];
  /** The titles of the bot's dilemmas with the keyword Consume (#2824). Absent: none known. */
  consumeTitles?: string[];
  /** The turn counter of the table. */
  turn: number;
  /** The player's score, the table's score counter (Show Trial, Adversarial Trial, Standing Trial, Environmental Contaminants). Absent: 0. */
  score?: number;
  /** Whether the player has completed a planet mission (The Needs of the Few). Absent: false. */
  completedPlanetMission?: boolean;
  /**
   * The personnel in the player's hand (Know Thy Enemy, Compassionate Interference, Hull Breach, Last
   * Gasp). Absent: the hand holds no personnel.
   */
  hand?: PileHandPersonnel[];
  /** The Persistent dilemmas beneath the attempted mission (Frozen by Fear, Flare of Rage). Absent: 0. */
  persistentUnderMission?: number;
  /** Whether the player commands a completed mission with span 4 or more (Cornered). Absent: false. */
  completedSpan4Mission?: boolean;
  /** Whether the player has a staffed ship at the attempted mission (Galileo Grounded). Absent: false. */
  staffedShipAtMission?: boolean;
  /**
   * The highest Decay number among the events the player commands (Compromised Experiment: the bot
   * chooses the event). Absent: 0, no effect.
   */
  eventDecayMax?: number;
  /** The title of the event with `eventDecayMax`, the first in core order (Compromised Experiment's label). Absent: none. */
  eventDecayTitle?: string;
  /** The titles of the cards the player commands, one per copy (Elemental Instability counts its Trellium-D). Absent: none. */
  commanded?: string[];
  /** The highest cost among the cards in the player's hand (Gorgan's label). Absent: unknown. */
  handCostMax?: number;
  /** The titles of the dilemmas placed on the attempted mission (Organ Theft, Pattern Loss). Absent: none. */
  onMission?: string[];
  /**
   * The titles of the dilemmas placed on the attempting ship (#2187, Quantum Filament), at a space attempt. Their
   * `dilemma.aboutToFace` hooks act as those of `onMission` do. Absent: none.
   */
  onShip?: string[];
  /** The dilemma titles that return to the dilemma pile with no effect when revealed at the attempted mission (#1789, a named card's `returnRevealedDilemma` row). Absent: none. */
  returnedHere?: string[];
  /** Whether the player commands a headquarters mission in another quadrant (Local Trouble). Absent: false. */
  headquartersOtherQuadrant?: boolean;
  /** Whether the player has a ship at the attempted mission (Revealed, Mr. Tricorder). Absent: true. */
  shipAtMission?: boolean;
  /**
   * The player's draw deck (Reflections): its size, and the events and interrupts in it. Absent: each
   * revealed card is an event or an interrupt one time in three.
   */
  drawDeck?: { size: number; eventsAndInterrupts: number };
  /** The events in the player's core (Zero Hour). Absent: 0. */
  coreEvents?: number;
  /** Whether the player commands a Nebula mission other than the attempted one (Alternatives to Fighting). Absent: true. */
  nebulaMission?: boolean;
  /** The titles of the dilemmas overcome beneath each of the player's missions (Talosian Trial). Absent: none. */
  underPlayerMissions?: string[];
  /** The planet and the space missions the player commands, completed ones too (Interdimensional Aperture, Stupid Cave Mission, #1846). Absent: 0. */
  planetMissions?: number;
  spaceMissions?: number;
  /** The different Song dilemmas, by title, beneath the player's missions (Status Report, #1846). Absent: 0. */
  songsUnderMissions?: number;
  /** The events in the player's core with no Ritual keyword (Kobayashi Maru Scenario, #1846). Absent: 0. */
  coreNonRitualEvents?: number;
}

/** A personnel in the player's hand, as a dilemma that reveals the hand reads it. */
export interface PileHandPersonnel {
  /** The skills it has, as indexes of `BOT_SKILLS`. */
  skills: number[];
  strength: number;
}

/** The mission an attempt is at. */
export interface PileMission {
  kind: 'planet' | 'space';
  points: number;
  span: number;
  /** A Nebula mission (Alternatives to Fighting). */
  nebula: boolean;
  /** The bracketed affiliation icons of its printed `Affiliation` column, `[Baj][Car][Fed]` 3 (Crossroads, #1846). Absent: 0. */
  affiliationIcons?: number;
}

/** The input of the pile bot: the attempting personnel, the mission and the table, with the dilemmas placed on the mission. */
export interface PileAttempt {
  personnel: PilePersonnel[];
  requirements: RequirementBranch[];
  mission: PileMission;
  ship?: PileShip;
  table: PileTable;
  /** The player's choice in Chula: Pick One to Save Two. Absent: `'best'`. */
  choice?: PlayerChoice;
  /**
   * The personnel whose partner gains the play settles again before each dilemma (#1357), from
   * `partnerGroupOf`. Absent or empty: the play reads `personnel` as it is.
   */
  livePartners?: LivePartnerProfile[];
  /**
   * The bot's side: the different affiliations, lowercased, of the personnel of the bot deck's `Deck:`
   * section, from `botAffiliationsOf` (Abrasive Allies). Absent: the bot's count is unknown, and the
   * dilemma fires.
   */
  botAffiliations?: string[];
  /**
   * The bot's side (#1846): the planet and the space missions of the `Missions:` section of the bot's
   * deck, all incomplete, since the bot completes none (Interdimensional Aperture, Stupid Cave Mission).
   * Absent: the Chula pile, which has no deck, and the bot commands no mission.
   */
  botMissions?: { planet: number; space: number };
  /** The different Song cards of the bot deck's `Deck:` section, taken as in its core or discard pile (Status Report, #1846). Absent: 0. */
  botSongCards?: number;
  /**
   * The bot's side (#2460): each personnel the bot commands but does not own, by its title, with its printed skill levels
   * indexed as `BOT_SKILLS` (Compromised Tactics). Those personnel are not at the mission, so no gain applies. Absent: the
   * bot commands none, as in the dilemma lab, the pilots' scenarios and the Chula pile.
   */
  botCommanded?: { title: string; skills: number[] }[];
  /**
   * The bot's side (#3189): the captives the player owns in the bot's brig, each read as an attempting personnel is, with
   * no gain of the attempt, since they are not at the mission. They are out of the attempt until a play frees one into it
   * (`PlayState.join`, Inequitable Exchange). Absent or empty: the brig holds none of the player's personnel, as in the
   * dilemma lab, the pilots' scenarios and the Chula pile.
   */
  botBrig?: PilePersonnel[];
  /**
   * The player's side (#3310): at a planet attempt, the unstopped personnel aboard each of the player's ships at the
   * attempted mission, by ship, each read as a captive is, with no gain of the attempt. They follow the captives in the
   * play's group, out of the attempt until a play exchanges them in (`PlayState.exchange`, Alice in Wonderland). Absent:
   * none, as in the dilemma lab, the search's own attempts and the Chula pile.
   */
  aboardShips?: { name: string; personnel: PilePersonnel[] }[];
  /**
   * The equipment of the attempt, each with its keywords lowercased, for example `['hand weapon']`
   * (Center of Attention, Rogue Borg Ambush). Absent: none.
   */
  equipment?: { name: string; keywords: string[] }[];
  /**
   * The titles of the bot's dilemma pile while the stack is faced (#1518): Vault of Tomorrow takes a
   * dilemma from it, and Outmatched consumes from its top. Absent: unknown, and Outmatched may consume any number.
   */
  botPile?: string[];
  /**
   * The cost the bot may spend on the stack, N, the spend of the attempt (#1555). At each reveal the
   * total cost of the dilemmas revealed so far must stay within it, plus the extra budget of the stack's
   * titles: the dilemma that takes it over, and every one after it, are overcome at once. Absent: no
   * cost rule, every dilemma is faced.
   */
  spend?: number;
  /** The cost of the dilemmas revealed in this attempt before the play starts (#1555). Absent: 0. */
  revealedCost?: number;
  /**
   * What earlier dilemmas of the attempt changed in how the personnel are read (#1597): the play starts
   * from it. Only the table's Resolve sets it; the search, the lab and the bot's choice at Start never do.
   */
  modifiers?: PlayModifiers;
  /**
   * The attempted mission's change of the cost of a dilemma revealed there (#1760, `missionCostOf`):
   * Stakoron II raises a dual dilemma by 1. Only the table's label and Resolve set it; the search, the lab
   * and the bot's choice at Start never do, so the bot chooses its stack at printed costs.
   */
  missionCost?: MissionCostChange;
  /**
   * The table applied the `dilemma.aboutToFace` hooks of the placed dilemmas for the first dilemma of the play
   * (#2185, `pileFaceHooksOf`): their stops are on the table, so the play does not run them again for it. Only the
   * table's label and Resolve set it.
   */
  hooksDone?: true;
  /**
   * The changes the player's cards made to the requirements of the first dilemma of the play, the faced one (#2400):
   * "replace all levels of any one skill in that dilemma's requirements with 2 Programming". Each check of that
   * dilemma's own play that reads its requirements as branches (`PlayState.has`, `hasAmong`) reads them changed, in
   * order; a check of a later dilemma and the mission check do not. Only the table's label and Resolve set it.
   */
  faceRequirementChanges?: RequirementChange[];
  /**
   * The changes the player's cards made to who makes the selections of the first dilemma of the play, the faced one
   * (#2435, `SelectionChange`). They reach that dilemma's own selections only, as the kept roll does (`PlayContext.picks`):
   * a selection with a `why`, a later dilemma's and a fork's do not change. Only the table's label and Resolve set it.
   */
  faceSelectionChanges?: SelectionChange[];
  /**
   * The personnel, as indexes of `personnel`, that the player's cards left out of the faced dilemma's own random
   * selections (#2611, `excludeChosen`). Only the table's label and Resolve set it.
   */
  faceExcluded?: number[];
}

/**
 * A change of who makes a selection of the faced dilemma (#2435):
 * - `randomIsPlayerChoice`: "you may make each random selection made by that dilemma your choice" (Overrun). Each
 *   `select` of its own plays and records as `playerChooses` over the same pool and count; a random order (`order`)
 *   cannot be taken from a row selection, so the Resolve is unavailable. A `roll` is no selection and stays random.
 * - `botChoiceIsRandom`: "requires an opponent to choose any number of your personnel … make the selection random
 *   instead" (Rousing Reminiscence). Each `botChooses` of its own plays and records as `select` over its live pool and
 *   count, so it takes the kept roll.
 * - `excludeChosen`: "you may exclude him from random selections until the end of that dilemma" (Shrouded in Light,
 *   #2611). The personnel of `PileAttempt.faceExcluded` leave the pool of each random `select` of its own, so an
 *   excluded personnel that is the only one eligible leaves the selection with nobody (Glossary › selections, p. 19:
 *   "shuffle together all eligible cards").
 * - `excludeThenBotChooses`: "make the selection as follows instead: the player who commands the eligible personnel
 *   excludes one from that selection, then the dilemma's owner chooses from the remaining eligible personnel" (Lying in
 *   Wait, #2690). The first random `select` of its own that is not a random order records as a `playerChooses` of one
 *   personnel marked `exclude`, then as `botChooses` of the count from the rest; the later selects stay random. An
 *   exclusion of the only eligible personnel leaves the selection with nobody.
 */
export type SelectionChange = 'randomIsPlayerChoice' | 'botChoiceIsRandom' | 'excludeChosen' | 'excludeThenBotChooses';
export const SELECTION_CHANGES: ReadonlyArray<SelectionChange> = [
  'randomIsPlayerChoice',
  'botChoiceIsRandom',
  'excludeChosen',
  'excludeThenBotChooses',
];

/** A change of a dilemma's requirements made by the player's abilities: of a skill (#2400) or of attributes (#2609). */
export type RequirementChange =
  RequirementSkillChange | RequirementSkillSubtraction | RequirementAttributesChange | RequirementAttributesReduction;

/**
 * One level of the skill `subtractSkill` taken from each branch of a dilemma's requirements that names it (#2977), as a
 * `BOT_SKILLS` index: "subtract one level of that skill from that dilemma's requirements".
 */
export interface RequirementSkillSubtraction {
  subtractSkill: number;
}

/**
 * Each attribute requirement of a dilemma changed by `reduceAttributes` (#2919), negative for a reduction: Sinaren's
 * "reduce each attribute requirement of that dilemma by 2" is -2. A requirement is never less than 0.
 */
export interface RequirementAttributesReduction {
  reduceAttributes: number;
}

/** Every level of the skill `skill` of a dilemma's requirements replaced with `level` of `with` (#2400), as `BOT_SKILLS` indexes. */
export interface RequirementSkillChange {
  skill: number;
  with: number;
  level: number;
}

/**
 * The attribute requirements on `attributes` met with the total of `with` instead (#2609), as `Attr` indexes (Integrity,
 * Cunning, Strength): "meet Cunning and Strength requirements of that dilemma using Integrity instead".
 */
export interface RequirementAttributesChange {
  attributes: number[];
  with: number;
}

/** A mission's change of the cost of a dilemma revealed there (#1760), named by the mission, "Stakoron II". */
export interface MissionCostChange {
  source: string;
  change: (model: DilemmaModel) => number;
}

/**
 * What a dilemma changes in how the personnel are read, for the rest of the attempt (#1597), by
 * personnel index: the fields of `PlayState` of the same names. An absent field is the default.
 */
export interface PlayModifiers {
  abilitiesOff?: true;
  /** Skill indexes of `BOT_SKILLS`, ascending. */
  blockedSkills?: number[];
  firstSkillOff?: true;
  attrBonus?: number;
  /** Each personnel's loss, by index; only those above 0. */
  attrLoss?: { k: number; loss: number }[];
  /**
   * Each dilemma check that passes stops the personnel who use their skills to meet it (#2102): the title
   * of the dilemma that set it, which names the modifier ("Overwhelmed").
   */
  stopsSkillUsers?: string;
  /** The mission requirements, only when a play changed them. */
  requirements?: RequirementBranch[];
}

/** The same as the table saves it on its attempt (#1597): `attrLoss` by card id, so it survives a change of the row. */
export type PileModifiers = Omit<PlayModifiers, 'attrLoss'> & { attrLoss?: Record<string, number> };

/** What one play of a stack did. Each count is of personnel. */
export interface PileResult {
  fail: boolean;
  stopped: number;
  killed: number;
  /** Held in the player's core (Hard Time). */
  heldInCore: number;
  /** Moved off the attempt to another mission (Alternatives to Fighting). */
  moved: number;
  /** Placed in the bot's brig (Secret Identity places one in the discard pile). */
  brig: number;
  /** Taken command of by the bot (#2450, Space Seed): the player still owns them. */
  commanded: number;
  returned: number;
  /** The personnel aboard a ship that left the game for a turn (Where No One Has Gone Before). */
  shipLost: number;
  /** The labels of the bot's choices, one entry per dilemma that made a choice. */
  labels: { title: string; label: string }[];
  /** The dilemmas that returned to the bot's dilemma pile instead of going beneath the mission (#1518). Absent: 0. */
  backToPile?: number;
  /**
   * The dilemmas whose effect placed them somewhere other than beneath the mission in this play (#1534):
   * the core, a ship, off the game. Absent: 0.
   */
  notUnder?: number;
  /**
   * The dilemmas that fetch a dilemma (Vault of Tomorrow, Talosian Trial) that fetched nothing in this play
   * (#1555): no candidate, or none that helps. Absent: 0.
   */
  fetchedNothing?: number;
}

/** The weights of #1320: the lasting damage of a result. A stop counts 0. */
export const DAMAGE_WEIGHTS = {
  killed: 1,
  heldInCore: 1,
  moved: 1,
  brig: 1,
  commanded: 1,
  returned: 0.75,
  shipLost: 1,
} as const;

export function lastingDamage(r: Omit<PileResult, 'fail' | 'labels' | 'stopped' | 'backToPile' | 'notUnder' | 'fetchedNothing'>): number {
  return (
    r.killed * DAMAGE_WEIGHTS.killed +
    r.heldInCore * DAMAGE_WEIGHTS.heldInCore +
    r.moved * DAMAGE_WEIGHTS.moved +
    r.brig * DAMAGE_WEIGHTS.brig +
    r.commanded * DAMAGE_WEIGHTS.commanded +
    r.returned * DAMAGE_WEIGHTS.returned +
    r.shipLost * DAMAGE_WEIGHTS.shipLost
  );
}

/** The categories of #1320 for a dilemma that reads the bot's side of the game. */
export type BotSideCategory =
  '1' | '2' | '3' | '4a' | '4b' | '4c' | '4d' | '4e' | '4f' | '4g' | '5a' | '5b' | '5c' | '5d' | '6' | '7' | '8';

/** What a verb of a personnel result records (#1579): `ks` index `attempt.personnel`. */
/** `topOfDeck` puts the personnel on top of its owner's draw deck (#1846): it counts as a kill in `PileResult`. */
export type PersonnelOp = 'stop' | 'kill' | 'remove' | 'brig' | 'takeCommand' | 'holdInCore' | 'move' | 'returnToHand' | 'topOfDeck';

/**
 * One effect of a play, in play order (#1579). `title` is the dilemma being faced; `why`, when given, is
 * what fired it, such as Chula: The Game before a Chula dilemma, or Overwhelmed.
 */
export type PlayEffect = {
  title: string;
  why?: string;
  /** A stop a modifier of the attempt made in a check of the faced dilemma (`stopsSkillUsers`): part of its effect (#2102). */
  modifier?: true;
  /**
   * An effect of a placed dilemma's `dilemma.overcome` hook (#2087), such as Tragic Turn's: an action of the faced
   * dilemma's Resolve after its overcome.
   */
  afterOvercome?: true;
  /**
   * An effect of a placed dilemma's `dilemma.aboutToFace` hook (#2185), such as Chula: The Game's stop: step 3.g of the
   * faced dilemma, before its own play. The table applies it with the reveal (`pileFaceHooksOf`).
   */
  hook?: true;
} &
  /**
   * `prevented` (#2076): the personnel a prevent left untouched, out of `ks`, with `PlayContext.prevented`;
   * `cannotBeStopped` (#2167): those of a stop it ignored, out of `ks`, since they cannot be stopped, or of a kill it
   * ignored, since they cannot be killed (#2869).
   */
  (
    | { op: PersonnelOp; ks: number[]; prevented?: number[]; cannotBeStopped?: number[] }
    /** Every personnel aboard, stopped ones too, and the count of `PileResult` it filled. */
    | { op: 'loseShip'; ks: number[]; count: 'shipLost' | 'moved' }
    /**
     * The captives of `PileAttempt.botBrig` freed into the attempt (#3189, Inequitable Exchange's "he or she joins this
     * mission attempt"): `ks` index the play's group, the captives after `attempt.personnel`.
     */
    | { op: 'join'; ks: number[] }
    /**
     * An exchange with personnel aboard a ship (#3310, Alice in Wonderland): `aboard` takes `ks` out of the attempt and
     * aboard the ship, and `joinFromShip` brings `ks` from its crew into the attempt. `ship` indexes
     * `PileAttempt.aboardShips`.
     */
    | { op: 'aboard' | 'joinFromShip'; ks: number[]; ship: number }
    | { op: 'returnsToPile' }
    /** `to`: where it goes (#2191), the core when absent. */
    | { op: 'notPlacedUnder'; where: string; to?: DilemmaPlacement }
    /** The title put on top of the stack, or null when the fetch fetched nothing. */
    | { op: 'addBestOnTop'; added: string | null }
    | { op: 'endStack' }
    /** Revealed over the cost the bot may spend (#1555, #1760): it and every later dilemma are overcome. */
    | { op: 'overcome' }
    | { op: 'label'; label: string }
    /**
     * A random selection (#1588): `count` asked, from `pool`, and the `ks` it picked. `order` marks a
     * selection of the whole pool as a random order: `selectUntil`, whose `ks` end with the personnel that ended it (#3116), and
     * Chula: The Precipice, whose `ks` are the whole order.
     */
    | { op: 'select'; count: number; pool: number[]; ks: number[]; order?: true }
    /**
     * A call of `playerChooses` (#1593): `count` asked, from the live candidates `pool`, and the `ks` it
     * returned. With no `pool`, a choice the player makes in the play's place that is not a choice of
     * personnel (`playerChoice`, Chula: Pick One to Save Two), which the table cannot make (#1588). `exclude` marks
     * the personnel the player leaves out of a selection (#2690, `excludeThenBotChooses`), which feeds no action.
     */
    | {
        op: 'playerChooses';
        count?: number;
        pool?: number[];
        ks?: number[];
        exclude?: true;
        /**
         * A choice the player may decline (#3310, `PlayState.exchange`): no personnel chosen is the decline. `refused`:
         * why the personnel chosen make no legal choice, so the play declined it.
         */
        optional?: true;
        refused?: string;
      }
    /**
     * A call of `botChooses` (#2435): the opponent's choice of `count` personnel from the live candidates `pool`, and
     * the `ks` it chose. No action of the Resolve: what the choice feeds is. It names the pool a choice draws from.
     */
    | { op: 'botChooses'; count: number; pool: number[]; ks: number[] }
    /** A roll of the random function outside `select` (#1588), such as the cards Reflections reveals. */
    | { op: 'roll' }
    /**
     * A test of each selected personnel (#1628): `met[i]` says whether `ks[i]` meets `text`, such as
     * "Integrity, Cunning or Strength > 6". With `subject`, a test of the requirements on those personnel
     * together, such as "the selected personnel", and every `met` is the one result. It changes nothing.
     */
    | { op: 'check'; ks: number[]; met: boolean[]; text: string; subject?: string }
  );

export interface PlayContext {
  attempt: PileAttempt;
  rand: Rand;
  trace?: (line: string) => void;
  /** The effect recorder (#1579): absent, a play records nothing. The search and the label never set it. */
  effects?: (effect: PlayEffect) => void;
  /**
   * The picks a random `select` of the first dilemma of the stack returns in place of its roll (#1588),
   * from the `count` it asks and its `pool`. Absent: every select rolls. A fork, and the select of
   * Chula: The Game, never take it. The search and the label never set it. `botChoice`: the select is the opponent's
   * choice of personnel made random (#2524, `botChoiceIsRandom`), not a select of the dilemma's own text.
   */
  picks?: (count: number, pool: number[], botChoice?: true) => number[];
  /**
   * The player's choice (#1593): the indexes a `playerChooses` call of the first dilemma's own play returns
   * in place of the model's pick, from the `count` it asks and its live candidates `pool`. Absent: the model
   * picks. A fork never takes it. The search and the label never set it. `optional` (#3310): a choice the player may
   * decline, which takes every chosen personnel of the pool, however many, so the play can refuse a wrong number.
   */
  chooses?: (count: number, pool: number[], optional?: true) => number[];
  /**
   * The recorded outcome of a `check` of the first dilemma's own play (#2059), in call order: which of
   * `ks` met it, as a Resolve already applied it, or undefined for a check the play computes. A re-play
   * from a progress pins its applied checks this way, as `picks` pins the roll. A fork never takes it.
   * The search and the label never set it.
   */
  checks?: (ks: number[]) => boolean[] | undefined;
  /**
   * Whether a response prevented the `op` of the personnel `k` in the first dilemma's own play (#2076), as the Resolve's
   * progress records it (`RevealSnapshot.preventedActions`). The verb then leaves that personnel untouched, records the
   * action with the rest of its personnel, and returns false: the effect was not performed completely, which an "if you
   * cannot" branch reads. A fork never takes it. The search and the label never set it.
   */
  prevented?: (op: PersonnelOp, k: number) => boolean;
  /**
   * The personnel of the player's choice that the Resolve recorded (`RevealSnapshot.chosen`, #2869): a response after it
   * can make one unable to be stopped, and `PlayState.stoppable` still offers that one, once. A fork never takes it. The
   * search and the label never set it.
   */
  chosenBefore?: ReadonlyArray<number>;
  /**
   * Reports the modifiers once the first dilemma of the stack is faced (#1597), before the next one: what
   * a Resolve keeps on the table. A fork never reports. The search and the label never set it.
   */
  modifiers?: (modifiers: PlayModifiers) => void;
  /**
   * Called on each skill the play reads in a check of its own (#1761): a skill of a personnel, or a branch
   * of a requirement that names a skill, with the skill's `BOT_SKILLS` index. `modelRequiresSkill` and `requiredSkillsOf`
   * (#2973) set it; every other play leaves it absent.
   */
  skillRead?: (skill: number) => void;
  /**
   * Called on each check of the group's requirements the play makes (#3024, `has`), with whether everyone who faces
   * the dilemma would meet one of its branches, a personnel the play has stopped too: "unless you have …". `modelRequirementsUnmet` sets it; every other play leaves it absent.
   */
  requirementsChecked?: (met: boolean) => void;
  /**
   * Called when the first dilemma's own play reads a skill or (#2609) an attribute that `faceRequirementChanges` replaces,
   * one personnel at a time outside a check of branches, before its first such check (#2400): its model reads its requirements skill by skill, so the changed
   * requirements do not reach it. `pileResolveOf` sets it and gives no Resolve then.
   */
  requirementsUnread?: () => void;
}

/** A title of the registry. */
/**
 * Where a dilemma that never goes beneath the mission goes (#1599). `placedOnShip` (#2191): on the attempting ship,
 * Nanite Attack's "this dilemma is placed on your ship". `placedOnHeadquarters` (#2191): on one of the player's
 * headquarters missions, which the bot chooses (Instigate Dissension).
 */
export type DilemmaPlacement = 'core' | 'placedOn' | 'pileBottom' | 'pileTop' | 'placedOnShip' | 'placedOnHeadquarters';

export interface DilemmaModel {
  title: string;
  /** `'dual'` goes at either mission. */
  kind: 'planet' | 'space' | 'dual';
  /** The printed cost. */
  printedCost: number;
  /** The cost for this attempt, under the assumptions of #1320. Absent: the printed cost. */
  cost?: (attempt: PileAttempt) => number;
  /** More than one copy can be in one stack. */
  repeatable?: boolean;
  /**
   * When the draw holds a copy, every stack starts with one copy (#1282): Chula: The Game, which costs 0
   * and makes every later Chula dilemma stop one more personnel.
   */
  leads?: boolean;
  /**
   * Whether the dilemma goes beneath the mission once faced. False only when it never does, whatever the
   * play: it is placed elsewhere or returns to the pile every time. A dilemma that goes elsewhere only when
   * its effect fires keeps `true`, and its play records it with `notPlacedUnder()` or `returnsToPile()` (#1534).
   */
  goesUnder: boolean;
  /**
   * Where a dilemma with `goesUnder: false` goes once faced (#1599): the player's core, placed on the
   * attempted mission, the bottom of the dilemma pile (it returns, once played or at the end of the turn),
   * or the top of the dilemma pile. Set on every such model; absent on the others. A dilemma that goes elsewhere
   * only when its effect fires names the place in its `notPlacedUnder` record (#2191).
   */
  placement?: DilemmaPlacement;
  /**
   * Where a fetching title takes the dilemma it puts on top of the stack (#1600): the bot's dilemma pile
   * (Vault of Tomorrow) or beneath the player's missions (Talosian Trial).
   */
  fetchesFrom?: 'botPile' | 'underMissions';
  /** `'ignore'`: the bot takes it out of its pile when the game starts (#1320). */
  status: 'play' | 'ignore';
  /** The family whose code plays it, for the pilot's report. `'own'` is code of its own. */
  family: string;
  /** Set when the dilemma reads the bot's side of the game. */
  category?: BotSideCategory;
  /** The assumption, in a few words, for the guide of #1484. */
  assumption?: string;
  /** What the pilot does not model yet, in a few words. */
  gap?: string;
  /** The cost the next dilemma of the stack loses, down to 0 (Peremptory Plea). */
  discountsNext?: (attempt: PileAttempt) => number;
  /** What it adds to the total cost the stack may spend (Entanglement: 3). */
  extraBudget?: number;
  /**
   * Why the table gives no Resolve of it, whatever the seeded play does (#1593, #2102): a random selection is
   * the pool of a choice, the count is not known up front, or the choice breaks a tie. Absent: the play decides.
   */
  noChoice?: string;
  /**
   * What the dilemma does while it lies on the attempted mission (#2102), one hook per step: those of
   * `PileTable.onMission`, and those the stack places there (`placement: 'placedOn'`) from the moment it is
   * faced. The engine calls them at the step; each decides for itself whether the dilemma at hand qualifies.
   */
  placed?: PlacedHooks;
  /**
   * While it lies on a mission, each personnel there uses no more than one skill to meet a requirement (#2263, Urgency):
   * the pile engine's checks after it is placed, and the cover of the mission's completion at the table, which the
   * completion then asks for (`asksForCover`). A field and not a hook: the completion runs where no `PlayState` exists.
   */
  oneSkillEach?: true;
  /**
   * While it lies on a mission worth `minPoints` or more, each printed attribute requirement below `below` needed to
   * complete that mission is `amount` more (#3190, Insurrection). A field and not a hook, as `oneSkillEach` is: the
   * table reads it where it builds the attempted mission's row (`missionRowOnTable`), which the bot's stack, its labels
   * and Resolves, and the completion's cover all read, and where no `PlayState` exists. The raises of several dilemmas
   * on one mission add up, and come before a reduction and its floor at 0 (the owner's ruling on #3190). The faced
   * dilemma's own play applies it for the rest of the attempt in which it is faced (`raiseRequirements`).
   */
  raisesRequirements?: RequirementRaise;
  /**
   * What the player may do when it is revealed, before its Resolve (#3309): `'destroyCoreEvents'`, destroy any number of
   * the events in their core (Kobayashi Maru Scenario). A field and not a play: the table offers it at the reveal and holds
   * the Resolve until the player destroys or skips (`revealOfferOf`), and the Resolve then reads the core as it stands.
   * The bot's search and its label read the core as it is and do not predict the destroy.
   */
  revealOffer?: 'destroyCoreEvents';
  /**
   * While it lies in the player's core in a bot game, what each use of a prevent of a dilemma's pending stop by a card
   * the player owns costs on top of its own cost (#3289, Ki-ty-ha's "you must discard a card from hand to prevent that
   * stop"): a discard of these cards from hand. Each copy in the core adds its own. A field and not a hook, as
   * `raisesRequirements` is: the table reads it where it reads an offer's use cost (`triggerUseCostOf`), where no
   * `PlayState` exists.
   */
  preventStopCost?: HandPick;
  play: (state: import('./play').PlayState) => void;
}

/** What a dilemma on the mission adds to its attribute requirements (#3190): `DilemmaModel.raisesRequirements`. */
export interface RequirementRaise {
  /** The mission's points, as they stand, from which it holds. */
  minPoints: number;
  /** What it adds to each printed attribute requirement below `below`; with `perIcon`, for each affiliation icon. */
  amount: number;
  below: number;
  /**
   * `amount` for each affiliation icon of the mission (#3267, Crossroads' "For each affiliation icon on this mission that
   * may be used to attempt it (except those in game text), add 2"): its printed icons, `affiliationIconsOf`. No card of
   * the table adds a mission icon, so the printed ones are all there are.
   */
  perIcon?: true;
}

/**
 * The affiliation icons of a mission's printed `Affiliation` column (#1846, #3267): its bracketed tokens, `[Baj][Fed]` 2.
 * "Any affiliation may attempt this mission." counts 0, which fits Crossroads' "except those in game text", and so does
 * "Any affiliation (except [Bor]) may attempt this mission.": its `[Bor]` is the one affiliation that may not attempt it.
 */
export const affiliationIconsOf = (affiliation: unknown): number =>
  /^\s*any affiliation/i.test(String(affiliation ?? '')) ? 0 : (String(affiliation ?? '').match(/\[[^\]]+\]/g) ?? []).length;

/**
 * What `raises` add to a printed attribute requirement `printed` at a mission worth `points` with `icons` affiliation
 * icons (#3190, #3267): their sum.
 */
export const requirementRaiseOf = (raises: readonly RequirementRaise[], points: number, printed: number, icons = 0): number =>
  raises.reduce((t, r) => t + (points >= r.minPoints && printed >= 0 && printed < r.below ? r.amount * (r.perIcon ? icons : 1) : 0), 0);

/** The steps of `TimingEvent` a placed dilemma acts at (#2102). */
export type PlacedStep = Extract<
  TimingEvent,
  'attempt.begins' | 'dilemma.aboutToFace' | 'dilemma.revealed' | 'dilemma.action' | 'dilemma.overcome' | 'attempt.failed' | 'turn.end'
>;

/**
 * A dilemma overcome in this play (#2087, 4.a), as a `dilemma.overcome` hook reads it: the dilemma, and the
 * personnel it killed and stopped, by their index in the group. Tragic Turn reads them: "When a dilemma is
 * overcome here, if that dilemma killed any of your personnel, …".
 */
export interface PlacedOvercome {
  dilemma: DilemmaModel;
  killed: number[];
  stopped: number[];
}

/**
 * A failed attempt at the mission a dilemma is placed on (#2198, 5.c), as an `attempt.failed` hook acts on it. The
 * table fails an attempt outside any play of the pile, so the hook gets the fail's own effects, not a `PlayState`.
 */
export interface PlacedFail {
  /** "begin your Discard Excess Cards segment" (The Clown: Celebration). */
  beginDiscard(): void;
}

/**
 * The start of a mission attempt by the player (#3191, 1.b), as the `attempt.begins` hook of a bot's dilemma in the
 * player's core acts on it. The table begins the attempt outside any play of the pile, so the hook gets the bot's draw
 * and spend as they stand, with the changes of the copies before it, and the size of the bot's dilemma pile.
 */
export interface PlacedAttemptBegins {
  draw: number;
  spend: number;
  /** The cards in the bot's dilemma pile: the bot reads its size, never the order of its face-down cards. */
  pileSize: number;
  /** Adds `draw` to the bot's draw and `spend` to its spend for this attempt. */
  change(draw: number, spend: number): void;
  /** This copy is removed from the game. */
  removeFromGame(): void;
}

/**
 * The hooks of a placed dilemma (#2102), keyed by a step of `TimingEvent`. `copies` is the number of copies
 * of the placed dilemma on the mission. The engine calls `dilemma.aboutToFace`, `dilemma.revealed` and
 * `dilemma.overcome`; the table's fail calls `attempt.failed` (#2198, `placedFailOf`); `dilemma.action` is the slot of a
 * later issue ("a personnel uses a skill" #2094), and nothing calls it yet. `dilemma.overcome` (#2087) is
 * the step after a dilemma goes beneath the mission, each one the bot faced and each one overcome unfaced (over the
 * cost, or with no one left), in placement order. Its random `select` of the first dilemma takes the kept roll
 * (`picks`), and its records are actions of the faced dilemma's Resolve after the overcome. `turn.end` (#2191) is no
 * step of an attempt: the practice table reads it, for each bot dilemma placed on the player's table at the end of the
 * player's turn (`PlacedTurnEndHook`). `cards.placed` (#3290) is no step of an attempt either: the table reads it for each
 * bot dilemma in the player's core as a card effect places a dilemma beneath a mission (`PlacedBeneath`).
 */
export interface PlacedHooks {
  /**
   * 1.b, the player begins a mission attempt (#3191): a bot's dilemma in the player's core, once per copy, in core
   * order, each copy its own ability (`attemptBeginsOf`). The table reads it as the attempt popup opens.
   */
  'attempt.begins'?: (begins: PlacedAttemptBegins) => void;
  /** 3.g, before `faced` is faced here (Chula: The Game stops one personnel per copy before a Chula dilemma). */
  'dilemma.aboutToFace'?: (state: import('./play').PlayState, faced: DilemmaModel, copies: number) => void;
  /**
   * 3.d, the requirements of a check of the dilemma revealed here: the branches the check reads, changed
   * or as they are (Pattern Loss raises a dilemma that requires Transporters).
   */
  'dilemma.revealed'?: (branches: RequirementBranch[], copies: number) => RequirementBranch[];
  'dilemma.action'?: (state: import('./play').PlayState, copies: number) => void;
  'dilemma.overcome'?: (state: import('./play').PlayState, overcome: PlacedOvercome, copies: number) => void;
  /** 5.c, a failed attempt at the mission (#2198): the table fails it, so no play runs, and the hook acts on the fail. */
  'attempt.failed'?: (fail: PlacedFail, copies: number) => void;
  'turn.end'?: PlacedTurnEndHook;
  /**
   * A card effect places a dilemma beneath one of the player's missions, outside any mission attempt (#3290): a bot's
   * dilemma in the player's core, once per copy, in core order (`placedBeneathReturnsOf`). The hook names the id of the
   * dilemma beneath that mission the bot returns to the bottom of its dilemma pile, face up, or none. The table applies
   * it right after the effect, in the effect's own entry. A dilemma overcome in an attempt is no such place.
   */
  'cards.placed'?: (placed: PlacedBeneath) => string | undefined;
}

/** A dilemma beneath a mission, as a `cards.placed` hook reads it (#3290): its instance id, title and printed cost. */
export interface PlacedBeneathDilemma {
  id: string;
  title: string;
  cost: number;
}

/**
 * A dilemma a card effect placed beneath the player's mission (#3290), as the `cards.placed` hook of a bot's dilemma in
 * the player's core reads it: the dilemma just placed, the others beneath that mission as the copies before this one
 * left them, the copies of a title in the bot's dilemma pile (the bot counts its own titles, never reads their order),
 * and a random pick the table rolled, so the hook stays deterministic.
 */
export interface PlacedBeneath {
  mission: string;
  placed: PlacedBeneathDilemma;
  others: PlacedBeneathDilemma[];
  pileCopies(title: string): number;
  pick<T>(pool: readonly T[]): T;
}

/** A card of the player's table or hand, as a `turn.end` hook reads it (#2191): its instance id and its name. */
export interface PlacedTurnEndCard {
  id: string;
  name: string;
}

/** A personnel of the player's hand, as a `turn.end` hook reads it (#2191, Instigate Dissension). */
export interface PlacedTurnEndHandPersonnel extends PlacedTurnEndCard {
  /** The card title, less its version suffix: two copies of a title are not "different" personnel. */
  title: string;
  /** A [NA] personnel. */
  nonAligned: boolean;
  /** Whether it could be played at the mission the dilemma lies on, by the play-place check of the table. */
  playableHere: boolean;
}

/** The card a placed dilemma lies on at the end of the turn (#2191): a ship with the personnel aboard, or a mission. */
export type PlacedTurnEndOn =
  | { kind: 'ship'; name: string; aboard: PlacedTurnEndCard[] }
  | {
      kind: 'mission';
      name: string;
      /** A headquarters mission. */
      headquarters: boolean;
      /** The player has a staffed ship at this mission: one with a personnel aboard, as the bot reads "staffed". */
      staffedShip: boolean;
    };

/**
 * The table side of the end of the player's turn (#2191), as a placed dilemma's `turn.end` hook acts on it. The hook
 * reads the card it lies on and the hand, and calls the actions; the table applies them in call order.
 */
export interface PlacedTurnEnd {
  on: PlacedTurnEndOn;
  /** The personnel of the player's hand. */
  hand: PlacedTurnEndHandPersonnel[];
  /** A random selection of `count` of `pool`: fewer when the pool is smaller. */
  select(count: number, pool: PlacedTurnEndCard[]): PlacedTurnEndCard[];
  /** The personnel are killed, by the dilemma. */
  kill(cards: PlacedTurnEndCard[]): void;
  /** The cards of the hand are revealed; they stay in the hand. */
  reveal(cards: PlacedTurnEndCard[]): void;
  /** The dilemma itself is removed from the game. */
  removeFromGame(): void;
}

/**
 * "At the end of each of your turns, …" of a dilemma placed on the player's table (#2191). The practice table offers it
 * once per copy at the end of each of the player's turns in a bot game, as an offer of the turn's end (`turnEnding`),
 * when `act` would do anything: each copy is its own ability. `may`: the clause is a "you may". `text` is the chip's.
 */
export interface PlacedTurnEndHook {
  text: string;
  may: boolean;
  act: (context: PlacedTurnEnd) => void;
}

export const costOf = (model: DilemmaModel, attempt: PileAttempt) => (model.cost ? model.cost(attempt) : model.printedCost);

/**
 * The total cost of an ordered stack for an attempt, less the extra budget its titles give: the stack is
 * legal at N when this is N or less. A `discountsNext` title lowers the cost of the title after it.
 */
export function stackCostOf(attempt: PileAttempt, stack: ReadonlyArray<DilemmaModel>): number {
  let total = 0;
  let discount = 0;
  for (const model of stack) {
    const step = revealCostOf(attempt, model, discount);
    total += step.cost - (model.extraBudget ?? 0);
    discount = step.discount;
  }
  return total;
}

/**
 * One reveal of the cost arithmetic (#1555), shared by `stackCostOf` and the play so the two cannot
 * drift: what `model` costs when revealed after a title that gave `discount`, with the attempted
 * mission's change first (#1760), down to 0, and the discount it gives the next.
 */
export function revealCostOf(attempt: PileAttempt, model: DilemmaModel, discount: number): { cost: number; discount: number } {
  const mission = attempt.missionCost ? attempt.missionCost.change(model) : 0;
  return {
    cost: Math.max(0, costOf(model, attempt) + mission - discount),
    discount: model.discountsNext ? model.discountsNext(attempt) : 0,
  };
}
