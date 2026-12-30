import { defineCard } from '../model';
import { titled } from '../../playModels/rows';
import { download, shuffle } from '../../effectSteps';
import { commands } from '../../tableView';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { firstTurn } from '../../triggers/titles/turnStart';

export default defineCard('Boreth Place of Questions', [
  // Qo'noS is a headquarters mission, so "command" reads the missions; `commandsCardTitled` reads the cards in play.
  triggered(
    { turn: 'start' },
    triggerRow(
      "At the start of your first turn, if you command {Qo'noS}, you may download {Kahless}.",
      'mission',
      { kind: 'turnStarted', where: firstTurn },
      [download(1, '{Kahless}', [titled('Kahless')]), shuffle()],
      { may: true, condition: commands({ of: 'missions', titled: "Qo'noS" }, "{Qo'noS}") },
    ),
  ),
]);
