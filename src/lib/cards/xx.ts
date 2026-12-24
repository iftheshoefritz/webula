// The card definitions of XX, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { ordered, resolvedAs } from './effectAbilities';
import { drawIfPicked, drawUpTo, fromDiscardToHand, shuffle } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { ONCE_EACH_TURN } from '../useLimit';
import { toPlay } from '../modifiers/builders';
import { commands } from '../tableView';
import { modifier, PLAYED } from './modifierAbilities';
import { triggered, usedInAttempt } from './actionAbilities';

// "To play this interrupt, you must command {Founders' Homeworld}." (#2611) A mission of that card title, any printing.
const COMMANDS_FOUNDERS_HOMEWORLD = commands({ of: 'missions', titled: "Founders' Homeworld" }, "{Founders' Homeworld}", {
  text: "you must command {Founders' Homeworld}",
});

export const XX: CardDefinition[] = [
  defineCard('Sarin Charmer', [
    // (#2960, 8c-1 of #2830) "When you play" is step 8 of Glossary › playing a card (p. 18), the `played` event of the
    // event in the resolving zone. A Replicate event has the keyword "Replicate - <its cost>". The kill of this personnel
    // is the use's cost. "That event" is the event's card, which the use names (`eventSubject`): it resolves, then goes
    // to the hand once its text has resolved, in place of the discard pile ("Destroy this event.", Play and Draw Cards ›
    // Important Game Terms, p. 9: destroy is to place in the discard pile).
    triggered(
      { when: 'play.played' },
      triggerRow(
        'When you play a Replicate event, you may kill this personnel to put that event in your hand instead of destroying it.',
        'table',
        {
          kind: 'played',
          // A stopped one cannot use his game text (Glossary › stopped, p. 20).
          where: (event, { view, source }) =>
            !!unstoppedPersonnel(view, source?.id) &&
            event.type === 'event' &&
            event.place === 'resolving' &&
            !!event.traits?.keywords?.some((k) => /^replicate\b/.test(k)),
        },
        [{ kind: 'return', of: { kind: 'eventSubject' } }],
        { may: true, useCost: [{ kind: 'kill', of: { kind: 'thisCard' } }] },
      ),
    ),
  ]),
  defineCard('Second Edition', [
    // "Download a copy of a personnel you command. If that personnel is an [AU] personnel, draw a card.
    // Destroy this event." A copy is a card of the same title; the brig is not commanded. The download chooses in the
    // carousel with "Choose cards in a carousel" on, with no panel, and in the panel with it off (#2464).
    resolvedAs(
      'Download a copy of a personnel you command. If that personnel is an [AU] personnel, draw a card. Destroy this event.',
      [
        { kind: 'download', of: { kind: 'copyOfCommanded' }, upTo: 1, to: { kind: 'hand' } },
        shuffle(),
        drawIfPicked([{ icons: ['[au]'] }], 1),
      ],
      { prompt: 'inPlace' },
    ),
  ]),
  defineCard('Henry Archer Trailblazing Engineer', [
    // "Order - Discard a [SF] ship from hand to draw up to two cards. You may do this only once each turn."
    ordered({
      text: 'Discard a [SF] ship from hand to draw up to two cards. You may do this only once each turn.',
      cost: [
        {
          kind: 'discard',
          of: { kind: 'fromHand', count: 1, test: [{ types: ['ship'], affiliations: ['starfleet'] }], text: 'a [SF] ship' },
        },
      ],
      limit: ONCE_EACH_TURN,
      steps: [drawUpTo(2, false)],
    }),
  ]),
  defineCard('Shrouded in Light', [
    modifier("To play this interrupt, you must command {Founders' Homeworld}.", PLAYED, toPlay(COMMANDS_FOUNDERS_HOMEWORLD)),
    // (#2611) An interrupt of the hand, offered while the play requirement holds (`condition`), one offer per unstopped
    // Jem'Hadar of the attempting group. The use leaves him out of the pool of each random selection of the faced
    // dilemma's own text until that dilemma ends (`excludeChosen`); a pick of the kept roll that did not name him stays.
    // Offered before the dilemma's first action, as Overrun is: "You may use applicable game text ('When/While . . .
    // facing a dilemma') only before or after any of these actions" (7. Execute Orders › Facing Dilemmas, p. 11). Not
    // modelled: a use between the dilemma's later actions.
    usedInAttempt({
      text: "While your Jem'Hadar is facing a dilemma, you may exclude him from random selections until the end of that dilemma.",
      label: 'Exclude from random selections',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ species: ["jem'hadar"] }],
      condition: COMMANDS_FOUNDERS_HOMEWORLD,
      steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma' }],
    }),
  ]),
  defineCard('Sito Jaxa Undercover "Terrorist"', [
    // (#2882, part 4b-3 of #2803) An optional response of the table to a dilemma's pending kill or capture of herself
    // (`self`, while she is unstopped: Glossary › stopped, p. 20), not a prevent: the kill or the capture then happens.
    // "Captured" is the `brig` op: "take personnel belonging to an opponent and place them in your brig … A personnel in
    // a brig is called a captive." (Other Important Rules › Brig and Captives, p. 13) Only a dilemma's pending action is
    // an "about to" moment on the table, so the row hears no capture or kill of an opponent's card (#2242, #1758).
    triggered(
      { when: 'dilemma.action' },
      triggerRow(
        'When this personnel is about to be captured or killed, you may take a [TNG] card from your discard pile into hand.',
        'table',
        {
          kind: 'aboutTo',
          self: true,
          where: (event, { view, source }) => (event.op === 'kill' || event.op === 'brig') && !!unstoppedPersonnel(view, source?.id),
        },
        [fromDiscardToHand(1, '[TNG] card', [{ icons: ['[tng]'] }])],
        { may: true },
      ),
    ),
  ]),
];
