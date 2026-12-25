// The helpers of the "When you win combat …" rows (#2651): the result of a combat or an engagement a card's text began
// (Other Important Rules › Combat and Engagements, p. 14). The rows are in the card definitions (`src/lib/cards/`).

import { downloadTakes, type DownloadTest } from '../../effectSteps';
import type { TableView, ViewTableCard } from '../../tableView';
import type { GameEventOf, TriggerContext } from '../model';

type ResultEvent = GameEventOf<'combatResult'> | GameEventOf<'engagementResult'>;
type InvolvingEvent = ResultEvent | GameEventOf<'inCombat'>;

/** The involved personnel of an event as the view holds them: each of an away team or a crew whose id the event names. */
export function involvedPersonnelOf(event: InvolvingEvent, view: TableView): ViewTableCard[] {
  const ids = new Set(event.personnel.map((c) => c.id));
  return view.missions.flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((s) => s.crew)].filter((c) => ids.has(c.id)));
}

/**
 * "When you win combat …": the player won ("The player with the higher total is the winner. If the totals are tied,
 * there is no winner.", p. 14), and, with `involving`, at least `count` of the involved personnel pass one of its tests,
 * "involving two of your personnel who both have a cost of 4 or more".
 */
export const wonInvolving =
  (involving?: { count: number; test: DownloadTest[] }) =>
  (event: ResultEvent, { view }: { view: TableView }): boolean =>
    event.result === 'won' &&
    (!involving ||
      involvedPersonnelOf(event, view).filter((c) => downloadTakes({ test: involving.test }, c.row)).length >= involving.count);

/**
 * "When you win combat involving this personnel" (#3061), or "an engagement" (#3062): the player won, and the source is
 * one of the involved personnel of the event, of an away team or a crew.
 */
export const wonInvolvingThis = (event: ResultEvent, { source }: TriggerContext): boolean =>
  event.result === 'won' && !!source && event.personnel.some((c) => c.id === source.id);

/**
 * "When you win combat or an engagement at this mission" (#3061, a ship's): the player won, at the mission whose ship row
 * holds the source. The source need not be involved.
 */
export const wonAtThisMission = (event: ResultEvent, { view, source }: TriggerContext): boolean =>
  event.result === 'won' && !!source && (view.missions[event.missionIndex]?.ships ?? []).some((s) => s.id === source.id);

/**
 * "When an engagement involving your [Kli] ship begins at this mission, if this personnel is aboard a ship" (#2726): the
 * begun engagement involves a ship that passes `test`, at the mission of the source, which is aboard a ship there.
 */
export const engagementBeganAboard =
  (test: DownloadTest[]) =>
  (event: GameEventOf<'engagementBegan'>, { view, source }: TriggerContext): boolean => {
    const ships = view.missions[event.missionIndex]?.ships ?? [];
    if (!source || !ships.some((s) => s.crew.some((c) => c.id === source.id))) return false;
    const involved = new Set(event.ships.map((c) => c.id));
    return ships.some((s) => involved.has(s.id) && downloadTakes({ test }, s.row));
  };

/** "When an engagement involving this personnel begins" (#3069): the source is one of the involved personnel. */
export const engagementBeganInvolvingThis = (event: GameEventOf<'engagementBegan'>, { source }: TriggerContext): boolean =>
  !!source && event.personnel.some((c) => c.id === source.id);

/** "When your [Baj] personnel is in combat" (#2655): a personnel involved in the combat in progress passes `test`. */
export const inCombatInvolving =
  (test: DownloadTest[]) =>
  (event: GameEventOf<'inCombat'>, { view }: { view: TableView }): boolean =>
    involvedPersonnelOf(event, view).some((c) => downloadTakes({ test }, c.row));
