import { defineCard } from '../model';
import { mustCommand, iconChange } from '../modifierAbilities';
import { cardTitleOf } from '../../cardTitle';
import { personnel } from '../../tableView';
import { costAction } from '../costAbilities';
import { withRows, own, onLimit } from '../../costModels/rows';

export default defineCard('Unimatrix Zero', [
  mustCommand('event', 3, '[Bor]'),
  // "When you play this event, for each unique Borg personnel you command, this event is cost -1. Plays in
  // your core. You may spend an additional counter each turn." −1 per unique Borg commanded, each name once,
  // and +1 to the limit while a copy is in the core.
  costAction(
    'When you play this event, for each unique Borg personnel you command, this event is cost -1. Plays in your core. You may spend an additional counter each turn.',
    withRows(
      { title: 'Unimatrix Zero', family: 'limit' },
      own(({ play, source }) => {
        // Each unique Borg personnel you command, each name once.
        const borg = personnel(source, { unstopped: true, species: 'borg', where: (p) => !!p.unique });
        const n = new Set(borg.map((p) => cardTitleOf(p.name))).size;
        return n > 0 ? { cost: play.printed - n, reason: `you command ${n} unique Borg` } : null;
      }),
      onLimit('core', { grant: () => ({ amount: 1, reason: 'in your core' }) }),
    ),
  ),
  // While it is in the core (#2570); a second copy changes nothing more.
  iconChange('Each unique personnel you command gains [AU].', { who: { unique: true }, gain: ['[au]'] }),
]);
