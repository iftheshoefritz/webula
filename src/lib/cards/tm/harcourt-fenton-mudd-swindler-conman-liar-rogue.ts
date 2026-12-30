import { commands } from '../../tableView';
import { defineCard } from '../model';
import { immuneToDilemmas } from '../modifierAbilities';
import { playDownload, tableCondition } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Harcourt Fenton Mudd Swindler, Conman, Liar, Rogue', [
  // "When you play this personnel, if you command three Androids, you may download a ship." (#2785)
  whenPlayed('When you play this personnel, if you command three Androids, you may download a ship.', {
    ...playDownload('a ship', { types: ['ship'] }),
    condition: tableCondition(
      commands({ of: 'personnel', unstopped: true, species: 'android' }, 'Androids', { min: 3, text: 'you command three Androids' }),
    ),
  }),
  // (#2824)
  immuneToDilemmas('While this personnel is present with an Android, he cannot be stopped by dilemmas that cost 2 or less.', {
    stop: true,
    when: { maxCost: 2, present: [{ anyOf: [{ traits: ['android'] }], count: 1 }] },
  }),
]);
