import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Jane Taylor', [
  // (#3053) The cost kills her (`kill` `thisCard`). "A Harbinger dilemma on a mission" is one placed on a mission card
  // of any slot with the keyword Harbinger, with cards on it or not (`pickedDilemma` with `onMission`); one beneath a
  // mission is not on it. Removed, it is separated from the other cards (Glossary › remove from the game, p. 19). With
  // none on a mission, the effect does nothing (Glossary › actions › Effects, p. 15).
  ordered({
    text: 'Kill this personnel to remove a Harbinger dilemma on a mission from the game.',
    cost: [{ kind: 'kill', of: { kind: 'thisCard' } }],
    steps: [
      {
        kind: 'removeFromGame',
        of: {
          kind: 'pickedDilemma',
          onMission: { test: [{ types: ['dilemma'], keywords: ['harbinger'] }], testText: 'a Harbinger dilemma' },
        },
      },
    ],
  }),
]);
