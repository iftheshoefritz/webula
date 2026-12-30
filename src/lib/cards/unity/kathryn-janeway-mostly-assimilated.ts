import { defineCard } from '../model';
import { borgSkillLoss } from '../modifierAbilities';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { nextAbilityHolds } from './shared';

export default defineCard('Kathryn Janeway Mostly Assimilated', [
  borgSkillLoss('While you command a [Bor] non-Dissident personnel, this personnel loses all of her skills and her next ability.', true),
  // Her next ability (#2949), lost as Eight of Eleven's is (`nextAbilityHolds`). Step 1.b of the attempt, "your
  // personnel begin a mission attempt" (Glossary › attempting missions, p. 16): offered while she is among the
  // attempting personnel at a [DQ] mission. The discard is the cost, what comes before "to" (Glossary › actions,
  // p. 15); the skill is the player's pick of any, until the end of the attempt (`Attempt.timed`).
  triggered(
    { when: 'attempt.begins' },
    triggerRow(
      'When this personnel begins a mission attempt at a [DQ] mission, you may discard a card from hand to make her gain a skill of your choice until the end of the mission attempt.',
      'table',
      {
        kind: 'attemptStarted',
        where: (event, { view, source }) =>
          !!source && event.personnel.includes(source.id) && view.missions[event.missionIndex]?.quadrant === 'd' && nextAbilityHolds(view),
      },
      [
        {
          kind: 'modify',
          of: { kind: 'thisCard' },
          changes: {},
          gainsSkillOf: { kind: 'anySkill' },
          until: 'attempt',
          text: 'gain a skill of your choice until the end of the mission attempt',
        },
      ],
      { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }] },
    ),
  ),
]);
