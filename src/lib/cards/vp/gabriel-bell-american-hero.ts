import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';
import { PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard('Gabriel Bell American Hero', [
  // (#2974, 10c-1 of #2844) A prevent of his own (`self`) pending stop or kill by a dilemma, while he is unstopped:
  // "You cannot use the game text … of any of your personnel … that are stopped" (Glossary › stopped, p. 20). "Instead"
  // does not prevent in the rulebook's sense (Glossary › instead, p. 17), but as Delegated Assignment's row (`sw/delegated-assignment.ts`) it is
  // kept on a prevent, so that the Resolve skips him. The cost places him in the discard pile, a place and not a
  // discard (Glossary › play and place, p. 18), and the step makes each personnel the player commands of printed cost
  // exactly 2 +1 on `turnTimed`; he is no longer among them.
  preventAboutTo(
    "When this personnel is about to be stopped or killed by a dilemma, you may place him in his owner's discard pile instead to make each of your personnel who costs 2 attributes +1 until the end of the turn.",
    'table',
    ['stop', 'kill'],
    (_event, { view, source }) => !!unstoppedPersonnel(view, source?.id),
    [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'discardPile' } }],
    {
      self: true,
      steps: [
        {
          kind: 'modify',
          of: { kind: 'commandedPersonnel', test: [{ types: ['personnel'], cost: 2 }] },
          changes: PERSONNEL_PLUS(1),
          text: 'make each of your personnel who costs 2 attributes +1 until the end of the turn',
        },
      ],
    },
  ),
]);
