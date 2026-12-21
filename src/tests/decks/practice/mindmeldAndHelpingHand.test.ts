// Issue #2563 (part 2 of #2476): Vulcan Mindmeld and Helping Hand, two events of the core used while your personnel is
// facing a dilemma, offered on the revealed dilemma as Security Drills is. "Interrupts will indicate when they can be
// used by using the word "when" …, the word "while" …" (Play and Draw Cards, p. 8); an event of the core is used by the
// same words. Helping Hand's engagement half waits for combat.
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { EACH_SEPARATOR, facingDilemmaOffersOf, gainOptionsOf, ON_THIS_CARD } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { findInstanceAnywhere, type CardInstance, type TableAction } from '../../../app/decks/practice/tableReducer';
import { tableReadOf } from '../../../app/decks/practice/tableView';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { shipAttributesOnTable } from '../../../app/decks/practice/attributeModels';
import { costPaid } from '../../../app/decks/practice/game/costs';
import { attemptingGroupOf } from '../../../app/decks/practice/attemptAbilities';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid, gainStepsOf } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { timedSkillsOf } from '../../../lib/modifiers';
import { clauseUseLimit, ONCE_EACH_ATTEMPT } from '../../../lib/useLimit';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// `?fixture=bot-drills` (Bynars' Password revealed at Bilana System, a space mission, the crew of a U.S.S. Relativity)
// with the cards of a test.
const deal = (cards: { crew?: string[]; hand?: string[]; core?: string[] }, fixture = 'bot-drills'): GameState => {
  const { table } = dealRevealFixtureWithDeck(fixture, false, {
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

describe('the use limit of a mission attempt (#2563)', () => {
  it('reads "You may do this only once each mission attempt." as once each attempt', () => {
    expect(clauseUseLimit('You may do this only once each mission attempt.')).toEqual(ONCE_EACH_ATTEMPT);
    expect(clauseUseLimit('You may do this only once each turn.')?.per).toBe('turn');
  });
});

describe('Vulcan Mindmeld (#2563)', () => {
  // "Plays in your core. While your Vulcan (or {Spock}) is facing a dilemma, you may place a card from hand on this
  // event to make him or her gain Telepathy and a skill from each personnel on this event until the end of that mission
  // attempt. You may do this only once each mission attempt."
  const s = deal({
    crew: ['Saavik Protegee', 'Spock Science Officer'],
    hand: ['Worf Son of Mogh', 'Alternate Identity'],
    core: ['Vulcan Mindmeld'],
  });
  const saavik = inPlay(s, 'Saavik Protegee').id;
  const spock = inPlay(s, 'Spock Science Officer').id;
  const mindmeld = find(s.table.core, 'Vulcan Mindmeld').id;
  const worf = find(s.table.hand, 'Worf Son of Mogh').id;
  const interrupt = find(s.table.hand, 'Alternate Identity').id;

  it('quotes its clause, a "While" event of the core, once each mission attempt', () => {
    const row = rowOf('Vulcan Mindmeld');
    expect(gametextOf('Vulcan Mindmeld')).toContain(row.text.toLowerCase());
    expect(row).toMatchObject({ window: 'facingDilemma', source: 'core', limit: ONCE_EACH_ATTEMPT });
    expect(attemptAbilityRowValid(row)).toBe(true);
    expect(cardDefinitionOf('Vulcan Mindmeld')!.abilities[0].opens).toEqual({ while: 'personnelFacing', during: 'facingDilemma' });
  });

  it('is offered for a Vulcan and for Spock, no other', () => {
    const targets = offersOf(s, 'Vulcan Mindmeld').map((o) => o.targetId);
    expect(targets.sort()).toEqual([saavik, spock].sort());
  });

  it('before its cost, offers Telepathy and the skills of the personnel on it, read once the cost is paid', () => {
    const [telepathy, each] = gainStepsOf(rowOf('Vulcan Mindmeld'));
    expect(gainOptionsOf(s.table, telepathy, saavik).map((o) => o.key)).toEqual(['Telepathy']);
    expect(gainOptionsOf(s.table, each, saavik).map((o) => o.key)).toEqual([ON_THIS_CARD]);
    // Once Worf is placed on the event, one option per skill of his.
    const paid = costPaid(s.table, rowOf('Vulcan Mindmeld').cost!, mindmeld, 'Vulcan Mindmeld', (t) => attemptingGroupOf(t)?.cards, {
      ids: [worf],
    })!;
    expect(gainOptionsOf(paid.table, each, saavik, [worf], mindmeld).map((o) => o.key)).toEqual([
      'Honor',
      'Officer',
      'Physics',
      'Security',
    ]);
  });

  it('places the card, and gains Telepathy and a skill of the personnel it placed until the end of the attempt', () => {
    const used = run(s, {
      type: 'useAttemptAbility',
      id: mindmeld,
      index: 0,
      targetId: saavik,
      gains: ['Telepathy', 'Honor'],
      ids: [worf],
    });
    expect(findInstanceAnywhere(used.table, mindmeld)!.instance.placedOn?.map((c) => c.id)).toEqual([worf]);
    expect(skillsGained(used, saavik).sort()).toEqual(['Honor', 'Telepathy']);
    expect(logEntryText(used.log.at(-1)!)).toMatch(/^Vulcan Mindmeld: placed Worf Son of Mogh on it, made Saavik Protegee gain /);
    // It outlasts the dilemma: "until the end of that mission attempt".
    expect(skillsGained(resolve(used), saavik).sort()).toEqual(['Honor', 'Telepathy']);
  });

  it('refuses a skill the personnel on it does not have', () => {
    expect(run(s, { type: 'useAttemptAbility', id: mindmeld, index: 0, targetId: saavik, gains: ['Telepathy', 'Law'], ids: [worf] })).toBe(
      s,
    );
  });

  it('with no personnel on it, still gains Telepathy', () => {
    const used = run(s, {
      type: 'useAttemptAbility',
      id: mindmeld,
      index: 0,
      targetId: saavik,
      gains: ['Telepathy', ''],
      ids: [interrupt],
    });
    expect(skillsGained(used, saavik)).toEqual(['Telepathy']);
  });

  it('takes one skill of each personnel on it, the ones of earlier uses too, one option per combination', () => {
    const two = deal({ crew: ['Spock Science Officer'], hand: ['Worf Son of Mogh', 'Kulan Militia Soldier'], core: ['Vulcan Mindmeld'] });
    const meld = find(two.table.core, 'Vulcan Mindmeld').id;
    const onIt = two.table.hand.filter((c) => c.card?.type === 'personnel');
    const table = {
      ...two.table,
      hand: two.table.hand.filter((c) => !onIt.includes(c)),
      core: two.table.core.map((c) => (c.id === meld ? { ...c, placedOn: onIt } : c)),
    };
    const target = inPlay(two, 'Spock Science Officer').id;
    const keys = gainOptionsOf(table, gainStepsOf(rowOf('Vulcan Mindmeld'))[1], target, [], meld).map((o) => o.key);
    expect(keys).toHaveLength(16);
    expect(keys).toContain(['Security', 'Transporters'].join(EACH_SEPARATOR));
  });

  it('is used once each mission attempt; an undo gives the use back', () => {
    const used = run(s, {
      type: 'useAttemptAbility',
      id: mindmeld,
      index: 0,
      targetId: saavik,
      gains: ['Telepathy', ''],
      ids: [interrupt],
    });
    expect(offersOf(used, 'Vulcan Mindmeld')).toEqual([]);
    expect(
      run(used, { type: 'useAttemptAbility', id: mindmeld, index: 0, targetId: spock, gains: ['Telepathy', 'Honor'], ids: [worf] }),
    ).toBe(used);
    expect(offersOf(run(used, { type: 'undo' } as GameAction), 'Vulcan Mindmeld').length).toBe(2);
  });
});

describe('Helping Hand (#2563)', () => {
  // "Plays in your core. While your personnel is facing a dilemma or are involved in an engagement, you may discard a
  // ship that is the same class as the ship he or she is aboard from hand to make it Weapons +4 and Shields +4 until the
  // end of the turn."
  const s = deal({ crew: ['Saavik Protegee'], core: ['Helping Hand'] });
  const saavik = inPlay(s, 'Saavik Protegee').id;
  const hand = find(s.table.core, 'Helping Hand').id;
  // The fixture's hand holds two U.S.S. Relativity, the class of the attempting ship.
  const relativity = s.table.hand.find((c) => c.card?.type === 'ship')!.id;
  const shipId = s.table.attempt!.shipId!;
  const ship = (g: GameState) => shipAttributesOnTable(g.table, findInstanceAnywhere(g.table, shipId)!.instance);

  it('quotes its clause, a "While" event of the core', () => {
    const row = rowOf('Helping Hand');
    expect(gametextOf('Helping Hand')).toContain(row.text.toLowerCase());
    expect(row).toMatchObject({ window: 'facingDilemma', source: 'core' });
    expect(attemptAbilityRowValid(row)).toBe(true);
  });

  it('is offered for each personnel aboard the attempting ship while the hand holds a ship of its class', () => {
    expect(offersOf(s, 'Helping Hand').map((o) => o.targetId)).toContain(saavik);
    const noShip = { ...s, table: { ...s.table, hand: s.table.hand.filter((c) => c.card?.type !== 'ship') } };
    expect(offersOf(noShip, 'Helping Hand')).toEqual([]);
  });

  it('refuses a ship of another class', () => {
    const other = deal({ crew: ['Saavik Protegee'], hand: ['Bajoran Interceptor'], core: ['Helping Hand'] });
    const interceptor = find(other.table.hand, 'Bajoran Interceptor').id;
    const withoutRelativity = {
      ...other,
      table: { ...other.table, hand: other.table.hand.filter((c) => c.card?.type !== 'ship' || c.id === interceptor) },
    };
    expect(offersOf(withoutRelativity, 'Helping Hand')).toEqual([]);
    expect(run(other, { type: 'useAttemptAbility', id: hand, index: 0, targetId: saavik, ids: [interceptor] })).toBe(other);
  });

  it('discards the ship, and makes the attempting ship Weapons +4 and Shields +4 until the end of the turn', () => {
    const helping = find(s.table.core, 'Helping Hand').id;
    const before = ship(s);
    const used = run(s, { type: 'useAttemptAbility', id: helping, index: 0, targetId: saavik, ids: [relativity] });
    expect(used.table.discard.map((c) => c.id)).toEqual([relativity]);
    expect(used.table.turnTimed?.[0]).toMatchObject({ targetId: shipId, changes: { weapons: 4, shields: 4 } });
    expect(ship(used)).toMatchObject({ weapons: before.weapons + 4, shields: before.shields + 4 });
    expect(logEntryText(used.log.at(-1)!)).toMatch(
      /^Helping Hand: discarded U\.S\.S\. Relativity .*, made U\.S\.S\. Relativity .*Weapons \+4, Shields \+4 until the end of the turn$/,
    );
    // It outlasts the dilemma.
    expect(ship(resolve(used))).toMatchObject({ weapons: before.weapons + 4, shields: before.shields + 4 });
  });

  it('is not offered at a planet mission, where the away team is aboard no ship', () => {
    const planet = deal({ core: ['Helping Hand'], hand: ['U.S.S. Relativity Federation Timeship (BP)'] }, 'bot-resolve-prevent');
    expect(planet.table.attempt?.shipId).toBeUndefined();
    expect(offersOf(planet, 'Helping Hand')).toEqual([]);
  });
});
