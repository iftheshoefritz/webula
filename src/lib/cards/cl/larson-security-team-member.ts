import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { stopThis } from '../../effectSteps';
import { hasWholeIcon } from '../../modifiers/words';
import { unstoppedPersonnel, inOneGroup } from '../../triggers/titles/aboutTo';
import { personnel } from '../../tableView';
import { defineCard } from '../model';

export default defineCard('Larson Security Team Member', [
  // (#2784, part 5c of #2764) After any stop, by a dilemma or not, of one of the player's [Voy] personnel other than
  // Larson, who was in his away team or crew when the stop came (`inOneGroup`, Other Important Rules › Present, p. 13).
  // Mandatory, with no "may". Larson must be unstopped: "You cannot use the game text … of any of your personnel …
  // that are stopped" (Glossary › stopped, p. 20). So the stop of 5.c, which stops the whole group in one event with
  // him in it, gives no offer.
  triggered(
    { when: 'stopped' },
    triggerRow(
      'When your [Voy] personnel present is stopped, stop this personnel.',
      'table',
      {
        kind: 'stopped',
        where: (event, { view, source }) =>
          !!unstoppedPersonnel(view, source?.id) &&
          event.cards.some((c) => {
            const p = personnel(view, { unstopped: false }).find((q) => q.id === c.id);
            return !!p && p.id !== source?.id && hasWholeIcon(p, '[voy]') && inOneGroup(view, source?.id, p.id);
          }),
      },
      [stopThis()],
    ),
  ),
]);
