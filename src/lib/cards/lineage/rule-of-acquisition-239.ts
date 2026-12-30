import { commands } from '../../tableView';
import { defineCard } from '../model';
import { download, shuffle } from '../../effectSteps';
import { ordered } from '../effectAbilities';

export default defineCard('Rule of Acquisition #239', [
  // An interrupt's order (#2620), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10). Both
  // parts before "to" are the cost (Glossary › actions, p. 15), paid in order: a card of the hand discarded, never the
  // interrupt itself, then one of the player's own cards beneath their Ferenginar placed on top of the draw deck. With
  // nothing beneath it, or no Ferenginar, the order is not offered. The condition shows "if you command {Ferenginar}".
  // The download goes beneath the first slot of the player's mission titled Ferenginar (`placeDownloaded`), as Quark's
  // Advice's does, and the stage shuffles the deck (Play and Draw Cards › Important Game Terms, p. 9), the placed card
  // with it.
  ordered({
    text: 'Discard a card from hand and place a card from beneath your {Ferenginar} on top of your deck to download a card and place it beneath your Ferenginar.',
    cost: [
      { kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } },
      {
        kind: 'place',
        of: {
          kind: 'pickedFromSource',
          source: { kind: 'beneathMission', title: 'Ferenginar' },
          text: 'a card from beneath your Ferenginar',
        },
        to: { kind: 'drawDeckTop' },
      },
    ],
    condition: { kind: 'table', ...commands({ of: 'missions', titled: 'Ferenginar' }, '{Ferenginar}') },
    steps: [{ ...download(1, 'a card', [{}]), to: { kind: 'beneathMission', title: 'Ferenginar' } }, shuffle()],
  }),
]);
