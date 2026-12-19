// The card definitions of WNOHGB, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { chooseAffiliation } from '../effectSteps';
import { killedAtEndOfTurn } from '../triggers/titles/delayed';
import { ONCE_EACH_TURN } from '../useLimit';
import { PERSONNEL_PLUS, usedInAttempt } from './actionAbilities';
import { ordered } from './effectAbilities';
import { defineCard, type CardDefinition } from './model';
import { selfGain } from './modifierAbilities';

export const WNOHGB: CardDefinition[] = [
  defineCard('Worf Honorable Explorer', [
    usedInAttempt({
      text: 'While this personnel is attempting a [GQ] mission, you may make him attributes +2 until the end of this mission attempt. If you do this, he is killed at the end of this turn. You may do this only once each turn.',
      label: 'Attributes +2',
      mission: { quadrant: 'g' },
      limit: ONCE_EACH_TURN,
      steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(2) }, { kind: 'killAtEndOfTurn' }],
    }),
    {
      ...killedAtEndOfTurn(0),
      rank: 20,
    },
  ]),
  // Mitena Haro (#2025): "If you command three personnel of the same affiliation" is shown, not enforced, as every
  // order's condition; the pick offers only the affiliations that meet it (`chooseAffiliationOptions`). Her new
  // affiliation replaces the printed one and lasts until the order is executed again or she leaves play.
  defineCard('Mitena Haro Planted Observer', [
    ordered({
      text: 'If you command three personnel of the same affiliation, this personnel becomes that affiliation. This effect lasts until this order is executed again.',
      cost: [],
      steps: [chooseAffiliation(3)],
    }),
  ]),
  defineCard('Latara', [
    selfGain('While this personnel is attempting a [GQ] mission, she gains Honor and Security.', {
      span: 'attemptingMission',
      skills: ['Honor', 'Security'],
      mission: { quadrant: 'g' },
    }),
  ]),
  defineCard('Weyoun Faithful Servant', [
    selfGain('While this personnel is present with {Odo}, he is attributes +2 and gains Honor.', {
      span: 'attemptingMission',
      attrs: { integrity: 2, cunning: 2, strength: 2 },
      skills: ['Honor'],
      partner: { anyOf: [{ title: 'odo' }], count: 1 },
    }),
  ]),
  defineCard('The Doctor Shmullus', [
    selfGain('While you do not command a completed mission, this personnel gains Medical and Programming.', {
      span: 'attemptingMission',
      skills: ['Medical', 'Programming'],
      table: { count: 'completedMissions', max: 0 },
    }),
  ]),
];
