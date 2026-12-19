import { headquartersAdmits } from '../../lib/playPlaces/headquarters';
import { atThisMissionCardsOf, classifySentence } from '../../lib/playPlaces/parse';

// Issue #2106: the headquarters' play rules in the mission definitions, read by `headquarters.ts`. The cards are
// invented, lowercased as the page reads them.

const card = (fields: Record<string, string>) => ({
  name: 'invented',
  type: 'personnel',
  unique: 'y',
  affiliation: '',
  icons: '',
  keywords: '',
  species: '',
  skills: '',
  class: '',
  gametext: '',
  ...fields,
});

describe('the parse of a headquarters rule', () => {
  it('reads "[X] cards" as any card, a bare kind of card as any card, and drops a cost', () => {
    expect(atThisMissionCardsOf('You may play [Car] Dissidents, [NA] Dissidents at cost +1, and equipment at this mission.')).toEqual([
      { icons: ['[car]'], qualifier: 'dissidents', type: 'any' },
      { icons: ['[na]'], qualifier: 'dissidents', type: 'any' },
      { icons: [], qualifier: null, type: 'equipment' },
    ]);
    expect(atThisMissionCardsOf('You may play Holograms, equipment, and [NA] ships at this mission.')[0]).toEqual({
      icons: [],
      qualifier: 'holograms',
      type: 'any',
    });
  });

  it('throws on a clause that is no rule, so a definition cannot quote one', () => {
    expect(() => atThisMissionCardsOf('You may play this personnel aboard your [Rom] ship.')).toThrow();
  });

  it("reads Kira's two headquarters, the second with the first's preposition", () => {
    expect(classifySentence('you may play this personnel at [hq]{bajor} or [hq]{cardassia prime}')).toEqual({
      kind: 'place',
      clause: {
        kind: 'own',
        conditions: [],
        places: [
          { kind: 'atMission', title: 'bajor', icons: ['[hq]'] },
          { kind: 'atMission', title: 'cardassia prime', icons: ['[hq]'] },
        ],
      },
    });
  });
});

describe('headquartersAdmits', () => {
  it('reads an affiliation token from the affiliation, an icon from the icons', () => {
    expect(headquartersAdmits(card({ affiliation: 'klingon' }), "qo'nos heart of the empire")).toBe(true);
    expect(headquartersAdmits(card({ type: 'event', affiliation: 'non-aligned' }), "qo'nos heart of the empire")).toBe(true);
    expect(headquartersAdmits(card({ affiliation: 'romulan' }), "qo'nos heart of the empire")).toBe(false);
    expect(headquartersAdmits(card({ affiliation: 'romulan', icons: '[ds9]' }), 'mouth of the wormhole deep space 9')).toBe(true);
    expect(headquartersAdmits(card({ type: 'equipment' }), 'unicomplex root of the hive mind')).toBe(true);
  });

  it('plays no mission, whatever its affiliation field prints', () => {
    expect(headquartersAdmits(card({ type: 'mission', affiliation: 'klingon headquarters' }), "qo'nos heart of the empire")).toBe(false);
    expect(headquartersAdmits(card({ type: 'mission', affiliation: '[kli][na]' }), "qo'nos heart of the empire")).toBe(false);
  });

  it('reads a Hologram from the species, and a class with a hyphen', () => {
    expect(headquartersAdmits(card({ species: 'hologram' }), 'grid 296 holographic training facility')).toBe(true);
    expect(headquartersAdmits(card({ type: 'ship', class: "d'deridex class" }), 'orias iii hidden base')).toBe(true);
    expect(headquartersAdmits(card({ type: 'ship', class: 'galor class' }), 'orias iii hidden base')).toBe(false);
  });

  it("reads Bajor Terok Nor's [AU] for a non-unique [Car] or [Kli] personnel only", () => {
    expect(headquartersAdmits(card({ unique: 'n', affiliation: 'cardassian' }), 'bajor terok nor')).toBe(true);
    expect(headquartersAdmits(card({ unique: 'y', affiliation: 'cardassian' }), 'bajor terok nor')).toBe(false);
    expect(headquartersAdmits(card({ unique: 'y', affiliation: 'cardassian', icons: '[au]' }), 'bajor terok nor')).toBe(true);
    expect(headquartersAdmits(card({ unique: 'n', affiliation: 'romulan' }), 'bajor terok nor')).toBe(false);
  });

  it("reads a card's own headquarters, at every headquarters of that title", () => {
    const yelsar = card({ gametext: 'you may play this personnel at your [hq] {mouth of the wormhole}.' });
    expect(headquartersAdmits(yelsar, 'mouth of the wormhole deep space 9')).toBe(true);
    expect(headquartersAdmits(yelsar, 'mouth of the wormhole terok nor')).toBe(true);
    expect(headquartersAdmits(yelsar, 'bajor gift of the prophets')).toBe(false);
  });
});
