// Issue #3019 (13b-2 of #2758): two "While …" actions of an attempt whose cost destroys an event of a keyword.
//
// U.S.S. Pasteur Medical Ship (14R113): "While your [Fut] personnel aboard is attempting a space mission, you may destroy
// your Decay event to make that personnel gain a skill required by that mission until the end of this turn."
//
// T'Greth Pilgrim Contender (17V072): "While this personnel is eligible for a random selection at a [DQ] mission, you may
// destroy your Assault event to exclude one of your Klingon personnel present from that selection."
import { act, renderHook } from '@testing-library/react';
import { attemptAbilitiesOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import type { CardInstance } from '../../../app/decks/practice/tableReducer';
import { tableReadOf } from '../../../app/decks/practice/tableView';
import { useEffectOffers } from '../../../app/decks/practice/useEffectOffers';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { timedSkillsOf } from '../../../lib/modifiers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const PASTEUR = 'U.S.S. Pasteur Medical Ship';
const TGRETH = "T'Greth Pilgrim Contender";
const DECAY = 'Medical Teams';
const ASSAULT = 'A Chance for Glory';

const rowOf = (name: string) => cardData.find((r) => r.originalName === name)!;
const real = (id: string, name: string): CardInstance => ({ id, card: rowOf(name), face: 'up' });
const run = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const one = (id: string, over: { icons?: string; species?: string; stopped?: boolean } = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    type: 'personnel',
    name: `invented ${id}`,
    originalName: `Invented ${id}`,
    affiliation: 'Federation',
    species: over.species ?? 'Human',
    cost: '2',
    icons: over.icons ?? '',
    skills: '',
    integrity: '5',
    cunning: '5',
    strength: '5',
  } as CardInstance['card'],
  face: 'up',
  ...(over.stopped ? { stopped: true } : {}),
});
const offersOf = (s: GameState, id: string) => attemptAbilitiesOf(s).filter((o) => o.id === id);
const hookOf = (s: GameState) => {
  const dispatched: GameAction[] = [];
  const view = renderHook(() =>
    useEffectOffers({ table: s.table, game: s, dispatch: (a: GameAction) => void dispatched.push(a) } as never),
  );
  return { view, dispatched };
};

describe.each([PASTEUR, TGRETH])('%s (#3019)', (title) => {
  it('is a valid row that quotes the card data', () => {
    const [row, ...rest] = ATTEMPT_ABILITIES.filter((a) => a.title === title);
    expect(rest).toEqual([]);
    expect(rowOf(title).gametext).toContain(row.text.toLowerCase());
    expect(attemptAbilityRowValid(row)).toBe(true);
  });
});

describe('U.S.S. Pasteur Medical Ship (#3019)', () => {
  // `?fixture=bot-drills`: a space mission attempted at Bilana System, its requirements replaced by `skills`.
  const deal = ({ core = [DECAY, ASSAULT], skills = 'Medical, Science, and Cunning>30' } = {}): GameState => {
    const { table } = dealRevealFixtureWithDeck('bot-drills', true);
    const { missionIndex, shipId } = table.attempt!;
    const crew = [one('future', { icons: '[fut]' }), one('present'), one('stopped', { icons: '[fut]', stopped: true })];
    return initialGameState({
      ...table,
      core: core.map((n, i) => real(`core-${i}`, n)),
      missions: table.missions.map((m, i) =>
        i !== missionIndex
          ? m
          : {
              ...m,
              mission: { ...m.mission!, card: { ...m.mission!.card!, skills } },
              ships: m.ships.map((sh) => (sh.id === shipId ? { ...sh, card: rowOf(PASTEUR), crew } : sh)),
            },
      ),
    });
  };
  const ship = (s: GameState) => s.table.attempt!.shipId!;

  it('offers each unstopped [Fut] personnel aboard the attempting ship, while a Decay event is in play', () => {
    const s = deal();
    expect(offersOf(s, ship(s)).map((o) => o.targetId)).toEqual(['future']);
    const none = deal({ core: [ASSAULT] });
    expect(offersOf(none, ship(none))).toEqual([]);
    const noSkill = deal({ skills: 'Cunning>30' });
    expect(offersOf(noSkill, ship(noSkill))).toEqual([]);
  });

  it('destroys the Decay event and gives the picked skill of the mission until the end of the turn', () => {
    const s = deal();
    const [offer] = offersOf(s, ship(s));
    const use = (skill: string, id = 'core-0') =>
      run(s, { type: 'useAttemptAbility', id: ship(s), index: offer.ability.index, targetId: 'future', gains: [skill], ids: [id] });
    const used = use('Medical');
    expect(used.table.discard.map((c) => c.id)).toContain('core-0');
    expect(timedSkillsOf(tableReadOf(used.table).view, 'future')).toEqual(['Medical']);
    expect(used.table.turnTimed).toEqual([expect.objectContaining({ targetId: 'future', skills: ['Medical'] })]);
    expect(logEntryText(used.log.at(-1)!)).toContain(`destroyed ${DECAY}`);
    expect(run(used, { type: 'undo' }).table).toEqual(s.table);
    // A skill the mission does not name, and an event that is no Decay event, are refused.
    expect(use('Law')).toBe(s);
    expect(use('Medical', 'core-1')).toBe(s);
  });

  it('asks the page for the skill, then for the event', () => {
    const s = deal();
    const { view, dispatched } = hookOf(s);
    act(() => view.result.current.takeStripAbility(view.result.current.abilityOffers.find((o) => o.id === ship(s))!));
    expect(view.result.current.choosingAbility).toBeTruthy();
    expect(dispatched).toEqual([]);
  });
});

describe("T'Greth Pilgrim Contender (#3019)", () => {
  // `?fixture=bot-select-again`: Hard of Heart, "Randomly select two personnel", at Moab IV, in the quadrant `quadrant`.
  const deal = ({ quadrant = 'd', core = [ASSAULT, DECAY], picks = ['worf', 'human'], tgreth = false } = {}): GameState => {
    const { table } = dealRevealFixtureWithDeck('bot-select-again', true);
    const attempt = table.attempt!;
    const team = [
      { ...real('tgreth', TGRETH), ...(tgreth ? { stopped: true } : {}) },
      one('worf', { species: 'klingon' }),
      one('human'),
      one('human2'),
    ];
    return initialGameState({
      ...table,
      core: core.map((n, i) => real(`core-${i}`, n)),
      missions: table.missions.map((m, i) =>
        i === 0 ? { ...m, mission: { ...m.mission!, card: { ...m.mission!.card!, quadrant } }, awayTeam: team } : m,
      ),
      attempt: {
        ...attempt,
        revealSnapshot: { ...attempt.revealSnapshot!, personnel: team.map((c) => ({ id: c.id, stopped: !!c.stopped })), picks: [picks] },
      },
    });
  };
  const use = (s: GameState, targetId: string, id = 'core-0') =>
    run(s, { type: 'useAttemptAbility', id: 'tgreth', index: offersOf(s, 'tgreth')[0].ability.index, targetId, ids: [id] });

  it('offers each Klingon personnel present, himself too, at a [DQ] mission with an Assault event in play', () => {
    expect(offersOf(deal(), 'tgreth').map((o) => o.targetId)).toEqual(['tgreth', 'worf']);
    expect(offersOf(deal({ quadrant: 'a' }), 'tgreth')).toEqual([]);
    expect(offersOf(deal({ core: [DECAY] }), 'tgreth')).toEqual([]);
    expect(offersOf(deal({ tgreth: true }), 'tgreth')).toEqual([]);
  });

  it('destroys the event and leaves the chosen Klingon out of the random selection', () => {
    const s = deal();
    const used = use(s, 'worf');
    expect(used.table.discard.map((c) => c.id)).toContain('core-0');
    const [picks] = used.table.attempt!.revealSnapshot!.picks!;
    expect(picks).toHaveLength(2);
    expect(picks).not.toContain('worf');
    expect(logEntryText(used.log.at(-1)!)).toContain('excluded Invented worf from the random selections of Hard of Heart');
    expect(run(used, { type: 'undo' }).table).toEqual(s.table);
    // No event left, so no second use.
    expect(offersOf(used, 'tgreth')).toEqual([]);
  });

  it('keeps a roll that did not name the excluded personnel, and offers nothing once he is out himself', () => {
    const kept = use(deal({ picks: ['human', 'human2'] }), 'worf');
    expect(kept.table.attempt!.revealSnapshot!.picks).toEqual([['human', 'human2']]);
    expect(offersOf(use(deal({ core: [ASSAULT, ASSAULT] }), 'tgreth'), 'tgreth')).toEqual([]);
    const again = use(deal({ core: [ASSAULT, ASSAULT] }), 'worf');
    expect(offersOf(again, 'tgreth').map((o) => o.targetId)).toEqual(['tgreth']);
  });

  it('refuses an event that is no Assault event', () => {
    const s = deal();
    expect(use(s, 'worf', 'core-1')).toBe(s);
  });
});
