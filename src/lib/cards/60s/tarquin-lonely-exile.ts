import { ONCE_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Tarquin Lonely Exile', [
  // An order of Tarquin himself (#3274). "Reveal" of a personnel in play is the pick: a personnel in play is face up
  // already, so there is nothing to show. The pick offers each personnel the player commands, stopped ones too, in the
  // crew of a ship the player commands at a space mission; Tarquin too, when he is there, since the text does not
  // exclude him. He gains the picked personnel's printed skills, each at its level, as Torture's Intelligence personnel
  // do: "When a personnel gains all skills from another personnel, all levels of those skills are gained" (Glossary ›
  // skills, p. 18–19). A `modify` with no `until` lasts until the end of the turn. With no candidate he gains none.
  ordered(
    {
      text: "Reveal one of your personnel aboard your ship at a space mission. This personnel gains all the revealed personnel's skills until the end of the turn. You may do this only once each turn.",
      cost: [],
      limit: ONCE_EACH_TURN,
      steps: [
        {
          kind: 'modify',
          of: { kind: 'thisCard' },
          changes: {},
          gainsSkillsOf: {
            source: { kind: 'commandedPersonnel', aboardShipAtSpaceMission: true },
            text: 'one of your personnel aboard your ship at a space mission',
          },
          text: "this personnel gains all the revealed personnel's skills until the end of the turn",
        },
      ],
    },
    "Order - Reveal one of your personnel aboard your ship at a space mission. This personnel gains all the revealed personnel's skills until the end of the turn. You may do this only once each turn.",
  ),
]);
