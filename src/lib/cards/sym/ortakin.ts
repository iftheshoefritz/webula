import { defineCard } from '../model';
import { drawPerMission } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { firstTurn } from '../../triggers/titles/turnStart';
import { commands } from '../../tableView';

export default defineCard('Ortakin', [
  triggered(
    { turn: 'start' },
    triggerRow(
      "At the start of your first turn, if you command {Qo'noS}, you may discard this card from hand to draw a card for each non-headquarters mission you command that requires Treachery.",
      'hand',
      { kind: 'turnStarted', where: firstTurn },
      [drawPerMission({ nonHeadquarters: true, requires: 'treachery' })],
      {
        may: true,
        useCost: [{ kind: 'discard', of: { kind: 'thisCard' } }],
        condition: commands({ of: 'missions', titled: "Qo'noS" }, "{Qo'noS}"),
      },
    ),
  ),
]);
