// Issue #3271: a card that changes a ship's staffing requirements. Wyatt Reno Defiant Helmsman, "While this personnel is
// aboard your Defiant-class ship, subtract a [Cmd] icon from that ship's staffing requirements", and Special
// Modifications, "Plays in your core. Add [Cmd] to the staffing requirements of each of your ships. Each of your staffed
// ships is attributes +1." The affiliation rule stays (Execute Orders › Order – Move a Ship, p. 10): "You have your
// unstopped personnel of the ship's affiliation aboard that ship."
import { shipAttributesOnTable } from '../../../app/decks/practice/attributeModels';
import { isStaffed } from '../../../app/decks/practice/game/staffed';
import { shipRangeOnTable } from '../../../app/decks/practice/shipRange';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { cardDefinitionOf } from '../../../lib/cards';
import { rowsByTitle, type ModifierRow } from '../../../lib/modifiers';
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

// An invented personnel with one icon.
const person = (id: string, icons: string, extra: { affiliation?: string; stopped?: boolean } = {}): CardInstance => ({
  id,
  face: 'up',
  card: {
    type: 'personnel',
    name: `invented officer ${id}`,
    originalName: `Invented Officer ${id}`,
    affiliation: extra.affiliation ?? 'federation',
    icons,
  },
  ...(extra.stopped ? { stopped: true } : {}),
});
// An invented ship of the class `shipClass`.
const invented = (id: string, crew: CardInstance[], staff: string, shipClass = 'miranda class'): CardInstance => ({
  id,
  face: 'up',
  card: {
    type: 'ship',
    name: `invented ship ${id}`,
    originalName: `Invented Ship ${id}`,
    affiliation: 'federation',
    class: shipClass,
    staff,
    range: '7',
    weapons: '7',
    shields: '7',
  },
  crew,
});

const RENO = 'Wyatt Reno Defiant Helmsman';
const MODS = 'Special Modifications';
const reno = (extra: Partial<CardInstance> = {}) => inst('reno', RENO, extra);
const defiant = (crew: CardInstance[]) => inst('d', 'U.S.S. Defiant Patrolling Warship', { crew });
const cmd = (id: string) => person(id, '[Cmd]');
const stf = (id: string) => person(id, '[Stf]');
const NO_CORE = { core: [] };
const MODS_CORE = { core: [inst('mods', MODS)] };

function table(ships: CardInstance[], core: CardInstance[]): TableState {
  return {
    ...initialTableState,
    core,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission:
        i === 0
          ? { id: 'm0', face: 'up', card: { type: 'mission', name: 'invented nebula', originalName: 'Invented Nebula', missiontype: 's' } }
          : null,
      ships: i === 0 ? ships : [],
      awayTeam: [],
      underMission: [],
    })),
  };
}

describe('Wyatt Reno Defiant Helmsman (#3271)', () => {
  it('quotes its clause', () =>
    quotes(RENO, "While this personnel is aboard your Defiant-class ship, subtract a [Cmd] icon from that ship's staffing requirements."));

  it('subtracts a [Cmd] from the requirements of a Defiant-class ship', () => {
    // [Cmd][Cmd][Cmd][Stf] less a [Cmd]: two [Cmd] and his [Stf].
    expect(isStaffed(defiant([reno(), cmd('a'), cmd('b')]), NO_CORE)).toBe(true);
    // Without him the same crew and a [Stf] lack a [Cmd].
    expect(isStaffed(defiant([stf('s'), cmd('a'), cmd('b')]), NO_CORE)).toBe(false);
  });

  it('changes no ship of another class', () => {
    expect(isStaffed(invented('m', [reno(), cmd('a'), cmd('b')], '[Cmd][Cmd][Cmd][Stf]'), NO_CORE)).toBe(false);
    expect(isStaffed(invented('m', [reno(), cmd('a'), cmd('b'), cmd('c')], '[Cmd][Cmd][Cmd][Stf]'), NO_CORE)).toBe(true);
  });

  it('changes nothing of a ship with no [Cmd] in its requirements', () => {
    // A Defiant-class ship of [Stf][Stf] needs two personnel still.
    expect(isStaffed(invented('x', [reno()], '[Stf][Stf]', 'defiant class'), NO_CORE)).toBe(false);
    expect(isStaffed(invented('x', [reno(), stf('s')], '[Stf][Stf]', 'defiant class'), NO_CORE)).toBe(true);
  });

  it('subtracts nothing while he is stopped', () => {
    expect(isStaffed(defiant([reno({ stopped: true }), stf('s'), cmd('a'), cmd('b')]), NO_CORE)).toBe(false);
    expect(isStaffed(defiant([reno({ stopped: true }), stf('s'), cmd('a'), cmd('b'), cmd('c')]), NO_CORE)).toBe(true);
  });

  it('never lifts the rule of the ship’s affiliation', () => {
    const romulan = (id: string) => person(id, '[Cmd]', { affiliation: 'romulan' });
    // Reno is Federation, so a Federation Defiant is staffed; a Dominion ship of the class is not.
    expect(isStaffed(defiant([reno(), romulan('a'), romulan('b')]), NO_CORE)).toBe(true);
    const dominion = invented('dom', [reno(), romulan('a'), romulan('b')], '[Cmd][Cmd][Cmd][Stf]', 'defiant class');
    expect(isStaffed({ ...dominion, card: { ...dominion.card, affiliation: 'dominion' } }, NO_CORE)).toBe(false);
  });

  it('reads its row through the table view', () => {
    const view = tableViewOf(table([defiant([reno(), cmd('a'), cmd('b')])], []));
    expect(view.missions[0].ships[0].staffed).toBe(true);
  });
});

describe('Special Modifications (#3271)', () => {
  it('quotes its clauses', () => {
    quotes(MODS, 'Add [Cmd] to the staffing requirements of each of your ships.');
    quotes(MODS, 'Each of your staffed ships is attributes +1.');
  });

  it('adds a [Cmd] to the requirements of each ship', () => {
    const exact = invented('e', [cmd('a'), stf('s')], '[Cmd][Stf]');
    expect(isStaffed(exact, NO_CORE)).toBe(true);
    expect(isStaffed(exact, MODS_CORE)).toBe(false);
    expect(isStaffed(invented('e', [cmd('a'), stf('s'), cmd('b')], '[Cmd][Stf]'), MODS_CORE)).toBe(true);
  });

  it('meets Wyatt Reno: the added [Cmd] and the subtracted one cancel', () => {
    expect(isStaffed(defiant([reno(), cmd('a'), cmd('b')]), MODS_CORE)).toBe(false);
    expect(isStaffed(defiant([reno(), cmd('a'), cmd('b'), cmd('c')]), MODS_CORE)).toBe(true);
  });

  it('makes each staffed ship attributes +1, and no other', () => {
    const staffed = invented('s1', [cmd('a'), stf('s'), cmd('b')], '[Cmd][Stf]');
    const unstaffed = invented('s2', [cmd('c'), stf('t')], '[Cmd][Stf]');
    const t = table([staffed, unstaffed], MODS_CORE.core);
    expect(tableViewOf(t).missions[0].ships.map((s) => !!s.staffed)).toEqual([true, false]);
    expect(shipAttributesOnTable(t, staffed)).toEqual({ weapons: 8, shields: 8 });
    expect(shipRangeOnTable(t, staffed)).toBe(8);
    expect(shipAttributesOnTable(t, unstaffed)).toEqual({ weapons: 7, shields: 7 });
    expect(shipRangeOnTable(t, unstaffed)).toBe(7);
  });
});

describe('the staffing rows (#3271)', () => {
  it('forbid a condition, which the table view cannot read while it builds', () => {
    const row: ModifierRow = {
      title: 'Invented',
      source: 'core',
      target: 'shipsOnRows',
      scope: 'whileInPlay',
      changes: { staffing: { add: ['[cmd]'] } },
    };
    expect(() => rowsByTitle([row])).not.toThrow();
    expect(() => rowsByTitle([{ ...row, condition: { holds: () => true, text: () => 'invented' } }])).toThrow(
      /staffing requirements with a condition/,
    );
  });
});
