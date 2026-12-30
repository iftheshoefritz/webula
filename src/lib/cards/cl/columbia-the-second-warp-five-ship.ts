import { usedInAttempt } from '../actionAbilities';
import { rowAt, shipAttributes } from '../../modifiers/builders';
import { firstCompletedMissionType } from '../../tableView';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Columbia The Second Warp Five Ship', [
  modifier(
    'While the first mission you completed this game was a space mission, this ship is attributes +1.',
    WHILE,
    rowAt(
      'self',
      'self',
      shipAttributes(({ view }) => (firstCompletedMissionType(view) === 's' ? 1 : 0)),
    ),
  ),
  // A ship's ability (#2788, source `group`): offered while Columbia is the attempting ship, one offer per unstopped
  // personnel of its crew. A personnel of the ship in an away team on a planet is not "aboard this ship".
  usedInAttempt({
    text: 'While a personnel aboard this ship is facing a dilemma, you may discard a card from hand to have that personnel gain Astrometrics or Science until the end of the mission attempt.',
    label: 'Gain Astrometrics or Science',
    window: 'facingDilemma',
    source: 'group',
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    steps: [
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: {
          kind: 'oneOf',
          of: [
            { kind: 'namedSkill', skill: 'Astrometrics' },
            { kind: 'namedSkill', skill: 'Science' },
          ],
        },
        until: 'attempt',
      },
    ],
  }),
]);
