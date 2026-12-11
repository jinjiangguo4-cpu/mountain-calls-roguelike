// shots.js — screenshot scenes behind ?shot=start|encounter|return|end.
// Each scene plays the real game forward with the real move/choose actions,
// steered by a simple pathfinder, so a screenshot is a frame a player could
// truly reach on that seed — never a mocked-up state.
import { GRID } from './config.js';
import { PHASE_RETURN, PHASE_WON, regionAt } from './world.js';

const COST = { '.': 1, '=': 1, ',': 2, ':': 3, '*': 4, '%': 3, D: 2, '!': 2 };

/** Cheapest next step toward (tx,ty) over ground the player can actually enter. */
function nextStep(world, tx, ty) {
  const { state } = world;
  const key = (x, y) => y * GRID.width + x;
  const dist = new Map([[key(state.player.x, state.player.y), 0]]);
  const prev = new Map();
  const queue = [[0, state.player.x, state.player.y]];
  while (queue.length > 0) {
    queue.sort((a, b) => a[0] - b[0]);
    const [cost, x, y] = queue.shift();
    if (x === tx && y === ty) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= GRID.width || ny >= GRID.height) continue;
      const beast = world.beastAt(nx, ny);
      if (!beast && !world.passable(nx, ny)) continue;
      const step = cost + (COST[state.grid[ny][nx]] ?? 2) + (beast ? 6 : 0);
      if (step < (dist.get(key(nx, ny)) ?? Infinity)) {
        dist.set(key(nx, ny), step);
        prev.set(key(nx, ny), [x, y]);
        queue.push([step, nx, ny]);
      }
    }
  }
  if (!prev.has(key(tx, ty)) && !(state.player.x === tx && state.player.y === ty)) return null;
  let [x, y] = [tx, ty];
  while (prev.has(key(x, y))) {
    const [px, py] = prev.get(key(x, y));
    if (px === state.player.x && py === state.player.y) return [x - px, y - py];
    [x, y] = [px, py];
  }
  return null;
}

/** Settle an open encounter the way a careful player would: feed, else feint+strike. */
function settleEncounter(world) {
  for (let guard = 0; guard < 40 && world.state.encounter; guard += 1) {
    const options = world.encounterOptions();
    const byId = Object.fromEntries(options.map((o) => [o.id, o]));
    if (world.state.player.hp <= 4 && world.state.player.rations > 2) { world.eat(); continue; }
    if (byId.feed?.enabled && world.state.player.rations >= 2) { world.choose('feed'); continue; }
    if (!world.state.opening && byId.sidestep?.enabled) { world.choose('sidestep'); continue; }
    world.choose('strike');
  }
}

/** Walk to (tx,ty) with real turns. Stops early if stopAtEncounter and a beast blocks. */
export function driveTo(world, tx, ty, stopAtEncounter = false) {
  for (let guard = 0; guard < 600; guard += 1) {
    const { state } = world;
    if (state.phase === PHASE_WON) return true;
    if (state.player.x === tx && state.player.y === ty) return true;
    if (state.encounter) {
      if (stopAtEncounter) return true;
      settleEncounter(world);
      continue;
    }
    if (state.player.stamina === 0) { world.rest(); continue; }
    if (state.player.hp <= 3 && state.player.rations > 0) { world.eat(); continue; }
    const step = nextStep(world, tx, ty);
    if (!step) return false;
    world.move(step[0], step[1]);
  }
  return false;
}

function gearSpot(world, key) {
  const spot = world.state.gearOnMap[key];
  return [spot.x, spot.y];
}

function questSpot(world) {
  const { state } = world;
  const great = state.beasts.find((b) => b.great);
  if (great) return [great.x, great.y];
  for (let y = 0; y < GRID.height; y += 1)
    for (let x = 0; x < GRID.width; x += 1)
      if (regionAt(x, y) === state.questRegion && (state.grid[y][x] === '$' || state.grid[y][x] === '!'))
        return [x, y];
  return [19, 3];
}

/** Play the outbound quest honestly: gear first (rope, lantern, ward), then the cairn. */
function playQuest(world) {
  for (const key of ['rope', 'lantern', 'ward', 'crampons']) {
    const [gx, gy] = gearSpot(world, key);
    driveTo(world, gx, gy);
  }
  const [qx, qy] = questSpot(world);
  driveTo(world, qx, qy);
  return world.state.phase === PHASE_RETURN;
}

/** Stage a named scene on a fresh world. Unknown names stage the start. */
export function stageShot(name, world) {
  if (name === 'encounter') {
    const [rx, ry] = gearSpot(world, 'rope');
    driveTo(world, rx, ry);            // rope in hand: sneak odds and snare show
    const bridge = world.state.beasts[0];
    driveTo(world, bridge.x, bridge.y, true); // stop with the choice on screen
    return;
  }
  if (name === 'return') {
    playQuest(world);
    driveTo(world, 25, 12);            // stand east of the rockfall-sealed bridge
    return;
  }
  if (name === 'end') {
    playQuest(world);
    driveTo(world, 1, 22);             // home through the changed pass
    return;
  }
  driveTo(world, 9, 20);               // start: a few turns up the valley trail
}
