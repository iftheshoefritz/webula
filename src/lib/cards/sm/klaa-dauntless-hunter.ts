import { defineCard } from '../model';
import { tableCondition } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';
import { score } from '../../effectSteps';
import { commandsEvents } from '../../tableView';

export default defineCard('Klaa Dauntless Hunter', [
  // "When you play this personnel, if you command a Maneuver event, score 5 points."
  whenPlayed('When you play this personnel, if you command a Maneuver event, score 5 points.', {
    steps: [score(5)],
    condition: tableCondition(commandsEvents({ keyword: 'maneuver', text: 'you command a Maneuver event' })),
    text: 'Score 5 points.',
  }),
]);
