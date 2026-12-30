import { missionAbility, ABOUT_TO_DRAW_DILEMMAS } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Argratha Rehabilitate Convict', [
  // (#2907) Rulebook v4, Glossary › attempting missions, p. 16: "2. Draw Dilemmas a. "When . . . about to draw
  // dilemmas" triggers process. b. Your opponent draws a number of cards from the top of his or her dilemma pile equal to
  // the number of personnel you have remaining in the attempt". The search replaces the draw of 2.b, as many dilemmas
  // as it would have drawn. On the solo table the player draws for nobody: in a bot game the bot draws for the
  // player's attempt, and the player is on its right, so the bot searches its pile when the player began the attempt
  // with fewer than six personnel (`Attempt.personnel`). The player's half, a search for the bot's attempt, is not
  // reachable (#2242). In a solo game the player draws the dilemmas by hand and may search the pile anyway.
  missionAbility(
    'Argratha',
    'When a player is about to draw dilemmas, if the player on their right began that mission attempt with fewer than six personnel, they may search their dilemma pile to choose those dilemmas instead, then shuffle and replace their dilemma pile.',
    ABOUT_TO_DRAW_DILEMMAS,
    { trigger: 'drawDilemmas', draw: { kind: 'chooseFromPile', fewerThan: 6 } },
  ),
]);
