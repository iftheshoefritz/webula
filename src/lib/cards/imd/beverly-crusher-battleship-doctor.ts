import { hasWholeIcon } from '../../modifiers/words';
import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { commands } from '../../tableView';
import { costAction } from '../costAbilities';
import { withRows, ownWhen } from '../../costModels/rows';

export default defineCard('Beverly Crusher Battleship Doctor', [
  costAction(
    'When you play this personnel, if you command an [AU][TNG] Officer personnel, she is cost -1.',
    withRows(
      { title: 'Beverly Crusher Battleship Doctor', label: 'Beverly Crusher', family: 'ownCost' },
      ownWhen(
        commands(
          commandedPersonnel({ skill: 'officer', where: (p) => p.icons.includes('[au]') && p.icons.includes('[tng]') }),
          'an [AU][TNG] Officer personnel',
        ),
        1,
      ),
    ),
  ),
  // A prevent of the table (#2850), offered on a dilemma's pending kill of an unstopped personnel with the whole icon
  // [TNG] and a printed cost of 4 or more, present with her (`presentWithSource`), for that one personnel
  // (`preventsOne`). The cost discards any card of the hand, and the use stops him in its place (`instead: 'stop'`):
  // "Only the word "prevent" will prevent a dilemma effect from occurring in the first place" (Glossary › instead,
  // p. 17). "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the
  // dilemma." (Glossary › actions › Response actions, p. 15)
  preventAboutTo(
    'When your [TNG] personnel present who has a cost of 4 or more is about to be killed by a dilemma, you may discard a card from hand to stop that personnel instead.',
    'table',
    ['kill'],
    (event, { view, source }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && hasWholeIcon(p, '[tng]') && p.cost >= 4 && presentWithSource(view, source, p.id);
      }),
    [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    { preventsOne: true, instead: 'stop' },
  ),
]);
