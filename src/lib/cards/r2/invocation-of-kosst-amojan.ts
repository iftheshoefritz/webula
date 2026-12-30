import { defineCard } from '../model';
import { discardFromHand, chooseOne, fromDiscardToHand, download, shuffle } from '../../effectSteps';
import { resolvedAs } from '../effectAbilities';

export default defineCard('Invocation of Kosst Amojan', [
  // "Discard a unique [Baj] personnel from hand to choose one: take two personnel from your discard pile into hand; or
  // download a personnel. Destroy this event." (#2531) The discard before "to" is the cost, the first step (Glossary ›
  // actions, p. 15: "The costs for an action are usually listed before the word 'to'"), refused with no such
  // personnel in hand. The take reveals the two personnel (Glossary › discarding, p. 17) and takes exactly two, or
  // each one there when fewer (Glossary › actions › Effects, p. 15: an effect does as much as it can). The download
  // goes to the hand and shuffles the rest of the deck (Play and Draw Cards › Download, p. 9). The resolve sends the
  // event to the discard pile.
  resolvedAs(
    'Discard a unique [Baj] personnel from hand to choose one: take two personnel from your discard pile into hand; or download a personnel. Destroy this event.',
    [
      discardFromHand(1, false, [{ types: ['personnel'], affiliations: ['bajoran'], unique: true }]),
      chooseOne(
        {
          text: 'take two personnel from your discard pile into hand',
          steps: [fromDiscardToHand(2, 'personnel', [{ types: ['personnel'] }], true)],
        },
        { text: 'download a personnel', steps: [download(1, 'a personnel', [{ types: ['personnel'] }]), shuffle()] },
      ),
    ],
  ),
]);
