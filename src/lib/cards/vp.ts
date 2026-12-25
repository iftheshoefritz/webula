// The card definitions of VP, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, rowAt, when } from '../modifiers/builders';
import { hasSkill, hasWholeIcon, isPersonnel } from '../modifiers/words';
import { presentWithSource, preventAboutTo, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, selfGain } from './modifierAbilities';
import { playDownload, titled } from '../playModels/rows';
import { ordered, resolvedAs, whenPlayed } from './effectAbilities';
import { PERSONNEL_PLUS, triggered, usedInAttempt } from './actionAbilities';
import { triggerRow } from '../triggers/model';
import { discardFromHand, downloadTakes, draw, removeThisFromGame, type DownloadTest } from '../effectSteps';
import { ONCE_EACH_TURN } from '../useLimit';
import { commandedPersonnel, minusPerCommanded } from '../costModels/titles/commanded';
import { costAction, costRule } from './costAbilities';
import { nextPlay, onLimit, withRows } from '../costModels/rows';
import { personnelWith } from '../costModels/titles/nextOfKind';
import { SKILL_INDEX } from '../dilemmaBot/requirements';

// Seven of Nine Notorious Scapegoat's "a [NA] card": the affiliation, no icon (#2739), so a personnel or a ship.
const NON_ALIGNED_CARD: DownloadTest[] = [{ affiliations: ['non-aligned'] }];

export const VP: CardDefinition[] = [
  defineCard('Julian Bashir Displaced Doctor', [
    // "While this personnel is attempting a mission, if he is present with three of your personnel who each have a cost
    // of 2, you may examine the top card of the dilemma stack. If you do, cards you own cannot use their abilities when
    // that dilemma is about to be revealed. You may do this only once each turn." (#2194) The top card is the face-down
    // one of step 3.b, and "When an effect says a player should examine a card, that card is shown only to that player. ... If you are not told
    // where to place the card afterward, return it to where it came from." (Rulebook v4, Glossary › examine, p. 17)
    usedInAttempt({
      text: 'While this personnel is attempting a mission, if he is present with three of your personnel who each have a cost of 2, you may examine the top card of the dilemma stack. If you do, cards you own cannot use their abilities when that dilemma is about to be revealed. You may do this only once each turn.',
      label: 'Examine top dilemma',
      presentWith: { count: 3, test: [{ types: ['personnel'], cost: 2 }] },
      limit: ONCE_EACH_TURN,
      steps: [
        { kind: 'examine', of: { kind: 'dilemmaStack', top: true } },
        { kind: 'cannotUseAbilities', scope: 'examinedAboutToBeRevealed' },
      ],
    }),
  ]),
  defineCard('Elim Garak Federation Agent', [
    modifier(
      'Your Intelligence personnel present are each attributes +1.',
      ALWAYS,
      rowAt('group', 'group', attributes(when(({ target }) => isPersonnel(target) && hasSkill(target, 'intelligence'), 1))),
    ),
  ]),
  defineCard("S'rrel", [
    selfGain('While this personnel is present with your Honor personnel, he is Integrity +2.', {
      span: 'attemptingMission',
      attrs: { integrity: 2 },
      partner: { anyOf: [{ skills: [SKILL_INDEX.honor] }], count: 1 },
    }),
    selfGain('While this personnel is present with your Treachery personnel, he is Strength +2.', {
      span: 'attemptingMission',
      attrs: { strength: 2 },
      partner: { anyOf: [{ skills: [SKILL_INDEX.treachery] }], count: 1 },
    }),
  ]),
  defineCard('Stefan DeSeve Disillusioned Expatriate', [
    // He is a Dissident himself, and is not present with himself.
    selfGain('While this personnel is present with a {Dissident} or a [Fed][Cmd] personnel, he is attributes +1.', {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      partner: { anyOf: [{ traits: ['dissident'] }, { affiliation: 'federation', icons: ['[cmd]'] }], count: 1 },
    }),
  ]),
  defineCard('Jean-Luc Picard Genial Captain', [
    whenPlayed(
      'When you play this personnel, you may download {U.S.S. Enterprise-D}.',
      playDownload('U.S.S. Enterprise-D', titled('U.S.S. Enterprise-D')),
    ),
  ]),
  defineCard('Indebtedness', [
    // "Order - Draw a card and then discard a card from hand. You may do this only once each turn."
    ordered({
      text: 'Draw a card and then discard a card from hand. You may do this only once each turn.',
      cost: [],
      limit: ONCE_EACH_TURN,
      steps: [draw(1), discardFromHand(1)],
    }),
  ]),
  defineCard('Assimilator Rogue Borg Vessel', [
    costAction(
      'When you play this ship, it is cost -1 for each Borg you command (limit 5).',
      withRows(
        { title: 'Assimilator Rogue Borg Vessel', label: 'Assimilator', family: 'ownCost' },
        minusPerCommanded(commandedPersonnel({ species: 'borg' }), 'Borg', 5),
      ),
    ),
  ]),
  defineCard('Surprise Party', [
    // "Plays in your core. You may spend an additional counter each turn." The table checks it: +1 to the
    // limit of the turn while a copy is in the core, one grant however many copies.
    {
      ...costRule(
        'You may spend an additional counter each turn.',
        withRows({ title: 'Surprise Party', family: 'limit' }, onLimit('core', { grant: () => ({ amount: 1, reason: 'in your core' }) })),
      ),
      rank: 10,
    },
  ]),
  defineCard('Common Purpose', [
    // "Stop any number of your personnel, then count the number of different affiliations among those
    // personnel. Spend that many additional counters this turn." The printed cost, and a choice of the
    // personnel to stop (#1712): the table counts their affiliations and raises this turn's limit by it.
    // Each personnel has one printed affiliation.
    costRule('Spend that many additional counters this turn.', {
      family: 'limit',
      playCost: (play) => ({
        cost: play.printed,
        reason: 'stop personnel: +1 counter per affiliation',
        choice: { label: 'Stop personnel…', personnel: 'stopAffiliations' },
      }),
    }),
    // "Stop any number of your personnel, then count the number of different affiliation among those personnel. Spend
    // that many additional counters this turn. Remove this event from the game." (#2545) The clause quotes the whole text
    // of the VP printing, the first row of the title, since a clause is one run of the card's text; the SB printing says
    // "affiliations", the same rule. The stop, the count and the spend are the play's choice of the cost rule above
    // (`choosePersonnelState`), made while the event is in the resolving zone; "any number" lets the player decline it.
    // The resolve model's one stage is a confirm, Remove, after that choice: the event then leaves the resolving zone
    // removed from the game, "do not place it in any discard pile. Instead, separate it from all other cards in the
    // game." (Glossary › remove from the game, p. 19). Until Remove, Cancel refunds the play; one undo takes the removal
    // back.
    resolvedAs(
      'Stop any number of your personnel, then count the number of different affiliation among those personnel. Spend that many additional counters this turn. Remove this event from the game.',
      [removeThisFromGame()],
    ),
  ]),
  defineCard('Shelley', [
    costAction(
      'When you play this personnel, the next [AU][TNG] or [Pa][TNG] personnel you play this turn is cost -3.',
      withRows(
        { title: 'Shelley', family: 'pendingDiscount' },
        nextPlay({
          label: 'next [AU][TNG] or [Pa][TNG] personnel',
          amount: 3,
          applies: (play) => personnelWith(play, '[au]', '[tng]') || personnelWith(play, '[pa]', '[tng]'),
        }),
      ),
    ),
  ]),
  defineCard('Selar Frontier Physician', [
    selfGain('While this personnel is attempting a planet mission, she gains Programming.', {
      span: 'attemptingMission',
      skills: ['Programming'],
      mission: { missiontype: 'p' },
    }),
  ]),
  defineCard('Kathryn Janeway Mindful Keeper', [
    // A prevent of the table (#2846, part 5a-1 of #2764), offered on a dilemma's pending stop of at least one unstopped
    // [Voy] personnel of a printed cost of 1 or less present with her (`presentWithSource`). "Any number … prevent
    // that" is the stop of those personnel alone (`preventsEach`): the others of the action are still stopped. The cost
    // stops her (`stop` of `thisCard`), refused when she is stopped; she costs 2, so she is never one of those she
    // prevents for. "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the
    // dilemma." (Glossary › actions › Response actions, p. 15)
    preventAboutTo(
      'When any number of your [Voy] personnel present with a cost of 1 or less are about to be stopped by a dilemma, you may stop this personnel to prevent that.',
      'table',
      ['stop'],
      (event, { view, source }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && p.id !== source?.id && presentWithSource(view, source, p.id) && hasWholeIcon(p, '[voy]') && p.cost <= 1;
        }),
      [{ kind: 'stop', of: { kind: 'thisCard' } }],
      { preventsEach: true },
    ),
  ]),
  defineCard('Worf Chief of Security', [
    // A prevent of the table (#2847, part 5a-2 of #2764), offered on a dilemma's pending stop of another unstopped [TNG]
    // personnel present with him (`presentWithSource`), for the one the use names (`preventsOne`). "Instead" is
    // modelled as Williams Starfleet Commander's cost: the use stops him (`stop` of `thisCard`), refused when he is
    // stopped, since the row's `instead: 'stop'` replaces the stop of the same personnel only. "Only the word "prevent"
    // will prevent a dilemma effect from occurring in the first place" (Glossary › instead, p. 17). "In the case of
    // dilemmas, "prevent" response actions can be taken before or after any action of the dilemma." (Glossary ›
    // actions › Response actions, p. 15)
    preventAboutTo(
      'When your [TNG] personnel present is about to be stopped by a dilemma, you may stop this personnel instead.',
      'table',
      ['stop'],
      (event, { view, source }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && p.id !== source?.id && presentWithSource(view, source, p.id) && hasWholeIcon(p, '[tng]');
        }),
      [{ kind: 'stop', of: { kind: 'thisCard' } }],
      { preventsOne: true },
    ),
  ]),
  defineCard('Benjamin Sisko Preserving History', [
    // A prevent of the table (#2864, part 1 of #2805), offered on a pending stop by a dilemma that requires a skill
    // (`dilemmaRequiresSkill` of the event) of at least one other unstopped personnel of a printed cost of 2 present with
    // him (`presentWithSource`). The use names up to three of those (`preventsUpTo`); the others of the action are still
    // stopped. The cost stops him (`stop` of `thisCard`), refused when he is stopped. "In the case of dilemmas,
    // "prevent" response actions can be taken before or after any action of the dilemma." (Glossary › actions ›
    // Response actions, p. 15)
    preventAboutTo(
      'When any number of your personnel who each have a cost of 2 present are about to be stopped by a dilemma that requires a skill, you may stop this personnel to prevent up to three of those personnel from being stopped.',
      'table',
      ['stop'],
      (event, { view, source }) =>
        event.dilemmaRequiresSkill === true &&
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && p.id !== source?.id && presentWithSource(view, source, p.id) && p.cost === 2;
        }),
      [{ kind: 'stop', of: { kind: 'thisCard' } }],
      { preventsUpTo: 3 },
    ),
  ]),
  defineCard('Gabriel Bell American Hero', [
    // (#2974, 10c-1 of #2844) A prevent of his own (`self`) pending stop or kill by a dilemma, while he is unstopped:
    // "You cannot use the game text … of any of your personnel … that are stopped" (Glossary › stopped, p. 20). "Instead"
    // does not prevent in the rulebook's sense (Glossary › instead, p. 17), but as Delegated Assignment's row (sw.ts) it is
    // kept on a prevent, so that the Resolve skips him. The cost places him in the discard pile, a place and not a
    // discard (Glossary › play and place, p. 18), and the step makes each personnel the player commands of printed cost
    // exactly 2 +1 on `turnTimed`; he is no longer among them.
    preventAboutTo(
      "When this personnel is about to be stopped or killed by a dilemma, you may place him in his owner's discard pile instead to make each of your personnel who costs 2 attributes +1 until the end of the turn.",
      'table',
      ['stop', 'kill'],
      (_event, { view, source }) => !!unstoppedPersonnel(view, source?.id),
      [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'discardPile' } }],
      {
        self: true,
        steps: [
          {
            kind: 'modify',
            of: { kind: 'commandedPersonnel', test: [{ types: ['personnel'], cost: 2 }] },
            changes: PERSONNEL_PLUS(1),
            text: 'make each of your personnel who costs 2 attributes +1 until the end of the turn',
          },
        ],
      },
    ),
  ]),
  defineCard('Opaka Healer', [
    // (#2826) "May": each of them counts the higher of its two attributes, and the player taps nothing.
    selfGain(
      'While this personnel is attempting a [GQ] mission, each Kai, Prylar, and Vedek at that mission may meet Cunning and Strength requirements of that mission using Integrity.',
      {
        span: 'attemptingMission',
        mission: { quadrant: 'g' },
        meets: {
          required: ['cunning', 'strength'],
          by: 'integrity',
          who: [{ traits: ['kai'] }, { traits: ['prylar'] }, { traits: ['vedek'] }],
          each: true,
          missionOnly: true,
        },
      },
    ),
  ]),
  defineCard('Seven of Nine Notorious Scapegoat', [
    // (#3071) A "may" row of the personnel on the table, offered at the start of the player's turn ("1. Start of Turn",
    // Turn Sequence, p. 8) while the hand holds a [NA] card. A place, no discard and no play (Glossary › play and place,
    // p. 18).
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of your turn, you may place a [NA] card from hand on the bottom of your deck.',
        'table',
        { kind: 'turnStarted', where: (_event, { view }) => view.hand.some((c) => downloadTakes({ test: NON_ALIGNED_CARD }, c.row)) },
        [
          {
            kind: 'place',
            of: { kind: 'fromHand', count: 1, test: NON_ALIGNED_CARD, text: 'a [NA] card' },
            to: { kind: 'drawDeckBottom' },
          },
        ],
        { may: true },
      ),
    ),
  ]),
];
