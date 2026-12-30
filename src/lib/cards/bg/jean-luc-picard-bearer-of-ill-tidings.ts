import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { shuffleAndReplaceStack } from '../../effectSteps';
import { presentWithSource } from '../../triggers/titles/aboutTo';
import { personnel } from '../../tableView';
import { hasKeyword } from '../../modifiers/words';
import { defineCard } from '../model';

export default defineCard('Jean-Luc Picard Bearer of Ill Tidings', [
  // Step 3.b of a bot attempt (#2186): "your Dissident present" is another of the attempting personnel, with the
  // keyword Dissident, present with him; he is a Dissident himself. The page rolls the shuffle. The new top card is a
  // new dilemma at 3.b, so its rows are offered again (the owner's answer on #2186).
  triggered(
    { when: 'dilemma.aboutToReveal' },
    triggerRow(
      "When a dilemma is about to be revealed, if this personnel and your Dissident present are attempting a mission, you may lose 5 points to make that dilemma's owner shuffle and replace the dilemma stack.",
      'self',
      {
        kind: 'aboutToRevealDilemma',
        self: true,
        where: (event, { view, source }) =>
          event.personnel.some(
            (p) =>
              p.id !== source?.id &&
              presentWithSource(view, source, p.id) &&
              personnel(view, { unstopped: true }).some((c) => c.id === p.id && hasKeyword(c, 'dissident')),
          ),
      },
      [shuffleAndReplaceStack()],
      { may: true, useCost: [{ kind: 'score', points: -5 }] },
    ),
  ),
]);
