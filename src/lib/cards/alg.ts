// The card definitions of Alg, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { hasIcon, isPersonnel } from '../playPlaces/words';
import { defineCard, type CardDefinition } from './model';
import { NO_HEADQUARTERS, reportsToRule } from './placeAbilities';
import { ordered, whenPlayed } from './effectAbilities';
import { modifier, PLAYED } from './modifierAbilities';
import { toPlay } from '../modifiers/builders';
import { download, removedToDeck, shuffle, unstop } from '../effectSteps';
import { MINUS } from '../costModels/titles/common';
import { costAction } from './costAbilities';
import { ifChosen } from '../costModels/titles/opponentCost';
import { mayChoice } from '../costModels/titles/handAndDiscard';
import { mayCostModel } from '../costModels/titles/mayCost';
import { nextPlay, withRows } from '../costModels/rows';
import { personnelWith } from '../costModels/titles/nextOfKind';
import { presentWithPersonnel, presentWithSource, preventAboutTo, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { hasAffiliation, hasSkill, hasWholeIcon, hasWord } from '../modifiers/words';
import { commandsNone, mayExcludeFromRandomSelections, personnel, ships, type Condition } from '../tableView';
import { cardTitleOf } from '../cardTitle';
import { PERSONNEL_PLUS, triggered, usedInAttempt } from './actionAbilities';
import { triggerRow } from '../triggers/model';
import { ONCE_EACH_TURN } from '../useLimit';

// Forcing Their Way's play requirement (#2605): no ship of the card title U.S.S. Voyager, any subtitle, on the player's
// ship rows. "When you name a card, you do so by card title only" (Glossary › naming cards, p. 18).
const NO_VOYAGER: Condition = commandsNone(
  { of: 'ships', where: (s) => (s.cardTitle ?? cardTitleOf(s.title).toLowerCase()) === 'u.s.s. voyager' },
  { text: 'you must not command {U.S.S. Voyager}' },
);

export const Alg: CardDefinition[] = [
  defineCard('Spock Experienced Officer', [
    {
      clause: 'You may play this personnel aboard your [TOS] ship that has a [TOS] personnel who has a cost of 4 or more aboard.',
      is: 'continuous',
      opens: { play: true },
      model: {
        concern: 'place',
        row: {
          places: (_card, table, add) => {
            for (const ship of table.slots.flatMap((s) => s.ships))
              if (hasIcon(ship.card, '[tos]') && ship.crew.some((c) => isPersonnel(c) && hasIcon(c, '[tos]') && Number(c.cost) >= 4))
                add.crew(ship.id);
          },
        },
      },
    },
    costAction('You may play this personnel at cost -1 to ignore his next ability.', mayCostModel(-1, 'Ignore his next ability')),
  ]),
  defineCard('U.S.S. Enterprise Where She Belongs', [
    // "When you play this ship, you may download a [TOS] personnel who has a cost of 4 or more and play him or her at
    // cost -4 aboard this ship." Its "may play at cost -4 to ignore its next ability" is a cost model (`mayCost.ts`):
    // once the player takes that choice, the download is no longer pending.
    whenPlayed(
      'When you play this ship, you may download a [TOS] personnel who has a cost of 4 or more and play him or her at cost -4 aboard this ship.',
      {
        steps: [
          {
            kind: 'download',
            of: {
              kind: 'test',
              test: [{ types: ['personnel'], icons: ['[tos]'], costAtLeast: 4 }],
              testText: 'a [TOS] personnel who has a cost of 4 or more',
            },
            upTo: 1,
            to: { kind: 'aboardThis' },
            play: { discount: 4 },
            may: true,
          },
          shuffle(),
        ],
        ignoredByCostChoice: true,
        text: 'You may download a [TOS] personnel who has a cost of 4 or more and play him or her at cost -4 aboard this ship.',
      },
    ),
    // Its second clause, a downloaded [TOS] personnel played at cost −4 aboard it, prices a download, not
    // the ship's own play: it is left to the batch of downloads with a cost.
    costAction('You may play this ship at cost -4 to ignore its next ability.', mayCostModel(-4, 'Ignore its next ability')),
  ]),
  defineCard('Thompson', [
    // "When you play this personnel, you may lose 5 points to make his cost -3." Only while the score is
    // at least 5, since a score never goes below 0. The player lowers the score with the score counter.
    costAction('When you play this personnel, you may lose 5 points to make his cost -3.', {
      family: 'ownCost',
      playCost: (play, facts) => ((facts.score ?? 0) >= 5 ? mayChoice(3, 'Lose 5 points', 'you may lose 5 points')(play) : null),
    }),
  ]),
  defineCard('Hikaru Sulu Experienced Helmsman', [
    costAction('You may play this personnel at cost -2 to ignore his next ability.', mayCostModel(-2, 'Ignore his next ability')),
    // (#2903) The player picks a [TOS] ship of theirs and a mission other than the one it is at. A place uses no Range:
    // "This movement requires that the ship be staffed, but neither requires adequate range remaining nor does it use up
    // a portion of the ship's remaining range." (2. Execute Orders › Order – Move a Ship, p. 10) The play at cost -2
    // ignores this ability.
    whenPlayed('When you play this personnel, you may place your [TOS] ship at your mission.', {
      steps: [
        {
          kind: 'place',
          of: { kind: 'yourShip', test: [{ types: ['ship'], icons: ['[tos]'] }], text: 'your [TOS] ship' },
          to: { kind: 'shipRow', atText: 'your mission' },
          may: true,
        },
      ],
      text: 'You may place your [TOS] ship at your mission.',
      ignoredByCostChoice: true,
    }),
  ]),
  defineCard('Ilia Finest Navigator in Starfleet', [
    costAction('You may play this personnel at cost -2 to ignore her next ability.', mayCostModel(-2, 'Ignore her next ability')),
  ]),
  defineCard('Montgomery Scott Experienced Engineer', [
    costAction('You may play this personnel at cost -2 to ignore his next ability.', mayCostModel(-2, 'Ignore his next ability')),
  ]),
  defineCard('Willard Decker Recommended Replacement', [
    costAction('You may play this personnel at cost -1 to ignore his next ability.', mayCostModel(-1, 'Ignore his next ability')),
    // (#2910) Not a "may": the player picks one [TOS] personnel of cost 4 or more they command, and Decker, a [TOS]
    // personnel of cost 4, is one, so with no other he returns himself. The play at cost -1 ignores this ability.
    whenPlayed("When you play this personnel, return your [TOS] personnel who has a cost of 4 or more to his or her owner's hand.", {
      steps: [
        {
          kind: 'return',
          of: {
            kind: 'commandedPersonnel',
            test: [{ types: ['personnel'], icons: ['[tos]'], costAtLeast: 4 }],
            testText: 'your [TOS] personnel who has a cost of 4 or more',
          },
        },
      ],
      text: "Return your [TOS] personnel who has a cost of 4 or more to his or her owner's hand.",
      ignoredByCostChoice: true,
    }),
  ]),
  defineCard('James T. Kirk Experienced Commander', [
    costAction('You may play this personnel at cost -2 to ignore his next ability.', mayCostModel(-2, 'Ignore his next ability')),
    // (#2913) The gained text is a turn-timed change on Kirk (`grantsExclusionFromRandomSelections`), which `nextTurn`
    // clears; the play at cost -2 ignores this ability, so he gains nothing.
    whenPlayed(
      'When you play this personnel, he gains "This personnel and each [TOS] personnel present who has a cost of 4 or more may be excluded from random selections" until the end of this turn.',
      {
        steps: [
          {
            kind: 'modify',
            of: { kind: 'thisCard' },
            changes: {},
            grantsExclusionFromRandomSelections: true,
            text: 'he gains "This personnel and each [TOS] personnel present who has a cost of 4 or more may be excluded from random selections" until the end of this turn',
          },
        ],
        text: 'He gains "This personnel and each [TOS] personnel present who has a cost of 4 or more may be excluded from random selections" until the end of this turn.',
        ignoredByCostChoice: true,
      },
    ),
    // (#2913) The gained text, offered while Kirk holds it (`mayExcludeFromRandomSelections`) and is attempting: one offer
    // per unstopped personnel of his group that is [TOS] with a cost of 4 or more, Kirk himself among them (a [TOS]
    // personnel of cost 4). "When a card is to be chosen by random selection, shuffle together all eligible cards …"
    // (Glossary › selections, p. 19): the use leaves the chosen personnel out of the random selections of the faced
    // dilemma's own text until that dilemma ends (`excludeChosen`, Shrouded in Light's seam), offered before its first
    // action as Overrun's is (7. Execute Orders › Facing Dilemmas, p. 11). Not modelled: a random selection outside a
    // dilemma's own text, such as a card's random kill of a personnel about to face a dilemma.
    usedInAttempt({
      text: 'This personnel and each [TOS] personnel present who has a cost of 4 or more may be excluded from random selections',
      label: 'Exclude from random selections',
      window: 'facingDilemma',
      who: [{ types: ['personnel'], icons: ['[tos]'], costAtLeast: 4 }],
      condition: mayExcludeFromRandomSelections(),
      steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma' }],
    }),
  ]),
  defineCard('Leonard H. McCoy Experienced Advisor', [
    // A "may": the printed cost and the choice. The ability the choice ignores is the discount, so a taken choice
    // leaves none (`pendingDiscountsOf`). The registry holds one cost model per title, so the one ability quotes both
    // clauses: the choice's row and the discount's `nextPlay` row (#2904).
    costAction(
      'You may play this personnel at cost -2 to ignore his next ability. When you play this personnel, the next [TOS] personnel you play this turn is cost -3.',
      withRows(
        {
          title: 'Leonard H. McCoy Experienced Advisor',
          label: 'McCoy',
          family: 'pendingDiscount',
          playCost: (play) => ({
            cost: play.printed,
            reason: 'you may ignore his next ability',
            choice: { label: `Ignore his next ability: ${MINUS}2`, cost: play.printed - 2 },
          }),
        },
        nextPlay({
          label: 'next [TOS] personnel',
          amount: 3,
          applies: (play) => personnelWith(play, '[tos]'),
        }),
      ),
    ),
  ]),
  defineCard('Quark Vastly Outnumbered', [
    // "When you play this personnel, if an opponent commands a Maneuver event, he is cost -2." Its download
    // is not a cost.
    costAction('When you play this personnel, if an opponent commands a Maneuver event, he is cost -2.', {
      label: 'Quark',
      family: 'ownCost',
      playCost: ifChosen(2, 'Opponent commands a Maneuver event', `${MINUS}2 if the opponent commands a Maneuver event`),
    }),
    // (#2848) The download names its place, so it goes beneath Ferenginar, not into the hand (Play and Draw Cards ›
    // Important Game Terms › Download, p. 9). With no Ferenginar the card is not downloaded.
    whenPlayed(
      'When you play this personnel, you may download an Assault, Maneuver, or a [DS9] card and place that card beneath your {Ferenginar}.',
      {
        steps: [
          {
            ...download(1, 'an Assault, Maneuver, or a [DS9] card', [
              { keywords: ['assault'] },
              { keywords: ['maneuver'] },
              { icons: ['[ds9]'] },
            ]),
            to: { kind: 'beneathMission', title: 'Ferenginar' },
          },
          shuffle(),
        ],
        text: 'You may download an Assault, Maneuver, or a [DS9] card and place that card beneath your Ferenginar.',
      },
    ),
  ]),
  defineCard('U.S.S. Equinox Determined To Get Home', [
    // The deck builder's `reportsto:` value for a deck with no headquarters (#2107), with the cards the ship takes.
    reportsToRule(
      "While you do not command a headquarters mission, you may play this ship at {Caretaker's Array}. While this ship is at a [DQ] mission, you may play [Voy] Treachery personnel, [NA] personnel, and equipment aboard this ship.",
      { name: "Caretaker's Array Equinox", label: "Caretaker's Array (Equinox)" },
      NO_HEADQUARTERS,
    ),
  ]),
  defineCard('The Central Command', [
    // An interrupt (#2083), offered from the hand on a dilemma's pending stop of one or more [Car] personnel with Officer
    // or Treachery. The player chooses up to three of those (`preventsUpTo`); the rest of the action's personnel are
    // stopped. The top three cards are paid in full or not at all, so it is not offered with fewer in the draw deck. The
    // use removes it from the game: "do not place it in any discard pile" (Glossary › remove from the game, p. 19). "All
    // interrupt response actions are optional." (Glossary › actions › Response actions, p. 15) The clause quotes the
    // card data as it is, "thosepersonnel" too.
    preventAboutTo(
      'When any number of your [Car] Officer and/or [Car] Treachery personnel are about to be stopped by a dilemma, discard the top three cards of your deck to prevent up to three of thosepersonnel from being stopped. Remove this interrupt from the game.',
      'hand',
      ['stop'],
      (event, { view }) =>
        event.cards.some((c) => {
          const p = personnel(view, { unstopped: true }).find((v) => v.id === c.id);
          return !!p && hasAffiliation(p, 'cardassian') && (hasSkill(p, 'officer') || hasSkill(p, 'treachery'));
        }),
      [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 3 } }],
      { preventsUpTo: 3, removeFromGame: true },
    ),
  ]),
  // (#2282) A user of the cover, present with two [Pa][Fer] personnel (`presentWithSource`: unstopped, in his away team
  // or crew); the unstop takes every stopped [Fer] personnel at the completed mission.
  defineCard('Krem Unidentified Pirate', [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        'When this personnel uses a skill to complete a mission, if he is present with two [Pa][Fer] personnel, you may unstop all your stopped [Fer] personnel at this mission.',
        'table',
        {
          kind: 'missionCompleted',
          cover: 'user',
          where: (_, { view, source }) =>
            personnel(view, { unstopped: true, icon: '[pa]', affiliation: 'ferengi' }).filter(
              (p) => p.id !== source?.id && presentWithSource(view, source, p.id),
            ).length >= 2,
        },
        [
          unstop(0, 'stopped [Fer] personnel at this mission', [{ types: ['personnel'], affiliations: ['ferengi'] }], {
            at: 'eventMission',
            each: true,
          }),
        ],
        { may: true },
      ),
    ),
  ]),
  // (#2282) A user of the cover. The cards removed from the game lie set apart in the discard pile (`removedFromGame`);
  // each one of the test goes back into the draw deck, which the step after shuffles. A game by hand holds only the
  // player's own cards, so "that you own" and "his or her owner's deck" are the player's.
  defineCard("Elder T'Pol Displaced Survivor", [
    triggered(
      { when: 'mission.completed' },
      triggerRow(
        "When this personnel uses a skill to complete a mission, you may shuffle each non-Human [SF] personnel that you own that has been removed from the game into his or her owner's deck.",
        'table',
        { kind: 'missionCompleted', cover: 'user' },
        [
          removedToDeck('non-Human [SF] personnel', [{ types: ['personnel'], affiliations: ['starfleet'], notSpecies: ['human'] }]),
          shuffle(),
        ],
        { may: true },
      ),
    ),
  ]),
  defineCard('Helping Hand', [
    // (#2563) An event of the core, a "While" one, the facing-a-dilemma half only: "or are involved in an engagement"
    // waits for combat, which the table does not model. "The ship he or she is aboard" is the attempting ship, so a
    // personnel of an away team at a planet mission is aboard no ship and is not offered. The cost discards a ship of
    // that ship's class (`sameClassAsTargetShip`); the change lasts until the end of the turn (`turnTimed`).
    usedInAttempt({
      text: 'While your personnel is facing a dilemma or are involved in an engagement, you may discard a ship that is the same class as the ship he or she is aboard from hand to make it Weapons +4 and Shields +4 until the end of the turn.',
      label: 'Weapons +4 and Shields +4',
      window: 'facingDilemma',
      source: 'core',
      cost: [
        {
          kind: 'discard',
          of: { kind: 'fromHand', count: 1, test: [{ types: ['ship'] }], text: 'a ship of the same class', sameClassAsTargetShip: true },
        },
      ],
      steps: [{ kind: 'modify', target: 'chosenPersonnelShip', changes: { weapons: 4, shields: 4 }, until: 'turn' }],
    }),
  ]),
  defineCard('Interspatial Fissures', [
    // An interrupt of the hand (#2598), a "While" one, offered at the moments of the facing. "Present with three [Voy]
    // Treachery personnel" counts the unstopped personnel of the group other than the target (`targetPresentWith`), at
    // least three, read on their printed cards (Other Important Rules › Present, p. 13). The cost discards any other card
    // of the hand; the skill is the player's pick among those of a Treachery personnel present, as the table reads them.
    usedInAttempt({
      text: 'While your personnel present with three [Voy] Treachery personnel is facing a dilemma, you may discard a card from hand to make that personnel gain a skill from a Treachery personnel present until the end of that dilemma.',
      label: 'Gain a skill',
      window: 'facingDilemma',
      source: 'hand',
      targetPresentWith: [{ count: 3, test: [{ types: ['personnel'], icons: ['[voy]'], skills: ['treachery'] }] }],
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: {
            kind: 'copy',
            from: [
              { of: { kind: 'present', test: [{ skills: ['treachery'] }], text: 'a Treachery personnel present' }, take: { one: 'skill' } },
            ],
          },
          until: 'dilemma',
        },
      ],
    }),
  ]),
  defineCard('Relentless Attacks', [
    // An interrupt of the hand (#2599), a "While" one. "Present with three [Voy] Treachery personnel" is counted among
    // the others of the group than the chosen personnel (`targetPresentWith`; Other Important Rules › Present, p. 13).
    usedInAttempt({
      text: 'While your personnel present with three [Voy] Treachery personnel is facing a dilemma, you may discard a card from hand to make that personnel attributes +3 until the end of that dilemma.',
      label: 'Attributes +3',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ types: ['personnel'] }],
      targetPresentWith: [{ count: 3, test: [{ types: ['personnel'], icons: ['[voy]'], skills: ['treachery'] }] }],
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      steps: [{ kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(3) }],
    }),
  ]),
  defineCard('Team of Infiltrators', [
    // An interrupt of the hand (#2609), as Team of Ambassadors: "your Infiltrator" is a personnel facing the dilemma with
    // the keyword Infiltrator, and "if he or she is present with two Infiltrators" is `presentWith` of three: a hand row's
    // card is not in the group, so its count takes in every personnel there, the facing Infiltrator too. Other Important
    // Rules › Present, p. 13: "This word is a way one personnel or equipment card refers to other personnel and equipment
    // cards." Each Integrity or Strength requirement is met by the Cunning total instead, until the end of that dilemma.
    usedInAttempt({
      text: 'When your Infiltrator is facing a dilemma, if he or she is present with two Infiltrators, meet Integrity and Strength requirements of that dilemma using Cunning instead.',
      label: 'Meet Integrity and Strength with Cunning',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ types: ['personnel'], keywords: ['infiltrator'] }],
      presentWith: { count: 3, test: [{ types: ['personnel'], keywords: ['infiltrator'] }] },
      steps: [
        {
          kind: 'replace',
          of: { kind: 'dilemmaRequirementAttributes', attributes: ['Integrity', 'Strength'] },
          with: { attribute: 'Cunning' },
        },
      ],
    }),
  ]),
  defineCard('Genetronic Treatment', [
    // An interrupt (#2616, part 12a of #2361), offered from the hand on a dilemma's pending kill of an unstopped
    // personnel with another unstopped Medical personnel in his away team or crew (`presentWithPersonnel`: "a stopped
    // personnel is not present", `docs/ubiquitous-language.md` › "present with"). It has no cost. The use prevents that
    // one personnel's kill (`preventsOne`) and stops him in its place (`instead: 'stop'`): "Only the word "prevent" will
    // prevent a dilemma effect from occurring in the first place" (Glossary › instead, p. 17). "In the case of dilemmas,
    // "prevent" response actions can be taken before or after any action of the dilemma. … All interrupt response
    // actions are optional." (Glossary › actions › Response actions, p. 15) The row quotes the whole text, one clause of
    // the card data, but "Then you may discard the top card of your deck to shuffle this interrupt into your deck." is
    // not modelled: the use plays the interrupt to the discard pile, and no row offers an optional follow-up that sends
    // the played interrupt elsewhere.
    preventAboutTo(
      'When one of your personnel is about to be killed by a dilemma, if he or she is present with a Medical personnel, stop that personnel instead. Then you may discard the top card of your deck to shuffle this interrupt into your deck.',
      'hand',
      ['kill'],
      (event, { view }) => event.cards.some((c) => presentWithPersonnel(view, c.id, (m) => hasSkill(m, 'medical'))),
      [],
      { preventsOne: true, instead: 'stop' },
    ),
  ]),
  defineCard('Forcing Their Way', [
    // The play requirement (#2605): the rule check warns on a play without it, and the order shows it as its condition.
    modifier('To play this interrupt, you must not command {U.S.S. Voyager}.', PLAYED, toPlay(NO_VOYAGER)),
    // An interrupt's order, used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10). The cost
    // discards a Nucleogenic card of the hand, a keyword of the card data. The place takes a [Voy] personnel with the
    // skill Treachery from the hand aboard the player's ship of the card title U.S.S. Equinox; with no Equinox the place
    // has no effect and the cost is not refunded: "you may take that action even if it will have no effect" (Glossary ›
    // actions › Effects, p. 15). A place is no play (Glossary › play and place, p. 18), so no cost is paid for it.
    ordered({
      text: 'Discard a Nucleogenic card from hand to place a [Voy] Treachery personnel from hand aboard your {U.S.S. Equinox}.',
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ keywords: ['nucleogenic'] }], text: 'a Nucleogenic card' } }],
      condition: { kind: 'table', ...NO_VOYAGER },
      steps: [
        {
          kind: 'place',
          of: {
            kind: 'fromHand',
            count: 1,
            test: [{ types: ['personnel'], icons: ['[voy]'], skills: ['treachery'] }],
            text: 'a [Voy] Treachery personnel',
          },
          to: { kind: 'aboardShip', titled: 'U.S.S. Equinox', text: 'your {U.S.S. Equinox}' },
        },
      ],
    }),
  ]),
  defineCard('Future Enterprise Displaced Starship', [
    // A prevent of the table (#2868, part 5b-1 of #2764), the ship's own, offered on a dilemma's pending kill or stop of
    // an unstopped non-Human [SF] personnel of the player's at the ship's mission, in an away team or a crew there, for
    // that one personnel (`preventsOne`). "Your" personnel: the table's personnel are the player's. A stopped ship's
    // text is not used: "You cannot use the game text … of any of your personnel or ships that are stopped" (Glossary ›
    // stopped, p. 20). It has no cost; the use removes him from the game in its place (`instead: 'remove'`), the card's
    // removal and not the dilemma's: "Only the word "prevent" will prevent a dilemma effect from occurring in the first
    // place" (Glossary › instead, p. 17).
    preventAboutTo(
      'When your non-Human [SF] personnel at this mission is about to be killed or stopped by a dilemma, you may remove that personnel from the game instead.',
      'table',
      ['stop', 'kill'],
      (event, { view, source }) => {
        const ship = ships(view).find((s) => s.id === source?.id && !s.stopped);
        return (
          !!ship &&
          event.cards.some((c) => {
            const p = unstoppedPersonnel(view, c.id);
            return !!p && p.missionIndex === ship.missionIndex && hasAffiliation(p, 'starfleet') && !hasWord(p.row?.species, 'human');
          })
        );
      },
      [],
      { preventsOne: true, instead: 'remove' },
    ),
  ]),
  defineCard('Lorian Displaced Descendant', [
    // (#2870, part 5b-3 of #2764) An optional response of the table to a dilemma's pending removal of himself from the
    // game (`self`, while he is unstopped: Glossary › stopped, p. 20), not a prevent: the removal then happens. Each
    // stopped [SF] personnel of his away team or crew (Other Important Rules › Present, p. 13), read when the use is
    // taken, is unstopped, and so attempts again (`attemptingCards`). Only a dilemma's pending action is an "about to"
    // moment on the table: a removal by a card's own action (Future Enterprise's "instead", a cost) gives no `aboutTo`
    // event, so the row does not hear it.
    triggered(
      { when: 'dilemma.action' },
      triggerRow(
        'When this personnel is about to be removed from the game, you may unstop each stopped [SF] personnel present. (Those personnel may join the mission attempt.)',
        'table',
        {
          kind: 'aboutTo',
          self: true,
          where: (event, { view, source }) => event.op === 'remove' && !!unstoppedPersonnel(view, source?.id),
        },
        [
          unstop(0, 'each stopped [SF] personnel present', [{ types: ['personnel'], affiliations: ['starfleet'] }], {
            present: true,
            each: true,
          }),
        ],
        { may: true },
      ),
    ),
  ]),
  defineCard('Equinox Doctor Unethical Medical Hologram', [
    // (#2957) A prevent of the table, offered on a dilemma's pending take of command (Space Seed's) of a [Voy] Treachery
    // personnel present with him (`presentWithSource`), himself too, for one of them (`preventsOne`): "your … personnel
    // … that". The 5 points are the cost, what comes before "to" (Glossary › actions, p. 15). The bot's dilemmas are
    // the only cards on the solo table that take command, so the clause is reached there.
    preventAboutTo(
      'When you are about to lose command of your [Voy] Treachery personnel present, you may lose 5 points to prevent that.',
      'table',
      ['takeCommand'],
      (event, { view, source }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && presentWithSource(view, source, p.id) && hasWholeIcon(p, '[voy]') && hasSkill(p, 'treachery');
        }),
      [{ kind: 'score', points: -5 }],
      { preventsOne: true },
    ),
  ]),
  defineCard('Greer', [
    // (#2961, part 8c-2 of #2767) An optional response of the table to a dilemma's pending removal of himself from the
    // game (`self`, while he is unstopped: Glossary › stopped, p. 20), not a prevent: the removal then happens, as
    // Lorian's. "Present with three non-Human [SF] personnel": three other unstopped personnel of the [SF] affiliation
    // (#2739), not of the species Human, in his away team or crew (`presentWithSource`, Other Important Rules › Present,
    // p. 13). A removal by a card's own action gives no `aboutTo` event, so the row does not hear it.
    triggered(
      { when: 'dilemma.action' },
      triggerRow(
        'When this personnel is about to be removed from the game, if he is present with three non-Human [SF] personnel, you may download an interrupt.',
        'table',
        {
          kind: 'aboutTo',
          self: true,
          where: (event, { view, source }) =>
            event.op === 'remove' &&
            !!unstoppedPersonnel(view, source?.id) &&
            personnel(view, { unstopped: true }).filter(
              (p) =>
                p.id !== source?.id &&
                presentWithSource(view, source, p.id) &&
                hasAffiliation(p, 'starfleet') &&
                !hasWord(p.row?.species, 'human'),
            ).length >= 3,
        },
        [download(1, 'an interrupt', [{ types: ['interrupt'] }]), shuffle()],
        { may: true },
      ),
    ),
  ]),
  defineCard('Karyn Archer Displaced Descendant', [
    // (#2974, 10c-1 of #2844) A mandatory response to her own removal from the game (`removedFromGame`, Glossary › remove
    // from the game, p. 19): a `self` source, found where the removal left her, set apart in the discard pile. Each of
    // the player's [SF] personnel is +2 on `turnTimed`, which the next turn clears. An affiliation, not an icon (#2739).
    triggered(
      { when: 'cards.removedFromGame' },
      triggerRow(
        'When this personnel is removed from the game, each of your [SF] personnel are attributes +2 until the end of the turn.',
        'self',
        { kind: 'removedFromGame', self: true },
        [
          {
            kind: 'modify',
            of: { kind: 'commandedPersonnel', test: [{ types: ['personnel'], affiliations: ['starfleet'] }] },
            changes: PERSONNEL_PLUS(2),
            text: 'each of your [SF] personnel are attributes +2 until the end of the turn',
          },
        ],
      ),
    ),
  ]),
  defineCard('Noah Lessing Driven Officer', [
    // (#2983, 11b-1 of #2789) A "While … facing a dilemma" action, offered at the moments of the facing (Glossary ›
    // attempting missions, 3.h, p. 17). "Lose 5 points to …" is the cost (Glossary › actions, p. 15), so it is offered
    // only while the score is above 0 (Glossary › lose points, p. 17). The skill is one the faced dilemma's requirements
    // name, the player's pick; with none, no offer. It ends with the dilemma, the default of the window.
    usedInAttempt({
      text: 'While this personnel is facing a dilemma, you may lose 5 points to have him gain a skill required by that dilemma until the end of that dilemma. You may do this only once each turn.',
      label: 'Gain a skill the dilemma requires',
      window: 'facingDilemma',
      limit: ONCE_EACH_TURN,
      cost: [{ kind: 'score', points: -5 }],
      steps: [{ kind: 'gain', target: 'self', of: { kind: 'skillRequiredByFacedDilemma' }, until: 'dilemma' }],
    }),
  ]),
  defineCard('Rudolph Ransom Devious Captain', [
    // (#3018) A "While … attempting a mission" self row, offered for the whole attempt while two stopped [Voy] Treachery
    // personnel are present and there is a point to lose. All that comes before "to" is the cost (Glossary › actions, p.
    // 15), the choice of the two too. Unstopped, they are of the attempting away team or crew, so they join the attempt,
    // and they face the dilemma already revealed. The text names stopped personnel, so it may affect them (Glossary ›
    // stopped, p. 20).
    usedInAttempt({
      text: 'While this personnel is attempting a mission, you may lose 5 points and choose two of your stopped [Voy] Treachery personnel present and stop this personnel to unstop those two personnel. Those personnel join this mission attempt.',
      label: 'Unstop two personnel',
      cost: [
        { kind: 'score', points: -5 },
        {
          kind: 'choose',
          of: {
            kind: 'present',
            stopped: true,
            count: 2,
            test: [{ types: ['personnel'], icons: ['[voy]'], skills: ['treachery'] }],
            text: 'two of your stopped [Voy] Treachery personnel present',
          },
        },
        { kind: 'stop', of: { kind: 'thisCard' } },
      ],
      steps: [{ kind: 'unstop', of: 'costCards' }],
    }),
  ]),
];
