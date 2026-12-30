import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard("Keiko O'Brien Pah-Wraith Hostage", [
  // (#2915) A personnel's ability to another personnel present (#2788): offered while she faces a dilemma, once for
  // each [Fed][DS9] personnel present with her (Other Important Rules › Present, p. 13), with no pick: the three
  // skills come in one use, until the end of that dilemma, "no longer being faced" (Glossary › dilemmas, p. 17).
  usedInAttempt({
    text: 'When this personnel is facing a dilemma, you may discard a card from hand to make a [Fed][DS9] personnel present gain Anthropology, Exobiology, and Treachery until the end of that dilemma. You may do this only once each turn.',
    label: 'Gain Anthropology, Exobiology and Treachery',
    window: 'facingDilemma',
    who: [{ types: ['personnel'], affiliations: ['federation'], icons: ['[ds9]'] }],
    limit: ONCE_EACH_TURN,
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    steps: (['Anthropology', 'Exobiology', 'Treachery'] as const).map((skill) => ({
      kind: 'gain' as const,
      target: 'chosenPersonnel' as const,
      of: { kind: 'namedSkill' as const, skill },
      until: 'dilemma' as const,
    })),
  }),
]);
