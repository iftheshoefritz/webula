import { rowAt, attributes } from '../../modifiers/builders';
import { isPersonnel, hereAt } from '../../modifiers/words';
import type { ViewMission } from '../../tableView';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

// Its current points (#2926), the view's, which the missions' `points` rows change.
const points = (mission: ViewMission | undefined) => mission?.points ?? 0;

export default defineCard('U.S.S. Enterprise-J', [
  modifier(
    'Plays on your mission. While this mission is worth 40 or more points, each of your personnel at this mission is attributes +1.',
    WHILE,
    rowAt(
      'missionCard',
      'any',
      attributes(({ view, slot, target }) => (isPersonnel(target) && points(slot) >= 40 && hereAt(view, slot!.index, target) ? 1 : 0)),
    ),
  ),
]);
