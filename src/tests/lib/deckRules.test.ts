import { abilityOfClause } from '../../lib/modelCoverage';
import { cardDefinitionOf } from '../../lib/cards';
import { DECK_RULE_ROWS } from '../../lib/deckRules';

// "You cannot command another headquarters mission" (#3098): the deck rule of each card that prints it.
describe('the deck rules of the card definitions', () => {
  const RULES: [string, string][] = [
    ['Unicomplex Root of the Hive Mind', 'You cannot command another Headquarters mission.'],
    ['Vidiia Locus of Infection', 'You cannot command another headquarters mission or {Terrasphere 8}.'],
    ['Romulus Patient Stronghold', 'You cannot command another headquarters mission.'],
    ['Bajor Terok Nor', 'You cannot command another headquarters mission.'],
    ['Luna Orpheus Mining Facility', 'You cannot command another headquarters mission.'],
    ['Cardassia Prime Subjugated Planet', 'You cannot command another headquarters mission.'],
    ['Cardassia Prime Bastion of Resistance', 'You cannot command another headquarters mission.'],
  ];

  it.each(RULES)('%s models its clause', (title, clause) => {
    const definition = cardDefinitionOf(title)!;
    expect(abilityOfClause(definition, clause)?.model).toMatchObject({ concern: 'deck', row: { title, noOtherHeadquarters: true } });
  });

  it('names Terrasphere 8 for Vidiia only', () => {
    expect(DECK_RULE_ROWS.filter((r) => r.nor.length)).toEqual([
      expect.objectContaining({ title: 'Vidiia Locus of Infection', nor: ['Terrasphere 8'] }),
    ]);
  });
});
