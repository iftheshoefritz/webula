import { initialTableState, nextSegmentOf, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { attemptAbilitiesOf } from '../../../app/decks/practice/attemptAbilities';
import { attributesOnTableOf } from '../../../app/decks/practice/attributesOnTable';
import { endOfTurnOffered, pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import type { DeckList } from '../../../types';
import { ATTEMPT_ABILITIES, ATTEMPT_ABILITY_TITLES, changesText, killsAtEndOfTurn } from '../../../lib/attemptAbilities';
import { triggerRowsOf } from '../../../lib/triggers';

// Issue #1835: the abilities used during an attempt (Storil Courageous Captain, Worf Honorable Explorer, Ikat'ika
// Honorable Warrior), their change for the rest of the attempt, and their delayed kill at the end of the turn. The
// titles are real; the rows hold only the fields the readers use, and the rest of the table is invented.

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
});
const named = (id: string, name: string, type: string, extra: Record<string, unknown> = {}) =>
  card(id, { type, name: name.toLowerCase(), originalName: name, ...extra });
const person = (id: string, name = `Crewman ${id}`) => named(id, name, 'personnel', { integrity: '5', cunning: '5', strength: '5' });
const storil = person('storil', 'Storil Courageous Captain');
const worf = person('worf', 'Worf Honorable Explorer');
const ikat = person('ikat', "Ikat'ika Honorable Warrior");
const ship = (crew: CardInstance[]): CardInstance => ({
  ...named('ship', 'U.S.S. Saratoga', 'ship', { weapons: '6', shields: '7', range: '7' }),
  crew,
});
const space = named('m-space', 'Bilana System', 'mission', { missiontype: 's', quadrant: 'a' });
const planet = named('m-planet', 'Moab IV', 'mission', { missiontype: 'p', quadrant: 'a' });
const gamma = named('m-gamma', 'New Bajor', 'mission', { missiontype: 'p', quadrant: 'g' });

function table(crew: CardInstance[], awayTeam: CardInstance[] = [], gammaTeam: CardInstance[] = []): TableState {
  const cards = [planet, space, gamma];
  return {
    ...initialTableState,
    segment: 'playAndDraw',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: cards[i] ?? null,
      ships: i === 1 ? [ship(crew)] : [],
      awayTeam: i === 0 ? awayTeam : i === 2 ? gammaTeam : [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const spaceAttempt: GameAction = { type: 'startAttempt', missionIndex: 1, shipId: 'ship', personnel: 2, subtract: 0 };
const use = (id: string): GameAction => ({ type: 'useAttemptAbility', id, index: 0 });
const weaponsOf = (s: GameState) => attributesOnTableOf(s.table, true).ship?.weapons;

describe('the attempt ability registry (#1835)', () => {
  it('holds Storil and the two shipped-deck rows, each with a delayed kill row, and Security Drills (#1959)', () => {
    // In definition order since #1999, the order of the sets and of each set's index; every reader looks the abilities up by title.
    // The interrupts of the hand of #2401: A Day Long Remembered, Comfort Women, I Need A Little Counseling, Standard
    // Punishment. The interrupts of #2399: Common Enemy, Driven, Infinite Combinations, Natural Instincts, Relative
    // Dimensions, Strength for Our Struggle, Stricken Dumb. The interrupts of #2400: Ascertain, Rule of Acquisition #33.
    // The core events of #2528 and #2524: Overrun, Rousing Reminiscence.
    // The interrupt and the core event of #2562: Cluttering Irrelevancies, Lingering Grief.
    // The core events of #2563: Helping Hand, Vulcan Mindmeld.
    // The core events of #2564: Confessions in the Pale Moonlight, Interlink Module. Of #2565: Power Shift.
    // The interrupts of #2598: Dominion Hierarchy, I'm a Doctor, Not a Bricklayer, Interspatial Fissures, Long-Distance
    // Assistance, Mission Briefing, Protection of the Tal Shiar, Rise to the Occasion, Secret Agenda, Shady Resources, The
    // Founder is Wise, Ties of Blood and Water. The interrupts of #2599: Advanced Tactical Training, Dark Secrets, He Speaks
    // in Shale, Perilous Proposal, Relentless Attacks, The Big Picture.
    // The interrupts of #2642: Means of Control, We Are Klingon, We Require Your Expertise. Of #2690: Lying in Wait.
    // Of #2618: Triquadric Algorithms. Of #2610: Reconfigure. Of #2665: Discreet Inquiry.
    // The abilities of #2788: D'Vela, Columbia The Second Warp Five Ship, William T. Riker Exchange Officer, Naomi Wildman
    // Obliging Assistant, Vulcan Tricorder, Deanna Troi Par'Mach'kai, Hugh Rogue Borg, Kasidy Yates Resolute Bride.
    // The abilities of #2914: Elim Garak Crafty Underling, Martok Welcome Presence, John Harriman Captain of the Enterprise.
    // The abilities of #2918: Arak'Taral Suspicious Second, Remata'Klan Unit Leader, Travis Mayweather Opportunistic
    // Sergeant, L'Kor Ranking Elder.
    // The abilities of #2919: Dereth Determined Honatta, Sinaren.
    // The abilities of #2921: Akorem Laan Misguided Mystic, Rom Professional Soldier.
    // The ability of #2945: Juliana Tainer Unknowing Automaton.
    // The abilities of #2963: Michael Eddington Loyal Leader, Goval Follower of the One, Dukat Anjohl Tennan.
    // The abilities of #2962: B-4 Dangerous Simpleton, Lal Beloved, Soong-type Android.
    // The ability of #2841: Lyndsay Ballard Back From the Dead.
    // The abilities of #2970: Fiona McKenzie Experienced Corporal, The Sirah The Storyteller.
    // The ability of #2799: Vorik Unflappable.
    // The ability of #2975: Umat'Adan Eager Fifth.
    // The abilities of #2969: Kravin, Orta Resistance Leader, Revised Neelix Hedgehog Ops Officer.
    // The abilities of #2976: Khod Conniving Captain, Kras Merciless Officer.
    // The abilities of #2983: Noah Lessing Driven Officer, Silik Chameleon, Jadzia Dax Exhilarated Explorer.
    // The abilities of #2981: Jonathan Archer Damaged Captain, Mortimer Harren Reclusive Genius.
    // The abilities of #2984: Resistance Rifle, Razka Karn Scavenger, Chang Gorkon's Chief of Staff.
    // The ability of #2978: Vidiian Harvester.
    // The abilities of #2977: Charles Tucker III Chief Engineer, Cal Hudson Nostalgic Rebel, Azeni
    // Meressa Resistance Spy.
    // The abilities of #2985: Melora Pazlar Independent Personality, Richard Galen Legendary Archaeologist.
    // The abilities of #2980: Worf First Officer, Alyssa Ogawa Chief Medical Officer.
    // The abilities of #3017: Julian Bashir "Unnatural Freak", Santos Squad Leader.
    // The abilities of #3016: Gannet Brooks Undercover Operative, Elim Garak Agent of the Obsidian Order, Aamin Marritza
    // Honorable Patriot.
    // The abilities of #3019: U.S.S. Pasteur Medical Ship, T'Greth Pilgrim Contender.
    // The ability of #2826: Sirna Kolrami Famed Strategist.
    // The ability of #3021: Benjamin Maxwell Misguided Maverick.
    // The abilities of #3018: Tasha Yar Tactical Officer, Rudolph Ransom Devious Captain.
    expect([...ATTEMPT_ABILITY_TITLES].sort()).toEqual([
      'A Day Long Remembered',
      'Aamin Marritza Honorable Patriot',
      'Advanced Tactical Training',
      'Akorem Laan Misguided Mystic',
      'Alyssa Ogawa Chief Medical Officer',
      "Arak'Taral Suspicious Second",
      'Ascertain',
      'Azeni Meressa Resistance Spy',
      'B-4 Dangerous Simpleton',
      'Benjamin Maxwell Misguided Maverick',
      'Borg Queen Guardian of the Hive',
      'Cal Hudson Nostalgic Rebel',
      'Cavit Apprehensive First Officer',
      "Chang Gorkon's Chief of Staff",
      'Charles Tucker III Chief Engineer',
      'Cluttering Irrelevancies',
      'Columbia The Second Warp Five Ship',
      'Comfort Women',
      'Common Enemy',
      'Confessions in the Pale Moonlight',
      'Covenant',
      "D'Vela",
      'Dark Secrets',
      "Deanna Troi Par'Mach'kai",
      'Deleted Subroutines',
      'Dereth Determined Honatta',
      'Discreet Inquiry',
      'Dominion Hierarchy',
      'Driven',
      'Dukat Anjohl Tennan',
      'Elim Garak Agent of the Obsidian Order',
      'Elim Garak Crafty Underling',
      'Explicit Orders',
      'Fiona McKenzie Experienced Corporal',
      'Fitting In',
      'Gannet Brooks Undercover Operative',
      'Goval Follower of the One',
      'He Speaks in Shale',
      'Helping Hand',
      'Honatta',
      'Hugh Rogue Borg',
      'I Need A Little Counseling',
      "I'm a Doctor, Not a Bricklayer",
      "Ikat'ika Honorable Warrior",
      'Infinite Combinations',
      'Interlink Module',
      'Interspatial Fissures',
      'Jadzia Dax Exhilarated Explorer',
      // #2913: the gained text of `kirkExperiencedCommander.test.ts`.
      'James T. Kirk Experienced Commander',
      'John Frederick Paxton Man of His Word',
      'John Harriman Captain of the Enterprise',
      'Jonathan Archer Damaged Captain',
      'Julian Bashir "Unnatural Freak"',
      'Julian Bashir Displaced Doctor',
      'Juliana Tainer Unknowing Automaton',
      'Kasidy Yates Resolute Bride',
      "Keiko O'Brien Pah-Wraith Hostage",
      'Khod Conniving Captain',
      'Kras Merciless Officer',
      'Kravin',
      "L'Kor Ranking Elder",
      'Lal Beloved',
      'Lingering Grief',
      'Long-Distance Assistance',
      'Lying in Wait',
      'Lyndsay Ballard Back From the Dead',
      'Mardel Overseer',
      'Martok Welcome Presence',
      'Means of Control',
      'Melora Pazlar Independent Personality',
      'Michael Eddington Loyal Leader',
      'Mission Briefing',
      'Mortimer Harren Reclusive Genius',
      'Naomi Wildman Astrometrics Officer',
      'Naomi Wildman Obliging Assistant',
      'Natural Instincts',
      'Neural Transceiver',
      'Noah Lessing Driven Officer',
      'Orta Resistance Leader',
      'Overrun',
      'Perilous Proposal',
      'Power Shift',
      'Protection of the Tal Shiar',
      'Razka Karn Scavenger',
      'Reconfigure',
      'Relative Dimensions',
      'Relentless Attacks',
      "Remata'Klan Unit Leader",
      'Resistance Rifle',
      'Revised Neelix Hedgehog Ops Officer',
      'Richard Galen Legendary Archaeologist',
      'Rise to the Occasion',
      'Rom Professional Soldier',
      'Rousing Reminiscence',
      'Rudolph Ransom Devious Captain',
      'Rule of Acquisition #33',
      'Santos Squad Leader',
      'Secret Agenda',
      'Security Drills',
      'Shady Resources',
      'Shrouded in Light',
      'Silik Chameleon',
      'Sinaren',
      'Sirna Kolrami Famed Strategist',
      'Soong-type Android',
      'Standard Punishment',
      'Storil Courageous Captain',
      'Strength for Our Struggle',
      'Stricken Dumb',
      "T'Greth Pilgrim Contender",
      'Tasha Yar Tactical Officer',
      'Team of Ambassadors',
      'Team of Infiltrators',
      'The Big Picture',
      'The Enemy of My Enemy',
      'The Founder is Wise',
      'The Promise',
      'The Rite of Emergence',
      'The Sirah The Storyteller',
      'Ties of Blood and Water',
      'Travis Mayweather Opportunistic Sergeant',
      'Triquadric Algorithms',
      'U.S.S. Pasteur Medical Ship',
      "Umat'Adan Eager Fifth",
      'Untapped Influence',
      'Vidiian Harvester',
      'Vorik Unflappable',
      'Vulcan Mindmeld',
      'Vulcan Tricorder',
      'We Are Klingon',
      'We Require Your Expertise',
      'William T. Riker Exchange Officer',
      'Worf First Officer',
      'Worf Honorable Explorer',
    ]);
    for (const a of ATTEMPT_ABILITIES.filter(killsAtEndOfTurn)) {
      expect(triggerRowsOf(a.title).map((r) => [r.event.kind, r.source, r.useCost, r.afterAbility])).toEqual([
        ['turnEnding', 'table', [{ kind: 'kill', of: { kind: 'thisCard' } }], 0],
      ]);
    }
    expect(changesText({ weapons: 5 })).toBe('Weapons +5');
    expect(changesText({ integrity: 2, cunning: 2, strength: 2 })).toBe('attributes +2');
  });
});

describe("Storil's ability (#1835)", () => {
  const start = () => run(initialGameState(table([storil, person('c2')])), spaceAttempt);

  it('is offered only while he is an unstopped member of the attempting group', () => {
    expect(attemptAbilitiesOf(initialGameState(table([storil])))).toEqual([]);
    const offers = attemptAbilitiesOf(start());
    expect(offers.map((o) => [o.id, o.targetId, o.ability.label])).toEqual([['storil', 'ship', 'Weapons +5']]);
    const stopped = run(start(), { type: 'setStopped', ids: ['storil'], stopped: true });
    expect(attemptAbilitiesOf(stopped)).toEqual([]);
  });

  it("raises the ship's Weapons by 5 for the rest of the attempt, in one entry, once a turn; one undo takes it back", () => {
    const before = start();
    expect(weaponsOf(before)).toBeUndefined();
    const used = run(before, use('storil'));
    expect(used.table.attempt?.timed).toEqual([
      { title: 'Storil Courageous Captain', sourceId: 'storil', targetId: 'ship', changes: { weapons: 5 } },
    ]);
    expect(weaponsOf(used)).toBe(11);
    expect(attributesOnTableOf(used.table, false)).toEqual({});
    expect(used.log).toHaveLength(before.log.length + 1);
    expect(logEntryText(used.log.at(-1)!)).toBe(
      'Storil Courageous Captain: made U.S.S. Saratoga Weapons +5 until the end of this mission attempt; it is killed at the end of this turn',
    );
    expect(attemptAbilitiesOf(used)).toEqual([]);
    expect(run(used, use('storil'))).toBe(used);
    const undone = run(used, { type: 'undo' });
    expect(undone.table.attempt?.timed).toBeUndefined();
    expect(attemptAbilitiesOf(undone)).toHaveLength(1);
  });

  it('ends with the attempt: the Weapons go back to printed', () => {
    const ended = run(start(), use('storil'), { type: 'endAttempt' });
    expect(ended.table.attempt).toBeUndefined();
    expect(weaponsOf(ended)).toBeUndefined();
  });

  // Rulebook v4, "3. Discard Excess Cards", p. 13: "Next, you may complete any actions that happen 'at the end of
  // each of your turns.' … Once you have done these things, your turn ends. At this time, all stopped cards … become
  // unstopped" (#1946).
  const advance: GameAction = { type: 'advanceSegment' };
  const killOffers = (s: GameState) => pendingTriggersOf(s).map((o) => [o.row.title, o.source?.id, o.event.kind]);

  it('takes the turn through discard, with 7 or fewer cards in hand, and offers the kill there', () => {
    const used = run(start(), use('storil'), { type: 'endAttempt' });
    expect(used.table.segment).toBe('orders');
    expect(pendingTriggersOf(used)).toEqual([]);
    expect(endOfTurnOffered(used)).toBe(true);
    expect(nextSegmentOf(used.table, endOfTurnOffered(used))).toBe('discard');
    const discard = run(used, advance);
    expect([discard.table.segment, discard.table.turn]).toEqual(['discard', 1]);
    expect(killOffers(discard)).toEqual([['Storil Courageous Captain', 'storil', 'turnEnding']]);
    // One undo goes back to orders.
    expect(run(discard, { type: 'undo' }).table.segment).toBe('orders');
  });

  it('keeps the offer through the discards of the segment; taken, he goes to the discard pile this turn, and one undo restores him', () => {
    const discard = run(start(), use('storil'), { type: 'endAttempt' }, advance);
    const moved = run(discard, { type: 'move', id: 'c2', to: 'discard' });
    const offers = pendingTriggersOf(moved);
    expect(offers.map((o) => [o.row.title, o.source?.id])).toEqual([['Storil Courageous Captain', 'storil']]);
    const killed = run(moved, { type: 'useTrigger', target: offers[0].target });
    expect(killed.table.discard.map((c) => c.id)).toEqual(['c2', 'storil']);
    expect(killed.table.turn).toBe(1);
    expect(killed.log.at(-1)).toMatchObject({ kind: 'triggerUsed', turn: 1, segment: 'discard' });
    expect(logEntryText(killed.log.at(-1)!)).toBe('Storil Courageous Captain: killed it');
    expect(pendingTriggersOf(killed)).toEqual([]);
    const undone = run(killed, { type: 'undo' });
    expect(undone.table.missions[1].ships[0].crew?.map((c) => c.id)).toEqual(['storil']);
    expect(pendingTriggersOf(undone)).toHaveLength(1);
  });

  it('is gone once skipped, and the turn still ends with it untaken, with no offer at the start of the next turn', () => {
    const discard = run(start(), use('storil'), { type: 'endAttempt' }, advance);
    const skipped = run(discard, { type: 'skipTrigger', target: pendingTriggersOf(discard)[0].target });
    expect(pendingTriggersOf(skipped)).toEqual([]);
    const next = run(discard, advance);
    expect([next.table.segment, next.table.turn]).toEqual(['playAndDraw', 2]);
    expect(pendingTriggersOf(next)).toEqual([]);
    expect(next.table.missions[1].ships[0].crew?.map((c) => c.id)).toEqual(['storil', 'c2']);
  });

  it('sets up no kill without a use, and none a turn later', () => {
    const ended = run(start(), { type: 'endAttempt' });
    expect(endOfTurnOffered(ended)).toBe(false);
    const next = run(ended, advance);
    expect([next.table.segment, next.table.turn]).toEqual(['playAndDraw', 2]);
    expect(pendingTriggersOf(next)).toEqual([]);
    const twoLater = run(start(), use('storil'), { type: 'endAttempt' }, advance, advance, advance, advance);
    expect(twoLater.table.turn).toBe(3);
    expect(pendingTriggersOf(twoLater)).toEqual([]);
  });

  it('still offers, in a save from before #1946, a kill pending at the start of the next turn', () => {
    // The old log: the use, then a next turn straight from orders, with no discard segment.
    const used = run(start(), use('storil'), { type: 'endAttempt' });
    const old = run(used, { type: 'nextTurn' });
    expect(old.log.at(-1)).toMatchObject({ kind: 'nextTurn', turn: 2 });
    const offers = pendingTriggersOf(old);
    expect(offers.map((o) => [o.row.title, o.source?.id, o.event.kind])).toEqual([['Storil Courageous Captain', 'storil', 'turnStarted']]);
    const killed = run(old, { type: 'useTrigger', target: offers[0].target });
    expect(killed.table.discard.map((c) => c.id)).toEqual(['storil']);
  });

  it('is offered again the next turn', () => {
    const used = run(start(), use('storil'), { type: 'endAttempt' }, { type: 'nextTurn' });
    expect(attemptAbilitiesOf(run(used, spaceAttempt)).map((o) => o.id)).toEqual(['storil']);
  });

  it('keeps the change in a save, and drops a malformed one alone', () => {
    const used = run(start(), use('storil'));
    const cards = [planet, space, gamma, storil, person('c2'), ship([])];
    const deck: DeckList = Object.fromEntries(cards.map((c) => [c.id, { count: 1, row: c.card }]));
    const saved = JSON.parse(JSON.stringify(toSavedGame(used.table, deck, 'builder', undefined, undefined, used.log)));
    const restored = fromSavedGame(JSON.stringify(saved), deck);
    expect(restored?.table.attempt?.timed).toEqual(used.table.attempt?.timed);
    saved.table.attempt.timed = [{ title: 'x', sourceId: 'a', targetId: 'b', changes: { weapons: 'five' } }];
    const repaired = fromSavedGame(JSON.stringify(saved), deck);
    expect(repaired?.table.attempt).toBeDefined();
    expect(repaired?.table.attempt?.timed).toBeUndefined();
  });
});

describe("Worf's and Ikat'ika's abilities (#1835)", () => {
  const away = (slot: number, crew: CardInstance[]) =>
    run(initialGameState(slot === 0 ? table([], crew) : table([], [], crew)), {
      type: 'startAttempt',
      missionIndex: slot,
      personnel: crew.length,
      subtract: 0,
    });

  it("Worf is offered only at a [GQ] mission; Ikat'ika anywhere", () => {
    expect(attemptAbilitiesOf(away(0, [worf, ikat])).map((o) => o.id)).toEqual(['ikat']);
    expect(attemptAbilitiesOf(away(2, [worf, ikat])).map((o) => o.id)).toEqual(['worf', 'ikat']);
  });

  it('makes him attributes +2 for the rest of the attempt', () => {
    const used = run(away(2, [worf]), use('worf'));
    expect(attributesOnTableOf(used.table, true).worf).toEqual({ integrity: 7, cunning: 7, strength: 7 });
    expect(logEntryText(used.log.at(-1)!)).toBe(
      'Worf Honorable Explorer: made itself attributes +2 until the end of this mission attempt; it is killed at the end of this turn',
    );
    expect(attributesOnTableOf(run(used, { type: 'endAttempt' }).table, true).worf).toBeUndefined();
  });

  // Glossary › "actions" › Effects, p. 16: "if one commands a stopped Ikat'ika, Honorable Warrior at the end of his
  // turn, Ikat'ika will be killed by his ability if it was used earlier that turn" (#1946).
  it("kills a stopped Ikat'ika at the end of the turn, before the next turn unstops him", () => {
    const stopped = run(away(0, [ikat]), use('ikat'), { type: 'endAttempt' }, { type: 'setStopped', ids: ['ikat'], stopped: true });
    const discard = run(stopped, { type: 'advanceSegment' });
    expect(discard.table.segment).toBe('discard');
    expect(discard.table.missions[0].awayTeam.find((c) => c.id === 'ikat')?.stopped).toBe(true);
    const offers = pendingTriggersOf(discard);
    expect(offers.map((o) => [o.row.title, o.source?.id])).toEqual([["Ikat'ika Honorable Warrior", 'ikat']]);
    const killed = run(discard, { type: 'useTrigger', target: offers[0].target });
    expect(killed.table.turn).toBe(1);
    expect(killed.table.discard.map((c) => c.id)).toEqual(['ikat']);
    expect(killed.table.missions[0].awayTeam).toEqual([]);
  });
});
