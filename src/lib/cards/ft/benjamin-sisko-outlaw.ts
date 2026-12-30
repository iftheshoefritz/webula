import { rowAt, when } from '../../modifiers/builders';
import { isPersonnel, hasSkill } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';
import { ordered } from '../effectAbilities';

export default defineCard('Benjamin Sisko Outlaw', [
  // (#3054) The choice is a skill kept on Sisko (`named`, while he stays in play) until the order is executed again,
  // which replaces it. The gained text is a row of his group: each personnel present with the chosen skill, he too when
  // he has it ("If a card is aboard a ship, it is present with any other personnel and equipment aboard that ship",
  // Other Important Rules › Present, p. 13). The skill is read from the printed card, as the other rows of a group read it.
  ordered({
    text: 'Choose one for this personnel to gain: "Honor personnel present are Cunning +1"; or "Treachery personnel present are Cunning +1". This effect lasts until this order is executed again.',
    cost: [],
    steps: [
      {
        kind: 'chooseValue',
        of: {
          kind: 'skill',
          exclude: [],
          among: [
            { skill: 'Honor', text: 'Honor personnel present are Cunning +1' },
            { skill: 'Treachery', text: 'Treachery personnel present are Cunning +1' },
          ],
          inPlay: true,
        },
      },
    ],
  }),
  modifier(
    'This effect lasts until this order is executed again.',
    ALWAYS,
    rowAt('group', 'group', {
      cunning: when(({ source, target }) => isPersonnel(target) && !!source.named && hasSkill(target, source.named.toLowerCase()), 1),
    }),
  ),
]);
