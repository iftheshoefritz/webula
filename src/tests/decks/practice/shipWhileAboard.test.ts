// Issue #2840 (batch 15d of #2774, of #2758): a ship's "While <personnel> is aboard this ship, …": what staffs the ship,
// and an icon its crew gains.
import { pileTableInputOf } from '../../../app/decks/practice/attempt';
import { isStaffed } from '../../../app/decks/practice/game/staffed';
import { initialTableState, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { cardDefinitionOf } from '../../../lib/cards';
import { cardData } from '../../fixtures/botFixtureTables';

const inst = (id: string, name: string, extra: Partial<CardInstance> = {}): CardInstance => {
  const card = cardData.find((r) => r.originalName === name);
  if (!card) throw new Error(`no row ${name}`);
  return { id, card, face: 'up', ...extra };
};
const quotes = (title: string, clause: string) => {
  expect(cardDefinitionOf(title)!.abilities.map((a) => a.clause)).toContain(clause);
  expect(String(inst('q', title).card!.gametext)).toContain(clause.toLowerCase());
};

describe("Queen's Borg Sphere Contingency Vessel (#2840)", () => {
  const SPHERE = "Queen's Borg Sphere Contingency Vessel";
  const sphere = (crew: CardInstance[], extra: Partial<CardInstance> = {}) => inst('s', SPHERE, { crew, ...extra });
  const queen = (extra: Partial<CardInstance> = {}) => inst('q', 'Borg Queen Perfectionist', extra);

  it('quotes its clause', () => quotes(SPHERE, 'While your Borg Queen is aboard this ship, it is staffed.'));

  it('is staffed by the Borg Queen alone, and not by another [Bor] personnel alone', () => {
    expect(isStaffed(sphere([queen()]), { core: [] })).toBe(true);
    expect(isStaffed(sphere([inst('d', 'Annexation Drone')]), { core: [] })).toBe(false);
  });

  it('is not while she is stopped, or the ship is', () => {
    expect(isStaffed(sphere([queen({ stopped: true })]), { core: [] })).toBe(false);
    expect(isStaffed(sphere([queen()], { stopped: true }), { core: [] })).toBe(false);
  });

  it('is staffed by its icons too, and another ship is not staffed by her', () => {
    expect(isStaffed(sphere(['1', '2', '3', '4'].map((id) => inst(id, 'Annexation Drone'))), { core: [] })).toBe(true);
    expect(isStaffed(inst('r', 'Rokassa Tampering Vessel', { crew: [queen()] }), { core: [] })).toBe(false);
  });
});

describe('Rokassa Tampering Vessel (#2840)', () => {
  const ROKASSA = 'Rokassa Tampering Vessel';
  const nador = (extra: Partial<CardInstance> = {}) => inst('n', 'Nador Curious Commander', extra);
  const evek = () => inst('e', 'Evek Harsh Interrogator');
  const tableOf = (crew: CardInstance[], extra: Partial<CardInstance> = {}): TableState => ({
    ...initialTableState,
    missions: initialTableState.missions.map((m, i) =>
      i === 0
        ? {
            ...m,
            mission: inst('m', 'Bilana System Evaluate Soliton Wave'),
            awayTeam: [inst('away', 'Evek Harsh Interrogator')],
            ships: [inst('r', ROKASSA, { crew, ...extra })],
          }
        : m,
    ),
  });
  const iconsOf = (t: TableState, id: string) => {
    const m = tableViewOf(t).missions[0];
    return [...m.awayTeam, ...m.ships[0].crew].find((c) => c.id === id)!.icons;
  };

  it('quotes its clause', () =>
    quotes(ROKASSA, 'While your corresponding Commander is aboard this ship, each [Car] personnel aboard this ship gains [AU].'));

  it('gives [AU] to each [Car] personnel aboard with its Commander, and to no other', () => {
    const t = tableOf([nador(), evek(), inst('v', 'Volnoth')]);
    expect(iconsOf(t, 'e')).toContain('[au]');
    expect(iconsOf(t, 'v')).not.toContain('[au]');
    expect(iconsOf(t, 'away')).not.toContain('[au]');
  });

  it('gives none without the Commander, or while the Commander or the ship is stopped', () => {
    for (const t of [tableOf([evek()]), tableOf([nador({ stopped: true }), evek()]), tableOf([nador(), evek()], { stopped: true })])
      expect(iconsOf(t, 'e')).not.toContain('[au]');
  });

  it("carries the icon into the bot's rows of an attempt aboard the ship", () => {
    const iconsFor = (t: TableState) => String(pileTableInputOf(t, 0, 'r').cards.find((c) => c.id === 'e')?.card?.icons).toLowerCase();
    expect(iconsFor(tableOf([nador(), evek()]))).toContain('[au]');
    expect(iconsFor(tableOf([evek()]))).not.toContain('[au]');
  });
});
