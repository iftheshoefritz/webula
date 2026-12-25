// The card definitions of FBtS, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { mustCommand, selfGain } from './modifierAbilities';
import { discardACard, tableCondition } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';
import { discardFromHand } from '../effectSteps';
import { commands } from '../tableView';
import { usedInAttempt } from './actionAbilities';
import { hasWholeIcon } from '../modifiers/words';
import { presentWithSource, preventAboutTo, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { ONCE_PER_DILEMMA } from '../useLimit';

export const FBtS: CardDefinition[] = [
  defineCard('U.S.S. Enterprise-D Humanitarian Envoy', [
    // (#2873) Only the player's half is modelled, as Common Ground's: "each player may place …" gives the bot no part,
    // since an opponent's hand is out of scope (#1758). "Yours must be a [Fed][DS9] personnel": the player may place one
    // Federation personnel with the [DS9] icon from hand on a headquarters mission where it could be played, or none. A
    // place is no play (Glossary › play and place, p. 18), so no cost is paid.
    whenPlayed(
      'When you play this ship, if you command three [Baj] personnel, each player may place a personnel from hand on a headquarters mission where he or she could be played. (Yours must be a [Fed][DS9] personnel.)',
      {
        steps: [
          {
            kind: 'place',
            of: {
              kind: 'fromHand',
              count: 1,
              upTo: true,
              test: [{ types: ['personnel'], affiliations: ['federation'], icons: ['[ds9]'] }],
              text: 'a [Fed][DS9] personnel',
            },
            to: { kind: 'headquarters', whereCouldBePlayed: true },
          },
        ],
        condition: tableCondition(
          commands({ of: 'personnel', unstopped: true, affiliation: 'bajoran' }, 'three [Baj] personnel', {
            min: 3,
            text: 'you command three [Baj] personnel',
          }),
        ),
        text: 'You may place a [Fed][DS9] personnel from hand on a headquarters mission where it could be played. (The opponent places none on the solo table.)',
      },
    ),
  ]),
  defineCard('Jean-Luc Picard Compassionate Advocate', [mustCommand('personnel', 3, '[Baj]')]),
  defineCard('Damar Martyred Outlaw', [whenPlayed('When you play this personnel, discard a card from hand.', discardACard())]),
  defineCard('Elim Garak Imposing Patriot', [whenPlayed('When you play this personnel, discard a card from hand.', discardACard())]),
  defineCard('Niala Intelligence Asset', [
    whenPlayed('When you play this ship, discard two cards from hand.', {
      steps: [discardFromHand(2)],
      text: 'Discard two cards from hand.',
      // The discards picked in the hand arc, on the prompt (#2463).
      prompt: 'inPlace',
    }),
  ]),
  defineCard('The Enemy of My Enemy', [
    // An interrupt of the hand (#2398). Its cost discards the top three cards of the draw deck, all or none (Play and
    // Draw Cards › Paying Costs, p. 8). The player picks the [Car] personnel of the discard pile with the use, among
    // those there before the cost; the copy adds its printed keywords to the target's (`keywordsOf`).
    usedInAttempt({
      text: 'When your [Car] personnel is facing a dilemma, discard the top three cards of your deck to make that personnel gain all skills, attributes, and keywords on a [Car] personnel in your discard pile until the end of the dilemma.',
      label: 'Gain skills, attributes and keywords',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ affiliations: ['cardassian'] }],
      cost: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 3 } }],
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: {
            kind: 'copy',
            from: [
              {
                of: { kind: 'discardPile', test: [{ types: ['personnel'], affiliations: ['cardassian'] }], text: 'a [Car] personnel' },
                take: { all: ['skills', 'attributes', 'keywords'] },
              },
            ],
          },
          until: 'dilemma',
        },
      ],
    }),
  ]),
  defineCard('Odo Vigilant Staffer', [
    // A prevent of the table (#2851), offered on a dilemma's pending kill of an unstopped [Pa] personnel present with him
    // (`presentWithSource`), not his own, for that one personnel (`preventsOne`). The cost returns him to his owner's
    // hand. "You may play this personnel aboard your [TOS] ship" is not modelled here.
    preventAboutTo(
      "When your [Pa] personnel present is about to be killed by a dilemma, you may return this personnel to his owner's hand to prevent that.",
      'table',
      ['kill'],
      (event, { view, source }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && p.id !== source?.id && hasWholeIcon(p, '[pa]') && presentWithSource(view, source, p.id);
        }),
      [{ kind: 'return', of: { kind: 'thisCard' } }],
      { preventsOne: true },
    ),
  ]),
  defineCard('Cal Hudson Nostalgic Rebel', [
    // (#2977, 12a-2 of #2816) A "While … facing a dilemma" action, offered at the moments of the facing (Glossary ›
    // attempting missions, 3.h, p. 17). The cost is what comes before "to" (Glossary › actions, p. 15): a discard of a
    // card from hand. "A skill" is one he has, the player's pick, and he loses one level of it until the end of that
    // dilemma: "When a skill is lost (subtracted), only one level of that skill is lost." (Glossary › skills, p. 19)
    usedInAttempt({
      text: 'While this personnel is facing a dilemma, you may discard a card from hand to make him lose a skill until the end of that dilemma. You may do this only once each dilemma.',
      label: 'Lose a skill',
      window: 'facingDilemma',
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      limit: ONCE_PER_DILEMMA,
      steps: [{ kind: 'lose', target: 'self', of: { kind: 'skillItHas' }, until: 'dilemma', oneLevel: true }],
    }),
  ]),
  defineCard('Martok Founder False Flag Officer', [
    // (#3020) A change of what meets a requirement, not of an attribute: each Integrity requirement of a dilemma he faces and
    // of the mission is met by the Strength total when that is higher ("you may"), while he is unstopped. The play reads it,
    // so there is nothing to tap. Execute Orders › Checking Mission Requirements, p. 12: "You meet an attribute requirement
    // by totaling all your personnel remaining in the attempt."
    selfGain('While this personnel is attempting a mission, you may meet Integrity requirements with Strength instead.', {
      span: 'attemptingMission',
      meets: { required: 'integrity', by: 'strength' },
    }),
  ]),
];
