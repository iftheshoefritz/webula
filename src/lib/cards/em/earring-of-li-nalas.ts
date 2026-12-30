import { downloadTakes } from '../../effectSteps';
import { ONCE_EACH_TURN } from '../../useLimit';
import { preventAboutTo, unstoppedPersonnel, presentWithEquipment } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';

export default defineCard('Earring of Li Nalas', [
  // A prevent of the table (#2868, part 5b-1 of #2764), the equipment's own, offered on a dilemma's pending stop of an
  // unstopped Bajoran Resistance personnel present with it (`presentWithEquipment`), for that one personnel
  // (`preventsOne`), once each turn. The cost destroys one card the player commands of two scopes (`or`): an event
  // with the keyword Assault, or an equipment with the keyword Hand Weapon in that personnel's own away team or crew
  // (`presentWithSubject`), "he or she is equipped with": "If a card is aboard a ship, it is present with any other
  // personnel and equipment aboard the same ship." (Other Important Rules › Present, p. 13) With neither it is not
  // offered: "If you meet all the requirements and pay all the costs for taking an action, you may take that action"
  // (Glossary › actions › Effects, p. 15).
  preventAboutTo(
    'When your Bajoran Resistance personnel present is about to be stopped by a dilemma, you may destroy your Assault event or your Hand Weapon he or she is equipped with to prevent that. You may do this only once each turn.',
    'table',
    ['stop'],
    (event, { view, source }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return (
          !!p &&
          presentWithEquipment(view, source, p.id) &&
          downloadTakes({ test: [{ types: ['personnel'], keywords: ['bajoran resistance'] }] }, p.row)
        );
      }),
    [
      {
        kind: 'destroy',
        of: {
          kind: 'commanded',
          test: [{ types: ['event'], keywords: ['assault'] }],
          or: [{ test: [{ types: ['equipment'], keywords: ['hand weapon'] }], presentWithSubject: true }],
          text: 'your Assault event or your Hand Weapon he or she is equipped with',
        },
      },
    ],
    { preventsOne: true, limit: ONCE_EACH_TURN },
  ),
]);
