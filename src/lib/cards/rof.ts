// The card definitions of RoF, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, hasTrait, rowAt, when } from '../modifiers/builders';
import { isPersonnel } from '../modifiers/words';
import { flipThisMission } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { allConditions, commandsNone, thisMissionShowsBack } from '../tableView';
import { triggered } from './actionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, selfGain } from './modifierAbilities';
import { printedHeadquartersRule } from './placeAbilities';
import { SKILL_INDEX } from '../dilemmaBot/requirements';

export const RoF: CardDefinition[] = [
  defineCard("Chief O'Brien", [
    modifier(
      'Each of your Assassins present is attributes +1.',
      ALWAYS,
      rowAt('group', 'group', attributes(when(({ target }) => isPersonnel(target) && hasTrait(target, 'assassin'), 1))),
    ),
  ]),
  // The back's clause (#2189), mandatory, offered while the back shows. The front's "While you command a Maneuver
  // event, flip this mission." is a standing rule, not modelled: the player flips the mission by hand.
  defineCard('Neutral Sector Support Gorkon Initiative', [
    triggered(
      { turn: 'end' },
      triggerRow(
        'At the end of your turn, if you do not command a Maneuver event, flip this mission.',
        'mission',
        { kind: 'turnEnding' },
        [flipThisMission()],
        {
          condition: allConditions(
            thisMissionShowsBack(),
            commandsNone({ of: 'events', keyword: 'maneuver' }, { text: 'you do not command a Maneuver event' }),
          ),
        },
      ),
    ),
  ]),
  defineCard('Orias III Hidden Base', [
    printedHeadquartersRule(
      "You may play [Car] Intelligence personnel, [Rom] Intelligence personnel, D'deridex-class ships, Keldon-class ships, and equipment at this mission.",
    ),
  ]),
  defineCard('Riley Shepard Smug Saboteur', [
    selfGain('While this personnel is present with a Treachery Admiral, he and each Cadet present gains Intelligence and Treachery.', {
      span: 'attemptingMission',
      skills: ['Intelligence', 'Treachery'],
      partner: { anyOf: [{ traits: ['admiral'], skills: [SKILL_INDEX.treachery] }], count: 1 },
    }),
  ]),
];
