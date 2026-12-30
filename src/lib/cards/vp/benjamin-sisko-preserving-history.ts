import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';

export default defineCard('Benjamin Sisko Preserving History', [
  // A prevent of the table (#2864, part 1 of #2805), offered on a pending stop by a dilemma that requires a skill
  // (`dilemmaRequiresSkill` of the event) of at least one other unstopped personnel of a printed cost of 2 present with
  // him (`presentWithSource`). The use names up to three of those (`preventsUpTo`); the others of the action are still
  // stopped. The cost stops him (`stop` of `thisCard`), refused when he is stopped. "In the case of dilemmas,
  // "prevent" response actions can be taken before or after any action of the dilemma." (Glossary › actions ›
  // Response actions, p. 15)
  preventAboutTo(
    'When any number of your personnel who each have a cost of 2 present are about to be stopped by a dilemma that requires a skill, you may stop this personnel to prevent up to three of those personnel from being stopped.',
    'table',
    ['stop'],
    (event, { view, source }) =>
      event.dilemmaRequiresSkill === true &&
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && p.id !== source?.id && presentWithSource(view, source, p.id) && p.cost === 2;
      }),
    [{ kind: 'stop', of: { kind: 'thisCard' } }],
    { preventsUpTo: 3 },
  ),
]);
