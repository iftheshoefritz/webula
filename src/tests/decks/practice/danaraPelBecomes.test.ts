import { initialTableState, CardInstance, MoveTarget, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { affiliationOf } from '../../../app/decks/practice/keptAffiliation';
import { cardDefinitionOf } from '../../../lib/cards';

// Issue #3091: Danara Pel Loving Life, "You may play this personnel aboard the same ship or on the same planet where you
// command The Doctor. (She becomes [NA].)". The [NA] is kept on her only when this text plays her: "When a card becomes
// a different affiliation, it loses its previous affiliation." (How the Card Types Fit Together › Affiliations, p. 6).
// A headquarters mission plays her by its own rule (Playing and Drawing Cards › Playing Specific Kinds of Cards, p. 9).
// Danara Pel is real; every other card is invented.

const CLAUSE = 'You may play this personnel aboard the same ship or on the same planet where you command The Doctor. (She becomes [NA].)';

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '2', ...row } as CardInstance['card'],
  face: 'up',
});
const named = (id: string, name: string, type: string, extra: Record<string, unknown> = {}) =>
  card(id, { type, name: name.toLowerCase(), originalName: name, ...extra });

const danara = () => named('dp', 'Danara Pel Loving Life', 'personnel', { title: 'Danara Pel', affiliation: 'Vidiian', unique: 'y' });
const doctor = () => named('doc', 'The Doctor Invented Hologram', 'personnel', { affiliation: 'Federation' });
const planet = named('m0', 'Invented Planet', 'mission', { missiontype: 'p' });
const headquarters = named('hq', 'Invented Headquarters', 'mission', { missiontype: 'h' });
const ship = (crew: CardInstance[]) => ({ ...named('s1', 'Invented Ship', 'ship', { affiliation: 'Federation' }), crew });

function table(mission: CardInstance, awayTeam: CardInstance[], ships: CardInstance[]): TableState {
  return {
    ...initialTableState,
    segment: 'playAndDraw',
    hand: [danara()],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission : null,
      ships: i === 0 ? ships : [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
  };
}

const affiliationAfter = (start: TableState, to: MoveTarget) => {
  const after = gameReducer(initialGameState(start), withShuffleOrders(start, { type: 'move', id: 'dp', to }, [])).table;
  const found = [...after.missions[0].awayTeam, ...after.missions[0].ships.flatMap((s) => s.crew ?? [])].find((c) => c.id === 'dp');
  return found && affiliationOf(found);
};

describe('Danara Pel Loving Life (#3091)', () => {
  it('quotes the clause, the [NA] too', () => {
    expect(cardDefinitionOf('Danara Pel Loving Life')?.abilities.map((a) => a.clause)).toContain(CLAUSE);
  });

  it('becomes [NA] when played aboard the ship where The Doctor is', () => {
    expect(affiliationAfter(table(planet, [], [ship([doctor()])]), { zone: 'crew', shipId: 's1' })).toBe('non-aligned');
  });

  it('becomes [NA] when played on the planet where The Doctor is', () => {
    const to = { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } as const;
    expect(affiliationAfter(table(planet, [doctor()], []), to)).toBe('non-aligned');
  });

  it('keeps her own affiliation where The Doctor is not, and at a headquarters mission', () => {
    expect(affiliationAfter(table(planet, [], [ship([])]), { zone: 'crew', shipId: 's1' })).toBe('vidiian');
    expect(affiliationAfter(table(headquarters, [], [ship([doctor()])]), { zone: 'crew', shipId: 's1' })).toBe('vidiian');
  });
});
