// Issue #2400 (batch 4 of #2361): the interrupts that, while your personnel is facing a dilemma, replace all levels of
// one skill in that dilemma's requirements. Each is an attempt ability of the hand (`source: 'hand'`), offered on the
// revealed dilemma, and its use plays it to the discard pile: "An interrupt is a card representing an important
// occurrence, which you destroy (place in your discard pile) after you play it." (Types of Cards › Interrupt, p. 5). A
// dilemma's requirements are its bold runs: "A dilemma's requirements are any skills, attributes, or characteristics
// that appear in **boldface** in its game text." (Glossary › dilemmas, p. 17)
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf, requirementSkillOptionsOf } from '../../../app/decks/practice/attemptAbilities';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { findInstanceAnywhere, type CardInstance } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { attributeOf } from '../../../lib/modifiers';
import { PRACTICE_BOT_DRILLS_TSV } from '../../../lib/practiceDeck';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// `?fixture=bot-drills` (Bynars' Password, "Unless you have a personnel who has 2 Engineer or a personnel who has 2
// Programming, …", revealed at Bilana System's crew) with Security Drills in the core, a Drone and a [Fer] personnel at
// the end of the crew, and the two interrupts at the end of the hand.
const deal = (): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
    core: extractDrawDeck(deckFromTsv(PRACTICE_BOT_DRILLS_TSV, cardData)),
    crew: rowsOf('Defragmentation Drone', 'Ishka Moogie'),
    hand: rowsOf('Ascertain', 'Rule of Acquisition #33'),
  });
  return initialGameState(table);
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const crewOf = (s: GameState) =>
  s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!.crew ?? [];
const inCrew = (s: GameState, name: string) => crewOf(s).find((c) => c.card?.originalName?.startsWith(name))!;
const offersOf = (s: GameState, title: string) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(title));
const preview = (s: GameState) => {
  const r = botResolveOf(s.table);
  return r.resolvable ? r.preview : `no Resolve: ${r.reason}`;
};
// The card data keeps the TSV's doubled quotes ("say ""It never hurts …"""), the row's text the printed ones.
const gametextOf = (title: string) => String(cardData.find((r) => r.originalName === title)!.gametext).replace(/""/g, '"');
const drillsOf = (s: GameState) => s.table.core.find((c) => c.card?.originalName === 'Security Drills')!;
const fedOf = (s: GameState) => s.table.hand.find((c) => c.card?.affiliation === 'federation')!.id;
// Security Drills, "make that personnel gain a skill he or she already has": one more level of `skill` for `name`.
const drill = (s: GameState, name: string, skill: string) =>
  run(s, { type: 'useAttemptAbility', id: drillsOf(s).id, index: 0, targetId: inCrew(s, name).id, skill, ids: [fedOf(s)] });

describe('the rows (#2400)', () => {
  it.each(['Ascertain', 'Rule of Acquisition #33'])('%s quotes its game text, an interrupt of the hand when facing a dilemma', (title) => {
    const rows = ATTEMPT_ABILITIES.filter((a) => a.title === title);
    expect(rows.length).toBe(title === 'Ascertain' ? 1 : 2);
    for (const row of rows) {
      expect(gametextOf(title)).toBe(row.text.toLowerCase());
      expect(row).toMatchObject({ window: 'facingDilemma', source: 'hand' });
      expect(attemptAbilityRowValid(row)).toBe(true);
    }
    for (const ability of cardDefinitionOf(title)!.abilities) expect(ability.opens).toEqual({ when: 'dilemma.action' });
  });
});

describe('Ascertain (#2400)', () => {
  it("offers the skills of the dilemma's requirements, for a Drone facing it", () => {
    const s = deal();
    expect(requirementSkillOptionsOf(s.table)).toEqual(['Engineer', 'Programming']);
    expect(offersOf(s, 'Ascertain').length).toBe(1);
  });

  it('discards a card, stops that Drone and replaces Engineer with 2 Programming, until the end of the dilemma', () => {
    // Seven of Nine has Engineer: Security Drills makes it 2 Engineer, which meets the dilemma.
    const drilled = drill(deal(), 'Seven of Nine', 'Engineer');
    expect(preview(drilled)).toBe('No effect');
    const ascertain = find(drilled.table.hand, 'Ascertain');
    const drone = inCrew(drilled, 'Defragmentation Drone');
    const discarded = drilled.table.hand.find((c) => c.id !== ascertain.id)!;
    const offer = offersOf(drilled, 'Ascertain')[0];
    const use = {
      type: 'useAttemptAbility' as const,
      id: ascertain.id,
      index: 0,
      targetId: offer.targetId,
      picks: [[discarded.id], [drone.id]],
    };
    // A skill the requirements do not name is refused, and so is a use with no pick.
    expect(run(drilled, { ...use, requirementSkill: 'Medical' })).toBe(drilled);
    expect(run(drilled, use)).toBe(drilled);
    const used = run(drilled, { ...use, requirementSkill: 'Engineer' });
    expect(used.table.discard.map((c) => c.id)).toEqual(expect.arrayContaining([ascertain.id, discarded.id]));
    expect(findInstanceAnywhere(used.table, drone.id)!.instance.stopped).toBe(true);
    const top = used.table.dilemmaStack[0];
    expect(used.table.attempt?.timed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          targetId: top.id,
          untilDilemma: top.id,
          requirement: { skill: 'Engineer', with: 'Programming', level: 2 },
        }),
      ]),
    );
    expect(logEntryText(used.log.at(-1)!)).toMatch(
      /^Ascertain: played it, discarded .*, stopped Defragmentation Drone.*, replaced Engineer in the requirements of Bynars' Password with 2 Programming$/,
    );
    // "2 Engineer" is now 2 Programming, which no one has: the dilemma takes effect again.
    expect(preview(used)).not.toBe('No effect');
    expect(preview(used)).toMatch(/^Stops /);
    // The requirements now name Programming alone.
    expect(requirementSkillOptionsOf(used.table)).toEqual(['Programming']);
  });
});

describe('Rule of Acquisition #33 (#2400)', () => {
  it('makes the [Fer] personnel attributes +2 until the end of the turn', () => {
    const s = deal();
    const ishka = inCrew(s, 'Ishka Moogie');
    const [attributes] = offersOf(s, 'Rule of Acquisition #33').filter((o) => o.ability.index === 0);
    expect(attributes.targetId).toBe(ishka.id);
    const before = attributeOf(tableReadOf(s.table).view, modifierCardOf(ishka), 'integrity');
    const used = run(s, { type: 'useAttemptAbility', id: attributes.id, index: 0, targetId: ishka.id });
    expect(
      attributeOf(tableReadOf(used.table).view, modifierCardOf(findInstanceAnywhere(used.table, ishka.id)!.instance), 'integrity'),
    ).toBe(before + 2);
    expect(used.table.turnTimed).toEqual([expect.objectContaining({ targetId: ishka.id })]);
    // Played: the other choice goes with it.
    expect(offersOf(used, 'Rule of Acquisition #33')).toEqual([]);
  });

  it('or replaces Engineer with 3 Acquisition, which a [Fer] personnel with 3 Acquisition meets', () => {
    // Ishka Moogie has 2 Acquisition: Security Drills makes it 3.
    const drilled = drill(deal(), 'Ishka Moogie', 'Acquisition');
    expect(preview(drilled)).toMatch(/^Stops /);
    const replace = offersOf(drilled, 'Rule of Acquisition #33').find((o) => o.ability.index === 1)!;
    const used = run(drilled, {
      type: 'useAttemptAbility',
      id: replace.id,
      index: 1,
      targetId: replace.targetId,
      requirementSkill: 'Engineer',
    });
    expect(used.table.discard.map((c) => c.card?.originalName)).toContain('Rule of Acquisition #33');
    expect(logEntryText(used.log.at(-1)!)).toBe(
      "Rule of Acquisition #33: played it, replaced Engineer in the requirements of Bynars' Password with 3 Acquisition",
    );
    expect(preview(used)).toBe('No effect');
  });

  it('is not offered with no [Fer] personnel facing the dilemma', () => {
    const { table } = dealRevealFixtureWithDeck('bot-drills', false, { hand: rowsOf('Rule of Acquisition #33') });
    expect(offersOf(initialGameState(table), 'Rule of Acquisition #33')).toEqual([]);
  });
});
