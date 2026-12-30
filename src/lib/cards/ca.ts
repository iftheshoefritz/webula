// The card definitions of CA, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import {
  beginCombat,
  beginEngagement,
  changeDraw,
  chooseOne,
  download,
  draw,
  drawPerUser,
  drawToSpend,
  eachPlayerDraws,
  examineReplace,
  exchangeWithPileTop,
  facedDilemmaOvercome,
  nameCard,
  removeEachFromDiscard,
  shuffle,
} from '../effectSteps';
import type { DownloadTest } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { attemptingPersonnelAt, commands, type Condition } from '../tableView';
import { attributes, completedCount, others, rowAt, toPlay, when, inRegion, movesBetween, subtractWhen } from '../modifiers/builders';
import { counted, type AmountContext } from '../modifiers/model';
import { hasAffiliation, hasWord, isPersonnel } from '../modifiers/words';
import { missionAbility, scoreOnComplete } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, mustCommand, PLAYED, selfGain, ABOUT_TO_MOVE, WHILE } from './modifierAbilities';
import { killedAtEndOfTurn } from '../triggers/titles/delayed';
import { ONCE_EACH_TURN, ONCE_PER_DILEMMA } from '../useLimit';
import { PERSONNEL_PLUS, triggered, usedInAttempt } from './actionAbilities';
import { discardACard, otherSpeciesHere, playDownload } from '../playModels/rows';
import { ordered, whenPlayed } from './effectAbilities';
import { costAction } from './costAbilities';
import { commandedPersonnel, minusPerCommanded, minusPerEvent } from '../costModels/titles/commanded';
import { inCore, withRows } from '../costModels/rows';
import type { CostMission } from '../costModels/model';
import { shipOf } from '../costModels/titles/ownCostPlace';
import { rowCardTitleOf } from '../cardTitle';
import { headquartersSlots } from '../playPlaces/headquarters';
import { hasIcon, titleMatches } from '../playPlaces/words';
import { noOtherHeadquartersRule, printedHeadquartersRule } from './placeAbilities';
import { coverUserPasses } from '../triggers/titles/completion';
import { presentWithSource, preventAboutTo, preventRevealed, stoppableFacingDilemma, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { copyOvercomeAtYourMission, facingPasses } from '../triggers/titles/reveal';
import { killedPersonnelPasses } from '../triggers/titles/killed';

// "When you are about to play a [Bor] personnel at your Unicomplex, …" (Regeneration Alcoves): its place and its cost.
const ALCOVES =
  'When you are about to play a [Bor] personnel at your Unicomplex, you may discard the top card of your deck to play that personnel aboard your [Bor] ship instead.';

// The non-Bajorans present with Tahna Los.
const nonBajorans = (c: AmountContext) => others(c, (p) => !hasWord(p.row?.species, 'bajoran'));

// You Could Be Invaluable's play requirement (#2619): two unstopped [Fed][Maq] personnel.
const YOU_COULD_BE_INVALUABLE_REQUIREMENT: Condition = commands(
  commandedPersonnel({ affiliation: 'federation', icon: '[maq]' }),
  '[Fed][Maq] personnel',
  { min: 2, text: 'you must command two [Fed][Maq] personnel' },
);

// Cultist Attack's play requirement (#2639): an unstopped [Baj] personnel with the skill Treachery. [Baj] is the
// affiliation, which the card data's Icons column does not hold.
const CULTIST_ATTACK_REQUIREMENT: Condition = commands(
  commandedPersonnel({ affiliation: 'bajoran', skill: 'treachery' }),
  '[Baj] Treachery personnel',
  {
    text: 'you must command a [Baj] Treachery personnel',
  },
);

// The Will of the Collective's group (#2654): "your [Bor] personnel", and its part of "If you win" done by hand.
const BORG_PERSONNEL: DownloadTest[] = [{ types: ['personnel'], affiliations: ['borg'] }];
const WILL_OF_THE_COLLECTIVE_BY_HAND =
  "randomly select an opponent's personnel involved, take command of that personnel, and place him or her aboard your [Bor] ship at that mission";

export const CA: CardDefinition[] = [
  // (#2927) The replacement as Rura Penthe Escape Gulag's: the bot reads it during an attempt whose every unstopped
  // attempting personnel is Borg (`replacedRequirementsOf`). "Making it worth 35 points" during that same attempt, by the
  // same test (`requirementRules.ts` imports the card definitions, so this file cannot import it): read
  // where the table view builds its missions (`pointsChangeOf`), the change from the printed points to 35, so the point
  // box and every "worth 40 or more" reader read 35 until the attempt ends. Another card's change of its points adds to
  // the 35. Scoring stays manual. The affiliation line, "Any affiliation (except [Bor]) may attempt this mission.", is not
  // modelled.
  defineCard('Grid 986 Destroy Transwarp Hub', [
    missionAbility(
      'Grid 986',
      'Your [Bor] personnel may attempt this mission, making it worth 35 points and replacing its requirements during that attempt with Engineer, Programming, 2 Security, and Cunning>34.',
      ALWAYS,
      {
        trigger: 'requirements',
        requirements: { kind: 'replace', icon: '[bor]', affiliation: 'borg', skills: 'Engineer, Programming, 2 Security, and Cunning>34' },
      },
    ),
    modifier(
      'Your [Bor] personnel may attempt this mission, making it worth 35 points and replacing its requirements during that attempt with Engineer, Programming, 2 Security, and Cunning>34.',
      WHILE,
      rowAt('mission', 'self', {
        points: ({ view, slot }) => {
          const attempting = attemptingPersonnelAt(view, slot.index);
          return attempting.length && attempting.every((p) => hasAffiliation(p, 'borg')) ? 35 - slot.points : 0;
        },
      }),
    ),
  ]),
  defineCard('Analyze', [
    // An interrupt (#2621, batch 13a of #2361), offered from the hand while the faced dilemma's Resolve is about to
    // return it to the dilemma pile (`aboutToReturn`) and an unstopped [Bor] personnel (of the Borg affiliation, as Adapt
    // reads the icon) faces it. The event holds only in a bot game, where the dilemma is the bot's, so it is "an
    // opponent's dilemma" (#2242). No cost. "overcome that dilemma instead": the place beneath the attempted mission, with
    // no pick, replaces the return (`game/place.ts`). "A dilemma being placed beneath a mission for any reason is being
    // overcome" (Glossary › dilemmas, p. 17).
    triggered(
      { when: 'dilemma.aboutToReturn' },
      triggerRow(
        "When an opponent's dilemma that your [Bor] personnel is facing is about to be returned to its owner's dilemma pile, overcome that dilemma instead.",
        'hand',
        {
          kind: 'aboutToReturn',
          where: (event, { view }) =>
            event.personnel.some((c) => {
              const p = unstoppedPersonnel(view, c.id);
              return !!p && hasAffiliation(p, 'borg');
            }),
        },
        [facedDilemmaOvercome()],
        { may: true },
      ),
    ),
  ]),
  defineCard('Adapt', [
    // An interrupt (#2397, batch 1 of #2361): a prevent of the whole revealed dilemma (`preventRevealed`), offered from
    // the hand while an unstopped [Bor] personnel (of the Borg affiliation, as `mustCommand` reads the icon) faces it and a card with its card title is beneath one of the player's
    // missions. "Response actions triggered "when" personnel are "facing a dilemma" can only be used once per dilemma."
    // (Glossary › actions, p. 15) Optional, as every interrupt: "All interrupt response actions are optional." (p. 15)
    // The use plays Adapt to the discard pile and records the prevention on the reveal, so the bot's Resolve overcomes
    // the dilemma with no effect and puts it beneath the mission.
    preventRevealed(
      'When your [Bor] personnel is facing a dilemma, if a copy of that dilemma is overcome at a mission you command, prevent and overcome that dilemma.',
      'hand',
      (event, context) => facingPasses((p) => hasAffiliation(p, 'borg'))(event, context) && copyOvercomeAtYourMission(event, context),
      { may: true },
    ),
  ]),
  // "At the end of each of your turns" (#2190), mandatory: the name is kept on the event (`named`), and a second end of
  // the turn replaces it. "When an opponent plays that card, score 10 points." does nothing here: the solo table has no
  // opponent who plays a card, and the bot plays none. The play requirement is not modelled.
  defineCard('Sensing a Trap', [
    triggered(
      { turn: 'end' },
      triggerRow('At the end of each of your turns, name a card.', 'core', { kind: 'turnEnding' }, [nameCard({ kind: 'cardTitle' })]),
    ),
  ]),
  defineCard('Borg Queen Guardian of the Hive', [
    // A "While … facing a dilemma" action (#2085). A Drone is a personnel with the keyword Drone (67 rows of the card
    // data, every one a personnel), never a name: Seven of Nine Reclaimed Drone has none. The replace carries the
    // dilemma's pending effects to the replacement (Glossary › replace, p. 19, quoted in `src/lib/attemptAbilities`),
    // and "Place the Drone you replaced in their owner's discard pile" is part of the same step.
    usedInAttempt({
      text: "While this personnel is facing a dilemma, you may replace your Drone present with a Drone from your discard pile. Place the Drone you replaced in their owner's discard pile. You may do this only once each dilemma.",
      label: 'Replace a Drone',
      window: 'facingDilemma',
      limit: ONCE_PER_DILEMMA,
      steps: [{ kind: 'replace', keyword: 'Drone' }],
    }),
  ]),
  defineCard('Xhosa', [
    modifier(
      'When this ship is about to move between a {Region: Badlands} mission and a non-Region: Badlands mission, subtract 1 from the Range required.',
      ABOUT_TO_MOVE,
      rowAt(
        'moveShip',
        'move',
        subtractWhen(
          (m) =>
            movesBetween(
              m,
              (c) => inRegion(c, 'badlands'),
              (c) => !inRegion(c, 'badlands'),
            ),
          1,
        ),
      ),
    ),
  ]),
  defineCard('Computation Drone', [
    modifier(
      'Each of your other Borg present is Cunning +1.',
      ALWAYS,
      rowAt('group', 'group', {
        cunning: when(({ source, target }) => target.id !== source.id && isPersonnel(target) && hasWord(target.row?.species, 'borg'), 1),
      }),
    ),
  ]),
  defineCard('Tahna Los Voice of the Kohn-Ma', [
    // Bajoran is the species.
    modifier(
      'This personnel is Integrity -1 and Strength +1 for each non-Bajoran present (limit -3/+3).',
      ALWAYS,
      rowAt('self', 'self', {
        integrity: counted(nonBajorans, -1, -3),
        strength: counted(nonBajorans, 1, 3),
      }),
    ),
  ]),
  defineCard('Norah Satie Starfleet Investigator', [
    modifier(
      'For each mission you have completed, this personnel is attributes +1.',
      ALWAYS,
      rowAt(
        'self',
        'self',
        attributes(({ view }) => completedCount(view)),
      ),
    ),
  ]),
  defineCard("Ikat'ika Honorable Warrior", [
    usedInAttempt({
      text: 'While this personnel is attempting a mission, you may make him attributes +2 until the end of this mission attempt. If you do this, he is killed at the end of this turn. You may do this only once each turn.',
      label: 'Attributes +2',
      limit: ONCE_EACH_TURN,
      steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(2) }, { kind: 'killAtEndOfTurn' }],
    }),
    killedAtEndOfTurn(0),
  ]),
  defineCard('Idran System Survey Star System', [
    scoreOnComplete(
      'Idran System',
      'When you complete this mission, if your personnel completing it have Acquisition, Diplomacy, or Treachery, score 5 points.',
      {
        kind: 'involvedSkills',
        anyOf: [
          { skill: 'acquisition', count: 1 },
          { skill: 'diplomacy', count: 1 },
          { skill: 'treachery', count: 1 },
        ],
      },
      5,
    ),
  ]),
  defineCard('Gelyan Moon Harness Omega Particle', [
    missionAbility(
      'Gelyan Moon',
      'Your [Fed] personnel may attempt this mission, replacing its requirements during that attempt with Engineer, Medical, Officer, Physics, Science, Security, Transporters, and Cunning>48.',
      ALWAYS,
      {
        trigger: 'requirements',
        requirements: {
          kind: 'replace',
          icon: '[fed]',
          affiliation: 'federation',
          skills: 'Engineer, Medical, Officer, Physics, Science, Security, Transporters, and Cunning>48',
        },
      },
    ),
  ]),
  // As Gelyan Moon: the card data names the affiliation of a [Dom] personnel "Dominion".
  defineCard('Internment Camp 371 Rescue Prisoners of War', [
    missionAbility(
      'Internment Camp 371',
      'Your [Dom] personnel may attempt this mission, replacing its requirements during that attempt with Exobiology, Leadership, Security, Treachery, and Strength>32.',
      ALWAYS,
      {
        trigger: 'requirements',
        requirements: {
          kind: 'replace',
          icon: '[dom]',
          affiliation: 'dominion',
          skills: 'Exobiology, Leadership, Security, Treachery, and Strength>32',
        },
      },
    ),
  ]),
  defineCard('Kira Nerys Reformed Collaborator', [whenPlayed('When you play this personnel, discard a card from hand.', discardACard())]),
  defineCard('Odo Wayward Link', [
    whenPlayed('When you play this personnel, discard a card from hand.', discardACard()),
    // A prevent of the table (#2851), offered on a dilemma's pending kill of an unstopped Bajoran (the species) present
    // with him (`presentWithSource`), for that one personnel (`preventsOne`). "Stop him or her and this personnel" is the
    // cost: Odo's stop, then that personnel's (`instead: 'stop'` with `insteadIsCost`, as Borg Nanoprobes'). Either who
    // cannot be stopped cannot pay it (Glossary › actions › Effects, p. 15).
    preventAboutTo(
      'When your Bajoran present is about to be killed by a dilemma, you may stop him or her and this personnel to prevent that.',
      'table',
      ['kill'],
      (event, { view, source }) =>
        stoppableFacingDilemma(view, source?.id) &&
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return (
            !!p &&
            p.id !== source?.id &&
            hasWord(p.row?.species, 'bajoran') &&
            presentWithSource(view, source, p.id) &&
            stoppableFacingDilemma(view, p.id)
          );
        }),
      [{ kind: 'stop', of: { kind: 'thisCard' } }],
      { preventsOne: true, instead: 'stop', insteadIsCost: true },
    ),
  ]),
  defineCard('Quark Resistance Informant', [whenPlayed('When you play this personnel, discard a card from hand.', discardACard())]),
  defineCard('Rom Undercover Spy', [
    whenPlayed('When you play this personnel, discard a card from hand.', discardACard()),
    // The card data misspells Engineer "Enginner": the clause quotes it as printed, and the row reads Engineer.
    selfGain('While this personnel is present with your Dissident, he gains Astrometrics, Enginner, and Programming.', {
      span: 'attemptingMission',
      skills: ['Astrometrics', 'Engineer', 'Programming'],
      partner: { anyOf: [{ traits: ['dissident'] }], count: 1 },
    }),
  ]),
  defineCard('Tora Ziyal Beloved Daughter', [whenPlayed('When you play this personnel, discard a card from hand.', discardACard())]),
  defineCard('Mavek Science Officer', [
    // "When you play this personnel, if your non-Cardassian is at this mission, you may download an equipment."
    whenPlayed('When you play this personnel, if your non-Cardassian is at this mission, you may download an equipment.', {
      ...playDownload('an equipment', { types: ['equipment'] }),
      condition: otherSpeciesHere('cardassian', 'Cardassian'),
    }),
  ]),
  defineCard('Founder Leader Forbidding Judge', [
    whenPlayed('When you play this personnel, you may download a Changeling.', playDownload('a Changeling', { species: ['changeling'] })),
  ]),
  defineCard('Jorem', [
    costAction(
      'When you play this personnel, for each Assault event you command, he is cost -1.',
      withRows({ title: 'Jorem', family: 'ownCost' }, minusPerEvent('assault', 'Assault')),
    ),
  ]),
  defineCard('Mullen', [
    costAction(
      'When you play this personnel, for each Maneuver event you command, he is cost -1.',
      withRows({ title: 'Mullen', family: 'ownCost' }, minusPerEvent('maneuver', 'Maneuver')),
    ),
  ]),
  defineCard('Nerot', [
    costAction(
      'When you play this personnel, for each Punishment event you command, he is cost -1.',
      withRows({ title: 'Nerot', family: 'ownCost' }, minusPerEvent('punishment', 'Punishment')),
    ),
  ]),
  defineCard("Founders' Homeworld Home of the Great Link", [
    printedHeadquartersRule('You may play [Dom] cards, [NA] cards, and equipment at this mission.'),
  ]),
  defineCard('Mouth of the Wormhole Terok Nor', [
    printedHeadquartersRule('You may play [TN] cards, [NA] cards, and equipment at this mission.'),
  ]),
  defineCard('Unicomplex Root of the Hive Mind', [
    printedHeadquartersRule('You may play [Bor] cards and equipment at this mission.'),
    noOtherHeadquartersRule('You cannot command another Headquarters mission.'),
  ]),
  defineCard('Regeneration Alcoves', [
    // "Plays in your core." (#2481) The place: while it is in the core, a [Bor] personnel that the player's Unicomplex
    // admits ("You may play [Bor] cards and equipment at this mission.") may be played into the crew of any [Bor] ship
    // the player has, wherever it is. "Personnel, Ships, and Equipment are played at a headquarters mission if that
    // mission's game text allows those cards to be played there." (Playing and Drawing Cards › Playing Specific Kinds
    // of Cards, p. 9) Like every place it only warns: the discard is the cost choice below, not a step of the play.
    {
      clause: ALCOVES,
      is: 'continuous',
      opens: { when: 'play.declared' },
      model: {
        concern: 'place',
        row: {
          grants: (card, table, add) => {
            if (!hasIcon(card, '[Bor]') || !headquartersSlots(table, card).some((i) => titleMatches(table.slots[i].mission, 'Unicomplex')))
              return;
            for (const ship of table.slots.flatMap((s) => s.ships)) if (hasIcon(ship.card, '[Bor]')) add.crew(ship.id);
          },
        },
      },
    },
    // The discard (#2481): a play of a [Bor] personnel into a [Bor] ship's crew away from Unicomplex, while the player
    // commands Unicomplex, offers "discard the top card of your deck" at the printed cost, as Type III Galor offers its
    // discard; only while the draw deck holds a card. At Unicomplex its own rule lets the personnel board.
    costAction(
      ALCOVES,
      withRows(
        { title: 'Regeneration Alcoves', family: 'ownCost' },
        inCore(({ play, facts }) => {
          const ship = play.type === 'personnel' ? shipOf(play, facts) : undefined;
          const unicomplex = (m: CostMission | undefined) => !!m && rowCardTitleOf({ title: m.cardTitle, name: m.name }) === 'unicomplex';
          return ship &&
            hasWord(play.affiliation, 'borg') &&
            hasWord(ship.affiliation, 'borg') &&
            (facts.missions ?? []).some(unicomplex) &&
            !unicomplex(facts.missions?.[play.missionIndex ?? -1]) &&
            (facts.drawDeckTop ?? []).length > 0
            ? {
                cost: play.printed,
                reason: 'aboard a [Bor] ship if you discard the top card of your deck',
                choice: { label: 'Discard the top card: aboard a [Bor] ship', cost: play.printed, discardTop: 1 },
              }
            : null;
        }),
      ),
    ),
  ]),
  defineCard('Seven of Nine Representative of the Hive', [
    selfGain('While this personnel is facing a dilemma, she is Strength +2 and gains Security.', {
      span: 'facingDilemma',
      attrs: { strength: 2 },
      skills: ['Security'],
    }),
  ]),
  defineCard('Seven of Nine Part of the Greater Whole', [
    // (#3052) "Drone" is a keyword. A Drone of her away team or crew, never she: "it is present with any other personnel
    // and equipment aboard the same ship" (Other Important Rules › Present, p. 13). The payment records the Drone's printed
    // cost (`placedCost`), which the draw counts after he has left play.
    ordered({
      text: "Place your Drone present on the bottom of his or her owner's deck to draw a number of cards equal to that Drone's cost.",
      cost: [
        {
          kind: 'place',
          of: { kind: 'present', types: ['personnel'], test: [{ keywords: ['drone'] }], text: 'your Drone present', recordCost: true },
          to: { kind: 'drawDeckBottom' },
        },
      ],
      steps: [{ kind: 'draw', count: { kind: 'recordedCost', of: 'placedCost' } }],
    }),
  ]),
  defineCard('Weyoun Instrument of the Founders', [
    selfGain('While this personnel is present with a Founder, he is attributes +2 and gains Security.', {
      span: 'attemptingMission',
      attrs: { integrity: 2, cunning: 2, strength: 2 },
      skills: ['Security'],
      partner: { anyOf: [{ traits: ['founder'] }], count: 1 },
    }),
  ]),
  // (#2269) "Uses a skill to complete a mission": he is a user of the completion's cover (`cover: 'user'`), which the
  // completion then asks the player for.
  defineCard('Weyoun Loyal Subject of the Dominion', [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When this personnel uses a skill to complete a mission, you may draw a card.',
        'table',
        { kind: 'missionCompleted', cover: 'user' },
        [draw(1)],
        {
          may: true,
        },
      ),
    ),
  ]),
  defineCard('Damar Useful Adjutant', [
    // Rulebook v4, Glossary › attempting missions, p. 16: "2. Draw Dilemmas a. "When . . . about to draw dilemmas"
    // triggers process." (#2152)
    // "subtract one from the number he or she can draw": the draw only, as the card reads; the total cost stays (the
    // owner's call on #2086, unlike I Don't Like to Lose, which names both). Solo or bot: the opponent draws.
    triggered(
      { when: 'attempt.aboutToDrawDilemmas' },
      triggerRow(
        'When an opponent is about to draw dilemmas, if this personnel is attempting a mission, you may discard a card from hand to subtract one from the number he or she can draw. You may do this only once each turn.',
        'table',
        { kind: 'aboutToDrawDilemmas', self: true },
        [changeDraw(-1)],
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }], limit: ONCE_EACH_TURN },
      ),
    ),
  ]),
  defineCard("I Don't Like to Lose", [
    // Rulebook v4, Glossary › attempting missions, p. 16: "2. Draw Dilemmas a. "When . . . about to draw dilemmas"
    // triggers process." (#2152)
    // The player's own dilemma pile: in a solo game the player draws for the opponent; in a bot game it would be the
    // bot's card, so the row does not listen there.
    triggered(
      { when: 'attempt.aboutToDrawDilemmas' },
      triggerRow(
        'When you are about to draw dilemmas, you may discard a card from hand to subtract up to three dilemmas from the number of dilemmas you may draw and add that same number to the total cost you may spend on dilemmas.',
        'core',
        { kind: 'aboutToDrawDilemmas', where: (event) => event.bot !== true },
        drawToSpend(3),
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }] },
      ),
    ),
  ]),
  defineCard('The Trial Never Ended', [
    // "Plays in your core." (#2170, part C of #2087) Rulebook v4, Glossary › attempting missions, p. 16: "4. Overcoming Dilemmas a. After all
    // dilemma actions are processed, if the Active Player has not been instructed to place it somewhere, it is
    // overcome." The row answers that overcome before it happens, at its own step, so no "when overcome" row hears it.
    // Not a prevent: the exchange replaces the overcome. "Only the word "prevent" will prevent a dilemma effect from
    // occurring in the first place" (Glossary › instead, p. 17). The destroy is the use's cost. In a bot game the faced
    // dilemma is the bot's, and the table's dilemma pile its owner's; in a solo game the player draws the opponent's
    // dilemmas from the table's dilemma pile. The new dilemma is overcome with no offer of its own (#2087, answer 5).
    triggered(
      { when: 'dilemma.aboutToOvercome' },
      triggerRow(
        "When a dilemma is about to be overcome, you may destroy this event to exchange that dilemma with the top card of its owner's dilemma pile. (The new dilemma is overcome.)",
        'core',
        { kind: 'aboutToOvercome' },
        [exchangeWithPileTop()],
        { may: true, useCost: [{ kind: 'destroy', of: { kind: 'thisCard' } }] },
      ),
    ),
  ]),
  // (#2283) Only "you may draw a card", one for each Vorta of the cover's users (`cover: 'any'`): the opponent's discard
  // has no subject in a game by hand, and the bot keeps no hand.
  defineCard('Building a Bridge', [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When you complete a mission, for each Vorta that used any of his or her skills to complete that mission, each opponent discards a card from hand and you may draw a card.',
        'core',
        { kind: 'missionCompleted', cover: 'any', where: coverUserPasses([{ species: ['vorta'] }]) },
        [drawPerUser([{ species: ['vorta'] }])],
        { may: true },
      ),
    ),
  ]),
  defineCard('The Founder is Wise', [
    // An interrupt of the hand (#2598), with no cost. Attributes +2 and the copy go to the same Vorta, until the end of
    // that dilemma; offered only while a Founder (the keyword) present gives a value (`gainPickable`).
    usedInAttempt({
      text: 'When your Vorta is facing a dilemma, he or she is attributes +2 and gains all skills on one of your Founders present. This effect lasts until the end of that dilemma.',
      label: 'Attributes +2 and skills',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ species: ['vorta'] }],
      steps: [
        { kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(2) },
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: {
            kind: 'copy',
            from: [
              {
                of: { kind: 'present', test: [{ keywords: ['founder'] }], text: 'one of your Founders present' },
                take: { all: ['skills'] },
              },
            ],
          },
          until: 'dilemma',
        },
      ],
    }),
  ]),
  // #2461: "personnel you command but do not own" (Play and Draw Cards › Important Game Terms, p. 9). A stopped
  // personnel meets no "for each … you command" (#1751), so both count the unstopped ones only, as The Perfect Tool does.
  defineCard('One With the Borg', [
    mustCommand('event', 3, '[Bor]'),
    // The cost destroys this event; the score is no "may", once the cost is paid.
    ordered({
      text: 'Destroy this event to score 5 points for each personnel you command but do not own.',
      cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
      steps: [{ kind: 'score', points: 5, perPersonnelOf: { kind: 'commandedNotOwned' } }],
    }),
  ]),
  defineCard('Acclimation Drone', [
    costAction(
      'When you play this personnel, for each personnel you command but do not own, this personnel is cost -1.',
      withRows(
        { title: 'Acclimation Drone', family: 'ownCost' },
        minusPerCommanded(commandedPersonnel({ where: (p) => !!p.notOwned }), 'personnel you command but do not own'),
      ),
    ),
  ]),
  defineCard("We're Everywhere", [
    // An interrupt (#2637, batch 13b-2 of #2361), offered from the hand when a personnel with the keyword Shape-shifter
    // is killed, read from its printed card in the discard pile. Only a dilemma Resolve's `kill` is a kill on this
    // table. The download goes to the hand and shuffles the deck (Play and Draw Cards › Download, p. 9). "All interrupt
    // response actions are optional." (Glossary › actions › Response actions, p. 15)
    triggered(
      { when: 'killed' },
      triggerRow(
        'When your Shape-shifter is killed, download a Shape-shifter.',
        'hand',
        { kind: 'killed', where: killedPersonnelPasses([{ keywords: ['shape-shifter'] }]) },
        [download(1, 'a Shape-shifter', [{ keywords: ['shape-shifter'] }]), shuffle()],
        { may: true },
      ),
    ),
  ]),
  defineCard('You Could Be Invaluable', [
    // "To play this interrupt, you must command two [Fed][Maq] personnel. Order - Reveal the top four cards of your deck
    // and take a non-[Maq] personnel revealed into hand. Place the remaining cards on the bottom of your deck in any
    // order." (#2619)
    modifier('To play this interrupt, you must command two [Fed][Maq] personnel.', PLAYED, toPlay(YOU_COULD_BE_INVALUABLE_REQUIREMENT)),
    // A reveal, not an examine (Glossary › reveal, p. 19): the log names the four cards. The take is a must while one
    // passes; the rest go to the bottom in the player's order.
    ordered({
      text: 'Reveal the top four cards of your deck and take a non-[Maq] personnel revealed into hand. Place the remaining cards on the bottom of your deck in any order.',
      cost: [],
      condition: { kind: 'table', ...YOU_COULD_BE_INVALUABLE_REQUIREMENT },
      steps: [
        {
          kind: 'examine',
          count: 4,
          take: { kind: 'fixed', count: 1 },
          mustTake: true,
          test: [{ types: ['personnel'], notIcons: ['[maq]'] }],
          testText: 'a non-[Maq] personnel',
          rest: 'bottomOrdered',
          reveal: true,
        },
      ],
    }),
  ]),
  defineCard('Cultist Attack', [
    // The play requirement (#2639), as Coordinated Attack's (#2403): the rule check warns on a play without it, and the
    // order shows it as its condition.
    modifier('To play this interrupt, you must command a [Baj] Treachery personnel.', PLAYED, toPlay(CULTIST_ATTACK_REQUIREMENT)),
    // The order (#2639), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This includes
    // playing interrupts"). Every interrupt of the discard pile leaves the game, with no pick: "do not place it in any
    // discard pile. Instead, separate it from all other cards in the game." (Glossary › remove from the game, p. 19).
    // Cultist Attack stays in the resolving zone while its step runs (#2595), so it does not remove itself; it goes to the
    // discard pile after. "Each player": only the player's own discard pile, since the bot has none (#2242, #2443).
    ordered({
      text: 'Each player removes all interrupts in his or her discard pile from the game.',
      cost: [],
      condition: { kind: 'table', ...CULTIST_ATTACK_REQUIREMENT },
      steps: [removeEachFromDiscard('interrupt', [{ types: ['interrupt'] }])],
    }),
  ]),
  // The Will of the Collective (#2654): the verb begin combat, or an engagement, the player's choice, as All-Out War's: a
  // `chooseOne` whose options each begin one, each offered only while a group may begin it (Other Important Rules ›
  // Combat, pp. 13–14, › Engagements, p. 14). "If you win, randomly select an opponent's personnel involved, take
  // command of that personnel, and place him or her aboard your [Bor] ship at that mission": the opponent's personnel
  // are not on the table (#2242), and nothing gives the player command of an opponent's card (#1758), so on a win the
  // log and the panel tell the player to do it by hand. Changed History, its partner, acts only on the loser's deck and
  // stays unmodelled.
  // Limara'Son Fierce Soldier (#3068): the verb begin combat, only of a group that involves him (`source: 'involved'`).
  // "randomly kill an opponent's personnel involved": the opponent's personnel are not on the table (#2242), so on a win
  // the log and the panel tell the player to kill one by hand, as Born for Conquest's. "Place this personnel in his
  // owner's discard pile after combat": a step after the combat, so it runs once the end has stopped the personnel
  // involved (Other Important Rules › Combat, p. 14), won, lost or tied. A place, not a kill (Glossary › play and place).
  defineCard("Limara'Son Fierce Soldier", [
    ordered({
      text: "Begin combat involving this personnel. If you win, randomly kill an opponent's personnel involved. Place this personnel in his owner's discard pile after combat.",
      cost: [],
      steps: [
        beginCombat('personnel', [{ types: ['personnel'] }], [], {
          byHand: "randomly kill an opponent's personnel involved",
          source: 'involved',
        }),
        { kind: 'place', of: { kind: 'selected', of: { kind: 'thisCard' }, text: 'this personnel' }, to: { kind: 'discardPile' } },
      ],
    }),
  ]),
  defineCard('The Will of the Collective', [
    // "Plays in your core."
    ordered({
      text: `Destroy this event to begin combat or an engagement involving your [Bor] personnel. If you win, ${WILL_OF_THE_COLLECTIVE_BY_HAND}.`,
      cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
      steps: [
        chooseOne(
          {
            text: 'begin combat',
            steps: [beginCombat('[Bor] personnel', BORG_PERSONNEL, [], { byHand: WILL_OF_THE_COLLECTIVE_BY_HAND })],
          },
          {
            text: 'begin an engagement',
            steps: [beginEngagement('[Bor] personnel', BORG_PERSONNEL, [], { byHand: WILL_OF_THE_COLLECTIVE_BY_HAND })],
          },
        ),
      ],
    }),
  ]),
  defineCard('U.S.S. Defiant Stolen Warship', [
    // (#3044) On the solo table every mission is the player's (#2242, #1758), so "this mission's owner" is the player, who
    // places a card of the hand on top of the draw deck, as William Gardner's (`sl.ts`). No "may"; with an empty hand
    // it has no effect (Glossary › actions › Effects, p. 15). The condition is shown, not checked.
    ordered({
      text: "If this ship is staffed and at a non-headquarters mission, this mission's owner places a card from hand on top of his or her deck. You may do this only once each turn.",
      condition: {
        kind: 'unchecked',
        needs: 'a check of its staffing and its mission',
        text: 'this ship is staffed and at a non-headquarters mission',
      },
      cost: [],
      limit: ONCE_EACH_TURN,
      steps: [{ kind: 'place', of: { kind: 'fromHand', count: 1, text: 'a card' }, to: { kind: 'drawDeckTop' } }],
    }),
  ]),
  defineCard('Elim Garak Plain, Simple Tailor', [
    // A prevent of his own pending kill by a dilemma (#2880, part 4b-1 of #2763), `self`. The cost discards a personnel
    // from the hand, and the use takes him into the hand (`eventSubject`, himself): out of play, the kill has nothing to
    // act on. "Only the word "prevent" will prevent a dilemma effect from occurring in the first place" (Glossary ›
    // instead, p. 17), so the row prevents the kill and its step is the "instead".
    preventAboutTo(
      'When this personnel is about to be killed by a dilemma, you may discard a personnel from hand to take this personnel into your hand instead.',
      'self',
      ['kill'],
      (_event, { view, source }) => !!unstoppedPersonnel(view, source?.id),
      [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'] }], text: 'a personnel' } }],
      { self: true, steps: [{ kind: 'return', of: { kind: 'eventSubject' } }] },
    ),
  ]),
  defineCard("Remata'Klan Unit Leader", [
    // (#2918) "When a card is to be chosen by random selection, shuffle together all eligible cards …" (Glossary ›
    // selections, p. 19): offered while this personnel faces the dilemma, so is among its eligible personnel, before the
    // dilemma's first action as Shrouded in Light's (7. Execute Orders › Facing Dilemmas, p. 11). The use leaves the chosen
    // personnel out of the random selections of the faced dilemma's own text until that dilemma ends (`excludeChosen`),
    // one personnel for each card (`max`). "Another": never himself (`another`). Not modelled: a selection that this
    // personnel is not eligible for, and a random selection outside a dilemma's own text.
    usedInAttempt({
      text: 'When this personnel is an eligible target for a random selection, you may exclude another [Dom] personnel present from that selection.',
      label: 'Exclude from random selections',
      window: 'facingDilemma',
      who: [{ types: ['personnel'], affiliations: ['dominion'] }],
      steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', max: 1, another: true }],
    }),
  ]),
  defineCard('Keevan Conniving Liar', [
    // (#2956, 8a-1 of #2767) "When you play" is step 8 of Glossary › playing a card (p. 18), the `played` event of a
    // Jem'Hadar, the species, at his mission slot (`sourceSlot`). "Each player" draws: the bot of a bot game draws too,
    // with no effect, as U.S.S. Oberth's (#2175). The VP printing shares the title, and the row.
    triggered(
      { when: 'play.played' },
      triggerRow(
        "When you play a Jem'Hadar at this mission, you may choose to have each player draw a card.",
        'table',
        {
          kind: 'played',
          where: (event, { sourceSlot }) =>
            event.type === 'personnel' &&
            sourceSlot !== undefined &&
            event.missionIndex === sourceSlot.index &&
            !!event.traits?.species?.includes("jem'hadar"),
        },
        [eachPlayerDraws(1)],
        { may: true },
      ),
    ),
  ]),
  defineCard('Larg Piece of Baktag', [
    // A counted gain (#2965): the events of the core with the keyword Assault or Maneuver, the events the player commands.
    selfGain(
      'While this personnel is attempting a mission, he is attributes +1 for each Assault and Maneuver event you command (limit +3).',
      {
        span: 'attemptingMission',
        attrs: { integrity: 1, cunning: 1, strength: 1 },
        per: { count: 'coreEvents', anyOf: [{ traits: ['assault'] }, { traits: ['maneuver'] }] },
        limit: 3,
      },
    ),
  ]),
  defineCard("Locutus' Borg Cube", [
    // (#3052) "{Drone}" reads as the keyword Drone, as Unity's keyword change reads the same words (#2111): one of the
    // player's unstopped Drones of this ship's crew, "aboard it". "If this ship is staffed" is shown, not checked.
    ordered({
      text: "If this ship is staffed, return your {Drone} aboard it to his or her owner's hand to download a Maneuver card. You may do this only once each turn.",
      condition: { kind: 'unchecked', needs: 'a check of the staffing of this ship', text: 'this ship is staffed' },
      cost: [
        {
          kind: 'return',
          of: {
            kind: 'yourPersonnel',
            test: [{ types: ['personnel'], keywords: ['drone'] }],
            text: 'your Drone aboard it',
            thisShip: true,
          },
        },
      ],
      limit: ONCE_EACH_TURN,
      steps: [download(1, 'a Maneuver card', [{ keywords: ['maneuver'] }]), shuffle()],
    }),
  ]),
  defineCard('Kilana Dissembling Envoy', [
    // (#3051) The count is read when the stage runs (`personnelPresent`): the unstopped Changelings of her away team or
    // crew, she too if she is one. The examined cards go back on top in the player's order; with none, none is examined.
    ordered({
      text: 'Examine a number of cards from the top of your deck equal to the number of your Changelings present. Replace those cards in any order. You may do this only once each turn.',
      cost: [],
      limit: ONCE_EACH_TURN,
      steps: [{ ...examineReplace(0, 'topOrdered'), countOf: { kind: 'personnelPresent', test: [{ species: ['changeling'] }] } }],
    }),
  ]),
  defineCard('Yelgrun Blunt Negotiator', [
    // (#3055, 18c-2 of #2836) The cost kills a [Dom] non-Changeling personnel of his away team or crew (`present`); the text
    // has no "another", so he may kill himself, as John Frederick Paxton Man of His Word may. The hand is shuffled and
    // exchanged whole for as many cards of the bottom of the draw deck: both sides leave before either arrives, so no card
    // of the hand comes back. "When one card is exchanged for another, any effects that were about to happen to the
    // original card are transferred to the replacement." (Glossary › exchange, p. 17) Each opponent's half is not
    // reachable on the solo table (#2242): only the player's hand is exchanged.
    ordered({
      text: 'Kill your [Dom] non-Changeling present to make each player shuffle his or her hand and exchange it for an equal number of cards from the bottom of his or her deck.',
      cost: [
        {
          kind: 'kill',
          of: {
            kind: 'yourPersonnel',
            test: [{ types: ['personnel'], affiliations: ['dominion'], notSpecies: ['changeling'] }],
            present: true,
            text: 'your [Dom] non-Changeling present',
          },
        },
      ],
      steps: [
        {
          kind: 'exchange',
          original: { place: { kind: 'hand' }, all: true },
          replacement: { place: { kind: 'drawDeckBottom' } },
        },
      ],
    }),
  ]),
];
