// The data half of the combat family (#3295, batch 2 of #3184): the shapes and the specs of the seven kinds of a combat
// or an engagement a card's text began, and the filters of the "When you win combat …" rows (#2651). The game half, the
// reader of the log, the window of a combat in progress and the cost group, is
// `src/app/decks/practice/game/events/combat.ts`. A new filter changes this file and the card definition that uses it;
// a new fact on an event changes this file's shape and the game half's reader.
//
// - `combatBegan`, `combatResult`, `combatEnded`: a combat a card's text began (#2649, Other Important Rules › Combat,
//   pp. 13–14), read back from the records of its effect: the mission, the group's ship for a crew, and the personnel
//   involved; the totals, who won and the begin's personnel, "When you win combat …" (#2651, Call to Arms and The
//   Warrior's Anthem listen; Ja'chuq, #2734); and the involved personnel at the end, which a `stopped` of their stop
//   follows;
// - `engagementBegan`, `engagementResult`, `engagementEnded`: an engagement between ships a card's text began (#2650,
//   Other Important Rules › Engagements, p. 14), read back from the same records: the mission, the involved ships and
//   the personnel aboard; the totals, who won and the begin's ships and personnel (Call to Arms listens, #2651; Ja'chuq,
//   #2734); and the involved ships and personnel at the end, which a `stopped` follows. A combat gives no engagement
//   event, nor an engagement a combat event;
// - `inCombat`: a combat a card's text began is in progress and has no result yet (#2655), "When your … personnel is in
//   combat": the mission, the group's ship for a crew, and the personnel the begin involved still in play. No entry
//   gives it: the window is derived from the table (`inCombatEventOf` of the game half), and a use there adds to the
//   total the result reads, so it closes at the result.
//
// The rows are in the card definitions (`src/lib/cards/`); the filters name no card.

import { downloadTakes, type DownloadTest } from '../../effectSteps';
import type { TableView, ViewTableCard } from '../../tableView';
import type { GameEventCard, GameEventOf, TriggerContext } from '../model';
import type { EventSpec } from './contract';

/** Who won a combat or an engagement, from the player's side. */
type CombatOutcome = 'won' | 'lost' | 'tied' | 'prevented';

/** The shapes of the family, the rows of `EventBodyOf` (`index.ts`). */
export interface CombatEventBodyOf {
  combatBegan: { kind: 'combatBegan'; missionIndex: number; shipId?: string; personnel: GameEventCard[] };
  inCombat: { kind: 'inCombat'; missionIndex: number; shipId?: string; personnel: GameEventCard[] };
  combatResult: {
    kind: 'combatResult';
    missionIndex: number;
    result: CombatOutcome;
    total: number;
    opponent: number;
    personnel: GameEventCard[];
  };
  combatEnded: { kind: 'combatEnded'; missionIndex: number; personnel: GameEventCard[] };
  engagementBegan: { kind: 'engagementBegan'; missionIndex: number; ships: GameEventCard[]; personnel: GameEventCard[] };
  engagementResult: {
    kind: 'engagementResult';
    missionIndex: number;
    result: CombatOutcome;
    total: number;
    opponent: number;
    ships: GameEventCard[];
    personnel: GameEventCard[];
  };
  engagementEnded: { kind: 'engagementEnded'; missionIndex: number; ships: GameEventCard[]; personnel: GameEventCard[] };
}

type CombatKind = keyof CombatEventBodyOf;

const personnel = (e: { personnel: GameEventCard[] }): GameEventCard[] => e.personnel;
const shipsAndPersonnel = (e: { ships: GameEventCard[]; personnel: GameEventCard[] }): GameEventCard[] => [...e.ships, ...e.personnel];
const atMission = (e: { missionIndex: number }): number => e.missionIndex;

/** Their specs: the steps of a combat and an engagement (#2649, #2650), the involved cards, and the mission. */
export const combatSpecs: { [K in CombatKind]: EventSpec<GameEventOf<K>> } = {
  combatBegan: { step: 'combat.begins', subjects: personnel, missionIndex: atMission },
  inCombat: { step: 'combat.inProgress', subjects: personnel, missionIndex: atMission },
  combatResult: { step: 'combat.result', subjects: personnel, missionIndex: atMission },
  combatEnded: { step: 'combat.ends', subjects: personnel, missionIndex: atMission },
  engagementBegan: { step: 'engagement.begins', subjects: shipsAndPersonnel, missionIndex: atMission },
  engagementResult: { step: 'engagement.result', subjects: shipsAndPersonnel, missionIndex: atMission },
  engagementEnded: { step: 'engagement.ends', subjects: shipsAndPersonnel, missionIndex: atMission },
};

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
