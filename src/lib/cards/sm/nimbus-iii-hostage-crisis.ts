import { defineCard } from '../model';
import { thisMissionComplete } from '../../tableView';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard('Nimbus III Hostage Crisis', [
  // (#2839, 20a of #2779) A mission row at the start of the turn ("1. Start of Turn", Turn Sequence, p. 8), with the
  // condition at its use. Only the player's turns exist on this table: the bot takes no turn, so the bot's half ("each
  // player's turn", its opponent's pile, the player's) is out of scope (#1758). "Their opponent's dilemma pile" is the
  // table's, the bot's (#2361), as Ja'chuq's is. "Choose one of their missions": any, headquarters and completed
  // included. A placed dilemma is overcome (Glossary › dilemmas, p. 17); an empty pile places none. Not a "may", so
  // the trigger is mandatory.
  triggered(
    { turn: 'start' },
    triggerRow(
      "At the start of each player's turn, if this mission is complete, that player chooses one of their missions and places the top card of their opponent's dilemma pile beneath that mission.",
      'mission',
      { kind: 'turnStarted' },
      [{ kind: 'place', of: { kind: 'dilemmaPileTop', count: 1 }, to: { kind: 'beneathMission', atText: 'one of your missions' } }],
      { condition: thisMissionComplete() },
    ),
  ),
]);
