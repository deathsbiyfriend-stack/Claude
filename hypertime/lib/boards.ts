export type Board = { slug: string; name: string; about: string; art: string; group: BoardGroup; inCharacter: boolean };
export type BoardGroup = "Earth" | "Beyond" | "Out of character";

export const BOARD_GROUPS: BoardGroup[] = ["Earth", "Beyond", "Out of character"];

export const BOARDS: Board[] = [
  { slug: "metropolis", name: "Metropolis", about: "The Daily Planet, LexCorp and whatever just fell out of the sky.", art: "/art/boards/metropolis.webp", group: "Earth", inCharacter: true },
  { slug: "gotham", name: "Gotham City", about: "Rooftops, the Narrows, Arkham. Most of it happens after dark.", art: "/art/boards/gotham.webp", group: "Earth", inCharacter: true },
  { slug: "central-city", name: "Central City", about: "Speedsters, Rogues and the Keystone side of the river.", art: "/art/boards/central-city.webp", group: "Earth", inCharacter: true },
  { slug: "themyscira", name: "Themyscira", about: "The island, its oracles and the gods who never leave it alone.", art: "/art/boards/themyscira.webp", group: "Earth", inCharacter: true },
  { slug: "atlantis", name: "Atlantis", about: "The seven seas, the throne and everyone who thinks it is theirs.", art: "/art/boards/atlantis.webp", group: "Earth", inCharacter: true },
  { slug: "watchtower", name: "The Watchtower", about: "League business, crossovers and events too big for one city.", art: "/art/boards/watchtower.webp", group: "Beyond", inCharacter: true },
  { slug: "oa", name: "Oa and the Sectors", about: "The Lantern Corps, all 3,600 sectors and the empires between them.", art: "/art/boards/oa.webp", group: "Beyond", inCharacter: true },
  { slug: "apokolips", name: "Apokolips and New Genesis", about: "Darkseid, the New Gods and the war that never ends.", art: "/art/boards/apokolips.webp", group: "Beyond", inCharacter: true },
  { slug: "plotting", name: "Plotting", about: "Find partners, pitch arcs and agree the shape of a story before it starts.", art: "/art/boards/plotting.webp", group: "Out of character", inCharacter: false },
  { slug: "lounge", name: "Lounge", about: "New issues, films, introductions and everything off the page.", art: "/art/boards/lounge.webp", group: "Out of character", inCharacter: false },
];

export const BOARD_SLUGS = BOARDS.map((b) => b.slug) as [string, ...string[]];
export const getBoard = (slug: string) => BOARDS.find((b) => b.slug === slug);
