// The facts of the player's table that a gain's table term reads (#1352), built from the table view (#1879). A module
// of its own (#2110), so the practice table's bot input (`pileTableInputOf`) and the table's own readers of the gain
// rows (`attributeOf`, `skillsGainedOf` of `src/lib/modifiers`) build them the same way.

import type { TableView, ViewTableCard } from '../tableView';
import { BotTableFacts, asSphere117Dissident, isSphere117, sphere117Holds } from './gains';
import { partnerTraitsOf } from './simulator';

/** The cards of every away team and crew of the view, slot by slot, the away team first, then each ship's crew. */
export const commandedViewCards = (view: TableView): ViewTableCard[] =>
  view.missions.flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((ship) => ship.crew)]);

/**
 * What the dilemma bot's table conditions read of the table (#1352): the type of each completed mission, the traits
 * and the type of each discard pile card, the number of events in the core, and the traits of each personnel the
 * player commands: every away team and every ship's crew, at every mission, a stopped one too, never the brig
 * (#1360). A card with no row counts nowhere. While the condition of Sphere 117 holds (#1363), a Sphere 117 on any
 * ship row and every mission of the table a [DQ] mission, a commanded Drone reads Dissident in place of Drone. An
 * empty slot holds no mission and does not count.
 */
export function botTableFactsOfView(view: TableView): BotTableFacts {
  const sphere = sphere117Holds(
    view.missions.some((m) => m.ships.some((ship) => isSphere117(ship.row))),
    view.missions.flatMap((m) => (m.card?.row ? [String(m.card.row.quadrant ?? '')] : [])),
  );
  return {
    completedMissions: view.missions.flatMap((m) => (m.completed && m.card?.row ? [String(m.card.row.missiontype)] : [])),
    discardPile: view.discard.flatMap((c) => (c.row ? [{ ...partnerTraitsOf(c.row), type: String(c.row.type) }] : [])),
    coreEvents: view.core.filter((c) => c.row?.type === 'event').length,
    commanded: commandedViewCards(view)
      .flatMap((c) => (c.row?.type === 'personnel' ? [partnerTraitsOf(c.row)] : []))
      .map((traits) => (sphere ? asSphere117Dissident(traits) : traits)),
  };
}
