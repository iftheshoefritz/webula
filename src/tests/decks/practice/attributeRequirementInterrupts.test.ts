// Issue #2609 (part of #2361): the interrupts that, while your personnel is facing a dilemma, meet the attribute
// requirements of that dilemma with another attribute. Each is an attempt ability of the hand (`source: 'hand'`), offered
// on the revealed dilemma while its requirements total an attribute it replaces, and its use plays it to the discard
// pile: "An interrupt is a card representing an important occurrence, which you destroy (place in your discard pile)
// after you play it." (Types of Cards › Interrupt, p. 5). "You meet an attribute requirement by totaling all your
// personnel remaining in the attempt." (Execute Orders › Checking Mission Requirements, p. 12)
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf, requirementAttributesOf } from '../../../app/decks/practice/attemptAbilities';
import { botResolveOf, type BotRevealFixture } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import type { CardInstance, TableAction } from '../../../app/decks/practice/tableReducer';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { BOT_AMBASSADORS_CREW } from '../../../lib/practiceDeck';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const offersOf = (s: GameState, title: string) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(title));
const preview = (s: GameState) => {
  const r = botResolveOf(s.table);
  return r.resolvable ? r.preview : `no Resolve: ${r.reason}`;
};
const gametextOf = (title: string) => String(cardData.find((r) => r.originalName === title)!.gametext).replace(/""/g, '"');
// The dilemma resolved as the bot plays it, which ends a change "until the end of that dilemma".
const resolve = (s: GameState, dilemma: string): GameState => {
  const r = botResolveOf(s.table);
  if (!r.resolvable) throw new Error('not resolvable');
  const action: TableAction = {
    type: 'resolveDilemma',
    dilemmaId: s.table.dilemmaStack[0].id,
    dilemma,
    changes: r.changes,
    notes: r.notes,
    ...(r.move ? { move: r.move } : {}),
  };
  return run(s, action);
};

// `?fixture=bot-ambassadors`: Financial Pitfall, "Unless you have 3 Acquisition or Cunning>35, …", revealed at Bilana
// System, the first ten personnel of the crew stopped, five Diplomacy personnel (Integrity 43, Cunning 31) unstopped.
const ambassadors = (crew = BOT_AMBASSADORS_CREW): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-ambassadors', false, { crew: rowsOf(...crew), hand: rowsOf('Team of Ambassadors') });
  return initialGameState(table);
};

// Conflict of Interests, "Unless you have 3 Archaeology or Integrity>36, all your personnel are stopped.", at Bilana
// System's crew, with the fixture's ten personnel stopped and `crew` unstopped.
const conflict = (crew: string[], hand: string[]): GameState => {
  const fixture: BotRevealFixture = {
    title: 'Conflict of Interests',
    collectorsInfo: '26V002',
    stopped: [
      'Janeway',
      'Seven of Nine',
      'Simmons',
      'Tessa Omond',
      'William T. Riker',
      'Anthony Braxton',
      'Beverly Crusher',
      'Chakotay',
      'Daniels',
      'Data Lucasian Chair',
    ],
  };
  const { table } = dealRevealFixtureWithDeck(fixture, false, { crew: rowsOf(...crew), hand: rowsOf(...hand) });
  return initialGameState(table);
};
// Six Infiltrators and one more. Seven personnel, so the bot's spend at Bilana System covers the dilemma's cost of 4.
const INFILTRATORS = [
  'B-4 Irresistible Bait',
  'Founder Instigator Unmasked',
  'Bashir Founder Imperturbable Infiltrator',
  'Bashir Founder Nefarious Saboteur',
  'Equinox Doctor Unethical Medical Hologram',
  'Reg Inside Man',
  'Professor Honey Bare Way Too Smart for You',
];
// Seven Holograms with no Diplomacy, for the same spend.
const HOLOGRAMS = [
  'Dr. Crell Moset Medical Consultant Program',
  'James Moriarty Awakened Nemesis',
  'Revised Doctor Mass Murderer',
  'Hippocrates Noah Visionary Mastermind',
  'Doctor Chaotica Ruler of the Cosmos',
  'Equinox Doctor Unethical Medical Hologram',
  'Professor Honey Bare Way Too Smart for You',
];

describe('the rows (#2609)', () => {
  it.each(['Team of Ambassadors', 'Team of Infiltrators', 'Deleted Subroutines'])(
    '%s quotes its game text, an interrupt of the hand when facing a dilemma',
    (title) => {
      const [row, ...more] = ATTEMPT_ABILITIES.filter((a) => a.title === title);
      // Deleted Subroutines' "choose one" is two rows of the one clause (#2610): its lose is the second.
      for (const other of more) expect(other.text).toBe(row.text);
      // The card data is lower case.
      expect(gametextOf(title)).toBe(row.text.toLowerCase());
      expect(row).toMatchObject({ window: 'facingDilemma', source: 'hand' });
      expect(attemptAbilityRowValid(row)).toBe(true);
      for (const ability of cardDefinitionOf(title)!.abilities) expect(ability.opens).toEqual({ when: 'dilemma.action' });
    },
  );
});

describe('Team of Ambassadors (#2609)', () => {
  it('is offered on a dilemma whose requirements total Cunning, for a Diplomacy personnel facing it', () => {
    const s = ambassadors();
    expect(requirementAttributesOf(s.table)).toEqual(['Cunning']);
    expect(offersOf(s, 'Team of Ambassadors').length).toBe(1);
  });

  it('is not offered with no Diplomacy personnel facing the dilemma', () => {
    expect(offersOf(ambassadors(HOLOGRAMS), 'Team of Ambassadors')).toEqual([]);
  });

  it("is not offered on a dilemma with no Cunning or Strength requirement, Bynars' Password", () => {
    const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
      crew: rowsOf(...BOT_AMBASSADORS_CREW),
      hand: rowsOf('Team of Ambassadors'),
    });
    const s = initialGameState(table);
    expect(requirementAttributesOf(s.table)).toEqual([]);
    expect(offersOf(s, 'Team of Ambassadors')).toEqual([]);
  });

  it('meets the Cunning requirement with Integrity until the end of the dilemma, and an undo restores it', () => {
    const s = ambassadors();
    // Cunning 31 and no Acquisition: the dilemma stops all five.
    expect(preview(s)).toMatch(/stops all/);
    const team = find(s.table.hand, 'Team of Ambassadors');
    const [offer] = offersOf(s, 'Team of Ambassadors');
    // A pick of a skill is refused: the attribute form takes none.
    const use: GameAction = { type: 'useAttemptAbility', id: team.id, index: 0, targetId: offer.targetId };
    expect(run(s, { ...use, requirementSkill: 'Diplomacy' } as GameAction)).toBe(s);
    const used = run(s, use);
    expect(used.table.discard.map((c) => c.id)).toContain(team.id);
    const top = used.table.dilemmaStack[0];
    expect(used.table.attempt?.timed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          targetId: top.id,
          untilDilemma: top.id,
          requirement: { attributes: ['Cunning', 'Strength'], with: 'Integrity' },
        }),
      ]),
    );
    expect(logEntryText(used.log.at(-1)!)).toBe(
      'Team of Ambassadors: played it, met the Cunning and Strength requirements of Financial Pitfall with Integrity',
    );
    // Integrity 43 > 35: the Resolve reads the change.
    expect(preview(used)).toMatch(/no effect$/);
    // The requirements now total Integrity: the interrupt is not offered again on them.
    expect(requirementAttributesOf(used.table)).toEqual(['Integrity']);
    expect(run(used, { type: 'undo' }).table).toEqual(s.table);
    // The change ends with the dilemma.
    const resolved = resolve(used, 'Financial Pitfall');
    expect((resolved.table.attempt?.timed ?? []).filter((t) => t.requirement)).toEqual([]);
  });
});

describe('Team of Infiltrators (#2609)', () => {
  it('is offered for an Infiltrator present with two Infiltrators, and not with one', () => {
    expect(offersOf(conflict(INFILTRATORS, ['Team of Infiltrators']), 'Team of Infiltrators').length).toBe(1);
    expect(offersOf(conflict(INFILTRATORS.slice(0, 3), ['Team of Infiltrators']), 'Team of Infiltrators').length).toBe(1);
    expect(offersOf(conflict(INFILTRATORS.slice(0, 2), ['Team of Infiltrators']), 'Team of Infiltrators')).toEqual([]);
  });

  it('meets the Integrity requirement with Cunning', () => {
    const s = conflict(INFILTRATORS, ['Team of Infiltrators']);
    expect(requirementAttributesOf(s.table)).toEqual(['Integrity']);
    expect(preview(s)).toMatch(/^Stops /);
    const [offer] = offersOf(s, 'Team of Infiltrators');
    const used = run(s, { type: 'useAttemptAbility', id: offer.id, index: 0, targetId: offer.targetId });
    expect(logEntryText(used.log.at(-1)!)).toBe(
      'Team of Infiltrators: played it, met the Integrity and Strength requirements of Conflict of Interests with Cunning',
    );
    // Cunning 52 > 36.
    expect(preview(used)).toBe('No effect');
  });
});

describe('Deleted Subroutines (#2609)', () => {
  it('discards a card from hand to meet the Integrity requirement with Cunning', () => {
    const s = conflict(HOLOGRAMS, ['Deleted Subroutines']);
    expect(preview(s)).toMatch(/^Stops /);
    const deleted = find(s.table.hand, 'Deleted Subroutines');
    const discarded = s.table.hand.find((c) => c.id !== deleted.id)!;
    const [offer] = offersOf(s, 'Deleted Subroutines');
    const used = run(s, { type: 'useAttemptAbility', id: deleted.id, index: 0, targetId: offer.targetId, picks: [[discarded.id]] });
    expect(used.table.discard.map((c) => c.id)).toEqual(expect.arrayContaining([deleted.id, discarded.id]));
    expect(logEntryText(used.log.at(-1)!)).toMatch(
      /^Deleted Subroutines: played it, discarded .*, met the Integrity requirements of Conflict of Interests with Cunning$/,
    );
    // Cunning 52 > 36.
    expect(preview(used)).toBe('No effect');
  });

  it('is not offered with no Hologram facing the dilemma, nor with no other card in hand', () => {
    expect(offersOf(conflict(INFILTRATORS.slice(0, 3), ['Deleted Subroutines']), 'Deleted Subroutines')).toEqual([]);
    const s = conflict(HOLOGRAMS, ['Deleted Subroutines']);
    const alone = { ...s, table: { ...s.table, hand: [find(s.table.hand, 'Deleted Subroutines')] } };
    expect(offersOf(alone, 'Deleted Subroutines')).toEqual([]);
  });
});
