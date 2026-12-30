import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Discreet Inquiry', [
  // An interrupt of the hand (#2665), offered for the whole attempt as Confessions in the Pale Moonlight is: "(When/While)
  // . . . is attempting a mission" triggers may be used until the end of the mission attempt (Glossary › attempting
  // missions, p. 16). The cost reveals a personnel from hand, which stays there: "after you reveal a card, it returns to
  // the location it was revealed from" (Glossary › reveal, p. 19). The gain is one skill of that card's, read on its
  // printed card (`costCard`), until the end of the attempt; then the place puts it on top of the draw deck.
  usedInAttempt({
    text: "When your [Fed][DS9] personnel is attempting a mission, reveal a personnel from hand to make him or her gain one of the revealed personnel's skills until the end of that mission attempt. Place the revealed personnel on top of your deck.",
    label: 'Gain a skill',
    window: 'attempting',
    source: 'hand',
    who: [{ types: ['personnel'], affiliations: ['federation'], icons: ['[ds9]'] }],
    cost: [{ kind: 'reveal', of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'] }], text: 'a personnel' } }],
    steps: [
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: { kind: 'copy', from: [{ of: { kind: 'costCard', text: 'the revealed personnel' }, take: { one: 'skill' } }] },
        until: 'attempt',
      },
      { kind: 'place', of: { kind: 'revealedThisWay' }, to: { kind: 'drawDeckTop' } },
    ],
  }),
]);
