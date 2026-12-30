import { download, shuffle } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';
import { presentWithEquipment } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';

export default defineCard('Orb of the Emissary', [
  // (#2976) A "While … facing a dilemma" row of the equipment (`table`, in an away team or a crew), offered at the
  // moments of the facing while one of the unstopped personnel facing the dilemma is present with it: "If a card is on
  // a planet, it is present with any other personnel and equipment on the same planet. If a card is aboard a ship, it
  // is present with any other personnel and equipment aboard the same ship." (Other Important Rules › Present, p. 13)
  // The download takes a card with the keyword Prophet into the hand and shuffles the deck, once each turn. The SS
  // printing shares the title, and the row.
  triggered(
    { while: 'personnelFacing', during: 'facingDilemma' },
    triggerRow(
      'While your personnel present is facing a dilemma, you may download a Prophet card. You may do this only once each turn.',
      'table',
      {
        kind: 'facingDilemma',
        where: (event, { view, source }) => event.personnel.some((c) => presentWithEquipment(view, source, c.id)),
      },
      [download(1, 'a Prophet card', [{ keywords: ['prophet'] }]), shuffle()],
      { may: true, limit: ONCE_EACH_TURN },
    ),
  ),
]);
