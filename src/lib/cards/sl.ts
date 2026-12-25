// The card definitions of SL, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { chooseOne, download, draw, nameCard, playFromDiscardAsIfInHand, revealCards, shuffle } from '../effectSteps';
import { rowAt, when } from '../modifiers/builders';
import type { AmountContext } from '../modifiers/model';
import { isPersonnel } from '../modifiers/words';
import { viewCardTitleOf } from '../tableView';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';
import { defineCard, type CardDefinition } from './model';
import { playDownload, titled } from '../playModels/rows';
import { boughtByCost, ordered, whenPlayed } from './effectAbilities';
import { costAction } from './costAbilities';
import { mayCostModel } from '../costModels/titles/mayCost';
import { ALWAYS, modifier, selfGain } from './modifierAbilities';

// Whether the target is the personnel whose card title the source named (#3054).
const isNamedBy = ({ source, target }: AmountContext): boolean =>
  isPersonnel(target) && !!source.named && viewCardTitleOf(target) === source.named.toLowerCase();

export const SL: CardDefinition[] = [
  defineCard('Mark Jameson Senior Mission Specialist', [
    // (#2849) Not a "may" naming: the player names one of the card types a deck holds ("personnel, ships, equipment,
    // events, and interrupts", Types of Cards, p. 2), then may download a card of it. "Each player may": the player's
    // half only; the opponent's is not reachable on the solo table (#2242).
    whenPlayed('When you play this personnel, name a card type. Each player may download a card of that type.', {
      steps: [
        chooseOne(
          ...(['personnel', 'ship', 'equipment', 'event', 'interrupt'] as const).map((type) => ({
            text: type,
            steps: [download(1, `a ${type}`, [{ types: [type] }]), shuffle()],
          })),
        ),
      ],
      text: 'Name a card type. You may download a card of that type.',
    }),
  ]),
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
  defineCard('William T. Riker Stirring Confidant', [
    // (#2915) As Second Breakfast, the cards' 2.c: Rulebook v4, Glossary › attempting missions, p. 16: "c. "When . . .
    // drawn dilemmas" triggers process." A solo game's whole draw, never a bot's. Riker is in play (`table`), at any
    // mission; the discard from hand is the use's cost, and the download goes to the hand.
    triggered(
      { when: 'attempt.drawnDilemmas' },
      triggerRow(
        'When you have drawn dilemmas, you may discard a card from hand to download {Second Breakfast}.',
        'table',
        { kind: 'dilemmasDrawn', where: (event) => event.bot !== true },
        [download(1, '{Second Breakfast}', [titled('Second Breakfast')]), shuffle()],
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }] },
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
    boughtByCost('Then, that player draws a card.', {
      steps: [
        revealCards({ kind: 'hand' }),
        {
          kind: 'place',
          of: { kind: 'fromHand', count: 1, test: [{ notTypes: ['ship'] }], text: 'a non-ship card' },
          to: { kind: 'drawDeckTop' },
        },
        shuffle(),
        draw(1),
      ],
      text: 'Reveal your hand and choose a non-ship card to be shuffled into your deck. Then draw a card.',
    }),
  ]),
  defineCard('Benjamin Sisko Master Chef', [
    // (#2912) One Artifact of any type (`Artifact.` in `Keywords`), played by the table's own play and charged as from the
    // hand (`playAsIfInHand`).
    whenPlayed('When you play this personnel, you may play an Artifact from your discard pile as if it were in your hand.', {
      steps: [playFromDiscardAsIfInHand(1, 'Artifact', [{ keywords: ['artifact'] }])],
      text: 'You may play an Artifact from your discard pile as if it were in your hand.',
    }),
  ]),
  defineCard('Cyber Drone', [
    selfGain('While this personnel is attempting a [DQ] mission, he is attributes +2.', {
      span: 'attemptingMission',
      attrs: { integrity: 2, cunning: 2, strength: 2 },
      mission: { quadrant: 'd' },
    }),
  ]),
  // (#2643) "When a mission attempt … ends": its fail (5.c) or its completion (5.a, Glossary › attempting missions, p. 16),
  // one row each, with one clause. "Began with six or more personnel": the unstopped personnel attempting as it began
  // (1.b), which the end's event carries (`began`); one who joined later does not count, as New Life reads it. An end
  // with no count (an entry from before, or a completion outside an attempt) gives no offer. An interrupt of the hand,
  // played into the resolving zone by its use. "Each player": only the player's half (#2443); the bot never attempts.
  // The discard from hand is the use's cost.
  defineCard(
    'Data Laughing',
    (['attempt.failed', 'mission.completed'] as const).map((when) =>
      triggered(
        { when },
        triggerRow(
          'When a mission attempt that began with six or more personnel ends, each player may discard a card from hand to draw three cards.',
          'hand',
          { kind: when === 'attempt.failed' ? 'attemptFailed' : 'missionCompleted', where: (event) => (event.began ?? 0) >= 6 },
          [draw(3)],
          { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }] },
        ),
      ),
    ),
  ),
  defineCard('William Gardner', [
    // (#2909) No "may": a card of the hand on top of the draw deck, none with an empty hand. The cards of the player's
    // hand are the player's own, so "its owner's deck" is the player's.
    whenPlayed("When you play this personnel, place a card from hand on top of its owner's deck.", {
      steps: [{ kind: 'place', of: { kind: 'fromHand', count: 1, text: 'a card' }, to: { kind: 'drawDeckTop' } }],
      text: "Place a card from hand on top of its owner's deck.",
    }),
  ]),
  defineCard('Marouk Placing Orders', [
    // (#3054) The pick is kept on Marouk as the card title of that personnel (`named`, while he stays in play) until the
    // order is executed again, which replaces it. A unique personnel's title names one card: "you may not have two copies
    // of the same unique card in play at the same time" (Other Important Rules › Uniqueness, p. 13). The change is a row
    // of Marouk's toward each personnel the player commands, so it follows that personnel wherever it goes, and the table
    // and the attempt read the attributes and the skills it gains. As every row's, it pauses while Marouk is stopped.
    ordered({
      text: 'One of your unique personnel present is Integrity -1, Cunning +1, and gains Chef and Waiter. This effect lasts until this order is executed again.',
      cost: [],
      steps: [
        nameCard(
          {
            kind: 'commandedPersonnel',
            test: [{ types: ['personnel'], unique: true }],
            present: true,
            text: 'one of your unique personnel present',
          },
          'inPlay',
        ),
      ],
    }),
    modifier(
      'This effect lasts until this order is executed again.',
      ALWAYS,
      rowAt('commanded', 'commanded', {
        integrity: when(isNamedBy, -1),
        cunning: when(isNamedBy, 1),
        skills: { gain: ['Chef', 'Waiter'], where: isNamedBy },
      }),
    ),
  ]),
];
