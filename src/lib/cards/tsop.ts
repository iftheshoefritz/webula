// The card definitions of TSOP, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { hasTrait, toPlay } from '../modifiers/builders';
import { aboardSource, presentWithSource, preventAboutTo, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { commands } from '../tableView';
import { defineCard, type CardDefinition } from './model';
import {
  chooseOne,
  download,
  fromDiscardToDeckBottom,
  fromDiscardToHand,
  namedCannotUseUntilTurnEnd,
  nameCard,
  shuffle,
  topOnThis,
} from '../effectSteps';
import { sourcePicked } from '../triggers/titles/reveal';
import { triggerRow } from '../triggers/model';
import { executeOrdersStarts } from '../triggers/titles/turnStart';
import type { CostStep } from '../costSteps';
import { ordered, whenPlayed } from './effectAbilities';
import { PERSONNEL_PLUS, triggered, usedInAttempt } from './actionAbilities';
import { ONCE_EACH_TURN } from '../useLimit';
import { modifier, PLAYED, selfGain } from './modifierAbilities';
import { SKILL_INDEX } from '../dilemmaBot/requirements';
import { costAction } from './costAbilities';
import { mayCostModel } from '../costModels/titles/mayCost';
import { hasWholeIcon } from '../modifiers/words';

// "Stop two of your personnel" (#2402): one stop step for each, each one of the player's unstopped personnel.
const STOP_ONE: CostStep = { kind: 'stop', of: { kind: 'yourPersonnel', test: [{ types: ['personnel'] }], text: 'one of your personnel' } };

export const TSOP: CardDefinition[] = [
  defineCard('Chalan Aroya Accessible Restaurateur', [
    // (#2916) An offer of the personnel on the table when the revealed dilemma's kept random selections take her
    // (`sourcePicked`, Glossary › selections, p. 19). Any card of the discard pile.
    triggered(
      { when: 'dilemma.revealed' },
      triggerRow(
        'When this personnel is randomly selected by a dilemma, you may take a card from your discard pile into hand.',
        'table',
        { kind: 'dilemmaRevealed', where: sourcePicked },
        [fromDiscardToHand(1, 'a card', [{}])],
        { may: true },
      ),
    ),
  ]),
  defineCard('Leeta Devoted Wife', [
    // (#2916) The same event, offered only while the player commands a mission of the card title Ferenginar. Not a
    // "may": the row is mandatory. The download names its place, so the card goes beneath Ferenginar, not into the hand
    // (Play and Draw Cards › Important Game Terms › Download, p. 9), and the stage shuffles the deck after it.
    triggered(
      { when: 'dilemma.revealed' },
      triggerRow(
        'When this personnel is randomly selected by a dilemma, if you command {Ferenginar}, download a card and place it beneath your Ferenginar.',
        'table',
        { kind: 'dilemmaRevealed', where: sourcePicked },
        [{ ...download(1, 'a card', [{}]), to: { kind: 'beneathMission', title: 'Ferenginar' } }, shuffle()],
        { condition: commands({ of: 'missions', titled: 'Ferenginar' }, '{Ferenginar}') },
      ),
    ),
  ]),
  defineCard('Deal With the Count Man', [
    modifier(
      'To play this event, you must command a Thief.',
      PLAYED,
      toPlay(commands({ of: 'personnel', unstopped: true, keyword: 'thief' }, 'a Thief', { text: 'you must command a Thief' })),
    ),
    // The named title is kept on the event (`CardInstance.named`) for its trigger below (#2483).
    whenPlayed('Name a personnel.', {
      text: 'Name a personnel.',
      steps: [nameCard({ kind: 'cardTitle', types: ['personnel'] })],
    }),
    // "At the start of your Execute Orders segment, you may begin taking actions." (Turn Sequence, p. 8): the mark is set
    // once, at the start of the segment, on your personnel with the named title, stopped or not, and lasts to the end
    // of the turn even if the event leaves play. An opponent's personnel of that title are out of scope (#1758).
    triggered(
      { when: 'segment.started' },
      triggerRow(
        'At the start of each Execute Orders segment, each personnel who has that card title cannot use abilities, attributes, and skills until the end of each turn.',
        'core',
        { kind: 'segmentStarted', where: executeOrdersStarts },
        [namedCannotUseUntilTurnEnd()],
      ),
    ),
    triggered(
      { turn: 'start' },
      triggerRow('At the start of each of your turns, place the top card of your deck on this event.', 'core', { kind: 'turnStarted' }, [
        topOnThis(1),
      ]),
    ),
  ]),
  defineCard('Naomi Wildman Astrometrics Officer', [
    // (#3023, 12b-1-1 of #2979) A "While … facing a dilemma" action of her own, Overrun's change of the faced dilemma's
    // random selections (Glossary › selections, p. 19), keyed to that dilemma to the end of the attempt. The cost, what
    // comes before "to" (Glossary › actions, p. 15), destroys an event of hers with the keyword Temporal whose printed
    // cost is at least the faced dilemma's (`costAtLeastFacedDilemma`): the offer, the pick and the payment all leave a
    // cheaper one out.
    usedInAttempt({
      text: 'While this personnel is facing a dilemma, you may destroy your Temporal event that has a cost greater than or equal to the cost of that dilemma to make each random selection made by that dilemma your choice instead. This effect lasts until the end of the mission attempt.',
      label: 'Random selections are your choice',
      window: 'facingDilemma',
      cost: [
        {
          kind: 'destroy',
          of: {
            kind: 'commanded',
            test: [{ types: ['event'], keywords: ['temporal'] }],
            costAtLeastFacedDilemma: true,
            text: 'your Temporal event that has a cost greater than or equal to the cost of that dilemma',
          },
        },
      ],
      steps: [{ kind: 'changeSelection', to: 'randomIsPlayerChoice' }],
    }),
  ]),
  defineCard('Number One Reputable Officer', [
    costAction(
      "You may play this personnel at cost +2 to choose up to three of your personnel in your opponents' brigs and place them at your headquarters mission.",
      mayCostModel(2, 'Free three from brigs'),
    ),
  ]),
  defineCard('A Royal Welcome', [
    // An interrupt's order (#2698), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This
    // includes playing interrupts"), and it waits in the resolving zone while the order runs. The cost destroys one of the
    // player's events of cost 3 or more. The skill is the opponent's to name; on the solo table the player names it for
    // them, and the log says so (`forOpponent`, as Call of the Nagus). It is kept on the interrupt (`named`) for the
    // download, which takes only a personnel with that skill (`namedSkill`) to a headquarters mission where that
    // personnel could be played; a download is a place, not a play (Glossary › play and place, p. 18), so no cost is
    // paid. The +1 is on the card the download placed, kept until `nextTurn` (`turnTimed`), "until the end of this turn".
    ordered({
      text: 'Destroy your event that has a cost of 3 or more to make your opponent name a skill (except Acquisition, Intelligence, Law, or Telepathy). You may download a personnel who has that skill and place him or her at your headquarters mission where that personnel could be played. That personnel is attributes +1 until the end of this turn.',
      cost: [
        {
          kind: 'destroy',
          of: { kind: 'commanded', test: [{ types: ['event'], costAtLeast: 3 }], text: 'your event that has a cost of 3 or more' },
        },
      ],
      steps: [
        {
          kind: 'chooseValue',
          of: { kind: 'skill', exclude: ['Acquisition', 'Intelligence', 'Law', 'Telepathy'], anySkill: true, forOpponent: true },
        },
        {
          kind: 'download',
          of: { kind: 'test', test: [{ types: ['personnel'] }], testText: 'a personnel who has that skill', namedSkill: true },
          upTo: 1,
          to: { kind: 'headquarters', whereCouldBePlayed: true },
          may: true,
        },
        {
          kind: 'modify',
          of: { kind: 'downloaded' },
          changes: PERSONNEL_PLUS(1),
          text: 'that personnel is attributes +1 until the end of this turn',
        },
      ],
    }),
  ]),
  defineCard('Old Feelings', [
    // An interrupt's order (#2402), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This
    // includes playing interrupts"). The cost is two stops, each one of the player's unstopped personnel; then the
    // player chooses one option. "Take a personnel from your discard pile" is the verb place from the discard pile to
    // the bottom of the draw deck: the table has one owner, the player.
    ordered({
      text: "Stop two of your personnel to choose one: remove a dilemma that has no cards on it in your core from the game; or take a personnel from your discard pile and place him or her on the bottom of his or her owner's deck.",
      cost: [STOP_ONE, STOP_ONE],
      steps: [
        chooseOne(
          {
            text: 'remove a dilemma that has no cards on it in your core from the game',
            steps: [{ kind: 'removeFromGame', of: { kind: 'pickedDilemma', inCore: true } }],
          },
          {
            text: "take a personnel from your discard pile and place him or her on the bottom of his or her owner's deck",
            steps: [fromDiscardToDeckBottom('a personnel', [{ types: ['personnel'] }])],
          },
        ),
      ],
    }),
  ]),
  defineCard('Rayna Kapec Developing Android', [
    // A prevent of the table (#2847, part 5a-2 of #2764), offered on a dilemma's pending stop or kill of an unstopped
    // non-Android personnel present with her (the species or the keyword, `hasTrait`; `presentWithSource`), for the
    // one the use names (`preventsOne`); she is an Android, so never one of them. The cost discards two Android
    // personnel of the hand. "In the case of dilemmas, "prevent" response actions can be taken before or after any
    // action of the dilemma." (Glossary › actions › Response actions, p. 15)
    preventAboutTo(
      'When your non-Android personnel present is about to be stopped or killed by a dilemma, you may discard two Android personnel from hand to prevent that.',
      'table',
      ['stop', 'kill'],
      (event, { view, source }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && presentWithSource(view, source, p.id) && !hasTrait(p, 'android');
        }),
      [
        {
          kind: 'discard',
          of: {
            kind: 'fromHand',
            count: 2,
            test: [
              { types: ['personnel'], species: ['android'] },
              { types: ['personnel'], keywords: ['android'] },
            ],
            text: 'two Android personnel',
          },
        },
      ],
      { preventsOne: true },
    ),
  ]),
  defineCard('U.S.S. Sao Paulo NCC-75633', [
    // A prevent of the table (#2850), the ship's own, offered on a dilemma's pending kill of an unstopped personnel with
    // the whole icon [DS9] in its crew (`aboardSource`), for that one personnel (`preventsOne`). It has no cost; the use
    // stops him in its place (`instead: 'stop'`): "Only the word "prevent" will prevent a dilemma effect from occurring
    // in the first place" (Glossary › instead, p. 17).
    preventAboutTo(
      'When your [DS9] personnel aboard this ship is about to be killed by a dilemma, you may stop that personnel instead.',
      'table',
      ['kill'],
      (event, { view, source }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && hasWholeIcon(p, '[ds9]') && aboardSource(view, source, p.id);
        }),
      [],
      { preventsOne: true, instead: 'stop' },
    ),
  ]),
  defineCard('Fiona McKenzie Experienced Corporal', [
    // (#2970, 10a-3 of #2842) A "While … facing a dilemma" action of her own, with no limit: each use discards a card.
    // "Three MACO personnel … present with her" are three others of the attempting group (`presentWith`): "If a card is
    // aboard a ship, it is present with any other personnel and equipment aboard the same ship" (Other Important Rules ›
    // Present, p. 13). The change goes to one [SF] personnel of the group, Fiona too.
    usedInAttempt({
      text: 'While this personnel is facing a dilemma, if three MACO personnel are present with her, you may discard a card from hand to make a [SF] personnel present attributes +2 until the end of that dilemma.',
      label: 'Attributes +2',
      window: 'facingDilemma',
      presentWith: { count: 3, test: [{ types: ['personnel'], keywords: ['maco'] }] },
      who: [{ types: ['personnel'], affiliations: ['starfleet'] }],
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      steps: [{ kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(2) }],
    }),
  ]),
  defineCard('Melora Pazlar Independent Personality', [
    // (#2985, 11b-3 of #2789) A "While … facing a dilemma" action (Glossary › attempting missions, 3.h, p. 17); the lost
    // points are the cost. "Choose one" is one pick of both copies: a pair of different skills of one personnel present,
    // or one of his or her attributes. A copy never reads the target, so the personnel present is another than her.
    usedInAttempt({
      text: 'While this personnel is facing a dilemma, you may lose 5 points to choose one: make her gain two different skills on a personnel present; or make her gain an attribute on a personnel present. This effect lasts until the end of this turn. You may do this only once each turn.',
      label: 'Gain two skills or an attribute',
      window: 'facingDilemma',
      limit: ONCE_EACH_TURN,
      cost: [{ kind: 'score', points: -5 }],
      steps: [
        {
          kind: 'gain',
          target: 'self',
          of: {
            kind: 'oneOf',
            of: [
              {
                kind: 'copy',
                from: [
                  {
                    of: { kind: 'present', test: [{ types: ['personnel'] }], text: 'a personnel present' },
                    take: { different: 'skill', count: 2 },
                  },
                ],
              },
              {
                kind: 'copy',
                from: [
                  { of: { kind: 'present', test: [{ types: ['personnel'] }], text: 'a personnel present' }, take: { one: 'attribute' } },
                ],
              },
            ],
          },
          until: 'turn',
        },
      ],
    }),
  ]),
  defineCard('Gannet Brooks Undercover Operative', [
    // (#3016) A row of her own, offered for the whole attempt: "(When/While) . . . is attempting a mission" triggers may
    // be used until the end of the mission attempt (Glossary › attempting missions, p. 16). The discard before "to" is
    // the cost (Glossary › actions, p. 15), of a [SF] personnel, an affiliation (#2739). The gain is one skill of the
    // discarded card's, read on its printed card (`costCard`) once the cost is paid (`deferredGain`), as Discreet
    // Inquiry's; no limit, each use costs a card.
    usedInAttempt({
      text: "While this personnel is attempting a mission, you may discard a [SF] personnel from hand to give her one of the discarded personnel's skills until the end of that mission attempt.",
      label: 'Gain a skill',
      cost: [
        {
          kind: 'discard',
          of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'], affiliations: ['starfleet'] }], text: 'a [SF] personnel' },
        },
      ],
      steps: [
        {
          kind: 'gain',
          target: 'self',
          of: { kind: 'copy', from: [{ of: { kind: 'costCard', text: 'the discarded personnel' }, take: { one: 'skill' } }] },
          until: 'attempt',
        },
      ],
    }),
  ]),
  defineCard('Korinas Observer from the Obsidian Order', [
    // (#2826) She is a [Car] Intelligence personnel herself, so the gain reaches her as it does the others present.
    selfGain(
      'While this personnel is facing a dilemma, she and each [Car] Intelligence personnel present adds his or her Cunning to his or her Integrity.',
      {
        span: 'facingDilemma',
        adds: { from: 'cunning', to: 'integrity' },
        to: { affiliation: 'cardassian', skills: [SKILL_INDEX.intelligence] },
      },
    ),
  ]),
];
