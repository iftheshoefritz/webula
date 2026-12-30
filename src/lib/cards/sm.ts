// The card definitions of SM, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { playDownload, tableCondition, titled } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';
import { download, draw, playFromDiscardAsIfInHand, score, shuffle } from '../effectSteps';
import { commands, commandsEvents, thisMissionComplete } from '../tableView';
import { triggerRow } from '../triggers/model';
import { triggered } from './actionAbilities';
import { firstTurn } from '../triggers/titles/turnStart';
import { attemptingPersonnel } from '../triggers/titles/aboutTo';
import { cardsText, DISCARDS } from '../costModels/titles/deckDiscard';
import { WHILE_COST } from './missionAbilities';
import { costRule } from './costAbilities';
import { discardCostModel } from '../costModels/titles/mayCost';
import { noOtherHeadquartersRule, printedHeadquartersRule } from './placeAbilities';
import { hasIcon, isPersonnel, str } from '../playPlaces/words';
import { selfGain } from './modifierAbilities';

export const SM: CardDefinition[] = [
  defineCard('Nimbus III Hostage Crisis', [
    // (#2839, 20a of #2779) A mission row at the start of the turn ("1. Start of Turn", Turn Sequence, p. 8), with the
    // condition at its use. Only the player's turns exist on this table: the bot takes no turn, so the bot's half ("each
    // player's turn", its opponent's pile, the player's) is out of scope (#1758). "Their opponent's dilemma pile" is the
    // table's, the bot's (#2361), as Ja'chuq's is. "Choose one of their missions": any, headquarters and completed
    // included. A placed dilemma is overcome (Glossary › dilemmas, p. 17); an empty pile places none. Not a "may", so
    // the trigger is mandatory.
    triggered(
      { turn: 'start' },
      triggerRow(
        "At the start of each player's turn, if this mission is complete, that player chooses one of their missions and places the top card of their opponent's dilemma pile beneath that mission.",
        'mission',
        { kind: 'turnStarted' },
        [{ kind: 'place', of: { kind: 'dilemmaPileTop', count: 1 }, to: { kind: 'beneathMission', atText: 'one of your missions' } }],
        { condition: thisMissionComplete() },
      ),
    ),
  ]),
  defineCard('Boreth Place of Questions', [
    // Qo'noS is a headquarters mission, so "command" reads the missions; `commandsCardTitled` reads the cards in play.
    triggered(
      { turn: 'start' },
      triggerRow(
        "At the start of your first turn, if you command {Qo'noS}, you may download {Kahless}.",
        'mission',
        { kind: 'turnStarted', where: firstTurn },
        [download(1, '{Kahless}', [titled('Kahless')]), shuffle()],
        { may: true, condition: commands({ of: 'missions', titled: "Qo'noS" }, "{Qo'noS}") },
      ),
    ),
  ]),
  defineCard('Klaa Dauntless Hunter', [
    // "When you play this personnel, if you command a Maneuver event, score 5 points."
    whenPlayed('When you play this personnel, if you command a Maneuver event, score 5 points.', {
      steps: [score(5)],
      condition: tableCondition(commandsEvents({ keyword: 'maneuver', text: 'you command a Maneuver event' })),
      text: 'Score 5 points.',
    }),
  ]),
  defineCard('Vekma Impartial Appraiser', [
    whenPlayed(
      'When you play this personnel, you may download a Human personnel.',
      playDownload('a Human personnel', { types: ['personnel'], species: ['human'] }),
    ),
  ]),
  defineCard('Alliance Galor', [
    // "When you play this ship, discard the top three cards of your deck. This ship is cost -1 for each
    // Human personnel discarded in this way." A short deck discards what it holds and counts those.
    costRule('This ship is cost -1 for each Human personnel discarded in this way.', {
      family: 'ownCost',
      playCost: (play, facts) => {
        const top = (facts.drawDeckTop ?? []).slice(0, DISCARDS);
        if (!top.length) return { cost: play.printed, reason: 'no card discarded, the draw deck is empty' };
        const humans = top.filter((c) => c.type === 'personnel' && c.species.includes('human')).length;
        return {
          cost: Math.max(0, play.printed - humans),
          reason: `${humans} Human personnel of ${cardsText(top.length)} discarded`,
          discard: { ids: top.map((c) => c.id) },
        };
      },
    }),
  ]),
  defineCard('Errol', [
    costRule(
      'While this personnel is in your discard pile, you may play him from your discard pile at cost +1.',
      discardCostModel(1),
      WHILE_COST,
    ),
  ]),
  defineCard('Bajor Terok Nor', [
    printedHeadquartersRule(
      'You may play [AU][Baj] cards, [AU][Car] cards, [AU][Fer] cards, [AU][Kli] cards, [AU][Non] cards, and equipment at this mission.',
    ),
    noOtherHeadquartersRule('You cannot command another headquarters mission.'),
    // The [AU] it grants is read by its own rule only: a non-unique [Car] or [Kli] personnel is an [AU][Car] or [AU][Kli]
    // card there.
    {
      clause: 'Each non-unique [Car] personnel and non-unique [Kli] personnel you own gains [AU].',
      is: 'continuous',
      opens: { always: true },
      model: {
        concern: 'place',
        row: {
          gains: (card) =>
            isPersonnel(card) && str(card.unique) === 'n' && (hasIcon(card, '[car]') || hasIcon(card, '[kli]')) ? ['[au]'] : [],
        },
      },
    },
  ]),
  defineCard('Kortar Slayer of Gods', [
    // (#2912) "Klingon" is the species: "any time the actual word (Klingon, Romulan, etc.) is a reference to species"
    // (Glossary › species), whatever the affiliation. Each is played by the table's own play and charged as from the hand
    // (`playAsIfInHand`).
    whenPlayed(
      'When you play this personnel, you may play up to two Klingon personnel from your discard pile as if they were in your hand.',
      {
        steps: [playFromDiscardAsIfInHand(2, 'Klingon personnel', [{ types: ['personnel'], species: ['klingon'] }])],
        text: 'You may play up to two Klingon personnel from your discard pile as if they were in your hand.',
      },
    ),
  ]),
  defineCard('Julian Bashir Visiting Colleague', [
    selfGain('While this personnel is present with an Android, he gains Engineer and Programming.', {
      span: 'attemptingMission',
      skills: ['Engineer', 'Programming'],
      partner: { anyOf: [{ traits: ['android'] }], count: 1 },
    }),
  ]),
  defineCard("K'rad", [
    // (#2950, 7b-2 of #2791) "When you play" is step 8 of Glossary › playing a card (p. 18), the `played` event of an
    // interrupt in the resolving zone, by an order, a response or an attempt ability alike. The event names the attempt
    // in progress at the play (`attempt`), and "if this personnel is attempting a mission" is K'rad unstopped in its
    // group. Mandatory: no "may".
    triggered(
      { when: 'play.played' },
      triggerRow(
        'When you play an interrupt, if this personnel is attempting a mission, draw a card.',
        'table',
        {
          kind: 'played',
          where: (event, { view, source }) =>
            event.type === 'interrupt' && attemptingPersonnel(view, event.attempt).some((p) => p.id === source?.id),
        },
        [draw(1)],
      ),
    ),
  ]),
];
