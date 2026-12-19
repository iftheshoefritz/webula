import { filterCards } from '../../lib/filterCards';

// Minimal card fixture helpers
const makeCard = (name: string, type: string, extra: Record<string, string> = {}): Record<string, any> => ({
  name,
  type,
  affiliation: '',
  skills: '',
  keywords: '',
  gametext: '',
  lore: '',
  species: '',
  cost: '',
  span: '',
  points: '',
  integrity: '',
  cunning: '',
  strength: '',
  reportsto: '',
  icons: '',
  unique: 'y',
  ...extra,
});

const COLUMNS = ['name', 'type'];

// Card data is normalized to lowercase by useDataFetching (matches real app behaviour)
const CARDS = [
  makeCard('ezri dax', 'personnel'),
  makeCard('benjamin sisko', 'personnel'),
  makeCard('badlands', 'mission'),
  makeCard('dilemma card', 'dilemma'),
];

describe('filterCards free-text with field filters', () => {
  it('filters by free text when combined with exclusion field filters', () => {
    // Reproduces the bug: typing "Ezri" after clicking + for draw pile
    // produces the query "-type:mission -type:dilemma Ezri"
    const result = filterCards(CARDS, COLUMNS, '-type:mission -type:dilemma Ezri');
    expect(result.map((c) => c.name)).toEqual(['ezri dax']);
  });

  it('applies exclusion filters alongside free text', () => {
    const result = filterCards(CARDS, COLUMNS, '-type:mission -type:dilemma Benjamin');
    expect(result.map((c) => c.name)).toEqual(['benjamin sisko']);
  });

  it('returns empty when free text matches nothing after exclusion', () => {
    const result = filterCards(CARDS, COLUMNS, '-type:mission Picard');
    expect(result).toHaveLength(0);
  });

  it('returns all non-excluded cards when free text is absent', () => {
    const result = filterCards(CARDS, COLUMNS, '-type:mission -type:dilemma');
    expect(result.map((c) => c.name)).toEqual(['ezri dax', 'benjamin sisko']);
  });
});

describe('filterCards reportsto:"grid 296 holographic training facility"', () => {
  const hologramPersonnel = makeCard('the doctor', 'personnel', { species: 'hologram', keywords: '' });
  const nonHologramPersonnel = makeCard('worf', 'personnel', { species: 'klingon', keywords: '' });
  const naShip = makeCard('na shuttle', 'ship', { affiliation: 'non-aligned', species: '' });
  const fedShip = makeCard('fed ship', 'ship', { affiliation: 'federation', species: '' });
  const equipment = makeCard('phaser', 'equipment', { species: '' });

  const GRID296_CARDS = [hologramPersonnel, nonHologramPersonnel, naShip, fedShip, equipment];

  it('returns hologram personnel when filtering by grid 296', () => {
    const result = filterCards(GRID296_CARDS, COLUMNS, 'reportsto:"grid 296 holographic training facility"');
    expect(result.map((c) => c.name)).toContain('the doctor');
  });

  it('excludes non-hologram personnel when filtering by grid 296', () => {
    const result = filterCards(GRID296_CARDS, COLUMNS, 'reportsto:"grid 296 holographic training facility"');
    expect(result.map((c) => c.name)).not.toContain('worf');
  });

  it('returns [NA] ships when filtering by grid 296', () => {
    const result = filterCards(GRID296_CARDS, COLUMNS, 'reportsto:"grid 296 holographic training facility"');
    expect(result.map((c) => c.name)).toContain('na shuttle');
  });

  it('excludes non-NA ships when filtering by grid 296', () => {
    const result = filterCards(GRID296_CARDS, COLUMNS, 'reportsto:"grid 296 holographic training facility"');
    expect(result.map((c) => c.name)).not.toContain('fed ship');
  });

  it('returns equipment when filtering by grid 296', () => {
    const result = filterCards(GRID296_CARDS, COLUMNS, 'reportsto:"grid 296 holographic training facility"');
    expect(result.map((c) => c.name)).toContain('phaser');
  });
});

describe('filterCards reportsto per-card HQ-location override', () => {
  // Odo, Bajoran Representative's own gametext grants play at any "Mouth of
  // the Wormhole" HQ, but his own affiliation/icons ([TN]) only satisfy the
  // existing predicate for the Terok Nor variant, not the DS9 variant.
  // The places are read from the game text (#2106).
  const odoBajoranRep = makeCard('odo bajoran representative', 'personnel', {
    affiliation: 'bajoran',
    icons: '[cmd][tn]',
    gametext:
      'you may play this personnel at your [hq] {mouth of the wormhole} at cost +5 to do any or all of the following: score 5 points.',
  });
  // Kira Nerys has no own-icon coverage for either Bajor or Cardassia Prime.
  const KIRA_TEXT = 'you may play this personnel at [hq]{bajor} or [hq]{cardassia prime}.';
  const kiraNerys = makeCard('kira nerys starfleet emissary', 'personnel', {
    affiliation: 'federation',
    icons: '[cmd][ds9]',
    gametext: KIRA_TEXT,
  });
  const kiraNerysVP = makeCard('kira nerys starfleet emissary *vp', 'personnel', {
    affiliation: 'federation',
    icons: '[cmd][ds9]',
    gametext: KIRA_TEXT,
  });
  const unrelatedPersonnel = makeCard('worf', 'personnel', { affiliation: 'klingon', icons: '' });

  const CARDS = [odoBajoranRep, kiraNerys, kiraNerysVP, unrelatedPersonnel];

  it('includes a card via its own granted location even without icon coverage', () => {
    const result = filterCards(CARDS, COLUMNS, 'reportsto:"mouth of the wormhole deep space 9"');
    expect(result.map((c) => c.name)).toContain('odo bajoran representative');
  });

  it('still includes a card at HQs already covered by its icons', () => {
    const result = filterCards(CARDS, COLUMNS, 'reportsto:"mouth of the wormhole terok nor"');
    expect(result.map((c) => c.name)).toContain('odo bajoran representative');
  });

  it('matches every HQ name starting with a granted location', () => {
    const bajorResult = filterCards(CARDS, COLUMNS, 'reportsto:"bajor terok nor"');
    expect(bajorResult.map((c) => c.name)).toContain('kira nerys starfleet emissary');

    const cardassiaResult = filterCards(CARDS, COLUMNS, 'reportsto:"cardassia prime bastion of resistance"');
    expect(cardassiaResult.map((c) => c.name)).toContain('kira nerys starfleet emissary');
  });

  it('applies the override to *VP versions, which share the game text', () => {
    const result = filterCards(CARDS, COLUMNS, 'reportsto:"bajor terok nor"');
    expect(result.map((c) => c.name)).toContain('kira nerys starfleet emissary *vp');
  });

  it('excludes cards with no granted location and no icon coverage', () => {
    const result = filterCards(CARDS, COLUMNS, 'reportsto:"bajor terok nor"');
    expect(result.map((c) => c.name)).not.toContain('worf');
  });

  it('excludes the card when negated even though its own gametext grants access', () => {
    const result = filterCards(CARDS, COLUMNS, '-reportsto:"mouth of the wormhole deep space 9"');
    expect(result.map((c) => c.name)).not.toContain('odo bajoran representative');
  });
});

describe('filterCards quadrant filter', () => {
  const alphaMission = makeCard('bajor', 'mission', { quadrant: 'a' });
  const deltaMission = makeCard('borg space', 'mission', { quadrant: 'd' });
  const gammaMission = makeCard('dominion world', 'mission', { quadrant: 'g' });

  const QUADRANT_CARDS = [alphaMission, deltaMission, gammaMission];
  const QUADRANT_COLUMNS = ['name', 'type', 'quadrant'];

  it('filters by alpha quadrant using single-letter code', () => {
    const result = filterCards(QUADRANT_CARDS, QUADRANT_COLUMNS, 'quadrant:a');
    expect(result.map((c) => c.name)).toEqual(['bajor']);
  });

  it('filters by delta quadrant using single-letter code', () => {
    const result = filterCards(QUADRANT_CARDS, QUADRANT_COLUMNS, 'quadrant:d');
    expect(result.map((c) => c.name)).toEqual(['borg space']);
  });

  it('does not match full quadrant name against single-letter code', () => {
    // Prior to the fix, "alpha" would not match "a" in the card data
    const result = filterCards(QUADRANT_CARDS, QUADRANT_COLUMNS, 'quadrant:alpha');
    expect(result).toHaveLength(0);
  });
});

describe('filterCards skills exact match', () => {
  const exobiologyPersonnel = makeCard('exo person', 'personnel', { skills: 'exobiology intelligence' });
  const biologyPersonnel = makeCard('bio person', 'personnel', { skills: 'biology leadership' });
  const leveledBiologyPersonnel = makeCard('leveled bio person', 'personnel', { skills: 'leadership 2 biology' });

  const SKILLS_CARDS = [exobiologyPersonnel, biologyPersonnel, leveledBiologyPersonnel];

  it('excludes cards whose only relevant skill is exobiology when searching biology', () => {
    const result = filterCards(SKILLS_CARDS, COLUMNS, 'skills:biology');
    expect(result.map((c) => c.name)).not.toContain('exo person');
  });

  it('includes cards with an exact biology skill', () => {
    const result = filterCards(SKILLS_CARDS, COLUMNS, 'skills:biology');
    expect(result.map((c) => c.name)).toEqual(expect.arrayContaining(['bio person', 'leveled bio person']));
  });

  it('excludes the biology card and keeps exobiology when negated', () => {
    const result = filterCards(SKILLS_CARDS, COLUMNS, '-skills:biology');
    expect(result.map((c) => c.name)).toEqual(['exo person']);
  });
});

describe('filterCards playable:currentDeck (reportsto superset)', () => {
  const bajorPersonnel = makeCard('kira nerys', 'personnel', { affiliation: 'bajoran' });
  const naPersonnel = makeCard('guinan', 'personnel', { affiliation: 'non-aligned' });
  const klingonPersonnel = makeCard('worf', 'personnel', { affiliation: 'klingon' });
  const equipment = makeCard('phaser', 'equipment');

  const PLAYABLE_CARDS = [bajorPersonnel, naPersonnel, klingonPersonnel, equipment];

  const bajorHqMission = { name: 'bajor gift of the prophets', pile: 'mission', missiontype: 'h', type: 'mission' };
  const deckRows = [bajorHqMission];

  it('matches the same cards as reportsto:"<hq>" for a deck that qualifies for that HQ', () => {
    const reportsToResult = filterCards(PLAYABLE_CARDS, COLUMNS, 'reportsto:"bajor gift of the prophets"');
    const playableResult = filterCards(PLAYABLE_CARDS, COLUMNS, 'playable:currentDeck', deckRows);
    expect(playableResult.map((c) => c.name).sort()).toEqual(reportsToResult.map((c) => c.name).sort());
  });

  it('matches nothing when deckRows is not provided', () => {
    const result = filterCards(PLAYABLE_CARDS, COLUMNS, 'playable:currentDeck');
    expect(result).toHaveLength(0);
  });
});

describe('filterCards playable:currentDeck (icon-gated "aboard your ship" predicates)', () => {
  const spock = makeCard('spock experienced officer', 'personnel', {
    affiliation: 'federation',
    icons: '[cmd][tos][pa]',
    cost: '4',
    gametext: 'you may play this personnel aboard your [tos] ship that has a [tos] personnel who has a cost of 4 or more aboard.',
  });
  const worf = makeCard('worf', 'personnel', { affiliation: 'klingon' });
  const tosShip = makeCard('tos ship', 'ship', { icons: '[tos]' });
  const tosPersonnel = makeCard('tos personnel', 'personnel', { affiliation: 'federation', icons: '[tos]', cost: '4' });

  const ICON_CARDS = [spock, worf];

  it('includes an icon-gated personnel when a qualifying ship and crew are in the deck', () => {
    const result = filterCards(ICON_CARDS, COLUMNS, 'playable:currentDeck', [tosShip, tosPersonnel]);
    expect(result.map((c) => c.name)).toContain('spock experienced officer');
  });

  it('excludes an icon-gated personnel when no qualifying ship is in the deck', () => {
    const result = filterCards(ICON_CARDS, COLUMNS, 'playable:currentDeck', []);
    expect(result.map((c) => c.name)).not.toContain('spock experienced officer');
  });

  it('does not match an unrelated card via the icon-gated predicate', () => {
    const result = filterCards(ICON_CARDS, COLUMNS, 'playable:currentDeck', [tosShip]);
    expect(result.map((c) => c.name)).not.toContain('worf');
  });

  it('includes a non-Borg-[Voy]-gated personnel when a non-Borg [Voy] ship is in the deck', () => {
    const telek = makeCard("telek r'mor anachronistic visitor", 'personnel', {
      affiliation: 'romulan',
      gametext: 'you may play this personnel aboard your non-[bor][voy] ship.',
    });
    const voyagerShip = makeCard('u.s.s. relativity federation timeship', 'ship', {
      affiliation: 'federation',
      icons: '[voy][fut]',
    });
    const result = filterCards([telek], COLUMNS, 'playable:currentDeck', [voyagerShip]);
    expect(result.map((c) => c.name)).toContain("telek r'mor anachronistic visitor");
  });

  it('excludes a non-Borg-[Voy]-gated personnel when the only [Voy] ship is Borg-affiliated', () => {
    const telek = makeCard("telek r'mor anachronistic visitor", 'personnel', {
      affiliation: 'romulan',
      gametext: 'you may play this personnel aboard your non-[bor][voy] ship.',
    });
    const borgVoyagerShip = makeCard('sphere 117 renegade borg sphere', 'ship', {
      affiliation: 'borg',
      icons: '[voy]',
    });
    const result = filterCards([telek], COLUMNS, 'playable:currentDeck', [borgVoyagerShip]);
    expect(result.map((c) => c.name)).not.toContain("telek r'mor anachronistic visitor");
  });
});

describe('filterCards skills exact match against mission skill requirements', () => {
  // Mission skills cells are boolean expressions with adjacent punctuation,
  // e.g. "Transporters, Treachery, Cunning>34, and (Intelligence and Leadership or Law and Officer)"
  const requirementMission = makeCard('mission with requirements', 'mission', {
    skills: 'transporters, treachery, cunning>34, and (intelligence and leadership or law and officer)',
  });
  const otherMission = makeCard('unrelated mission', 'mission', { skills: 'diplomacy, and (security or honor)' });

  const REQUIREMENT_CARDS = [requirementMission, otherMission];

  it('matches a skill token immediately followed by a comma', () => {
    const result = filterCards(REQUIREMENT_CARDS, COLUMNS, 'skills:transporters');
    expect(result.map((c) => c.name)).toEqual(['mission with requirements']);
  });

  it('matches a skill token immediately followed by an attribute comparison and comma', () => {
    const result = filterCards(REQUIREMENT_CARDS, COLUMNS, 'skills:cunning');
    expect(result.map((c) => c.name)).toEqual(['mission with requirements']);
  });

  it('matches a skill token immediately preceded by an open parenthesis', () => {
    const result = filterCards(REQUIREMENT_CARDS, COLUMNS, 'skills:intelligence');
    expect(result.map((c) => c.name)).toEqual(['mission with requirements']);
  });

  it('matches a skill token immediately followed by a closing parenthesis', () => {
    const result = filterCards(REQUIREMENT_CARDS, COLUMNS, 'skills:officer');
    expect(result.map((c) => c.name)).toEqual(['mission with requirements']);
  });

  it('does not match a skill that is not present', () => {
    const result = filterCards(REQUIREMENT_CARDS, COLUMNS, 'skills:biology');
    expect(result).toHaveLength(0);
  });
});

describe('filterCards title: and subtitle: (#1976)', () => {
  // Invented cards: "foo bar" is title "foo", subtitle "bar"; "bar baz" is the title "bar baz".
  const TITLED = [
    makeCard('foo bar', 'personnel', { title: 'foo', subtitle: 'bar' }),
    makeCard('bar baz', 'event', { title: 'bar baz', subtitle: '' }),
  ];
  const names = (query: string) => filterCards(TITLED, COLUMNS, query).map((c) => c.name);

  it('matches the title only with title: and ti:', () => {
    expect(names('title:bar')).toEqual(['bar baz']);
    expect(names('ti:bar')).toEqual(['bar baz']);
  });

  it('matches the subtitle only with subtitle: and sub:', () => {
    expect(names('subtitle:bar')).toEqual(['foo bar']);
    expect(names('sub:bar')).toEqual(['foo bar']);
  });

  it('keeps name: and free text on the whole name', () => {
    expect(names('name:bar')).toEqual(['foo bar', 'bar baz']);
    expect(names('bar')).toEqual(['foo bar', 'bar baz']);
  });

  it('excludes with -title: and -subtitle:', () => {
    expect(names('-title:bar')).toEqual(['foo bar']);
    expect(names('-ti:bar')).toEqual(['foo bar']);
    expect(names('-subtitle:bar')).toEqual(['bar baz']);
    expect(names('-sub:bar')).toEqual(['bar baz']);
  });
});
