import { drawPerMission } from '../../effectSteps';
import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Drapanas Outbreak Historian', [
  // (#2875) The discard belongs to the "may": a Skip of the draw skips the discard too (`stagesOf`), as Nel Apgar's place.
  // Both counts read the missions when their stage runs; with none completed the discard takes no card. A hand with
  // fewer cards is discarded whole: "you must perform as much as you can" (Glossary › actions › Effects, p. 15).
  whenPlayed(
    'When you play this personnel, you may draw a card for each incomplete non-headquarters mission you command, then discard two cards from hand for each completed mission you command.',
    {
      steps: [
        { ...drawPerMission({ nonHeadquarters: true, completed: false }), may: true },
        { kind: 'discard', of: { kind: 'fromHand', count: 0, perCompletedMission: 2 } },
      ],
      text: 'You may draw a card for each incomplete non-headquarters mission you command, then discard two cards from hand for each completed mission you command.',
    },
  ),
]);
