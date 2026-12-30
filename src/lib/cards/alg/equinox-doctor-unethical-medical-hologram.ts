import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { hasWholeIcon, hasSkill } from '../../modifiers/words';

export default defineCard('Equinox Doctor Unethical Medical Hologram', [
  // (#2957) A prevent of the table, offered on a dilemma's pending take of command (Space Seed's) of a [Voy] Treachery
  // personnel present with him (`presentWithSource`), himself too, for one of them (`preventsOne`): "your … personnel
  // … that". The 5 points are the cost, what comes before "to" (Glossary › actions, p. 15). The bot's dilemmas are
  // the only cards on the solo table that take command, so the clause is reached there.
  preventAboutTo(
    'When you are about to lose command of your [Voy] Treachery personnel present, you may lose 5 points to prevent that.',
    'table',
    ['takeCommand'],
    (event, { view, source }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && presentWithSource(view, source, p.id) && hasWholeIcon(p, '[voy]') && hasSkill(p, 'treachery');
      }),
    [{ kind: 'score', points: -5 }],
    { preventsOne: true },
  ),
]);
