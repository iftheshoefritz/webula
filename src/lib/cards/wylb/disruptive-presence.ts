import { defineCard } from '../model';
import { resolvedAs } from '../effectAbilities';
import { discardFromHand, downloadSameAffiliationAsDiscarded, shuffle, discardRandomFromHand } from '../../effectSteps';

export default defineCard('Disruptive Presence', [
  // "Discard a personnel from hand to download a personnel with the same affiliation as that discarded personnel, then
  // discard a random card from hand. Destroy this event." (#2531) The discard before "to" is the cost, the first step
  // (Glossary › actions, p. 15). The download reads the affiliation of the personnel discarded, either one of a dual
  // affiliation, goes to the hand and shuffles the rest of the deck (Play and Draw Cards › Download, p. 9). The random
  // discard is of the hand after the download, rolled by the page (Glossary › selections, p. 19: "shuffle together
  // all eligible cards … and let your opponent indicate a single card, at random"). The resolve sends the event to the
  // discard pile.
  resolvedAs(
    'Discard a personnel from hand to download a personnel with the same affiliation as that discarded personnel, then discard a random card from hand. Destroy this event.',
    [
      discardFromHand(1, false, [{ types: ['personnel'] }]),
      downloadSameAffiliationAsDiscarded('a personnel with the same affiliation as that discarded personnel', [{ types: ['personnel'] }]),
      shuffle(),
      discardRandomFromHand(),
    ],
  ),
]);
