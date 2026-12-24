// The helpers of the trigger rows that change the kept roll of a revealed dilemma (#1905, part 3 of #1867): Let's
// Try That Again, Shall We? in the core and Dessert Disaster in the hand. They wait for `dilemmaRevealed` and are taken on the revealed
// card's own buttons (`dilemma-select-again`, `dilemma-replace-pick`), never as offer chips: `selectAgainEventOf` and
// `replacePickOptionsOf` in `tableReducer.ts` find these rows by their steps (`selectAgain`, `replacePick`), not by
// a title (#2105), and read them against the standing reveal, while the card is
// unresolved, so the buttons, the actions `selectAgain` and `replacePick` and their log entries stay as #1847 made them.
// The rows are in the card definitions (`src/lib/cards/60s.ts`, #1999); this file keeps their helpers.
// It also holds the condition of a row that returns a named dilemma when it is revealed (#1789, `namedHere`), and of
// a row that prevents a dilemma its source named this turn and faces (#2141, `namedFacedThisTurn`).

import { cardTitleOf, rowCardTitleOf } from '../../cardTitle';
import { personnel, type ViewTableCard } from '../../tableView';
import type { GameEventOf, TriggerContext } from '../model';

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

const iconsOf = (icons: readonly string[]): string => icons.join('').toLowerCase();
const hasStaffingIcon = (icons: readonly string[]): boolean => /\[(cmd|stf)\]/.test(iconsOf(icons));

/**
 * Dessert Disaster's condition, on the view: a picked personnel with no staffing icon, and an unstopped, unpicked
 * [Stf] personnel present with it (the same away team, or the same ship's crew).
 */
export function replaceable(event: GameEventOf<'dilemmaRevealed'>, { view }: TriggerContext): boolean {
  const picked = new Set(event.picks.flat());
  const all = view.missions.flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((s) => s.crew)]).filter((p) => p.type === 'personnel');
  const from = all.filter((p) => picked.has(p.id) && !hasStaffingIcon(p.icons));
  return from.some((f) =>
    all.some(
      (p) =>
        !picked.has(p.id) && !p.stopped && p.missionIndex === f.missionIndex && p.shipId === f.shipId && iconsOf(p.icons).includes('[stf]'),
    ),
  );
}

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
