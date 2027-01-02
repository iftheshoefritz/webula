// The game half of the combat family (#3295, batch 2 of #3184): its reader of the log, the window of a combat in
// progress, and the group a trigger's cost reads as present on a result. The data half, the shapes, the specs and the
// filters, is `src/lib/triggers/events/combat.ts`. A new fact on an event changes the shape there and the reader here.
//
// The reader gives several kinds in the order of the record, which is the order of the card's text, so it stays whole
// (#3184, Decision point 3). After each end it gives the `stopped` of the personnel the end stopped, with the contract's
// builder (`stoppedByPlayer`), as the player's stops give it.

import { combatSpecs } from '../../../../../lib/triggers/events/combat';
import type { GameEvent, GameEventCard, GameEventOf } from '../../../../../lib/triggers/model';
import type { PlayEffectRecord } from '../record/entries';
import { combatsInProgressOf } from '../combatsInProgress';
import { findInstanceAnywhere, type CardInstance, type TableState } from '../../tableReducer';
import { nameOf, namedCards, names, onTable, stoppedByPlayer, type GameEventModule } from './shared';

/**
 * The combats of an effect's records (#2649, `game/combat.ts`): a `combatBegan` for each begin, with the personnel it
 * involved by instance id; a `combatResult` for each result; and a `combatEnded` for each end, followed by the
 * `stopped` of the involved personnel it stopped, not by a dilemma. An engagement's records (#2650) give
 * `engagementBegan`, `engagementResult` and `engagementEnded` instead, with its ships.
 */
export function combatEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  let begin: { missionIndex: number; ships: GameEventCard[] | null; personnel: GameEventCard[] } | null = null;
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s) return [];
    if (s.step === 'combat' && 'involved' in s) {
      const ids = names(s.involved);
      const cards = names(s.cards);
      const personnel = ids.map((id, i) => ({ id, name: cards[i] ?? '' }));
      if (Array.isArray(s.ships)) {
        // The ships by instance id, named as the table names them (the begun one as the record does).
        const ships = names(s.ships).map((id, i) => {
          const found = findInstanceAnywhere(table, id)?.instance;
          return { id, name: i === 0 && s.ship ? s.ship : found ? nameOf(found) : '' };
        });
        begin = { missionIndex: s.missionIndex, ships, personnel };
        return [{ kind: 'engagementBegan', missionIndex: s.missionIndex, ships, personnel }];
      }
      begin = { missionIndex: s.missionIndex, ships: null, personnel };
      // The ship by the crew it holds, not by its name, which two ships can share.
      const shipId = s.ship
        ? table.missions[s.missionIndex]?.ships.find((sh) => (sh.crew ?? []).some((c) => ids.includes(c.id)))?.id
        : undefined;
      return [{ kind: 'combatBegan', missionIndex: s.missionIndex, ...(shipId ? { shipId } : {}), personnel }];
    }
    if (s.step === 'combatResult' && 'result' in s) {
      const { missionIndex, result, total, opponent } = s;
      // The involved cards (#2651), "When you win combat … involving two of your personnel …": the record's, or, in a
      // save from before it, the begin's of the same effect.
      const ids = names(s.involved);
      const cards = names(s.cards);
      const personnel = s.involved ? ids.map((id, i) => ({ id, name: cards[i] ?? '' })) : (begin?.personnel ?? []);
      if (!s.engagement) return [{ kind: 'combatResult', missionIndex, result, total, opponent, personnel }];
      const ships = s.ships
        ? names(s.ships).map((id) => {
            const found = findInstanceAnywhere(table, id)?.instance;
            return { id, name: found ? nameOf(found) : '' };
          })
        : (begin?.ships ?? []);
      return [{ kind: 'engagementResult', missionIndex, result, total, opponent, ships, personnel }];
    }
    if (s.step === 'combatEnd' && 'missionIndex' in s) {
      // The begin's cards, or, for an end in an entry of its own, those it stopped.
      const stopped = names(s.cards);
      if (s.engagement) {
        const all = namedCards(table, stopped, onTable);
        const ships = begin?.ships ?? all.filter((c) => !!c.id && findInstanceAnywhere(table, c.id)?.instance.card?.type === 'ship');
        const personnel = begin?.ships ? begin.personnel : all.filter((c) => !ships.some((sh) => sh.id === c.id));
        return [{ kind: 'engagementEnded', missionIndex: s.missionIndex, ships, personnel }, ...stoppedByPlayer(table, stopped)];
      }
      const personnel = begin?.personnel ?? namedCards(table, stopped, onTable);
      return [{ kind: 'combatEnded', missionIndex: s.missionIndex, personnel }, ...stoppedByPlayer(table, stopped)];
    }
    return [];
  });
}

/**
 * The combat in progress (#2655), or null: a combat, not an engagement, that a card's text began and that has no result
 * yet (`combatsInProgressOf`), with its mission, the ship of a crew, and the personnel its begin involved that are still
 * on the table, the subjects a "When your … personnel is in combat" row reads. The rulebook has no timing entry for "is
 * in combat"; the span is the combat's own, "Choose one of your personnel present … The combat involves all of your
 * unstopped personnel there" (Other Important Rules › Combat, p. 13) until the totals are compared (p. 14). A use there
 * adds to the total the result reads, so the window closes at the result. Derived, never stored, so an undo and a
 * reload restore it.
 */
export function inCombatEventOf(table: TableState): GameEventOf<'inCombat'> | null {
  const combat = combatsInProgressOf(table).find((c) => !c.begin.ships && !c.resulted);
  if (!combat) return null;
  const { begin } = combat;
  const onTable = table.missions.flatMap((slot) => [...slot.awayTeam, ...slot.ships.flatMap((ship) => ship.crew ?? [])]);
  const personnel = begin.involved.flatMap((id) => {
    const found = onTable.find((c) => c.id === id);
    return found ? [{ id, name: nameOf(found) }] : [];
  });
  const ship = table.missions[begin.missionIndex]?.ships.find((s) => (s.crew ?? []).some((c) => begin.involved.includes(c.id)));
  return {
    kind: 'inCombat',
    missionIndex: begin.missionIndex,
    ...(ship ? { shipId: ship.id } : {}),
    personnel,
    step: combatSpecs.inCombat.step,
  };
}

type CombatKind = 'combatBegan' | 'inCombat' | 'combatResult' | 'combatEnded' | 'engagementBegan' | 'engagementResult' | 'engagementEnded';

/**
 * The cost group of a result (#3069), Elim Garak Cold-Blooded Mastermind's "kill two of your non-[Car] personnel
 * present": the away team or crew the source `sourceId` is in. The offer opens after the end, which stopped the involved
 * personnel; the win was before it, so each of them counts as unstopped, as at the win. One stopped before the
 * engagement is not involved, and stays stopped: a source that is one is present with no one (Glossary › stopped, p. 20).
 */
function resultCostGroup(table: TableState, event: GameEventOf<CombatKind>, sourceId?: string): CardInstance[] | undefined {
  if (event.kind !== 'combatResult' && event.kind !== 'engagementResult') return undefined;
  const involved = new Set(event.personnel.map((c) => c.id));
  const group = table.missions
    .flatMap((slot) => [slot.awayTeam, ...slot.ships.map((ship) => ship.crew ?? [])])
    .find((g) => g.some((c) => c.id === sourceId))
    ?.map((c) => (involved.has(c.id) ? { ...c, stopped: false } : c));
  return group?.some((c) => c.id === sourceId && !c.stopped) ? group : undefined;
}

/**
 * The module of the seven kinds, registered once under each (`index.ts`). No entry gives a combat event of its own: an
 * entry's records reach `fromRecord` through `recordEvents`, so the events stand where the entry reads its records.
 */
export const combatModule: GameEventModule<GameEventOf<CombatKind>> = {
  fromEntry: () => [],
  fromRecord: (table, effect) => combatEventsOf(table, effect),
  costGroup: resultCostGroup,
};
