// The card definitions of RtG, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { COMPLETED, missionAbility } from './missionAbilities';
import { mustCommand } from './modifierAbilities';
import { mustCommandPersonnel } from '../modifiers/builders';
import { personnel, viewCardTitleOf } from '../tableView';
import {
  presentWithEquipment,
  presentWithSource,
  preventAboutTo,
  stoppableFacingDilemma,
  unstoppedPersonnel,
} from '../triggers/titles/aboutTo';
import { defineCard, type CardDefinition } from './model';
import { DISCARDS } from '../costModels/titles/deckDiscard';
import { MINUS } from '../costModels/titles/common';
import { costAction } from './costAbilities';
import { ifChosen } from '../costModels/titles/opponentCost';
import { mayCostModel } from '../costModels/titles/mayCost';
import { printedHeadquartersRule } from './placeAbilities';
import { whenPlayed } from './effectAbilities';
import { triggered } from './actionAbilities';
import { chooseOne, downloadEach, downloadToDiscard, exchangePresentWithDiscard, nameCard, score, shuffle } from '../effectSteps';
import { ONCE_EACH_TURN } from '../useLimit';
import { triggerRow } from '../triggers/model';
import { namedHere, randomlySelected } from '../triggers/titles/reveal';
import { hasKeyword, hasWholeIcon, printedOf } from '../modifiers/words';
import { firstTurn } from '../triggers/titles/turnStart';
import { atThatMission, coverUsersOf, onThisCompleted } from '../triggers/titles/completion';
import { wonInvolving } from '../triggers/titles/combat';

export const RtG: CardDefinition[] = [
  defineCard('Orb of Time', [
    // (#2839, 20a of #2779) A row of the equipment (`table`, in an away team or a crew) at the reveal of a dilemma in a
    // bot attempt, the dilemma the attempting personnel then face ("2. Execute Orders" › "Facing Dilemmas", p. 11). "Your
    // personnel present" is one of the personnel facing it (`facing`) present with the equipment (Other Important Rules ›
    // Present, p. 13). The dilemma's printed cost and whether it requires a skill are the attempt's revealed facts
    // (`revealed`, `requiresSkill`: its bot model, or the bold runs of its text, #2827), a bot attempt's only, so a game
    // by hand never qualifies. The cost destroys the equipment; "this mission" is the attempted mission, where the
    // equipment is present. "The opponent on your left's dilemma pile" is the table's, the bot's (#2361). A placed
    // dilemma is overcome (Glossary › dilemmas, p. 17); an empty pile places none.
    triggered(
      { when: 'dilemma.revealed' },
      triggerRow(
        "When your personnel present is facing a dilemma with a cost of 3 or more that does not require a skill, you may destroy this equipment to place the top card of the opponent on your left's dilemma pile beneath this mission.",
        'table',
        {
          kind: 'dilemmaRevealed',
          where: (event, { view, source }) => {
            const facts = event.revealed?.find((d) => d.id === event.dilemma.id);
            return (
              !!facts &&
              facts.cost >= 3 &&
              !facts.requiresSkill &&
              (event.facing ?? []).some((c) => presentWithEquipment(view, source, c.id))
            );
          },
        },
        [
          {
            kind: 'place',
            of: { kind: 'dilemmaPileTop', count: 1 },
            to: { kind: 'beneathMission', atText: 'this mission', attempted: true },
          },
        ],
        { may: true, useCost: [{ kind: 'destroy', of: { kind: 'thisCard' } }] },
      ),
    ),
  ]),
  defineCard('Accession', [
    mustCommand('interrupt', 6, '[Baj]'),
    // An interrupt of the hand (#2401) at step 1.b of the attempt, "When … begins a mission attempt" (`attemptStarted`,
    // Glossary › attempting missions, p. 16), while an unstopped Anthropology personnel is among the attempting
    // personnel and the player commands six [Baj] personnel (its play requirement). The place puts the pick into the
    // attempting group, present with that personnel, so "that personnel joins the mission attempt"; the player commands
    // it. Its use removes the interrupt from the game instead of placing it in the discard pile.
    triggered(
      { when: 'attempt.begins' },
      triggerRow(
        'When your Anthropology personnel begins a mission attempt, take a [Baj] personnel you do not command from your discard pile and place him or her present with that Anthropology personnel. (You now command him or her.) That personnel joins the mission attempt. Remove this interrupt from the game.',
        'hand',
        {
          kind: 'attemptStarted',
          where: (event, { view }) =>
            personnel(view, { unstopped: true, skill: 'anthropology', where: (p) => p.id !== undefined && event.personnel.includes(p.id) })
              .length > 0,
        },
        [
          {
            kind: 'place',
            of: {
              kind: 'pickedFromSource',
              source: { kind: 'discardPile' },
              upTo: 1,
              test: [{ types: ['personnel'], affiliations: ['bajoran'] }],
              testText: 'a [Baj] personnel you do not command',
              notCommanded: true,
            },
            to: { kind: 'joinsAttempt' },
          },
        ],
        { may: true, removeFromGame: true, condition: mustCommandPersonnel(6, '[Baj]') },
      ),
    ),
  ]),
  defineCard('Leap of Faith', [
    // An interrupt of the hand (#2685, batch 13b-1b of #2361), offered as a chip when the revealed dilemma's kept random
    // selections take one of the player's Kai, Prylar or Vedek whose printed cost is greater than the dilemma's
    // (`randomlySelected`); with two such picks the player names one (`eventSubject`). The use plays it to the discard
    // pile. The step marks him on `turnTimed`, which the next turn clears, and the dilemma bot then ignores a stop of him
    // by this dilemma and by the later ones of the turn, and does not choose him to be stopped: "When a card is selected
    // to perform an action and that card cannot perform that action, that action is ignored. … Since he cannot be
    // stopped by dilemmas, the action of stopping him is ignored" (7. Execute Orders, p. 11). A stop by the failed
    // attempt is not by a dilemma, and still applies.
    triggered(
      { when: 'dilemma.revealed' },
      triggerRow(
        'When your Kai, Prylar, or Vedek is randomly selected by a dilemma, if the cost of that dilemma is less than the cost of that personnel, he or she cannot be stopped by dilemmas until the end of this turn.',
        'hand',
        {
          kind: 'dilemmaRevealed',
          where: randomlySelected(
            (p, dilemmaCost) => ['kai', 'prylar', 'vedek'].some((k) => hasKeyword(p, k)) && printedOf(p, 'cost') > dilemmaCost,
          ),
        },
        [{ kind: 'forbid', verb: 'stop', of: { kind: 'eventSubject' }, by: 'dilemmas', until: 'turn' }],
        { may: true },
      ),
    ),
  ]),
  defineCard('Kreetassa Perform Intricate Ritual', [
    // A download goes to the hand (Play and Draw Cards › Important Game Terms, p. 9), and the card text then places
    // one Ritual in the core and discards the other: the first card the player picks goes into the core (`each`, #2320).
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of your first turn, you may download up to two Rituals. Place one in your core and discard the other.',
        'mission',
        { kind: 'turnStarted', where: firstTurn },
        [
          downloadEach(
            2,
            'up to two Rituals',
            [{ keywords: ['ritual'] }],
            [{ to: { kind: 'core' } }, { to: { kind: 'discardPile' } }],
            'then place the first you pick in your core and discard the other',
          ),
          shuffle(),
        ],
        { may: true },
      ),
    ),
  ]),
  defineCard('Starbase 718 Investigate Cryosatellite', [
    missionAbility(
      'Starbase 718',
      'When your personnel complete this mission, you may place any number of unique personnel with a total cost of 6 or less from your discard pile at your headquarters mission where they could be played.',
      COMPLETED,
      { trigger: 'onComplete', completion: { kind: 'discardToHq', cap: 6 } },
    ),
  ]),
  defineCard('Type III Galor', [
    // "When you play this ship, you may discard the top three cards of your deck to make this ship cost -2."
    // Offered only while the draw deck holds three cards or more (the owner's ruling).
    costAction('When you play this ship, you may discard the top three cards of your deck to make this ship cost -2.', {
      family: 'ownCost',
      playCost: (play, facts) =>
        (facts.drawDeckTop ?? []).length >= DISCARDS
          ? {
              cost: play.printed,
              reason: `${MINUS}2 if you discard the top ${DISCARDS} cards of your deck`,
              choice: { label: `Discard the top ${DISCARDS}: ${MINUS}2`, cost: play.printed - 2, discardTop: DISCARDS },
            }
          : null,
    }),
  ]),
  defineCard('Nilz Baris Agricultural Undersecretary', [
    costAction(
      'You may play this personnel at cost +3 to remove an event (or dilemma) on your non-headquarters mission from the game.',
      mayCostModel(3, 'Remove an event'),
    ),
  ]),
  defineCard('Gollek', [
    // "When you play this personnel, she is cost -1 for each opponent that has an event in his or her
    // discard pile." The table has one opponent.
    costAction('When you play this personnel, she is cost -1 for each opponent that has an event in his or her discard pile.', {
      family: 'ownCost',
      playCost: ifChosen(1, 'Event in the opponent’s discard pile', `${MINUS}1 if the opponent has an event in their discard pile`),
    }),
  ]),
  // "Plays on your non-headquarters mission (limit one per mission). When you play this event, name a dilemma or an
  // event. The named event cannot be played on this mission. When the named dilemma is revealed here, return it to its
  // owner's dilemma pile." (#1789)
  // - The charged play onto a mission card asks for the name (the play's `nameCard` step), kept on the card as its
  //   `named`; a tap on its badge in the mission's card list panel renames it. A free move asks for nothing.
  // - In a bot game, the bot's Resolve of a revealed dilemma with that title at the attempted mission returns it to the
  //   bottom of the dilemma pile, face up, with no effect, and the bot's search plays it that way.
  // - Not enforced: "non-headquarters", "limit one per mission" and "The named event cannot be played on this mission".
  defineCard('Self-Replicating Roadblock', [
    whenPlayed('When you play this event, name a dilemma or an event. The named event cannot be played on this mission.', {
      text: 'Name a dilemma or an event.',
      steps: [nameCard({ kind: 'cardTitle', types: ['dilemma', 'event'] })],
    }),
    triggered(
      { when: 'dilemma.revealed' },
      triggerRow(
        "When the named dilemma is revealed here, return it to its owner's dilemma pile.",
        'missionCard',
        { kind: 'dilemmaRevealed', where: namedHere },
        [{ kind: 'returnRevealedDilemma' }],
      ),
    ),
  ]),
  // (#2284) A user of the completion's cover (`cover: 'user'`) at a [GQ] mission. "Each player": the player's own
  // download only, to the discard pile.
  defineCard('Paxton Reese Stellar Cartographer', [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        "When this personnel uses a skill to complete a [GQ] mission, each player may download a personnel and place him or her in his or her owner's discard pile.",
        'table',
        { kind: 'missionCompleted', cover: 'user', mission: { quadrant: 'g' } },
        [downloadToDiscard('personnel', [{ types: ['personnel'] }])],
        { may: true },
      ),
    ),
  ]),
  defineCard('Bajor Blessed of the Prophets', [printedHeadquartersRule('You may play [Baj] cards and equipment at this mission.')]),
  // (#2283) "Copies of two or more different personnel": two users of the cover (`cover: 'any'`) of different titles,
  // each with a card of its title in the discard pile.
  defineCard('Parada II Expose Security Threat', [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When your personnel complete this mission, if you have copies of two or more different personnel that each used a skill to complete this mission in your discard pile, score 10 points.',
        'mission',
        {
          kind: 'missionCompleted',
          cover: 'any',
          where: (event, context) => {
            if (!atThatMission(event, context)) return false;
            const discarded = new Set(context.view.discard.filter((c) => c.type === 'personnel').map((c) => c.title));
            return (
              new Set(
                coverUsersOf(event, context.view)
                  .map(({ card }) => card.title)
                  .filter((t) => discarded.has(t)),
              ).size >= 2
            );
          },
        },
        [score(10)],
      ),
    ),
  ]),
  // (#2651) An interrupt of the hand. "The player with the higher total is the winner. If the totals are tied, there is
  // no winner." (Other Important Rules › Combat, p. 14.) Combat only: an engagement is not combat. A card of the discard
  // pile removed from the game is not in it.
  defineCard("The Warrior's Anthem", [
    triggered(
      { when: 'combat.result' },
      triggerRow(
        'When you win combat, if you have two or more Assault cards in your discard pile, score 5 points.',
        'hand',
        {
          kind: 'combatResult',
          where: (event, context) =>
            wonInvolving()(event, context) &&
            context.view.discard.filter((c) => !c.removedFromGame && hasKeyword(c, 'assault')).length >= 2,
        },
        [score(5)],
        { may: true },
      ),
    ),
  ]),
  defineCard('Orb of Contemplation', [
    // A prevent of the table (#2847, part 5a-2 of #2764), its source an equipment, offered on a dilemma's pending stop
    // or kill of an unstopped personnel present with it (`presentWithEquipment`), for the one the use names
    // (`preventsOne`), when the discard pile holds a copy of him or her: "Two cards represent the same thing if they
    // have the same card title" (Other Important Rules › Uniqueness, p. 13). A card removed from the game is not in the
    // discard pile. The cost returns the equipment to the hand (`return` of `thisCard`). "In the case of dilemmas,
    // "prevent" response actions can be taken before or after any action of the dilemma." (Glossary › actions ›
    // Response actions, p. 15)
    preventAboutTo(
      "When your personnel present is about to be stopped or killed by a dilemma, if you have a copy of him or her in your discard pile, you may return this equipment to its owner's hand to prevent that.",
      'table',
      ['stop', 'kill'],
      (event, { view, source }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return (
            !!p &&
            presentWithEquipment(view, source, p.id) &&
            view.discard.some((d) => !d.removedFromGame && d.type === 'personnel' && viewCardTitleOf(d) === viewCardTitleOf(p))
          );
        }),
      [{ kind: 'return', of: { kind: 'thisCard' } }],
      { preventsOne: true },
    ),
  ]),
  defineCard('Orb of Prophecy and Change', [
    // "When your personnel present begin a mission attempt" (#2955): the attempt's personnel are present with this
    // equipment (`presentWithEquipment`; Other Important Rules › Present, p. 13). The player may exchange one of them
    // with a personnel of the discard pile of the same affiliation, both playable at one headquarters mission the player
    // commands, by its play rule (`exchangePresentWithDiscard`). The incoming one joins the attempt in the original's
    // place: "any effects that were about to happen to the original card are transferred to the replacement" (Glossary ›
    // exchange, p. 17). An exchanged card is not played (Glossary › play and place, p. 18), so it costs nothing.
    triggered(
      { when: 'attempt.begins' },
      triggerRow(
        'When your personnel present begin a mission attempt, you may exchange a personnel present with a personnel of the same affiliation in your discard pile if both of them could be played at the same headquarters mission you command. You may do this only once each turn.',
        'table',
        {
          kind: 'attemptStarted',
          where: (event, { view, source }) => event.personnel.some((id) => presentWithEquipment(view, source, id)),
        },
        [exchangePresentWithDiscard()],
        { may: true, limit: ONCE_EACH_TURN },
      ),
    ),
  ]),
  defineCard('Julian Bashir Nostalgic Doctor', [
    // A prevent of the table (#2850), offered on a dilemma's pending kill of an unstopped [Fut] personnel present with
    // him (`presentWithSource`), for that one personnel (`preventsOne`). "Stop that personnel and discard a non-[Fut]
    // personnel from hand" is the cost: the discard, then the stop of that personnel (`instead: 'stop'` with
    // `insteadIsCost`, as Borg Nanoprobes'). A personnel who cannot be stopped cannot pay it: "If you meet all the
    // requirements and pay all the costs for taking an action, you may take that action" (Glossary › actions › Effects,
    // p. 15).
    preventAboutTo(
      'When your [Fut] personnel present is about to be killed by a dilemma, you may stop that personnel and discard a non-[Fut] personnel from hand to prevent that.',
      'table',
      ['kill'],
      (event, { view, source }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && hasWholeIcon(p, '[fut]') && presentWithSource(view, source, p.id) && stoppableFacingDilemma(view, p.id);
        }),
      [
        {
          kind: 'discard',
          of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'], notIcons: ['[fut]'] }], text: 'a non-[Fut] personnel' },
        },
      ],
      { preventsOne: true, instead: 'stop', insteadIsCost: true },
    ),
  ]),
  defineCard('Tajor', [
    // (#2958, batch 8b-1 of #2767) He is a subject of the `discarded` event of a discard of the top of the draw deck,
    // which names its cards, so the row of the discard pile hears him (`self`). "Discard means that the card comes from a
    // player's hand or deck" (Play and Draw Cards › Important Game Terms, p. 9). The place puts him from the discard pile
    // into the away team of a mission of the card title Cardassia Prime, of any type, as a planet one is too ("When you
    // name a card, you do so by card title only", Glossary › naming cards, p. 18). With none, nothing moves. A place is no
    // play, so no cost is paid (Glossary › play and place, p. 18).
    triggered(
      { when: 'cards.discarded' },
      triggerRow(
        'When you discard this personnel from the top of your deck, you may place him on your {Cardassia Prime}.',
        'self',
        { kind: 'discarded', self: true, where: (event) => event.from === 'drawDeckTop' },
        [
          {
            kind: 'place',
            of: { kind: 'selected', of: { kind: 'thisCard' }, text: 'him' },
            to: { kind: 'headquarters', titled: 'Cardassia Prime', anyType: true },
          },
        ],
        { may: true },
      ),
    ),
  ]),
  defineCard('Sha Ka Ree Quest for Infinite Knowledge', [
    // (#2822) "Unless" is a choice: the ship's removal, offered only while the discard pile holds one, or the lower worth.
    // The table scores a mission's points by hand, and the score never goes below 0, so a loss of 10 points here would be
    // lost when the player adds the 50 after it. The option names the points to add instead, and changes nothing.
    onThisCompleted(
      'When your personnel complete this mission, it is worth 10 less points unless you remove a ship in your discard pile from the game.',
      [
        chooseOne(
          {
            text: 'remove a ship in your discard pile from the game (this mission is worth 50 points)',
            cost: [{ kind: 'remove', of: { kind: 'fromDiscardPile', test: [{ types: ['ship'] }], text: 'a ship' } }],
            steps: [],
          },
          { text: 'make this mission worth 10 less points (add 40 to your score, not 50)', steps: [] },
        ),
      ],
    ),
  ]),
];
