// The card definitions of CC, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { discardACard } from '../playModels/rows';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';
import { ordered, whenPlayed } from './effectAbilities';
import { selfGain } from './modifierAbilities';
import { hasAffiliation } from '../modifiers/words';
import { presentWithSource, preventAboutTo, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { beginDiscardKeepingAnyHand, flipDilemmaPile, killThis, shuffle, stopEventSubject } from '../effectSteps';

export const CC: CardDefinition[] = [
  defineCard('Yassim Vocal Martyr', [
    whenPlayed('When you play this personnel, discard a card from hand.', discardACard()),
    // No cost (#3043): the kill is the order's effect. The saying is not modelled; the order's text in the log says it.
    // "Destroy and Kill mean that the card comes from in play." (Play and Draw Cards › Important Game Terms, p. 9): she
    // goes from play to the discard pile.
    ordered({ text: 'Say "Evil must be opposed" and kill this personnel.', cost: [], steps: [killThis()] }),
  ]),
  defineCard('Scout Drone', [
    selfGain('While this personnel is attempting an [AQ] mission, he is attributes +1.', {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      mission: { quadrant: 'a' },
    }),
  ]),
  defineCard('Seven of Nine Ideal Candidate', [
    selfGain('While this personnel is attempting a mission worth 50 or more points, she is Cunning +2 and gains Exobiology.', {
      span: 'attemptingMission',
      attrs: { cunning: 2 },
      skills: ['Exobiology'],
      mission: { minPoints: 50 },
    }),
  ]),
  defineCard('Are You Brain Dead?!', [
    // An interrupt of the hand (#2600) at the moments of the facing of a dilemma, a "While": "the word "while" (meaning
    // the interrupt can be played any time the indicated condition is true)" (Play and Draw Cards, p. 8), so no
    // once-per-dilemma limit, which binds the "when" responses alone (Glossary › actions › Response actions, p. 15). The
    // use names one of the unstopped personnel facing the dilemma (`eventSubject`), and the verb stop stops him or her
    // (Glossary › stopped, p. 19), so the dilemma's later actions pass over him or her.
    triggered(
      { while: 'personnelFacing', during: 'facingDilemma' },
      triggerRow(
        'While your personnel is facing a dilemma, stop that personnel.',
        'hand',
        { kind: 'facingDilemma' },
        [stopEventSubject()],
        {
          may: true,
        },
      ),
    ),
  ]),
  defineCard('Quick Trip', [
    // An interrupt of three orders (#2640), each used from the hand in the orders segment, its use playing it (Rulebook
    // v4, 2. Execute Orders, p. 10: "This includes playing interrupts"). None has a cost.
    // The first: the turn moves to the Discard Excess Cards segment, and the hand limit is lifted until the end of the
    // turn, so no discard is asked for (Discard Excess Cards, p. 13: "If you have more than seven cards in your hand,
    // you must choose and discard cards until you have only seven. … Once you have done these things, your turn ends.").
    ordered({
      text: 'Begin your Discard Excess Cards segment (you may keep any number of cards in hand).',
      cost: [],
      steps: [beginDiscardKeepingAnyHand()],
    }),
    // The second: "a dilemma pile" is either player's, so it is offered in a bot game, where the table's pile is the
    // bot's, and in a game of one player, where it is the player's own.
    ordered({ text: 'Flip a dilemma pile.', cost: [], steps: [flipDilemmaPile()] }),
    // The third: "any player's deck" is modelled for the player's own deck only. The bot has no deck (#2443).
    ordered({ text: "Shuffle any player's deck.", cost: [], steps: [shuffle()] }),
  ]),
  defineCard('Sim Sacrificial Lamb', [
    // A prevent of the table (#2850), offered on a dilemma's pending kill of an unstopped personnel of the [SF]
    // affiliation present with him (`presentWithSource`), for that one personnel (`preventsOne`); the cost kills Sim. Not
    // for his own kill, which the cost would perform anyway. The only "about to be killed" the table emits is a dilemma's
    // pending kill, so the row listens to that one. The text has no "may": "Some response actions are mandatory. These
    // are written without the word "may"" (Glossary › actions › Response actions, p. 15). It is offered as a choice, as
    // every prevent is, since its cost is the player's to pay. "You may play this personnel aboard your [SF] ship" is
    // not modelled here.
    preventAboutTo(
      'When your [SF] personnel present is about to be killed, kill this personnel to prevent that.',
      'table',
      ['kill'],
      (event, { view, source }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && p.id !== source?.id && hasAffiliation(p, 'starfleet') && presentWithSource(view, source, p.id);
        }),
      [{ kind: 'kill', of: { kind: 'thisCard' } }],
      { preventsOne: true },
    ),
  ]),
  defineCard('Obol', [
    // (#2909) A card of the hand, 0 or 1 of them, beneath the first of the player's missions of the card title Ferenginar.
    // With no Ferenginar the hand offers no card, and the place has no effect (Glossary › actions › Effects, p. 15).
    whenPlayed('When you play this personnel, you may place a card from hand beneath your Ferenginar.', {
      steps: [
        {
          kind: 'place',
          of: { kind: 'fromHand', count: 1, upTo: true, text: 'a card' },
          to: { kind: 'beneathMission', title: 'Ferenginar' },
        },
      ],
      text: 'You may place a card from hand beneath your Ferenginar.',
    }),
  ]),
];
