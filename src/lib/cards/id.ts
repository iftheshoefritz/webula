// The card definitions of ID, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, otherCommanded, rowAt, when } from '../modifiers/builders';
import { hasAffiliation } from '../modifiers/words';
import { changeDraw, changeSpend } from '../effectSteps';
import { ATTEMPT_BEGINS, missionAbility } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { modifier, WHILE } from './modifierAbilities';

export const ID: CardDefinition[] = [
  defineCard('Doran', [
    // Doran counts the other [Car] personnel: his printed affiliation is not Cardassian, so two Dorans do not
    // satisfy each other. The skill and the icon are not modelled here.
    modifier(
      'While you command three [Car] personnel, this personnel is attributes +1, gains Archaeology, and becomes [Car].',
      WHILE,
      rowAt('self', 'self', attributes(when((c) => otherCommanded(c, (p) => hasAffiliation(p, 'cardassian')) >= 3, 1))),
    ),
  ]),
  defineCard('Alpha 5 Approach Transport Crash Survivor', [
    // Only the player's own attempts: the table has no opponent's attempt. In a bot game the change is to the
    // bot's numbers; the bot always takes it.
    missionAbility(
      'Alpha 5 Approach',
      "When a player's personnel begin a mission attempt with five or less personnel, the player to the left of that player may draw six extra dilemmas and spend six extra on dilemmas.",
      ATTEMPT_BEGINS,
      {
        trigger: 'onAttemptStart',
        condition: { kind: 'attempting', query: { max: 5 } },
        change: { steps: [changeDraw(6), changeSpend(6)] },
        anywhere: true,
      },
    ),
  ]),
];
