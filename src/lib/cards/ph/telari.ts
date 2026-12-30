import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { ONCE_EACH_TURN } from '../../useLimit';
import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';

export default defineCard('Telari', [
  // A prevent of the table (#2869, part 5b-2 of #2764), offered on a dilemma's pending stop of an unstopped [Vid]
  // personnel present with him, himself among them (`presentWithSource`), for the one the use names (`preventsOne`); once
  // each turn (`ONCE_EACH_TURN`). It has no cost: "If you do" is the effect after the prevent, a step that loses 5
  // points for each completed mission of the player's (`perCompletedMission`), none with no mission completed. "You
  // cannot use the game text … of any of your personnel … that are stopped." (Glossary › stopped, p. 20) "In the case
  // of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma." (Glossary ›
  // actions › Response actions, p. 15)
  preventAboutTo(
    'When your [Vid] personnel present is about to be stopped by a dilemma, you may prevent that. If you do, lose 5 points for each completed mission you command. You may do this only once each turn.',
    'table',
    ['stop'],
    (event, { view, source }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && presentWithSource(view, source, p.id) && hasAffiliation(p, 'vidiian');
      }),
    [],
    { preventsOne: true, limit: ONCE_EACH_TURN, steps: [{ kind: 'score', points: -5, perCompletedMission: true }] },
  ),
]);
