import { rowAt, attributes } from '../../modifiers/builders';
import { isPersonnel, hereAt } from '../../modifiers/words';
import { missionAttributes } from '../missionAbilities';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

export default defineCard('Orlitus Cluster Astronomical Survey', [
  // "Here" reads as "at this mission": the away team and the crews of the ships here. A personnel with no cost gets
  // none.
  modifier(
    'Each of your personnel here with a cost of 1 or less is attributes +1.',
    ALWAYS,
    rowAt(
      'mission',
      'any',
      attributes(({ view, slot, target }) => {
        const cost = String(target.row?.cost ?? '').trim();
        return isPersonnel(target) && cost !== '' && Number(cost) <= 1 && hereAt(view, slot!.index, target) ? 1 : 0;
      }),
    ),
  ),
  missionAttributes('Orlitus Cluster', 'Each of your personnel here with a cost of 1 or less is attributes +1.'),
]);
