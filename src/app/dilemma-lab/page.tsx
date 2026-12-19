import type { Metadata } from 'next';
import { readFileSync } from 'fs';
import { join } from 'path';
import { CardData, loadCards } from '../../lib/loadCards';
import { OPPONENT_DILEMMAS, collectorsKey } from '../../lib/dilemmaBot/opponentPile';
import { attemptedMissionOf, personnelGainsOf, personnelLossOf, type AttemptedMission } from '../../lib/dilemmaBot/gains';
import { keywordChangesInForce } from '../../lib/modifiers';
import DilemmaLabClient, { LabDeck, LabMission, LabPersonnel } from '../../components/DilemmaLabClient';

export const metadata: Metadata = { title: 'Dilemma bot lab – Webula' };

interface ChampionshipDeckRow {
  event: string;
  deckName: string;
  player: string;
  file: string;
  authorizedUse: boolean;
}

/** The gains and the skill loss of a personnel's definition (#2111), each only when it has one. */
function gainsAndLossOf(c: CardData): Pick<LabPersonnel, 'gains' | 'loss'> {
  const gains = personnelGainsOf(c);
  const loss = personnelLossOf(c);
  return { ...(gains.length ? { gains } : {}), ...(loss ? { loss } : {}) };
}

/** A page to test the dilemma bot (#1282): set a mission, a crew and N, and see the stack it chooses. */
export default function DilemmaLabPage() {
  const { data } = loadCards();

  // A card can have more than one version with the same name; the lab keeps the first.
  const missionsByName = new Map<string, LabMission>();
  for (const c of data) {
    if (c.type !== 'mission' || c.missiontype === 'h' || missionsByName.has(c.originalName)) continue;
    missionsByName.set(c.originalName, {
      name: c.originalName,
      requirements: String(c.skills),
      ...attemptedMissionOf(c),
      span: Number(c.span) || 0,
      // A Nebula mission, as `pileAttemptOf` reads it (Alternatives to Fighting).
      nebula: /nebula/i.test(String(c.keywords ?? '')) || /nebula/i.test(String(c.name ?? '')),
    });
  }
  const missions = Array.from(missionsByName.values());

  const seen = new Set<string>();
  const personnel: LabPersonnel[] = [];
  for (const c of data) {
    if (c.type !== 'personnel' || seen.has(c.originalName)) continue;
    seen.add(c.originalName);
    personnel.push({
      originalName: c.originalName,
      name: c.name,
      cost: String(c.cost),
      integrity: String(c.integrity),
      cunning: String(c.cunning),
      strength: String(c.strength),
      skills: String(c.skills),
      // The gains and the skill loss of the card's definition, already projected (#2111), so the client reads no
      // definition; each only where there is one, to keep the HTML small.
      ...gainsAndLossOf(c),
      // Any personnel can be a partner of another's gain (#1356), so every one carries its traits.
      ...(c.affiliation ? { affiliation: String(c.affiliation) } : {}),
      ...(c.species ? { species: String(c.species) } : {}),
      ...(c.keywords ? { keywords: String(c.keywords) } : {}),
      ...(c.icons ? { icons: String(c.icons) } : {}),
    });
  }

  const dilemmaCards = Object.fromEntries(
    OPPONENT_DILEMMAS.map((d) => [d.title, data.find((c) => c.collectorsinfo === collectorsKey(d.collectorsInfo))]),
  ) as Record<string, CardData>;

  // The page is public and static, so it lists only the decks whose owners gave permission to show
  // them to every user (#1327). The others' labels and names never reach its HTML.
  const folder = join(process.cwd(), 'championship-decks');
  const index: ChampionshipDeckRow[] = (JSON.parse(readFileSync(join(folder, 'index.json'), 'utf-8')) as ChampionshipDeckRow[]).filter(
    (row) => row.authorizedUse,
  );
  const personnelNames = new Set(personnel.map((p) => p.originalName));
  const missionNames = new Set(missions.map((m) => m.name));
  // Every mission, the headquarters too, for the condition of a keyword change (#1363, #2111).
  const missionByName = new Map<string, AttemptedMission>();
  for (const c of data)
    if (c.type === 'mission' && !missionByName.has(c.originalName)) missionByName.set(c.originalName, attemptedMissionOf(c));
  const decks: LabDeck[] = index.map((row) => {
    const deck: LabDeck = { label: `${row.event}: ${row.deckName} (${row.player})`, personnel: [], missions: [] };
    let section = '';
    const titles: string[] = [];
    const deckMissions: AttemptedMission[] = [];
    for (const line of readFileSync(join(folder, row.file), 'utf-8').split('\n')) {
      if (/^\w+:\s*$/.test(line)) {
        section = line.trim();
        continue;
      }
      const name = /^\d+\t(.+?)\s*$/.exec(line)?.[1];
      if (!name) continue;
      if (section === 'Deck:' && personnelNames.has(name) && !deck.personnel.includes(name)) deck.personnel.push(name);
      if (section === 'Deck:') titles.push(name);
      if (section === 'Missions:') {
        if (missionNames.has(name)) deck.missions.push(name);
        // A mission the card data does not name passes no mission condition.
        deckMissions.push(missionByName.get(name) ?? {});
      }
    }
    const keywordChanges = keywordChangesInForce(titles, deckMissions);
    if (keywordChanges.length) deck.keywordChanges = keywordChanges;
    return deck;
  });

  return <DilemmaLabClient missions={missions} personnel={personnel} decks={decks} dilemmaCards={dilemmaCards} />;
}
