import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Jonathan Archer Damaged Captain', [
  // (#2981) "When a card is to be chosen by random selection, shuffle together all eligible cards …" (Glossary ›
  // selections, p. 19): offered while he faces a dilemma that requires no skill (`facedDilemma.requiresSkill`, read as a
  // "does not require a skill" event reads it) at a mission whose regions hold Delphic Expanse, before the dilemma's
  // first action as Shrouded in Light's (7. Execute Orders › Facing Dilemmas, p. 11). One use leaves him and each
  // unstopped [SF] personnel of his group (`each`, [SF] an affiliation, #2739) out of the random selections of the faced
  // dilemma's own text until that dilemma ends (`excludeChosen`). Not modelled: a random selection outside a dilemma's
  // own text.
  usedInAttempt({
    text: 'While this personnel in facing a dilemma that does not require a skill at a Region: Delphic Expanse mission, you may exclude him and each of your [SF] personnel present from random selections.',
    label: 'Exclude from random selections',
    window: 'facingDilemma',
    facedDilemma: { requiresSkill: false },
    mission: { where: (m) => m.regions.includes('delphic expanse') },
    who: [{ types: ['personnel'], affiliations: ['starfleet'] }],
    steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', each: { card: true } }],
  }),
]);
