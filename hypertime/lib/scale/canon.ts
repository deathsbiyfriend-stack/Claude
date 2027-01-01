import { isScale, PLAYERS_TOP, toScale, type Restraint } from "./rules";

/**
 * Where well-known characters usually stand, so that nobody has to look them up one by one. It is a suggestion in the sheet
 * editor, a second opinion for moderators, and where everybody started when scales came in. A player or a moderator can
 * always see it differently.
 *
 * One line for each scale: somebody's names with a slash between them, and then "!" if they never kill, or "?" if they have no such rule.
 */
const USUAL: Record<number, string> = {
  0: "Jimmy Olsen/James Olsen!; Lois Lane!; Lana Lang!; Perry White!; Cat Grant!; Martha Kent!; Jonathan Kent Sr/Pa Kent!; Steve Lombard!; Vicki Vale!; Leslie Thompkins!; Iris West/Iris West-Allen!; Linda Park!; Silas Stone!; Jack Ryder; Ron Troupe!; Snapper Carr!; Harvey Bullock; Etta Candy!; Bibbo Bibbowski!; Morgan Edge; Thomas Wayne; Martha Wayne!",
  3: "Jim Gordon/James Gordon/Commissioner Gordon!; Alfred Pennyworth/Penny-One; Amanda Waller?; Lucius Fox!; Luke Fox Sr!; Steve Trevor; Maggie Sawyer!; Hugo Strange?; The Penguin/Oswald Cobblepot?; Carmine Falcone?; Sal Maroni?; Black Mask/Roman Sionis?; King Faraday; Sarge Steel; The Ventriloquist/Arnold Wesker?; Great White Shark/Warren White?; Calculator/Noah Kuttler?",
  7: "Harley Quinn/Harleen Quinzel; The Riddler/Edward Nygma/Edward Nigma?; Scarecrow/Jonathan Crane?; Mad Hatter/Jervis Tetch?; Firefly/Garfield Lynns?; Killer Moth/Drury Walker?; Zsasz/Victor Zsasz?; Captain Boomerang/Digger Harkness/Owen Mercer?; Huntress/Helena Bertinelli; Signal/Duke Thomas!; Bluebird/Harper Row!; Punchline/Alexis Kaye?; Batwing/Luke Fox!; Onyx; Cheshire Cat/Lian Harper!",
  10: "Robin/Tim Drake/Damian Wayne/Drake/Red Robin!; Nightwing/Dick Grayson/Richard Grayson!; Red Hood/Jason Todd; Batgirl/Barbara Gordon/Oracle!; Spoiler/Stephanie Brown!; Catwoman/Selina Kyle; Green Arrow/Oliver Queen; Arsenal/Roy Harper/Red Arrow/Speedy!; Mia Dearden!; Connor Hawke!; The Joker?; Two-Face/Harvey Dent?; Batwoman/Kate Kane; The Question/Vic Sage/Renee Montoya; Ravager/Rose Wilson; Azrael/Jean-Paul Valley; Cheshire/Jade Nguyen?; Katana/Tatsu Yamashiro; Talia al Ghul?; Deadshot/Floyd Lawton?; Hush/Thomas Elliot/Tommy Elliot?; Lynx?; Artemis Crock/Tigress!; Sportsmaster/Lawrence Crock?; Merlyn/Malcolm Merlyn?; Mister Terrific/Michael Holt!; Blue Beetle/Ted Kord!; Peacemaker/Christopher Smith?; Rick Flag; Bronze Tiger/Ben Turner; Jericho/Joseph Wilson!; Wild Dog/Jack Wheeler; Hawk and Dove; Manhunter/Kate Spencer/Paul Kirk; Sandman/Wesley Dodds!; Vigilante/Adrian Chase?; Red X; Knight/Cyril Sheldrake!; Squire/Beryl Hutchinson!; Grifter/Cole Cash?",
  13: "Batman/Bruce Wayne!; Batgirl/Cassandra Cain/Orphan!; Deathstroke/Slade Wilson?; Lady Shiva/Sandra Wu-San?; Ra's al Ghul/Ras al Ghul?; Ghost-Maker/Minhkhoa Khan; Lex Luthor/Alexander Luthor?; Black Manta/David Hyde/Black Hyde?; Wildcat/Ted Grant!; Hellblazer/John Constantine; Terry McGinnis/Batman Beyond!; Prometheus?; Batman Who Laughs?; Owlman/Thomas Wayne Jr?; Karate Kid/Val Armorr!; Steel/John Henry Irons!; Talon/William Cobb?; Midnighter?; Richard Dragon!; Ma Hunkel!; Doctor Mid-Nite/Charles McNider/Pieter Cross!; Vandal Savage?; Bane?; OMAC/Kevin Kho",
  17: "Black Canary/Dinah Lance/Dinah Drake!; Killer Croc/Waylon Jones?; Metamorpho/Rex Mason!; Red Devil/Kid Devil/Eddie Bloomberg!; Black King/Maxwell Lord/Max Lord?; Solomon Grundy?; Man-Bat/Kirk Langstrom; Mister Freeze/Mr Freeze/Victor Fries?; Captain Cold/Leonard Snart; Heat Wave/Mick Rory?; Weather Wizard/Mark Mardon?; Trickster/James Jesse/Axel Walker; Mirror Master/Evan McCulloch/Sam Scudder?; Pied Piper/Hartley Rathaway!; Geo-Force/Brion Markov; Looker/Emily Briggs; Halo/Gabrielle Doe!; Element Woman/Emily Sung!; Dove/Dawn Granger/Don Hall!; Hawk/Hank Hall; Aqualad/Jackson Hyde/Kaldur'ahm!; Robotman/Cliff Steele; Elasti-Girl/Rita Farr!; King Shark/Nanaue?; Livewire/Leslie Willis?; Toyman/Winslow Schott?; Silver Banshee/Siobhan McDougal?; Plastique/Bette Sans Souci?; Count Vertigo/Werner Vertigo?; Hourman/Rex Tyler!; Deadman/Boston Brand; Ragman/Rory Regan; Atom Smasher/Albert Rothstein; Gorilla Grodd?; Golden Glider/Lisa Snart?; Ambush Bug",
  20: "Cyborg/Victor Stone!; Static/Virgil Hawkins!; Beast Boy/Garfield Logan/Changeling!; Poison Ivy/Pamela Isley?; Clayface/Basil Karlo/Matt Hagen?; Booster Gold/Michael Jon Carter!; Blue Beetle/Jaime Reyes!; Vixen/Mari McCabe!; Hawkman/Carter Hall/Katar Hol; Hawkgirl/Shayera Hol/Kendra Saunders; Hawkwoman/Shiera Hall; Doctor Phosphorus/Alexander Sartorius?; Terra/Tara Markov/Atlee; Miss Martian/M'gann M'orzz!; The Atom/Ray Palmer/Ryan Choi!; Plastic Man/Eel O'Brian!; Elongated Man/Ralph Dibny!; Bumblebee/Karen Beecher!; Killer Frost/Caitlin Snow/Louise Lincoln?; Parasite/Rudy Jones?; Metallo/John Corben?; Cheetah/Barbara Ann Minerva?; Giganta/Doris Zuel?; Icicle/Cameron Mahkent/Joar Mahkent?; Blight/Derek Powers?; Gear/Richie Foley!; Rocket/Raquel Ervin!; Fire/Beatriz da Costa!; Ice/Tora Olafsdotter!; Obsidian/Todd Rice; Jade/Jennie-Lynn Hayden!; Crush/Xiomara Rojas; Kid Quick/Jess Chambers!; Aqualass; Negative Man/Larry Trainor!; Mr Bones; Vibe/Cisco Ramon!; Gypsy/Cindy Reynolds!; Klarion/Klarion Bleak?; Blackfire/Komand'r?",
  23: "Starfire/Koriand'r/Kory Anders!; Mister Miracle/Mr Miracle/Scott Free/Shilo Norman!; Tempest/Garth!; The Secret/Secret/Greta Hayes; Enchantress/June Moone?; Black Lightning/Jefferson Pierce!; Lightning/Jennifer Pierce!; Thunder/Anissa Pierce!; Jakeem Thunder/Jakeem Williams!; Stargirl/Courtney Whitmore!; Red Tornado!; Troia/Donna Troy!; Impulse/Bart Allen!; Aquagirl/Tula!; Mera; Ocean Master/Orm Marius?; Firestorm/Ronnie Raymond/Jason Rusch!; Amethyst/Amy Winston!; Etrigan/Jason Blood?; Swamp Thing/Alec Holland; Artemis of Bana-Mighdall/Artemis Grace; Nubia; Hippolyta; Traci 13/Traci Thirteen!; Nightshade/Eve Eden; Naomi/Naomi McDuffie!; Brother Blood?; Cyborg Superman?; Bizarro?; Lashina?; Kalibak?; Sideways/Derek James!",
  27: "Aquaman/Arthur Curry; Kid Flash/Wally West/Wallace West!; Superboy/Conner Kent/Connor Kent/Kon-El!; Jon Kent/Jonathan Kent!; Wonder Girl/Cassie Sandsmark/Cassandra Sandsmark/Yara Flor!; Zatanna/Zatanna Zatara!; Big Barda/Barda Free; Star Sapphire/Carol Ferris; Jesse Quick/Jesse Chambers!; Icon/Augustus Freeman!; Simon Baz!; Jessica Cruz!; Arisia/Arisia Rrab!; Teen Lantern/Keli Quintela!; Power Ring; Saint Walker!; Atrocitus?; Larfleeze?; Bleez?; Zauriel; Zatara/Giovanni Zatara!; Eclipso/Bruce Gordon?; Felix Faust?; Circe?; Manchester Black?; Faora/Faora Hu-Ul?; Ursa?; Steel/Natasha Irons!; Reverse-Flash/Eobard Thawne/Professor Zoom?; Godspeed/August Heart?; Orion; Lightray!",
  30: "Green Lantern/Kyle Rayner/Guy Gardner/John Stewart!; Raven/Rachel Roth!; Shazam/Captain Marvel/Billy Batson/William Batson!; Mary Marvel/Mary Bromfield!; Captain Marvel Jr/Freddy Freeman!; Krypto!; Saturn Girl/Imra Ardeen!; Lar Gand/Mon-El/Daxamite!; Brainiac 5/Querl Dox!; Ultra Boy/Jo Nah!; Brainiac/Vril Dox?; Sinestro/Thaal Sinestro?; Lobo?; Ultraman?; Superwoman?; Alan Scott!; Jay Garrick!; Max Mercury!; Mordru?; Highfather; Starro?; General Zod/Dru-Zod/Zod?",
  33: "Superman/Clark Kent/Kal-El!; Supergirl/Kara Zor-El/Kara Danvers!; Power Girl/Karen Starr/Kara Zor-L!; Wonder Woman/Diana Prince/Diana of Themyscira; The Flash/Flash/Barry Allen!; Green Lantern/Hal Jordan/Harold Jordan!; Martian Manhunter/J'onn J'onzz!; Doctor Fate/Dr Fate/Kent Nelson/Khalid Nassour/Nabu; Black Adam/Teth-Adam?; Doomsday?; Captain Atom/Nathaniel Adam!; Amazo?; Mongul?; Ares?; Superboy-Prime/Superboy Prime?; Parallax?",
  37: "Steppenwolf?; Granny Goodness?; Desaad?; Bastet/Bast; Zeus; Hades?; Hera; Poseidon; Neron?; Extant?; Despero?",
  40: "Darkseid/Uxas?; The Spectre/Spectre/Jim Corrigan/James Corrigan?; The Phantom Stranger/Phantom Stranger; Trigon?; Nekron?; Mister Mxyzptlk/Mr Mxyzptlk; Bat-Mite!; Monarch?; Krona?; Azazel?",
  43: "Anti-Monitor/Mobius?; The Monitor/Mar Novu; Barbatos?; Imperiex?; Doctor Manhattan/Jon Osterman",
  47: "Delirium; Despair; Desire",
  50: "Lucifer/Lucifer Morningstar/Samael; Dream/Morpheus/Dream of the Endless/Daniel Hall; Perpetua?; The Great Darkness?; World Forger/Alpheus",
  53: "Death/Death of the Endless; Destiny/Destiny of the Endless; The Presence; The Source; Destruction/Destruction of the Endless; Desire of the Endless",
};

export type Usual = { scale: number; restraint: Restraint | null; /** Whoever it took them for. */ as: string };
type Entry = Usual & { keys: string[][] };
const words = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’.]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w) => w && w !== "the");

const entries: Entry[] = Object.entries(USUAL).flatMap(([scale, line]) => {
  const at = Number(scale);
  if (!isScale(at)) throw new Error(`${scale} is not a scale.`);
  return line.split("; ").map((text) => {
    const mark = text.at(-1);
    const names = (mark === "!" || mark === "?" ? text.slice(0, -1) : text).split("/");
    return { scale: at, restraint: mark === "!" ? ("NEVER" as const) : mark === "?" ? ("RUTHLESS" as const) : null, as: names[0].replace(/^The /, ""), keys: names.map(words) };
  });
});
const joined = (list: string[]) => list.join("");

/**
 * Where somebody by this name usually stands, or null. A real name of two words or more counts for most, because there
 * is more than one Robin and more than one Flash. An original character only counts by such a name: theirs may well be a
 * different Raven altogether.
 */
export function usualScale(c: { name: string; alias?: string | null; original?: boolean }): Usual | null {
  const [name, alias] = [words(c.name), words(c.alias ?? "")];
  const has = (list: string[], key: string[]) => key.every((w) => list.includes(w));
  const out = ({ scale, restraint, as }: Entry): Usual => ({ scale, restraint, as });
  const real = entries.filter((e) => e.keys.some((k) => k.length > 1 && (has(name, k) || joined(name) === joined(k))));
  const called = entries.filter((e) => e.keys.some((k) => joined(k) === joined(alias) || joined(k) === joined(name)));
  const both = real.find((e) => called.includes(e));
  const found = both ?? real[0] ?? (c.original ? undefined : called[0]);
  return found ? out(found) : null;
}

/** The most a player can have without an admin. */
export const MOST = toScale(PLAYERS_TOP, "high");
/** From here on a moderator looks at it first, also when it is for an NPC. */
export const NPC_FREE = toScale(2, "high");

export type Named = { name: string; alias?: string | null; kind?: string; isNpc: boolean };
/** Where the built-in list would put them. Nobody gets beyond what players can be by having the right name. */
export function suggestion(c: Named): Usual | null {
  const usual = usualScale({ name: c.name, alias: c.alias, original: c.kind === "ORIGINAL" && !c.isNpc });
  return usual && { ...usual, scale: Math.min(MOST, usual.scale) };
}
