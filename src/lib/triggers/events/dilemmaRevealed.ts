// The data half of the reveal of a dilemma (#3299, batch 6a of #3184): the shapes and the specs of `aboutToRevealDilemma`
// and `dilemmaRevealed`, and the filters of the rows that wait for a reveal. The game half, the readers of the log and the
// window of 3.b, is `src/app/decks/practice/game/events/dilemmaRevealed.ts`. A new filter changes this file and the card
// definition that uses it; a new fact on an event changes this file's shape and the game half's reader.
//
// - `dilemmaRevealed`: the top card of the facing stack turned face up, its type, the kept picks, its card title
//   (`rowCardTitleOf`, lowercased) and the attempted mission's slot; in a bot attempt, `revealed`, the dilemmas the
//   attempt revealed so far, in order, this one last (#2140), and `facing`, the personnel unstopped in its reveal
//   snapshot (`RevealSnapshot.personnel`), who face it whatever stops them later (#2141). They are subjects of the
//   event with the dilemma, so a `self` row of a personnel listens to the dilemmas it faces;
// - `aboutToRevealDilemma`: step 3.b of a bot attempt (#2186), "When . . . dilemma . . . about to (be) reveal(ed)",
//   while the top card of the stack is face down and not yet revealed: that card by its instance id alone (the player
//   has not seen it, so no offer and no log names it), the slot, the ship at a space mission, and the unstopped
//   attempting personnel, its subjects. No entry gives it: the window is derived from the table
//   (`aboutToRevealEventOf`), and a press of Reveal declines its offers.
//
// The filters hold the rows that change the kept roll of a revealed dilemma (#1905, part 3 of #1867): Let's Try That
// Again, Shall We? in the core and Dessert Disaster in the hand. They wait for `dilemmaRevealed` and are taken on the
// revealed card's own buttons (`dilemma-select-again`, `dilemma-replace-pick`), never as offer chips:
// `selectAgainEventOf` and `replacePickOptionsOf` in `tableReducer.ts` find these rows by their steps (`selectAgain`,
// `replacePick`), not by a title (#2105), and read them against the standing reveal, while the card is unresolved, so
// the buttons, the actions `selectAgain` and `replacePick` and their log entries stay as #1847 made them. Beside them,
// the condition of a row that returns a named dilemma when it is revealed (#1789, `namedHere`), and of a row that
// prevents a dilemma its source named this turn and faces (#2141, `namedFacedThisTurn`). The rows are in the card
// definitions (`src/lib/cards/`).
//
// `presentWithSource` and `unstoppedPersonnel` live here, and `../titles/aboutTo.ts` re-exports them: that file imports
// the value `triggerRow` of `../model`, so a data half that imported it would load `../model` in a cycle.

import { cardTitleOf, rowCardTitleOf } from '../../cardTitle';
import { personnel, type TableView, type ViewTableCard } from '../../tableView';
import type { GameEventCard, GameEventOf, RevealedCardInstruction, TriggerContext } from '../model';
import type { EventSpec } from './contract';

/**
 * A dilemma a bot attempt revealed (#2140): its instance id, its printed cost, and whether it requires a skill
 * (`dilemmaRequiresSkill`: the bot's model where one exists, the text otherwise), read when first asked, since it plays
 * the dilemma's model.
 */
export interface RevealedDilemmaFacts {
  id: string;
  cost: number;
  readonly requiresSkill: boolean;
  /** The skills it requires (#2827, `dilemmaRequiredSkills`), lower case, read when first asked. */
  readonly requiredSkills: readonly string[];
  /**
   * Whether it "has requirements you cannot meet" (#3024, `dilemmaRequirementsUnmet`): a check of the group's
   * requirements of its bot model that the attempting personnel do not meet, read when first asked.
   */
  readonly requirementsUnmet: boolean;
}

/** The shapes of the family, the rows of `EventBodyOf` (`index.ts`). */
export interface DilemmaRevealedEventBodyOf {
  dilemmaRevealed: {
    kind: 'dilemmaRevealed';
    dilemma: GameEventCard;
    dilemmaType: string;
    picks: string[][];
    cardTitle?: string;
    missionIndex?: number;
    revealed?: RevealedDilemmaFacts[];
    facing?: GameEventCard[];
  };
  aboutToRevealDilemma: {
    kind: 'aboutToRevealDilemma';
    dilemma: GameEventCard;
    missionIndex: number;
    shipId?: string;
    personnel: GameEventCard[];
    bot: true;
  };
}

type DilemmaRevealedKind = keyof DilemmaRevealedEventBodyOf;

const atMission = (e: { missionIndex?: number }): number | undefined => e.missionIndex;

/** Their specs: the steps 3.b and 3.d, the attempting personnel or the dilemma and its facing personnel, and the mission. */
export const dilemmaRevealedSpecs: { [K in DilemmaRevealedKind]: EventSpec<GameEventOf<K>> } = {
  aboutToRevealDilemma: { step: 'dilemma.aboutToReveal', subjects: (e) => e.personnel, missionIndex: atMission },
  dilemmaRevealed: { step: 'dilemma.revealed', subjects: (e) => [e.dilemma, ...(e.facing ?? [])], missionIndex: atMission },
};

/** The unstopped personnel `id` on the table, or null when it is stopped or not on the table. */
export const unstoppedPersonnel = (view: TableView, id: string | undefined): ViewTableCard | null =>
  id === undefined ? null : (personnel(view, { unstopped: true }).find((p) => p.id === id) ?? null);

/**
 * Whether the personnel `id` is present with the source card: both unstopped, in one away team or one crew at one
 * mission. The Glossary has no entry "present"; the project reads it as `docs/ubiquitous-language.md` › "present with"
 * does, "a stopped personnel is not present". A dilemma acts on the attempting group, so a personnel of its action
 * present with the source puts the source in that group too.
 */
export function presentWithSource(view: TableView, source: TriggerContext['source'], id: string | undefined): boolean {
  const self = unstoppedPersonnel(view, source?.id);
  const other = unstoppedPersonnel(view, id);
  return !!self && !!other && self.missionIndex === other.missionIndex && self.shipId === other.shipId;
}

export const rolled = (event: GameEventOf<'dilemmaRevealed'>): boolean => event.picks.some((p) => p.length > 0);

/**
 * "When your <personnel> is randomly selected by a dilemma, if the cost of that dilemma is less than the cost of that
 * personnel" (#2685, Leap of Faith): a personnel of the kept random selections (`picks`, by instance id) passes `test`
 * with the revealed dilemma's printed cost (`revealed`, a bot attempt's only, so a game by hand never qualifies). A
 * selection the player chooses is no pick, so it never qualifies. The cost of the personnel is its printed cost.
 */
export const randomlySelected =
  (test: (p: ViewTableCard, dilemmaCost: number) => boolean) =>
  (event: GameEventOf<'dilemmaRevealed'>, { view }: TriggerContext): boolean => {
    const cost = event.revealed?.find((d) => d.id === event.dilemma.id)?.cost;
    if (cost === undefined) return false;
    const picked = new Set(event.picks.flat());
    return personnel(view, { unstopped: false }).some((p) => picked.has(p.id) && test(p, cost));
  };

/**
 * "When this personnel is randomly selected by a dilemma" (#2916): the source card is among the kept random selections
 * of the revealed dilemma (`picks`, by instance id). A selection the player chooses is no pick, so it never qualifies.
 * "When a card is to be chosen by random selection, shuffle together all eligible cards …" (Glossary › selections,
 * p. 19). On the solo table only a dilemma's play rolls a random selection of the player's personnel, so a "randomly
 * selected" with no "by a dilemma" reads the same.
 */
export const sourcePicked = (event: GameEventOf<'dilemmaRevealed'>, { source }: TriggerContext): boolean =>
  !!source && event.picks.some((p) => p.includes(source.id));

/**
 * "When a [Fer] personnel present is randomly selected by a dilemma" (#2975, Rom Younger Brother): a personnel of the
 * kept random selections (`picks`, by instance id), present with the source, the source too (Other Important
 * Rules › Present, p. 13), that passes `test`. A selection the player chooses is no pick, so it never qualifies.
 */
export const pickedPresent =
  (test: (p: ViewTableCard) => boolean) =>
  (event: GameEventOf<'dilemmaRevealed'>, { view, source }: TriggerContext): boolean => {
    const picked = new Set(event.picks.flat());
    return personnel(view, { unstopped: false }).some((p) => picked.has(p.id) && presentWithSource(view, source, p.id) && test(p));
  };

const iconsOf = (icons: readonly string[]): string => icons.join('').toLowerCase();

/** "Your personnel who does not have a staffing icon" (Dessert Disaster). */
export const noStaffingIcon = (p: ViewTableCard): boolean => !/\[(cmd|stf)\]/.test(iconsOf(p.icons));

/** "One of your [Stf] personnel" (Dessert Disaster). */
export const stfIcon = (p: ViewTableCard): boolean => iconsOf(p.icons).includes('[stf]');

/**
 * The swap a `replacePick` step offers on the kept roll (#1847, #2917), by instance id, or null: the picked personnel
 * that pass `replaced`, and the unstopped, unpicked personnel present with them (the same away team, or the same ship's
 * crew) that are `replacement`, the source itself for `'thisCard'`. "Any effects that were about to happen to the
 * original card are transferred to the replacement" (Glossary › replace, p. 19), so the kept roll names it.
 */
export function replacePickOf(
  step: RevealedCardInstruction,
  event: GameEventOf<'dilemmaRevealed'>,
  { view, source }: TriggerContext,
): { from: string[]; to: string[] } | null {
  const picked = new Set(event.picks.flat());
  const all = personnel(view, { unstopped: false });
  const from = all.filter((p) => picked.has(p.id) && (!step.replaced || step.replaced(p)));
  const { replacement } = step;
  const to = all.filter(
    (p) =>
      !picked.has(p.id) &&
      !p.stopped &&
      from.some((f) => f.missionIndex === p.missionIndex && f.shipId === p.shipId) &&
      (replacement === 'thisCard' ? p.id === source?.id : !replacement || replacement(p)),
  );
  return from.length && to.length ? { from: from.map((p) => p.id), to: to.map((p) => p.id) } : null;
}

/**
 * The row of a `replacePick` step (#2917): its filter, a kept roll with a swap (`replacePickOf`), and its one step.
 */
export const replacePickRow = (
  step: Omit<RevealedCardInstruction, 'kind'>,
): { where: (event: GameEventOf<'dilemmaRevealed'>, context: TriggerContext) => boolean; steps: [RevealedCardInstruction] } => {
  const replace: RevealedCardInstruction = { kind: 'replacePick', ...step };
  return { where: (event, context) => rolled(event) && !!replacePickOf(replace, event, context), steps: [replace] };
};

/** The card title of the revealed dilemma, lowercased: the event's `cardTitle`, else read from its name. */
const revealedTitleOf = (event: GameEventOf<'dilemmaRevealed'>): string => event.cardTitle ?? cardTitleOf(event.dilemma.name).toLowerCase();

/**
 * "The named dilemma" (#1789): the revealed dilemma is the card the source named (`ViewCard.named`, set by a `nameCard`
 * step), by card title alone, in any case: "When you name a card, you do so by card title only, not subtitle."
 * (Glossary › naming cards, p. 18). A source that named nothing names no card.
 */
export const isTheNamedCard = (event: GameEventOf<'dilemmaRevealed'>, { source }: TriggerContext): boolean =>
  !!source?.named && source.named.toLowerCase() === revealedTitleOf(event);

/**
 * "When the named dilemma is revealed here" (#1789): the source stands at the slot of the attempted mission
 * (`missionCard` source on that mission card), and the revealed dilemma is the card it named.
 */
export const namedHere = (event: GameEventOf<'dilemmaRevealed'>, context: TriggerContext): boolean =>
  event.missionIndex !== undefined && context.sourceSlot?.index === event.missionIndex && isTheNamedCard(event, context);

/**
 * "The first dilemma your personnel face here … that has a cost of 1 or more and does not require a skill" (#2140, Sigma
 * Iotia II): the source stands at the slot of the attempted mission, and the revealed dilemma is the first of the
 * attempt's revealed dilemmas (`revealed`, a bot attempt's only) whose printed cost is `minCost` or more and that
 * requires no skill. Its "each turn" is the row's limit.
 */
export const firstRevealedHere =
  (minCost: number) =>
  (event: GameEventOf<'dilemmaRevealed'>, context: TriggerContext): boolean =>
    event.missionIndex !== undefined &&
    context.sourceSlot?.index === event.missionIndex &&
    event.revealed?.find((d) => d.cost >= minCost && !d.requiresSkill)?.id === event.dilemma.id;

/**
 * "While this personnel is facing a dilemma that has a cost of 1 or more and does not require a skill" (#2978, Donatra
 * Honorable Commander): the source faces the revealed dilemma (it is among the event's `facing`, unstopped at the
 * reveal: a stopped card cannot use its game text, Glossary › stopped, p. 20), and that dilemma, not the first of the
 * attempt as `firstRevealedHere`'s, has a printed cost of `minCost` or more and requires no skill. Outside a bot attempt
 * the event lists no `revealed`, so nothing qualifies.
 */
export const sourceFacesRevealed =
  (minCost: number) =>
  (event: GameEventOf<'dilemmaRevealed'>, { source }: TriggerContext): boolean =>
    !!source &&
    (event.facing ?? []).some((p) => p.id === source.id) &&
    !!event.revealed?.some((d) => d.id === event.dilemma.id && d.cost >= minCost && !d.requiresSkill);

/**
 * "each dilemma he faces that requires Programming or Transporters" (#2827, Montgomery Scott Relic): the source faces the
 * revealed dilemma, unstopped at the reveal, as `sourceFacesRevealed`'s, and that dilemma requires one of `skills`, lower case.
 */
export const sourceFacesRequiring =
  (skills: readonly string[]) =>
  (event: GameEventOf<'dilemmaRevealed'>, { source }: TriggerContext): boolean =>
    !!source &&
    (event.facing ?? []).some((p) => p.id === source.id) &&
    !!event.revealed?.some((d) => d.id === event.dilemma.id && d.requiredSkills.some((s) => skills.includes(s)));

/**
 * "While this personnel is facing a dilemma that has requirements you cannot meet" (#3024, James T. Kirk Living Legend):
 * the source faces the revealed dilemma, unstopped at the reveal, as `sourceFacesRevealed`'s, and that dilemma has a check
 * of the group's requirements its attempting personnel do not meet (`RevealedDilemmaFacts.requirementsUnmet`). Outside a
 * bot attempt the event lists no `revealed`, so nothing qualifies.
 */
export const sourceFacesUnmetRevealed = (event: GameEventOf<'dilemmaRevealed'>, { source }: TriggerContext): boolean =>
  !!source &&
  (event.facing ?? []).some((p) => p.id === source.id) &&
  !!event.revealed?.some((d) => d.id === event.dilemma.id && d.requirementsUnmet);

/**
 * "Each copy of that dilemma this personnel faces this turn" (#2141): the source faces the revealed dilemma (it is
 * among the event's `facing`, unstopped at the reveal), the dilemma is the card it named, and it named it this turn
 * (`ViewCard.namedTurn`, a `nameDilemma` cost choice's). A copy of the source that named nothing names no card.
 */
export const namedFacedThisTurn = (event: GameEventOf<'dilemmaRevealed'>, context: TriggerContext): boolean => {
  const { source, view } = context;
  return (
    !!source && source.namedTurn === view.turn && (event.facing ?? []).some((p) => p.id === source.id) && isTheNamedCard(event, context)
  );
};

/**
 * "If a copy of that dilemma is overcome at a mission you command" (#2397, Adapt): a card beneath one of the player's
 * missions, other than the revealed dilemma, with its card title. "Each dilemma beneath a mission is an overcome
 * dilemma." (Glossary › dilemmas, p. 17) Every mission of the solo table is the player's.
 */
export const copyOvercomeAtYourMission = (event: GameEventOf<'dilemmaRevealed'>, { view }: TriggerContext): boolean => {
  const title = revealedTitleOf(event);
  return view.missions.some((m) =>
    m.underMission.some((c) => c.id !== event.dilemma.id && (c.cardTitle ?? rowCardTitleOf(c.row)) === title),
  );
};

/**
 * "When your <personnel> is facing a dilemma" (#2397, Adapt's "[Bor] personnel"): an unstopped personnel facing the
 * revealed dilemma (the event's `facing`) passes `test`. "Each of your personnel involved in a mission attempt is
 * "facing" a dilemma" (Glossary › dilemmas, p. 17).
 */
export const facingPasses =
  (test: (p: ViewTableCard) => boolean) =>
  (event: GameEventOf<'dilemmaRevealed'>, { view }: TriggerContext): boolean => {
    const facing = new Set((event.facing ?? []).map((p) => p.id));
    return personnel(view, { unstopped: true }).some((p) => facing.has(p.id) && test(p));
  };
