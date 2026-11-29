// The card definitions of FT, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt } from '../modifiers/builders';
import { rowQuadrant } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { ABOUT_TO_MOVE, modifier, mustCommand } from './modifierAbilities';
import { usedInAttempt } from './actionAbilities';
import { whenPlayed } from './effectAbilities';
import { score } from '../effectSteps';

const quadrant = (c: { row: any }) => rowQuadrant(c.row);

export const FT: CardDefinition[] = [
  defineCard('Sphere 634', [
    modifier(
      'When this ship is about to move between an [AQ] mission and a [DQ] mission, do not add 2 to the span total of those missions.',
      ABOUT_TO_MOVE,
      rowAt('moveShip', 'move', { quadrantWaiver: ({ from, to }) => [quadrant(from), quadrant(to)].sort().join('') === 'ad' })
    ),
  ]),
  defineCard('Cardassian Protectorate', [mustCommand('event', 3, '[Car]')]),
  defineCard('Security Drills', [
    // An event of the core (#1959). The page offers it on the revealed dilemma, at the start of the dilemma and at
    // each moment between its actions ("2. Execute Orders" › "Facing Dilemmas", p. 11): the bot's Resolve stops at a
    // moment where it is offered (#2070), and the skill counts for the actions after it.
    usedInAttempt({
      text: 'While your personnel is facing a dilemma, you may place a [Fed] card from hand on this event to make that personnel gain a skill he or she already has until the end of that dilemma.',
      label: 'Gain a skill',
      window: 'facingDilemma',
      source: 'core',
      cost: { kind: 'placeFromHandOnThis', test: [{ affiliations: ['federation'] }], text: 'a [Fed] card from hand' },
      steps: [{ kind: 'gainSkill', target: 'chosenPersonnel' }],
    }),
  ]),
  defineCard('Kira Taban Husband and Father', [
    // "When you play this personnel, if you have a lower score than each of your opponents, score 5 points."
    whenPlayed(
      'When you play this personnel, if you have a lower score than each of your opponents, score 5 points.',
      {
        steps: [score(5)],
        condition: { kind: 'unchecked', needs: "needs the opponent's score", text: 'you have a lower score than each of your opponents' },
        text: 'Score 5 points.',
      }
    ),
  ]),
];
