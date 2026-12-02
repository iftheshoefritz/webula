// The card definitions of Ctkr, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { scoreOnComplete } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { playDownload, titled } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';
import { MINUS } from '../costModels/titles/common';
import { aboardKlingonOutsideAlpha, isShipTitled, shipOf } from '../costModels/titles/ownCostPlace';
import { costAction, costRule } from './costAbilities';
import { forEachChosen } from '../costModels/titles/opponentCost';
import { own, withRows } from '../costModels/rows';
import { borgSkillLoss } from './modifierAbilities';

export const Ctkr: CardDefinition[] = [
  defineCard('Ocampa System Salvage Debris', [
    scoreOnComplete(
      'Ocampa System',
      'When you complete this mission, if your personnel completing it have Acquisition, Archaeology, or 2 Engineer, score 5 points.',
      { kind: 'involvedSkills', anyOf: [{ skill: 'acquisition', count: 1 }, { skill: 'archaeology', count: 1 }, { skill: 'engineer', count: 2 }] },
      5
    ),
  ]),
  defineCard('Countermeasure Drone', [
    whenPlayed(
      'When you play this personnel, you may download {Adapt}, {Ascertain}, {Neural Transceiver}, or {Reconfigure}.',
      playDownload('Adapt, Ascertain, Neural Transceiver, or Reconfigure', titled('Adapt', 'Ascertain', 'Neural Transceiver', 'Reconfigure'))
    ),
  ]),
  defineCard('Tricia Jenkins Relaxed Pilot', [
    // "When you play this personnel, you may spend an additional 5 counters this turn." A "may": the
    // printed cost, and the choice of +5 to this turn's limit. The opponent's points are not on this table.
    costAction(
      'When you play this personnel, you may spend an additional 5 counters this turn.',
      {
        label: 'Tricia Jenkins',
        family: 'limit',
        playCost: (play) => ({
          cost: play.printed,
          reason: 'you may spend 5 more counters this turn',
          choice: { label: 'Raise the limit: +5', limit: 5 },
        }),
      }
    ),
  ]),
  defineCard('Rollins Trusted Subordinate', [
    // "When you play this personnel, your opponent may draw up to three cards. This personnel is cost -1
    // for each card drawn this way."
    costRule(
      'This personnel is cost -1 for each card drawn this way.',
      {
        label: 'Rollins',
        family: 'ownCost',
        playCost: forEachChosen(1, 3, 'Cards the opponent drew', `${MINUS}1 for each card the opponent draws, up to three`),
      }
    ),
  ]),
  defineCard("M'tokra", [
    costAction(
      'You may play this personnel aboard your [Kli] ship at a non-[AQ] mission at cost -1.',
      withRows({ title: "M'tokra", family: 'ownCost' }, own(aboardKlingonOutsideAlpha))
    ),
  ]),
  defineCard('William T. Riker Surprised Witness', [
    // "You may play this personnel aboard your {U.S.S. Voyager} at cost -2 to choose an opponent; they may
    // download a Q card." The opponent is not on the table: the printed cost, and the choice aboard Voyager.
    costRule(
      'Voyager} at cost -2 to choose an opponent; they may download a Q card.',
      {
        label: 'William T. Riker',
        family: 'ownCost',
        playCost: (play, facts) => {
          const ship = shipOf(play, facts);
          return ship && isShipTitled(ship, 'U.S.S. Voyager')
            ? { cost: play.printed, reason: 'aboard U.S.S. Voyager', choice: { label: `Choose an opponent: ${MINUS}2`, cost: play.printed - 2 } }
            : null;
        },
      }
    ),
  ]),
  defineCard('Third of Five Altruistic Individual', [
    borgSkillLoss(
      'While you command a [Bor] non-Dissident personnel, this personnel loses all of his skills and his next ability.',
      true
    ),
  ]),
];
