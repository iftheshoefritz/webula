// Issue #2869 (part 5b-2 of #2764): a prevent with a score count, and a timed forbid of a stop and a kill.
//
// Telari: "When your [Vid] personnel present is about to be stopped by a dilemma, you may prevent that. If you do, lose
// 5 points for each completed mission you command. You may do this only once each turn."
// George Primmin Starfleet Security: "When this personnel is about to be stopped by a dilemma, name a unique personnel
// present. That personnel cannot be killed or stopped by dilemmas until the end of turn."
//
// "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma." "Some
// response actions are mandatory. These are written without the word "may"" (Rulebook v4, Glossary › actions ›
// Response actions, p. 15). "When a card is selected to perform an action and that card cannot perform that action,
// that action is ignored." (2. Execute Orders › Facing Dilemmas, p. 11)
//
// The personnel are invented, on Anneli's row; the dilemma is an invented model under a real title, as
// `dilemmaStopPrevents5b1.test.ts` puts one.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import {
  attemptingCards,
  findInstanceAnywhere,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { aboutToTriggersOf, preventableSubjectsOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { ONCE_EACH_TURN } from '../../../lib/useLimit';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import type { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TELARI = 'Telari';
const GEORGE = 'George Primmin Starfleet Security';

const TITLE = 'Emergency Surgery';
const FIXTURE = { title: TITLE, collectorsInfo: '67V005' };
const stops = dilemmaList();
stops.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  const u = s.unstopped();
  s.stop([u[u.length - 1]]);
});
// Stops the last of the group, then kills the one before.
const stopThenKill = dilemmaList();
stopThenKill.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  const u = s.unstopped();
  s.stop([u[u.length - 1]]);
  s.kill([u[u.length - 2]]);
});
const real = REGISTRY.get(TITLE)!;
const setModel = (model: unknown) => (REGISTRY as Map<string, unknown>).set(TITLE, model);
afterEach(() => setModel(real));

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
// An invented personnel on Anneli's row (Bajoran, [DS9], not unique, no keyword).
const invented = (name: string, fields: Record<string, string>) => ({
  ...rowNamed('Anneli'),
  name: name.toLowerCase(),
  title: name.toLowerCase(),
  originalName: name,
  ...fields,
});
const COMMON = invented('Invented Common', { icons: '[Stf]' });
const UNIQUE = invented('Invented Unique', { unique: 'Y' });
const VIDIIAN = invented('Invented Vidiian', { affiliation: 'vidiian', species: 'vidiian' });

const TEXT = (title: string) => cardDefinitionOf(title)!.abilities[0].clause;

// The revealed dilemma with `crew` as the attempting crew, the last of them its subject. The fixture crew's own
// personnel are moved to the away team at the first mission, another group.
const deal = (model: unknown, crew: object[]): GameState => {
  setModel(model);
  const { table } = dealRevealFixtureWithDeck(FIXTURE, true, { crew });
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  const ours = new Set(crew.map((c) => (c as { originalName: string }).originalName));
  const moved = crewOf(table)
    .filter((c) => !ours.has(c.card!.originalName!))
    .reduce<TableState>(
      (t, c) => tableReducer(t, { type: 'move', id: c.id, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }),
      table,
    );
  return { ...initialGameState(moved), log: [flip] };
};
const crewOf = (t: TableState): CardInstance[] => attemptingCards(t, t.attempt!.missionIndex, t.attempt!.shipId)!;
const crewId = (s: GameState, name: string) => crewOf(s.table).find((c) => c.card?.originalName === name)!.id;
const offerOf = (s: GameState, name: string): TriggerOffer | undefined => aboutToTriggersOf(s).find((o) => o.name === name);
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const take = (s: GameState, name: string, extra: { subject?: string } = {}) =>
  dispatch(s, { type: 'useTrigger', target: offerOf(s, name)!.target, ...extra });
const instanceOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id);
const pressAll = (s: GameState): GameState => {
  let game = s;
  for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved && botResolveStepOf(game); i++)
    game = gameReducer(game, botResolveStepOf(game)!.press);
  return game;
};
const stoppedOf = (s: GameState, id: string) => !!instanceOf(s, id)?.instance.stopped;
const prevented = (s: GameState) => s.table.attempt?.revealSnapshot?.preventedActions;
const logText = (s: GameState) => s.log.map(logEntryText);
// `count` of the mission slots marked completed, and the score at `score`.
const withCompleted = (s: GameState, count: number, score = 20): GameState => ({
  ...s,
  table: { ...s.table, score, missions: s.table.missions.map((m, i) => (i < count ? { ...m, completed: true } : m)) },
});

describe('the definitions (#2869)', () => {
  it('Telari: an optional prevent, once each turn, with no cost, quoting the card text', () => {
    expect(rowNamed(TELARI).gametext).toContain(TEXT(TELARI).toLowerCase());
    expect(cardDefinitionOf(TELARI)!.abilities[0]).toMatchObject({ is: 'action', opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(triggerRowsOf(TELARI)[0]).toMatchObject({
      source: 'table',
      may: true,
      preventsOne: true,
      limit: ONCE_EACH_TURN,
      useCost: [],
      event: { kind: 'aboutTo', byDilemma: true },
      steps: [{ kind: 'score', points: -5, perCompletedMission: true }],
    });
  });

  it('George Primmin: a mandatory response, not a prevent, quoting the card text', () => {
    expect(rowNamed(GEORGE).gametext).toContain(TEXT(GEORGE).toLowerCase());
    expect(cardDefinitionOf(GEORGE)!.abilities[0]).toMatchObject({
      is: 'action',
      opens: { when: 'dilemma.action' },
      response: 'other',
      mandatory: true,
    });
    expect(triggerRowsOf(GEORGE)[0]).toMatchObject({
      source: 'table',
      may: false,
      event: { kind: 'aboutTo', byDilemma: true, self: true },
      steps: [{ kind: 'forbid', verb: 'stop', kill: true, of: { kind: 'presentSubject', unique: true } }],
    });
  });
});

describe('Telari (#2869)', () => {
  it.each([
    [0, 20],
    [2, 10],
  ])('with %i completed missions, prevents the stop of a [Vid] personnel present and leaves %i points', (completed, score) => {
    const s = withCompleted(deal(stops.models[0], [rowNamed(TELARI), VIDIIAN]), completed);
    const vidiian = crewId(s, VIDIIAN.originalName);
    const used = take(s, TELARI);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop', ids: [vidiian] })]);
    expect(used.table.score).toBe(score);
    expect(stoppedOf(pressAll(used), vidiian)).toBe(false);
  });

  it('is not offered for a non-[Vid] personnel', () => {
    expect(offerOf(deal(stops.models[0], [rowNamed(TELARI), COMMON]), TELARI)).toBeUndefined();
    expect(offerOf(deal(stops.models[0], [rowNamed(TELARI), VIDIIAN]), TELARI)).toBeDefined();
  });

  it('prevents his own stop, for he is a [Vid] personnel present, as Honor personnel present counts its source', () => {
    const s = deal(stops.models[0], [COMMON, rowNamed(TELARI)]);
    const telari = crewId(s, TELARI);
    expect(stoppedOf(pressAll(take(s, TELARI)), telari)).toBe(false);
  });
});

describe('George Primmin Starfleet Security (#2869)', () => {
  it('names a unique personnel present, himself or another, never a non-unique one', () => {
    const s = deal(stops.models[0], [COMMON, UNIQUE, rowNamed(GEORGE)]);
    const offer = offerOf(s, GEORGE)!;
    expect(offer).toBeDefined();
    expect(preventableSubjectsOf(offer, s.table).sort()).toEqual([crewId(s, UNIQUE.originalName), crewId(s, GEORGE)].sort());
    expect(take(s, GEORGE, { subject: crewId(s, COMMON.originalName) })).toBe(s);
  });

  it('named himself, the pending stop of him is ignored', () => {
    const s = deal(stops.models[0], [COMMON, rowNamed(GEORGE)]);
    const george = crewId(s, GEORGE);
    const used = take(s, GEORGE, { subject: george });
    expect(prevented(used)).toBeUndefined();
    expect(used.table.turnTimed).toEqual([
      expect.objectContaining({ targetId: george, cannotBeStoppedByDilemmas: true, cannotBeKilledByDilemmas: true }),
    ]);
    expect(logText(used).some((t) => t.includes(`${GEORGE} cannot be killed or stopped by dilemmas until the end of the turn`))).toBe(true);
    expect(stoppedOf(pressAll(used), george)).toBe(false);
  });

  it('named another, he is stopped, and the later kill of the one named is ignored', () => {
    const s = deal(stopThenKill.models[0], [COMMON, UNIQUE, rowNamed(GEORGE)]);
    const [george, unique] = [crewId(s, GEORGE), crewId(s, UNIQUE.originalName)];
    const done = pressAll(take(s, GEORGE, { subject: unique }));
    expect(stoppedOf(done, george)).toBe(true);
    expect(instanceOf(done, unique)?.zone).not.toBe('discard');
  });

  it('without him, the kill takes the one he would name', () => {
    const s = deal(stopThenKill.models[0], [COMMON, UNIQUE, COMMON]);
    const unique = crewId(s, UNIQUE.originalName);
    expect(instanceOf(pressAll(s), unique)?.zone).toBe('discard');
  });

  // "If you choose Relam to be stopped by Command Decisions, then use his text to prevent that, you have not completely
  // performed the first effect, and must then randomly select a personnel to be killed." (2. Execute Orders › Facing
  // Dilemmas, p. 12)
  describe('at Command Decisions, where the player chose him to be stopped', () => {
    const OTHERS = ['One', 'Two', 'Three'].map((n) => invented(`Invented ${n}`, { icons: '[Stf]' }));
    const chosenGeorge = () => {
      const { table } = dealRevealFixtureWithDeck({ title: 'Command Decisions', collectorsInfo: '1S017' }, true, {
        crew: [...OTHERS, UNIQUE, rowNamed(GEORGE)],
      });
      const top = table.dilemmaStack[0];
      const flip = {
        kind: 'flip',
        cards: [{ name: top.card!.originalName!, face: 'up' }],
        turn: table.turn,
        segment: table.segment,
      } as never;
      const s: GameState = { ...initialGameState(table), log: [flip] };
      const george = crewId(s, GEORGE);
      const step = botResolveStepOf(s, [george])!;
      expect(step.press).toMatchObject({ type: 'resolveDilemma', chosen: [george] });
      return { s: gameReducer(s, step.press), george };
    };

    it('named himself, he is not stopped, and a randomly selected personnel is killed', () => {
      const { s, george } = chosenGeorge();
      const used = take(s, GEORGE, { subject: george });
      const picks = used.table.attempt?.revealSnapshot?.picks;
      expect(picks).toHaveLength(1);
      const [victim] = picks![0];
      expect(botResolveStepOf(used)).not.toBeNull();
      const done = pressAll(used);
      expect(done.table.attempt?.revealSnapshot?.resolved).toBe(true);
      expect(stoppedOf(done, george)).toBe(false);
      // The kill of George himself is ignored too.
      expect(instanceOf(done, victim)?.zone === 'discard').toBe(victim !== george);
      expect(logText(done).join('\n')).toContain(`chose ${GEORGE}`);
    });

    it('selected at random to be killed, he is not killed', () => {
      const { s, george } = chosenGeorge();
      const used = take(s, GEORGE, { subject: george });
      const table = {
        ...used.table,
        attempt: { ...used.table.attempt!, revealSnapshot: { ...used.table.attempt!.revealSnapshot!, picks: [[george]] } },
      };
      const discard = table.discard.length;
      const done = pressAll({ ...used, table });
      expect(done.table.attempt?.revealSnapshot?.resolved).toBe(true);
      expect(done.table.discard).toHaveLength(discard);
      expect(stoppedOf(done, george)).toBe(false);
    });

    it('named another, he is stopped and no one is killed', () => {
      const { s, george } = chosenGeorge();
      const discard = s.table.discard.length;
      const done = pressAll(take(s, GEORGE, { subject: crewId(s, UNIQUE.originalName) }));
      expect(done.table.attempt?.revealSnapshot?.resolved).toBe(true);
      expect(stoppedOf(done, george)).toBe(true);
      expect(done.table.discard).toHaveLength(discard);
    });
  });
});
