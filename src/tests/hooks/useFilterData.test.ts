import { renderHook, act } from '@testing-library/react';
import useFilterData from '../../hooks/useFilterData';

// Mock posthog-js
jest.mock('posthog-js', () => ({
  __esModule: true,
  default: { capture: jest.fn(), init: jest.fn() },
}));

const makeCard = (overrides = {}) => ({
  collectorsinfo: '1R001',
  dilemmatype: '',
  imagefile: 'card',
  name: 'Test Card',
  type: 'personnel',
  affiliation: 'federation',
  skills: '',
  gametext: '',
  cost: '2',
  integrity: '6',
  cunning: '6',
  strength: '6',
  ...overrides,
});

const columns = ['name', 'type', 'affiliation', 'skills', 'gametext', 'cost', 'integrity', 'cunning', 'strength'];

function getFiltered(data, searchQuery, deckRows?) {
  const { result } = renderHook(() => useFilterData(false, data, columns, searchQuery, deckRows));
  return result.current;
}

describe('useFilterData — exclusion filter using full column name', () => {
  const cmdPersonnel = makeCard({ name: 'Picard', icons: 'cmd', type: 'personnel' });
  const noIconPersonnel = makeCard({ name: 'Ensign Ro', icons: '', type: 'personnel' });
  const dualDilemma = makeCard({ name: 'Antedean Assassins', type: 'dilemma', dilemmatype: 'd' });
  const spaceDilemma = makeCard({ name: 'Spatial Rift', type: 'dilemma', dilemmatype: 's' });

  it('-icons:Cmd excludes personnel with command icons', () => {
    const result = getFiltered([cmdPersonnel, noIconPersonnel], '-icons:Cmd');
    const names = result.map((c) => c.name);
    expect(names).not.toContain('Picard');
    expect(names).toContain('Ensign Ro');
  });

  it('-dilemmatype:d type:Dilemma excludes dual dilemmas', () => {
    const result = getFiltered([dualDilemma, spaceDilemma], '-dilemmatype:d type:Dilemma');
    const names = result.map((c) => c.name);
    expect(names).not.toContain('Antedean Assassins');
    expect(names).toContain('Spatial Rift');
  });
});

describe('useFilterData — affiliation filter', () => {
  const federationPersonnel = makeCard({ name: 'Robin Lefler', affiliation: 'federation' });
  const bajorPersonnel = makeCard({ name: 'Kira Nerys', affiliation: 'bajoran' });
  const fedMission = makeCard({ name: 'Establish Relations', type: 'mission', affiliation: '[fed]' });
  const bajFedMission = makeCard({ name: 'Rescue Captives', type: 'mission', affiliation: '[baj][fed][kli]' });
  const fedHQMission = makeCard({ name: 'Earth', type: 'mission', affiliation: 'federation headquarters' });
  const bajMission = makeCard({ name: 'Bajor', type: 'mission', affiliation: '[baj]' });
  const romMission = makeCard({ name: 'Romulus', type: 'mission', affiliation: '[rom]' });

  const allCards = [federationPersonnel, bajorPersonnel, fedMission, bajFedMission, fedHQMission, bajMission, romMission];

  it('returns federation personnel for affiliation:federation (existing behaviour)', () => {
    const result = getFiltered(allCards, 'affiliation:federation');
    expect(result.map((c) => c.name)).toContain('Robin Lefler');
  });

  it('returns planet/space missions with [fed] affiliation for affiliation:federation', () => {
    const result = getFiltered(allCards, 'affiliation:federation');
    expect(result.map((c) => c.name)).toContain('Establish Relations');
  });

  it('returns missions with mixed affiliations like [baj][fed] for affiliation:federation', () => {
    const result = getFiltered(allCards, 'affiliation:federation');
    expect(result.map((c) => c.name)).toContain('Rescue Captives');
  });

  it('returns HQ missions for affiliation:federation', () => {
    const result = getFiltered(allCards, 'affiliation:federation');
    expect(result.map((c) => c.name)).toContain('Earth');
  });

  it('returns bajoran missions with [baj] affiliation for affiliation:bajoran', () => {
    const result = getFiltered(allCards, 'affiliation:bajoran');
    expect(result.map((c) => c.name)).toContain('Bajor');
    expect(result.map((c) => c.name)).toContain('Rescue Captives');
    expect(result.map((c) => c.name)).toContain('Kira Nerys');
  });

  it('does not return non-matching cards for affiliation:federation', () => {
    const result = getFiltered(allCards, 'affiliation:federation');
    expect(result.map((c) => c.name)).not.toContain('Kira Nerys');
    expect(result.map((c) => c.name)).not.toContain('Bajor');
    expect(result.map((c) => c.name)).not.toContain('Romulus');
  });

  it('exclude filter -a:federation removes federation personnel and [fed] missions', () => {
    const result = getFiltered(allCards, '-a:federation');
    const names = result.map((c) => c.name);
    expect(names).not.toContain('Robin Lefler');
    expect(names).not.toContain('Establish Relations');
    expect(names).not.toContain('Rescue Captives');
    expect(names).not.toContain('Earth');
    expect(names).toContain('Kira Nerys');
    expect(names).toContain('Bajor');
  });
});

describe('useFilterData — affiliation exclusion clause filter', () => {
  const borgMission = makeCard({ name: 'Borg Mission', type: 'mission', affiliation: '[bor]' });
  const anyExceptBorgMission = makeCard({
    name: 'Hromi Cluster',
    type: 'mission',
    affiliation: 'any affiliation (except [bor]) may attempt this mission.',
  });
  const fedMission = makeCard({ name: 'Establish Relations', type: 'mission', affiliation: '[fed]' });

  const allCards = [borgMission, anyExceptBorgMission, fedMission];

  it('does not return missions where borg appears only in an exclusion clause for affiliation:borg', () => {
    const result = getFiltered(allCards, 'affiliation:borg');
    const names = result.map((c) => c.name);
    expect(names).toContain('Borg Mission');
    expect(names).not.toContain('Hromi Cluster');
  });

  it('does not exclude missions where borg appears only in an exclusion clause for -affiliation:borg', () => {
    const result = getFiltered(allCards, '-a:borg');
    const names = result.map((c) => c.name);
    expect(names).not.toContain('Borg Mission');
    expect(names).toContain('Hromi Cluster');
    expect(names).toContain('Establish Relations');
  });
});

describe('useFilterData — open "any affiliation" missions', () => {
  const borgMission = makeCard({ name: 'Borg Mission', type: 'mission', affiliation: '[bor]' });
  const fedMission = makeCard({ name: 'Establish Relations', type: 'mission', affiliation: '[fed]' });
  const anyExceptBorgMission = makeCard({
    name: 'Hromi Cluster',
    type: 'mission',
    affiliation: 'any affiliation (except [bor]) may attempt this mission.',
  });
  const anyOpenMission = makeCard({
    name: 'Open Mission',
    type: 'mission',
    affiliation: 'any affiliation may attempt this mission.',
  });

  const allCards = [borgMission, fedMission, anyExceptBorgMission, anyOpenMission];

  it('returns "any affiliation (except borg)" mission when filtering for federation', () => {
    const result = getFiltered(allCards, 'affiliation:federation');
    const names = result.map((c) => c.name);
    expect(names).toContain('Hromi Cluster');
  });

  it('returns "any affiliation (except borg)" mission when filtering for bajoran', () => {
    const result = getFiltered(allCards, 'affiliation:bajoran');
    const names = result.map((c) => c.name);
    expect(names).toContain('Hromi Cluster');
  });

  it('does not return "any affiliation (except borg)" mission when filtering for borg', () => {
    const result = getFiltered(allCards, 'affiliation:borg');
    const names = result.map((c) => c.name);
    expect(names).not.toContain('Hromi Cluster');
  });

  it('returns fully open "any affiliation" mission for any affiliation filter', () => {
    const result1 = getFiltered(allCards, 'affiliation:federation');
    expect(result1.map((c) => c.name)).toContain('Open Mission');

    const result2 = getFiltered(allCards, 'affiliation:borg');
    expect(result2.map((c) => c.name)).toContain('Open Mission');

    const result3 = getFiltered(allCards, 'affiliation:klingon');
    expect(result3.map((c) => c.name)).toContain('Open Mission');
  });

  it('does not return regular affiliation missions that do not match', () => {
    const result = getFiltered(allCards, 'affiliation:federation');
    const names = result.map((c) => c.name);
    expect(names).not.toContain('Borg Mission');
  });
});

describe('useFilterData — reportsto filter', () => {
  const bajorPersonnel = makeCard({ name: 'Kira Nerys', affiliation: 'bajoran', icons: '', keywords: '' });
  const ds9Personnel = makeCard({ name: 'Benjamin Sisko', affiliation: 'bajoran', icons: '[cmd][ds9]', keywords: '' });
  const fedPersonnel = makeCard({ name: 'Robin Lefler', affiliation: 'federation', icons: '[cmd][tng]', keywords: '' });
  const nonAligned = makeCard({ name: 'Guinan', affiliation: 'non-aligned', icons: '', keywords: '' });
  const equipment = makeCard({ name: 'Phaser', type: 'equipment', affiliation: '', icons: '', keywords: '' });
  const borgPersonnel = makeCard({ name: 'Locutus', affiliation: 'borg', icons: '[cmd]', keywords: '' });
  const klingonPersonnel = makeCard({ name: 'Worf', affiliation: 'klingon', icons: '[cmd]', keywords: '' });
  const maquis = makeCard({ name: 'Chakotay', affiliation: 'federation', icons: '[cmd][maq]', keywords: '' });

  const allCards = [bajorPersonnel, ds9Personnel, fedPersonnel, nonAligned, equipment, borgPersonnel, klingonPersonnel, maquis];

  it('reportsto:"bajor gift of the prophets" returns bajoran personnel, NA, and equipment', () => {
    const result = getFiltered(allCards, 'reportsto:"bajor gift of the prophets"');
    const names = result.map((c) => c.name);
    expect(names).toContain('Kira Nerys');
    expect(names).toContain('Benjamin Sisko');
    expect(names).toContain('Guinan');
    expect(names).toContain('Phaser');
    expect(names).not.toContain('Robin Lefler');
    expect(names).not.toContain('Locutus');
    expect(names).not.toContain('Worf');
  });

  it('reportsto:"mouth of the wormhole deep space 9" returns cards with [ds9] icon, NA, and equipment', () => {
    const result = getFiltered(allCards, 'reportsto:"mouth of the wormhole deep space 9"');
    const names = result.map((c) => c.name);
    expect(names).toContain('Benjamin Sisko');
    expect(names).toContain('Guinan');
    expect(names).toContain('Phaser');
    expect(names).not.toContain('Kira Nerys'); // no [ds9] icon
    expect(names).not.toContain('Robin Lefler'); // [tng] not [ds9]
  });

  it('reportsto:"unicomplex root of the hive mind" returns borg and equipment but NOT non-aligned', () => {
    const result = getFiltered(allCards, 'reportsto:"unicomplex root of the hive mind"');
    const names = result.map((c) => c.name);
    expect(names).toContain('Locutus');
    expect(names).toContain('Phaser');
    expect(names).not.toContain('Guinan');
  });

  it('reportsto:"athos iv maquis base" returns cards with [maq] icon', () => {
    const result = getFiltered(allCards, 'reportsto:"athos iv maquis base"');
    const names = result.map((c) => c.name);
    expect(names).toContain('Chakotay');
    expect(names).not.toContain('Robin Lefler');
  });

  it('rt: abbreviation works the same as reportsto:', () => {
    const full = getFiltered(allCards, 'reportsto:"bajor gift of the prophets"');
    const abbrev = getFiltered(allCards, 'rt:"bajor gift of the prophets"');
    expect(abbrev.map((c) => c.name)).toEqual(full.map((c) => c.name));
  });

  it('unknown HQ name returns no cards', () => {
    const result = getFiltered(allCards, 'reportsto:"unknown planet hq"');
    expect(result).toHaveLength(0);
  });

  it('-reportsto:"bajor gift of the prophets" excludes bajoran, NA, and equipment', () => {
    const result = getFiltered(allCards, '-reportsto:"bajor gift of the prophets"');
    const names = result.map((c) => c.name);
    expect(names).not.toContain('Kira Nerys');
    expect(names).not.toContain('Guinan');
    expect(names).not.toContain('Phaser');
    expect(names).toContain('Locutus');
    expect(names).toContain('Worf');
  });
});

describe('useFilterData — reportsto:"orias iii hidden base"', () => {
  const carIntelPersonnel = makeCard({
    name: 'Enabran Tain',
    affiliation: 'cardassian',
    type: 'personnel',
    skills: 'anthropology intelligence treachery',
    icons: '',
    keywords: '',
    class: '',
  });
  const romIntelPersonnel = makeCard({
    name: 'Mendak',
    affiliation: 'romulan',
    type: 'personnel',
    skills: 'intelligence leadership officer',
    icons: '',
    keywords: '',
    class: '',
  });
  const carNonIntelPersonnel = makeCard({
    name: 'Gul Dukat',
    affiliation: 'cardassian',
    type: 'personnel',
    skills: 'diplomacy leadership officer',
    icons: '',
    keywords: '',
    class: '',
  });
  const romNonIntelPersonnel = makeCard({
    name: 'Cretak',
    affiliation: 'romulan',
    type: 'personnel',
    skills: 'anthropology diplomacy law',
    icons: '',
    keywords: '',
    class: '',
  });
  const dderidexShip = makeCard({
    name: 'Haakona',
    affiliation: 'romulan',
    type: 'ship',
    skills: '',
    icons: '',
    keywords: '',
    class: "d'deridex class",
  });
  const keldonShip = makeCard({
    name: 'Keldon',
    affiliation: 'cardassian',
    type: 'ship',
    skills: '',
    icons: '',
    keywords: '',
    class: 'keldon class',
  });
  const otherShip = makeCard({
    name: 'Galor',
    affiliation: 'cardassian',
    type: 'ship',
    skills: '',
    icons: '',
    keywords: '',
    class: 'galor class',
  });
  const equipment = makeCard({ name: 'Phaser', type: 'equipment', affiliation: '', icons: '', keywords: '', class: '' });
  const nonAligned = makeCard({
    name: 'Guinan',
    affiliation: 'non-aligned',
    type: 'personnel',
    skills: 'anthropology',
    icons: '',
    keywords: '',
    class: '',
  });

  const allCards = [
    carIntelPersonnel,
    romIntelPersonnel,
    carNonIntelPersonnel,
    romNonIntelPersonnel,
    dderidexShip,
    keldonShip,
    otherShip,
    equipment,
    nonAligned,
  ];

  it('includes Cardassian Intelligence personnel', () => {
    const result = getFiltered(allCards, 'reportsto:"orias iii hidden base"');
    expect(result.map((c) => c.name)).toContain('Enabran Tain');
  });

  it('includes Romulan Intelligence personnel', () => {
    const result = getFiltered(allCards, 'reportsto:"orias iii hidden base"');
    expect(result.map((c) => c.name)).toContain('Mendak');
  });

  it("includes D'deridex-class ships", () => {
    const result = getFiltered(allCards, 'reportsto:"orias iii hidden base"');
    expect(result.map((c) => c.name)).toContain('Haakona');
  });

  it('includes Keldon-class ships', () => {
    const result = getFiltered(allCards, 'reportsto:"orias iii hidden base"');
    expect(result.map((c) => c.name)).toContain('Keldon');
  });

  it('includes equipment', () => {
    const result = getFiltered(allCards, 'reportsto:"orias iii hidden base"');
    expect(result.map((c) => c.name)).toContain('Phaser');
  });

  it('excludes Cardassian personnel without Intelligence', () => {
    const result = getFiltered(allCards, 'reportsto:"orias iii hidden base"');
    expect(result.map((c) => c.name)).not.toContain('Gul Dukat');
  });

  it('excludes Romulan personnel without Intelligence', () => {
    const result = getFiltered(allCards, 'reportsto:"orias iii hidden base"');
    expect(result.map((c) => c.name)).not.toContain('Cretak');
  });

  it("excludes ships that are not D'deridex-class or Keldon-class", () => {
    const result = getFiltered(allCards, 'reportsto:"orias iii hidden base"');
    expect(result.map((c) => c.name)).not.toContain('Galor');
  });

  it('excludes non-aligned personnel', () => {
    const result = getFiltered(allCards, 'reportsto:"orias iii hidden base"');
    expect(result.map((c) => c.name)).not.toContain('Guinan');
  });
});

describe('useFilterData — affiliation match sorting order', () => {
  const fedPersonnel = makeCard({ name: 'Robin Lefler', affiliation: 'federation' });
  const fedMission = makeCard({ name: 'Establish Relations', type: 'mission', affiliation: '[fed]' });
  const bajFedMission = makeCard({ name: 'Rescue Captives', type: 'mission', affiliation: '[baj][fed][kli]' });
  const anyOpenMission = makeCard({
    name: 'Open Mission',
    type: 'mission',
    affiliation: 'any affiliation may attempt this mission.',
  });
  const anyExceptBorgMission = makeCard({
    name: 'Hromi Cluster',
    type: 'mission',
    affiliation: 'any affiliation (except [bor]) may attempt this mission.',
  });

  it('places exact affiliation matches before "any affiliation" missions', () => {
    const allCards = [anyOpenMission, fedMission, anyExceptBorgMission, fedPersonnel];
    const result = getFiltered(allCards, 'affiliation:federation');
    const names = result.map((c) => c.name);
    const openIdx = names.indexOf('Open Mission');
    const hromiIdx = names.indexOf('Hromi Cluster');
    const fedMissionIdx = names.indexOf('Establish Relations');
    const fedPersonnelIdx = names.indexOf('Robin Lefler');
    expect(fedMissionIdx).toBeLessThan(openIdx);
    expect(fedPersonnelIdx).toBeLessThan(openIdx);
    expect(fedMissionIdx).toBeLessThan(hromiIdx);
    expect(fedPersonnelIdx).toBeLessThan(hromiIdx);
  });

  it('sorts personnel before missions within exact-match group', () => {
    const allCards = [anyOpenMission, fedMission, bajFedMission, fedPersonnel];
    const result = getFiltered(allCards, 'affiliation:federation');
    const names = result.map((c) => c.name);
    const fedPersonnelIdx = names.indexOf('Robin Lefler');
    const fedMissionIdx = names.indexOf('Establish Relations');
    const bajFedMissionIdx = names.indexOf('Rescue Captives');
    expect(fedPersonnelIdx).toBeLessThan(fedMissionIdx);
    expect(fedPersonnelIdx).toBeLessThan(bajFedMissionIdx);
    // Relative order within missions is preserved
    expect(fedMissionIdx).toBeLessThan(bajFedMissionIdx);
  });

  it('preserves relative order within "any affiliation" group', () => {
    const allCards = [anyOpenMission, fedMission, anyExceptBorgMission];
    const result = getFiltered(allCards, 'affiliation:federation');
    const names = result.map((c) => c.name);
    expect(names.indexOf('Open Mission')).toBeLessThan(names.indexOf('Hromi Cluster'));
  });

  it('does not sort when there is no affiliation filter', () => {
    const allCards = [anyOpenMission, fedMission];
    const result = getFiltered(allCards, 'type:mission');
    // Both cards should still appear, just not reordered by affiliation logic
    expect(result.map((c) => c.name)).toContain('Open Mission');
    expect(result.map((c) => c.name)).toContain('Establish Relations');
  });
});

describe('useFilterData — reportsto:"bajor terok nor" non-unique personnel', () => {
  const auBajPersonnel = makeCard({ name: 'AU Bajoran', affiliation: 'bajoran', icons: '[au]', unique: 'y', keywords: '' });
  const auCarPersonnel = makeCard({ name: 'AU Cardassian', affiliation: 'cardassian', icons: '[au]', unique: 'y', keywords: '' });
  const nonUniqueCarPersonnel = makeCard({
    name: 'Non-Unique Cardassian',
    affiliation: 'cardassian',
    icons: '',
    unique: 'n',
    keywords: '',
  });
  const uniqueCarPersonnel = makeCard({ name: 'Unique Cardassian', affiliation: 'cardassian', icons: '', unique: 'y', keywords: '' });
  const nonUniqueKliPersonnel = makeCard({ name: 'Non-Unique Klingon', affiliation: 'klingon', icons: '', unique: 'n', keywords: '' });
  const uniqueKliPersonnel = makeCard({ name: 'Unique Klingon', affiliation: 'klingon', icons: '', unique: 'y', keywords: '' });
  const nonUniqueKliAU = makeCard({ name: 'Non-Unique Klingon AU', affiliation: 'klingon', icons: '[au]', unique: 'n', keywords: '' });
  const equipment = makeCard({ name: 'Equipment', type: 'equipment', affiliation: '', icons: '', unique: 'n', keywords: '' });

  const allCards = [
    auBajPersonnel,
    auCarPersonnel,
    nonUniqueCarPersonnel,
    uniqueCarPersonnel,
    nonUniqueKliPersonnel,
    uniqueKliPersonnel,
    nonUniqueKliAU,
    equipment,
  ];

  it('includes [AU] Bajoran personnel', () => {
    const result = getFiltered(allCards, 'reportsto:"bajor terok nor"');
    expect(result.map((c) => c.name)).toContain('AU Bajoran');
  });

  it('includes [AU] Cardassian personnel', () => {
    const result = getFiltered(allCards, 'reportsto:"bajor terok nor"');
    expect(result.map((c) => c.name)).toContain('AU Cardassian');
  });

  it('includes non-unique Cardassian personnel without [AU] icon', () => {
    const result = getFiltered(allCards, 'reportsto:"bajor terok nor"');
    expect(result.map((c) => c.name)).toContain('Non-Unique Cardassian');
  });

  it('excludes unique Cardassian personnel without [AU] icon', () => {
    const result = getFiltered(allCards, 'reportsto:"bajor terok nor"');
    expect(result.map((c) => c.name)).not.toContain('Unique Cardassian');
  });

  it('includes non-unique Klingon personnel without [AU] icon', () => {
    const result = getFiltered(allCards, 'reportsto:"bajor terok nor"');
    expect(result.map((c) => c.name)).toContain('Non-Unique Klingon');
  });

  it('excludes unique Klingon personnel without [AU] icon', () => {
    const result = getFiltered(allCards, 'reportsto:"bajor terok nor"');
    expect(result.map((c) => c.name)).not.toContain('Unique Klingon');
  });

  it('includes non-unique Klingon personnel who also have [AU] icon', () => {
    const result = getFiltered(allCards, 'reportsto:"bajor terok nor"');
    expect(result.map((c) => c.name)).toContain('Non-Unique Klingon AU');
  });

  it('includes equipment', () => {
    const result = getFiltered(allCards, 'reportsto:"bajor terok nor"');
    expect(result.map((c) => c.name)).toContain('Equipment');
  });
});

describe('useFilterData — reportsto filter with apostrophes in HQ names', () => {
  const starfleetPersonnel = makeCard({ name: 'Archer', affiliation: 'starfleet', icons: '', keywords: '' });
  const foundersPersonnel = makeCard({ name: 'Odo', affiliation: 'dominion', icons: '', keywords: '' });
  const klingonPersonnel = makeCard({ name: 'Martok', affiliation: 'klingon', icons: '', keywords: '' });
  const nonAligned = makeCard({ name: 'Guinan', affiliation: 'non-aligned', icons: '', keywords: '' });
  const equipment = makeCard({ name: 'Phaser', type: 'equipment', affiliation: '', icons: '', keywords: '' });

  const allCards = [starfleetPersonnel, foundersPersonnel, klingonPersonnel, nonAligned, equipment];

  it('reportsto:"earth humanity\'s home" returns starfleet, NA, and equipment', () => {
    const result = getFiltered(allCards, 'reportsto:"earth humanity\'s home"');
    const names = result.map((c) => c.name);
    expect(names).toContain('Archer');
    expect(names).toContain('Guinan');
    expect(names).toContain('Phaser');
    expect(names).not.toContain('Martok');
    expect(names).not.toContain('Odo');
  });

  it('reportsto:"founders\' homeworld contingent refuge" returns dominion and equipment but not NA', () => {
    const result = getFiltered(allCards, 'reportsto:"founders\' homeworld contingent refuge"');
    const names = result.map((c) => c.name);
    expect(names).toContain('Odo');
    expect(names).toContain('Phaser');
    expect(names).not.toContain('Guinan');
    expect(names).not.toContain('Martok');
  });

  it('reportsto:"founders\' homeworld home of the great link" returns dominion, NA, and equipment', () => {
    const result = getFiltered(allCards, 'reportsto:"founders\' homeworld home of the great link"');
    const names = result.map((c) => c.name);
    expect(names).toContain('Odo');
    expect(names).toContain('Guinan');
    expect(names).toContain('Phaser');
    expect(names).not.toContain('Martok');
  });

  it('reportsto:"qo\'nos heart of the empire" returns klingon, NA, and equipment', () => {
    const result = getFiltered(allCards, 'reportsto:"qo\'nos heart of the empire"');
    const names = result.map((c) => c.name);
    expect(names).toContain('Martok');
    expect(names).toContain('Guinan');
    expect(names).toContain('Phaser');
    expect(names).not.toContain('Archer');
    expect(names).not.toContain('Odo');
  });
});

describe("useFilterData — reportsto no-HQ filter (Caretaker's Array Voyager)", () => {
  const voyPersonnel = makeCard({ name: 'Chakotay', affiliation: 'federation', icons: '[cmd][voy]', keywords: '', skills: '' });
  // A ship is played at a headquarters (Playing Specific Kinds of Cards, p. 9): with none, only a ship whose own text
  // plays it "at {Caretaker's Array}" (#2107).
  const voyShip = makeCard({
    name: 'U.S.S. Voyager Home Away From Home',
    affiliation: 'federation',
    type: 'ship',
    icons: '[voy]',
    keywords: '',
    skills: '',
    gametext: "while you do not command a headquarters mission, you may play this ship at {caretaker's array}.",
  });
  const otherVoyShip = makeCard({
    name: 'Invented Flyer',
    affiliation: 'federation',
    type: 'ship',
    icons: '[voy]',
    keywords: '',
    skills: '',
  });
  // A ship whose own text plays it beside the granting card, as Delta Flyer prints it: the deck that holds the value
  // holds U.S.S. Voyager, so the ship is played at its mission.
  const besideVoyShip = makeCard({
    name: 'Invented Shuttle',
    affiliation: 'federation',
    type: 'ship',
    icons: '[voy]',
    keywords: '',
    skills: '',
    gametext: 'while you do not command a headquarters mission, you may play this ship at the same mission as your {u.s.s. voyager}.',
  });
  const naPersonnel = makeCard({ name: 'Guinan', affiliation: 'non-aligned', icons: '', keywords: '', skills: '' });
  const naShip = makeCard({ name: 'NA Ship', affiliation: 'non-aligned', type: 'ship', icons: '', keywords: '', skills: '' });
  const equipment = makeCard({ name: 'Phaser', type: 'equipment', affiliation: '', icons: '', keywords: '' });
  const fedPersonnel = makeCard({ name: 'Robin Lefler', affiliation: 'federation', icons: '[cmd][tng]', keywords: '', skills: '' });

  const allCards = [voyPersonnel, voyShip, otherVoyShip, besideVoyShip, naPersonnel, naShip, equipment, fedPersonnel];

  it('returns [Voy] personnel', () => {
    const result = getFiltered(allCards, 'reportsto:"caretaker\'s array voyager"');
    expect(result.map((c) => c.name)).toContain('Chakotay');
  });

  it("returns a ship whose own text plays it at Caretaker's Array", () => {
    const result = getFiltered(allCards, 'reportsto:"caretaker\'s array voyager"');
    expect(result.map((c) => c.name)).toContain('U.S.S. Voyager Home Away From Home');
  });

  it('returns a ship whose own text plays it at the same mission as U.S.S. Voyager', () => {
    const result = getFiltered(allCards, 'reportsto:"caretaker\'s array voyager"');
    expect(result.map((c) => c.name)).toContain('Invented Shuttle');
  });

  it('excludes other [Voy] ships', () => {
    const result = getFiltered(allCards, 'reportsto:"caretaker\'s array voyager"');
    expect(result.map((c) => c.name)).not.toContain('Invented Flyer');
  });

  it('returns [NA] personnel', () => {
    const result = getFiltered(allCards, 'reportsto:"caretaker\'s array voyager"');
    expect(result.map((c) => c.name)).toContain('Guinan');
  });

  it('excludes [NA] ships', () => {
    const result = getFiltered(allCards, 'reportsto:"caretaker\'s array voyager"');
    expect(result.map((c) => c.name)).not.toContain('NA Ship');
  });

  it('returns equipment', () => {
    const result = getFiltered(allCards, 'reportsto:"caretaker\'s array voyager"');
    expect(result.map((c) => c.name)).toContain('Phaser');
  });

  it('excludes non-[Voy] non-NA personnel', () => {
    const result = getFiltered(allCards, 'reportsto:"caretaker\'s array voyager"');
    expect(result.map((c) => c.name)).not.toContain('Robin Lefler');
  });
});

describe("useFilterData — reportsto no-HQ filter (Caretaker's Array Equinox)", () => {
  const voyTreacheryPersonnel = makeCard({
    name: 'Seska',
    affiliation: 'federation',
    icons: '[cmd][voy]',
    keywords: '',
    skills: 'treachery',
  });
  const voyNonTreacheryPersonnel = makeCard({
    name: 'Chakotay',
    affiliation: 'federation',
    icons: '[cmd][voy]',
    keywords: '',
    skills: 'diplomacy',
  });
  const naPersonnel = makeCard({ name: 'Guinan', affiliation: 'non-aligned', icons: '', keywords: '', skills: '' });
  const naShip = makeCard({ name: 'NA Ship', affiliation: 'non-aligned', type: 'ship', icons: '', keywords: '', skills: '' });
  const equipment = makeCard({ name: 'Phaser', type: 'equipment', affiliation: '', icons: '', keywords: '' });
  const fedPersonnel = makeCard({ name: 'Robin Lefler', affiliation: 'federation', icons: '[cmd][tng]', keywords: '', skills: '' });

  const allCards = [voyTreacheryPersonnel, voyNonTreacheryPersonnel, naPersonnel, naShip, equipment, fedPersonnel];

  it('returns [Voy] Treachery personnel', () => {
    const result = getFiltered(allCards, 'reportsto:"caretaker\'s array equinox"');
    expect(result.map((c) => c.name)).toContain('Seska');
  });

  it('excludes [Voy] personnel without Treachery', () => {
    const result = getFiltered(allCards, 'reportsto:"caretaker\'s array equinox"');
    expect(result.map((c) => c.name)).not.toContain('Chakotay');
  });

  it('returns [NA] personnel', () => {
    const result = getFiltered(allCards, 'reportsto:"caretaker\'s array equinox"');
    expect(result.map((c) => c.name)).toContain('Guinan');
  });

  it('excludes [NA] ships', () => {
    const result = getFiltered(allCards, 'reportsto:"caretaker\'s array equinox"');
    expect(result.map((c) => c.name)).not.toContain('NA Ship');
  });

  it('returns equipment', () => {
    const result = getFiltered(allCards, 'reportsto:"caretaker\'s array equinox"');
    expect(result.map((c) => c.name)).toContain('Phaser');
  });

  it('excludes non-[Voy] non-NA personnel', () => {
    const result = getFiltered(allCards, 'reportsto:"caretaker\'s array equinox"');
    expect(result.map((c) => c.name)).not.toContain('Robin Lefler');
  });
});

describe('useFilterData — reportsto no-HQ filter (Prevent Historical Disruption Relativity)', () => {
  const futFedPersonnel = makeCard({ name: 'Braxton', affiliation: 'federation', icons: '[cmd][fut]', keywords: '', skills: '' });
  const futNonFedPersonnel = makeCard({ name: 'Future Klingon', affiliation: 'klingon', icons: '[fut]', keywords: '', skills: '' });
  const fedNonFutPersonnel = makeCard({ name: 'Picard', affiliation: 'federation', icons: '[cmd][tng]', keywords: '', skills: '' });
  const temporalShip = makeCard({
    name: 'USS Relativity',
    affiliation: 'federation',
    type: 'ship',
    icons: '[voy][fut]',
    keywords: 'temporal',
    skills: '',
  });
  const nonTemporalShip = makeCard({
    name: 'USS Enterprise',
    affiliation: 'federation',
    type: 'ship',
    icons: '[tng]',
    keywords: '',
    skills: '',
  });
  const equipment = makeCard({ name: 'Phaser', type: 'equipment', affiliation: '', icons: '', keywords: '' });

  const allCards = [futFedPersonnel, futNonFedPersonnel, fedNonFutPersonnel, temporalShip, nonTemporalShip, equipment];

  it('returns [Fut][Fed] personnel', () => {
    const result = getFiltered(allCards, 'reportsto:"prevent historical disruption relativity"');
    expect(result.map((c) => c.name)).toContain('Braxton');
  });

  it('excludes [Fut] non-Federation personnel', () => {
    const result = getFiltered(allCards, 'reportsto:"prevent historical disruption relativity"');
    expect(result.map((c) => c.name)).not.toContain('Future Klingon');
  });

  it('excludes Federation personnel without [Fut] icon', () => {
    const result = getFiltered(allCards, 'reportsto:"prevent historical disruption relativity"');
    expect(result.map((c) => c.name)).not.toContain('Picard');
  });

  it('returns Temporal ships', () => {
    const result = getFiltered(allCards, 'reportsto:"prevent historical disruption relativity"');
    expect(result.map((c) => c.name)).toContain('USS Relativity');
  });

  it('excludes non-Temporal ships', () => {
    const result = getFiltered(allCards, 'reportsto:"prevent historical disruption relativity"');
    expect(result.map((c) => c.name)).not.toContain('USS Enterprise');
  });

  it('returns equipment', () => {
    const result = getFiltered(allCards, 'reportsto:"prevent historical disruption relativity"');
    expect(result.map((c) => c.name)).toContain('Phaser');
  });
});

describe('useFilterData — reportsto no-HQ filter (Ceti Alpha V Khan)', () => {
  const naGePersonnel = makeCard({
    name: 'Khan',
    affiliation: 'non-aligned',
    icons: '[cmd]',
    keywords: 'genetically enhanced',
    skills: '',
  });
  const naPersonnel = makeCard({ name: 'Guinan', affiliation: 'non-aligned', icons: '', keywords: '', skills: '' });
  const equipment = makeCard({ name: 'Phaser', type: 'equipment', affiliation: '', icons: '', keywords: '' });
  const fedPersonnel = makeCard({
    name: 'Picard',
    affiliation: 'federation',
    icons: '[cmd][tng]',
    keywords: 'genetically enhanced',
    skills: '',
  });

  const allCards = [naGePersonnel, naPersonnel, equipment, fedPersonnel];

  it('returns [NA] Genetically Enhanced personnel', () => {
    const result = getFiltered(allCards, 'reportsto:"ceti alpha v khan"');
    expect(result.map((c) => c.name)).toContain('Khan');
  });

  it('excludes [NA] personnel without Genetically Enhanced keyword', () => {
    const result = getFiltered(allCards, 'reportsto:"ceti alpha v khan"');
    expect(result.map((c) => c.name)).not.toContain('Guinan');
  });

  it('excludes non-NA Genetically Enhanced personnel', () => {
    const result = getFiltered(allCards, 'reportsto:"ceti alpha v khan"');
    expect(result.map((c) => c.name)).not.toContain('Picard');
  });

  it('returns equipment', () => {
    const result = getFiltered(allCards, 'reportsto:"ceti alpha v khan"');
    expect(result.map((c) => c.name)).toContain('Phaser');
  });
});

describe('useFilterData — reportsto sort order', () => {
  const tngPersonnel = makeCard({ name: 'TNG Personnel', type: 'personnel', affiliation: 'federation', icons: '[tng]', keywords: '' });
  const naPersonnel = makeCard({ name: 'NA Personnel', type: 'personnel', affiliation: 'non-aligned', icons: '', keywords: '' });
  const tngShip = makeCard({ name: 'TNG Ship', type: 'ship', affiliation: 'federation', icons: '[tng]', keywords: '' });
  const naShip = makeCard({ name: 'NA Ship', type: 'ship', affiliation: 'non-aligned', icons: '', keywords: '' });
  const equipment = makeCard({ name: 'Equipment', type: 'equipment', affiliation: '', icons: '', keywords: '' });

  // All match 'earth cradle of the federation': [tng] or [e] icon, or NA, or equipment
  const allCards = [equipment, naShip, tngShip, naPersonnel, tngPersonnel];

  it('sorts reportsto results: non-NA personnel first, then NA personnel, then non-NA ships, then NA ships, then equipment', () => {
    const result = getFiltered(allCards, 'reportsto:"earth cradle of the federation"');
    const names = result.map((c) => c.name);
    const tngPersonnelIdx = names.indexOf('TNG Personnel');
    const naPersonnelIdx = names.indexOf('NA Personnel');
    const tngShipIdx = names.indexOf('TNG Ship');
    const naShipIdx = names.indexOf('NA Ship');
    const equipmentIdx = names.indexOf('Equipment');
    expect(tngPersonnelIdx).toBeLessThan(naPersonnelIdx);
    expect(naPersonnelIdx).toBeLessThan(tngShipIdx);
    expect(tngShipIdx).toBeLessThan(naShipIdx);
    expect(naShipIdx).toBeLessThan(equipmentIdx);
  });

  it('preserves relative order within each group', () => {
    const tngPersonnel2 = makeCard({ name: 'TNG Personnel 2', type: 'personnel', affiliation: 'federation', icons: '[tng]', keywords: '' });
    const cards = [tngPersonnel2, equipment, tngPersonnel];
    const result = getFiltered(cards, 'reportsto:"earth cradle of the federation"');
    const names = result.map((c) => c.name);
    // Both TNG personnel should appear before equipment
    expect(names.indexOf('TNG Personnel 2')).toBeLessThan(names.indexOf('Equipment'));
    expect(names.indexOf('TNG Personnel')).toBeLessThan(names.indexOf('Equipment'));
    // Relative order within group preserved
    expect(names.indexOf('TNG Personnel 2')).toBeLessThan(names.indexOf('TNG Personnel'));
  });

  it('does not apply reportsto sort when no reportsto filter is present', () => {
    // Input order should be preserved (no sort applied)
    const cards = [equipment, naShip, tngPersonnel];
    const result = getFiltered(cards, 'type:personnel');
    // Only tngPersonnel matches, so just verify no error
    expect(result.map((c) => c.name)).toContain('TNG Personnel');
    expect(result.map((c) => c.name)).not.toContain('Equipment');
  });
});

describe('useFilterData — playable:currentDeck (reportsto superset)', () => {
  const tngPersonnel = makeCard({ name: 'TNG Personnel', type: 'personnel', affiliation: 'federation', icons: '[tng]', keywords: '' });
  const naPersonnel = makeCard({ name: 'NA Personnel', type: 'personnel', affiliation: 'non-aligned', icons: '', keywords: '' });
  const klingonPersonnel = makeCard({ name: 'Worf', type: 'personnel', affiliation: 'klingon', icons: '[cmd]', keywords: '' });
  const equipment = makeCard({ name: 'Phaser', type: 'equipment', affiliation: '', icons: '', keywords: '' });

  const allCards = [tngPersonnel, naPersonnel, klingonPersonnel, equipment];

  const hqMission = { name: 'earth cradle of the federation', pile: 'mission', missiontype: 'h', type: 'mission' };
  const deckRows = [hqMission];

  it('matches the same cards as reportsto:"<hq>" for a deck that qualifies for that HQ', () => {
    const reportsToResult = getFiltered(allCards, 'reportsto:"earth cradle of the federation"');
    const playableResult = getFiltered(allCards, 'playable:currentDeck', deckRows);
    expect(playableResult.map((c) => c.name).sort()).toEqual(reportsToResult.map((c) => c.name).sort());
    expect(playableResult.map((c) => c.name)).toContain('TNG Personnel');
    expect(playableResult.map((c) => c.name)).toContain('NA Personnel');
    expect(playableResult.map((c) => c.name)).toContain('Phaser');
    expect(playableResult.map((c) => c.name)).not.toContain('Worf');
  });

  it('matches nothing when deckRows is omitted (no-op on the home page)', () => {
    const result = getFiltered(allCards, 'playable:currentDeck');
    expect(result).toHaveLength(0);
  });

  it('matches nothing when the deck has no qualifying HQ/no-HQ scenario', () => {
    const result = getFiltered(allCards, 'playable:currentDeck', []);
    expect(result).toHaveLength(0);
  });
});

// The filtered rows are a memoised value, not state that an effect fills (#1309).
describe('useFilterData — derived from its inputs', () => {
  const picard = makeCard({ name: 'picard' });
  const ro = makeCard({ name: 'ensign ro' });

  it('returns the rows of a new search query on the rerender that brings it', () => {
    const { result, rerender } = renderHook(({ q }) => useFilterData(false, [picard, ro], columns, q), {
      initialProps: { q: 'name:picard' },
    });
    expect(result.current.map((c) => c.name)).toEqual(['picard']);
    rerender({ q: 'name:ro' });
    expect(result.current.map((c) => c.name)).toEqual(['ensign ro']);
  });

  it('reports a result once, and not again on a rerender with equal inputs', () => {
    const posthog = jest.requireMock('posthog-js').default;
    posthog.capture.mockClear();
    const data = [picard, ro];
    const { rerender } = renderHook(({ q }) => useFilterData(false, data, columns, q), {
      initialProps: { q: 'name:picard' },
    });
    expect(posthog.capture).toHaveBeenCalledTimes(1);
    expect(posthog.capture).toHaveBeenCalledWith('deckBuilder.setFiltered', { q: 'name:picard' });
    rerender({ q: 'name:picard' });
    expect(posthog.capture).toHaveBeenCalledTimes(1);
  });
});
