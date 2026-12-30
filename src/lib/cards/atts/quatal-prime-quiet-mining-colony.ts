import { standingCost, COST_RELATED } from '../missionAbilities';
import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { costFactsSource } from '../../costModels/factsSource';
import { missionRuleModel, isEvent, minusFor } from '../../costModels/titles/missionRule';
import { missions } from '../../tableView';
import { printedHeadquartersRule } from '../placeAbilities';

export default defineCard('Quatal Prime Quiet Mining Colony', [
  printedHeadquartersRule('You may play [Maq] cards and equipment at this mission.'),
  standingCost(
    'Quatal Prime',
    'When you play an event on a mission, if each of your missions is Region: Demilitarized Zone, it is cost -1.',
    COST_RELATED,
  ),
  // "When you play an event on a mission, if each of your missions is Region: Demilitarized Zone, it is
  // cost -1." An event placed on a mission card.
  costAction(
    'When you play an event on a mission, if each of your missions is Region: Demilitarized Zone, it is cost -1.',
    missionRuleModel('Quatal Prime Quiet Mining Colony', 'Quatal Prime', (play, facts) => {
      const slots = missions(costFactsSource(facts));
      return isEvent(play) &&
        play.onMissionIndex !== undefined &&
        slots.length > 0 &&
        slots.every((m) => m.regions.includes('demilitarized zone'))
        ? minusFor(play, 1, 'event on a mission, every mission in the Demilitarized Zone')
        : null;
    }),
  ),
]);
