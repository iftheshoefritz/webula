// The facts of the player's table that a gain's table term reads (#1352), built from the table view (#1879). A module
// of its own (#2110), so the practice table's bot input (`pileTableInputOf`) and the table's own readers of the gain
// rows (`attributeOf`, `skillsGainedOf` of `src/lib/modifiers`) build them the same way.

import { firstCompletedMissionType, type TableView, type ViewTableCard } from '../tableView';
import { BotTableFacts, KeywordChange, withKeywordChanges } from './gains';
import { partnerTraitsOf } from './simulator';

/** The cards of every away team and crew of the view, slot by slot, the away team first, then each ship's crew. */
export const commandedViewCards = (view: TableView): ViewTableCard[] =>
  view.missions.flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((ship) => ship.crew)]);

/**
 * What the dilemma bot's table conditions read of the table (#1352): the type of each completed mission, the traits
 * and the type of each discard pile card, the number and the traits of the events in the core, and the traits of each personnel the
 * player commands: every away team and every ship's crew, at every mission, a stopped one too, never the brig
 * (#1360), the number of cards in hand and of captives (#2838). A card with no row counts nowhere. A commanded personnel's keywords are after the keyword changes in force
 * on it (`keywordChangesOn`, #1363, #2111), which `keywordChangesOf` reads: the facts module cannot import the
 * registry, which imports it, so the registry's `tableFactsOf` passes it.
 */
export function botTableFactsOfView(view: TableView, keywordChangesOf: (c: ViewTableCard) => KeywordChange[]): BotTableFacts {
  // The first completion of the game (#2964), from the view's `completions`, which only a view built with the log has.
  const first = firstCompletedMissionType(view);
  return {
    completedMissions: view.missions.flatMap((m) => (m.completed && m.card?.row ? [String(m.card.row.missiontype)] : [])),
    discardPile: view.discard.flatMap((c) => (c.row ? [{ ...partnerTraitsOf(c.row), type: String(c.row.type) }] : [])),
    coreEvents: view.core.filter((c) => c.row?.type === 'event').length,
    events: view.core.flatMap((c) => (c.row?.type === 'event' ? [{ ...partnerTraitsOf(c.row), type: 'event' }] : [])),
    commanded: commandedViewCards(view).flatMap((c) => {
      if (c.row?.type !== 'personnel') return [];
      const traits = partnerTraitsOf(c.row);
      const changes = keywordChangesOf(c);
      return [changes.length ? { ...traits, keywords: withKeywordChanges(traits.keywords, changes) } : traits];
    }),
    hand: view.hand.length,
    captives: view.brig.filter((c) => c.type === 'personnel').length,
    ...(first !== undefined ? { firstCompletedMissionType: first } : {}),
  };
}
