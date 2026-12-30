import { defineCard } from '../model';
import { thisMissionComplete } from '../../tableView';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

export default defineCard('Jupiter Test Experimental Engine', [
  // (#2839, 20a of #2779) A mission row at the start of each of the player's turns ("1. Start of Turn", Turn Sequence,
  // p. 8), with the condition at its use, as Tellarite Cargo Lane's at the end of the turn. "The opponent on your
  // left's dilemma pile" is the table's, the bot's (#2361), as A British Tar's is. The top card goes face up beneath
  // the mission of this card title, with no pick; a placed dilemma is overcome ("A dilemma being placed beneath a
  // mission for any reason is being overcome", Glossary › dilemmas, p. 17). An empty pile places none. Not a "may",
  // so the trigger is mandatory.
  triggered(
    { turn: 'start' },
    triggerRow(
      "At the start of each of your turns, if this mission is complete, place the top card of the opponent on your left's dilemma pile beneath this mission.",
      'mission',
      { kind: 'turnStarted' },
      [{ kind: 'place', of: { kind: 'dilemmaPileTop', count: 1 }, to: { kind: 'beneathMission', title: 'Jupiter' } }],
      { condition: thisMissionComplete() },
    ),
  ),
]);
