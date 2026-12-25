// The card definitions of HT, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { playDownload, titled } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';
import { missionAbility } from './missionAbilities';
import { ALWAYS } from './modifierAbilities';
import { triggered } from './actionAbilities';
import { triggerRow } from '../triggers/model';
import { skillsRequiredBy } from '../tableView';

export const HT: CardDefinition[] = [
  defineCard('Ah-Kel', [
    whenPlayed('When you play this personnel, you may download {Smuggling Run}.', playDownload('Smuggling Run', titled('Smuggling Run'))),
  ]),
  defineCard('Iota Geminorum IV Relocate Polygeminus Grex', [
    // (#2862) While the player commands this mission, no prevent response of the player's is offered to an Infestation,
    // revealed at any mission, nor to an action of it: ""Prevent" response actions can be taken before or after any action
    // of the dilemma." (Glossary › actions › Response actions, p. 15). Its "Any affiliation may attempt this mission." is
    // no ability.
    missionAbility('Iota Geminorum IV', '{Infestation} cannot be prevented.', ALWAYS, {
      trigger: 'onDilemmaReveal',
      reveal: { kind: 'noPrevent', dilemma: { title: 'Infestation' } },
    }),
  ]),
  defineCard('Brathaw First Mate', [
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
  ]),
];
