import { presentWithEquipment } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

export default defineCard('Orb of Time', [
  // (#2839, 20a of #2779) A row of the equipment (`table`, in an away team or a crew) at the reveal of a dilemma in a
  // bot attempt, the dilemma the attempting personnel then face ("2. Execute Orders" › "Facing Dilemmas", p. 11). "Your
  // personnel present" is one of the personnel facing it (`facing`) present with the equipment (Other Important Rules ›
  // Present, p. 13). The dilemma's printed cost and whether it requires a skill are the attempt's revealed facts
  // (`revealed`, `requiresSkill`: its bot model, or the bold runs of its text, #2827), a bot attempt's only, so a game
  // by hand never qualifies. The cost destroys the equipment; "this mission" is the attempted mission, where the
  // equipment is present. "The opponent on your left's dilemma pile" is the table's, the bot's (#2361). A placed
  // dilemma is overcome (Glossary › dilemmas, p. 17); an empty pile places none.
  triggered(
    { when: 'dilemma.revealed' },
    triggerRow(
      "When your personnel present is facing a dilemma with a cost of 3 or more that does not require a skill, you may destroy this equipment to place the top card of the opponent on your left's dilemma pile beneath this mission.",
      'table',
      {
        kind: 'dilemmaRevealed',
        where: (event, { view, source }) => {
          const facts = event.revealed?.find((d) => d.id === event.dilemma.id);
          return (
            !!facts && facts.cost >= 3 && !facts.requiresSkill && (event.facing ?? []).some((c) => presentWithEquipment(view, source, c.id))
          );
        },
      },
      [
        {
          kind: 'place',
          of: { kind: 'dilemmaPileTop', count: 1 },
          to: { kind: 'beneathMission', atText: 'this mission', attempted: true },
        },
      ],
      { may: true, useCost: [{ kind: 'destroy', of: { kind: 'thisCard' } }] },
    ),
  ),
]);
