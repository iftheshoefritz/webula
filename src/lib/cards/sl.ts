// The card definitions of SL, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { download, draw, shuffle } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';
import { defineCard, type CardDefinition } from './model';
import { playDownload, titled } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';
import { costAction } from './costAbilities';
import { mayCostModel } from '../costModels/titles/mayCost';
import { selfGain } from './modifierAbilities';

export const SL: CardDefinition[] = [
  defineCard('Second Breakfast', [
    // Rulebook v4, Glossary › attempting missions, p. 16: "c. "When . . . drawn dilemmas" triggers process." (#2657), after
    // the draw (2.b) and before the stack is formed (2.d). In a solo game the player draws the dilemmas, so the row
    // listens once the whole draw is done (`drawnDilemmasEventOf`); in a bot game they are the bot's, so it does not.
    // An interrupt, an optional response from the hand (Glossary › actions › Response actions, p. 15). Its use plays it
    // into the resolving zone (#2595), and the discard from hand is the cost. The returned dilemmas go face up to the
    // bottom of the dilemma pile, where 2.d puts the dilemmas not chosen, and the draw is counted in the attempt's choice.
    triggered(
      { when: 'attempt.drawnDilemmas' },
      triggerRow(
        'When you have drawn dilemmas, you may discard a card from hand to return up to two of those dilemmas to your dilemma pile and draw an equal number of dilemmas.',
        'hand',
        { kind: 'dilemmasDrawn', where: (event) => event.bot !== true },
        [
          {
            kind: 'place',
            of: { kind: 'pickedFromSource', source: { kind: 'drawnDilemmas' }, upTo: 2 },
            to: { kind: 'dilemmaPileBottom' },
          },
          { kind: 'draw', count: { kind: 'perPick' }, from: 'dilemmaPile' },
        ],
        {
          may: true,
          useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
        },
      ),
    ),
  ]),
  // (#2264) A user of the completion's cover (`cover: 'user'`), which the completion then asks the player for.
  defineCard('Neelix Culinary Usurper', [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When this personnel uses a skill to complete a space mission, you may discard a card from hand to draw two cards.',
        'table',
        { kind: 'missionCompleted', cover: 'user', mission: { type: 's' } },
        [draw(2)],
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }] },
      ),
    ),
  ]),
  defineCard('Sonak Recommended Science Officer', [
    // (#1904)
    triggered(
      { when: 'killed' },
      triggerRow(
        'When this personnel is killed, you may download a [TOS] personnel.',
        'self',
        { kind: 'killed', self: true },
        [download(1, 'a [TOS] personnel', [{ types: ['personnel'], icons: ['[tos]'] }]), shuffle()],
        { may: true },
      ),
    ),
  ]),
  defineCard('Kaga Melodious Epicure', [
    whenPlayed('When you play this personnel, you may download {Gagh Tek Or}.', playDownload('Gagh Tek Or', titled('Gagh Tek Or'))),
  ]),
  defineCard('Spock Flirting with Danger', [
    costAction(
      "You may play this personnel at cost +1 to reveal a player's hand and choose a non-ship card to be shuffled into its owner's deck.",
      mayCostModel(1, 'Reveal a hand'),
    ),
  ]),
  defineCard('Cyber Drone', [
    selfGain('While this personnel is attempting a [DQ] mission, he is attributes +2.', {
      span: 'attemptingMission',
      attrs: { integrity: 2, cunning: 2, strength: 2 },
      mission: { quadrant: 'd' },
    }),
  ]),
];
