// The card definitions of FT, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { rowAt, when } from '../modifiers/builders';
import { rowQuadrant } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { ABOUT_TO_MOVE, ALWAYS, modifier, mustCommand } from './modifierAbilities';
import { triggered, usedInAttempt } from './actionAbilities';
import { ordered, whenPlayed } from './effectAbilities';
import {
  chooseOne,
  drawForSetAside,
  examineDilemmaPileReplace,
  exchangePresentForSameCost,
  score,
  setAsideOnTop,
  topOnThis,
  unchosenOnThis,
  type StopOneCost,
} from '../effectSteps';
import { commandedPersonnel } from '../costModels/titles/commanded';
import { commands } from '../tableView';
import { triggerRow } from '../triggers/model';
import { presentWithSource, preventAboutTo, preventRevealed, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { sourceFacesUnmetRevealed } from '../triggers/titles/reveal';
import { ONCE_EACH_TURN } from '../useLimit';
import { hasAffiliation, hasSkill, hasWholeIcon, isPersonnel } from '../modifiers/words';

const quadrant = (c: { row: any }) => rowQuadrant(c.row);

// "stop one of your [Fut] personnel" (#2567): the cost of one option of Tampering With Time.
const stopOneWith = (icon: string, text: string): StopOneCost => ({
  kind: 'stop',
  of: { kind: 'yourPersonnel', test: [{ types: ['personnel'], icons: [icon] }], text },
});

export const FT: CardDefinition[] = [
  defineCard('Sphere 634', [
    modifier(
      'When this ship is about to move between an [AQ] mission and a [DQ] mission, do not add 2 to the span total of those missions.',
      ABOUT_TO_MOVE,
      rowAt('moveShip', 'move', { quadrantWaiver: ({ from, to }) => [quadrant(from), quadrant(to)].sort().join('') === 'ad' }),
    ),
  ]),
  defineCard('Quantum Incursions', [
    // (#2569) "Plays in your core." The row offers while the player commands an [AU] personnel. Its one stage picks any
    // number of cards of the hand, none included, in the order they go on top: the draw takes as many from the top of
    // the deck, which they are not in, and the place puts them on top, the first picked on top. The table has no place
    // aside, so the cards wait in the hand; the end state is the card's.
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of each of your turns, if you command an [AU] personnel, you may choose any number of cards in your hand and set them aside face down. Draw an equal number of cards, then put the cards you set aside on top of your deck in any order.',
        'core',
        { kind: 'turnStarted' },
        [drawForSetAside(), setAsideOnTop()],
        { may: true, condition: commands(commandedPersonnel({ icon: '[au]' }), 'an [AU] personnel') },
      ),
    ),
  ]),
  defineCard('Tampering With Time', [
    // (#2567) "Plays in your core." "You may choose one": each option's stop is its cost, paid when it is chosen
    // (Glossary › actions › Costs, p. 15), and an option is offered only while the player commands an unstopped
    // personnel with its icon; with neither, the row is not offered. "An opponent's dilemma pile" is the bot's, the
    // table's dilemma pile, so the row is offered only in a bot game; in a solo game the pile is the player's own.
    // The examined dilemmas go back to the top or the bottom in the player's order, and the log counts them and names
    // none (#1561). With fewer than three in the pile, it examines those there are.
    triggered(
      { turn: 'start' },
      triggerRow(
        "At the start of each of your turns, you may choose one: stop one of your [Fut] personnel to examine the top three cards of an opponent's dilemma pile; or stop one of your [Pa] personnel to examine the bottom three cards of an opponent's dilemma pile. Place those cards on the top and/or bottom of that dilemma pile in any order.",
        'core',
        { kind: 'turnStarted', where: (_event, context) => context.view.dilemmaPileIsBot },
        [
          chooseOne(
            {
              text: "stop one of your [Fut] personnel to examine the top three cards of an opponent's dilemma pile",
              cost: [stopOneWith('[fut]', 'one of your [Fut] personnel')],
              steps: [examineDilemmaPileReplace(3, 'top')],
            },
            {
              text: "stop one of your [Pa] personnel to examine the bottom three cards of an opponent's dilemma pile",
              cost: [stopOneWith('[pa]', 'one of your [Pa] personnel')],
              steps: [examineDilemmaPileReplace(3, 'bottom')],
            },
          ),
        ],
        { may: true },
      ),
    ),
  ]),
  defineCard('Cardassian Protectorate', [
    mustCommand('event', 3, '[Car]'),
    // (#2439) "Plays in your core." The counter draw of Play and Draw Cards (p. 8), "You may pay one counter to draw a
    // card.", is held while this row listens, and its offer stands before the card moves; a free draw is not answered.
    // Not a prevent: "instead" replaces the draw, and "Only the word "prevent" will prevent … from occurring in the first
    // place" (Glossary › instead, p. 17). The counter stays spent. The examine takes two of the top three into hand and
    // puts the third back on top, and the place puts that card on this event; with fewer than three, it examines those.
    // (#2497) With fewer, it does "as much as you can and ignore the rest" (Glossary › actions › Effects, p. 15), in the
    // card's order: one card on this event whenever one was examined (`leaves: 1`), and "the other two", exactly
    // `min(2, examined - 1)`, into hand. A deck of 2 takes one; a deck of 1 takes none and places it.
    triggered(
      { when: 'cards.aboutToDraw' },
      triggerRow(
        'When you spend 1 counter to draw a card, instead examine the top three cards of your deck, place one of them on this event, and take the other two into hand.',
        'core',
        { kind: 'aboutToDrawCard' },
        [{ kind: 'examine', count: 3, take: { kind: 'fixed', count: 2 }, mustTake: true, leaves: 1, rest: 'topOrdered' }, topOnThis(1)],
      ),
    ),
  ]),
  defineCard('Security Drills', [
    // An event of the core (#1959). The page offers it on the revealed dilemma, at the start of the dilemma and at
    // each moment between its actions ("2. Execute Orders" › "Facing Dilemmas", p. 11): the bot's Resolve stops at a
    // moment where it is offered (#2070), and the skill counts for the actions after it.
    usedInAttempt({
      text: 'While your personnel is facing a dilemma, you may place a [Fed] card from hand on this event to make that personnel gain a skill he or she already has until the end of that dilemma.',
      label: 'Gain a skill',
      window: 'facingDilemma',
      source: 'core',
      cost: [
        {
          kind: 'place',
          of: { kind: 'fromHand', count: 1, test: [{ affiliations: ['federation'] }], text: 'a [Fed] card from hand' },
          to: { kind: 'onThis' },
        },
      ],
      steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skillItHas' } }],
    }),
  ]),
  defineCard('Unyielding', [
    // A response of the core (#2499, part A of #2474), offered on a dilemma's pending stop of an unstopped [Bor]
    // personnel, which it prevents for that one personnel (`preventsOne`); the others of the action are still stopped.
    // The cost places a [Bor] personnel of the hand on this event, as Security Drills' does: a card placed on an event
    // is not in play. "In the case of dilemmas, "prevent" response actions can be taken before or after any action of
    // the dilemma." (Glossary › actions › Response actions, p. 15) The VP printing shares the title, and the row.
    preventAboutTo(
      'When your [Bor] personnel is about to be stopped by a dilemma, you may place a [Bor] personnel from hand on this event to prevent that.',
      'core',
      ['stop'],
      (event, { view }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && hasAffiliation(p, 'borg');
        }),
      [
        {
          kind: 'place',
          of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'], affiliations: ['borg'] }], text: 'a [Bor] personnel from hand' },
          to: { kind: 'onThis' },
        },
      ],
      { preventsOne: true },
    ),
  ]),
  defineCard('Medical Teams', [
    // A response of the core (#2505, part 2 of #2500), offered on a dilemma's pending kill of an unstopped [DS9]
    // personnel: that one personnel (`preventsOne`) is placed on this event in place of the kill, out of play. "Instead"
    // replaces the kill and does not prevent it (Glossary › instead, p. 17), but the row is carried on a prevent, as
    // Escape's "stopped instead" is, so that the Resolve's re-play skips the kill for that personnel. "In the case of
    // dilemmas, "prevent" response actions can be taken before or after any action of the dilemma." (Glossary ›
    // actions › Response actions, p. 15)
    preventAboutTo(
      'When your [DS9] personnel is about to be killed by a dilemma, you may place him or her on this event instead.',
      'core',
      ['kill'],
      (event, { view }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && hasWholeIcon(p, '[ds9]');
        }),
      [],
      { preventsOne: true, instead: 'placeOnThis' },
    ),
    // (#2959) Heard on a destroy of this event in the core (`destroyThis`, `destroyEvents`), which sends the cards placed
    // on it to the discard pile with it ("Destroy … means that the card comes from in play", Play and Draw Cards ›
    // Important Game Terms, p. 9); the destroy records them, and the place takes the personnel among them out of the
    // discard pile, on the first headquarters destination (`headquartersDestinationsOf`). "Decay: 3." is not modelled, so
    // only another card's destroy is heard.
    triggered(
      { when: 'cards.destroyed' },
      triggerRow(
        'When this event is destroyed, you may place each personnel here at your headquarters mission.',
        'self',
        { kind: 'destroyed', self: true },
        [
          {
            kind: 'place',
            of: { kind: 'selected', of: { kind: 'wasOnThis', test: [{ types: ['personnel'] }] }, text: 'each personnel here' },
            to: { kind: 'headquarters' },
          },
        ],
        { may: true },
      ),
    ),
  ]),
  defineCard('Kira Taban Husband and Father', [
    // "When you play this personnel, if you have a lower score than each of your opponents, score 5 points."
    whenPlayed('When you play this personnel, if you have a lower score than each of your opponents, score 5 points.', {
      steps: [score(5)],
      condition: { kind: 'unchecked', needs: "needs the opponent's score", text: 'you have a lower score than each of your opponents' },
      text: 'Score 5 points.',
    }),
  ]),
  defineCard('Heightened Perception', [
    // Rulebook v4, Glossary › attempting missions, p. 16: "d. Opponent selects any number (0 or more) of dilemmas from
    // those drawn, uses them to form the dilemma stack, and places the rest face up on the bottom of the dilemma pile.
    // e. "When . . . (choose/chosen) dilemmas" triggers process." (#2177)
    // The chooser's: the player in a solo game; no bot pile holds it. A placed card is face up on this table (#809), so
    // "face down" is not modelled. "When the last dilemma in your dilemma stack has been faced, …" and "When a mission
    // attempt ends, return each dilemma on this event to your dilemma pile." are not modelled.
    triggered(
      { when: 'attempt.chosenDilemmas' },
      triggerRow(
        'When you have chosen dilemmas, you may place any unchosen dilemmas face down on this event.',
        'core',
        { kind: 'dilemmasChosen', where: (event) => event.bot !== true && event.unchosen.length > 0 },
        [unchosenOnThis('any', 'unchosen dilemmas')],
        { may: true },
      ),
    ),
  ]),
  defineCard('Fitting In', [
    // An interrupt of the hand (#2398). "Choose one" is one list of picks: each attribute of each [Fut] personnel
    // present, as the table reads it, and each skill of each [Pa] personnel present, both sources of one copy.
    usedInAttempt({
      text: 'When your personnel is facing a dilemma, choose one for him or her to gain until the end of that dilemma: an attribute from a [Fut] personnel present; or a skill from a [Pa] personnel present.',
      label: 'Gain an attribute or a skill',
      window: 'facingDilemma',
      source: 'hand',
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: {
            kind: 'copy',
            from: [
              { of: { kind: 'present', test: [{ icons: ['[fut]'] }], text: 'a [Fut] personnel present' }, take: { one: 'attribute' } },
              { of: { kind: 'present', test: [{ icons: ['[pa]'] }], text: 'a [Pa] personnel present' }, take: { one: 'skill' } },
            ],
          },
          until: 'dilemma',
        },
      ],
    }),
  ]),
  defineCard('Explicit Orders', [
    // An interrupt of the hand (#2641), offered for the whole attempt, as Standard Punishment is. The cost's personnel
    // shares no species with the target (`notSpeciesOfTarget`, Infinite Combinations), and the copy reads the card it
    // discarded (`costCard`, Covenant) on its printed card: gained skills are not its listed skills (Play and Draw Cards
    // › Skills, p. 9).
    usedInAttempt({
      text: "When your [Dom] personnel is attempting a mission, discard a [Dom] personnel of a different species from hand to make him or her gain the discarded personnel's skills until the end of that mission attempt.",
      label: "Gain the discarded personnel's skills",
      source: 'hand',
      who: [{ types: ['personnel'], affiliations: ['dominion'] }],
      cost: [
        {
          kind: 'discard',
          of: {
            kind: 'fromHand',
            count: 1,
            test: [{ types: ['personnel'], affiliations: ['dominion'] }],
            text: 'a [Dom] personnel of a different species',
            notSpeciesOfTarget: true,
          },
        },
      ],
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: { kind: 'copy', from: [{ of: { kind: 'costCard', text: 'the discarded personnel' }, take: { all: ['skills'] } }] },
          until: 'attempt',
        },
      ],
    }),
  ]),
  defineCard('Dukat Prefect of Bajor', [
    // A prevent of the table (#2847, part 5a-2 of #2764), offered on a dilemma's pending stop of himself or of an
    // unstopped [Car] personnel present with him (`presentWithSource`), for the one the use names (`preventsOne`). The
    // cost discards a non-[Car] personnel of the hand; once each turn (`ONCE_EACH_TURN`). "You cannot use the game
    // text … of any of your personnel … that are stopped." (Glossary › stopped, p. 20) "In the case of dilemmas,
    // "prevent" response actions can be taken before or after any action of the dilemma." (Glossary › actions ›
    // Response actions, p. 15)
    preventAboutTo(
      'When this personnel or a [Car] personnel present is about to be stopped by a dilemma, you may discard a non-[Car] personnel from hand to prevent that. You may do this only once each turn.',
      'table',
      ['stop'],
      (event, { view, source }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && presentWithSource(view, source, p.id) && (p.id === source?.id || hasAffiliation(p, 'cardassian'));
        }),
      [
        {
          kind: 'discard',
          of: {
            kind: 'fromHand',
            count: 1,
            test: [{ types: ['personnel'], notAffiliations: ['cardassian'] }],
            text: 'a non-[Car] personnel',
          },
        },
      ],
      { preventsOne: true, limit: ONCE_EACH_TURN },
    ),
  ]),
  defineCard('Worf First Officer', [
    // (#2980) A "While … facing a dilemma" self row, offered at the moments of the facing (Execute Orders › Facing
    // Dilemmas, p. 11). The discard of two cards is the cost, what comes before "to" (Glossary › actions, p. 15), so the
    // two may not be the incoming personnel, and a match must stay in hand beside them. One offer per [TNG] personnel
    // present, himself too, with a [TNG] personnel of the hand of its printed cost; [TNG] is an icon. The original goes
    // to the hand, and the incoming one "joins the mission attempt in progress, and is stopped as the original personnel
    // would have been" (Glossary › exchange, p. 17).
    usedInAttempt({
      text: 'While this personnel is facing a dilemma, you may discard two cards from hand to exchange a [TNG] personnel you own present with a [TNG] personnel who has the same cost from your hand.',
      label: 'Exchange a [TNG] personnel',
      window: 'facingDilemma',
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 2, text: 'two cards' } }],
      steps: [exchangePresentForSameCost('hand', ['[tng]'], 'a [TNG] personnel')],
    }),
  ]),
  defineCard('James T. Kirk Living Legend', [
    // (#3024) Donatra Honorable Commander's prevent of the whole revealed dilemma (#2978), a "may" (Glossary › actions ›
    // Response actions, p. 15), for a dilemma he faces that "has requirements you cannot meet"
    // (`sourceFacesUnmetRevealed`): a check of the group's requirements of the bot's model that the attempting
    // personnel do not meet. "A dilemma's requirements are any skills, attributes, or characteristics that appear in
    // boldface in its game text" (Glossary › dilemmas, p. 17). His kill is the cost (`useCost`). Only in a bot attempt,
    // and only for a dilemma of a bot model; the promo's older words mean the same.
    preventRevealed(
      'While this personnel is facing a dilemma that has requirements you cannot meet, you may kill this personnel to prevent and overcome that dilemma.',
      'self',
      sourceFacesUnmetRevealed,
      { may: true, useCost: [{ kind: 'kill', of: { kind: 'thisCard' } }] },
    ),
  ]),
  defineCard('Tasha Yar Tactical Officer', [
    // (#3018) A "While … attempting a mission" self row, offered for the whole attempt. Her place on her owner's deck is the
    // cost, what comes before "to" (Glossary › actions, p. 15), so she leaves the attempt. The personnel she keeps from the
    // stops is another one present, picked with the cost: one offer, however many are present.
    usedInAttempt({
      text: "While this personnel is attempting a mission, you may place her on top of her owner's deck to prevent one of your personnel present from being stopped by dilemmas until the end of this turn.",
      label: 'Prevent stops by dilemmas',
      cost: [
        { kind: 'choose', of: { kind: 'present', count: 1, test: [{ types: ['personnel'] }], text: 'one of your personnel present' } },
        { kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'drawDeckTop' } },
      ],
      steps: [{ kind: 'forbid', verb: 'stop', of: 'costCards', by: 'dilemmas', until: 'turn' }],
    }),
  ]),
  defineCard('Benjamin Sisko Outlaw', [
    // (#3054) The choice is a skill kept on Sisko (`named`, while he stays in play) until the order is executed again,
    // which replaces it. The gained text is a row of his group: each personnel present with the chosen skill, he too when
    // he has it ("If a card is aboard a ship, it is present with any other personnel and equipment aboard that ship",
    // Other Important Rules › Present, p. 13). The skill is read from the printed card, as the other rows of a group read it.
    ordered({
      text: 'Choose one for this personnel to gain: "Honor personnel present are Cunning +1"; or "Treachery personnel present are Cunning +1". This effect lasts until this order is executed again.',
      cost: [],
      steps: [
        {
          kind: 'chooseValue',
          of: {
            kind: 'skill',
            exclude: [],
            among: [
              { skill: 'Honor', text: 'Honor personnel present are Cunning +1' },
              { skill: 'Treachery', text: 'Treachery personnel present are Cunning +1' },
            ],
            inPlay: true,
          },
        },
      ],
    }),
    modifier(
      'This effect lasts until this order is executed again.',
      ALWAYS,
      rowAt('group', 'group', {
        cunning: when(({ source, target }) => isPersonnel(target) && !!source.named && hasSkill(target, source.named.toLowerCase()), 1),
      }),
    ),
  ]),
];
