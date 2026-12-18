import { chooseOrElse, killRandom, whoHas } from '../families';
import { S, dilemmaList } from '../define';

// The titles of Premiere (set 1) that no pile of the other files of `titles/` holds (#2077).

const { models, dilemma } = dilemmaList();

// "Choose a personnel who has Leadership or Officer to be stopped. If you cannot, randomly select a personnel to be
// killed." The rulebook's own example of "if you cannot" ("2. Execute Orders" › "Facing Dilemmas", p. 12): a stop
// that a response prevents takes the kill too (`chooseOrElse`). Leadership and Officer are bold, its requirements, so a
// change of them reaches the filter (`whoHas`, #2414).
dilemma('Command Decisions', S, 1, 'choose-or-else', chooseOrElse(whoHas('Leadership or Officer'), killRandom(1)));

export const PREMIERE_MODELS = models;
