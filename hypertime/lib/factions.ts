/**
 * The teams every forum starts with. The seed puts them in a new database, and Skeets reads `room` and
 * `also` to recognise a team's role and channel on Discord. Admins can add, rename and recolour teams
 * afterwards, so everything else reads them from the database. `slug` never changes once a team exists.
 */
type Starter = {
  slug: string;
  name: string;
  motto: string;
  about: string;
  color: string;
  /** What its channel on Discord is called, when that is not the slug. */
  room?: string;
  /** Other names a server may already have given its role or channel. */
  also?: string[];
};

export const FACTIONS: readonly Starter[] = [
  { slug: "justice-league", name: "Justice League", color: "#2c7be5", motto: "Earth's first call.", also: ["jla"], about: "The standing team for anything one hero cannot handle alone. Members answer to each other, keep a rotation on the Watchtower monitors, and argue about procedure more than they admit." },
  { slug: "justice-league-international", name: "Justice League International", color: "#4a90d9", motto: "An embassy in every crisis.", also: ["jli"], about: "The League with a flag outside every office. Embassies in a dozen cities, paperwork in a dozen languages, and a roster nobody else would have picked. They bicker, they get it done, and somebody sends the bill to the right government." },
  { slug: "justice-league-dark", name: "Justice League Dark", color: "#6b3fa0", motto: "For the problems you cannot punch.", also: ["jld"], about: "Magic, demons, cursed objects and people who know better than to touch them. They usually touch them." },
  { slug: "justice-league-task-force", name: "Justice League Task Force", color: "#1f4e79", motto: "Small team, short notice.", also: ["jltf"], about: "Picked for the job in front of them, sent in, and stood down again. The roster changes with every mission because every mission needs different people, and usually only one of them is told why." },
  { slug: "titans", name: "Teen Titans", color: "#e63946", motto: "Nobody's sidekick.", room: "teen-titans", about: "The generation that grew up in the job. Closer to a family than a team, with the arguments to match." },
  { slug: "young-justice", name: "Young Justice", color: "#f4a261", motto: "Supervised. Mostly.", about: "Who the League sends when the League cannot be seen. They were promised training and quiet missions. They got the missions." },
  { slug: "legion-of-superheroes", name: "Legion of Super-Heroes", color: "#7b2cbf", motto: "A thousand years on, still showing up.", about: "Heroes from dozens of worlds in the thirty-first century, brought together by stories about the first ones. One ring each, a clubhouse full of opinions, and a habit of dropping in on the past." },
  { slug: "suicide-squad", name: "Suicide Squad", color: "#212529", motto: "Ten years off, if you live.", also: ["task-force-x"], about: "Convicts from Belle Reve with a bomb where it counts and a handler who means it. The work is deniable, the odds are honest, and nobody has to like each other." },
  { slug: "gotham-knights", name: "Gotham Knights", color: "#c9a227", motto: "Nobody works Gotham alone.", also: ["batfam", "bat-family", "batman-family"], about: "The family Batman says he never meant to have. Robins past and present, more than one Batgirl, a butler with opinions, and whoever followed them home. They work one city, mostly at night, and every one of them was told to go to bed." },
  { slug: "birds-of-prey", name: "Birds of Prey", color: "#9d4edd", motto: "Somebody is always on comms.", about: "It started with two people and a radio, and grew by word of mouth. They take the cases Gotham gives up on, look after their own, and leave before anybody can say thank you." },
  { slug: "wildstorm", name: "WildStorm", color: "#495057", motto: "Finer worlds do not build themselves.", about: "Black budgets, old alien wars, and people who were made rather than born. WildC.A.T.s, Stormwatch, the Authority, and everybody who walked out of a laboratory with a grudge." },
  { slug: "doom-patrol", name: "Doom Patrol", color: "#8d6e63", motto: "Strange is not the same as broken.", about: "Accidents, every one of them, sharing one large house and one professor who knows more than he says. They handle whatever is too odd for anybody else. Breakfast is usually odder." },
  { slug: "red-hood-outlaws", name: "Red Hood and the Outlaws", color: "#c1121f", motto: "Somebody has to do it the wrong way.", also: ["outlaws"], about: "People the good teams gave up on, most of whom gave up first. No headquarters, no handbook, and a line they keep redrawing. They still turn up when it counts." },
  { slug: "legion-of-doom", name: "Legion of Doom", color: "#5a189a", motto: "Everyone here has a better plan than you.", about: "Villains who have worked out that losing separately is a choice. Alliances are temporary, the Hall is not." },
  { slug: "league-of-assassins", name: "League of Assassins", color: "#6b0f1a", motto: "Patience is a blade.", about: "Centuries old, sworn to the Demon's Head, and certain that the world needs pruning. Members arrive with a skill, give up a name, and rarely retire." },
  { slug: "hive", name: "H.I.V.E.", color: "#ffbe0b", motto: "Every cell has its purpose.", about: "The Hierarchy of International Vengeance and Extermination. Scientists, soldiers and hired killers arranged in cells, so that nobody can betray more than they know. The Titans are a standing grievance." },
  { slug: "cadmus", name: "Cadmus", color: "#2b9348", motto: "We can always make another.", also: ["project-cadmus"], about: "A laboratory that stopped asking permission. Clones, gene work, and insurance against anybody who can lift a building. Some of the staff mean well. Some of the projects leave." },
  { slug: "checkmate", name: "Checkmate", color: "#6c757d", motto: "Every piece moves for a reason.", about: "An intelligence agency laid out like a chessboard, with kings, queens, bishops, rooks, knights and a great many pawns. Half the board has powers, half does not, and each half is there to watch the other." },
  { slug: "lantern-corps", name: "Lantern Corps", color: "#00a878", motto: "Every colour of the light.", also: ["green-lantern-corps", "green-lanterns", "lanterns"], about: "Ring bearers from right across the spectrum: green for will, yellow for fear, red for rage, and the rest. They share a sky more often than an opinion, so say which ring you wear." },
];

/** One of these, as a row for the database. */
export const starterRows = () => FACTIONS.map(({ slug, name, motto, about, color }) => ({ slug, name, motto, about, color }));
