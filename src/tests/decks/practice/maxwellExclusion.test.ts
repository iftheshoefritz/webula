// Issue #3021 (part 2 of #2821): Benjamin Maxwell Misguided Maverick, "While your staffed [Fed] ship is at this mission,
// you may exclude this personnel from random selections." Khod Conniving Captain's exclusion (#2976) on a condition of the
// ships at the attempted mission. "Shuffle together all eligible cards" (Glossary › selections, p. 19).
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import type { CardInstance, MissionSlot } from '../../../app/decks/practice/tableReducer';
import { attemptAbilitiesOfTitle, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

type ShipInstance = MissionSlot['ships'][number];

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const MAXWELL = 'Benjamin Maxwell Misguided Maverick';
const rowOf = (name: string) => cardData.find((r) => r.originalName === name)!;
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((g, a) => gameReducer(g, withShuffleOrders(g.table, a, g.log)), s);

// `?fixture=bot-resolve-becalmed` (Becalmed, "Randomly select three personnel. …", at Bilana System's crew), with Maxwell
// at the end of the crew. `ships` gives the ships of the mission from the attempting one.
function deal(ships: (attempting: ShipInstance) => ShipInstance[] = (s) => [s]): GameState {
  const { table } = dealRevealFixtureWithDeck('bot-resolve-becalmed', true, { crew: [rowOf(MAXWELL)] });
  return initialGameState({
    ...table,
    missions: table.missions.map((m, i) => (i === 2 ? { ...m, ships: ships(m.ships[0]) } : m)),
  });
}
const withAffiliation = (s: ShipInstance, affiliation: string): ShipInstance => ({
  ...s,
  card: { ...s.card!, affiliation } as ShipInstance['card'],
});
const crewman = { id: 'guard', card: rowOf('Simmons'), face: 'up' } as unknown as CardInstance;
const other =
  (affiliation: string, extra: Partial<ShipInstance> = {}) =>
  (s: ShipInstance) => [withAffiliation(s, 'Klingon'), { ...withAffiliation(s, affiliation), id: 'other-ship', crew: [crewman], ...extra }];
const maxwellOf = (s: GameState) =>
  s.table.missions[2].ships.flatMap((sh) => sh.crew ?? []).find((c) => c.card?.originalName === MAXWELL)!.id;
const offersOf = (s: GameState) => facingDilemmaOffersOf(s).filter((o) => o.name === MAXWELL);

it('is a row of the facing that excludes him alone', () => {
  const [row] = attemptAbilitiesOfTitle(MAXWELL);
  expect(rowOf(MAXWELL).gametext).toContain(row.text.toLowerCase());
  expect(row.window).toBe('facingDilemma');
  expect(row.steps).toEqual([{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', self: true }]);
  expect(attemptAbilityRowValid(row)).toBe(true);
});

it('leaves him out of the selections of the faced dilemma, once', () => {
  const s = deal();
  const id = maxwellOf(s);
  expect(offersOf(s).map((o) => o.targetId)).toEqual([id]);
  const used = run(s, { type: 'useAttemptAbility', id, index: 0, targetId: id });
  expect(used.table.attempt!.timed).toEqual([
    expect.objectContaining({ title: MAXWELL, selection: 'excludeChosen', excluded: id, untilDilemma: s.table.dilemmaStack[0].id }),
  ]);
  expect(used.table.attempt!.revealSnapshot!.picks!.flat()).not.toContain(id);
  expect(offersOf(used)).toEqual([]);
  const resolved = run(used, botResolveStepOf(used)!.press);
  expect(resolved.table.missions[2].ships[0].crew!.find((c) => c.id === id)!.stopped).toBeFalsy();
});

it.each<[string, (s: ShipInstance) => ShipInstance[], number]>([
  ['the attempting ship is [Kli], alone', (s) => [withAffiliation(s, 'Klingon')], 0],
  ['another ship there is [Fed] and has a personnel aboard', other('Federation'), 1],
  ['another ship there is [Fed] and another affiliation', other('Bajoran/Federation'), 1],
  ['the [Fed] ship has no crew', other('Federation', { crew: [] }), 0],
  ['the [Fed] ship is stopped', other('Federation', { stopped: true }), 0],
])('when %s', (_when, ships, offers) => {
  expect(offersOf(deal(ships))).toHaveLength(offers);
});
