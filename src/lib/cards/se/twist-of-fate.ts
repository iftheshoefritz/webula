import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel, presentWithPersonnel } from '../../triggers/titles/aboutTo';

export default defineCard('Twist of Fate', [
  // An interrupt (#2617, part 12b of #2361), offered from the hand on a dilemma's pending kill of an unstopped [Rom]
  // personnel with another unstopped personnel in his away team or crew. The only "about to be killed" the table
  // emits is a dilemma's pending kill (`aboutToEventOf`): on the solo table nothing else kills the player's personnel
  // through a pending action, so the row listens to that one only.
  // It has no cost. The use prevents that one personnel's kill (`preventsOne`) and kills another personnel present with
  // him at random in its place (`instead: 'killRandomPresent'`), the card's kill and not the dilemma's, rolled on the
  // page (`withShuffleOrders`). "Only the word "prevent" will prevent a
  // dilemma effect from occurring in the first place" (Glossary › instead, p. 17).
  // "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. … All
  // interrupt response actions are optional." (Glossary › actions › Response actions, p. 15)
  preventAboutTo(
    'When your [Rom] personnel is about to be killed, randomly select another of your personnel present to be killed instead.',
    'hand',
    ['kill'],
    (event, { view }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && hasAffiliation(p, 'romulan') && presentWithPersonnel(view, p.id, () => true);
      }),
    [],
    { preventsOne: true, instead: 'killRandomPresent' },
  ),
]);
