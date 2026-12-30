import { chooseOne, download, shuffle, fromDiscardToDeckBottom } from '../../effectSteps';
import { defineCard } from '../model';
import { resolvedAs } from '../effectAbilities';
import { commandsTitled } from '../../costModels/titles/namedGroup';
import { KHAN } from './shared';

// Waken Superior Sleeper (#2537): "a [Pa] Genetically Enhanced personnel".
const GENETICALLY_ENHANCED = [{ types: ['personnel'], allIcons: ['[pa]'], keywords: ['genetically enhanced'] }];

export default defineCard('Waken Superior Sleeper', [
  // "Choose one: download a [Pa] Genetically Enhanced personnel, or take a [Pa] Genetically Enhanced personnel from
  // your discard pile and place him or her on the bottom of his or her owner's deck." (#2537) The download goes to the
  // hand and shuffles the rest of the deck (Play and Draw Cards › Download, p. 9); the take is the verb place, as Signs
  // of Sentience's. Either may take no card, and the text goes on: "perform as much of the effect as you can" (Glossary ›
  // actions › Effects, p. 15). Then (#3072) the player who commands Khan, any version, chooses between the shuffle into
  // the deck and the destroy; with no Khan the destroy alone is left. The destroy needs no step: an event whose text ends
  // goes to the discard pile.
  resolvedAs(
    "Choose one: download a [Pa] Genetically Enhanced personnel, or take a [Pa] Genetically Enhanced personnel from your discard pile and place him or her on the bottom of his or her owner's deck. Then, if you command {Khan Noonien Singh}, you may shuffle this event into your deck. Otherwise, destroy this event.",
    [
      chooseOne(
        {
          text: 'download a [Pa] Genetically Enhanced personnel',
          steps: [{ ...download(1, 'a [Pa] Genetically Enhanced personnel', GENETICALLY_ENHANCED), may: true, andOr: true }, shuffle()],
        },
        {
          text: "take a [Pa] Genetically Enhanced personnel from your discard pile and place him or her on the bottom of his or her owner's deck",
          steps: [fromDiscardToDeckBottom('a [Pa] Genetically Enhanced personnel', GENETICALLY_ENHANCED)],
        },
      ),
      chooseOne(
        {
          text: 'shuffle this event into your deck',
          condition: commandsTitled(KHAN),
          steps: [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeck' } }, shuffle()],
        },
        { text: 'destroy this event', steps: [] },
      ),
    ],
  ),
]);
