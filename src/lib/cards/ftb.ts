// The card definitions of FTB, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { destroyEvent, exchangeWithDualUnder, nameCard, revealCards, type SearchDilemmaPileStep } from '../effectSteps';
import { boughtByCost, whenPlayed } from './effectAbilities';
import { changesFacedSelections } from './modifierAbilities';
import { missions } from '../tableView';
import { triggerRow } from '../triggers/model';
import { triggered, usedInAttempt } from './actionAbilities';
import { coreIds } from '../costModels/titles/tableUse';
import { costAction } from './costAbilities';
import { mayCostModel } from '../costModels/titles/mayCost';
import { preventRevealed, unstoppedPersonnel } from '../triggers/titles/aboutTo';
import { atThatMission } from '../triggers/titles/completion';
import { isTheNamedCard, namedFacedThisTurn, sourceFacesRevealed } from '../triggers/titles/reveal';

// The Temporal Thieves (#2911): "you may search your dilemma pile for a dilemma that costs 3 or more [or less] and set
// it aside. Shuffle and replace your dilemma pile and place that dilemma on top of your dilemma pile." A "may" search
// with a fixed cost bound; its Skip searches and shuffles nothing. With no dilemma of that cost the pile is still
// shuffled: "you must perform as much as you can" (Glossary › actions › Effects, p. 15).
const temporalThief = (bound: 'more' | 'less') => {
  const text = `You may search your dilemma pile for a dilemma that costs 3 or ${bound} and set it aside. Shuffle and replace your dilemma pile and place that dilemma on top of your dilemma pile.`;
  const search: SearchDilemmaPileStep = {
    kind: 'searchDilemmaPile',
    ...(bound === 'more' ? { costAtLeast: 3 } : { costAtMost: 3 }),
    may: true,
  };
  return whenPlayed(`When you play this personnel, ${text[0].toLowerCase()}${text.slice(1)}`, { steps: [search], text });
};

export const FTB: CardDefinition[] = [
  defineCard('Ajur Temporal Thief', [temporalThief('more')]),
  defineCard('Boratus Temporal Thief', [temporalThief('less')]),
  defineCard('Kira Nerys Defiant Leader', [
    // (#2873) "If you command [HQ] {Bajor}": a headquarters mission of the card title Bajor, as Opaka Collaborator reads
    // it. The destroy takes one event in play the player picks, on the solo table one of the player's own; with none in
    // play it has no effect (Glossary › actions › Effects, p. 15). Her second clause, "When an opponent plays an
    // interrupt, …", is not modelled: the solo table has no opponent's interrupt (#1758).
    whenPlayed('When you play this personnel, if you command [HQ] {Bajor}, you may destroy an event.', {
      steps: [destroyEvent({ may: true })],
      condition: {
        kind: 'table',
        holds: (r) => missions(r, { headquarters: true, titled: 'Bajor' }).length > 0,
        text: () => 'you command [HQ] Bajor',
      },
      text: 'You may destroy an event.',
    }),
  ]),
  defineCard("Telle Macet's Aide", [
    // Step 3.g of a bot attempt (#2187): he is one of the unstopped attempting personnel, about to face a dual dilemma,
    // and a dual dilemma no attempt faced this turn lies beneath the attempted mission ("this mission": the one he
    // attempts). The table does not record who faced a dilemma, so it reads "this personnel has not faced this turn"
    // as no attempt faced it this turn (`underUnfacedOf`).
    triggered(
      { when: 'dilemma.aboutToFace' },
      triggerRow(
        'When this personnel is about to face a dual dilemma, you may discard three cards from hand to exchange that dilemma with a dual dilemma beneath this mission that this personnel has not faced this turn.',
        'self',
        {
          kind: 'aboutToFaceDilemma',
          self: true,
          where: (event) => event.dilemmaType === 'd' && (event.underUnfaced ?? []).some((c) => c.dilemmaType === 'd'),
        },
        [exchangeWithDualUnder()],
        { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 3, text: 'three cards' } }] },
      ),
    ),
  ]),
  defineCard('Helen Noel Enterprise Psychiatrist', [
    costAction(
      "You may play this personnel at cost +3 to reveal the top four dilemmas of an opponent's dilemma pile and remove each dilemma that has a cost of 1 or more and does not require a skill from the game.",
      mayCostModel(3, 'Remove dilemmas'),
    ),
    // (#3090) In a bot game only (`needsOpponentDilemmaPile`), where the table's dilemma pile is the bot's, "an
    // opponent's dilemma pile". Whether a dilemma requires a skill is read from its text (`textRequiresSkill`): the
    // bot's model of it needs an attempt, and the play has none. A reveal moves no card, so the dilemmas not removed stay
    // on top as they were: "after you reveal a card, it returns to the location it was revealed from" (Glossary ›
    // reveal, p. 19).
    boughtByCost("The remaining dilemmas return to their owner's dilemma pile.", {
      steps: [
        revealCards({ kind: 'dilemmaPileTop', count: 4 }),
        { kind: 'removeFromGame', of: { kind: 'revealedThisWay', costAtLeast: 1, requiresNoSkill: true } },
      ],
      text: "Reveal the top four dilemmas of an opponent's dilemma pile and remove each dilemma that has a cost of 1 or more and does not require a skill from the game. The remaining dilemmas return to their owner's dilemma pile.",
      needsOpponentDilemmaPile: true,
    }),
  ]),
  defineCard('Delivery Boy', [
    // "Plays in your core. When you are about to play a Q event or a Temporal event, you may destroy this
    // event to play that event at cost -3."
    {
      ...costAction('When you are about to play a Q event or a Temporal event, you may destroy this event to play that event at cost -3.', {
        family: 'standingRule',
        usesForPlay: (play, facts) =>
          play.type === 'event' && (play.keywords ?? []).some((k) => k === 'q' || k === 'temporal')
            ? coreIds('Delivery Boy', facts).map((id) => ({ id, amount: 3, effect: 'destroy' as const }))
            : [],
      }),
      rank: 20,
    },
  ]),
  defineCard('George Primmin Starfleet Security', [
    // A mandatory response of the table (#2869, part 5b-2 of #2764), not a prevent, on a dilemma's pending stop of
    // himself (`self`, while he is unstopped): "Some response actions are mandatory. These are written without the word
    // "may"" (Glossary › actions › Response actions, p. 15). The use names one unique unstopped personnel present with
    // him, himself too (`presentSubject`), and marks that one on `turnTimed`, which the next turn clears: the dilemma bot
    // then ignores a stop or a kill of that personnel by this dilemma and by the later ones of the turn, the pending stop
    // of himself too when he names himself: "When a card is selected to perform an action and that card cannot perform
    // that action, that action is ignored" (2. Execute Orders › Facing Dilemmas, p. 11).
    triggered(
      { when: 'dilemma.action' },
      triggerRow(
        'When this personnel is about to be stopped by a dilemma, name a unique personnel present. That personnel cannot be killed or stopped by dilemmas until the end of turn.',
        'table',
        {
          kind: 'aboutTo',
          byDilemma: true,
          self: true,
          where: (event, { view, source }) => event.op === 'stop' && !!unstoppedPersonnel(view, source?.id),
        },
        [{ kind: 'forbid', verb: 'stop', kill: true, of: { kind: 'presentSubject', unique: true }, by: 'dilemmas', until: 'turn' }],
      ),
    ),
  ]),
  defineCard("Marayna's Nebula Inversion Mystery", [
    // (#2862) Mandatory, with no "may": the completion of this mission names a dilemma, by card title alone ("When you
    // name a card, you do so by card title only, not subtitle.", Glossary › naming cards, p. 18), kept on the mission
    // card (`named`) as Sendrii System keeps its name. Its "Any affiliation may attempt this mission." is no ability.
    triggered(
      { when: 'mission.completed' },
      triggerRow('When you complete this mission, name a dilemma.', 'mission', { kind: 'missionCompleted', where: atThatMission }, [
        nameCard({ kind: 'dilemma' }),
      ]),
    ),
    // The prevent and overcome of the named dilemma, while this mission is complete, at any mission the player attempts:
    // a "may" response (Glossary › actions › Response actions, p. 15). A mission that named nothing prevents nothing.
    preventRevealed(
      'When you personnel face that dilemma, you may prevent and overcome it.',
      'mission',
      (event, context) => !!context.sourceSlot?.completed && isTheNamedCard(event, context),
      { may: true },
    ),
  ]),
  defineCard('Two of Two Adaptation Drone', [
    // (#2920) Step 1.b of the attempt, "your personnel begin a mission attempt" (Glossary › attempting missions, p. 16):
    // offered while he is among the attempting personnel. The name is a card title only ("When you name a card, you do
    // so by card title only, not subtitle.", Glossary › naming cards, p. 18), one of the dilemmas beneath the player's
    // missions, kept on his card with the turn (`until: 'turn'`): "This effect lasts until the end of this turn."
    triggered(
      { when: 'attempt.begins' },
      triggerRow(
        'When this personnel begins a mission attempt, you may name a dilemma that is beneath one of your missions.',
        'table',
        { kind: 'attemptStarted', where: (event, { source }) => !!source && event.personnel.includes(source.id) },
        [nameCard({ kind: 'beneathYourMissions' }, 'turn')],
        { may: true },
      ),
    ),
    // The prevent and overcome of the named dilemma, as Tristan Adams Deranged Psychiatrist's (#2141), a "may" (Glossary ›
    // actions › Response actions, p. 15), and only for a copy he faces this turn (`namedFacedThisTurn`). A copy that
    // named nothing, or named it on an earlier turn, prevents nothing.
    preventRevealed(
      'When he faces that dilemma, you may prevent that dilemma and overcome it. This effect lasts until the end of this turn.',
      'self',
      namedFacedThisTurn,
      { may: true },
    ),
  ]),
  defineCard("Arak'Taral Suspicious Second", [
    // (#2918) "When a card is to be chosen by random selection, shuffle together all eligible cards …" (Glossary ›
    // selections, p. 19): offered while this personnel faces the dilemma, so is among its eligible personnel, before the
    // dilemma's first action as Shrouded in Light's (7. Execute Orders › Facing Dilemmas, p. 11). The use leaves the chosen
    // personnel out of the random selections of the faced dilemma's own text until that dilemma ends (`excludeChosen`),
    // one personnel for each card (`max`). Not modelled: a selection that this personnel is not eligible for, and a
    // random selection outside a dilemma's own text.
    usedInAttempt({
      text: 'When this personnel is an eligible target for a random selection, you may exclude a [Cmd] personnel present from that selection.',
      label: 'Exclude from random selections',
      window: 'facingDilemma',
      who: [{ types: ['personnel'], icons: ['[cmd]'] }],
      steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', max: 1 }],
    }),
  ]),
  defineCard('Reyga Young Scientist', [
    // (#3024) Donatra Honorable Commander's prevent of the whole revealed dilemma (#2978, `sourceFacesRevealed`), a "may"
    // (Glossary › actions › Response actions, p. 15). Its cost has two steps, paid in order: his stop, then a remove from
    // the game of two of the player's own cards with the keyword Rule beneath the player's Ferenginar, the player's pick,
    // never an overcome dilemma of the bot's. With fewer than two such cards, or when he is stopped, he is not offered.
    preventRevealed(
      'While this personnel is facing a dilemma that has a cost of 1 or more and does not require a skill, you may stop him and remove two Rule cards from beneath your {Ferenginar} from the game to prevent and overcome that dilemma.',
      'self',
      sourceFacesRevealed(1),
      {
        may: true,
        useCost: [
          { kind: 'stop', of: { kind: 'thisCard' } },
          {
            kind: 'remove',
            of: { kind: 'beneathMission', title: 'Ferenginar', test: [{ keywords: ['rule'] }], text: 'two Rule cards', count: 2 },
          },
        ],
      },
    ),
  ]),
  // (#2827) A selection the dilemma's owner or the player makes by choice is no random selection, and is not changed. Not
  // modelled: a random selection outside the dilemma's own text (`excludeChosen`).
  defineCard('Klag Second Officer', [
    changesFacedSelections(
      'While this personnel is facing a dilemma that requires Honor or Officer, he and each Honor personnel present cannot be randomly selected by that dilemma.',
      { requires: ['honor', 'officer'], to: 'excludeChosen', withSkill: 'honor' },
    ),
  ]),
  // (#2827) As Klag Second Officer.
  defineCard('Neral Seasoned Politician', [
    changesFacedSelections(
      'While this personnel is facing a dilemma that requires Leadership or Treachery, he and each Treachery personnel present cannot be randomly selected by that dilemma.',
      { requires: ['leadership', 'treachery'], to: 'excludeChosen', withSkill: 'treachery' },
    ),
  ]),
];
