// Issue #2564 (part 1 of #2477): Confessions in the Pale Moonlight and Interlink Module, two events of the core used
// "while … attempting a mission": "(When/While) . . . is attempting a mission" triggers process and may be used at any
// time until the end of step 4.a (3.h)" (Rulebook v4, Glossary › attempting missions, p. 16). The cards are read from
// the card data, on `?fixture=bot-drills` (an attempt at Bilana System, a space mission, with Bynars' Password revealed).
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { attemptAbilitiesOf, gainOptionsOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { type CardInstance } from '../../../app/decks/practice/tableReducer';
import { tableReadOf, tableViewOf } from '../../../app/decks/practice/tableView';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid, gainStepsOf } from '../../../lib/attemptAbilities';
import { timedSkillsOf } from '../../../lib/modifiers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

const deal = (cards: { crew?: string[]; core?: string[] }, completed = false): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
    ...(cards.crew ? { crew: rowsOf(...cards.crew) } : {}),
    ...(cards.core ? { core: rowsOf(...cards.core) } : {}),
  });
  // A completed mission other than the attempted one: Moab IV, the first.
  const missions = completed ? table.missions.map((m, i) => (i === 0 ? { ...m, completed: true } : m)) : table.missions;
  return initialGameState({ ...table, missions });
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const crewOf = (s: GameState) => s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!;
const inPlay = (s: GameState, name: string) => find(crewOf(s).crew ?? [], name);
const offersOf = (s: GameState, title: string) => attemptAbilitiesOf(s).filter((o) => o.name.startsWith(title));
const skillsGained = (s: GameState, id: string) => timedSkillsOf(tableReadOf(s.table).view, id);
const gametextOf = (title: string) => cardData.find((r) => r.originalName === title)!.gametext;
const rowOf = (title: string) => ATTEMPT_ABILITIES.find((a) => a.title === title)!;
const endTurn = (s: GameState): GameState => run(s, { type: 'nextTurn' });

describe('Confessions in the Pale Moonlight (#2564)', () => {
  // "While your [Fed][DS9] Treachery personnel is attempting a mission, you may destroy this event to make him or her
  // gain a skill of your choice until the end of this turn."
  const s = deal({ crew: ['Michael Eddington Traitor to Starfleet', 'Saavik Protegee'], core: ['Confessions in the Pale Moonlight'] });
  const eddington = inPlay(s, 'Michael Eddington Traitor to Starfleet').id;
  const saavik = inPlay(s, 'Saavik Protegee').id;
  const confessions = find(s.table.core, 'Confessions in the Pale Moonlight').id;

  it('quotes its text, a "While" event of the core while attempting', () => {
    const row = rowOf('Confessions in the Pale Moonlight');
    expect(gametextOf('Confessions in the Pale Moonlight')).toContain(row.text.toLowerCase());
    expect(row).toMatchObject({ window: 'attempting', source: 'core' });
    expect(attemptAbilityRowValid(row)).toBe(true);
  });

  it('is offered for a [Fed] [DS9] Treachery personnel only', () => {
    const targets = offersOf(s, 'Confessions in the Pale Moonlight').map((o) => o.targetId);
    expect(targets).toContain(eddington);
    expect(targets).not.toContain(saavik);
  });

  it('destroys the event and gives the chosen skill until the end of the turn', () => {
    const options = gainOptionsOf(s.table, gainStepsOf(rowOf('Confessions in the Pale Moonlight'))[0], eddington).map((o) => o.key);
    expect(options).toContain('Diplomacy');
    const used = run(s, { type: 'useAttemptAbility', id: confessions, index: 0, targetId: eddington, gains: ['Diplomacy'] });
    expect(used.table.core.map((c) => c.id)).not.toContain(confessions);
    expect(used.table.discard.map((c) => c.id)).toContain(confessions);
    expect(skillsGained(used, eddington)).toEqual(['Diplomacy']);
    expect(logEntryText(used.log.at(-1)!)).toMatch(
      /^Confessions in the Pale Moonlight: destroyed Confessions in the Pale Moonlight, made Michael Eddington .* gain Diplomacy until the end of the turn$/,
    );
    expect(skillsGained(endTurn(used), eddington)).toEqual([]);
  });
});

describe('Interlink Module (#2564)', () => {
  // "While your three Interlink personnel are attempting a mission, you may discard the top card of your deck to make
  // each of your Borg gain a skill required by your completed mission until the end of that mission attempt. You may do
  // this only once each turn."
  const DRONES = ['Allocation Drone', 'Appraisal Drone', 'Archival Drone'];
  const s = deal({ crew: [...DRONES, 'Saavik Protegee'], core: ['Interlink Module'] }, true);
  const interlink = find(s.table.core, 'Interlink Module').id;
  const drones = DRONES.map((n) => inPlay(s, n).id);
  const saavik = inPlay(s, 'Saavik Protegee').id;
  const required = (() => {
    const words = new Set(
      tableViewOf(s.table)
        .missions[0].requirements.toLowerCase()
        .split(/[^a-z]+/),
    );
    return ['Anthropology', 'Diplomacy', 'Engineer', 'Medical', 'Navigation', 'Science', 'Security', 'Leadership', 'Honor'].filter((k) =>
      words.has(k.toLowerCase()),
    );
  })();

  it('quotes its text, a "While" event of the core, once each turn', () => {
    const row = rowOf('Interlink Module');
    expect(gametextOf('Interlink Module')).toContain(row.text.toLowerCase());
    expect(row).toMatchObject({ window: 'attempting', source: 'core' });
    expect(attemptAbilityRowValid(row)).toBe(true);
    expect(required.length).toBeGreaterThan(0);
  });

  it('is offered once, on the event, with three Interlink personnel and a completed mission', () => {
    expect(offersOf(s, 'Interlink Module').map((o) => o.targetId)).toEqual([interlink]);
    const two = deal({ crew: DRONES.slice(0, 2), core: ['Interlink Module'] }, true);
    expect(offersOf(two, 'Interlink Module')).toEqual([]);
    const none = deal({ crew: DRONES, core: ['Interlink Module'] });
    expect(offersOf(none, 'Interlink Module')).toEqual([]);
  });

  it('offers only the skills the completed mission requires', () => {
    const keys = gainOptionsOf(s.table, gainStepsOf(rowOf('Interlink Module'))[0], interlink).map((o) => o.key);
    expect(keys.length).toBeGreaterThan(0);
    const words = tableViewOf(s.table).missions[0].requirements.toLowerCase();
    for (const k of keys) expect(words).toContain(k.toLowerCase());
  });

  it('discards the top card of the deck and gives the skill to each Borg, not Saavik; then is spent for the turn', () => {
    const skill = gainOptionsOf(s.table, gainStepsOf(rowOf('Interlink Module'))[0], interlink)[0].key;
    const top = s.table.drawDeck[0].id;
    const used = run(s, { type: 'useAttemptAbility', id: interlink, index: 0, targetId: interlink, gains: [skill] });
    expect(used.table.discard.map((c) => c.id)).toContain(top);
    expect(used.table.core.map((c) => c.id)).toContain(interlink);
    for (const id of drones) expect(skillsGained(used, id)).toEqual([skill]);
    expect(skillsGained(used, saavik)).toEqual([]);
    expect(logEntryText(used.log.at(-1)!)).toMatch(
      new RegExp(
        `^Interlink Module: discarded .* from the top of the draw deck, made Allocation Drone, Appraisal Drone and Archival Drone gain ${skill} until the end of this mission attempt$`,
      ),
    );
    expect(offersOf(used, 'Interlink Module')).toEqual([]);
  });
});
