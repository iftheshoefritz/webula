import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { skillsRequiredBy } from '../../tableView';

export default defineCard('Brathaw First Mate', [
  // (#3073) A "may" row of the personnel on the table at the start of the player's turn. The discard is the use's cost;
  // the skill, the player's pick, is one the requirements of the mission he is at name, either side of an "or", and he
  // gains it, one level more of a skill he has, until the turn ends. "This mission" is his, in the away team or aboard a
  // ship there. A headquarters requires no skill, so the row is not offered there.
  triggered(
    { turn: 'start' },
    triggerRow(
      'At the start of your turn, you may discard a card from hand to make this personnel gain a skill required by this mission until the end of this turn.',
      'table',
      { kind: 'turnStarted', where: (_event, { sourceSlot }) => skillsRequiredBy(sourceSlot).length > 0 },
      [
        {
          kind: 'modify',
          of: { kind: 'thisCard' },
          changes: {},
          gainsSkillOf: { kind: 'itsMission' },
          text: 'gain a skill required by this mission until the end of this turn',
        },
      ],
      { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }] },
    ),
  ),
]);
