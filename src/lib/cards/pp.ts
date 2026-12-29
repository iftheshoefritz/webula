// The card definitions of PP, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, hasTrait, rowAt, toPlay, when } from '../modifiers/builders';
import { presentWithSource, preventAboutTo, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { hasAffiliation } from '../modifiers/words';
import {
  allConditions,
  commands,
  commandsKeywordCard,
  holdsInHand,
  missionAt,
  noCardsInHand,
  ownCardBeneath,
  type Condition,
  type TableReader,
} from '../tableView';
import { triggerRow } from '../triggers/model';
import { killedPersonnelPasses } from '../triggers/titles/killed';
import { engagementBeganInvolvingThis } from '../triggers/titles/combat';
import { triggered, usedInAttempt } from './actionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, mustCommand, PLAYED, WHILE } from './modifierAbilities';

// Lustful Distraction's "stop two of your [AU][SF] personnel" (#2403): one stop step for each. [SF] is the Starfleet
// affiliation icon, which the card data writes as the affiliation, not in the icons; [AU] is in the icons.
const STOP_AU_SF: CostStep = {
  kind: 'stop',
  of: {
    kind: 'yourPersonnel',
    test: [{ types: ['personnel'], affiliations: ['starfleet'], allIcons: ['[au]'] }],
    text: 'one of your [AU][SF] personnel',
  },
};
import { playDownload, titled } from '../playModels/rows';
import { ordered, ritualDraw, whenPlayed } from './effectAbilities';
import {
  destroyEvent,
  discardFromHand,
  download,
  downloadTakes,
  draw,
  eventInPlayToDeck,
  fromDiscardToDeckTop,
  nameCard,
  removeDamage,
  shuffle,
  shuffleDilemmaPile,
  unstop,
  type DownloadTest,
  preventEngagement,
} from '../effectSteps';
import type { CostStep } from '../costSteps';
import { ONCE_EACH_TURN } from '../useLimit';
import { hostRule } from './placeAbilities';
import { commandedPersonnel } from '../costModels/titles/commanded';
import { costAction } from './costAbilities';
import { inRegion, ownModel, perMission, plural } from '../costModels/titles/missionCount';
import { mayCostModel } from '../costModels/titles/mayCost';

// "While no player commands a Temporal event" (Morgan Bateson).
const TEMPORAL_EVENT = commandsKeywordCard({ keyword: 'temporal', type: 'event' });
const NO_TEMPORAL_EVENT = { holds: (view: TableReader) => !TEMPORAL_EVENT.holds(view), text: () => 'no player commands a Temporal event' };

// T'Pol's "While this personnel is at a Region: Delphic Expanse mission, ignore her next ability" (#2185): her 3.g row
// holds only at a mission of another region.
const NOT_IN_DELPHIC_EXPANSE = {
  holds: (view: TableReader, at?: { missionIndex?: number }) =>
    !(missionAt(view, at?.missionIndex)?.regions ?? []).includes('delphic expanse'),
  text: () => 'she is not at a Region: Delphic Expanse mission',
};

// Ruling Council's play requirement (#2605): its [HQ] {Mouth of the Wormhole}, any version, and three unstopped [TN]
// personnel with no Dissident keyword. [TN] is an icon of the card data.
const RULING_COUNCIL_REQUIREMENT: Condition = allConditions(
  commands({ of: 'missions', headquarters: true, titled: 'Mouth of the Wormhole' }, '[HQ] {Mouth of the Wormhole}'),
  commands(commandedPersonnel({ icon: '[tn]', where: (p) => !p.keywords.includes('dissident') }), 'non-Dissident [TN] personnel', {
    min: 3,
  }),
);

// Diversionary Tactics' "[Fed] card" (#2604): a card of the Federation affiliation.
const FED_CARD: DownloadTest[] = [{ affiliations: ['federation'] }];

export const PP: CardDefinition[] = [
  defineCard('Charles Tucker III Damaged Engineer', [
    // (#3044) The row of B'Elanna Torres Straightforward Engineer (`cl.ts`), with the region named in a condition that is
    // shown, not checked. The step offers only the Damage cards on the ship he is aboard (`removeDamageCandidates`).
    ordered({
      text: 'If this personnel is aboard your ship at a Region: Delphic Expanse mission, discard a card from hand to remove a Damage card from that ship. You may only do this once each turn.',
      condition: {
        kind: 'unchecked',
        needs: 'a check of his ship and its mission',
        text: 'this personnel is aboard your ship at a Region: Delphic Expanse mission',
      },
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
      limit: ONCE_EACH_TURN,
      steps: [removeDamage()],
    }),
  ]),
  defineCard("T'Pol Damaged Science Officer", [
    // Step 3.g of a bot attempt (#2185): `faced` counts the dilemmas the attempt faced, this one included. "Stop her"
    // is the stop of her own card, as the cost step `stop` of `thisCard` does it; the row has no step of its own.
    triggered(
      { when: 'dilemma.aboutToFace' },
      triggerRow(
        'When this personnel is about to face the third dilemma of a mission attempt, stop her.',
        'self',
        { kind: 'aboutToFaceDilemma', self: true, where: (event) => event.faced === 3 },
        [],
        { useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }], condition: NOT_IN_DELPHIC_EXPANSE },
      ),
    ),
  ]),
  defineCard('Amaros Freedom Fighter', [
    // (#2877) A "may" discard of any number of the hand's [Maq] cards, then a download of as many as it took
    // (`perDiscarded`); a Skip of the discard runs no download, and a discard of none downloads none. "Different titles":
    // "Two cards represent the same thing if they have the same card title" (Other Important Rules › Uniqueness, p. 13).
    whenPlayed(
      'When you play this personnel, you may discard any number of [Maq] cards from hand to download an equal number of cards. Those cards must have different titles and be events, interrupts or [Maq] ships.',
      {
        steps: [
          { kind: 'discard', of: { kind: 'fromHand', count: 0, test: [{ icons: ['[maq]'] }], anyNumber: true }, may: true },
          {
            ...download({ kind: 'perDiscarded' }, 'events, interrupts or [Maq] ships of different titles', [
              { types: ['event', 'interrupt'] },
              { types: ['ship'], icons: ['[maq]'] },
            ]),
            pick: { differentTitles: true },
          },
          shuffle(),
        ],
        text: 'You may discard any number of [Maq] cards from hand to download as many events, interrupts or [Maq] ships of different titles.',
      },
    ),
  ]),
  defineCard('Travis Mayweather Damaged Navigator', [
    // Unused Range is the Range on the table less the Range used this turn, the Range left the ship's card shows.
    // The skills are not modelled here.
    modifier(
      'While this personnel is at a Region: Delphic Expanse mission, if there is a [SF] ship at this mission with unused Range>5, this personnel is attributes +1 and gains Geology, Honor, and Security.',
      WHILE,
      rowAt(
        'self',
        'self',
        attributes(
          when(
            ({ view, slot, rangeOf }) =>
              !!slot &&
              String(slot.card?.row?.keywords ?? '')
                .toLowerCase()
                .includes('region: delphic expanse') &&
              slot.ships.some((ship) => hasAffiliation(ship, 'starfleet') && rangeOf(ship) - (view.rangeUsed[ship.id] ?? 0) > 5),
            1,
          ),
        ),
      ),
    ),
  ]),
  defineCard('Jonathan Archer Damaged Captain', [
    // (#2981) "When a card is to be chosen by random selection, shuffle together all eligible cards …" (Glossary ›
    // selections, p. 19): offered while he faces a dilemma that requires no skill (`facedDilemma.requiresSkill`, read as a
    // "does not require a skill" event reads it) at a mission whose regions hold Delphic Expanse, before the dilemma's
    // first action as Shrouded in Light's (7. Execute Orders › Facing Dilemmas, p. 11). One use leaves him and each
    // unstopped [SF] personnel of his group (`each`, [SF] an affiliation, #2739) out of the random selections of the faced
    // dilemma's own text until that dilemma ends (`excludeChosen`). Not modelled: a random selection outside a dilemma's
    // own text.
    usedInAttempt({
      text: 'While this personnel in facing a dilemma that does not require a skill at a Region: Delphic Expanse mission, you may exclude him and each of your [SF] personnel present from random selections.',
      label: 'Exclude from random selections',
      window: 'facingDilemma',
      facedDilemma: { requiresSkill: false },
      mission: { where: (m) => m.regions.includes('delphic expanse') },
      who: [{ types: ['personnel'], affiliations: ['starfleet'] }],
      steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', each: { card: true } }],
    }),
  ]),
  defineCard('Morgan Bateson Confident Commander', [
    // A Temporal event in the core, or placed on a mission card or a ship.
    modifier(
      'While no player commands a Temporal event, this personnel is attributes +1.',
      { while: NO_TEMPORAL_EVENT },
      rowAt('self', 'self', attributes(1), { condition: NO_TEMPORAL_EVENT }),
    ),
  ]),
  defineCard('Holding Cell', [
    mustCommand('event', 6, '[DS9]'),
    // "When you play this event, name a personnel, then each player places each copy of that personnel they command on
    // this event (those personnel cannot use abilities)." (#2696): the player's half. The name is a card title only
    // (Glossary › naming cards, p. 18), kept on the event (`CardInstance.named`); then each personnel the player commands
    // with that title, stopped ones too, goes onto the event, with no pick. A card placed on an event is not in play
    // (Glossary › play and place, p. 18), and no order, trigger, attempt ability or modifier reads a personnel on a core
    // card, so a placed personnel uses no ability. The opponent's copies (#2443) and "When an opponent is about to play an
    // interrupt, prevent that interrupt and place it on this event." (#2440) stay unmodelled: they need an opponent.
    whenPlayed(
      'When you play this event, name a personnel, then each player places each copy of that personnel they command on this event (those personnel cannot use abilities).',
      {
        text: 'Name a personnel, then place each copy of that personnel you command on this event.',
        steps: [
          nameCard({ kind: 'cardTitle', types: ['personnel'] }),
          { kind: 'place', of: { kind: 'selected', of: { kind: 'namedPersonnel' } }, to: { kind: 'onThis' } },
        ],
      },
    ),
  ]),
  // "This mission gains Region: Delphic Expanse" (#2571), while it is placed on the mission card: the mission's row in
  // play gains the Region (`inPlayRowOf`). "and can be attempted by your [SF] personnel" stays unmodelled: the table
  // checks no attempt's affiliation match ("Order – Attempt a Mission", p. 11), the owner's decision on #2482. Its return
  // to the owner's hand reads a card an opponent owns (#1758).
  defineCard('Spatial Reconfiguration', [
    modifier('This mission gains Region: Delphic Expanse', ALWAYS, rowAt('missionCard', 'itsMission', { regions: ['Delphic Expanse'] })),
  ]),
  defineCard('Ibboko Kreetassan Chancellor', [
    whenPlayed(
      'When you play this personnel, you may download a Ritual event or a Kreetassan personnel.',
      playDownload(
        'a Ritual event or a Kreetassan personnel',
        { types: ['event'], keywords: ['ritual'] },
        { types: ['personnel'], species: ['kreetassan'] },
      ),
    ),
  ]),
  defineCard('Laavros Kreetassan Civil Servant', [
    // (#2866, batch 4c-3 of #2763) A dilemma's kill: the `killed` event names the attempt in progress, the group the killed
    // personnel stood in, so "present" is this personnel unstopped in that group (Other Important Rules › Present, p. 13);
    // unstopped too, since the use stops him. The killed personnel is read from the printed card in the discard pile, and
    // the use names one of cost 4 or more when one action killed more (`eventSubject`). The download places the
    // personnel "with this personnel" (`presentWithThis`), into the attempting group, so he or she attempts with the
    // unstopped personnel of that group (`attemptingCards`): "That personnel joins the mission attempt" needs no step.
    // A place is not a play (Glossary › play and place, p. 18). The deck shuffles after it (Play and Draw Cards ›
    // Download, p. 9).
    triggered(
      { when: 'killed' },
      triggerRow(
        'When a personnel present who has a cost of 4 or more is killed by a dilemma, you may stop this personnel to download a personnel of the same affiliation as that killed personnel and place him or her with this personnel. That personnel joins the mission attempt.',
        'table',
        {
          kind: 'killed',
          byDilemma: true,
          where: (event, context) => {
            const at = event.attempt;
            const self = unstoppedPersonnel(context.view, context.source?.id);
            return (
              !!at &&
              !!self &&
              self.missionIndex === at.missionIndex &&
              self.shipId === at.shipId &&
              killedPersonnelPasses([{ types: ['personnel'], costAtLeast: 4 }])(event, context)
            );
          },
        },
        [
          {
            kind: 'download',
            of: {
              kind: 'test',
              test: [{ types: ['personnel'] }],
              testText: 'a personnel of the same affiliation as that killed personnel',
              sameAffiliationAsSubject: true,
            },
            upTo: 1,
            to: { kind: 'presentWithThis' },
            may: true,
          },
          shuffle(),
        ],
        { may: true, useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }] },
      ),
    ),
  ]),
  // (#2879) "and/or": two "may" steps, as Uhura Experienced Technician's (#2848). A Skip ends the effect, so the download
  // is `andOr`: the player who wants only the cards back takes no Prophet card. The table keeps a card removed from the
  // game in the discard pile, flagged (`removedFromGame`); the take clears the flag, so each one is back in the discard
  // pile and in the game. A game by hand holds only the player's own cards, so they are the personnel "you own".
  defineCard('Benjamin Sisko Man of Two Worlds', [
    whenPlayed(
      'When you play this personnel, you may download a Prophet card and/or take each personnel you own that has been removed from the game and place them in your discard pile.',
      {
        steps: [
          { ...download(1, 'a Prophet card', [{ keywords: ['prophet'] }]), andOr: true },
          shuffle(),
          {
            kind: 'take',
            of: { kind: 'eachFromSource', source: { kind: 'removedFromGame' }, test: [{ types: ['personnel'] }], testText: 'personnel' },
            to: { kind: 'discardPile' },
            may: true,
          },
        ],
        text: 'You may download a Prophet card and/or take each personnel you own that has been removed from the game and place them in your discard pile.',
      },
    ),
  ]),
  defineCard('Dukat Cardassian Representative', [
    // "Choose one: download X or download Y" is one download whose tests are OR-ed (#2848). A [Dom] card is of the
    // Dominion affiliation: the card data holds no affiliation among the icons (#2739).
    whenPlayed(
      'When you play this personnel, you may choose one: download {Ruling Council} or download a [Dom] card.',
      playDownload('Ruling Council or a [Dom] card', titled('Ruling Council'), { affiliations: ['dominion'] }),
    ),
    // "Order - Discard three non-personnel cards (or two [TN] cards) from hand to destroy an event." (#2016) A hand
    // holds no dilemma or mission, so the non-personnel cards are its ships, equipment, events and interrupts.
    ordered({
      text: 'Discard three non-personnel cards (or two [TN] cards) from hand to destroy an event.',
      cost: [
        {
          kind: 'discard',
          of: {
            kind: 'fromHandChoice',
            options: [
              { count: 3, test: [{ types: ['ship', 'equipment', 'event', 'interrupt'] }], text: 'three non-personnel cards' },
              { count: 2, test: [{ icons: ['[tn]'] }], text: 'two [TN] cards' },
            ],
          },
        },
      ],
      steps: [destroyEvent()],
    }),
  ]),
  defineCard('Giotto Security Chief', [
    costAction(
      'You may play this personnel at cost +2 to prevent and overcome the first dilemma he faces this turn that has a cost of 1 or more and does not require a skill.',
      mayCostModel(2, 'Prevent a dilemma'),
    ),
  ]),
  defineCard('Trellium-D', [
    costAction(
      'When you play this equipment, it is cost -1 for each Region: Delphic Expanse mission you command.',
      ownModel(
        'Trellium-D',
        undefined,
        perMission(
          -1,
          inRegion('delphic expanse'),
          (n) => `you command ${plural(n, 'Delphic Expanse mission', 'Delphic Expanse missions')}`,
        ),
      ),
    ),
    // (#2872) No "may": the discard is the cost of the draw, before the word "to" (Glossary › actions, p. 15), so with no
    // non-personnel card in the hand nothing is discarded and nothing is drawn.
    whenPlayed('When you play this equipment, discard a non-personnel card from hand to draw two cards.', {
      steps: [discardFromHand(1, false, [{ notTypes: ['personnel'] }]), draw(2)],
      text: 'Discard a non-personnel card from hand to draw two cards.',
    }),
  ]),
  defineCard('Lustful Distraction', [
    // "To play this interrupt, stop two of your [AU][SF] personnel." (#2403) is the cost of its order, which the order
    // pays. As a play requirement the rule check warns while the player commands fewer than two unstopped [AU][SF]
    // personnel to stop.
    modifier(
      'To play this interrupt, stop two of your [AU][SF] personnel.',
      PLAYED,
      toPlay(
        commands(
          commandedPersonnel({ where: (p) => p.icons.includes('[au]') && p.affiliation.includes('starfleet') }),
          '[AU][SF] personnel',
          {
            min: 2,
            text: 'you command two unstopped [AU][SF] personnel',
          },
        ),
      ),
    ),
    // (#2518, part 3 of #2433) A play source beside the hand (`asIfInHandOf`): while the hand is empty, this card placed
    // on one of the player's Watch Dogs in the core is offered as it would be from the hand, today its order, and its use
    // plays it from on Watch Dog to the discard pile. Watch Dog is named by card title: "When you name a card, you do so
    // by card title only, not subtitle." (Glossary › naming cards, p. 18) The facing-a-dilemma span does not matter:
    // Watch Dog's own clause opens a source of its own. The hand stays the hand: "no cards in hand" never counts this card.
    modifier(
      'While you have no cards in hand, you may play this interrupt from on your {Watch Dog}.',
      WHILE,
      rowAt('placedOnCore', 'self', { playFrom: 'allow' }, { onTitle: 'Watch Dog', condition: noCardsInHand() }),
    ),
    // Its "When an interrupt is played, prevent that interrupt" waits for an opponent who plays (#1758, #2440),
    // an opponent's clause; the table prevents a play since #2592 and #2057. An interrupt's order is used from the hand, or from on Watch Dog as above: its use plays it
    // ("This includes playing interrupts", Rulebook v4, 2. Execute Orders, p. 10). A game by hand holds only the player's
    // own events, so the owner's deck is the draw deck.
    ordered({
      text: 'Choose an event. The owner of that event shuffles it into his or her deck.',
      cost: [STOP_AU_SF, STOP_AU_SF],
      steps: [eventInPlayToDeck(), shuffle()],
    }),
  ]),
  defineCard('Klingon Tea Ceremony', [
    // Its own text answers an opponent's download, and no opponent on the table downloads: not modelled.
    ritualDraw(),
  ]),
  defineCard('Alvera Tree Ritual', [
    ritualDraw(),
    // (#2560) "When a personnel begins a mission attempt, you may have each player shuffle his or her dilemma pile."
    // Step 1.b of the attempt (Glossary › attempting missions, p. 16: "your personnel begin a mission attempt"),
    // `attemptStarted`. The table holds one dilemma pile, so one shuffle covers "each player": in a bot game it is the
    // bot's pile, and the player has none on the table; in a solo game it is the only pile. The bot never attempts a
    // mission, so the attempt is the player's.
    triggered(
      { when: 'attempt.begins' },
      triggerRow(
        'When a personnel begins a mission attempt, you may have each player shuffle his or her dilemma pile.',
        'core',
        { kind: 'attemptStarted' },
        [shuffleDilemmaPile()],
        { may: true },
      ),
    ),
  ]),
  defineCard('Secret Agenda', [
    // Only the first clause (#2598), Natural Instincts' shape: "name a skill" is the shared "choose a value" of a skill,
    // less those any unstopped personnel facing the dilemma has on the table now (`noneFacingHas`). Its Order examines
    // an opponent's hand (#2443): not modelled.
    usedInAttempt({
      text: 'When your [Rom] Leadership personnel is facing a dilemma, name a skill that none of your personnel facing that dilemma has. That [Rom] Leadership personnel gains that skill until the end of that dilemma.',
      label: 'Gain a skill',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ affiliations: ['romulan'], skills: ['leadership'] }],
      steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skill', exclude: [], noneFacingHas: true }, until: 'dilemma' }],
    }),
  ]),
  defineCard('Vorta Discipline', [
    // An interrupt (#2621, batch 13a of #2361), offered from the hand on a dilemma's pending stop of an unstopped Founder
    // or Vorta (the species or the keyword, `hasTrait`). It prevents that one personnel's stop (`preventsOne`); the cost
    // stops one of the player's unstopped Jem'Hadar in the same away team or crew as him or her (`presentWithSubject`),
    // as Precautionary Measures' does. The text has no "by a dilemma", but the table raises a pending "about to be
    // stopped" only for a dilemma's action (`preventAboutTo`), so a stop from any other source is not answered.
    // Its Order (#2646) is an interrupt's order, used from the hand (#2402), as Moment of Triumph's is: the cost kills one
    // of the player's unstopped Jem'Hadar whose away team or crew holds another unstopped personnel of the player's with
    // Treachery who is a Vorta, the species or the keyword (`presentWith`), and records his printed cost (`recordCost`);
    // the destroy takes one event in play of a printed cost equal to or less than it (`costAtMost`). "Destroy and Kill
    // mean that the card comes from in play." (Play and Draw Cards › Important Game Terms, p. 9) Treachery is read from
    // the printed skills, as every cost test reads them, so a Vorta who gains Treachery from another card does not count.
    preventAboutTo(
      "When your Founder or Vorta is about to be stopped, stop your Jem'Hadar present with him or her to prevent that.",
      'hand',
      ['stop'],
      (event, { view }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && (hasTrait(p, 'founder') || hasTrait(p, 'vorta'));
        }),
      [
        {
          kind: 'stop',
          of: {
            kind: 'yourPersonnel',
            test: [{ types: ['personnel'], species: ["jem'hadar"] }],
            text: "your Jem'Hadar present with him or her",
            presentWithSubject: true,
          },
        },
      ],
      { preventsOne: true },
    ),
    ordered({
      text: "Kill your Jem'Hadar present with a Treachery Vorta to destroy an event that has a cost equal to or less than that Jem'Hadar's cost.",
      cost: [
        {
          kind: 'kill',
          of: {
            kind: 'yourPersonnel',
            test: [{ types: ['personnel'], species: ["jem'hadar"] }],
            text: "your Jem'Hadar present with a Treachery Vorta",
            presentWith: [
              { types: ['personnel'], skills: ['treachery'], species: ['vorta'] },
              { types: ['personnel'], skills: ['treachery'], keywords: ['vorta'] },
            ],
            recordCost: true,
          },
        },
      ],
      steps: [{ kind: 'destroy', of: { kind: 'eventsInPlay', costAtMost: 'killedCost' } }],
    }),
  ]),
  defineCard('Hidden Resource', [
    // (#2624) Its "When an opponent plays a ship" response waits for an opponent's play (#2440). An interrupt's order,
    // used from the hand, which plays it (Execute Orders, p. 10). The +5 goes to each [Baj] ship the player commands at
    // the use, each change keyed to its ship, so one played later gets none; it lasts until `nextTurn` (Execute Orders ›
    // Move a Ship, p. 10, on Range).
    ordered({
      text: 'Each of your [Baj] ships is Range +5 until the end of this turn.',
      cost: [],
      steps: [
        {
          kind: 'modify',
          of: { kind: 'commandedShips', test: [{ types: ['ship'], affiliations: ['bajoran'] }] },
          changes: { range: 5 },
          text: 'each of your [Baj] ships is Range +5 until the end of this turn',
        },
      ],
    }),
  ]),
  defineCard('Opportunity Seized', [
    // "To play this interrupt, discard a card from beneath your {Ferenginar}." (#2624) is the cost of its order, which
    // the order pays: only a card of the player's own, never a dilemma of the bot's. As a play requirement the rule
    // check warns while none is there. With no such card the order is not offered.
    modifier(
      'To play this interrupt, discard a card from beneath your {Ferenginar}.',
      PLAYED,
      toPlay(ownCardBeneath('Ferenginar', { text: 'you have a card of yours beneath your Ferenginar' })),
    ),
    // Its "When an opponent plays an interrupt" response, and the "Place this interrupt beneath your {Ferenginar}" that
    // ends it, wait for an opponent's play (#2440), so the order plays the interrupt to the discard pile (Execute
    // Orders, p. 10). The player picks one of their [Fer] ships; Range +4 until `nextTurn` (Execute Orders › Move a
    // Ship, p. 10).
    ordered({
      text: 'Your [Fer] ship is Range +4 until the end of the turn.',
      cost: [{ kind: 'discard', of: { kind: 'beneathMission', title: 'Ferenginar', text: 'a card from beneath your Ferenginar' } }],
      steps: [
        {
          kind: 'modify',
          of: { kind: 'yourShip', test: [{ types: ['ship'], affiliations: ['ferengi'] }], text: 'your [Fer] ship' },
          changes: { range: 4 },
          text: 'your [Fer] ship is Range +4 until the end of the turn',
        },
      ],
    }),
  ]),
  defineCard('Superior Position', [
    // An interrupt (#2616, part 12a of #2361), offered from the hand on a dilemma's pending kill of an unstopped [Car]
    // personnel ([Car] is the Cardassian affiliation icon, which the card data writes as the affiliation). It has no
    // cost. The use prevents that one personnel's kill (`preventsOne`) and stops him in its place (`instead: 'stop'`):
    // "Only the word "prevent" will prevent a dilemma effect from occurring in the first place" (Glossary › instead,
    // p. 17). "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the
    // dilemma. … All interrupt response actions are optional." (Glossary › actions › Response actions, p. 15) The play
    // requirement, "more points or command more ships than one of your opponents", reads the opponent's score and ships,
    // which the table does not have (#2242): the prevent does not check it.
    preventAboutTo(
      'When your [Car] personnel is about to be killed by a dilemma, stop that personnel instead.',
      'hand',
      ['kill'],
      (event, { view }) =>
        event.cards.some((c) => {
          const p = unstoppedPersonnel(view, c.id);
          return !!p && hasAffiliation(p, 'cardassian');
        }),
      [],
      { preventsOne: true, instead: 'stop' },
    ),
    // The order (#2616), used from the hand as Coordinated Attack's is: its use plays the interrupt (Rulebook v4, 2.
    // Execute Orders, p. 10: "This includes playing interrupts"). The cost discards the top card of the draw deck; the
    // place takes one [Car] card of the discard pile to the top of the draw deck. The play requirement is the player's
    // to judge (`unchecked`), as Kira Taban Husband and Father's score is.
    ordered({
      text: "Discard the top card of your deck to take a [Car] card from your discard pile and place it on top of its owner's deck.",
      cost: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 1 } }],
      condition: {
        kind: 'unchecked',
        needs: "needs the opponent's score and ships",
        text: 'you have more points or command more ships than one of your opponents',
      },
      steps: [
        {
          kind: 'place',
          of: {
            kind: 'pickedFromSource',
            source: { kind: 'discardPile' },
            upTo: 1,
            test: [{ affiliations: ['cardassian'] }],
            testText: 'a [Car] card',
          },
          to: { kind: 'drawDeckTop' },
        },
      ],
    }),
  ]),
  defineCard('Diversionary Tactics', [
    // "To play this interrupt, discard two [Fed] cards from hand." (#2604) is the cost of its order, which the order
    // pays. As a play requirement the rule check warns while the hand holds fewer than two [Fed] cards.
    modifier(
      'To play this interrupt, discard two [Fed] cards from hand.',
      PLAYED,
      toPlay(holdsInHand((c) => downloadTakes({ test: FED_CARD }, c.row), { text: 'you have two [Fed] cards in hand', min: 2 })),
    ),
    // Its "When an opponent plays an interrupt" response waits for an opponent's play (#2440). The order, used from the
    // hand, plays it (Rulebook v4, 2. Execute Orders, p. 10): the verb place, one [Fed] card of the discard pile to the
    // top of the draw deck. The table has one owner, the player.
    ordered({
      text: "Take a [Fed] card from your discard pile and place it on top of its owner's deck.",
      cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 2, test: FED_CARD, text: 'two [Fed] cards' } }],
      steps: [fromDiscardToDeckTop('a [Fed] card', FED_CARD)],
    }),
  ]),
  defineCard('Ruling Council', [
    // The play requirement (#2605): the rule check warns on a play without it, and the order shows it as its condition.
    modifier(
      'To play this interrupt, you must command [HQ] {Mouth of the Wormhole} and three non-Dissident [TN] personnel.',
      PLAYED,
      toPlay(RULING_COUNCIL_REQUIREMENT),
    ),
    // An interrupt's order, used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This includes
    // playing interrupts"). "Each of your stopped [TN] personnel": every one the player commands, anywhere, with no
    // pick, as Savar Alien Pawn's `each`.
    ordered({
      text: 'Unstop each of your stopped [TN] personnel.',
      cost: [],
      condition: { kind: 'table', ...RULING_COUNCIL_REQUIREMENT },
      steps: [unstop(0, 'stopped [TN] personnel', [{ types: ['personnel'], icons: ['[tn]'] }], { each: true })],
    }),
  ]),
  defineCard('Malcolm Reed Damaged Security Officer', [
    // (#3069) A "may" row of the personnel on the table at the begin of an engagement that involves him, at a mission of
    // the region Delphic Expanse. The random discard is the use's cost, so with an empty hand it is not offered. The verb
    // prevents the engagement: no one wins, and its end stops each involved ship and personnel, him too.
    triggered(
      { when: 'engagement.begins' },
      triggerRow(
        'When an engagement involving this personnel at a Region: Delphic Expanse mission begins, you may discard a random card from hand to prevent that engagement and stop each personnel and ship involved.',
        'table',
        {
          kind: 'engagementBegan',
          where: (event, context) =>
            engagementBeganInvolvingThis(event, context) &&
            !!context.view.missions[event.missionIndex]?.regions.includes('delphic expanse'),
        },
        [preventEngagement()],
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'randomFromHand' } }] },
      ),
    ),
  ]),
  defineCard('Phlox Damaged Doctor', [
    // A prevent of the table (#2880, part 4b-1 of #2763), offered on a dilemma's pending kill of an unstopped personnel
    // present with him (`presentWithSource`) while he is at a mission with the region Delphic Expanse (`regions`), for
    // the one the use names (`preventsOne`). The text says neither "prevent" nor "instead", but its effect returns that
    // personnel to the hand, out of play, so the kill has nothing to act on: a prevent whose step is the return
    // (`eventSubject`). "Only the word "prevent" will prevent a dilemma effect from occurring in the first place"
    // (Glossary › instead, p. 17): an "instead" kill would still have occurred.
    preventAboutTo(
      "When a personnel present is about to be killed by a dilemma, if this personnel is at a Region: Delphic Expanse mission, you may return that personnel to his or her owner's hand.",
      'table',
      ['kill'],
      (event, { view, source }) => {
        const self = unstoppedPersonnel(view, source?.id);
        if (!self || !view.missions[self.missionIndex]?.regions.includes('delphic expanse')) return false;
        return event.cards.some((c) => !!unstoppedPersonnel(view, c.id) && presentWithSource(view, source, c.id));
      },
      [],
      { preventsOne: true, steps: [{ kind: 'return', of: { kind: 'eventSubject' } }] },
    ),
  ]),
  // Enterprise Damaged Starship (#3074): both clauses are read from the game text (`playPlaces/parse.ts`). The [NA] clause's
  // completed mission may be any Delphic Expanse mission of the player's, not only the one the ship is at.
  defineCard('Enterprise Damaged Starship', [
    hostRule('While this ship is at a Region: Delphic Expanse mission, you may play [SF] personnel and equipment aboard this ship.', WHILE),
    hostRule(
      'While you command a completed Region: Delphic Expanse mission and this ship is at a Region: Delphic Expanse mission, you may play [NA] personnel aboard this ship.',
      WHILE,
    ),
  ]),
];
