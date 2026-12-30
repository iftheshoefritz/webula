import { revealCards, download, shuffle } from '../../effectSteps';
import { defineCard } from '../model';
import { resolvedAs } from '../effectAbilities';
import { costRule } from '../costAbilities';
import { withRows, own } from '../../costModels/rows';

export default defineCard('Christening', [
  // "Reveal your hand. If you do not command a ship and you do not reveal a ship from hand, this event is
  // cost -3." A ship of any ship row is commanded; the played card is not in the hand it reveals.
  costRule(
    'If you do not command a ship and you do not reveal a ship from hand, this event is cost -3.',
    withRows(
      { title: 'Christening', family: 'ownCost' },
      own(({ play, facts }) =>
        (facts.ships ?? []).length === 0 && !facts.hand.some((c) => c.id !== play.id && c.type === 'ship')
          ? { cost: play.printed - 3, reason: 'no ship on the table or in hand' }
          : null,
      ),
    ),
  ),
  // "Reveal your hand. Download a ship. Destroy this event." (#2530) The clause is the whole text: its cost sentence
  // sits between the reveal and the download. The reveal shows the hand to all players; the event itself resolves,
  // so it is not in the hand. The download goes to the hand and shuffles the rest of the deck (Play and Draw Cards ›
  // Download, p. 9). The resolve sends the event to the discard pile.
  resolvedAs(
    'Reveal your hand. If you do not command a ship and you do not reveal a ship from hand, this event is cost -3. Download a ship. Destroy this event.',
    [revealCards({ kind: 'hand' }), download(1, 'a ship', [{ types: ['ship'] }]), shuffle()],
  ),
]);
