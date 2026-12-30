import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

export default defineCard('Arridor "Great Sage"', [
  // (#2949) Step 1.b of the attempt, "When you begin a mission attempt" (Glossary › attempting missions, p. 16): offered
  // while he is among the attempting personnel. The reveal leaves the card on top of the deck: "If you are not told
  // where to place the card afterward, return it to where it came from." (Glossary › reveal, p. 19). When it is a
  // personnel, he gains its printed skills, each at its level, until the end of the attempt (`Attempt.timed`); a gained
  // skill he has already is one more level ("Important Game Terms" › Skills, p. 9).
  triggered(
    { when: 'attempt.begins' },
    triggerRow(
      "When you begin a mission attempt involving this personnel, you may reveal the top card of your deck. If it is a personnel, make this personnel gain all of the revealed personnel's skills until the end of that mission attempt.",
      'table',
      { kind: 'attemptStarted', where: (event, { source }) => !!source && event.personnel.includes(source.id) },
      [
        { kind: 'reveal', of: { kind: 'drawDeckTop', count: 1 } },
        {
          kind: 'modify',
          of: { kind: 'thisCard' },
          changes: {},
          gainsSkillsOfPicked: [{ types: ['personnel'] }],
          until: 'attempt',
          text: "make this personnel gain all of the revealed personnel's skills until the end of that mission attempt",
        },
      ],
      { may: true },
    ),
  ),
]);
