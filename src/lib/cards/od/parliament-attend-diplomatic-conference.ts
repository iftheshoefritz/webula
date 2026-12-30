import { standingCost, WHILE_COST } from '../missionAbilities';
import { defineCard } from '../model';
import { costFactsSource } from '../../costModels/factsSource';
import { costRule } from '../costAbilities';
import { differentAffiliations } from '../../costModels/model';
import { missionRuleModel, isDiplomacyPersonnel, firstDiplomacyPersonnel, minusFor } from '../../costModels/titles/missionRule';
import { personnel } from '../../tableView';

export default defineCard('Parliament Attend Diplomatic Conference', [
  standingCost(
    'Parliament',
    'While there are three personnel of different affiliations on this planet, the first Diplomacy personnel played each turn is cost -2.',
    WHILE_COST,
  ),
  // "While there are three personnel of different affiliations on this planet, the first Diplomacy
  // personnel played each turn is cost -2." The personnel on the planet are the unstopped personnel of the
  // slot: its away team and the crews of its ship row.
  costRule(
    'While there are three personnel of different affiliations on this planet, the first Diplomacy personnel played each turn is cost -2.',
    missionRuleModel('Parliament Attend Diplomatic Conference', 'Parliament', (play, facts, slot) => {
      const here = personnel(costFactsSource(facts), { unstopped: true, at: slot });
      return differentAffiliations(here.map((p) => p.affiliation)) >= 3 &&
        isDiplomacyPersonnel(play) &&
        firstDiplomacyPersonnel.holds(costFactsSource(facts))
        ? minusFor(play, 2, `${firstDiplomacyPersonnel.text(costFactsSource(facts))}, 3 affiliations at Parliament`)
        : null;
    }),
    WHILE_COST,
  ),
]);
