import { preventAboutTo, unstoppedPersonnel, aboardSource } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';
import { hasWholeIcon } from '../../modifiers/words';

export default defineCard('U.S.S. Sao Paulo NCC-75633', [
  // A prevent of the table (#2850), the ship's own, offered on a dilemma's pending kill of an unstopped personnel with
  // the whole icon [DS9] in its crew (`aboardSource`), for that one personnel (`preventsOne`). It has no cost; the use
  // stops him in its place (`instead: 'stop'`): "Only the word "prevent" will prevent a dilemma effect from occurring
  // in the first place" (Glossary › instead, p. 17).
  preventAboutTo(
    'When your [DS9] personnel aboard this ship is about to be killed by a dilemma, you may stop that personnel instead.',
    'table',
    ['kill'],
    (event, { view, source }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && hasWholeIcon(p, '[ds9]') && aboardSource(view, source, p.id);
      }),
    [],
    { preventsOne: true, instead: 'stop' },
  ),
]);
