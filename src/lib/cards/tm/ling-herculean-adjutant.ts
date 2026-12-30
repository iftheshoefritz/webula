import { downloadTakes, type DownloadTest } from '../../effectSteps';
import { rowAt } from '../../modifiers/builders';
import { commandsCardTitled } from '../../tableView';
import { preventAboutTo, stoppableFacingDilemma, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';
import { modifier } from '../modifierAbilities';

// Ling Herculean Adjutant's "your [NA] Genetically Enhanced personnel".
const NA_GENETICALLY_ENHANCED: DownloadTest[] = [
  { types: ['personnel'], affiliations: ['non-aligned'], keywords: ['genetically enhanced'] },
];

// "While you command {To Rule in Hell}" (Ling Herculean Adjutant, #2824), an event.
const TO_RULE_IN_HELL = commandsCardTitled('to rule in hell');

export default defineCard('Ling Herculean Adjutant', [
  modifier(
    'While you command {To Rule in Hell}, this personnel cannot be killed by dilemmas.',
    { while: TO_RULE_IN_HELL },
    rowAt('self', 'self', { byDilemmas: { kill: true } }, { condition: TO_RULE_IN_HELL }),
  ),
  // A prevent of the table (#2851), offered on a dilemma's pending kill or capture (the `brig` op, Other Important
  // Rules › Brig and Captives, p. 13) of an unstopped [NA] Genetically Enhanced personnel present with her
  // (`presentWithSource`), not her own, for that one personnel (`preventsOne`). The cost stops her; while she cannot be
  // stopped, it cannot be paid (Glossary › actions › Effects, p. 15).
  preventAboutTo(
    'When your [NA] Genetically Enhanced personnel present is about to be captured or killed, you may stop this personnel to prevent that.',
    'table',
    ['kill', 'brig'],
    (event, { view, source }) =>
      stoppableFacingDilemma(view, source?.id) &&
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return (
          !!p && p.id !== source?.id && downloadTakes({ test: NA_GENETICALLY_ENHANCED }, p.row) && presentWithSource(view, source, p.id)
        );
      }),
    [{ kind: 'stop', of: { kind: 'thisCard' } }],
    { preventsOne: true },
  ),
]);
