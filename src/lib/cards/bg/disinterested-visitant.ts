import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { changeSpend } from '../../effectSteps';
import { firstCompletedMissionType } from '../../tableView';
import { mustCommandPersonnel } from '../../modifiers/builders';
import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';

export default defineCard('Disinterested Visitant', [
  mustCommand('interrupt', 3, '[SF]'),
  // (#2561) "When you attempt a planet mission, if the first mission you completed this game was a space mission,
  // subtract one from the total cost of your opponent may spend on dilemmas for that mission attempt." Step 2.a, as
  // Running a Tight Ship's, whose change of the spend the draw of 2.b reads. An interrupt, so an optional offer from
  // the hand, played by its use (#2520), while the play's requirement holds. "The first mission you completed this game"
  // is the first completion of the effective log (`completions`); with none it is false. Solo or bot, the opponent
  // spends.
  triggered(
    { when: 'attempt.aboutToDrawDilemmas' },
    triggerRow(
      'When you attempt a planet mission, if the first mission you completed this game was a space mission, subtract one from the total cost of your opponent may spend on dilemmas for that mission attempt.',
      'hand',
      { kind: 'aboutToDrawDilemmas', mission: { type: 'p' }, where: (_event, { view }) => firstCompletedMissionType(view) === 's' },
      [changeSpend(-1)],
      { may: true, condition: mustCommandPersonnel(3, '[SF]') },
    ),
  ),
]);
