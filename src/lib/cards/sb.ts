// The card definitions of SB, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { PERSONNEL_PLUS, usedInAttempt } from './actionAbilities';
import { attributes, others, rowAt, when } from '../modifiers/builders';
import { hasAffiliation, isPersonnel } from '../modifiers/words';
import { missionAbility, REVEALED } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ABOUT_TO_MOVE, modifier, mustCommand, WHILE } from './modifierAbilities';
import { commandedPersonnel, minusPerCommanded } from '../costModels/titles/commanded';
import { core, scoreAtLeast } from '../tableView';
import { costAction } from './costAbilities';
import { inCore, nextPlay, withRows } from '../costModels/rows';
import { personnelWith } from '../costModels/titles/nextOfKind';
import { times } from '../costModels/titles/standingRule';
import { printedHeadquartersRule } from './placeAbilities';
import { preventAboutTo, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { ONCE_EACH_TURN, ONCE_PER_DILEMMA } from '../useLimit';
import { drawPerAffiliationCommanded, losePoints } from '../effectSteps';
import { ordered, resolvedAs, whenPlayed } from './effectAbilities';

export const SB: CardDefinition[] = [
  defineCard('Invasive Transporters', [
    // (#2623) An interrupt's order, used from the hand, which plays it (Execute Orders, p. 10). The player picks one
    // mission, a ship of theirs there, and any number of the Jem'Hadar and equipment at that mission, in its away team or
    // aboard another ship there; they go aboard that ship. A place uses no Range and pays no cost (Glossary › play and
    // place, p. 18). The interrupt then leaves the resolving zone for the bottom of the draw deck.
    ordered({
      text: "Place any number of your Jem'Hadar and equipment at a mission aboard a ship at the same mission. Place this interrupt on the bottom of its owner's deck.",
      cost: [],
      toDeckBottom: true,
      steps: [
        {
          kind: 'place',
          of: {
            kind: 'atOneMission',
            test: [{ types: ['personnel'], species: ["jem'hadar"] }, { types: ['equipment'] }],
            text: "your Jem'Hadar and equipment",
          },
          to: { kind: 'aboardShipThere' },
        },
      ],
    }),
  ]),
  defineCard('A Day Long Remembered', [
    // An interrupt of the hand (#2401), offered for the whole attempt at a mission outside the Alpha Quadrant, one offer
    // per [Kli] personnel of the attempting group. The events of the core are counted when it is played.
    usedInAttempt({
      text: 'When your [Kli] personnel is attempting a non-[AQ] mission, he or she is attributes +1 for each Assault or Maneuver event in your core until the end of that mission attempt (limit +5).',
      label: 'Attributes +1 per Assault or Maneuver event',
      source: 'hand',
      mission: { where: (m) => m.quadrant !== 'a' },
      who: [{ types: ['personnel'], affiliations: ['klingon'] }],
      steps: [
        {
          kind: 'modify',
          target: 'chosenPersonnel',
          changes: PERSONNEL_PLUS(1),
          by: { perCoreCard: [{ types: ['event'], keywords: ['assault', 'maneuver'] }], max: 5 },
        },
      ],
    }),
  ]),
  defineCard('Benjamin Sisko Enlightened Supervisor', [
    // Sisko, [Fed], is +1 himself.
    modifier(
      'While this personnel is present with your [Baj] personnel, each of your [Fed] personnel present is attributes +1.',
      WHILE,
      rowAt(
        'group',
        'group',
        attributes(
          when(
            (c) => isPersonnel(c.target) && hasAffiliation(c.target, 'federation') && others(c, (p) => hasAffiliation(p, 'bajoran')) > 0,
            1,
          ),
        ),
      ),
    ),
  ]),
  defineCard("Keiko O'Brien Pah-Wraith Hostage", [
    // (#2915) A personnel's ability to another personnel present (#2788): offered while she faces a dilemma, once for
    // each [Fed][DS9] personnel present with her (Other Important Rules › Present, p. 13), with no pick: the three
    // skills come in one use, until the end of that dilemma, "no longer being faced" (Glossary › dilemmas, p. 17).
    usedInAttempt({
      text: 'When this personnel is facing a dilemma, you may discard a card from hand to make a [Fed][DS9] personnel present gain Anthropology, Exobiology, and Treachery until the end of that dilemma. You may do this only once each turn.',
      label: 'Gain Anthropology, Exobiology and Treachery',
      window: 'facingDilemma',
      who: [{ types: ['personnel'], affiliations: ['federation'], icons: ['[ds9]'] }],
      limit: ONCE_EACH_TURN,
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      steps: (['Anthropology', 'Exobiology', 'Treachery'] as const).map((skill) => ({
        kind: 'gain' as const,
        target: 'chosenPersonnel' as const,
        of: { kind: 'namedSkill' as const, skill },
        until: 'dilemma' as const,
      })),
    }),
  ]),
  defineCard('Expedient Opportunity', [
    modifier(
      'Plays in your core. When a ship is about to move between missions in different quadrants, do not add 2 to the span total of those missions.',
      ABOUT_TO_MOVE,
      rowAt('core', 'move', { quadrantWaiver: () => true }),
    ),
  ]),
  defineCard('Spiteful Strategy', [
    mustCommand('event', 3, '[Dom]'),
    // "Plays in your core. When an event is played, it is cost +1." A rule of both players: on this table it
    // raises every event the player plays.
    {
      ...costAction(
        'When an event is played, it is cost +1.',
        withRows(
          { title: 'Spiteful Strategy', family: 'standingRule' },
          inCore(({ play, source }) => {
            const n = core(source, { title: 'Spiteful Strategy' }).length;
            return n > 0 && play.type === 'event' ? { cost: play.printed + n, reason: `+${n} on an event${times(n)}` } : null;
          }),
        ),
      ),
      rank: 20,
    },
  ]),
  defineCard('The Die Is Cast', [
    // A response of the core (#2504, part 1 of #2500), offered on a dilemma's pending stop of an unstopped [Car] or
    // [Rom] personnel at a [GQ] mission: the personnel's own slot, the mission of the attempt, as the source is in the
    // core. It prevents the stop for that one personnel (`preventsOne`). The cost is the player's choice of the top two
    // cards of the draw deck, all or nothing, or an event from hand; an option that cannot be paid is not offered.
    // "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma."
    // (Glossary › actions › Response actions, p. 15)
    preventAboutTo(
      'When your [Car] personnel or [Rom] personnel is about to be stopped by a dilemma at a [GQ] mission, you may discard the top two cards of your deck (or an event from hand) to prevent that. You may do this only once each dilemma.',
      'core',
      ['stop'],
      (event, { view }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return (
            !!p && (hasAffiliation(p, 'cardassian') || hasAffiliation(p, 'romulan')) && view.missions[p.missionIndex]?.quadrant === 'g'
          );
        }),
      [
        {
          kind: 'discard',
          of: {
            kind: 'fromHandChoice',
            options: [
              { count: 2, text: 'the top two cards of your deck', drawDeckTop: true },
              { count: 1, test: [{ types: ['event'] }], text: 'an event' },
            ],
          },
        },
      ],
      { preventsOne: true, limit: ONCE_PER_DILEMMA },
    ),
  ]),
  defineCard('Hyperspanner', [
    modifier(
      'While at a [GQ] planet mission, each of your Engineer personnel present gain Anthropology and Geology.',
      WHILE,
      rowAt('group', 'group', {
        skills: {
          gain: ['Anthropology', 'Geology'],
          who: { skill: 'engineer' },
          where: (c) => c.slot?.quadrant === 'g' && c.slot.type === 'p',
        },
      }),
    ),
  ]),
  defineCard('Stakoron II Mine Miszinite', [
    missionAbility(
      'Stakoron II',
      'When a dual dilemma is revealed here, it is cost +1.',
      REVEALED,
      { trigger: 'onDilemmaReveal', reveal: { kind: 'cost', change: 1, dilemma: { kind: 'dual' } } },
      'costModifier',
    ),
  ]),
  defineCard('Stakoron Strait Patrol Shipping Lane', [
    missionAbility(
      'Stakoron Strait',
      'When a dual dilemma is revealed here, it is cost +1.',
      REVEALED,
      { trigger: 'onDilemmaReveal', reveal: { kind: 'cost', change: 1, dilemma: { kind: 'dual' } } },
      'costModifier',
    ),
  ]),
  defineCard('Lwaxana Troi Extraordinary Ambassador', [
    costAction(
      'When you play this personnel, she is cost -1 for each non-[Fed] personnel you command.',
      withRows(
        { title: 'Lwaxana Troi Extraordinary Ambassador', family: 'ownCost' },
        minusPerCommanded(commandedPersonnel({ where: (p) => p.affiliation !== 'federation' }), 'non-[Fed] personnel'),
      ),
    ),
  ]),
  defineCard('Elizabeth Lense Valedictorian', [
    costAction(
      'When you play this personnel, the next [Baj][DS9] personnel you play this turn is cost -2.',
      withRows(
        { title: 'Elizabeth Lense Valedictorian', label: 'Elizabeth Lense', family: 'pendingDiscount' },
        nextPlay({
          label: 'next [Baj][DS9] personnel',
          amount: 2,
          applies: (play) => personnelWith(play, '[ds9]') && !!play.affiliation?.includes('bajoran'),
        }),
      ),
    ),
  ]),
  defineCard('Sarish Rez Ministerial Adjutant', [
    // "When you play this personnel, the next [Fed][DS9] personnel you play this turn is cost -2." The
    // table checks the next play's Affiliation and Icons; the turn ends the discount.
    costAction(
      'When you play this personnel, the next [Fed][DS9] personnel you play this turn is cost -2.',
      withRows(
        { title: 'Sarish Rez Ministerial Adjutant', label: 'Sarish Rez', family: 'pendingDiscount' },
        nextPlay({
          label: 'next [Fed][DS9] personnel',
          amount: 2,
          applies: (play) => play.type === 'personnel' && !!play.affiliation?.includes('federation') && !!play.icons?.includes('[ds9]'),
        }),
      ),
    ),
  ]),
  defineCard("Founders' Homeworld Contingent Refuge", [printedHeadquartersRule('You may play [Dom] cards and equipment at this mission.')]),
  defineCard('Common Enemy', [
    // An interrupt of the hand (#2399), a "While" one. The count is read at the use, over the attempting group, the
    // target's personnel present, and the change keeps it until the end of the attempt, not of the dilemma.
    usedInAttempt({
      text: 'While your personnel is facing a dilemma, count the number of different affiliations among your personnel present. He or she is attributes +1 for each affiliation counted until the end of this mission attempt (limit +8).',
      label: 'Attributes +1 per affiliation',
      window: 'facingDilemma',
      source: 'hand',
      steps: [
        {
          kind: 'modify',
          target: 'chosenPersonnel',
          changes: PERSONNEL_PLUS(1),
          by: { differentAffiliations: 'present', max: 8 },
          until: 'attempt',
        },
      ],
    }),
  ]),
  defineCard('Common Cause', [
    // "Count the number of different affiliations among your personnel, then draw that many cards. Destroy this event."
    // (#2544) The count reads the personnel the player commands as the draw runs, never the brig, and never a stopped
    // personnel: "You cannot use the game text, attributes, icons, or any other characteristic of any of your personnel
    // or ships that are stopped" (Glossary › stopped, p. 20), and the affiliation is its icon. Non-Aligned counts as an
    // affiliation (How the Card Types Fit Together › Affiliations, p. 6). The event then goes to the discard pile, as
    // every resolve model's does: "Some events instruct you to destroy them (place them in your discard pile) after you
    // play them" (Types of Cards › Event, p. 4).
    resolvedAs('Count the number of different affiliations among your personnel, then draw that many cards. Destroy this event.', [
      drawPerAffiliationCommanded(),
    ]),
  ]),
  defineCard('Martok Welcome Presence', [
    // (#2914) The Promise's copy, on himself: all skills, at their levels, and the three attributes of a [DS9] personnel
    // of the discard pile, read on its printed card, until the end of that dilemma. The discard of an interrupt of the
    // hand is the cost, what comes before "to" (Glossary › actions, p. 15); once each turn (`ONCE_EACH_TURN`).
    usedInAttempt({
      text: 'When this personnel is facing a dilemma, you may discard an interrupt from hand to make him gain all skills and attributes on a [DS9] personnel in your discard pile until the end of that dilemma. You may do this only once each turn.',
      label: 'Gain skills and attributes',
      window: 'facingDilemma',
      limit: ONCE_EACH_TURN,
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['interrupt'] }], text: 'an interrupt' } }],
      steps: [
        {
          kind: 'gain',
          target: 'self',
          of: {
            kind: 'copy',
            from: [
              {
                of: { kind: 'discardPile', test: [{ types: ['personnel'], icons: ['[ds9]'] }], text: 'a [DS9] personnel' },
                take: { all: ['skills', 'attributes'] },
              },
            ],
          },
          until: 'dilemma',
        },
      ],
    }),
  ]),
  defineCard("T'Rul Guarded Attache", [
    // A prevent of her own stop or kill (#2846, part 5a-1 of #2764), as Relam's (`self`): the others of the action are
    // still stopped or killed. The cost discards a [DS9] personnel of the hand; once each turn (`ONCE_EACH_TURN`). "In
    // the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma."
    // (Glossary › actions › Response actions, p. 15)
    preventAboutTo(
      'When this personnel is about to be stopped or killed by a dilemma, you may discard a [DS9] personnel from hand to prevent that. You may do this only once each turn.',
      'self',
      ['stop', 'kill'],
      (_event, { view, source }) => !!unstoppedPersonnel(view, source?.id),
      [
        {
          kind: 'discard',
          of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'], icons: ['[ds9]'] }], text: 'a [DS9] personnel' },
        },
      ],
      { self: true, limit: ONCE_EACH_TURN },
    ),
  ]),
  defineCard('Lojal Investigative Ambassador', [
    // (#2903) "lose 5 points to" is the cost, a "may" step with the place after it, as Pemberton's: a Skip of the loss
    // places nothing. "If the cost to play a card or perform an action requires the player to lose points and that player
    // does not have any points, that card cannot be played or that action cannot be taken." (Glossary › lose points,
    // p. 17): the condition reads the score; with 1 to 4 points the loss stops at 0. The player picks up to two [Baj]
    // personnel of the discard pile, which go to a headquarters mission where every one of them could be played
    // (`whereCouldBePlayed`, as Common Ground's place). A place is no play (Glossary › play and place, p. 18), so no cost
    // is paid. The take shows the cards (Glossary › discarding, p. 17).
    whenPlayed(
      'When you play this personnel, you may lose 5 points to take up to two [Baj] personnel from your discard pile and place them on your headquarters mission where they could be played.',
      {
        steps: [
          { ...losePoints(5), may: true },
          {
            kind: 'place',
            of: {
              kind: 'pickedFromSource',
              source: { kind: 'discardPile' },
              upTo: 2,
              test: [{ types: ['personnel'], affiliations: ['bajoran'] }],
              testText: 'up to two [Baj] personnel',
            },
            to: { kind: 'headquarters', whereCouldBePlayed: true },
          },
        ],
        condition: { kind: 'table', ...scoreAtLeast(1) },
        text: 'You may lose 5 points to take up to two [Baj] personnel from your discard pile and place them on your headquarters mission where they could be played.',
      },
    ),
  ]),
];
