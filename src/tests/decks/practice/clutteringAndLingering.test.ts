// Issue #2562 (part 1 of #2476): Cluttering Irrelevancies, an interrupt of the hand, and Lingering Grief, an event of the
// core, two attempt abilities while your personnel is facing a dilemma, offered on the revealed dilemma as Security
// Drills is. "Interrupts will indicate when they can be used by using the word "when" …, the word "while" …" (Play and
// Draw Cards, p. 8). Cluttering Irrelevancies' last sentence, the return of the Hologram at the end of the attempt, is a
// delayed trigger row on the target of its use (#2815).
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf, gainOptionsOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { findInstanceAnywhere, type CardInstance, type TableAction } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid, gainStepsOf } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { attributeOf, timedSkillLossOf, timedSkillsOf } from '../../../lib/modifiers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// `?fixture=bot-drills` (Bynars' Password revealed at Bilana System, a space mission) with the cards of a test.
const deal = (cards: { crew?: string[]; hand?: string[]; core?: string[] }): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
    ...(cards.crew ? { crew: rowsOf(...cards.crew) } : {}),
    ...(cards.hand ? { hand: rowsOf(...cards.hand) } : {}),
    ...(cards.core ? { core: rowsOf(...cards.core) } : {}),
  });
  return initialGameState(table);
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const crewOf = (s: GameState) => s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!;
const inPlay = (s: GameState, name: string) => find(crewOf(s).crew ?? [], name);
const offersOf = (s: GameState, title: string) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(title));
const attribute = (s: GameState, id: string, q: 'integrity' | 'cunning' | 'strength') =>
  attributeOf(tableReadOf(s.table).view, modifierCardOf(findInstanceAnywhere(s.table, id)!.instance), q);
const skillsGained = (s: GameState, id: string) => timedSkillsOf(tableReadOf(s.table).view, id);
const gametextOf = (title: string) => cardData.find((r) => r.originalName === title)!.gametext;
const rowOf = (title: string) => ATTEMPT_ABILITIES.find((a) => a.title === title)!;
const resolve = (s: GameState): GameState => {
  const r = botResolveOf(s.table);
  if (!r.resolvable) throw new Error('not resolvable');
  const top = s.table.dilemmaStack[0];
  const action: TableAction = {
    type: 'resolveDilemma',
    dilemmaId: top.id,
    dilemma: "Bynars' Password",
    changes: r.changes,
    notes: r.notes,
    ...(r.move ? { move: r.move } : {}),
  };
  return run(s, action);
};

describe('Cluttering Irrelevancies (#2562)', () => {
  // "When your Hologram is facing a dilemma, name a skill. That Hologram gains that skill and is attributes +2 until the
  // end of that dilemma. At the end of this mission attempt, return that Hologram to its owner's hand."
  const s = deal({ crew: ['Vic Fontaine Vegas Crooner', 'Saavik Protegee'], hand: ['Cluttering Irrelevancies'] });
  const vic = inPlay(s, 'Vic Fontaine Vegas Crooner').id;
  const cluttering = find(s.table.hand, 'Cluttering Irrelevancies').id;

  it('quotes its first two sentences, a "When" interrupt of the hand while facing a dilemma', () => {
    const row = rowOf('Cluttering Irrelevancies');
    expect(gametextOf('Cluttering Irrelevancies').startsWith(row.text.toLowerCase())).toBe(true);
    expect(row).toMatchObject({ window: 'facingDilemma', source: 'hand' });
    expect(attemptAbilityRowValid(row)).toBe(true);
    expect(cardDefinitionOf('Cluttering Irrelevancies')!.abilities[0].opens).toEqual({ when: 'dilemma.action' });
  });

  it('is offered for each Hologram of the crew only: Vic and the fixture’s Revised Janeway, not Saavik', () => {
    const janeway = inPlay(s, 'Revised Janeway Cold-Blooded Killer *VP').id;
    const saavik = inPlay(s, 'Saavik Protegee').id;
    const targets = offersOf(s, 'Cluttering Irrelevancies').map((o) => o.targetId);
    expect(targets.sort()).toEqual([janeway, vic].sort());
    expect(targets).not.toContain(saavik);
  });

  it('gains the named skill and attributes +2 until the end of that dilemma, and plays the interrupt', () => {
    const skill = gainOptionsOf(s.table, gainStepsOf(rowOf('Cluttering Irrelevancies'))[0], vic)
      .map((o) => o.key)
      .find((k) => k === 'Treachery')!;
    expect(skill).toBe('Treachery');
    const before = attribute(s, vic, 'cunning');
    const used = run(s, { type: 'useAttemptAbility', id: cluttering, index: 0, targetId: vic, gains: [skill] });
    expect(used.table.discard.map((c) => c.id)).toContain(cluttering);
    expect(skillsGained(used, vic)).toEqual(['Treachery']);
    expect(attribute(used, vic, 'cunning')).toBe(before + 2);
    expect(attribute(used, vic, 'strength')).toBe(attribute(s, vic, 'strength') + 2);
    expect(logEntryText(used.log.at(-1)!)).toMatch(/^Cluttering Irrelevancies: played it, made Vic Fontaine Vegas Crooner /);
    const after = resolve(used);
    expect(skillsGained(after, vic)).toEqual([]);
    expect(attribute(after, vic, 'cunning')).toBe(before);
  });
});

describe("Cluttering Irrelevancies' return at the end of the attempt (#2815)", () => {
  const TITLE = 'Cluttering Irrelevancies';
  const VIC = 'Vic Fontaine Vegas Crooner';
  const s = deal({ crew: [VIC, 'Saavik Protegee'], hand: [TITLE] });
  const vic = inPlay(s, VIC).id;
  const cluttering = find(s.table.hand, TITLE).id;
  const mission = s.table.attempt!.missionIndex;
  const use: GameAction = { type: 'useAttemptAbility', id: cluttering, index: 0, targetId: vic, gains: ['Treachery'] };
  const offers = (g: GameState) => pendingTriggersOf(g).filter((o) => o.name === TITLE);
  const take = (g: GameState) => run(g, { type: 'useTrigger', target: offers(g)[0].target });
  const fail: GameAction = { type: 'endAttempt' };

  it('returns that Hologram, stopped by the fail, to the hand, as a mandatory response with no pick', () => {
    const used = run(s, use);
    expect(offers(used)).toEqual([]);
    const failed = run(used, fail);
    expect(inPlay({ ...failed, table: { ...failed.table, attempt: s.table.attempt } }, VIC).stopped).toBe(true);
    expect(offers(failed)).toMatchObject([{ row: { may: false }, usedOn: vic }]);
    const after = take(failed);
    expect(after.table.hand.map((c) => c.id)).toContain(vic);
    expect(after.table.hand.find((c) => c.id === vic)!.stopped).toBeFalsy();
    expect(after.table.discard.map((c) => c.id)).toContain(cluttering);
    expect(offers(after)).toEqual([]);
    expect(logEntryText(after.log.at(-1)!)).toMatch(/Vic Fontaine Vegas Crooner/);
  });

  it("returns the Hologram after the dilemma's Resolve and a reload", () => {
    const resolved = resolve(run(s, use));
    const failed: GameState = JSON.parse(JSON.stringify(run(resolved, fail)));
    expect(offers(failed)).toHaveLength(1);
    expect(take(failed).table.hand.map((c) => c.id)).toContain(vic);
  });

  it('returns the Hologram when the mission is completed', () => {
    const done = run(s, use, { type: 'setMissionCompleted', missionIndex: mission, completed: true });
    expect(offers(done)).toMatchObject([{ event: { kind: 'missionCompleted' }, usedOn: vic }]);
    expect(take(done).table.hand.map((c) => c.id)).toContain(vic);
  });

  it('is not offered with no use in the attempt, with the Hologram gone, or in a later attempt', () => {
    expect(offers(run(s, fail))).toEqual([]);
    const killed = run(s, use, { type: 'move', id: vic, to: 'discard' }, fail);
    expect(offers(killed)).toEqual([]);
    const later = run(s, use, fail, { type: 'nextTurn' }, { type: 'startAttempt', missionIndex: mission, personnel: 5, subtract: 0 }, fail);
    expect(offers(later)).toEqual([]);
  });
});

describe('Lingering Grief (#2562)', () => {
  // "Plays in your core. While your personnel is facing a dilemma, you may discard an interrupt (or an Honor
  // personnel) from hand to make that personnel lose all of his or her skills until the end of that dilemma."
  const s = deal({
    crew: ['Saavik Protegee'],
    hand: ['Alternate Identity', 'Worf Son of Mogh', 'Minuet Jazz Lover'],
    core: ['Lingering Grief'],
  });
  const saavik = inPlay(s, 'Saavik Protegee').id;
  const grief = find(s.table.core, 'Lingering Grief').id;
  const interrupt = find(s.table.hand, 'Alternate Identity').id;
  const honor = find(s.table.hand, 'Worf Son of Mogh').id;
  const noHonor = find(s.table.hand, 'Minuet Jazz Lover').id;

  it('quotes its clause, a "While" event of the core while facing a dilemma', () => {
    const row = rowOf('Lingering Grief');
    expect(gametextOf('Lingering Grief')).toContain(row.text.toLowerCase());
    expect(row).toMatchObject({ window: 'facingDilemma', source: 'core' });
    expect(attemptAbilityRowValid(row)).toBe(true);
  });

  it('is offered for a facing personnel while the hand holds an interrupt or an Honor personnel', () => {
    expect(offersOf(s, 'Lingering Grief').map((o) => o.targetId)).toContain(saavik);
    const without = deal({ crew: ['Saavik Protegee'], hand: ['Minuet Jazz Lover'], core: ['Lingering Grief'] });
    expect(offersOf(without, 'Lingering Grief')).toEqual([]);
  });

  it('discards an interrupt, and makes the personnel lose all skills until the end of that dilemma; the event stays', () => {
    const used = run(s, { type: 'useAttemptAbility', id: grief, index: 0, targetId: saavik, ids: [interrupt] });
    expect(used.table.discard.map((c) => c.id)).toEqual([interrupt]);
    expect(used.table.core.map((c) => c.id)).toContain(grief);
    expect(timedSkillLossOf(tableReadOf(used.table).view, saavik)).toBe(true);
    expect(logEntryText(used.log.at(-1)!)).toBe(
      "Lingering Grief: discarded Alternate Identity, made Saavik Protegee lose all skills until the end of Bynars' Password",
    );
    expect(timedSkillLossOf(tableReadOf(resolve(used).table).view, saavik)).toBe(false);
  });

  it('takes an Honor personnel as its cost, and refuses a personnel with no Honor', () => {
    const used = run(s, { type: 'useAttemptAbility', id: grief, index: 0, targetId: saavik, ids: [honor] });
    expect(used.table.discard.map((c) => c.id)).toEqual([honor]);
    expect(run(s, { type: 'useAttemptAbility', id: grief, index: 0, targetId: saavik, ids: [noHonor] })).toBe(s);
  });
});
