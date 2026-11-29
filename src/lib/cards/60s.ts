// The card definitions of 60S, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt } from '../modifiers/builders';
import { hasKeyword, printedOf } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { ABOUT_TO_MOVE, ALWAYS, modifier } from './modifierAbilities';
import { triggerRow } from '../triggers/model';
import { killedAtEndOfTurn } from '../triggers/titles/delayed';
import { REPLACE_PICK_TITLE, replaceable, rolled, SELECT_AGAIN_TITLE } from '../triggers/titles/reveal';
import { ONCE_EACH_TURN } from '../useLimit';
import { triggered, usedInAttempt } from './actionAbilities';

export const SET_60S: CardDefinition[] = [
  defineCard('Soliton Wave', [
    // Each copy adds +1. The clause on an opponent's ship waits for an opponent on the table (#1758).
    modifier('Each ship in play is Range +1.', ALWAYS, rowAt('core', 'shipsOnRows', { range: 1 })),
  ]),
  defineCard('Shadows of the Night', [
    // Every slot of the table is the player's. A set value: `spanOf` applies it before the reductions (#1827).
    modifier(
      "Plays in your core. When the Range required to move a ship to or from its owner's space mission is 4 or less, if that ship is Temporal or costs 3 or more, the Range required becomes 5.",
      ABOUT_TO_MOVE,
      rowAt('core', 'move', {
        span: {
          set: ({ from, to, ship }, total) =>
            total <= 4 &&
            [from, to].some((m) => String(m.row?.missiontype ?? '').toLowerCase() === 's') &&
            (hasKeyword(ship, 'temporal') || printedOf(ship, 'cost') >= 3)
              ? 5
              : total,
        },
      })
    ),
  ]),
  defineCard("Purple Data's Head", [
    modifier(
      'Each of your non-unique Science personnel present gains Exobiology, Programming, and Transporters.',
      ALWAYS,
      rowAt('group', 'group', {
        skills: { gain: ['Exobiology', 'Programming', 'Transporters'], who: { skill: 'science', unique: false } },
      })
    ),
  ]),
  defineCard(SELECT_AGAIN_TITLE, [
    // "Plays in your core." The dilemma's own kind is planet (`dilemmatype` `p`), never dual. Taken on the revealed
    // card's own button (`titles/reveal.ts`).
    triggered(
      { when: 'dilemma.revealed' },
      triggerRow(
        'When any number of personnel are randomly selected by a planet dilemma, you may destroy this event to ignore its results and select again.',
        'core',
        { kind: 'dilemmaRevealed', where: (event) => event.dilemmaType === 'p' && rolled(event) },
        [{ kind: 'selectAgain' }],
        { may: true, useCost: { kind: 'destroySelf' } }
      )
    ),
  ]),
  defineCard(REPLACE_PICK_TITLE, [
    // An interrupt: its use moves it to the discard pile.
    triggered(
      { when: 'dilemma.revealed' },
      triggerRow(
        'When your personnel who does not have a staffing icon is randomly selected by a dilemma, you may replace him or her with one of your [Stf] personnel present.',
        'hand',
        { kind: 'dilemmaRevealed', where: (event, context) => rolled(event) && replaceable(event, context) },
        [{ kind: 'replacePick' }],
        { may: true, useCost: { kind: 'discardSelf' } }
      )
    ),
  ]),
  defineCard('Storil Courageous Captain', [
    usedInAttempt({
      text: 'While this personnel is attempting a mission, you may make the ship he is aboard Weapons +5 until the end of this mission attempt. If you do this, he is killed at the end of this turn. You may do this only once each turn.',
      label: 'Weapons +5',
      limit: ONCE_EACH_TURN,
      steps: [{ kind: 'modify', target: 'itsShip', changes: { weapons: 5 } }, { kind: 'killAtEndOfTurn' }],
    }),
    killedAtEndOfTurn(0),
  ]),
];
