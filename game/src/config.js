// config.js — every tuning number, name pool and piece of flavour text in one place.
// The pass is a fixed 40x25 grid of ASCII cells, cut into nine regions in a 3x3
// arrangement numbered like a keypad: 1-2-3 along the valley floor in the south,
// 4-5-6 across the middle heights, 7-8-9 on the north ridge where the quest waits.

export const GRID = { width: 40, height: 25 };
export const CELL = { width: 20, height: 22 };

export const PLAYER = { hp: 12, stamina: 10, rations: 3 };
export const BEAST = { hp: 6, greatHp: 9 };

// Region name pools: one name per region is drawn from its pool by the seed, so
// two seeds give the same skeleton pass but differently named, differently
// wooded country. The clue always names the true region by number and name.
export const REGION_NAMES = [
  ['Gate Meadow', 'Ember Flats', 'Low Pines'],
  ['Ropewalk', 'Tern Hollow', 'Packhorse Bend'],
  ['Scree Foot', 'Goat Steps', 'Cold Ford'],
  ['Lantern Wood', 'Moth Hollow', 'Cave Mouth'],
  ['Bridgewater', 'The Narrows', 'Ferry Rocks'],
  ['Ward Stones', 'Bell Crag', 'Wind Shelf'],
  ['West Cairn', 'Howling Shoulder', 'First Snow'],
  ['High Cairn', 'Cloud Saddle', 'The White Stair'],
  ['East Cairn', 'Sunrise Teeth', 'Last Light'],
];

// The four pieces of gear. Each one is found in a fixed region (the clue and the
// gear panel say where), each opens a kind of ground, and each changes what an
// ordinary encounter offers you — gear is a decision, not a score.
export const GEAR = {
  rope: {
    glyph: 'R', name: 'Rope', region: 2,
    ground: 'cross chasms %, scree : free',
    fight: 'snare a beast; sneak +25%',
  },
  lantern: {
    glyph: 'L', name: 'Lantern', region: 4,
    ground: 'dark cave D; reads beast intent',
    fight: 'blind for an Opening; sneak +20%',
  },
  ward: {
    glyph: 'W', name: 'Ward charm', region: 6,
    ground: 'curse runes ! unharmed',
    fight: 'flare: beast flees (1 charge)',
  },
  crampons: {
    glyph: 'K', name: 'Crampons', region: 5,
    ground: 'ice * never slips',
    fight: 'sidestep refunds its stamina cost',
  },
};
export const GEAR_KEYS = Object.keys(GEAR);

// The three quests a seed can set. Each is barred by one kind of ground, and the
// gear that opens that ground is always findable before the bar — the clue says
// which gear, and the gear panel says which region it lies in.
export const QUESTS = {
  relic: {
    title: 'Recover the Sun Relic',
    goalGlyph: '$',
    bar: '%', barName: 'a chasm', needs: 'rope',
    done: 'The Sun Relic is in your pack. Now get home.',
  },
  curse: {
    title: 'Break the Ridge Curse',
    goalGlyph: '!',
    bar: '!', barName: 'curse runes', needs: 'ward',
    done: 'The curse stone cracks and goes dark. Now get home.',
  },
  beast: {
    title: 'Drive Out the Great Beast',
    goalGlyph: 'B',
    bar: 'D', barName: 'a lightless den', needs: 'lantern',
    done: 'The Great Beast is gone from the ridge. Now get home.',
  },
};
export const QUEST_KEYS = Object.keys(QUESTS);

// Beast intents are telegraphed one turn ahead: the encounter is a reading game.
// Without the lantern you see only a hint ("it gathers itself…"); with it, the
// exact intent and damage are printed, which is what makes the lantern worth
// the detour west.
export const INTENTS = {
  lunge: { label: 'LUNGE', damage: 3, hint: 'it gathers itself to spring…' },
  pounce: { label: 'POUNCE', damage: 2, hint: 'it circles, low and quick…' },
  guard: { label: 'GUARD', damage: 0, hint: 'it sets its feet and watches…' },
  watch: { label: 'WATCH', damage: 0, hint: 'it sniffs the air, hungry…' },
};

export const LEGEND = [
  ['@', 'you'], ['>', 'home gate'], ['+', 'cairn/shrine'], ['B', 'beast'],
  ['^', 'peak'], ['#', 'rock'], ['T', 'pine'], ['.', 'trail'],
  [',', 'meadow'], ['~', 'river'], ['=', 'bridge'], [':', 'scree'],
  ['*', 'ice/snow'], ['%', 'chasm'], ['D', 'dark cave'], ['!', 'curse rune'],
  ['X', 'rockfall'], ['?', 'clue stone'], ['$', 'relic'], ['R L W K', 'gear'],
];

// Palette: near-black slate, warm trail, cold heights. Every glyph is drawn in
// its own colour on a tinted cell so the map reads at a glance when shrunk.
export const PALETTE = {
  backdrop: '#0d1117',
  panel: '#161d27',
  panelEdge: '#2c3a4d',
  text: '#e8eef4',
  muted: '#93a5b8',
  accent: '#f2c94c',
  danger: '#ff6b5e',
  good: '#7ee2a0',
  player: '#ffe45e',
};

export const CREDITS =
  'Original code & ASCII art, written for this game. No external assets, fonts or libraries.';
