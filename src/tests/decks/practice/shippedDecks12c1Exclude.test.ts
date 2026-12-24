// Issue #2981 (12c-1 of #2818, part of #2771): two cards of the shipped decks that exclude a whole group from the
// random selections of the faced dilemma in one use (`each` of an `excludeChosen` step). Mortimer Harren and Jonathan
// Archer are real, on the table of `?fixture=bot-resolve-becalmed`, which faces Becalmed, a dilemma that requires no
// skill, at Bilana System's crew; the Commander, the [SF] personnel and the Region of the mission are invented.
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import type { CardInstance, TableState } from '../../../app/decks/practice/tableReducer';
import { attemptAbilitiesOfTitle, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { rowCardTitleOf } from '../../../lib/cardTitle';
import { isCommanderOf } from '../../../lib/commander';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const HARREN = 'Mortimer Harren Reclusive Genius';
const ARCHER = 'Jonathan Archer Damaged Captain';

const CLAUSES: Record<string, string> = {
  [HARREN]:
    'While this personnel is facing a dilemma, you may exclude each corresponding Commander present aboard his or her ship from random selections.',
  [ARCHER]:
    'While this personnel in facing a dilemma that does not require a skill at a Region: Delphic Expanse mission, you may exclude him and each of your [SF] personnel present from random selections.',
};

const rowOf = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no card ${name}`);
  return row;
};
const nameOf = (c?: CardInstance) => c?.card?.originalName;
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((g, a) => gameReducer(g, withShuffleOrders(g.table, a, g.log)), s);

const invented = (id: string, affiliation: string, keywords = ''): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    type: 'personnel',
    name: `invented officer ${id}`,
    originalName: `Invented Officer ${id}`,
    keywords,
    affiliation,
    species: 'Human',
    cost: '2',
    integrity: '5',
    cunning: '5',
    strength: '5',
  } as CardInstance['card'],
  face: 'up',
});

interface Deal {
  crew: string[];
  extra?: (shipTitle: string) => CardInstance[];
  delphic?: boolean;
}
// `?fixture=bot-resolve-becalmed` with `crew` and `extra` at the end of Bilana System's crew, and the Region Delphic
// Expanse on Bilana System with `delphic`.
function deal({ crew, extra = () => [], delphic = false }: Deal): GameState {
  const { table } = dealRevealFixtureWithDeck('bot-resolve-becalmed', true, { crew: crew.map(rowOf) });
  const shipTitle = rowCardTitleOf(table.missions[2].ships[0].card);
  const dealt: TableState = {
    ...table,
    missions: table.missions.map((m, i) =>
      i === 2
        ? {
            ...m,
            ...(delphic && m.mission
              ? {
                  mission: {
                    ...m.mission,
                    card: { ...m.mission.card!, keywords: `${m.mission.card!.keywords ?? ''} Region: Delphic Expanse.` },
                  },
                }
              : {}),
            ships: m.ships.map((sh, j) => (j === 0 ? { ...sh, crew: [...(sh.crew ?? []), ...extra(shipTitle)] } : sh)),
          }
        : m,
    ),
  };
  return initialGameState(dealt);
}
const crewOf = (t: TableState) => t.missions[2].ships[0].crew!;
const idOf = (t: TableState, name: string) => crewOf(t).find((c) => nameOf(c) === name)!.id;
const offersOf = (s: GameState, name: string) => facingDilemmaOffersOf(s).filter((o) => o.name === name);
const use = (s: GameState, name: string) => {
  const [o] = offersOf(s, name);
  return run(s, { type: 'useAttemptAbility', id: o.id, index: o.ability.index, targetId: o.targetId });
};
const excludedOf = (s: GameState) => (s.table.attempt!.timed ?? []).map((t) => t.excluded);

describe('the definitions (#2981)', () => {
  it.each(Object.entries(CLAUSES))('%s quotes its clause', (title, clause) => {
    expect(rowOf(title).gametext).toContain(clause.toLowerCase());
    expect(cardDefinitionOf(title)!.abilities.map((a) => a.clause)).toContain(clause);
  });

  it('Mortimer Harren excludes the Commanders of his ship', () => {
    const [row] = attemptAbilitiesOfTitle(HARREN);
    expect(row).toMatchObject({ window: 'facingDilemma', text: CLAUSES[HARREN] });
    expect(row.steps).toEqual([{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', each: { commanderOfShip: true } }]);
    expect(attemptAbilityRowValid(row)).toBe(true);
  });

  it('Jonathan Archer excludes himself and each [SF] personnel, at a dilemma that requires no skill', () => {
    const [row] = attemptAbilitiesOfTitle(ARCHER);
    expect(row).toMatchObject({ window: 'facingDilemma', facedDilemma: { requiresSkill: false }, text: CLAUSES[ARCHER] });
    expect(row.who).toEqual([{ types: ['personnel'], affiliations: ['starfleet'] }]);
    expect(row.steps).toEqual([{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', each: { card: true } }]);
    expect(attemptAbilityRowValid(row)).toBe(true);
  });
});

describe('Mortimer Harren (#2981), "exclude each corresponding Commander present aboard his or her ship"', () => {
  const commanders = (ship: string) => [
    invented('cmd1', 'Federation', `Commander: ${ship}.`),
    invented('cmd2', 'Federation', `Commander: ${ship}.`),
    invented('other', 'Federation', 'Commander: Invented Other Ship.'),
  ];

  it('is one offer, to himself, that leaves each Commander of the ship out of the selections and the Resolve', () => {
    const state = deal({ crew: [HARREN], extra: commanders });
    const harren = idOf(state.table, HARREN);
    // The fixture's crew holds a real Commander of the ship too.
    const shipTitle = rowCardTitleOf(state.table.missions[2].ships[0].card);
    const real = crewOf(state.table).filter((c) => !c.id.startsWith('cmd') && isCommanderOf(String(c.card?.keywords ?? ''), shipTitle));
    const ids = [...real.map((c) => c.id), 'cmd1', 'cmd2'];
    expect(offersOf(state, HARREN).map((o) => o.targetId)).toEqual([harren]);
    const used = use(state, HARREN);
    const top = used.table.dilemmaStack[0];
    expect(used.table.attempt!.timed).toEqual(
      ids.map((excluded) =>
        expect.objectContaining({ title: HARREN, sourceId: harren, selection: 'excludeChosen', excluded, untilDilemma: top.id }),
      ),
    );
    const picks = used.table.attempt!.revealSnapshot!.picks!.flat();
    for (const id of ids) expect(picks).not.toContain(id);
    const resolve = botResolveOf(used.table);
    expect(resolve.resolvable && resolve.changes.flatMap((c) => c.ids).some((id) => ids.includes(id))).toBe(false);
    expect(logEntryText(used.log.at(-1)!)).toContain(
      `excluded ${[...real.map((c) => c.card!.originalName), 'Invented Officer cmd1'].join(', ')} and Invented Officer cmd2 from the random selections of Becalmed until the end of that dilemma`,
    );
    // Each is left out: no second offer.
    expect(offersOf(used, HARREN)).toEqual([]);
  });

  it('is not offered with no Commander of the ship in his group', () => {
    const base = deal({ crew: [HARREN], extra: () => [invented('other', 'Federation', 'Commander: Invented Other Ship.')] });
    // The ship renamed, so the fixture's Commander of it commands it no more.
    const table: TableState = {
      ...base.table,
      missions: base.table.missions.map((m, i) =>
        i === 2
          ? {
              ...m,
              ships: m.ships.map((sh, j) =>
                j === 0
                  ? { ...sh, card: { ...sh.card!, title: 'Invented Ship', name: 'invented ship', originalName: 'Invented Ship' } }
                  : sh,
              ),
            }
          : m,
      ),
    };
    expect(offersOf({ ...base, table }, HARREN)).toEqual([]);
  });

  it('is not offered in an away team, which is aboard no ship', () => {
    const base = deal({ crew: [HARREN], extra: commanders });
    const crew = crewOf(base.table);
    const table: TableState = {
      ...base.table,
      attempt: { ...base.table.attempt!, shipId: undefined },
      missions: base.table.missions.map((m, i) =>
        i === 2 ? { ...m, awayTeam: crew, ships: m.ships.map((sh, j) => (j === 0 ? { ...sh, crew: [] } : sh)) } : m,
      ),
    };
    expect(offersOf({ ...base, table }, HARREN)).toEqual([]);
  });
});

describe('Jonathan Archer (#2981), "exclude him and each of your [SF] personnel present"', () => {
  const others = () => [invented('sf1', 'Starfleet'), invented('sf2', 'Starfleet'), invented('fed', 'Federation')];

  it('at a Delphic Expanse mission, is one offer that leaves him and each [SF] personnel out of the selections', () => {
    const state = deal({ crew: [ARCHER], extra: others, delphic: true });
    const archer = idOf(state.table, ARCHER);
    expect(offersOf(state, ARCHER).map((o) => o.targetId)).toEqual([archer]);
    const used = use(state, ARCHER);
    expect(excludedOf(used)).toEqual([archer, 'sf1', 'sf2']);
    const picks = used.table.attempt!.revealSnapshot!.picks!.flat();
    for (const id of [archer, 'sf1', 'sf2']) expect(picks).not.toContain(id);
    const resolve = botResolveOf(used.table);
    expect(resolve.resolvable && resolve.changes.flatMap((c) => c.ids).some((id) => [archer, 'sf1', 'sf2'].includes(id))).toBe(false);
    expect(offersOf(used, ARCHER)).toEqual([]);
  });

  it('is not offered at a mission outside the Region', () => {
    expect(offersOf(deal({ crew: [ARCHER], extra: others }), ARCHER)).toEqual([]);
  });

  it('is not offered at a dilemma that requires a skill', () => {
    const base = deal({ crew: [ARCHER], extra: others, delphic: true });
    const [top, ...rest] = base.table.dilemmaStack;
    // An invented dilemma with no model, whose requirements name Diplomacy.
    const skilled = {
      ...top,
      card: {
        ...top.card!,
        originalName: 'Invented Dilemma',
        gametext: 'Unless you have Diplomacy, randomly select a personnel to be stopped.',
      },
    };
    const table: TableState = { ...base.table, dilemmaStack: [skilled, ...rest] };
    expect(offersOf({ ...base, table }, ARCHER)).toEqual([]);
  });
});
