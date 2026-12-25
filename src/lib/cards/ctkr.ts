// The card definitions of Ctkr, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { scoreOnComplete } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { playDownload, titled } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';
import { MINUS } from '../costModels/titles/common';
import { aboardKlingonOutsideAlpha, isShipTitled, shipOf } from '../costModels/titles/ownCostPlace';
import { costAction, costRule } from './costAbilities';
import { forEachChosen } from '../costModels/titles/opponentCost';
import { own, withRows } from '../costModels/rows';
import { borgSkillLoss, modifier, PLAYED, immuneToDilemmas, WHILE } from './modifierAbilities';
import { download, losePoints, removeSourceFromGame, shuffle } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { triggered, usedInAttempt } from './actionAbilities';
import { firstTurn } from '../triggers/titles/turnStart';
import { commands, eachOtherMissionNonHeadquartersIn, scoreAtLeast } from '../tableView';
import { rowAt, strengthInCombat, toPlay } from '../modifiers/builders';
import { cardTitleOf } from '../cardTitle';
import { atThatMission } from '../triggers/titles/completion';
import { fromBotBrigPerUser } from '../effectSteps';
import { presentWithSource, preventAboutTo, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { hasAffiliation, hasWholeIcon, hasWord } from '../modifiers/words';

// "To play this interrupt, you must command {U.S.S. Equinox}." (#2618) A ship of that card title, any printing.
const COMMANDS_EQUINOX = commands(
  { of: 'ships', where: (s) => (s.cardTitle ?? cardTitleOf(s.title).toLowerCase()) === 'u.s.s. equinox' },
  '{U.S.S. Equinox}',
  {
    text: 'you must command {U.S.S. Equinox}',
  },
);

export const Ctkr: CardDefinition[] = [
  defineCard('Plasma Storm Depths Search for Missing Vessel', [
    // The discard is the use's cost, one of its two options: not offered while the hand can pay neither.
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of your first turn, if each of your other missions is a non-headquarters [DQ] mission, you may discard three cards (or two personnel) from hand to download a [Voy] ship.',
        'mission',
        { kind: 'turnStarted', where: firstTurn },
        [download(1, 'a [Voy] ship', [{ types: ['ship'], icons: ['[voy]'] }]), shuffle()],
        {
          may: true,
          useCost: [
            {
              kind: 'discard',
              of: {
                kind: 'fromHandChoice',
                options: [
                  { count: 3, text: 'three cards' },
                  { count: 2, test: [{ types: ['personnel'] }], text: 'two personnel' },
                ],
              },
            },
          ],
          condition: eachOtherMissionNonHeadquartersIn('d', '[DQ]'),
        },
      ),
    ),
  ]),
  defineCard('Ocampa System Salvage Debris', [
    scoreOnComplete(
      'Ocampa System',
      'When you complete this mission, if your personnel completing it have Acquisition, Archaeology, or 2 Engineer, score 5 points.',
      {
        kind: 'involvedSkills',
        anyOf: [
          { skill: 'acquisition', count: 1 },
          { skill: 'archaeology', count: 1 },
          { skill: 'engineer', count: 2 },
        ],
      },
      5,
    ),
  ]),
  defineCard('Pemberton', [
    // "lose 5 points to" is a cost: "If the cost to play a card or perform an action requires the player to lose points
    // and that player does not have any points, that card cannot be played or that action cannot be taken." (Glossary ›
    // lose points, p. 17). With 1 to 4 points the loss stops at 0, and the 5 are scored all the same.
    // "You may": the loss has a Skip, which scores nothing.
    whenPlayed('When you play this personnel, you may lose 5 points to score 5 points.', {
      steps: [
        { ...losePoints(5), may: true },
        { kind: 'score', points: 5 },
      ],
      condition: { kind: 'table', ...scoreAtLeast(1) },
      text: 'You may lose 5 points to score 5 points.',
    }),
    // "It is possible for an opponent to take command of one of your cards" (Important Game Terms, p. 9). A stop is no
    // loss of command (Glossary › stopped, p. 19), so only `commandLost` opens it. Glossary › remove from the game, p. 19.
    triggered(
      { when: 'command.lost' },
      triggerRow('When you lose command of this personnel, remove him from the game.', 'self', { kind: 'commandLost', self: true }, [
        removeSourceFromGame(),
      ]),
    ),
  ]),
  defineCard('Countermeasure Drone', [
    whenPlayed(
      'When you play this personnel, you may download {Adapt}, {Ascertain}, {Neural Transceiver}, or {Reconfigure}.',
      playDownload(
        'Adapt, Ascertain, Neural Transceiver, or Reconfigure',
        titled('Adapt', 'Ascertain', 'Neural Transceiver', 'Reconfigure'),
      ),
    ),
  ]),
  defineCard('Tricia Jenkins Relaxed Pilot', [
    // "When you play this personnel, you may spend an additional 5 counters this turn." A "may": the
    // printed cost, and the choice of +5 to this turn's limit. The opponent's points are not on this table.
    costAction('When you play this personnel, you may spend an additional 5 counters this turn.', {
      label: 'Tricia Jenkins',
      family: 'limit',
      playCost: (play) => ({
        cost: play.printed,
        reason: 'you may spend 5 more counters this turn',
        choice: { label: 'Raise the limit: +5', limit: 5 },
      }),
    }),
  ]),
  defineCard('Rollins Trusted Subordinate', [
    // "When you play this personnel, your opponent may draw up to three cards. This personnel is cost -1
    // for each card drawn this way."
    costRule('This personnel is cost -1 for each card drawn this way.', {
      label: 'Rollins',
      family: 'ownCost',
      playCost: forEachChosen(1, 3, 'Cards the opponent drew', `${MINUS}1 for each card the opponent draws, up to three`),
    }),
  ]),
  defineCard("M'tokra", [
    costAction(
      'You may play this personnel aboard your [Kli] ship at a non-[AQ] mission at cost -1.',
      withRows({ title: "M'tokra", family: 'ownCost' }, own(aboardKlingonOutsideAlpha)),
    ),
  ]),
  defineCard('William T. Riker Surprised Witness', [
    // "You may play this personnel aboard your {U.S.S. Voyager} at cost -2 to choose an opponent; they may
    // download a Q card." The opponent is not on the table: the printed cost, and the choice aboard Voyager.
    costRule('Voyager} at cost -2 to choose an opponent; they may download a Q card.', {
      label: 'William T. Riker',
      family: 'ownCost',
      playCost: (play, facts) => {
        const ship = shipOf(play, facts);
        return ship && isShipTitled(ship, 'U.S.S. Voyager')
          ? {
              cost: play.printed,
              reason: 'aboard U.S.S. Voyager',
              choice: { label: `Choose an opponent: ${MINUS}2`, cost: play.printed - 2 },
            }
          : null;
      },
    }),
    // (#2960, 8c-1 of #2830) "uses a skill": a user of a completion's cover (`cover: 'user'`) at a [DQ] mission, as
    // Tolian Soran Renegade Scientist; a dilemma's Resolve names no users. Mandatory: he goes into the draw deck, which
    // the shuffle after it shuffles.
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        "When this personnel uses a skill at a [DQ] mission, shuffle him into his owner's deck.",
        'table',
        { kind: 'missionCompleted', cover: 'user', mission: { quadrant: 'd' } },
        [{ kind: 'place', of: { kind: 'selected', of: { kind: 'thisCard' }, text: 'him' }, to: { kind: 'drawDeck' } }, shuffle()],
      ),
    ),
  ]),
  defineCard('Third of Five Altruistic Individual', [
    borgSkillLoss('While you command a [Bor] non-Dissident personnel, this personnel loses all of his skills and his next ability.', true),
  ]),
  // (#2283) The bot's brig is the opponent's brig of a bot game (`dilemmaPileIsBot`); a game by hand has no opponent's
  // brig. One personnel for each user of the cover (`cover: 'any'`), aboard the player's ship here: the verb place (#2318).
  defineCard('Akritirian Detention Facility Prison Break', [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        "When you complete this mission, for each personnel that used a skill to complete this mission, take one of your personnel from your opponent's brig and place him or her aboard your ship here.",
        'mission',
        {
          kind: 'missionCompleted',
          cover: 'any',
          where: (event, context) => context.view.dilemmaPileIsBot && atThatMission(event, context),
        },
        [fromBotBrigPerUser()],
      ),
    ),
  ]),
  defineCard('We Require Your Expertise', [
    // An interrupt of the hand (#2642), offered for the whole attempt as Standard Punishment is (Glossary › attempting
    // missions, p. 16). "Your captive" is a personnel of the brig, read on its printed card (`captive`, Other Important
    // Rules › Brig and Captives, p. 13). "Or a personnel you do not own on your Holoprogram event" is not modelled: every
    // card of the solo table is the player's own, so no such personnel exists there (#2242, #2443).
    usedInAttempt({
      text: 'When your Android or Hologram is attempting a mission, he or she gains all skills from your captive or a personnel you do not own on your Holoprogram event until the end of the mission attempt.',
      label: "A captive's skills",
      source: 'hand',
      who: [
        { types: ['personnel'], species: ['android'] },
        { types: ['personnel'], species: ['hologram'] },
      ],
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: { kind: 'copy', from: [{ of: { kind: 'captive', text: 'your captive' }, take: { all: ['skills'] } }] },
          until: 'attempt',
        },
      ],
    }),
  ]),
  defineCard('Reconfigure', [
    // An interrupt of the hand (#2610), a "When … is facing a dilemma" one. The discard is the cost; a hand holds no
    // dilemma or mission, so its non-personnel cards are its ships, equipment, events and interrupts, as Pen Pals spells
    // them. The verb lose of one value the player names, a skill of `SKILLS` or a keyword of `KEYWORDS`, those someone of
    // the group has first, from the chosen [Bor] personnel and each [Bor] personnel present (Other Important Rules ›
    // Present, p. 13: the attempting group), every level of it: Glossary › modifications (p. 18), "4) Lose: Any effects
    // that completely remove an aspect of a card without regard to amount occur." A lost keyword changes what the
    // table's keyword readers see, not the printed-trait tests of offers.
    usedInAttempt({
      text: 'When your [Bor] personnel is facing a dilemma, discard a non-personnel card from hand to name a skill or keyword. That [Bor] personnel and each [Bor] personnel present loses the named skill or keyword until the end of the dilemma.',
      label: 'Lose a skill or keyword',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ types: ['personnel'], affiliations: ['borg'] }],
      cost: [
        {
          kind: 'discard',
          of: { kind: 'fromHand', count: 1, test: [{ types: ['ship', 'equipment', 'event', 'interrupt'] }], text: 'a non-personnel card' },
        },
      ],
      steps: [
        {
          kind: 'lose',
          target: 'involved',
          of: { kind: 'oneOf', of: [{ kind: 'skill', exclude: [] }, { kind: 'keyword' }] },
          until: 'dilemma',
        },
      ],
    }),
  ]),
  defineCard('Triquadric Algorithms', [
    modifier('To play this interrupt, you must command {U.S.S. Equinox}.', PLAYED, toPlay(COMMANDS_EQUINOX)),
    // An interrupt of the hand (#2618), a "While" one, offered at the moments of the facing while the play requirement
    // holds (`condition`). "Your personnel present with three [Voy] Treachery personnel" counts the unstopped personnel
    // of the group other than one facing the dilemma (`targetPresentWith`), as Interspatial Fissures does (#2598); the
    // use names no personnel. The cost discards any other card of the hand. The examine shows the bottom card of the
    // dilemma stack to the player alone, while it is a face-down card other than the faced one; the log never names it
    // (Glossary › examine, p. 17: "that card is shown only to that player").
    usedInAttempt({
      text: "While your personnel present with three [Voy] Treachery personnel is facing a dilemma, you may discard a card from hand to examine the bottom dilemma in your opponent's dilemma stack.",
      label: 'Examine the bottom dilemma',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ types: ['personnel'] }],
      targetPresentWith: [{ count: 3, test: [{ types: ['personnel'], icons: ['[voy]'], skills: ['treachery'] }] }],
      condition: COMMANDS_EQUINOX,
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      steps: [{ kind: 'examine', of: { kind: 'dilemmaStack', bottom: true } }],
    }),
  ]),
  defineCard('Doctor Chaotica Ruler of the Cosmos', [
    // "This personnel" (#2865, batch 4c-2 of #2763): his own pending kill, which on the solo table only a dilemma raises
    // (`preventAboutTo`). The use stops him in its place (`instead: 'stop'`), as Kelby's: "Only the word "prevent" will
    // prevent a dilemma effect from occurring in the first place" (Glossary › instead, p. 17). The cost is a card placed
    // on one of the player's Holoprogram events of the core (`onYourEvents`), placed in the discard pile, so with no such
    // card it is not offered.
    preventAboutTo(
      "When this personnel is about to be killed, you may place a card from one of your Holoprogram events in its owner's discard pile to stop him instead.",
      'self',
      ['kill'],
      () => true,
      [
        {
          kind: 'place',
          of: {
            kind: 'onYourEvents',
            test: [{ types: ['event'], keywords: ['holoprogram'] }],
            text: 'a card from one of your Holoprogram events',
          },
          to: { kind: 'discardPile' },
        },
      ],
      { self: true, instead: 'stop' },
    ),
  ]),
  defineCard('Dr. Crell Moset Medical Consultant Program', [
    // A prevent of the table (#2864, part 1 of #2805), offered on a dilemma's pending kill of an unstopped [Voy]
    // personnel present with him (`presentWithSource`), for the one the use names (`preventsOne`), whom the use stops in
    // its place (`instead: 'stop'`): "Only the word "prevent" will prevent a dilemma effect from occurring in the first
    // place" (Glossary › instead, p. 17); "instead" replaces the kill. The cost discards a [Voy] personnel of the hand
    // that shares no species with that personnel (`notSpeciesOfTarget`, read from the subject), so the use names him
    // first.
    preventAboutTo(
      'When your [Voy] personnel present is about to be killed by a dilemma, you may discard a [Voy] personnel of a different species from hand to stop that personnel instead.',
      'table',
      ['kill'],
      (event, { view, source }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && presentWithSource(view, source, p.id) && hasWholeIcon(p, '[voy]');
        }),
      [
        {
          kind: 'discard',
          of: {
            kind: 'fromHand',
            count: 1,
            test: [{ types: ['personnel'], icons: ['[voy]'] }],
            text: 'a [Voy] personnel of a different species',
            notSpeciesOfTarget: true,
          },
        },
      ],
      { preventsOne: true, instead: 'stop' },
    ),
  ]),
  defineCard('Neelix "Fearless Warrior"', [
    // A prevent of the table (#2864, part 1 of #2805), offered at a [DQ] mission (its quadrant, the mission of the
    // attempt, where the personnel are) on a pending stop by a dilemma that does not require a skill
    // (`dilemmaRequiresSkill` of the event) of at least one other unstopped [Kli] personnel present with him
    // (`presentWithSource`). "Any number … prevent that" is the stop of those personnel alone (`preventsEach`). The cost
    // stops him (`stop` of `thisCard`), so he is never one of those he prevents for. "In the case of dilemmas,
    // "prevent" response actions can be taken before or after any action of the dilemma." (Glossary › actions ›
    // Response actions, p. 15)
    preventAboutTo(
      'When any number of your [Kli] personnel present at a [DQ] mission are about to be stopped by a dilemma that does not require a skill, you may stop this personnel to prevent that.',
      'table',
      ['stop'],
      (event, { view, source }) =>
        view.missions[event.missionIndex]?.quadrant === 'd' &&
        event.dilemmaRequiresSkill === false &&
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && p.id !== source?.id && presentWithSource(view, source, p.id) && hasAffiliation(p, 'klingon');
        }),
      [{ kind: 'stop', of: { kind: 'thisCard' } }],
      { preventsEach: true },
    ),
  ]),
  defineCard("Tom Paris Father of the Kuvah'magh", [
    immuneToDilemmas('While this personnel is attempting a [DQ] mission aboard your [Kli] ship, he cannot be stopped by dilemmas.', {
      stop: true,
      when: { mission: { quadrant: 'd' }, shipAffiliation: 'klingon' },
    }),
  ]),
  defineCard("Satan's Robot Dangerous Minion", [
    // (#3067) As the Hand Weapons' of #3066: each Hologram of its group that a combat in progress involves, itself too when
    // it is involved, for "each of your Holograms present" leaves no one out.
    modifier(
      'While in combat, each of your Holograms present is Strength +1.',
      WHILE,
      strengthInCombat((p) => hasWord(p.row?.species, 'hologram')),
    ),
    // A plain gain of its own, in or out of combat, of the keyword Hand Weapon. "If a card is on a planet, it is present
    // with any other personnel and equipment on that planet" (Other Important Rules › Present, p. 13): the three are other
    // Holograms of its away team or crew, a stopped one too, as for a partner gain the table counts (`selfGainsOn`).
    modifier(
      'If this personnel is present with three or more Holograms, it gains Hand Weapon.',
      WHILE,
      rowAt('self', 'self', {
        keywords: { who: {}, gain: ['hand weapon'], partner: { anyOf: [{ traits: ['hologram'] }], count: 3 } },
      }),
    ),
  ]),
];
