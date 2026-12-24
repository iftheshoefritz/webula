// The card definitions of DS, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { ordered, whenPlayed } from './effectAbilities';
import { playDownload } from '../playModels/rows';
import { draw, killRandom } from '../effectSteps';
import { ONCE_EACH_TURN } from '../useLimit';
import { preventAboutTo, stoppableFacingDilemma } from '../triggers/titles/aboutTo';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';

export const DS: CardDefinition[] = [
  defineCard('Empok Nor Deadly Salvage', [
    // Step 3.g of a bot attempt here (#2185): "those personnel" are the unstopped attempting personnel the event names;
    // the page rolls the one killed (`killRandom`).
    triggered(
      { when: 'dilemma.aboutToFace' },
      triggerRow(
        'When your personnel are about to face a dilemma here, randomly select one of those personnel to be killed.',
        'mission',
        { kind: 'aboutToFaceDilemma', where: (event, { sourceSlot }) => sourceSlot?.index === event.missionIndex },
        [killRandom()],
      ),
    ),
  ]),
  defineCard('Charles Tucker III Horse Trader', [
    whenPlayed(
      'When you play this personnel, you may download a non-Artifact equipment.',
      playDownload('a non-Artifact equipment', { types: ['equipment'], notKeywords: ['artifact'] }),
    ),
    // "Order - Place your equipment present on the bottom of its owner's deck to draw two cards. You may do this
    // only once each turn."
    ordered({
      text: "Place your equipment present on the bottom of its owner's deck to draw two cards. You may do this only once each turn.",
      cost: [
        { kind: 'place', of: { kind: 'present', types: ['equipment'], text: 'your equipment present' }, to: { kind: 'drawDeckBottom' } },
      ],
      limit: ONCE_EACH_TURN,
      steps: [draw(2)],
    }),
  ]),
  defineCard('Jadzia Dax Conversant Veteran', [
    // "This personnel" (#2850): a prevent of her own pending kill or capture by a dilemma, the `brig` op: "take personnel
    // belonging to an opponent and place them in your brig … A personnel in a brig is called a captive." (Other
    // Important Rules › Brig and Captives, p. 13) The cost stops her; while she cannot be stopped, it cannot be paid
    // (Glossary › actions › Effects, p. 15). The others of the action are still killed or captured. The only "about to be
    // killed" the table emits is a dilemma's pending kill, so the row listens to that one.
    preventAboutTo(
      'When this personnel is about to be captured or killed, you may stop her to prevent that.',
      'self',
      ['kill', 'brig'],
      (_event, { view, source }) => stoppableFacingDilemma(view, source?.id),
      [{ kind: 'stop', of: { kind: 'thisCard' } }],
      { self: true },
    ),
  ]),
];
