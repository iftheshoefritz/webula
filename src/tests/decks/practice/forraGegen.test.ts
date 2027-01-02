// Issue #3273: Forra Gegen Unorthodox Theorist, "When this personnel is about to be killed at a [DQ] mission, if you
// command [HQ] {Earth}, you may make him lose all his skills (except Honor) until the end of the turn to prevent that.
// You may do this only once each turn.", and the loss of all skills save some, of a cost and of an attempt ability.
//
// The dilemma is an invented model under a real title, as `aboutToKillFromPlay.test.ts` puts one.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { costPayable, skillLevelsOnTableOf } from '../../../app/decks/practice/orders';
import { gameLogText, logEntryText } from '../../../app/decks/practice/gameLogText';
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { tableReadOf } from '../../../app/decks/practice/tableView';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import {
  attemptingCards,
  findInstanceAnywhere,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { aboutToTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { costPickCount, costStepWords, stepNeedsPick, type CostStep } from '../../../lib/costSteps';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import type { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { allSkillsLoss, timedSkillsKeptOf, type TimedChange } from '../../../lib/modifiers';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const FORRA = 'Forra Gegen Unorthodox Theorist';
const EARTH = 'Earth Home of Starfleet Command';

// "Kill the last personnel." or "Stop the last personnel."
const TITLE = 'Emergency Surgery';
const FIXTURE = { title: TITLE, collectorsInfo: '67V005' };
const last = (s: PlayState) => {
  const u = s.unstopped();
  return [u[u.length - 1]];
};
const kills = dilemmaList();
kills.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  s.kill(last(s));
});
const stops = dilemmaList();
stops.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  s.stop(last(s));
});
const real = REGISTRY.get(TITLE)!;
const setModel = (model: unknown) => (REGISTRY as Map<string, unknown>).set(TITLE, model);
afterEach(() => setModel(real));

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
// An invented personnel on Anneli's row, with 2 Honor and Medical.
const COMMON = { ...rowNamed('Anneli'), name: 'invented common', title: 'invented common', originalName: 'Invented Common' };

const crewOf = (t: TableState): CardInstance[] => attemptingCards(t, t.attempt!.missionIndex, t.attempt!.shipId)!;
const crewId = (s: GameState, name: string) => crewOf(s.table).find((c) => c.card?.originalName === name)!.id;

// The attempted mission's card in the quadrant `quadrant`, and the first other mission the player's [HQ] Earth when
// `earth`. The fixture crew's own personnel go to the away team at the first mission, so the crew is `crew` alone.
const deal = (model: unknown, crew: object[], { quadrant = 'D', earth = true } = {}): GameState => {
  setModel(model);
  const { table } = dealRevealFixtureWithDeck(FIXTURE, true, { crew, hand: [], core: [] });
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  const ours = new Set(crew.map((c) => (c as { originalName: string }).originalName));
  const moved = crewOf(table)
    .filter((c) => !ours.has(c.card!.originalName!))
    .reduce<TableState>(
      (t, c) => tableReducer(t, { type: 'move', id: c.id, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }),
      table,
    );
  const at = moved.attempt!.missionIndex;
  const hq = moved.missions.findIndex((_, i) => i !== at);
  const missions = moved.missions.map((m, i) =>
    i === at
      ? { ...m, mission: { ...m.mission!, card: { ...m.mission!.card!, quadrant } } }
      : i === hq && earth
        ? { ...m, mission: { ...m.mission!, card: { ...rowNamed(EARTH) } } }
        : m,
  );
  return { ...initialGameState({ ...moved, missions }), log: [flip] };
};
const offerOf = (s: GameState): TriggerOffer | undefined => aboutToTriggersOf(s).find((o) => o.name === FORRA);
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const take = (s: GameState) => dispatch(s, { type: 'useTrigger', target: offerOf(s)!.target });
const zoneOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id)?.zone;
const pressAll = (s: GameState): GameState => {
  let game = s;
  for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved && botResolveStepOf(game); i++)
    game = gameReducer(game, botResolveStepOf(game)!.press);
  return game;
};
const prevented = (s: GameState) => s.table.attempt?.revealSnapshot?.preventedActions;

describe('Forra Gegen Unorthodox Theorist (#3273)', () => {
  it('is an optional prevent of his own kill, with a cost of all his skills save Honor, once each turn', () => {
    expect(triggerRowsOf(FORRA)).toHaveLength(1);
    expect(triggerRowsOf(FORRA)[0]).toMatchObject({
      source: 'self',
      may: true,
      event: { kind: 'aboutTo', byDilemma: true, self: true },
      useCost: [{ kind: 'lose', allSkills: true, except: ['Honor'] }],
      limit: { times: 1, per: 'turn' },
    });
  });

  it('prevents his kill at a [DQ] mission with [HQ] Earth, leaving him Honor alone until the end of the turn', () => {
    const s = deal(kills.models[0], [COMMON, rowNamed(FORRA)]);
    const forra = crewId(s, FORRA);
    expect(offerOf(s)!.event).toMatchObject({ kind: 'aboutTo', op: 'kill', cards: [{ id: forra }] });
    const used = take(s);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [forra] })]);
    expect(skillLevelsOnTableOf(used.table, forra)).toEqual(['Honor']);
    expect(gameLogText(used.log)).toContain('lost all skills except Honor');
    const done = pressAll(used);
    expect(zoneOf(done, forra)).not.toBe('discard');
    expect(skillLevelsOnTableOf(done.table, forra)).toEqual(['Honor']);
    // The same pending kill again, his skills back: the use of this turn is in the log, so it is not offered again.
    const again = { ...used, table: { ...used.table, attempt: s.table.attempt, turnTimed: undefined } };
    expect(offerOf({ ...again, log: s.log })).toBeDefined();
    expect(offerOf(again)).toBeUndefined();
    // The next turn gives him his skills back.
    const next = tableReducer(done.table, { type: 'nextTurn' } as never);
    expect(skillLevelsOnTableOf(next, forra)).toEqual(
      expect.arrayContaining(['Archaeology', 'Astrometrics', 'Biology', 'Exobiology', 'Honor']),
    );
  });

  it('is not offered at another quadrant, without [HQ] Earth, for a stop, or for another personnel', () => {
    expect(offerOf(deal(kills.models[0], [COMMON, rowNamed(FORRA)], { quadrant: 'A' }))).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [COMMON, rowNamed(FORRA)], { earth: false }))).toBeUndefined();
    expect(offerOf(deal(stops.models[0], [COMMON, rowNamed(FORRA)]))).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [rowNamed(FORRA), COMMON]))).toBeUndefined();
  });
});

describe('the loss of all skills save some (#3273)', () => {
  const timed = (id: string, more: Partial<TimedChange>): TimedChange => ({ title: 'x', sourceId: id, targetId: id, changes: {}, ...more });

  it('keeps only what every loss keeps, and nothing under a cannotUse', () => {
    expect(timedSkillsKeptOf({ timed: [] }, 'a')).toBeUndefined();
    expect(timedSkillsKeptOf({ timed: [timed('a', allSkillsLoss(['Honor']))] }, 'a')).toEqual(['Honor']);
    expect(timedSkillsKeptOf({ timed: [timed('a', allSkillsLoss())] }, 'a')).toEqual([]);
    expect(timedSkillsKeptOf({ timed: [timed('a', allSkillsLoss(['Honor'])), timed('a', allSkillsLoss())] }, 'a')).toEqual([]);
    expect(timedSkillsKeptOf({ timed: [timed('a', allSkillsLoss(['Honor'])), timed('a', { cannotUse: true })] }, 'a')).toEqual([]);
    expect(timedSkillsKeptOf({ timed: [timed('b', allSkillsLoss(['Honor']))] }, 'a')).toBeUndefined();
  });

  it('keeps every level of a kept skill, and takes the rest, on the table', () => {
    const s = deal(kills.models[0], [COMMON, rowNamed(FORRA)]);
    const id = crewId(s, COMMON.originalName);
    const levels = skillLevelsOnTableOf(s.table, id);
    const keep = levels[0];
    const table = { ...s.table, turnTimed: [timed(id, allSkillsLoss([keep]))] };
    expect(skillLevelsOnTableOf(table, id)).toEqual(levels.filter((k) => k === keep));
    expect(skillLevelsOnTableOf({ ...s.table, turnTimed: [timed(id, allSkillsLoss())] }, id)).toEqual([]);
  });

  it('is a cost step with no pick, refused when nothing would be lost', () => {
    const step: CostStep = { kind: 'lose', allSkills: true, except: ['Honor'] };
    expect(stepNeedsPick(step)).toBe(false);
    expect(costPickCount(step)).toBe(0);
    expect(costStepWords(step)).toEqual({ task: '', action: 'Use' });
    const s = deal(kills.models[0], [COMMON, rowNamed(FORRA)]);
    const forra = crewId(s, FORRA);
    expect(costPayable(s.table, [step], forra)).toBe(true);
    const bare = { ...s.table, turnTimed: [timed(forra, allSkillsLoss(['Honor']))] };
    expect(costPayable(bare, [step], forra)).toBe(false);
  });

  it('is kept by a save, and a malformed kept list is dropped', () => {
    const s = deal(kills.models[0], [COMMON, rowNamed(FORRA)]);
    // The deck of every card row on the table, as a save's restore reads it.
    const rows: Record<string, { row: unknown; count: number }> = {};
    const walk = (v: unknown): void => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') {
        const card = (v as { card?: { collectorsinfo?: string } }).card;
        if (typeof (v as { id?: unknown }).id === 'string' && card?.collectorsinfo)
          rows[card.collectorsinfo] = { row: card, count: (rows[card.collectorsinfo]?.count ?? 0) + 1 };
        Object.values(v).forEach(walk);
      }
    };
    walk(s.table);
    const deck = rows as never;
    const restored = (turnTimed: unknown[]) =>
      fromSavedGame(JSON.stringify(toSavedGame({ ...s.table, turnTimed } as TableState, deck, 'builder')), deck)!.table.turnTimed;
    const good = [timed('a', allSkillsLoss(['Honor']))];
    expect(restored(good)).toEqual(good);
    expect(restored([{ ...timed('a', allSkillsLoss()), keptSkills: ['Juggling'] }])).toBeUndefined();
  });
});

// The attempt step `lose` of `allSkills` takes the same exception (#3273), Hanok Trade Minister's "lose all their
// skills (except Acquisition)": Sirna Kolrami's row, its step given an exception for this test alone.
describe('the attempt step lose of all skills with an exception (#3273)', () => {
  const SIRNA = 'Sirna Kolrami Famed Strategist';
  const crew = extractDrawDeck(deckFromTsv([SIRNA, 'Saavik Protegee'].map((n) => `1\t${n}`).join('\n'), cardData));
  const s = initialGameState(dealRevealFixtureWithDeck('bot-drills', false, { crew }).table);
  const sirna = s.table.missions
    .flatMap((m) => m.ships.flatMap((sh) => sh.crew ?? []))
    .find((c) => c.card?.originalName === SIRNA && !c.stopped)!.id;

  it('writes the kept skills into the timed change and names them in the log', () => {
    const offer = facingDilemmaOffersOf(s).find((o) => o.name.startsWith('Sirna') && o.targetId === sirna)!;
    const step = offer.ability.steps.find((st) => st.kind === 'lose') as { except?: string[] };
    step.except = ['Honor'];
    try {
      const used = gameReducer(s, { type: 'useAttemptAbility', id: sirna, index: 0, targetId: sirna, ids: [] });
      expect(timedSkillsKeptOf(tableReadOf(used.table).view, sirna)).toEqual(['Honor']);
      expect(logEntryText(used.log.at(-1)!)).toContain('made itself lose all skills except Honor');
    } finally {
      delete step.except;
    }
  });
});
