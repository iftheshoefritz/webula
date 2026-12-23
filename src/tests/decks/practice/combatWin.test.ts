import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { triggerRowsOf } from '../../../lib/triggers';
import { CARD_DEFINITIONS } from '../../../lib/cards';
import { score } from '../../../lib/effectSteps';
import { logEntryText } from '../../../app/decks/practice/gameLogText';

// Issue #2651: "When you win combat …" (Rulebook › Other Important Rules › Combat and Engagements, p. 14: "The player
// with the higher total is the winner. If the totals are tied, there is no winner."). Call to Arms, "Plays in your
// core. When you win combat or an engagement involving two of your personnel who both have a cost of 4 or more, score
// 10 points.", and The Warrior's Anthem, "When you win combat, if you have two or more Assault cards in your discard
// pile, score 5 points.". The combat is Just Like Old Times' (#2649), the engagement BaH!'s (#2650); the other cards
// are invented.

const CTA_TEXT = 'When you win combat or an engagement involving two of your personnel who both have a cost of 4 or more, score 10 points.';
const ANTHEM_TEXT = 'When you win combat, if you have two or more Assault cards in your discard pile, score 5 points.';

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, cost: number, keywords = ''): CardInstance =>
  card(id, {
    type: 'personnel',
    name: `invented ${id}`,
    originalName: `Invented ${id}`,
    affiliation: 'klingon',
    icons: id === 'of' ? '[Cmd]' : '[Stf]',
    skills: id === 'of' ? 'Officer' : 'Security',
    keywords,
    cost: String(cost),
    integrity: '5',
    cunning: '5',
    strength: '5',
  });
const mission = (id: string, name: string, missiontype: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype, quadrant: 'a' });

const JLOT = card('jlot', {
  type: 'event',
  name: 'just like old times',
  originalName: 'Just Like Old Times',
  keywords: 'Assault.',
  gametext:
    'Plays in your core. Order - Destroy this event to begin combat involving your Bajoran Resistance personnel. If you win, score 15 points.',
});
const BAH = card('bah', {
  type: 'event',
  name: 'bah!',
  originalName: 'BaH!',
  keywords: 'Maneuver.',
  gametext:
    'Plays in your core. Order - Destroy this event to begin an engagement involving your [Kli] ship. That ship is Weapons +1. If you win, score 10 points.',
});
const CTA = card('cta', {
  type: 'event',
  name: 'call to arms',
  originalName: 'Call to Arms',
  cost: '3',
  gametext: `Plays in your core. ${CTA_TEXT}`,
});
const ANTHEM = card('wa', {
  type: 'interrupt',
  name: "the warrior's anthem",
  originalName: "The Warrior's Anthem",
  cost: '0',
  gametext: ANTHEM_TEXT,
});
const assault = (id: string) => card(id, { type: 'event', name: id, originalName: id, keywords: 'Assault.' });

// Mission 0 a planet with the away team `team`, and a space mission (2) with a staffed [Kli] ship of `crew`.
function table(opts: {
  team?: CardInstance[];
  crew?: CardInstance[];
  core?: CardInstance[];
  hand?: CardInstance[];
  discard?: CardInstance[];
}): TableState {
  const ship = card(
    'k1',
    {
      type: 'ship',
      name: 'invented ship',
      originalName: 'Invented Ship',
      affiliation: 'klingon',
      staff: '[Cmd][Stf]',
      range: '7',
      weapons: '8',
      shields: '7',
    },
    { crew: opts.crew ?? [] },
  );
  return {
    ...initialTableState,
    segment: 'orders',
    core: [JLOT, BAH, ...(opts.core ?? [])],
    hand: opts.hand ?? [],
    discard: opts.discard ?? [],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission:
        i === 0
          ? mission('m0', 'Moab IV', 'p')
          : i === 1
            ? mission('hq', 'Bajor', 'h')
            : i === 2
              ? mission('m2', 'Invented Nebula', 's')
              : null,
      ships: i === 2 && opts.crew ? [ship] : [],
      awayTeam: i === 0 ? (opts.team ?? []) : [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const next: GameAction = { type: 'effectStep' };
// A combat of Just Like Old Times, its score of 15 on a win, and its end: the order's effect is done.
const combat = (t: TableState, opponent: number): GameState => {
  const begun = run(initialGameState(t), { type: 'useOrder', id: 'jlot', order: 0 }, { type: 'effectStep', missionIndex: 0 });
  const after = run(begun, { type: 'effectStep', opponentTotal: opponent });
  return run(after, ...(after.table.effect?.order?.steps.at(-1)?.step === 'combatResult' && opponent < 15 ? [next, next] : [next]));
};
// An engagement of BaH! with ship k1 at mission 2; the ship's Weapons 9 (8 + 1) against `opponent`.
const engagement = (t: TableState, opponent: number): GameState => {
  const begun = run(initialGameState(t), { type: 'useOrder', id: 'bah', order: 0 }, { type: 'effectStep', missionIndex: 2, shipId: 'k1' });
  const after = run(begun, { type: 'effectStep', opponentTotal: opponent });
  return run(after, ...(opponent < 9 ? [next, next] : [next]));
};
const offers = (s: GameState) => pendingTriggersOf(s).map((o) => o.name);
const take = (s: GameState, name: string): GameState => {
  const offer = pendingTriggersOf(s).find((o) => o.name === name);
  expect(offer).toBeDefined();
  let used = run(s, { type: 'useTrigger', target: offer!.target });
  while (used.table.effect) used = run(used, next);
  return used;
};

const FIGHTER = (id: string, cost: number) => person(id, cost, 'Bajoran Resistance.');

describe('Call to Arms (#2651)', () => {
  it('models the clause twice, once at the result of combat and once at the result of an engagement', () => {
    const definition = CARD_DEFINITIONS.find((d) => d.title === 'Call to Arms');
    expect(definition?.abilities.map((a) => [a.clause, a.opens])).toEqual([
      [CTA_TEXT, { when: 'combat.result' }],
      [CTA_TEXT, { when: 'engagement.result' }],
    ]);
    expect(triggerRowsOf('Call to Arms').map((r) => [r.source, r.event.kind, r.may, r.steps])).toEqual([
      ['core', 'combatResult', false, [score(10)]],
      ['core', 'engagementResult', false, [score(10)]],
    ]);
  });

  it('scores 10 when you win combat involving two of your personnel of cost 4 or more', () => {
    const done = combat(table({ team: [FIGHTER('lu', 4), person('ot', 5)], core: [CTA] }), 1);
    expect(done.table.score).toBe(15);
    expect(offers(done)).toEqual(['Call to Arms']);
    const scored = take(done, 'Call to Arms');
    expect(scored.table.score).toBe(25);
    expect(offers(scored)).toEqual([]);
  });

  it('is not offered on a loss or a tie, nor with fewer than two personnel of cost 4 or more, nor from the hand', () => {
    const team = [FIGHTER('lu', 4), person('ot', 5)];
    // Totals 10: 11 loses, 10 ties.
    expect(offers(combat(table({ team, core: [CTA] }), 11))).toEqual([]);
    expect(offers(combat(table({ team, core: [CTA] }), 10))).toEqual([]);
    expect(offers(combat(table({ team: [FIGHTER('lu', 4), person('ot', 3)], core: [CTA] }), 1))).toEqual([]);
    expect(offers(combat(table({ team: [FIGHTER('lu', 3), person('ot', 3)], core: [CTA] }), 1))).toEqual([]);
    expect(offers(combat(table({ team, hand: [CTA] }), 1))).toEqual([]);
  });

  it('answers an engagement too: the personnel aboard the involved ship', () => {
    const crew = [person('of', 4), person('st', 6)];
    const done = engagement(table({ crew, core: [CTA] }), 1);
    expect(offers(done)).toEqual(['Call to Arms']);
    expect(take(done, 'Call to Arms').table.score).toBe(20);
    expect(offers(engagement(table({ crew: [person('of', 4), person('st', 2)], core: [CTA] }), 1))).toEqual([]);
    expect(offers(engagement(table({ crew, core: [CTA] }), 12))).toEqual([]);
  });
});

describe("The Warrior's Anthem (#2651)", () => {
  const team = [FIGHTER('lu', 2), person('ot', 2)];
  const two = [assault('a1'), assault('a2')];

  it('models the clause as an interrupt of the hand at the result of combat', () => {
    const definition = CARD_DEFINITIONS.find((d) => d.title === "The Warrior's Anthem");
    expect(definition?.abilities.map((a) => [a.clause, a.opens])).toEqual([[ANTHEM_TEXT, { when: 'combat.result' }]]);
    expect(triggerRowsOf("The Warrior's Anthem").map((r) => [r.source, r.event.kind, r.may, r.steps])).toEqual([
      ['hand', 'combatResult', true, [score(5)]],
    ]);
  });

  it('scores 5 when you win combat with two Assault cards in your discard pile', () => {
    // Just Like Old Times, an Assault event, is destroyed into the discard pile: with one more, two.
    const done = combat(table({ team, hand: [ANTHEM], discard: [assault('a1')] }), 1);
    expect(offers(done)).toEqual(["The Warrior's Anthem"]);
    const scored = take(done, "The Warrior's Anthem");
    expect(scored.table.score).toBe(20);
    expect(scored.table.hand).toEqual([]);
    expect(scored.table.discard.map((c) => c.id)).toContain('wa');
  });

  it('is not offered on a loss or a tie, with one Assault card, from the core, nor at an engagement', () => {
    expect(offers(combat(table({ team, hand: [ANTHEM], discard: two }), 11))).toEqual([]);
    expect(offers(combat(table({ team, hand: [ANTHEM], discard: two }), 10))).toEqual([]);
    // Just Like Old Times alone.
    expect(offers(combat(table({ team, hand: [ANTHEM] }), 1))).toEqual([]);
    // A card removed from the game is not in the discard pile.
    expect(offers(combat(table({ team, hand: [ANTHEM], discard: [{ ...assault('a1'), removedFromGame: true }] }), 1))).toEqual([]);
    expect(offers(combat(table({ team, core: [ANTHEM], discard: two }), 1))).toEqual([]);
    expect(offers(engagement(table({ crew: [person('of', 2), person('st', 2)], hand: [ANTHEM], discard: two }), 1))).toEqual([]);
  });
});

// Issue #2735: Ferocity, "Plays in your core. When you win combat or an engagement involving your [Kli] personnel, you
// may destroy this event to randomly kill an opponent's personnel involved." The kill acts on the opponent's personnel,
// who are not on the table (#2242): the use's log tells the player to do it by hand.
const FEROCITY_TEXT =
  "When you win combat or an engagement involving your [Kli] personnel, you may destroy this event to randomly kill an opponent's personnel involved.";
const FEROCITY = card('fe', {
  type: 'event',
  name: 'ferocity',
  originalName: 'Ferocity',
  keywords: 'Assault. Maneuver.',
  gametext: `Plays in your core. ${FEROCITY_TEXT}`,
});
const bajoran = (id: string): CardInstance => {
  const p = FIGHTER(id, 2);
  return { ...p, card: { ...p.card, affiliation: 'bajoran' } };
};

describe('Ferocity (#2735)', () => {
  it('models the clause twice, a "may" of the core with its destroy as the cost and the kill by hand', () => {
    const definition = CARD_DEFINITIONS.find((d) => d.title === 'Ferocity');
    expect(definition?.abilities.map((a) => [a.clause, a.opens])).toEqual([
      [FEROCITY_TEXT, { when: 'combat.result' }],
      [FEROCITY_TEXT, { when: 'engagement.result' }],
    ]);
    expect(triggerRowsOf('Ferocity').map((r) => [r.source, r.event.kind, r.may, r.steps, r.useCost, r.byHand])).toEqual(
      ['combatResult', 'engagementResult'].map((kind) => [
        'core',
        kind,
        true,
        [],
        [{ kind: 'destroy', of: { kind: 'thisCard' } }],
        "randomly kill an opponent's personnel involved",
      ]),
    );
  });

  it('is offered when you win combat involving a [Kli] personnel; the use destroys it and logs the kill by hand', () => {
    const done = combat(table({ team: [FIGHTER('lu', 2), bajoran('ba')], core: [FEROCITY] }), 1);
    expect(offers(done)).toEqual(['Ferocity']);
    const used = take(done, 'Ferocity');
    expect(used.table.core.map((c) => c.id)).toEqual(['bah']);
    expect(used.table.discard.map((c) => c.id)).toContain('fe');
    const entry = used.log.at(-1)!;
    expect(entry).toEqual(expect.objectContaining({ kind: 'triggerUsed', byHand: "randomly kill an opponent's personnel involved" }));
    expect(logEntryText(entry)).toBe("Ferocity: destroyed it, then by hand, randomly kill an opponent's personnel involved");
    expect(offers(used)).toEqual([]);
    // Undo takes the use back, and the entry survives a save.
    expect(run(used, { type: 'undo' }).table.core.map((c) => c.id)).toContain('fe');
    expect(isRecordEntry(JSON.parse(JSON.stringify(entry)))).toBe(true);
  });

  it('is skippable, and not offered on a loss or a tie, with no [Kli] personnel involved, nor from the hand', () => {
    const team = [FIGHTER('lu', 2), bajoran('ba')];
    const won = combat(table({ team, core: [FEROCITY] }), 1);
    const offer = pendingTriggersOf(won).find((o) => o.name === 'Ferocity')!;
    expect(run(won, { type: 'skipTrigger', target: offer.target }).table.core.map((c) => c.id)).toContain('fe');
    // Totals 10: 11 loses, 10 ties.
    expect(offers(combat(table({ team, core: [FEROCITY] }), 11))).toEqual([]);
    expect(offers(combat(table({ team, core: [FEROCITY] }), 10))).toEqual([]);
    expect(offers(combat(table({ team: [bajoran('ba'), bajoran('bb')], core: [FEROCITY] }), 1))).toEqual([]);
    expect(offers(combat(table({ team, hand: [FEROCITY] }), 1))).toEqual([]);
  });

  it('answers an engagement won with [Kli] personnel aboard, not one lost', () => {
    const crew = [person('of', 2), person('st', 2)];
    const done = engagement(table({ crew, core: [FEROCITY] }), 1);
    expect(offers(done)).toEqual(['Ferocity']);
    expect(take(done, 'Ferocity').table.discard.map((c) => c.id)).toContain('fe');
    expect(offers(engagement(table({ crew, core: [FEROCITY] }), 12))).toEqual([]);
  });
});

// Issue #2734: Ja'chuq, "When you win combat or an engagement involving your [Kli] Leadership personnel, choose one of
// your missions. The player to your left places the top card of his or her dilemma pile face up beneath that mission
// (that dilemma is overcome). Remove this interrupt from the game.".
const JACHUQ_TEXT =
  'When you win combat or an engagement involving your [Kli] Leadership personnel, choose one of your missions. The player to your left places the top card of his or her dilemma pile face up beneath that mission (that dilemma is overcome). Remove this interrupt from the game.';
const JACHUQ = card('jq', { type: 'interrupt', name: "ja'chuq", originalName: "Ja'chuq", cost: '0', gametext: JACHUQ_TEXT });
const leader = (id: string, affiliation = 'klingon') =>
  card(id, {
    type: 'personnel',
    name: `invented ${id}`,
    originalName: `Invented ${id}`,
    affiliation,
    icons: '[Cmd]',
    skills: 'Leadership',
    keywords: 'Bajoran Resistance.',
    cost: '2',
    integrity: '5',
    cunning: '5',
    strength: '5',
  });
const dilemma = (id: string): CardInstance => ({
  ...card(id, { type: 'dilemma', name: `dilemma ${id}`, originalName: `Dilemma ${id}` }),
  face: 'down',
});
const withPile = (t: TableState): TableState => ({ ...t, dilemmaPile: [dilemma('d1'), dilemma('d2')] });

describe("Ja'chuq (#2734)", () => {
  it('models the clause twice, as an interrupt of the hand at the result of combat and of an engagement', () => {
    const definition = CARD_DEFINITIONS.find((d) => d.title === "Ja'chuq");
    expect(definition?.abilities.map((a) => [a.clause, a.opens])).toEqual([
      [JACHUQ_TEXT, { when: 'combat.result' }],
      [JACHUQ_TEXT, { when: 'engagement.result' }],
    ]);
    expect(triggerRowsOf("Ja'chuq").map((r) => [r.source, r.event.kind, r.may, r.removeFromGame])).toEqual([
      ['hand', 'combatResult', true, true],
      ['hand', 'engagementResult', true, true],
    ]);
  });

  it('places the top dilemma of the pile face up beneath the picked mission, and is removed from the game', () => {
    const done = combat(withPile(table({ team: [leader('kl'), person('ot', 2)], hand: [JACHUQ] })), 1);
    expect(offers(done)).toEqual(["Ja'chuq"]);
    const offer = pendingTriggersOf(done).find((o) => o.name === "Ja'chuq")!;
    let used = run(done, { type: 'useTrigger', target: offer.target });
    // A pick of the mission: none refused, the headquarters (1) allowed.
    expect(run(used, { type: 'effectStep', missionIndex: 4 }).table.effect).toEqual(used.table.effect);
    used = run(used, { type: 'effectStep', missionIndex: 1 });
    while (used.table.effect) used = run(used, next);
    expect(used.table.missions[1].underMission.map((c) => [c.id, c.face])).toEqual([['d1', 'up']]);
    expect(used.table.dilemmaPile.map((c) => c.id)).toEqual(['d2']);
    expect(used.table.hand).toEqual([]);
    expect(used.table.discard.find((c) => c.id === 'jq')?.removedFromGame).toBe(true);
    const at = used.log.length - 1;
    expect(gameEventsOf(used.log[at], used.table, used.log[at - 1])).toContainEqual(
      expect.objectContaining({ kind: 'placed', to: 'beneathMission', missionIndex: 1, cards: [{ id: 'd1', name: 'Dilemma d1' }] }),
    );
  });

  it('places nothing from an empty dilemma pile, and is still removed from the game', () => {
    const done = combat(table({ team: [leader('kl'), person('ot', 2)], hand: [JACHUQ] }), 1);
    const used = take(done, "Ja'chuq");
    expect(used.table.missions.every((m) => m.underMission.length === 0)).toBe(true);
    expect(used.table.discard.find((c) => c.id === 'jq')?.removedFromGame).toBe(true);
  });

  it('is not offered on a loss or a tie, without a [Kli] Leadership personnel involved, nor from the core', () => {
    const team = [leader('kl'), person('ot', 2)];
    expect(offers(combat(withPile(table({ team, hand: [JACHUQ] })), 11))).toEqual([]);
    expect(offers(combat(withPile(table({ team, hand: [JACHUQ] })), 10))).toEqual([]);
    expect(offers(combat(withPile(table({ team: [leader('kl', 'bajoran'), person('ot', 2)], hand: [JACHUQ] })), 1))).toEqual([]);
    expect(offers(combat(withPile(table({ team: [FIGHTER('lu', 2), person('ot', 2)], hand: [JACHUQ] })), 1))).toEqual([]);
    expect(offers(combat(withPile(table({ team, core: [JACHUQ] })), 1))).toEqual([]);
  });

  it('answers an engagement: the Leadership personnel aboard the involved ship counts', () => {
    const done = engagement(withPile(table({ crew: [leader('kl'), person('st', 2)], hand: [JACHUQ] })), 1);
    expect(offers(done)).toEqual(["Ja'chuq"]);
    const offer = pendingTriggersOf(done).find((o) => o.name === "Ja'chuq")!;
    let used = run(done, { type: 'useTrigger', target: offer.target }, { type: 'effectStep', missionIndex: 2 });
    while (used.table.effect) used = run(used, next);
    expect(used.table.missions[2].underMission.map((c) => c.id)).toEqual(['d1']);
    expect(offers(engagement(withPile(table({ crew: [person('of', 2), person('st', 2)], hand: [JACHUQ] })), 1))).toEqual([]);
  });
});

describe('the result events name the involved cards (#2651)', () => {
  it('lists the involved personnel of a combat, and the ships and personnel of an engagement, through a reload', () => {
    const won = run(
      initialGameState(table({ team: [FIGHTER('lu', 4), person('ot', 5)] })),
      { type: 'useOrder', id: 'jlot', order: 0 },
      { type: 'effectStep', missionIndex: 0 },
      { type: 'effectStep', opponentTotal: 1 },
    );
    const at = won.log.length - 1;
    expect(gameEventsOf(won.log[at], won.table, won.log[at - 1])).toEqual([
      {
        kind: 'combatResult',
        missionIndex: 0,
        result: 'won',
        total: 10,
        opponent: 1,
        personnel: [
          { id: 'lu', name: 'Invented lu' },
          { id: 'ot', name: 'Invented ot' },
        ],
        step: 'combat.result',
      },
    ]);
    const saved = JSON.parse(JSON.stringify(won));
    expect(saved.log.every(isRecordEntry)).toBe(true);
    const restored = run(initialGameState(initialTableState), { type: 'restore', state: saved.table, log: saved.log });
    expect(gameEventsOf(restored.log[at], restored.table, restored.log[at - 1])).toEqual(
      gameEventsOf(won.log[at], won.table, won.log[at - 1]),
    );
    expect(run(won, { type: 'undo' }).table.effect?.order?.steps.at(-1)?.step).toBe('combat');

    const engaged = run(
      initialGameState(table({ crew: [person('of', 4), person('st', 6)] })),
      { type: 'useOrder', id: 'bah', order: 0 },
      { type: 'effectStep', missionIndex: 2, shipId: 'k1' },
      { type: 'effectStep', opponentTotal: 1 },
    );
    const e = engaged.log.length - 1;
    expect(gameEventsOf(engaged.log[e], engaged.table, engaged.log[e - 1])).toEqual([
      expect.objectContaining({
        kind: 'engagementResult',
        result: 'won',
        ships: [{ id: 'k1', name: 'Invented Ship' }],
        personnel: [
          { id: 'of', name: 'Invented of' },
          { id: 'st', name: 'Invented st' },
        ],
      }),
    ]);
  });
});
