import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { download, shuffle } from '../../effectSteps';
import { MINUS } from '../../costModels/titles/common';
import { costAction } from '../costAbilities';
import { ifChosen } from '../../costModels/titles/opponentCost';

export default defineCard('Quark Vastly Outnumbered', [
  // "When you play this personnel, if an opponent commands a Maneuver event, he is cost -2." Its download
  // is not a cost.
  costAction('When you play this personnel, if an opponent commands a Maneuver event, he is cost -2.', {
    label: 'Quark',
    family: 'ownCost',
    playCost: ifChosen(2, 'Opponent commands a Maneuver event', `${MINUS}2 if the opponent commands a Maneuver event`),
  }),
  // (#2848) The download names its place, so it goes beneath Ferenginar, not into the hand (Play and Draw Cards ›
  // Important Game Terms › Download, p. 9). With no Ferenginar the card is not downloaded.
  whenPlayed(
    'When you play this personnel, you may download an Assault, Maneuver, or a [DS9] card and place that card beneath your {Ferenginar}.',
    {
      steps: [
        {
          ...download(1, 'an Assault, Maneuver, or a [DS9] card', [
            { keywords: ['assault'] },
            { keywords: ['maneuver'] },
            { icons: ['[ds9]'] },
          ]),
          to: { kind: 'beneathMission', title: 'Ferenginar' },
        },
        shuffle(),
      ],
      text: 'You may download an Assault, Maneuver, or a [DS9] card and place that card beneath your Ferenginar.',
    },
  ),
]);
