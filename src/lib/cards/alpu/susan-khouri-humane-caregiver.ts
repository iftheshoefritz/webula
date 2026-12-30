import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Susan Khouri Humane Caregiver', [
  // (#3053) The card data prints "retun", quoted as printed. The cost stops her (`stop` `thisCard`). The cards on the
  // player's {Humanity's Worst Enemy} are those placed on it in the core (`onYourEvents`, the source of the cost's place
  // of Doctor Chaotica), which its start-of-turn trigger puts there; a dilemma among them is not offered. The hand is
  // not in play, so the card is taken there, not placed (Glossary › play and place, p. 18). With no such card, the effect
  // does nothing (Glossary › actions › Effects, p. 15).
  ordered({
    text: "Stop this personnel to retun a non-dilemma card on your {Humanity's Worst Enemy} to its owner's hand.",
    cost: [{ kind: 'stop', of: { kind: 'thisCard' } }],
    steps: [
      {
        kind: 'take',
        of: {
          kind: 'pickedFromSource',
          source: { kind: 'onYourEvents', test: [{ titles: ["humanity's worst enemy"] }], text: "your {Humanity's Worst Enemy}" },
          upTo: 1,
          test: [{ notTypes: ['dilemma'] }],
          testText: 'non-dilemma card',
        },
        to: { kind: 'hand' },
      },
    ],
  }),
]);
