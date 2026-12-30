import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { examineReplace } from '../../effectSteps';
import { inOneGroup } from '../../triggers/titles/aboutTo';
import { personnel } from '../../tableView';
import { hasTrait } from '../../modifiers/builders';
import { defineCard } from '../model';
import { equipmentFacingGain } from '../modifierAbilities';

export default defineCard("Data's Emotion Chip", [
  // (#2972) Each Android of its away team or crew, while he faces a dilemma: "Android" is the species. Not "your": the
  // solo table holds only the player's.
  equipmentFacingGain('While facing a dilemma, each Android present is Integrity +2 and Cunning -1.', {
    attrs: { integrity: 2, cunning: -1 },
    who: { traits: ['android'] },
  }),
  // (#2784, part 5c of #2764) A response to the stop by a dilemma, not a prevent: the stop stands, as Shran In
  // Archer's Debt's. "Present" after the stop: the Android was in the equipment's away team or crew when the stop
  // came (Other Important Rules › Present, p. 13), so it is read with the stopped personnel (`inOneGroup`). Optional.
  triggered(
    { when: 'stopped' },
    triggerRow(
      'When your Android present is stopped by a dilemma, you may examine the top three cards of your deck and replace them in any order.',
      'table',
      {
        kind: 'stopped',
        byDilemma: true,
        where: (event, { view, source }) =>
          event.cards.some((c) => {
            const p = personnel(view, { unstopped: false }).find((q) => q.id === c.id);
            return !!p && hasTrait(p, 'android') && inOneGroup(view, source?.id, p.id);
          }),
      },
      [examineReplace(3, 'topOrdered')],
      { may: true },
    ),
  ),
]);
