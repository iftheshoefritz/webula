// The card definitions of HT, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { playDownload, titled } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';
import { missionAbility } from './missionAbilities';
import { ALWAYS } from './modifierAbilities';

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
];
