import { commands } from '../../tableView';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';
import { removeDilemmaFromGame } from '../../effectSteps';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { costAction } from '../costAbilities';
import { withRows, ownWhen } from '../../costModels/rows';
import { preventAboutTo, presentWithEquipment, stoppableFacingDilemma } from '../../triggers/titles/aboutTo';

export default defineCard('Borg Nanoprobes', [
  // "Order - Destroy this equipment to choose a dilemma with no cards on it in your core or on your mission and remove
  // it from the game." (#2013) "Your mission" is any mission of the player's, not only the one where the equipment
  // stands: the Glossary defines "this mission" by location (p. 19), and the text says "your".
  ordered({
    text: 'Destroy this equipment to choose a dilemma with no cards on it in your core or on your mission and remove it from the game.',
    cost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
    steps: [removeDilemmaFromGame()],
  }),
  // "When you play this equipment, if you command a Borg personnel, it is cost -2." The table checks it.
  costAction(
    'When you play this equipment, if you command a Borg personnel, it is cost -2.',
    withRows({ title: 'Borg Nanoprobes', family: 'ownCost' }, ownWhen(commands(commandedPersonnel({ species: 'borg' }), 'a Borg'), 2)),
  ),
  // A prevent of the table (#2458), offered on a dilemma's pending take of command (Space Seed's) of a personnel
  // present with this equipment (`presentWithEquipment`), for one of them (`preventsOne`): "a personnel … that
  // personnel". Its use destroys it and stops that personnel, who stays where he is, commanded by the player: "When
  // your card is stopped, you do not "lose command" of that card." (Glossary › stopped, p. 19) The stop is part of the
  // cost, so it rides on `instead: 'stop'`, the path that stops exactly the prevented personnel, and `insteadIsCost`
  // logs it among the costs. A personnel who cannot be stopped cannot pay it: "If you meet all the requirements and pay
  // all the costs for taking an action, you may take that action" (Glossary › actions › Effects, p. 15). The bot
  // takes command of the others of the action; a second Nanoprobes present may prevent one more.
  preventAboutTo(
    'When you are about to lose command of a personnel present, you may destroy this equipment and stop that personnel to prevent that.',
    'table',
    ['takeCommand'],
    (event, { view, source }) => event.cards.some((c) => presentWithEquipment(view, source, c.id) && stoppableFacingDilemma(view, c.id)),
    [{ kind: 'destroy', of: { kind: 'thisCard' } }],
    { preventsOne: true, instead: 'stop', insteadIsCost: true },
  ),
]);
