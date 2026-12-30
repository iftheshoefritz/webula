import { usedInAttempt } from '../actionAbilities';
import { rowAt } from '../../modifiers/builders';
import { crewPersonnel, hasAffiliation, hasSkill } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('U.S.S. Pasteur Medical Ship', [
  modifier(
    'While your [Fed] Medical personnel is aboard this ship, it is Range +5.',
    WHILE,
    rowAt('self', 'self', {
      range: ({ source }) => (crewPersonnel(source).some((p) => hasAffiliation(p, 'federation') && hasSkill(p, 'medical')) ? 5 : 0),
    }),
  ),
  // (#3019, 13b-2 of #2758) An ability of the attempting ship for the whole attempt, one offer per unstopped [Fut]
  // personnel of its crew: a ship attempts only a space mission (Execute Orders › Attempt a Mission, p. 11), so the
  // text's "space mission" needs no test. The destroyed event is the cost, what comes before "to" (Glossary › actions, p.
  // 15), and the skill is the player's pick of those the attempted mission's requirements name.
  usedInAttempt({
    text: 'While your [Fut] personnel aboard is attempting a space mission, you may destroy your Decay event to make that personnel gain a skill required by that mission until the end of this turn.',
    label: 'Gain a skill of the mission',
    source: 'group',
    who: [{ types: ['personnel'], icons: ['[fut]'] }],
    cost: [{ kind: 'destroy', of: { kind: 'commanded', test: [{ types: ['event'], keywords: ['decay'] }], text: 'your Decay event' } }],
    steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skillRequiredByAttemptedMission' }, until: 'turn' }],
  }),
]);
