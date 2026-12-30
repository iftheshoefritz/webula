import { PERSONNEL_PLUS } from '../actionAbilities';
import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';

export default defineCard('Burrows Diagnostic Tech', [
  // A prevent of the table (#2970, 10a-3 of #2842), offered on a dilemma's pending stop of another unstopped [SF]
  // personnel present with him (`presentWithSource`), for the one the use names (`preventsOne`), as Williams' is. Not his
  // own stop: the cost kills him, so it leaves nothing to prevent and nobody to change. The step makes that personnel
  // attributes +3 on `turnTimed`, as Delegated Assignment's does, which the next turn clears.
  preventAboutTo(
    'When your [SF] personnel present is about to be stopped by a dilemma, you may kill this personnel to prevent that and make that personnel attributes +3 until the end of this turn.',
    'table',
    ['stop'],
    (event, { view, source }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && p.id !== source?.id && presentWithSource(view, source, p.id) && hasAffiliation(p, 'starfleet');
      }),
    [{ kind: 'kill', of: { kind: 'thisCard' } }],
    {
      preventsOne: true,
      steps: [
        {
          kind: 'modify',
          of: { kind: 'eventSubject' },
          changes: PERSONNEL_PLUS(3),
          text: 'make that personnel attributes +3 until the end of this turn',
        },
      ],
    },
  ),
]);
