import { defineCard } from '../model';
import { download, shuffle } from '../../effectSteps';
import { unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { hasAffiliation, hasWord } from '../../modifiers/words';
import { personnel } from '../../tableView';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

export default defineCard('Greer', [
  // (#2961, part 8c-2 of #2767) An optional response of the table to a dilemma's pending removal of himself from the
  // game (`self`, while he is unstopped: Glossary › stopped, p. 20), not a prevent: the removal then happens, as
  // Lorian's. "Present with three non-Human [SF] personnel": three other unstopped personnel of the [SF] affiliation
  // (#2739), not of the species Human, in his away team or crew (`presentWithSource`, Other Important Rules › Present,
  // p. 13). A removal by a card's own action gives no `aboutTo` event, so the row does not hear it.
  triggered(
    { when: 'dilemma.action' },
    triggerRow(
      'When this personnel is about to be removed from the game, if he is present with three non-Human [SF] personnel, you may download an interrupt.',
      'table',
      {
        kind: 'aboutTo',
        self: true,
        where: (event, { view, source }) =>
          event.op === 'remove' &&
          !!unstoppedPersonnel(view, source?.id) &&
          personnel(view, { unstopped: true }).filter(
            (p) =>
              p.id !== source?.id &&
              presentWithSource(view, source, p.id) &&
              hasAffiliation(p, 'starfleet') &&
              !hasWord(p.row?.species, 'human'),
          ).length >= 3,
      },
      [download(1, 'an interrupt', [{ types: ['interrupt'] }]), shuffle()],
      { may: true },
    ),
  ),
]);
