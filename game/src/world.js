// world.js — the mountain and its rules: seeded generation of the nine-region
// pass, turn-based movement over real terrain, gear gates, ordinary beast
// encounters with telegraphed intent, the quest, and the changed return pass.
// No drawing and no DOM here; render.js reads state, input.js feeds actions.
import { BEAST, GEAR, GEAR_KEYS, GRID, INTENTS, PLAYER, QUESTS, QUEST_KEYS, REGION_NAMES } from './config.js';
import { chance, pick, randInt, rollPct } from './random.js';

export const PHASE_OUT = 'out';       // climbing toward the quest
export const PHASE_RETURN = 'return'; // quest done, pass changed, get home
export const PHASE_WON = 'won';
export const PHASE_DEAD = 'dead';

/** Region 1..9 for a cell, numbered like a keypad (1 = south-west valley). */
export function regionAt(x, y) {
  const col = x < 13 ? 0 : x < 27 ? 1 : 2;
  const row = y < 8 ? 2 : y < 16 ? 1 : 0;
  return row * 3 + col + 1;
}
const REGION_WORD = {
  1: 'south-west valley', 2: 'south trail', 3: 'south-east scree foot',
  4: 'west woods', 5: 'the narrows', 6: 'east shelf',
  7: 'north-west ridge', 8: 'north saddle', 9: 'north-east ridge',
};

// The three north cairns. One holds the quest (the clue says which, truly);
// the other two are cold stone, there so the clue is worth reading.
const CAIRNS = { 7: [6, 3], 8: [19, 3], 9: [33, 3] };
const START = [2, 22];
const GATE = [1, 22];

// Trail polylines carved through the wild ground. The skeleton is fixed so
// every seed is solvable; the seed dresses it (woods, snow, names, beasts).
const TRAILS = [
  [[2, 22], [8, 20], [14, 18], [17, 17]],                 // valley to Ropewalk
  [[17, 17], [18, 14], [19, 12]],                         // up to the bridge
  [[25, 12], [29, 11], [32, 8], [33, 5], [33, 3]],        // east shelf to cairn 9
  [[19, 12], [18, 9], [19, 6], [19, 3]],                  // narrows to cairn 8
  [[18, 14], [12, 13], [7, 12], [6, 9], [6, 5], [6, 3]],  // west woods to cairn 7
  [[6, 3], [12, 2], [19, 3], [26, 2], [33, 3]],           // the ridge walk
  [[29, 11], [34, 14], [35, 18], [30, 20], [24, 21], [17, 20], [14, 18]], // east scree descent
  [[7, 12], [4, 15], [3, 19], [2, 22]],                   // west cave descent
  [[17, 17], [17, 20]],                                   // link to scree foot
];
const SCREE_TRAIL = 6; // trail index drawn as scree ':' instead of '.'
const CAVE_TRAIL = 7;  // trail index whose middle cells are dark cave 'D'

function carveLine(grid, [x0, y0], [x1, y1], glyph) {
  let x = x0;
  let y = y0;
  grid[y][x] = glyph;
  while (x !== x1 || y !== y1) {
    if (x !== x1 && (y === y1 || Math.abs(x1 - x) >= Math.abs(y1 - y))) x += Math.sign(x1 - x);
    else y += Math.sign(y1 - y);
    grid[y][x] = glyph;
  }
}

/** Wild ground before trails: meadow and pine low, rock mid, snow and peak high. */
function wildGround(random, x, y) {
  const r = random();
  if (y < 8) return r < 0.34 ? '^' : r < 0.62 ? '*' : r < 0.8 ? '#' : ',';
  if (y < 16) return r < 0.3 ? '#' : r < 0.55 ? 'T' : r < 0.68 ? '^' : ',';
  return r < 0.34 ? 'T' : r < 0.44 ? '#' : ',';
}

export function createWorld(random, seed) {
  const grid = [];
  for (let y = 0; y < GRID.height; y += 1) {
    const row = [];
    for (let x = 0; x < GRID.width; x += 1) row.push(wildGround(random, x, y));
    grid.push(row);
  }
  // The river runs down the narrows; one bridge crosses it, and a beast holds it.
  for (let y = 8; y <= 16; y += 1) { grid[y][21] = '~'; grid[y][22] = '~'; }
  for (let x = 20; x <= 23; x += 1) grid[12][x] = '=';
  TRAILS.forEach((trail, index) => {
    const glyph = index === SCREE_TRAIL ? ':' : '.';
    for (let i = 0; i + 1 < trail.length; i += 1) carveLine(grid, trail[i], trail[i + 1], glyph);
  });
  for (let x = 20; x <= 23; x += 1) grid[12][x] = '='; // bridge over the carving
  grid[16][4] = 'D'; grid[17][4] = 'D'; grid[17][3] = 'D'; // the lightless cave mouth
  grid[GATE[1]][GATE[0]] = '>';
  grid[21][9] = '?'; // clue stone on the valley trail

  const questKey = pick(random, QUEST_KEYS);
  const questRegion = pick(random, [7, 8, 9]);
  const regionNames = REGION_NAMES.map((pool) => pick(random, pool));
  const [qx, qy] = CAIRNS[questRegion];
  for (const [region, [cx, cy]] of Object.entries(CAIRNS)) {
    grid[cy][cx] = '+';
    if (Number(region) !== questRegion) continue;
    // Bar the true cairn with a ring of the quest's ground, so no approach —
    // trail, ridge walk or cross-country — bypasses the gear gate.
    const bar = QUESTS[questKey].bar;
    for (let dy = -1; dy <= 1; dy += 1)
      for (let dx = -1; dx <= 1; dx += 1)
        if (dx !== 0 || dy !== 0) grid[qy + dy][cx + dx] = bar;
    if (questKey === 'relic') grid[qy][cx] = '$';
    if (questKey === 'curse') grid[qy][cx] = '!';
  }

  // Gear lies in its home region, on or beside the trail, seed-chosen spot.
  // Spots are trail vertices, so gear is always reachable on foot.
  const gearSpots = {
    rope: [[14, 18], [8, 20], [17, 17]],
    lantern: [[7, 12], [12, 13], [6, 9]],
    ward: [[29, 11], [25, 12], [32, 8]],
    crampons: [[18, 14], [19, 12], [18, 9]],
  };
  const gearOnMap = {};
  for (const key of GEAR_KEYS) {
    const [gx, gy] = pick(random, gearSpots[key]);
    grid[gy][gx] = GEAR[key].glyph;
    gearOnMap[key] = { x: gx, y: gy, taken: false };
  }
  // A ration cache in the west woods rewards the lantern detour.
  grid[13][10] = 'f';

  const beastNames = ['Bridge Beast', 'Scree Beast', 'Ridge Beast'];
  const beasts = [
    { id: 0, name: beastNames[0], x: 22, y: 12, hp: BEAST.hp, maxHp: BEAST.hp, alive: true, fed: false, home: 'bridge' },
    { id: 1, name: beastNames[1], x: 34, y: 15, hp: BEAST.hp, maxHp: BEAST.hp, alive: true, fed: false, home: 'scree' },
    { id: 2, name: beastNames[2], x: 26, y: 2, hp: BEAST.hp, maxHp: BEAST.hp, alive: true, fed: false, home: 'ridge' },
  ];
  if (questKey === 'beast') {
    beasts.push({ id: 3, name: 'GREAT BEAST', x: qx, y: qy, hp: BEAST.greatHp, maxHp: BEAST.greatHp, alive: true, fed: false, home: 'den', great: true });
  }
  for (const beast of beasts) beast.intent = pick(random, Object.keys(INTENTS));

  const quest = QUESTS[questKey];
  const state = {
    seed, grid, regionNames, questKey, questRegion,
    clue: `True clue: ${quest.title} — Region ${questRegion} (${regionNames[questRegion - 1]}, ${REGION_WORD[questRegion]}). `
      + `${quest.barName[0].toUpperCase() + quest.barName.slice(1)} bars it; take the ${GEAR[quest.needs].name} from Region ${GEAR[quest.needs].region}.`,
    player: { x: START[0], y: START[1], hp: PLAYER.hp, maxHp: PLAYER.hp, stamina: PLAYER.stamina, maxStamina: PLAYER.stamina, rations: PLAYER.rations },
    gear: { rope: false, lantern: false, ward: false, crampons: false },
    wardCharge: 0, gearOnMap, beasts,
    phase: PHASE_OUT, turn: 0, encounter: null, opening: false,
    log: [`Seed ${seed}. ${quest.title} in Region ${questRegion}. Cross the pass, then come home.`],
    stats: { killed: 0, fed: 0, sneaked: 0, fled: 0, gearFound: 0 },
    passChanged: false, outcome: '',
  };
  return makeRules(random, state);
}

const IMPASSABLE = new Set(['^', '#', 'T', '~', 'X']);
const GATE_FOR = { '%': 'rope', D: 'lantern', '!': 'ward' };

function makeRules(random, state) {
  const { grid, player } = state;
  const say = (line) => { state.log.push(line); if (state.log.length > 4) state.log.shift(); };
  const beastAt = (x, y) => state.beasts.find((b) => b.alive && b.x === x && b.y === y) || null;
  const inBounds = (x, y) => x >= 0 && y >= 0 && x < GRID.width && y < GRID.height;

  function passable(x, y) {
    if (!inBounds(x, y)) return false;
    const glyph = grid[y][x];
    if (IMPASSABLE.has(glyph)) return false;
    const gate = GATE_FOR[glyph];
    if (gate && !state.gear[gate]) return false;
    return true;
  }

  function hurt(amount, why) {
    player.hp -= amount;
    say(`${why} (-${amount} HP, ${Math.max(0, player.hp)} left)`);
    if (player.hp <= 0) {
      player.hp = 0;
      state.phase = PHASE_DEAD;
      state.encounter = null;
      state.outcome = `Died in Region ${regionAt(player.x, player.y)} (${state.regionNames[regionAt(player.x, player.y) - 1]}) on turn ${state.turn}. Death ends the run.`;
    }
  }

  function spendStamina(amount, why) {
    if (amount <= 0) return;
    if (player.stamina >= amount) { player.stamina -= amount; return; }
    player.stamina = 0;
    hurt(1, `${why} on empty legs`);
  }

  function completeQuest() {
    if (state.phase !== PHASE_OUT) return;
    state.phase = PHASE_RETURN;
    state.passChanged = true;
    say(QUESTS[state.questKey].done);
    // The pass changes behind you: rockfall seals the bridge, the river rises
    // over the south trail, and every beast you left alive and hungry moves
    // to hunt the way home. A beast you fed digs the scree safe instead.
    for (let x = 20; x <= 23; x += 1) grid[12][x] = 'X';
    grid[15][18] = '~'; grid[16][18] = '~'; grid[16][17] = '~';
    let fedHelp = false;
    for (const beast of state.beasts) {
      if (beast.great) continue;
      if (beast.fed) { fedHelp = true; continue; }
      if (!beast.alive) continue;
      if (beast.home === 'bridge') { beast.x = 30; beast.y = 20; }
      if (beast.home === 'ridge') { beast.x = 33; beast.y = 8; }
      beast.intent = 'lunge';
    }
    if (fedHelp) {
      for (let y = 0; y < GRID.height; y += 1)
        for (let x = 0; x < GRID.width; x += 1) if (grid[y][x] === ':') grid[y][x] = '.';
      say('RETURN: rockfall X seals the bridge, river ~ floods the south trail — but a beast you fed has dug the east scree safe.');
    } else {
      say('RETURN: rockfall X seals the bridge, river ~ floods the south trail. Home via east scree : or west cave D. Hungry beasts hunt the way back.');
    }
  }

  function arrive(x, y) {
    player.x = x; player.y = y;
    const glyph = grid[y][x];
    for (const key of GEAR_KEYS) {
      const spot = state.gearOnMap[key];
      if (!spot.taken && spot.x === x && spot.y === y) {
        spot.taken = true;
        state.gear[key] = true;
        state.stats.gearFound += 1;
        if (key === 'ward') state.wardCharge = 1;
        say(`Picked up ${GEAR[key].name} ${GEAR[key].glyph}: ${GEAR[key].ground}; ${GEAR[key].fight}.`);
        grid[y][x] = '.';
      }
    }
    if (glyph === 'f') { player.rations += 2; grid[y][x] = '.'; say('Ration cache: +2 rations. Eat (E) or save them to feed a beast.'); }
    if (glyph === '?') say(state.clue);
    if (glyph === ':') spendStamina(state.gear.rope ? 0 : 1, 'Scree : shifts underfoot');
    if (glyph === '*') {
      if (!state.gear.crampons && chance(random, 0.25)) hurt(1, 'Ice * slips you');
      else if (!state.gear.crampons) spendStamina(1, 'Snow * drags at your boots');
    }
    if (glyph === '+') {
      if (state.gear.ward) state.wardCharge = 1;
      if (regionAt(x, y) !== state.questRegion) {
        say('A cold cairn. The clue was true — this is not the quest cairn. (Ward recharged.)');
      }
    }
    if (glyph === '$' && state.questKey === 'relic') completeQuest();
    if (glyph === '!' && state.questKey === 'curse' && regionAt(x, y) === state.questRegion) completeQuest();
    if (glyph === '>' && state.phase === PHASE_RETURN) {
      state.phase = PHASE_WON;
      state.outcome = `Home through the changed pass in ${state.turn} turns. Quest done, seed ${state.seed}.`;
      say(state.outcome);
    } else if (glyph === '>' && state.phase === PHASE_OUT) {
      say('The home gate. Not yet — the quest lies north, Regions 7-9.');
    }
  }

  /** One keyboard turn: dx,dy in -1..1 (4-way). Returns true if a turn passed. */
  function move(dx, dy) {
    if (state.phase === PHASE_WON || state.phase === PHASE_DEAD || state.encounter) return false;
    const x = player.x + dx;
    const y = player.y + dy;
    if (!inBounds(x, y)) return false;
    const beast = beastAt(x, y);
    if (beast) { startEncounter(beast); return true; }
    const glyph = grid[y][x];
    const gate = GATE_FOR[glyph];
    if (gate && !state.gear[gate]) {
      say(`Barred: ${glyph === '%' ? 'chasm %' : glyph === 'D' ? 'dark cave D' : 'curse runes !'} — needs ${GEAR[gate].name} (Region ${GEAR[gate].region}).`);
      return false;
    }
    if (!passable(x, y)) {
      say(glyph === 'X' ? 'Rockfall X blocks the old way. The pass has changed.' : glyph === '~' ? 'The river ~ is too strong to ford.' : 'No way through there.');
      return false;
    }
    state.turn += 1;
    if (state.turn % 4 === 0) player.stamina = Math.min(player.maxStamina, player.stamina + 1);
    arrive(x, y);
    return true;
  }

  function rest() {
    if (state.encounter || state.phase === PHASE_WON || state.phase === PHASE_DEAD) return false;
    state.turn += 1;
    player.stamina = Math.min(player.maxStamina, player.stamina + 3);
    say('You rest a turn. +3 stamina.');
    return true;
  }

  function eat() {
    if (state.encounter || player.rations <= 0) { if (player.rations <= 0) say('No rations left.'); return false; }
    player.rations -= 1;
    state.turn += 1;
    player.hp = Math.min(player.maxHp, player.hp + 4);
    player.stamina = Math.min(player.maxStamina, player.stamina + 4);
    say('You eat a ration: +4 HP, +4 stamina. One less to feed a beast with.');
    return true;
  }

  // ---- Ordinary encounters: the tactical heart of the game -----------------
  // Intent is telegraphed, every option prints its odds and cost, and how you
  // settle a beast decides what hunts you on the return: killed = safe,
  // fed = an ally digs the scree, sneaked/snared = alive, hungry, relocated.
  function startEncounter(beast) {
    state.encounter = { beastId: beast.id, round: 1 };
    state.opening = false;
    say(`${beast.name} blocks the way! Choose: keys 1-6.`);
  }
  const encounterBeast = () => state.beasts.find((b) => b.id === state.encounter?.beastId) || null;

  function sneakOdds() {
    return 45 + (state.gear.rope ? 25 : 0) + (state.gear.lantern ? 20 : 0);
  }
  function gearTrick() {
    if (state.gear.ward && state.wardCharge > 0) return { id: 'flare', label: 'Ward flare W', detail: 'beast flees for good; spends ward charge (cairn recharges)' };
    if (state.gear.rope) return { id: 'snare', label: 'Rope snare R', detail: 'bind it and pass; it lives, angry, and will hunt the return' };
    if (state.gear.lantern) return { id: 'blind', label: 'Lantern blind L', detail: 'it loses its turn; you gain an Opening' };
    return null;
  }

  /** The options exactly as the panel prints them: label, odds, cost, enabled. */
  function encounterOptions() {
    const beast = encounterBeast();
    if (!beast) return [];
    const hit = state.opening ? 95 : 75;
    const dmg = state.opening ? 4 : 3;
    const feedCost = beast.great ? 2 : 1;
    const trick = gearTrick();
    return [
      { id: 'strike', label: 'Strike', enabled: true,
        detail: `${hit}% to hit for ${dmg}${state.opening ? ' (Opening!)' : ''}; vs GUARD half damage + counter 2` },
      { id: 'sidestep', label: 'Sidestep / feint', enabled: player.stamina > 0,
        detail: `cost 1 stamina; dodges LUNGE/POUNCE, gains Opening${state.gear.crampons ? '; crampons refund the stamina' : ''}` },
      { id: 'feed', label: `Feed ${feedCost} ration${feedCost > 1 ? 's' : ''}`, enabled: player.rations >= feedCost,
        detail: player.rations >= feedCost ? 'it leaves fed — on the return it digs the scree safe for you' : `you carry ${player.rations}; a ration eaten (E) is +4 HP instead` },
      { id: 'sneak', label: 'Sneak past on the scree', enabled: !beast.great,
        detail: beast.great ? 'no sneaking past the Great Beast — drive it out' : `${sneakOdds()}% (${[state.gear.rope && 'rope +25', state.gear.lantern && 'lantern +20'].filter(Boolean).join(', ') || 'bare: gear raises this'}); fail = 2 damage, it lives hungry for the return` },
      trick
        ? { ...trick, enabled: true }
        : { id: 'trick', label: 'Gear trick', enabled: false, detail: 'no gear yet — rope R, lantern L or ward W each unlock a trick here' },
      { id: 'retreat', label: 'Retreat', enabled: true, detail: 'step back, cost 1 stamina; the beast keeps its ground' },
    ];
  }

  function endEncounter(resolution) {
    const beast = encounterBeast();
    state.encounter = null;
    state.opening = false;
    if (!beast) return;
    if (resolution === 'killed') { beast.alive = false; state.stats.killed += 1; say(`${beast.name} is dead. The return pass will be safer for it.`); }
    if (resolution === 'fed') { beast.alive = false; beast.fed = true; state.stats.fed += 1; say(`${beast.name} eats, and lets you pass. It will remember this on the way home.`); }
    if (resolution === 'fled') { beast.alive = false; state.stats.fled += 1; say(`${beast.name} flees into the rocks.`); }
    if (resolution === 'sneaked') { state.stats.sneaked += 1; say(`You slip past ${beast.name}. Alive and hungry, it will hunt the return pass.`); }
    if (resolution === 'snared') { state.stats.sneaked += 1; say(`${beast.name} thrashes in your snare. It will chew free — and hunt the return.`); }
    if (resolution !== 'retreat' && state.phase !== PHASE_DEAD) arrive(beast.x, beast.y);
    if (beast.great && ['killed', 'fed', 'fled'].includes(resolution)) completeQuest();
  }

  function beastActs(beast) {
    if (state.phase === PHASE_DEAD || !state.encounter) return;
    const intent = INTENTS[beast.intent];
    if (intent.damage > 0) hurt(intent.damage, `${beast.name} ${intent.label} hits`);
    else if (beast.intent === 'watch') say(`${beast.name} watches, hungry. Feeding it now would end this.`);
    else say(`${beast.name} guards, waiting for your mistake.`);
    if (beast.intent === 'pounce') spendStamina(2, 'Pounce knocks the wind out');
    beast.intent = pick(random, Object.keys(INTENTS));
  }

  /** Resolve one chosen encounter option by id. Returns true if it was legal. */
  function choose(id) {
    const beast = encounterBeast();
    if (!beast) return false;
    const option = encounterOptions().find((o) => o.id === id);
    if (!option || !option.enabled) { say('That choice is not open to you.'); return false; }
    state.turn += 1;
    state.encounter.round += 1;
    const intent = beast.intent;

    if (id === 'retreat') {
      spendStamina(1, 'Retreat');
      say(`You back away from ${beast.name}.`);
      endEncounter('retreat');
      return true;
    }
    if (id === 'feed') {
      player.rations -= beast.great ? 2 : 1;
      endEncounter('fed');
      return true;
    }
    if (id === 'flare') {
      state.wardCharge = 0;
      endEncounter('fled');
      return true;
    }
    if (id === 'snare') { endEncounter('snared'); return true; }
    if (id === 'sneak') {
      if (rollPct(random, sneakOdds())) { endEncounter('sneaked'); return true; }
      hurt(2, `Scree shifts — ${beast.name} catches you`);
      beast.intent = 'lunge';
      if (state.encounter) say(`${beast.name} now means to LUNGE. Sidestep, strike first, or feed it.`);
      return true;
    }
    if (id === 'blind') {
      state.opening = true;
      say('Lantern light in its eyes: it loses its turn. You have an Opening.');
      beast.intent = pick(random, Object.keys(INTENTS));
      return true;
    }
    if (id === 'sidestep') {
      spendStamina(state.gear.crampons ? 0 : 1, 'Sidestep');
      state.opening = true;
      if (intent === 'lunge' || intent === 'pounce') say(`You sidestep the ${INTENTS[intent].label}. Opening! Next strike 95% for 4.`);
      else say('You feint wide. Opening! Next strike 95% for 4.');
      beast.intent = intent === 'guard' ? 'lunge' : pick(random, Object.keys(INTENTS));
      return true;
    }
    if (id === 'strike') {
      const hitPct = state.opening ? 95 : 75;
      let dmg = state.opening ? 4 : 3;
      state.opening = false;
      if (rollPct(random, hitPct)) {
        if (intent === 'guard') { dmg = Math.ceil(dmg / 2); beast.hp -= dmg; say(`Strike hits the guard for ${dmg}. It counters!`); hurt(2, `${beast.name} counter`); }
        else { beast.hp -= dmg; say(`Strike hits for ${dmg}. ${beast.name} HP ${Math.max(0, beast.hp)}/${beast.maxHp}.`); }
      } else say(`Strike misses (${hitPct}% was not a promise).`);
      if (beast.hp <= 0) { endEncounter('killed'); return true; }
      if (state.encounter) beastActs(beast);
      return true;
    }
    return false;
  }

  return { state, move, rest, eat, choose, encounterOptions, passable, beastAt, regionAt };
}
