// The card definitions of Ctkr, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { scoreOnComplete } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { playDownload, titled } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';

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
];
