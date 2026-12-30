import { viewCardTitleOf } from '../../tableView';
import { preventAboutTo, unstoppedPersonnel, presentWithEquipment } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';

export default defineCard('Orb of Contemplation', [
  // A prevent of the table (#2847, part 5a-2 of #2764), its source an equipment, offered on a dilemma's pending stop
  // or kill of an unstopped personnel present with it (`presentWithEquipment`), for the one the use names
  // (`preventsOne`), when the discard pile holds a copy of him or her: "Two cards represent the same thing if they
  // have the same card title" (Other Important Rules › Uniqueness, p. 13). A card removed from the game is not in the
  // discard pile. The cost returns the equipment to the hand (`return` of `thisCard`). "In the case of dilemmas,
  // "prevent" response actions can be taken before or after any action of the dilemma." (Glossary › actions ›
  // Response actions, p. 15)
  preventAboutTo(
    "When your personnel present is about to be stopped or killed by a dilemma, if you have a copy of him or her in your discard pile, you may return this equipment to its owner's hand to prevent that.",
    'table',
    ['stop', 'kill'],
    (event, { view, source }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return (
          !!p &&
          presentWithEquipment(view, source, p.id) &&
          view.discard.some((d) => !d.removedFromGame && d.type === 'personnel' && viewCardTitleOf(d) === viewCardTitleOf(p))
        );
      }),
    [{ kind: 'return', of: { kind: 'thisCard' } }],
    { preventsOne: true },
  ),
]);
