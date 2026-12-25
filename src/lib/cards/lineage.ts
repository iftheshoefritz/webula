// The card definitions of Lineage, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { commands, personnel, requiresSkill, viewCardTitleOf } from '../tableView';
import { drawOnPlay, playedPersonnel } from '../triggers/titles/play';
import { ONCE_EACH_TURN } from '../useLimit';
import { defineCard, type CardDefinition } from './model';
import { selfGain } from './modifierAbilities';
import { discardFromHand, download, draw, shuffle, shuffleHandIntoDeck, unstop } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { firstTurn } from '../triggers/titles/turnStart';
import { PERSONNEL_PLUS, triggered, usedInAttempt } from './actionAbilities';
import { ordered, whenPlayed } from './effectAbilities';
import { tableCondition } from '../playModels/rows';
import { costAction } from './costAbilities';
import { COST_RELATED, standingCost } from './missionAbilities';
import type { CostMission } from '../costModels/model';
import { isCompleted, missionRuleModel } from '../costModels/titles/missionRule';
import { shipOf } from '../costModels/titles/ownCostPlace';
import { cardTitleOf, rowCardTitleOf } from '../cardTitle';
import { hasWholeIcon, hasWord } from '../modifiers/words';
import { headquartersSlots } from '../playPlaces/headquarters';
import { hasIcon, titleMatches, typeOf } from '../playPlaces/words';
import { presentWithSource, preventAboutTo, unstoppedPersonnel } from '../triggers/titles/aboutTo';

// The one clause of Obatta Cluster: its place and its cost.
const OBATTA =
  "When you are about to play a [Dom] personnel at your {Founders' Homeworld}, if this mission is complete, you may discard the top card of your deck to play him or her aboard your [Dom] ship.";

// L'Kor Ranking Elder's clause (#2918), the text of his two rows.
const LKOR_EXCLUDES =
  'When this personnel is an eligible target for a random selection, you may discard a Klingon from hand to exclude a [Rom] personnel (or two Klingons) present from that selection.';

export const Lineage: CardDefinition[] = [
  defineCard('Gint Avaricious Author', [
    // (#2876) Up to three, no two of one card title: "Two cards represent the same thing if they have the same card
    // title" (Other Important Rules › Uniqueness, p. 13). "Commodity events and/or Rule cards": an event with the keyword
    // Commodity, or any card with the keyword Rule.
    whenPlayed('When you play this personnel, you may download three different Commodity events and/or Rule cards.', {
      steps: [
        {
          ...download(3, 'three different Commodity events and/or Rule cards', [
            { types: ['event'], keywords: ['commodity'] },
            { keywords: ['rule'] },
          ]),
          pick: { differentTitles: true },
        },
        shuffle(),
      ],
      text: 'You may download three different Commodity events and/or Rule cards.',
    }),
  ]),
  defineCard('Fel Hands-on', [
    // (#2197) Rulebook v4, Glossary › attempting missions, 5.c, p. 16: "all of the personnel involved are stopped and
    // all "When . . . fail a mission attempt" triggers … process." So the row hears the fail after the stop, and the
    // personnel it unstops are those the fail stopped. Removed from the game: "do not place it in any discard pile"
    // (Glossary › remove from the game, p. 19). The two groups are of one size, a card in one of them only.
    triggered(
      { when: 'attempt.failed' },
      triggerRow(
        'When you fail a mission attempt involving this personnel, you may remove him from the game to unstop up to two stopped Breen and an equal number of stopped [Dom] personnel at that mission.',
        'self',
        { kind: 'attemptFailed', self: true },
        [
          unstop(2, 'stopped Breen', [{ types: ['personnel'], species: ['breen'] }], {
            at: 'eventMission',
            pairedWith: {
              test: [{ types: ['personnel'], affiliations: ['dominion'] }],
              testText: 'stopped [Dom] personnel at that mission',
            },
          }),
        ],
        { may: true, useCost: [{ kind: 'remove', of: { kind: 'thisCard' } }] },
      ),
    ),
  ]),
  defineCard('Obrist Temporal Tactician', [
    // A card in the hand (#2148): its use discards it, so the hand it shuffles in is the rest.
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of your first turn, you may discard this card from hand to shuffle your hand into your deck, then draw six cards.',
        'hand',
        { kind: 'turnStarted', where: firstTurn },
        [shuffleHandIntoDeck(), draw(6)],
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'thisCard' } }] },
      ),
    ),
  ]),
  defineCard('Enrique Muniz Dependable Troubleshooter', [
    // Not his own play: none of his species the player commands is the played personnel's, him aside.
    drawOnPlay(
      'When you play a [DS9] personnel of a species you do not command, you may draw a card. You may do this only once each turn.',
      'table',
      (event, { view, source }) => {
        const played = playedPersonnel(event, view);
        if (!played || played.id === source?.id || !played.icons.includes('[ds9]') || !played.species.length) return false;
        const others = personnel(view, { unstopped: true }).filter((p) => p.id !== played.id);
        return !others.some((p) => p.species.some((s) => played.species.includes(s)));
      },
      { limit: ONCE_EACH_TURN },
    ),
  ]),
  defineCard('Infinite Combinations', [
    // An interrupt of the hand (#2399), a "While" one. The cost's personnel shares no species with the target
    // (`notSpeciesOfTarget`); the gain is one level of each skill the target has on the table, with no pick.
    usedInAttempt({
      text: 'While your personnel is facing a dilemma, discard a personnel of a different species from hand to make him or her attributes +2 and gain one level of every skill he or she already has until the end of that dilemma.',
      label: 'Attributes +2 and every skill',
      window: 'facingDilemma',
      source: 'hand',
      cost: [
        {
          kind: 'discard',
          of: {
            kind: 'fromHand',
            count: 1,
            test: [{ types: ['personnel'] }],
            text: 'a personnel of a different species',
            notSpeciesOfTarget: true,
          },
        },
      ],
      steps: [
        { kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(2) },
        { kind: 'gain', target: 'chosenPersonnel', of: { kind: 'everySkillItHas' }, until: 'dilemma' },
      ],
    }),
  ]),
  defineCard('Rule of Acquisition #239', [
    // An interrupt's order (#2620), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10). Both
    // parts before "to" are the cost (Glossary › actions, p. 15), paid in order: a card of the hand discarded, never the
    // interrupt itself, then one of the player's own cards beneath their Ferenginar placed on top of the draw deck. With
    // nothing beneath it, or no Ferenginar, the order is not offered. The condition shows "if you command {Ferenginar}".
    // The download goes beneath the first slot of the player's mission titled Ferenginar (`placeDownloaded`), as Quark's
    // Advice's does, and the stage shuffles the deck (Play and Draw Cards › Important Game Terms, p. 9), the placed card
    // with it.
    ordered({
      text: 'Discard a card from hand and place a card from beneath your {Ferenginar} on top of your deck to download a card and place it beneath your Ferenginar.',
      cost: [
        { kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } },
        {
          kind: 'place',
          of: {
            kind: 'pickedFromSource',
            source: { kind: 'beneathMission', title: 'Ferenginar' },
            text: 'a card from beneath your Ferenginar',
          },
          to: { kind: 'drawDeckTop' },
        },
      ],
      condition: { kind: 'table', ...commands({ of: 'missions', titled: 'Ferenginar' }, '{Ferenginar}') },
      steps: [{ ...download(1, 'a card', [{}]), to: { kind: 'beneathMission', title: 'Ferenginar' } }, shuffle()],
    }),
  ]),
  defineCard('Obatta Cluster Stage Covert Fleet', [
    // (#2857) As Regeneration Alcoves (`ca.ts`), with the complete mission in place of the core: the crew of each [Dom]
    // ship the player has is a place for a [Dom] personnel that their Founders' Homeworld admits. Like every place it
    // only warns; the discard is the cost choice below.
    {
      clause: OBATTA,
      is: 'continuous',
      opens: { when: 'play.declared' },
      model: {
        concern: 'place',
        row: {
          grants: (card, table, add) => {
            const complete = table.slots.some((s) => (s.completed || table.optimistic) && titleMatches(s.mission, 'Obatta Cluster'));
            if (!complete || typeOf(card) !== 'personnel' || !hasIcon(card, '[Dom]')) return;
            if (!headquartersSlots(table, card).some((i) => titleMatches(table.slots[i].mission, "Founders' Homeworld"))) return;
            for (const ship of table.slots.flatMap((s) => s.ships)) if (hasIcon(ship.card, '[Dom]')) add.crew(ship.id);
          },
        },
      },
    },
    standingCost('Obatta Cluster', OBATTA, COST_RELATED),
    // The discard: a play of a [Dom] personnel into a [Dom] ship's crew away from Founders' Homeworld, while the player
    // commands it, offers "discard the top card of your deck" at the printed cost; only while the draw deck holds a card.
    costAction(
      OBATTA,
      missionRuleModel('Obatta Cluster Stage Covert Fleet', 'Obatta Cluster', (play, facts, slot) => {
        const ship = play.type === 'personnel' ? shipOf(play, facts) : undefined;
        const homeworld = (m: CostMission | undefined) =>
          !!m && rowCardTitleOf({ title: m.cardTitle, name: m.name }) === "founders' homeworld";
        return ship &&
          isCompleted(facts, slot) &&
          hasWord(play.affiliation, 'dominion') &&
          hasWord(ship.affiliation, 'dominion') &&
          (facts.missions ?? []).some(homeworld) &&
          !homeworld(facts.missions?.[play.missionIndex ?? -1]) &&
          (facts.drawDeckTop ?? []).length > 0
          ? {
              cost: play.printed,
              reason: 'aboard a [Dom] ship if you discard the top card of your deck',
              choice: { label: 'Discard the top card: aboard a [Dom] ship', cost: play.printed, discardTop: 1 },
            }
          : null;
      }),
    ),
  ]),
  defineCard('Toq', [
    // (#2872) The discard is a "may" cost with the draw after it, as Logan Black's: Skip draws nothing, and an empty hand
    // refuses the discard. Toq is no unique personnel, so he is never the [Rom] Klingon of his own condition.
    whenPlayed('When you play this personnel, if you command a unique [Rom] Klingon, you may discard a card from hand to draw two cards.', {
      steps: [discardFromHand(1, true), draw(2)],
      condition: tableCondition(
        commands(
          { of: 'personnel', unstopped: true, affiliation: 'romulan', species: 'klingon', where: (p) => p.unique === true },
          'a unique [Rom] Klingon',
        ),
      ),
      text: 'You may discard a card from hand to draw two cards.',
    }),
  ]),
  defineCard('Crom Open-minded', [
    // (#2875) A mission "requires Strength" when its requirement text names the skill, either side of an "or"
    // (`requiresSkill`); a headquarters has no requirements. The pick refuses two cards of one species, each card's whole
    // species value, as Respect in Diversity's unstop.
    whenPlayed(
      'When you play this personnel, if you command four missions that require Strength, you may download up to three [Dom] personnel of different species.',
      {
        steps: [
          {
            ...download(3, 'up to three [Dom] personnel of different species', [{ types: ['personnel'], affiliations: ['dominion'] }]),
            pick: { differentSpecies: true },
          },
          shuffle(),
        ],
        condition: tableCondition(
          commands({ of: 'missions', where: (m) => requiresSkill(m, 'Strength') }, 'missions that require Strength', { min: 4 }),
        ),
        text: 'You may download up to three [Dom] personnel of different species.',
      },
    ),
  ]),
  defineCard('Robin Lefler Pragmatic Specialist', [
    // A prevent of the table (#2864, part 1 of #2805), offered on a pending stop by a dilemma that does not require a
    // skill (`dilemmaRequiresSkill` of the event) of at least one other unstopped [TNG] personnel present with her
    // (`presentWithSource`), while a dilemma of the card title of that dilemma is beneath one of the player's missions:
    // "a copy of that dilemma is overcome beneath your mission", a copy being a card of the same card title. "If you
    // carry out all instructions on a dilemma …, then you have overcome that dilemma; place it face up beneath the
    // mission you are attempting." (Execute Orders › Facing Dilemmas, p. 11) "Any number … prevent that" is the stop of
    // those personnel alone (`preventsEach`). The cost stops her (`stop` of `thisCard`).
    preventAboutTo(
      'When any number of your [TNG] personnel present are about to be stopped by a dilemma that does not require a skill, if a copy of that dilemma is overcome beneath your mission, you may stop this personnel to prevent that.',
      'table',
      ['stop'],
      (event, { view, source }) => {
        const title = cardTitleOf(event.dilemma.name).toLowerCase();
        return (
          event.dilemmaRequiresSkill === false &&
          view.missions.some((m) => m.underMission.some((d) => d.type === 'dilemma' && viewCardTitleOf(d) === title)) &&
          event.cards.some((c) => {
            const p = unstoppedPersonnel(view, c.id);
            return !!p && p.id !== source?.id && presentWithSource(view, source, p.id) && hasWholeIcon(p, '[tng]');
          })
        );
      },
      [{ kind: 'stop', of: { kind: 'thisCard' } }],
      { preventsEach: true },
    ),
  ]),
  defineCard("L'Kor Ranking Elder", [
    // (#2918) "When a card is to be chosen by random selection, shuffle together all eligible cards …" (Glossary ›
    // selections, p. 19): offered while this personnel faces the dilemma, so is among its eligible personnel, before the
    // dilemma's first action as Shrouded in Light's (7. Execute Orders › Facing Dilemmas, p. 11). The use leaves the chosen
    // personnel out of the random selections of the faced dilemma's own text until that dilemma ends (`excludeChosen`),
    // one use for each card (`max`). The cost discards a Klingon personnel from hand; the chosen personnel is a [Rom] one
    // or a Klingon, and a second row, free, goes on with the second of "two Klingons" (`after`). Not modelled: a
    // selection that this personnel is not eligible for, and a random selection outside a dilemma's own text.
    usedInAttempt({
      text: LKOR_EXCLUDES,
      label: 'Exclude from random selections',
      window: 'facingDilemma',
      who: [
        { types: ['personnel'], affiliations: ['romulan'] },
        { types: ['personnel'], species: ['klingon'] },
      ],
      cost: [
        { kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'], species: ['klingon'] }], text: 'a Klingon' } },
      ],
      steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', max: 1 }],
    }),
    usedInAttempt({
      text: LKOR_EXCLUDES,
      label: 'Exclude a second Klingon from random selections',
      window: 'facingDilemma',
      who: [{ types: ['personnel'], species: ['klingon'] }],
      steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', max: 2, after: 1 }],
    }),
  ]),
  defineCard('Juliana Tainer Unknowing Automaton', [
    // An attempt ability of the card itself (#2945), offered at the moments of the facing (Execute Orders › Facing
    // Dilemmas, p. 11: "use applicable game text ("When/While . . . facing a dilemma") only before or …"). The cost, what
    // comes before "to" (Glossary › actions, p. 15), reveals three Android personnel of the hand, which stay there: "If you
    // are not told where to place the card afterward, return it to where it came from." (Glossary › reveal, p. 19). The
    // value is a species of the card data, the player's pick, kept on the change (`TimedChange.species`): it replaces her
    // species until the end of that dilemma, so the dilemma bot's species tests read that species alone.
    usedInAttempt({
      text: 'When this personnel is facing a dilemma, you may reveal three Androids from hand to make this personnel become a species of your choice until the end of that dilemma.',
      label: 'Become a species',
      window: 'facingDilemma',
      cost: [
        {
          kind: 'reveal',
          of: { kind: 'fromHand', count: 3, test: [{ types: ['personnel'], species: ['android'] }], text: 'three Androids' },
        },
      ],
      steps: [{ kind: 'gain', target: 'self', of: { kind: 'species' }, until: 'dilemma' }],
    }),
  ]),
  defineCard('Stol Wealthy Cousin', [
    // A counted gain (#2965): the other personnel of his attempting group that are not Ferengi, as the attempt starts.
    selfGain('While this personnel is attempting a mission, he is attributes +1 for each non-Ferengi personnel present (limit +3).', {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      per: { count: 'partners', anyOf: [{ notTraits: ['ferengi'] }] },
      limit: 3,
    }),
  ]),
  defineCard('Azeni Meressa Resistance Spy', [
    // (#2977, 12a-2 of #2816) A "While … facing a dilemma" action, offered at the moments of the facing (Glossary ›
    // attempting missions, 3.h, p. 17), while the faced dilemma's requirements name a skill at two or more levels, as
    // the earlier changes of this dilemma left them. "Lose 5 points to …" is the cost (Glossary › actions, p. 15), so a
    // score of 0 offers nothing (Glossary › lose points, p. 17). One level of the picked skill goes from those
    // requirements until the end of that dilemma: "When a skill is lost (subtracted), only one level of that skill is
    // lost." (Glossary › skills, p. 19). It has no limit, so a second use may take a further level while two are left.
    usedInAttempt({
      text: "While this personnel is facing a dilemma that requires two or more levels of a skill, you may lose 5 points to subtract one level of that skill from that dilemma's requirements.",
      label: 'Subtract a level of a skill',
      window: 'facingDilemma',
      cost: [{ kind: 'score', points: -5 }],
      steps: [{ kind: 'modify', of: { kind: 'dilemmaRequirementSkill' }, amount: -1, atLeast: 2 }],
    }),
  ]),
];
