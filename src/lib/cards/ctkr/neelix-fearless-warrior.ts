import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { hasAffiliation } from '../../modifiers/words';

export default defineCard('Neelix "Fearless Warrior"', [
  // A prevent of the table (#2864, part 1 of #2805), offered at a [DQ] mission (its quadrant, the mission of the
  // attempt, where the personnel are) on a pending stop by a dilemma that does not require a skill
  // (`dilemmaRequiresSkill` of the event) of at least one other unstopped [Kli] personnel present with him
  // (`presentWithSource`). "Any number … prevent that" is the stop of those personnel alone (`preventsEach`). The cost
  // stops him (`stop` of `thisCard`), so he is never one of those he prevents for. "In the case of dilemmas,
  // "prevent" response actions can be taken before or after any action of the dilemma." (Glossary › actions ›
  // Response actions, p. 15)
  preventAboutTo(
    'When any number of your [Kli] personnel present at a [DQ] mission are about to be stopped by a dilemma that does not require a skill, you may stop this personnel to prevent that.',
    'table',
    ['stop'],
    (event, { view, source }) =>
      view.missions[event.missionIndex]?.quadrant === 'd' &&
      event.dilemmaRequiresSkill === false &&
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && p.id !== source?.id && presentWithSource(view, source, p.id) && hasAffiliation(p, 'klingon');
      }),
    [{ kind: 'stop', of: { kind: 'thisCard' } }],
    { preventsEach: true },
  ),
]);
