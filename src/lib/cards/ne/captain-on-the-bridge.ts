import { defineCard } from '../model';
import { rowCardTitleOf, cardTitleOf } from '../../cardTitle';
import { isPersonnel as isPersonnelPlay } from '../../playPlaces/words';
import { costAction } from '../costAbilities';
import { withRows, inCore } from '../../costModels/rows';
import { isCommanderOf } from '../../commander';
import { shipOf } from '../../costModels/titles/ownCostPlace';

export default defineCard('Captain on the Bridge', [
  // "Plays in your core. You may play a Commander that corresponds with your ship aboard that ship. When
  // you do, he or she is cost -1." A "Commander: <ship>." keyword names the ship.
  // The place (#2481): while it is in the core, a personnel whose Commander keyword names a ship on one of the
  // player's ship rows may be played into that ship's crew, wherever the ship is. "The Commander keyword [establishes]
  // a corresponding relationship between the personnel and ship … the game text of other cards may allow you to take
  // advantage of it." (Glossary › Commander, p. 17)
  {
    clause: 'You may play a Commander that corresponds with your ship aboard that ship.',
    is: 'continuous',
    opens: { when: 'play.declared' },
    model: {
      concern: 'place',
      row: {
        grants: (card, table, add) => {
          if (!isPersonnelPlay(card)) return;
          for (const ship of table.slots.flatMap((s) => s.ships))
            if (isCommanderOf(String(card.keywords ?? ''), rowCardTitleOf(ship.card))) add.crew(ship.id);
        },
      },
    },
  },
  // Its family stays `ownCost`, as before its row: it is a card of the core that prices another card's play.
  costAction(
    'When you do, he or she is cost -1.',
    withRows(
      { title: 'Captain on the Bridge', family: 'ownCost' },
      inCore(({ play, facts }) => {
        const ship = play.type === 'personnel' ? shipOf(play, facts) : undefined;
        return ship && isCommanderOf((play.keywords ?? []).join('. '), ship.cardTitle ?? cardTitleOf(ship.title))
          ? { cost: play.printed - 1, reason: `commands ${ship.title}` }
          : null;
      }),
    ),
  ),
]);
