// Issue #2283 (part of #2094): the cards that count or read the cover of a completion.
//
// "A personnel "uses" one of his or her skills: When meeting a mission or dilemma requirement (these requirements are
// always in bold), …" (Rulebook v4, Glossary › skills, p. 19)
//
// Each card under test is its real row of the card data; every other card is invented. The completions record the
// default cover (`setMissionCompleted` with no cover), the fewest personnel that meet the met branch.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import {
  findInstanceAnywhere,
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { completionReadsCover, pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const SOLBOR = 'Solbor Faithful Attendant';
const PARADA = 'Parada II Expose Security Threat';
const NUUBARI = "Nuu'Bari Space Liberate Photonic Servants";
const STRAIGHT = 'Straight and Steady';
const TENAKTALAR = "Tenak'talar Vanguard of the Occupation";
const BRIDGE = 'Building a Bridge';
const AKRITIRIAN = 'Akritirian Detention Facility Prison Break';

const card = (id: string, type: string, extra: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    gametext: '',
    cost: '1',
    type,
    name: id,
    originalName: id,
    ...extra,
  } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, skills: string, extra: Record<string, unknown> = {}): CardInstance =>
  card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills, affiliation: 'Federation', species: 'Human', ...extra });
const real = (id: string, name: string, extra: Partial<CardInstance> = {}): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up', ...extra };
};
// A planet mission, or with `missiontype: 's'` a space mission, which a crew attempts.
const mission = (id: string, skills: string, extra: Record<string, unknown> = {}) =>
  card(id, 'mission', { missiontype: 'p', quadrant: 'a', points: '30', skills, ...extra });
const ship = (id: string, crew: CardInstance[], extra: Record<string, unknown> = {}): CardInstance => ({
  ...card(id, 'ship', extra),
  crew,
});

function tableOf(slots: Partial<MissionSlot>[], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...extra,
  };
}

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, ...actions: GameAction[]): GameState => actions.reduce(dispatch, game);
const complete: GameAction = { type: 'setMissionCompleted', missionIndex: 0, completed: true };
// An attempt at slot 0 by its away team, or by the crew of its first ship, then the completion.
function completed(table: TableState): GameState {
  const slot = table.missions[0];
  const crew = slot.ships[0]?.crew;
  const start: GameAction = crew
    ? { type: 'startAttempt', missionIndex: 0, shipId: slot.ships[0].id, personnel: crew.length, subtract: 0 }
    : { type: 'startAttempt', missionIndex: 0, personnel: slot.awayTeam.length, subtract: 0 };
  return run(initialGameState(table), start, complete);
}
const usersOf = (game: GameState) =>
  (game.log.filter((e) => e.kind === 'missionCompleted').pop() as Extract<RecordEntry, { kind: 'missionCompleted' }>).usedSkills?.map(
    (u) => u.id,
  );
const offerOf = (game: GameState, name: string): TriggerOffer | undefined => pendingTriggersOf(game).find((o) => o.name === name);
const use = (game: GameState, offer: TriggerOffer, extra: Partial<Extract<GameAction, { type: 'useTrigger' }>> = {}) =>
  dispatch(game, { type: 'useTrigger', target: offer.target, ...extra });

describe('Solbor Faithful Attendant (#2283)', () => {
  // "When you complete a mission involving this personnel, if your Kai, other Prylar, or Vedek used a skill to complete
  // it, score 5 points." Solbor is a Prylar with Anthropology.
  const rock = () => mission('rock', 'Anthropology, Diplomacy');

  it('scores 5 when a Vedek of the completion used a skill', () => {
    const game = completed(
      tableOf([
        { mission: rock(), awayTeam: [real('sol', SOLBOR), person('ved', 'Diplomacy', { keywords: 'Vedek.', affiliation: 'Bajoran' })] },
      ]),
    );
    expect(usersOf(game)).toEqual(['sol', 'ved']);
    const offer = offerOf(game, SOLBOR)!;
    expect(offer.row.may).toBe(false);
    expect(use(game, offer).table.score - game.table.score).toBe(5);
  });

  it('is offered nothing when the Vedek used no skill, or Solbor himself is the only Prylar', () => {
    const idle = completed(
      tableOf([
        { mission: rock(), awayTeam: [real('sol', SOLBOR), person('ann', 'Diplomacy'), person('ved', 'Medical', { keywords: 'Vedek.' })] },
      ]),
    );
    expect(usersOf(idle)).toEqual(['sol', 'ann']);
    expect(offerOf(idle, SOLBOR)).toBeUndefined();
  });

  it('is offered nothing for a completion he is not involved in', () => {
    const game = completed(
      tableOf([
        { mission: rock(), awayTeam: [person('ann', 'Anthropology'), person('ved', 'Diplomacy', { keywords: 'Vedek.' })] },
        { mission: mission('moon', 'Honor'), awayTeam: [real('sol', SOLBOR)] },
      ]),
    );
    expect(offerOf(game, SOLBOR)).toBeUndefined();
  });
});

describe('Parada II Expose Security Threat (#2283)', () => {
  // "… if you have copies of two or more different personnel that each used a skill to complete this mission in your
  // discard pile, score 10 points." Its requirement: Anthropology, Diplomacy, Leadership, Security, and Integrity>30.
  const team = () => [
    person('ann', 'Anthropology Diplomacy', { integrity: '16' }),
    person('bob', 'Leadership Security', { integrity: '16' }),
  ];
  const copy = (id: string, of: string) => card(id, 'personnel', { name: of, originalName: of });

  it('scores 10 with a copy of each of two users in the discard pile', () => {
    const game = completed(
      tableOf([{ mission: real('parada', PARADA), awayTeam: team() }], { discard: [copy('ann2', 'ann'), copy('bob2', 'bob')] }),
    );
    expect(usersOf(game)).toEqual(['ann', 'bob']);
    const offer = offerOf(game, PARADA)!;
    expect(use(game, offer).table.score - game.table.score).toBe(10);
  });

  it('is offered nothing with a copy of one user only', () => {
    const game = completed(
      tableOf([{ mission: real('parada', PARADA), awayTeam: team() }], { discard: [copy('ann2', 'ann'), copy('ann3', 'ann')] }),
    );
    expect(offerOf(game, PARADA)).toBeUndefined();
  });
});

describe("Nuu'Bari Space Liberate Photonic Servants (#2283)", () => {
  // "When your Hologram uses a skill to complete this mission, you may download a Hologram or a Holoprogram." Its
  // requirement: Anthropology, Officer, Security, Treachery, and (Cunning>35 or Strength>35).
  const space = () => real('nuu', NUUBARI);

  it('offers the download when a Hologram used a skill', () => {
    const crew = [
      person('doc', 'Anthropology Officer', { species: 'Hologram', cunning: '20' }),
      person('ann', 'Security Treachery', { cunning: '20' }),
    ];
    const game = completed(tableOf([{ mission: space(), ships: [ship('ship', crew)] }]));
    expect(usersOf(game)).toEqual(['doc', 'ann']);
    const offer = offerOf(game, NUUBARI)!;
    expect(offer.row.may).toBe(true);
  });

  it('is offered nothing when the Hologram used no skill', () => {
    const crew = [
      person('doc', 'Medical', { species: 'Hologram', cunning: '20' }),
      person('ann', 'Anthropology Officer', { cunning: '10' }),
      person('bob', 'Security Treachery', { cunning: '10' }),
    ];
    const game = completed(tableOf([{ mission: space(), ships: [ship('ship', crew)] }]));
    expect(usersOf(game)).toEqual(['ann', 'bob']);
    expect(offerOf(game, NUUBARI)).toBeUndefined();
  });
});

describe('Straight and Steady (#2283)', () => {
  // "When your personnel aboard a [SF] ship uses a skill to complete a mission worth 40 or more points, you may place a
  // card from hand on this event."
  const table = (points: string, affiliation: string) =>
    tableOf(
      [
        {
          mission: mission('rock', 'Diplomacy', { points, missiontype: 's' }),
          ships: [ship('ship', [person('ann', 'Diplomacy')], { affiliation })],
        },
      ],
      {
        core: [real('steady', STRAIGHT)],
        hand: [card('h1', 'event')],
      },
    );

  it('places a card from hand on the event when its user is aboard a [SF] ship at a mission worth 40', () => {
    const game = completed(table('40', 'starfleet'));
    expect(completionReadsCover(game.table, 0)).toBe(true);
    const offer = offerOf(game, STRAIGHT)!;
    expect(offer.row.may).toBe(true);
    const used = use(game, offer, { ids: ['h1'] });
    expect(used.table.hand).toEqual([]);
    expect(used.table.core[0].placedOn?.map((c) => c.id)).toEqual(['h1']);
    expect(logEntryText(used.log[used.log.length - 1])).toContain('placed h1 on it');
  });

  it('is offered nothing at a mission worth less than 40, or aboard a ship with no [SF] icon', () => {
    expect(offerOf(completed(table('35', 'starfleet')), STRAIGHT)).toBeUndefined();
    expect(offerOf(completed(table('40', '[Fed]')), STRAIGHT)).toBeUndefined();
  });
});

describe("Tenak'talar Vanguard of the Occupation (#2283)", () => {
  // "When your unique Cardassian aboard uses a skill to complete a [Car] mission, if this ship is staffed, score 10
  // points. You may do this only once each turn."
  const table = (unique: string, affiliation = '[Car]') =>
    tableOf([
      {
        mission: mission('rock', 'Treachery', { affiliation, missiontype: 's' }),
        ships: [
          real('tenak', TENAKTALAR, { crew: [person('gul', 'Treachery', { unique, species: 'Cardassian', affiliation: 'Cardassian' })] }),
        ],
      },
    ]);

  it('scores 10 when its unique Cardassian aboard used a skill at a [Car] mission', () => {
    const game = completed(table('y'));
    const offer = offerOf(game, TENAKTALAR)!;
    expect(offer.row.limit).toBeDefined();
    expect(use(game, offer).table.score - game.table.score).toBe(10);
  });

  it('is offered nothing for a non-unique user, or at a mission with no [Car] icon', () => {
    expect(offerOf(completed(table('n')), TENAKTALAR)).toBeUndefined();
    expect(offerOf(completed(table('y', '[Fed]')), TENAKTALAR)).toBeUndefined();
  });
});

describe('Building a Bridge (#2283)', () => {
  // "… for each Vorta that used any of his or her skills to complete that mission, each opponent discards a card from
  // hand and you may draw a card." Only the draw is modelled.
  const deck = () => ['d1', 'd2', 'd3'].map((id) => card(id, 'event'));
  const vorta = (id: string, skills: string) => person(id, skills, { species: 'Vorta', affiliation: 'Dominion' });

  it('draws a card for each Vorta of the cover', () => {
    const team = [vorta('v1', 'Diplomacy'), vorta('v2', 'Science'), person('ann', 'Medical')];
    const game = completed(
      tableOf([{ mission: mission('rock', 'Diplomacy, Science, Medical'), awayTeam: team }], {
        core: [real('bridge', BRIDGE)],
        drawDeck: deck(),
      }),
    );
    expect(usersOf(game)).toEqual(['v1', 'v2', 'ann']);
    const offer = offerOf(game, BRIDGE)!;
    expect(offer.row.may).toBe(true);
    expect(use(game, offer).table.hand.map((c) => c.id)).toEqual(['d1', 'd2']);
  });

  it('is offered nothing when no Vorta used a skill', () => {
    const team = [vorta('v1', 'Honor'), person('ann', 'Diplomacy')];
    const game = completed(
      tableOf([{ mission: mission('rock', 'Diplomacy'), awayTeam: team }], { core: [real('bridge', BRIDGE)], drawDeck: deck() }),
    );
    expect(offerOf(game, BRIDGE)).toBeUndefined();
  });
});

describe('Akritirian Detention Facility Prison Break (#2283)', () => {
  // "When you complete this mission, for each personnel that used a skill to complete this mission, take one of your
  // personnel from your opponent's brig and place him or her aboard your ship here." Its requirement: Navigation,
  // Programming, and (Diplomacy and Cunning>32 or Security and Strength>32).
  const crew = () => [
    person('nav', 'Navigation Programming', { cunning: '20' }),
    person('dip', 'Diplomacy', { cunning: '20' }),
    person('med', 'Medical'),
  ];
  const brig = () => ['p1', 'p2', 'p3'].map((id) => person(id, 'Honor'));

  it("in a bot game, takes one personnel from the bot's brig aboard the ship for each user", () => {
    const game = completed(
      tableOf([{ mission: real('akr', AKRITIRIAN), ships: [ship('ship', crew())] }], { opponent: 'bot', botBrig: brig() }),
    );
    expect(usersOf(game)).toEqual(['nav', 'dip']);
    const offer = offerOf(game, AKRITIRIAN)!;
    expect(offer.row.may).toBe(false);
    const used = use(game, offer);
    expect(used.table.botBrig.map((c) => c.id)).toEqual(['p3']);
    expect(findInstanceAnywhere(used.table, 'ship')!.instance.crew!.map((c) => c.id)).toEqual(['nav', 'dip', 'med', 'p1', 'p2']);
    expect(logEntryText(used.log[used.log.length - 1])).toContain("took p1 and p2 from the opponent's brig aboard ship");
  });

  it('is offered nothing in a game by hand', () => {
    const game = completed(tableOf([{ mission: real('akr', AKRITIRIAN), ships: [ship('ship', crew())] }]));
    expect(offerOf(game, AKRITIRIAN)).toBeUndefined();
  });
});
