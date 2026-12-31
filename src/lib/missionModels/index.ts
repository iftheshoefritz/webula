// The mission registry (#1907, part 1 of #1865): every mission title whose text the practice table models, one
// row each, by whole title (`cardTitleOf`), so every version of a title shares its row. A row is the title, the
// short label the UI and the log already use ("Saturn", "Class 9 Nebula"), and its abilities, each a trigger
// and plain data, quoting the card's sentence it models (as `OrderModel.text` does) with the braces of the card
// data dropped. The rows live in the card definitions of `src/lib/cards/` (#2002), as `mission` abilities
// (`cards/missionAbilities.ts`), and this registry is their index.
//
// The triggers and the hook that reads each one (`MISSION_TRIGGER_READERS`):
// - `onComplete`: `completionEffects.ts`, the completion panel; one `batch`, one `missionCompleted` entry.
// - `onAttemptStart`: `attemptMissions.ts`, the attempt popup's change and offers.
// - `onDilemmaReveal`: a cost change (`dilemmaBot/pile/missionCost.ts`) of a dilemma revealed here. A
//   prevent-and-overcome is a trigger row (#2140, `preventRevealed`), not a row here. A dilemma that cannot be prevented
//   (#2862, `noPrevent`): no prevent offer for it, at any mission (`unpreventableBy` of `practice/triggers.ts`).
// - `spend`: `missionSpendOffersOf` in `game/effectSteps.ts`, an action that spends counters, one offer, one picker and one
//   `missionSpend` entry for every row (#2098).
// - `drawDilemmas`: the bot's draw of a bot game (`dilemmasChosenFromPileBy` of `practice/useBotAttemptStart.ts`), a
//   change of how the dilemmas are drawn (#2907).
// - `standingCost`: the cost models of the family `missionRule`, each the cost ability beside it in its card's
//   definition (#2001); this registry lists their titles.
// - `requirements`: `requirementRules.ts`, the requirements the mission adds to other missions.
// - `noComplete`: `completionForbiddenOf` in `practice/completionEffects.ts`, a condition that forbids the completion
//   (#2825): the attempt in progress there refuses it, and fails at 5.c as an unmet requirement does.
// - `attributes`: the modifier rows of the `mission` source place, in the card definitions of `src/lib/cards/`;
//   this registry lists their titles.
//
// It imports no React and no reducer.

import { cardTitleOf } from '../cardTitle';
import { indexOf } from '../cards';
import type {
  ChangeDrawInstruction,
  ChangeSpendInstruction,
  DownloadInstruction,
  DrawInstruction,
  Instruction,
  KillPickedOf,
  KillInstruction,
  ScoreInstruction,
  ShuffleInstruction,
} from '../effectSteps';
import type { AttemptingQuery, PlayTest } from '../tableView';
import type { UseLimit } from '../useLimit';

/**
 * A condition of a completion's score (#1908). "Involved" is the personnel completing it (`involvedPersonnel`),
 * "here" every personnel of the player at the mission, stopped ones too. A skill is lowercased; an icon is an
 * affiliation icon or a card icon, "[kli]", "[maq]".
 */
export type CompletionCondition =
  // Cheron: "if four or more different species were involved".
  | { kind: 'species'; min: number }
  // "if your personnel completing it have 2 Physics or 2 Science": any one of `anyOf`.
  | { kind: 'involvedSkills'; anyOf: { skill: string; count: number }[] }
  // "if none of your personnel completing it have Treachery".
  | { kind: 'involvedLack'; skill: string }
  // "if each of your personnel here is of the same affiliation".
  | { kind: 'hereOneAffiliation' }
  // "if each of your personnel here is a [Kli] personnel".
  | { kind: 'hereAll'; icon: string }
  // "if you command four [Maq] personnel here".
  | { kind: 'hereAtLeast'; icon: string; count: number }
  // "if you have completed no other missions", of `missionType` ('s') when set.
  | { kind: 'noOtherCompleted'; missionType?: string }
  // "if your [Maq] personnel is on this planet" (#2825): a personnel of the away team, stopped too, with the icon. A crew
  // aboard a ship there is not on the planet: "If that ship happens to be at a planet mission …, the card is present only
  // with the cards on that ship" (Rulebook v4, Other Important Rules › Present, p. 13).
  | { kind: 'awayTeamAny'; icon: string };

/** A completion effect that has no instruction yet is kept as data; a download and a score are instructions. */
export type MissionCompletion =
  | { kind: 'download'; steps: [DownloadInstruction, ShuffleInstruction] }
  | { kind: 'discardToHq'; cap: number }
  | { kind: 'discardOrDestroy'; min: number }
  | { kind: 'toDeckBottom'; cap: number }
  | { kind: 'flip' }
  // `notChecked`: the part of the effect the table does not model, an opponent's score (#1908).
  | { kind: 'score'; condition: CompletionCondition; steps: [ScoreInstruction]; notChecked?: string }
  // A kill of up to N of the player's personnel here that pass a test, then a score for each (#1909, Ba'ku Planet).
  | { kind: 'kill'; steps: [KillInstruction<KillPickedOf>, ScoreInstruction] };

/** The missions a completion trigger watches: this mission, or any of the player's missions of a type (Earth). */
export type CompletionWatch = { missionType: string };

/** A condition of an attempt's start: the attempting personnel, or the cards beneath the mission. */
export type AttemptCondition = { kind: 'attempting'; query: AttemptingQuery } | { kind: 'noDilemmasBeneath' };

/**
 * The instructions the start of an attempt carries out (#2099), in the one `startAttempt` action: a change of the draw or the
 * spend, a fixed draw into hand, and a download of the top-most card of the draw deck that passes the test, into hand,
 * then the shuffle.
 */
export type AttemptStartInstruction =
  ChangeDrawInstruction | ChangeSpendInstruction | DrawInstruction | DownloadInstruction | ShuffleInstruction;

/** What an ability does as an attempt begins: its instructions, run automatically, or, with `offer`, a toggle of the popup. */
export interface AttemptStartChange {
  steps: AttemptStartInstruction[];
  offer?: {
    /** The key of the popup's toggle, `attempt-mission-offer-<key>`. */
    key: string;
    label: string;
  };
}

/** A test of the dilemma revealed here, over its bot model: its title, the start of its title, or its kind. */
export interface RevealedDilemmaTest {
  title?: string;
  titleStartsWith?: string;
  kind?: string;
}

export type DilemmaReveal =
  | { kind: 'cost'; change: number; dilemma: RevealedDilemmaTest }
  // "{Infestation} cannot be prevented." (#2862): while the player commands the mission, no prevent response of the
  // player's is offered to a dilemma that passes `dilemma`, revealed at any mission, nor to an action of it. Its `kind`
  // reads the dilemma's type, "p", "s" or "d".
  | { kind: 'noPrevent'; dilemma: RevealedDilemmaTest };

/**
 * A change of how a player draws dilemmas for an attempt (#2907). `chooseFromPile`: "if the player on their right began
 * that mission attempt with fewer than `fewerThan` personnel, they may search their dilemma pile to choose those dilemmas
 * instead, then shuffle and replace their dilemma pile". The drawer chooses as many dilemmas as it would have drawn.
 */
export type DilemmaDrawChange = { kind: 'chooseFromPile'; fewerThan: number };

/**
 * An action that spends counters: its cost, its condition, its limit and the instructions of its effect. `playedHereThisTurn`
 * holds after this turn's play of a card that passes `play` into the mission's away team or onto its mission card,
 * never into a crew there; `notCommanding` while no mission slot of the player's holds a mission titled `title`.
 */
export interface MissionSpendModel {
  counters: number;
  condition: { kind: 'playedHereThisTurn'; play: PlayTest } | { kind: 'notCommanding'; title: string };
  /** "You may do this only once each turn" (#1834). */
  limit?: UseLimit;
  steps: Instruction[];
}

/**
 * A change of requirements: the skills the mission adds to each of the player's other missions with requirements
 * (Crescent Nebula), or the requirements that replace its own during an attempt by personnel of an affiliation
 * (#1909, Gelyan Moon: "Your [Fed] personnel may attempt this mission, replacing its requirements during that
 * attempt with …") or of any affiliation (#2861).
 */
export type RequirementChange =
  | {
      kind: 'add';
      add: string[];
      /** Missions that may be attempted by this affiliation icon get none: "non-[Fed]". */
      exceptIcon?: string;
    }
  | {
      kind: 'replace';
      /** The affiliation icon of the attempting personnel, lowercased: "[fed]". */
      icon: string;
      /** The affiliation as the card data names it, lowercased, which `icon` reads: "federation". */
      affiliation: string;
      /** The requirement text that replaces the printed one, in the form of the card data's `Skills` field. */
      skills: string;
    }
  | {
      kind: 'replace';
      /**
       * "Your personnel of any affiliation may attempt this mission, replacing …" (#2861, Ligon II): personnel no
       * affiliation of the mission's own icons allows attempt it with the replacement.
       */
      anyAffiliation: true;
      /** A card icon every attempting personnel has, lowercased: "[au]" of "Your [AU] personnel of any affiliation". */
      cardIcon?: string;
      /** The requirement text that replaces the printed one, in the form of the card data's `Skills` field. */
      skills: string;
    };

export type MissionAbility =
  // `watches`: the trigger fires on the completion of another of the player's missions, not of this one.
  | { trigger: 'onComplete'; text: string; completion: MissionCompletion; watches?: CompletionWatch }
  // `anywhere`: the trigger fires on every attempt while the mission is in the player's slots, not only here.
  | { trigger: 'onAttemptStart'; text: string; condition: AttemptCondition; change: AttemptStartChange; anywhere?: true }
  | { trigger: 'onDilemmaReveal'; text: string; reveal: DilemmaReveal }
  | { trigger: 'spend'; text: string; spend: MissionSpendModel }
  | { trigger: 'drawDilemmas'; text: string; draw: DilemmaDrawChange }
  | { trigger: 'standingCost'; text: string }
  | { trigger: 'requirements'; text: string; requirements: RequirementChange }
  // "You cannot complete this mission if …" (#2825): while `forbid` holds, the mission cannot be completed.
  | { trigger: 'noComplete'; text: string; forbid: CompletionCondition }
  | { trigger: 'attributes'; text: string };

export type MissionTrigger = MissionAbility['trigger'];

export interface MissionModel {
  /** The whole title, `cardTitleOf` of the name, the key of the registry. */
  title: string;
  /** The short name the UI and the log use: "Saturn". */
  label: string;
  abilities: MissionAbility[];
}

/** The hook that reads each trigger. */
export const MISSION_TRIGGER_READERS: Record<MissionTrigger, string> = {
  onComplete: 'completionEffectOf',
  onAttemptStart: 'attemptMissionRules',
  onDilemmaReveal: 'missionCostOf, unpreventableBy',
  spend: 'missionSpendOffersOf',
  drawDilemmas: 'dilemmasChosenFromPileBy',
  standingCost: 'missionCostsOf',
  requirements: 'addedRequirements',
  noComplete: 'completionForbiddenOf',
  attributes: 'the modifier rows of the mission source place',
};

export const MISSION_MODELS: MissionModel[] = [
  // Every row is in the card definitions (#2002). Read by title, and `missionModelsWith` by trigger, whose callers
  // ask each slot's mission: order does not matter.
  ...indexOf('mission'),
];

const key = (title: string): string => cardTitleOf(title).toLowerCase();

const BY_TITLE: ReadonlyMap<string, MissionModel> = new Map(MISSION_MODELS.map((m) => [key(m.title), m]));

/** The row of the mission whose name is `name`, any version of its title, or undefined. */
export const missionModelOf = (name: string | null | undefined): MissionModel | undefined =>
  typeof name === 'string' ? BY_TITLE.get(key(name)) : undefined;

/** The row of a mission card of the card data, `originalName` first, or undefined. */
export const missionModelOfCard = (card: { name?: string; originalName?: string } | null | undefined): MissionModel | undefined =>
  missionModelOf(card?.originalName ?? card?.name);

type AbilityOf<T extends MissionTrigger> = Extract<MissionAbility, { trigger: T }>;

/** The first ability of `model` of trigger `trigger`, or undefined. */
export function abilityOf<T extends MissionTrigger>(model: MissionModel | undefined, trigger: T): AbilityOf<T> | undefined {
  return model?.abilities.find((a): a is AbilityOf<T> => a.trigger === trigger);
}

/** Every row with an ability of `trigger`, with that ability. */
export function missionModelsWith<T extends MissionTrigger>(trigger: T): { model: MissionModel; ability: AbilityOf<T> }[] {
  return MISSION_MODELS.flatMap((model) => {
    const ability = abilityOf(model, trigger);
    return ability ? [{ model, ability }] : [];
  });
}
