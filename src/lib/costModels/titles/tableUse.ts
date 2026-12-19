import { core, personnel } from '../../tableView';
import { costFactsSource } from '../factsSource';
import { CostFacts, CostPlay } from '../model';

// The helpers of the cost models of the cards on the table that a player may use to change the cost of another card's play (#1713): the use
// belongs to the card on the table, not to the played card's chip. Each copy that stands where its text
// says offers one use per play. The facts are the table before the move, so the played card never serves
// itself.
// Each card's model is its cost ability, in its definition in `src/lib/cards/` (#2001).

/** The ids of the unstopped personnel titled `title` at the play's destination mission: its away team and its crews. */
export const idsAtDestination = (title: string, play: CostPlay, facts: CostFacts): string[] =>
  play.missionIndex === undefined
    ? []
    : personnel(costFactsSource(facts), { unstopped: true, at: play.missionIndex, where: (p) => p.title === title && !!p.id }).map(
        (p) => p.id!,
      );

/** The ids of the copies of `title` in the core. */
export const coreIds = (title: string, facts: CostFacts): string[] =>
  core(costFactsSource(facts), { title }).flatMap((c) => (c.id ? [c.id] : []));

export const isStarfleet = (affiliation: string): boolean => affiliation.includes('starfleet') || affiliation.includes('[sf]');
