import { rowAt, attributes, when } from '../../modifiers/builders';
import { isPersonnel, hasIcon } from '../../modifiers/words';
import { missions as viewMissions } from '../../tableView';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';
import { completedMissionModel } from '../../costModels/titles/completedMission';
import { costAction } from '../costAbilities';

// Its current points (#2926), the view's, which the missions' `points` rows change.
const points = (mission: { points: number }) => mission.points;

export default defineCard('Nador Curious Commander', [
  // Nador, an [AU] personnel, is +1 himself.
  modifier(
    'While you have completed a mission worth 40 or more points, each [AU] personnel present is attributes +1.',
    WHILE,
    rowAt(
      'group',
      'group',
      attributes(
        when(
          ({ view, target }) =>
            isPersonnel(target) && hasIcon(target, 'au') && viewMissions(view, { completed: true }).some((m) => points(m) >= 40),
          1,
        ),
      ),
    ),
  ),
  costAction(
    'When you play this personnel, if you have completed a mission requiring Officer or Treachery, he is cost -4.',
    completedMissionModel('Nador Curious Commander', 'Nador', 'Officer', 'Treachery'),
  ),
]);
