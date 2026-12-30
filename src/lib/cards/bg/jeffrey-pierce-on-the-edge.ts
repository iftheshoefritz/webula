import { defineCard } from '../model';
import { boughtByCost } from '../effectAbilities';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Jeffrey Pierce On The Edge', [
  costAction('You may play this personnel at cost +1 to choose a [SF] personnel present.', mayCostModel(1, 'Choose a [SF] personnel')),
  // (#3090) He is present with himself, and the text has no "another", so he may be the one. Not by dilemmas alone: no
  // effect, no end of a combat and no failed attempt stops that personnel, and no cost that stops it can be paid with it.
  boughtByCost('That personnel cannot be stopped until the end of this turn.', {
    steps: [
      {
        kind: 'forbid',
        verb: 'stop',
        of: { kind: 'pickedPersonnel', present: true, test: [{ affiliations: ['starfleet'] }], text: 'a [SF] personnel present' },
        by: 'anything',
        until: 'turn',
      },
    ],
    text: 'Choose a [SF] personnel present. That personnel cannot be stopped until the end of this turn.',
  }),
]);
