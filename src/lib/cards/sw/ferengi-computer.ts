import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel, presentWithEquipment } from '../../triggers/titles/aboutTo';

export default defineCard('Ferengi Computer', [
  // A prevent of the table (#2868, part 5b-1 of #2764), the equipment's own, offered on a dilemma's pending stop of an
  // unstopped [Fer] personnel present with it (`presentWithEquipment`), for that one personnel (`preventsOne`). "If a
  // card is aboard a ship, it is present with any other personnel and equipment aboard the same ship." (Other Important
  // Rules › Present, p. 13) The cost places the equipment beneath the player's mission of the card title Ferenginar,
  // any subtitle, as Rule of Acquisition #239 reads it; with no such mission it is not offered: "If you meet all the
  // requirements and pay all the costs for taking an action, you may take that action" (Glossary › actions › Effects,
  // p. 15).
  preventAboutTo(
    'When a [Fer] personnel present is about to be stopped by a dilemma, you may place this equipment beneath your {Ferenginar} to prevent that.',
    'table',
    ['stop'],
    (event, { view, source }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && presentWithEquipment(view, source, p.id) && hasAffiliation(p, 'ferengi');
      }),
    [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'beneathMission', title: 'Ferenginar' } }],
    { preventsOne: true },
  ),
]);
