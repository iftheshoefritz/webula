// The card definitions of ZH, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { triggered, usedInAttempt } from './actionAbilities';
import { triggerRow } from '../triggers/model';
import { staffedShipAtThisMission } from '../tableView';
import { chooseOne, draw, drawPerMission, examineReplace, fromDiscardToHand } from '../effectSteps';
import { wonInvolvingThis } from '../triggers/titles/combat';
import { ordered, whenPlayed } from './effectAbilities';
import { defineCard, type CardDefinition } from './model';
import { mustCommand } from './modifierAbilities';
import { costAction } from './costAbilities';
import { forEachHere } from '../costModels/titles/ownCostPlace';
import { mayCostModel } from '../costModels/titles/mayCost';
import { own, withRows } from '../costModels/rows';
import { wonInvolving, wonInvolvingThis } from '../triggers/titles/combat';

// The win of an engagement (#3062): "The player with the higher total is the winner. If the totals are tied, there is no
// winner." (Other Important Rules › Combat and Engagements, p. 14.) "The player to your left's dilemma pile" is the
// table's, the bot's (#2361), as Ja'chuq's is; in a solo game it is the one dilemma pile there is. "A dilemma being placed
// beneath a mission for any reason is being overcome" (Glossary › dilemmas, p. 17).
const DELTA_PAVONIS =
  'When you win an engagement, the player to your left places the top card of his or her dilemma pile face up beneath this mission.';
const NINE_OF_SEVENTEEN =
  'When you win an engagement involving this personnel, the opponent on your left must place the top card of his or her dilemma pile beneath your mission worth 50 or more points.';

export const ZH: CardDefinition[] = [
  defineCard('Delta Pavonis Secure Expansion', [
    // (#3062) A row of the mission card: the win of an engagement at any mission, since the text names none. Not a "may":
    // the top dilemma goes beneath this mission itself (`here`), with no pick.
    triggered(
      { when: 'engagement.result' },
      triggerRow(DELTA_PAVONIS, 'mission', { kind: 'engagementResult', where: wonInvolving() }, [
        { kind: 'place', of: { kind: 'dilemmaPileTop', count: 1 }, to: { kind: 'beneathMission', atText: 'this mission', here: true } },
      ]),
    ),
  ]),
  defineCard('Nine of Seventeen Multiplexor Drone', [
    // (#3062) Not a "may": the player picks among their missions worth 50 or more points (`minPoints`); with none, nothing
    // is placed: "perform as much as you can" (Glossary › actions › Effects, p. 15).
    triggered(
      { when: 'engagement.result' },
      triggerRow(NINE_OF_SEVENTEEN, 'table', { kind: 'engagementResult', where: wonInvolvingThis }, [
        {
          kind: 'place',
          of: { kind: 'dilemmaPileTop', count: 1 },
          to: { kind: 'beneathMission', atText: 'your mission worth 50 or more points', minPoints: 50 },
        },
      ]),
    ),
  ]),
  defineCard('Heler', [
    // "When you play this personnel, you may draw a card for each mission you command that requires Strength." (#2785)
    whenPlayed('When you play this personnel, you may draw a card for each mission you command that requires Strength.', {
      steps: [{ ...drawPerMission({ requires: 'strength' }), may: true }],
      text: 'You may draw a card for each mission you command that requires Strength.',
    }),
  ]),
  defineCard('Soltok IV Transport "Medical Supplies"', [
    // The row reads its own slot (#2149): a staffed [Maq] ship on this mission's ship row.
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of each of your turns, if your staffed [Maq] ship is at this mission, you may draw a card.',
        'mission',
        { kind: 'turnStarted' },
        [draw(1)],
        { may: true, condition: staffedShipAtThisMission('maq', '[Maq]') },
      ),
    ),
  ]),
  defineCard('Particle 010', [mustCommand('event', 3, '[Bor]')]),
  defineCard('Pavel A. Chekov Experienced Adept', [
    costAction('You may play this personnel at cost -2 to ignore his next ability.', mayCostModel(-2, 'Ignore his next ability')),
    // (#2902) Not a "may": the player picks one of their [TOS] ships, whose attributes are "Range, Weapons, and Shields"
    // (Types of Cards, p. 3), each +3 until `nextTurn`. The cost -2 above ignores it.
    whenPlayed('When you play this personnel, choose one of your [TOS] ships to be attributes +3 until the end of this turn.', {
      steps: [
        {
          kind: 'modify',
          of: { kind: 'yourShip', test: [{ types: ['ship'], icons: ['[tos]'] }], text: 'one of your [TOS] ships' },
          changes: { range: 3, weapons: 3, shields: 3 },
          text: 'it is attributes +3 until the end of this turn',
        },
      ],
      text: 'Choose one of your [TOS] ships to be attributes +3 until the end of this turn.',
      ignoredByCostChoice: true,
    }),
  ]),
  defineCard('Scimitar Reman Warbird', [
    costAction(
      'When you play this ship, it is cost -1 for each Reman at this mission.',
      withRows(
        { title: 'Scimitar Reman Warbird', label: 'Scimitar', family: 'ownCost' },
        own(
          forEachHere(
            (p) => p.species.includes('reman'),
            (n) => (n === 1 ? '1 Reman' : `${n} Remans`),
          ),
        ),
      ),
    ),
  ]),
  defineCard('Vendetta', [
    // (#2554) "Order - Stop your Genetically Enhanced personnel to examine the top card of your deck, then place it on
    // the top or bottom of your deck or in your discard pile." The examine takes none and replaces the card on top; the
    // choice then leaves it there, places it on the bottom, or discards it. With an empty deck the order has no effect.
    ordered({
      text: 'Stop your Genetically Enhanced personnel to examine the top card of your deck, then place it on the top or bottom of your deck or in your discard pile.',
      cost: [
        {
          kind: 'stop',
          of: {
            kind: 'yourPersonnel',
            test: [{ types: ['personnel'], keywords: ['genetically enhanced'] }],
            text: 'your Genetically Enhanced personnel',
          },
        },
      ],
      steps: [
        examineReplace(1, 'topOrdered'),
        chooseOne(
          { text: 'place it on the top of your deck', steps: [] },
          {
            text: 'place it on the bottom of your deck',
            steps: [{ kind: 'place', of: { kind: 'drawDeckTop', count: 1 }, to: { kind: 'drawDeckBottom' } }],
          },
          { text: 'place it in your discard pile', steps: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 1 } }] },
        ),
      ],
    }),
  ]),
  defineCard('The Big Picture', [
    // An interrupt of the hand (#2599). "A dilemma that requires a skill": the replace is offered only while the faced
    // dilemma's requirements name one, and "that skill" is the player's pick among them. The cost destroys a Paranoia
    // event the player commands (`commanded`), to the discard pile.
    usedInAttempt({
      text: "When your Admiral is facing a dilemma that requires a skill, destroy your Paranoia event to replace all levels of that skill in that dilemma's requirements with 2 Treachery.",
      label: 'Replace a skill with 2 Treachery',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ types: ['personnel'], keywords: ['admiral'] }],
      cost: [
        { kind: 'destroy', of: { kind: 'commanded', test: [{ types: ['event'], keywords: ['paranoia'] }], text: 'your Paranoia event' } },
      ],
      steps: [{ kind: 'replace', of: { kind: 'dilemmaRequirementSkill' }, with: { skill: 'Treachery', level: 2 } }],
    }),
  ]),
  defineCard('Okala Ahnlo Unsung Hero', [
    // (#3061) As Day Kannu Field Colonel: a personnel in play at the result of a combat that involves him, the player's
    // win (Other Important Rules › Combat and Engagements, p. 14; only the player begins combat on the solo table, #2242).
    // The take is the verb take of The Prophets' Guidance, one personnel of the discard pile into the hand.
    triggered(
      { when: 'combat.result' },
      triggerRow(
        'When you win combat involving this personnel, you may take a personnel from your discard pile into hand.',
        'table',
        { kind: 'combatResult', where: wonInvolvingThis },
        [fromDiscardToHand(1, 'personnel', [{ types: ['personnel'] }])],
        { may: true },
      ),
    ),
  ]),
];
