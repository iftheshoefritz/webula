import { CostFacts, CostMission } from '../model';
import { cardTitleOf } from '../../cardTitle';
import { SKILLS } from '../../missionRequirements';
import { personnel, requiresSkill } from '../../tableView';
import { costFactsSource } from '../factsSource';

// The helpers of the cost models of the cards that change the counters the player may spend this turn, batch 11 (#1704). A "may" is a
// choice, as Tricia Jenkins's is; a text that acts at the start of the turn offers a choice of the turn
// in the counters list (`turnChoices`), and one that caps the limit caps it (`limitCap`). The rest of each
// text, the points lost, the card destroyed or taken, stays by hand.
// Each card's model is its cost ability, in its definition in `src/lib/cards/` (#2001).

/**
 * Whether the player commands a personnel of title `title`, lowercased, stopped or not, never in the brig. It
 * tests that the personnel's own ability is on the table, not an "if you command" condition, so it counts the
 * stopped personnel that "you command" leaves out (#1751).
 */
export const withAbility = (title: string, facts: CostFacts): boolean =>
  personnel(costFactsSource(facts), { unstopped: false, where: (p) => cardTitleOf(p.name) === title }).length > 0;

/**
 * Whether a skill is named in the requirements of two different missions (#1755), on either side of an
 * "or", as `requiresSkill` reads it: "Honor or Law" and "Law" share Law. Attributes are no skills.
 */
export const missionsShareSkill = (missions: Pick<CostMission, 'requirements'>[]): boolean =>
  SKILLS.some((skill) => missions.filter((m) => requiresSkill(m, skill)).length >= 2);
