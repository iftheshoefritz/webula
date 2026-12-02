// The card definitions of US, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { toPlay } from '../modifiers/builders';
import { commandsNone } from '../tableView';
import { changeDraw, changeSpend, draw } from '../effectSteps';
import { ATTEMPT_BEGINS, missionAbility, WHILE_COST } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { modifier, PLAYED } from './modifierAbilities';
import { whenPlayed } from './effectAbilities';
import { costAction, costRule } from './costAbilities';
import { khan, khanAtCetiAlphaV } from '../costModels/titles/namedGroup';
import { withRows } from '../costModels/rows';

export const US: CardDefinition[] = [
  defineCard('To Rule in Hell', [
    modifier(
      'To play this event, you cannot command a headquarters mission.',
      PLAYED,
      toPlay(commandsNone({ of: 'missions', headquarters: true } as const, { text: 'you cannot command a headquarters mission' }))
    ),
  ]),
  defineCard('Rigel X Locate Mysterious Contact', [
    missionAbility(
      'Rigel X',
      'When six or more personnel begin a mission attempt here, you may draw two cards. If you do, your opponent may draw one extra dilemma and spend one extra in total cost on dilemmas.',
      ATTEMPT_BEGINS,
      { trigger: 'onAttemptStart', condition: { kind: 'attempting', query: { min: 6 } }, change: { steps: [draw(2), changeDraw(1), changeSpend(1)], offer: { key: 'rigel-x', label: 'Draw 2 cards' } } }
    ),
  ]),
  defineCard('Sobi Felicium Dealer', [
    // "… You may take one card into hand for each different Commodity in your core, then place the remaining cards …"
    whenPlayed(
      'When you play this personnel, you may examine the top four cards of your deck. You may take one card into hand for each different Commodity in your core, then place the remaining cards on the bottom of your deck in any order.',
      {
        steps: [{ kind: 'examine', count: 4, take: { kind: 'differentCoreKeyword', keyword: 'commodity' }, mustTake: false, rest: 'bottomOrdered', may: true }],
        text: 'You may examine the top four cards of your deck. You may take one card into hand for each different Commodity in your core, then place the remaining cards on the bottom of your deck in any order.',
      }
    ),
  ]),
  defineCard('Kati', [
    costAction(
      'When you play this personnel, if you command {Khan Noonien Singh}, she is cost -2.',
      withRows({ title: 'Kati', family: 'ownCost' }, khan)
    ),
  ]),
  defineCard('McPherson', [
    costAction(
      'When you play this personnel, if you command {Khan Noonien Singh}, he is cost -2.',
      withRows({ title: 'McPherson', family: 'ownCost' }, khan)
    ),
  ]),
  defineCard('Otto', [
    costAction(
      'When you play this personnel, if you command {Khan Noonien Singh}, he is cost -2.',
      withRows({ title: 'Otto', family: 'ownCost' }, khan)
    ),
  ]),
  defineCard('Marla McGivers Superior Woman', [
    costRule(
      'While you command {Khan Noonien Singh}, you may play this personnel at cost -1 to {Ceti Alpha V}.',
      withRows({ title: 'Marla McGivers Superior Woman', label: 'Marla McGivers', family: 'ownCost' }, khanAtCetiAlphaV((printed) => printed - 1)),
      WHILE_COST
    ),
  ]),
];
