import { defineCard } from '../model';
import { download, shuffle } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { tableCondition } from '../../playModels/rows';
import { commands } from '../../tableView';

export default defineCard('Tuvok Coldly Logical Soldier', [
  // (#2958, batch 8b-1 of #2767) A row of the draw deck (`drawDeck`): "(This ability may be used while this personnel
  // is in your deck.)". It hears every download, an effect's or a trigger's, and the turn's downloads come from the
  // log (`thisTurn.downloaded`), the one that fired it among them, so a download of a Tuvok, his own too, ends it for
  // the turn. The download takes a copy of this card into the hand and shuffles: "look through your deck for the
  // specified card, … place it in your hand, and shuffle the remaining cards in your deck" (Play and Draw Cards ›
  // Important Game Terms, p. 9).
  triggered(
    { when: 'cards.downloaded' },
    triggerRow(
      'When you download a card, if you command an [AU] personnel and you have not downloaded a card titled Tuvok this turn, you may also download this personnel. (This ability may be used while this personnel is in your deck.)',
      'drawDeck',
      { kind: 'downloaded', where: (_event, { view }) => !(view.thisTurn?.downloaded ?? []).includes('tuvok') },
      [download(1, 'this personnel', [{ names: ['tuvok coldly logical soldier'] }]), shuffle()],
      {
        may: true,
        condition: tableCondition(commands({ of: 'personnel', unstopped: true, icon: '[au]' }, 'an [AU] personnel')),
      },
    ),
  ),
]);
