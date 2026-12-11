// main.js — boot and wiring: read ?seed= / ?shot=, build the world, paint map
// + panel + overlay after every turn, and route keyboard actions into rules.
// ?seed=N (or a word) fixes the mountain; ?shot=start|encounter|return|end
// stages that scene through real play and sets window.__shotReady.
import { createRandom, seedFromString } from './random.js';
import { createWorld, PHASE_DEAD, PHASE_WON } from './world.js';
import { createInput, optionIdAt } from './input.js';
import { creditsHTML, drawMap, encounterHTML, endHTML, panelHTML } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = params.get('seed');
const seed = seedParam === null
  ? Math.floor(Math.random() * 100000)
  : (/^-?\d+$/.test(seedParam) ? Number.parseInt(seedParam, 10) : seedFromString(seedParam));

const canvas = document.getElementById('map');
const panel = document.getElementById('panel');
const overlay = document.getElementById('overlay');
const status = document.getElementById('status');
document.getElementById('credits').textContent = creditsHTML();

let world = createWorld(createRandom(seed), seed);

function paint() {
  drawMap(canvas, world.state);
  panel.innerHTML = panelHTML(world.state);
  if (world.state.encounter) {
    overlay.innerHTML = encounterHTML(world.state, world.encounterOptions());
    overlay.hidden = false;
  } else if (world.state.phase === PHASE_WON || world.state.phase === PHASE_DEAD) {
    overlay.innerHTML = endHTML(world.state);
    overlay.hidden = false;
  } else {
    overlay.innerHTML = '';
    overlay.hidden = true;
  }
  const last = world.state.log[world.state.log.length - 1] || '';
  status.textContent = last;
  // Exposed for local play-testing and screenshot verification only.
  window.__mountain = { world, state: world.state };
}

function rebuild(nextSeed) {
  world = createWorld(createRandom(nextSeed), nextSeed);
  const url = new URL(window.location.href);
  url.searchParams.set('seed', String(nextSeed));
  url.searchParams.delete('shot');
  window.history.replaceState(null, '', url);
  paint();
}

if (shot) {
  stageShot(shot, world);
  let painted = 0;
  const paintTwice = () => {
    paint();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paintTwice);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paintTwice);
} else {
  createInput({
    move: (dx, dy) => { world.move(dx, dy); paint(); },
    choose: (index) => {
      const id = optionIdAt(world, index);
      if (id) world.choose(id);
      paint();
    },
    rest: () => { world.rest(); paint(); },
    eat: () => { world.eat(); paint(); },
    newSeed: () => rebuild(Math.floor(Math.random() * 100000)),
    retry: () => rebuild(world.state.seed),
  });
  paint();
}
