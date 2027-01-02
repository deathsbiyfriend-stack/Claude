import { beyond, box, coast, divide, ellipse, lighter, soft, type Layer } from "../drawing";
import type { WorldPlan } from "../plan";
import type { Spot } from "../shapes";

// Three long islands between a river and a harbour, a navy yard at the foot, a prison out in the sound: the lie of the land
// follows the plan that Eliot R. Brown drew for No Man's Land. Every line here is our own.
const uptown = coast([[760, 170], [860, 190], [950, 250], [1040, 330], [1110, 440], [1130, 550], [1085, 640], [980, 690], [860, 672], [740, 700], [610, 690], [520, 620], [470, 520], [500, 400], [580, 300], [660, 215]], 11, 0.1);
const arkham = coast([[330, 745], [400, 705], [480, 720], [515, 765], [488, 820], [410, 842], [345, 815]], 12, 0.16);
const midtown = coast([[600, 800], [720, 778], [860, 770], [1000, 782], [1110, 800], [1190, 880], [1215, 1000], [1180, 1120], [1120, 1210], [1010, 1262], [880, 1275], [750, 1290], [620, 1270], [520, 1200], [455, 1100], [440, 980], [480, 880]], 13, 0.08);
const narrows = coast([[1010, 1328], [1120, 1290], [1215, 1230], [1272, 1270], [1255, 1345], [1170, 1400], [1060, 1412], [1000, 1380]], 14, 0.1);
const downtown = coast([[560, 1345], [700, 1352], [830, 1350], [940, 1372], [980, 1440], [1070, 1470], [1130, 1540], [1120, 1640], [1040, 1730], [920, 1790], [790, 1815], [670, 1780], [590, 1700], [520, 1600], [490, 1490], [505, 1400]], 15, 0.08);
const tricorner = coast([[455, 1650], [520, 1690], [585, 1760], [610, 1840], [570, 1900], [480, 1905], [395, 1850], [365, 1755], [395, 1680]], 16, 0.1);
const blackgate = coast([[1190, 1720], [1270, 1690], [1350, 1720], [1370, 1790], [1310, 1840], [1220, 1835], [1175, 1785]], 17, 0.16);
const west = coast([[-60, -60], [590, -60], [500, 60], [430, 150], [380, 260], [330, 380], [290, 500], [240, 640], [205, 780], [235, 920], [290, 1040], [300, 1180], [330, 1320], [350, 1460], [330, 1580], [270, 1700], [230, 1850], [200, 2060], [-60, 2060]], 18, 0.09);
const east = coast([[930, -60], [1000, 60], [1090, 130], [1180, 240], [1260, 350], [1310, 480], [1340, 600], [1400, 700], [1440, 800], [1400, 900], [1440, 1000], [1520, 1080], [1560, 1180], [1660, 1240], [1660, -60]], 19, 0.11);

const park = soft([[700, 930], [905, 922], [915, 1115], [706, 1125]], 1);
const lake = soft([[770, 965], [840, 955], [860, 1010], [815, 1050], [765, 1020]]);
const square = box(842, 1448, 70, 46, -4);
const grant = soft([[640, 1160], [720, 1165], [715, 1215], [645, 1210]], 1);
const cathedral = box(800, 486, 84, 70, 6);
const pier = soft([[1040, 400], [1095, 440], [1112, 520], [1050, 540], [1010, 470]]);

const bridge = (from: Spot, to: Spot, width = 9): Layer => ({ kind: "line", points: [from, to], width, tone: "bridge", casing: "ink" });
const tunnel = (from: Spot, to: Spot): Layer => ({ kind: "line", points: [from, to], width: 6, tone: "tunnel", dash: [14, 11] });
const avenue = (points: Spot[], width = 7): Layer => ({ kind: "line", points, width, tone: "avenue" });
const name = (text: string, at: Spot, size: number, turn = 0, from = 0): Layer => ({ kind: "name", text, at, size, turn, from, tone: "faint", wide: 0.14 });

// Each island gets streets that run its own way, like a city that grew together.
const [upWest, upEast] = divide(uptown, [[650, 480], [960, 470]]);
const [midWest, midEast] = divide(midtown, [[610, 1030], [1040, 1030]]);
const [oldTown, finance, harbour] = divide(downtown, [[640, 1480], [800, 1610], [1010, 1570]]);

export const gotham: WorldPlan = {
  key: "gotham",
  name: "Gotham City",
  about: "Three long islands, three short ones, and more bridges than anybody has counted twice. The lights go out street by street, and never all at once.",
  parentKey: "earth",
  width: 1600,
  height: 2000,
  start: { at: [800, 1080], across: 900 },
  loose: [1330, 1060],
  regions: [
    { slug: "uptown", name: "Uptown", color: "#7d8db0", geometry: { points: lighter(uptown) }, about: "The northern island, old stone and older money. The further up you go, the longer the driveways get." },
    { slug: "midtown", name: "Midtown", color: "#8f86a8", geometry: { points: lighter(midtown) }, about: "The middle of everything: Robinson Park, police headquarters, and the theatres around Park Row." },
    { slug: "downtown", name: "Downtown", color: "#6f9aa8", geometry: { points: lighter(downtown) }, about: "The southern island. Glass towers by day, and by night whoever owns the docks." },
    { slug: "the-narrows", name: "The Narrows", color: "#a8846f", geometry: { points: lighter(narrows, 8) }, about: "Too many people on too little land. Nobody here saw anything, and everybody here knows." },
    { slug: "arkham-island", name: "Arkham Island", color: "#7f9a74", geometry: { points: lighter(arkham, 8) }, about: "One bridge, one gate, and a light in every window but one." },
    { slug: "blackgate-island", name: "Blackgate Island", color: "#8a8f98", geometry: { points: lighter(blackgate, 8) }, about: "Out in the sound, where the current does half the guards’ work." },
  ],
  pins: [
    { slug: "wayne-manor", name: "Wayne Manor", region: "uptown", at: [764, 226], icon: "manor", about: "The last house on the hill." },
    { slug: "the-batcave", name: "The Batcave", region: "uptown", at: [826, 268], icon: "cave", about: "Under the last house on the hill." },
    { slug: "gotham-cathedral", name: "Gotham Cathedral", region: "uptown", at: [800, 486], icon: "church", about: "The best view in the city, for anybody who can get up there." },
    { slug: "amusement-mile", name: "Amusement Mile", region: "uptown", at: [1060, 474], icon: "ferris", about: "Closed for the season. It has been a long season." },
    { slug: "arkham-asylum", name: "Arkham Asylum", region: "arkham-island", at: [420, 772], icon: "asylum", about: "For the ones a cell is not enough for." },
    { slug: "robinson-park", name: "Robinson Park", region: "midtown", at: [800, 1080], icon: "park", about: "Green all year round, if she feels like it." },
    { slug: "gcpd-headquarters", name: "GCPD Headquarters", region: "midtown", at: [1010, 960], icon: "police", about: "Look up. There is a light on the roof." },
    { slug: "crime-alley", name: "Crime Alley", region: "midtown", at: [1092, 1168], icon: "alley", about: "Park Row, on the old signs. Somebody leaves roses here once a year." },
    { slug: "wayne-enterprises", name: "Wayne Enterprises", region: "downtown", at: [806, 1560], icon: "tower", about: "The W at the top can be seen from every island." },
    { slug: "the-iceberg-lounge", name: "The Iceberg Lounge", region: "downtown", at: [566, 1442], icon: "umbrella", about: "Cold drinks, warm welcome, and do not look at the birds for too long." },
    { slug: "the-clock-tower", name: "The Clock Tower", region: "downtown", at: [942, 1500], icon: "clock", about: "It has not shown the right time in years. Somebody up there knows it anyway." },
    { slug: "the-docks", name: "The Docks", region: "downtown", at: [800, 1772], icon: "docks", about: "Everything that comes into Gotham comes in here, whether or not it is on a list." },
    { slug: "blackgate-penitentiary", name: "Blackgate Penitentiary", region: "blackgate-island", at: [1272, 1766], icon: "prison", about: "For the ones a cell is enough for, most weeks." },
  ],
  art: {
    ground: "sea",
    haze: true,
    layers: [
      { kind: "fill", rings: [beyond(west, 1600, 2000), beyond(east, 1600, 2000)], tone: "mainland", shore: true, edge: "ink" },
      { kind: "scatter", area: beyond(west, 1600, 2000, 700), what: "tree", step: 46, seed: 5, size: 9 },
      { kind: "scatter", area: beyond(east, 1600, 2000, 700), what: "house", step: 38, seed: 6, size: 9 },
      // Across the water to the north-west: runways, and the road out of town.
      { kind: "line", points: [[60, 610], [190, 520]], width: 16, tone: "street" },
      { kind: "line", points: [[70, 540], [196, 606]], width: 16, tone: "street" },
      name("Archie Goodwin Airport", [128, 654], 15, 0, 0.5),
      { kind: "fill", rings: [uptown, arkham, midtown, narrows, downtown, tricorner, blackgate], tone: "urban", shore: true, edge: "ink", edgeWidth: 3 },
      { kind: "city", area: upWest, angle: -12, block: [52, 30], seed: 21, tall: 0.35, gaps: [cathedral, ellipse(764, 226, 74, 60)] },
      { kind: "city", area: upEast, angle: 24, block: [46, 28], seed: 22, tall: 0.3, gaps: [cathedral, pier, ellipse(826, 268, 46, 40)] },
      { kind: "fill", rings: [ellipse(786, 238, 82, 56)], tone: "wood", soft: 8 },
      { kind: "scatter", area: ellipse(786, 238, 78, 52), what: "tree", step: 17, seed: 8, size: 9, gaps: [ellipse(764, 226, 24, 18), ellipse(826, 268, 18, 14)] },
      { kind: "fill", rings: [pier], tone: "sand" },
      { kind: "circle", at: [1060, 474], r: 22, tone: "gold", width: 3 },
      { kind: "city", area: midWest, angle: -3, block: [44, 26], seed: 23, tall: 0.55, gaps: [park, grant] },
      { kind: "city", area: midEast, angle: -3, block: [44, 26], seed: 24, tall: 0.6, gaps: [park] },
      { kind: "fill", rings: [park, grant], tone: "park", edge: "ink", edgeWidth: 1.5 },
      { kind: "scatter", area: park, what: "tree", step: 19, seed: 9, size: 9, gaps: [lake] },
      { kind: "fill", rings: [lake], tone: "water" },
      { kind: "line", points: soft([[705, 940], [760, 1060], [800, 1080], [860, 1060], [910, 1108]], 2, true), width: 4, tone: "path" },
      { kind: "city", area: narrows, angle: 31, block: [22, 15], seed: 25, tall: 0.2 },
      { kind: "city", area: oldTown, angle: 14, block: [38, 24], seed: 26, tall: 0.45 },
      { kind: "city", area: finance, angle: -4, block: [44, 28], seed: 27, tall: 1, gaps: [square] },
      { kind: "city", area: harbour, angle: 38, block: [42, 26], seed: 28, tall: 0.5, gaps: [square] },
      { kind: "fill", rings: [square], tone: "park" },
      { kind: "city", area: tricorner, angle: 42, block: [70, 34], seed: 29, tall: 0.12 },
      { kind: "city", area: arkham, angle: 20, block: [60, 44], seed: 30, tall: 0.5, gaps: [ellipse(420, 772, 40, 30)] },
      { kind: "fill", rings: [box(420, 772, 62, 26, 12), box(420, 772, 22, 52, 12)], tone: "building", edge: "ink", edgeWidth: 2 },
      { kind: "fill", rings: [box(1272, 1766, 78, 58, -10)], tone: "building", edge: "ink", edgeWidth: 3 },
      { kind: "fill", rings: [box(1272, 1766, 40, 24, -10)], tone: "urban", edge: "ink", edgeWidth: 1.5 },
      // The docks: long fingers out into the sound.
      ...([[700, 1786, 12], [748, 1808, 6], [850, 1806, -4], [905, 1792, -12], [1066, 1712, -44], [1104, 1670, -60]] as const).map(([x, y, turn]): Layer => ({ kind: "fill", rings: [box(x + Math.sin((turn * Math.PI) / 180) * -18, y + 22, 15, 62, turn)], tone: "deck", edge: "ink", edgeWidth: 1.5 })),
      avenue([[806, 300], [800, 486], [795, 690]]),
      avenue([[690, 782], [700, 925], [706, 1125], [700, 1288]]),
      avenue([[915, 772], [910, 925], [915, 1115], [905, 1272]]),
      avenue([[446, 1010], [700, 1000]]),
      avenue([[912, 1005], [1214, 1000]]),
      avenue([[745, 1352], [760, 1450], [806, 1600], [800, 1812]]),
      avenue([[500, 1500], [760, 1470], [1120, 1560]]),
      bridge([628, 684], [636, 804]),
      bridge([795, 690], [790, 782]),
      bridge([960, 684], [972, 784]),
      bridge([512, 612], [452, 716], 7),
      bridge([500, 790], [566, 836], 7),
      bridge([700, 1284], [698, 1356]),
      bridge([850, 1274], [842, 1354]),
      bridge([1076, 1234], [1066, 1312], 7),
      bridge([1030, 1392], [1014, 1456], 7),
      bridge([1176, 1120], [1214, 1236], 7),
      bridge([560, 1672], [512, 1700], 7),
      bridge([1112, 440], [1298, 448], 11),
      bridge([1204, 940], [1420, 950], 11),
      bridge([478, 520], [288, 512], 11),
      bridge([442, 1010], [284, 1030], 11),
      bridge([494, 1480], [350, 1470], 11),
      tunnel([1122, 1610], [1192, 1730]),
      tunnel([232, 900], [452, 930]),
      tunnel([520, 420], [356, 330]),
      { kind: "line", points: soft([[-1000, 210], [-40, 300], [120, 330], [288, 512]], 2, true), width: 10, tone: "avenue" },
      { kind: "line", points: soft([[1298, 448], [1450, 470], [1640, 420], [2600, 330]], 2, true), width: 10, tone: "avenue" },
      { kind: "line", points: soft([[-1000, 1460], [-40, 1420], [180, 1400], [350, 1470]], 2, true), width: 10, tone: "avenue" },
      name("Bristol", [214, 190], 34),
      name("Burnley", [620, 400], 19, -12, 0.6),
      name("Coventry", [960, 380], 19, 24, 0.6),
      name("Gotham Village", [590, 890], 19, 0, 0.6),
      name("Park Row", [1092, 1112], 15, 0, 0.9),
      name("Diamond District", [830, 1230], 17, 0, 0.6),
      name("Old Gotham", [610, 1580], 20, 14, 0.6),
      name("Chinatown", [1000, 1650], 17, 38, 0.6),
      name("Tricorner Yards", [486, 1800], 20, 42, 0.4),
      name("Gotham Harbor", [1408, 1420], 42),
      name("Lower Gotham Sound", [860, 1945], 40),
      name("Sprang River", [860, 738], 18, 0, 0.5),
      name("Finger River", [742, 1322], 18, 1, 0.5),
      name("West River", [352, 1180], 24, 84, 0.3),
    ],
    alive: [{ kind: "beam", at: [1010, 960], to: [1180, 700], tone: "gold" }],
  },
};
