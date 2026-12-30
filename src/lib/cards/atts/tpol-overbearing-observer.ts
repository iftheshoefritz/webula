import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { hasAffiliation } from '../../modifiers/words';

export default defineCard("T'Pol Overbearing Observer", [
  // A prevent of the table (#2846, part 5a-1 of #2764), offered on a dilemma's pending stop of an unstopped [SF]
  // personnel present with her (`presentWithSource`), for the one the use names (`preventsOne`). "This mission" is
  // the mission of the attempt, where she is: an [SF] mission (its affiliation icons), with a dilemma beneath it of
  // the printed cost of the dilemma that acts (`dilemmaCost` of the event). The cost discards a card of the hand. "In
  // the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma."
  // (Glossary › actions › Response actions, p. 15)
  preventAboutTo(
    'When your [SF] personnel present is about to be stopped by a dilemma at a [SF] mission, if a dilemma beneath this mission has the same cost as that dilemma, you may discard a card from hand to prevent that.',
    'table',
    ['stop'],
    (event, { view, source }) => {
      const mission = view.missions[event.missionIndex];
      return (
        !!mission?.icons.includes('[sf]') &&
        mission.underMission.some((d) => d.type === 'dilemma' && d.cost === event.dilemmaCost) &&
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && presentWithSource(view, source, p.id) && hasAffiliation(p, 'starfleet');
        })
      );
    },
    [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    { preventsOne: true },
  ),
]);
