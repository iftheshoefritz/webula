import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { hasAffiliation } from '../../modifiers/words';
import { triggerRow } from '../../triggers/model';
import { replacePickRow } from '../../triggers/events/dilemmaRevealed';

// Jack Crusher Beloved Father's swap (#2917): a picked [Fed] personnel present, for himself.
const JACK_CRUSHER_REPLACES = replacePickRow({ replaced: (p) => hasAffiliation(p, 'federation'), replacement: 'thisCard' });

export default defineCard('Jack Crusher Beloved Father', [
  // Taken on the revealed dilemma's own button, before its first action (`replacePickOptionsOf`, #2917): he takes the
  // place of a picked [Fed] personnel of his away team or crew, while he is unpicked and unstopped, and "any effects
  // that were about to happen to the original card are transferred to the replacement" (Glossary › replace, p. 19).
  triggered(
    { when: 'dilemma.revealed' },
    triggerRow(
      'When your [Fed] personnel present is randomly selected by a dilemma, you may replace him or her with this personnel.',
      'table',
      { kind: 'dilemmaRevealed', where: JACK_CRUSHER_REPLACES.where },
      JACK_CRUSHER_REPLACES.steps,
      { may: true },
    ),
  ),
]);
