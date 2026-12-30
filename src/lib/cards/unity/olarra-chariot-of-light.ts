import { headquartersSlots } from '../../playPlaces/headquarters';
import { str } from '../../playPlaces/words';
import { defineCard } from '../model';

export default defineCard('Olarra Chariot of Light', [
  {
    clause: 'When you are about to play a Hologram at your headquarters mission, you may play him or her aboard this ship instead.',
    is: 'continuous',
    opens: { when: 'play.declared' },
    model: {
      concern: 'place',
      row: { aboard: (card, table) => /hologram/.test(str(card.species)) && headquartersSlots(table, card).length > 0 },
    },
  },
]);
