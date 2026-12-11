// render.js — drawing only: the ASCII map on canvas (big, high-contrast glyphs
// on tinted cells, region borders and numbers), and the side panel / overlays
// as DOM text so quest, clue, gear and encounter odds stay legible when shrunk.
import { CELL, CREDITS, GEAR, GEAR_KEYS, GRID, INTENTS, LEGEND, PALETTE, QUESTS } from './config.js';
import { PHASE_DEAD, PHASE_RETURN, PHASE_WON, regionAt } from './world.js';

// glyph -> [foreground, cell background]
const GLYPH_STYLE = {
  '@': ['#ffe45e', '#3a3410'], '>': ['#7ee2a0', '#12351f'], '+': ['#f0abfc', '#33162e'],
  B: ['#ff6b5e', '#3d1712'], '^': ['#aebfd2', '#232c38'], '#': ['#8b93a3', '#1d232e'],
  T: ['#4ade80', '#12271a'], '.': ['#e7c98a', '#2a2113'], ',': ['#6f9e6a', '#16241a'],
  '~': ['#38bdf8', '#0d2a3d'], '=': ['#fbbf24', '#33270d'], ':': ['#d6a35c', '#2c2010'],
  '*': ['#e0f2fe', '#26384a'], '%': ['#c084fc', '#241433'], D: ['#94a3b8', '#05070a'],
  '!': ['#f472b6', '#38101f'], X: ['#fb923c', '#381d08'], '?': ['#fde68a', '#2e2708'],
  $: ['#fde047', '#38300a'], f: ['#a3e635', '#1e2e0d'],
  R: ['#f2c94c', '#38300a'], L: ['#f2c94c', '#38300a'],
  W: ['#f2c94c', '#38300a'], K: ['#f2c94c', '#38300a'],
};

export function drawMap(canvas, state) {
  const ctx = canvas.getContext('2d');
  const { grid, player } = state;
  ctx.fillStyle = PALETTE.backdrop;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold 17px ui-monospace, Menlo, Consolas, monospace`;

  for (let y = 0; y < GRID.height; y += 1) {
    for (let x = 0; x < GRID.width; x += 1) {
      const glyph = grid[y][x];
      const [fg, bg] = GLYPH_STYLE[glyph] || ['#e8eef4', '#161d27'];
      ctx.fillStyle = bg;
      ctx.fillRect(x * CELL.width, y * CELL.height, CELL.width, CELL.height);
      ctx.fillStyle = fg;
      ctx.fillText(glyph, x * CELL.width + CELL.width / 2, y * CELL.height + CELL.height / 2 + 1);
    }
  }
  // Living beasts stand on their ground.
  ctx.font = `bold 19px ui-monospace, Menlo, Consolas, monospace`;
  for (const beast of state.beasts) {
    if (!beast.alive) continue;
    ctx.fillStyle = '#3d1712';
    ctx.fillRect(beast.x * CELL.width, beast.y * CELL.height, CELL.width, CELL.height);
    ctx.fillStyle = beast.great ? '#ff2e1f' : '#ff6b5e';
    ctx.fillText('B', beast.x * CELL.width + CELL.width / 2, beast.y * CELL.height + CELL.height / 2 + 1);
  }
  // The adventurer, ringed so the eye finds @ first.
  const px = player.x * CELL.width;
  const py = player.y * CELL.height;
  ctx.fillStyle = '#3a3410';
  ctx.fillRect(px, py, CELL.width, CELL.height);
  ctx.strokeStyle = PALETTE.player;
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 1, py + 1, CELL.width - 2, CELL.height - 2);
  ctx.fillStyle = PALETTE.player;
  ctx.fillText('@', px + CELL.width / 2, py + CELL.height / 2 + 1);

  // Region borders + numbers: nine regions, readable at a glance.
  ctx.strokeStyle = 'rgba(232,238,244,0.28)';
  ctx.lineWidth = 1;
  for (const bx of [13, 27]) {
    ctx.beginPath(); ctx.moveTo(bx * CELL.width, 0); ctx.lineTo(bx * CELL.width, GRID.height * CELL.height); ctx.stroke();
  }
  for (const by of [8, 16]) {
    ctx.beginPath(); ctx.moveTo(0, by * CELL.height); ctx.lineTo(GRID.width * CELL.width, by * CELL.height); ctx.stroke();
  }
  ctx.font = `bold 13px ui-monospace, Menlo, Consolas, monospace`;
  ctx.textAlign = 'left';
  const corners = { 1: [0, 16], 2: [13, 16], 3: [27, 16], 4: [0, 8], 5: [13, 8], 6: [27, 8], 7: [0, 0], 8: [13, 0], 9: [27, 0] };
  for (const [region, [cx, cy]] of Object.entries(corners)) {
    ctx.fillStyle = 'rgba(13,17,23,0.82)';
    ctx.fillRect(cx * CELL.width, cy * CELL.height, 30, 17);
    ctx.fillStyle = Number(region) === state.questRegion ? '#f0abfc' : '#cbd5e1';
    ctx.fillText(`R${region}`, cx * CELL.width + 3, cy * CELL.height + 9);
  }
}

const esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const bar = (value, max, color) =>
  `<span class="bar"><span style="width:${Math.max(0, Math.round((value / max) * 100))}%;background:${color}"></span></span>`;

function gearRows(state) {
  return GEAR_KEYS.map((key) => {
    const gear = GEAR[key];
    if (state.gear[key]) {
      const charge = key === 'ward' ? ` (charge ${state.wardCharge})` : '';
      return `<div class="gear owned">✓ <b>${gear.glyph} ${gear.name}</b>${charge}<br><small>${gear.ground}; ${gear.fight}</small></div>`;
    }
    return `<div class="gear missing">· ${gear.glyph} ${gear.name} — in Region ${gear.region}<br><small>${gear.ground}</small></div>`;
  }).join('');
}

function regionGrid(state) {
  const here = regionAt(state.player.x, state.player.y);
  const cells = [7, 8, 9, 4, 5, 6, 1, 2, 3].map((region) => {
    const cls = region === here ? 'here' : region === state.questRegion ? 'quest' : '';
    const mark = region === here ? '@' : region === state.questRegion ? '★' : '';
    return `<span class="rcell ${cls}">${region}${mark}</span>`;
  }).join('');
  return `<div class="rgrid">${cells}</div>`;
}

/** Side panel: seed, region, quest, true clue, gear, status, legend, log. */
export function panelHTML(state) {
  const region = regionAt(state.player.x, state.player.y);
  const quest = QUESTS[state.questKey];
  const phaseLine = state.phase === PHASE_RETURN
    ? '<div class="phase return">RETURN — the pass has changed: rockfall X, river risen. Get home to &gt;.</div>'
    : state.phase === PHASE_WON ? '<div class="phase won">RUN COMPLETE — home.</div>'
    : state.phase === PHASE_DEAD ? '<div class="phase dead">RUN ENDED — death.</div>'
    : '<div class="phase">OUTBOUND — cross the pass, do the quest, come home.</div>';
  const legend = LEGEND.map(([glyph, name]) => `<span><b>${esc(glyph)}</b> ${name}</span>`).join(' ');
  const log = state.log.slice(-2).map((line) => `<div>${esc(line)}</div>`).join('');
  return `
    <div class="seedline">Seed <b>${esc(state.seed)}</b> · Turn ${state.turn} · Region <b>${region}/9</b> ${esc(state.regionNames[region - 1])}</div>
    ${phaseLine}
    <h2>Quest</h2>
    <div class="quest">${quest.title} — Region ${state.questRegion} ★</div>
    <div class="clue">${esc(state.clue)}</div>
    <h2>Gear (shapes your choices)</h2>
    ${gearRows(state)}
    <h2>You @</h2>
    <div class="status">HP ${state.player.hp}/${state.player.maxHp} ${bar(state.player.hp, state.player.maxHp, '#ff6b5e')}
      Stamina ${state.player.stamina}/${state.player.maxStamina} ${bar(state.player.stamina, state.player.maxStamina, '#7ee2a0')}
      Rations <b>${state.player.rations}</b> (E eat +4 HP)</div>
    <h2>Nine regions</h2>
    ${regionGrid(state)}
    <div class="legend">${legend}</div>
    <h2>Log</h2>
    <div class="log">${log}</div>`;
}

/** Encounter overlay: intent telegraphed, every option with odds and cost. */
export function encounterHTML(state, options) {
  const beast = state.beasts.find((b) => b.id === state.encounter?.beastId);
  if (!beast) return '';
  const intent = INTENTS[beast.intent];
  const intentLine = state.gear.lantern
    ? `Intent (lantern L reads it exactly): <b class="danger">${intent.label}</b>${intent.damage ? ` — ${intent.damage} damage if it lands` : ' — no damage this turn'}`
    : `Intent: <i>${intent.hint}</i> <small>(a lantern L would read it exactly)</small>`;
  const rows = options.map((option, index) => `
    <div class="option ${option.enabled ? '' : 'disabled'}">
      <span class="key">${index + 1}</span> <b>${esc(option.label)}</b>
      <span class="detail">${esc(option.detail)}</span>
    </div>`).join('');
  return `<div class="card encounter">
    <h1>${esc(beast.name)} <span class="bhp">HP ${Math.max(0, beast.hp)}/${beast.maxHp}</span></h1>
    <div class="intent">${intentLine}${state.opening ? ' · <b class="good">You have an Opening!</b>' : ''}</div>
    <div class="you">You: HP ${state.player.hp}/${state.player.maxHp} · Stamina ${state.player.stamina} · Rations ${state.player.rations}
      · Gear: ${GEAR_KEYS.filter((k) => state.gear[k]).map((k) => GEAR[k].name).join(', ') || 'none yet'}</div>
    ${rows}
    <div class="foot">Press 1-6. How you settle this beast decides the return journey.</div>
  </div>`;
}

/** Run-end overlay: outcome, quest, seed and the choices that shaped the run. */
export function endHTML(state) {
  const won = state.phase === PHASE_WON;
  const s = state.stats;
  return `<div class="card end ${won ? 'won' : 'dead'}">
    <h1>${won ? 'THE MOUNTAIN LETS YOU HOME' : 'THE MOUNTAIN KEEPS YOU'}</h1>
    <div class="outcome">${esc(state.outcome)}</div>
    <div class="summary">Quest: ${QUESTS[state.questKey].title} (Region ${state.questRegion}) · Seed ${esc(state.seed)} · Turns ${state.turn}<br>
    Beasts killed ${s.killed} · fed ${s.fed} · sneaked/snared ${s.sneaked} · fled ${s.fled} · Gear found ${s.gearFound}/4<br>
    HP ${state.player.hp}/${state.player.maxHp} · Rations left ${state.player.rations}</div>
    <div class="foot">Press N for a new seed, R to retry this mountain.</div>
  </div>`;
}

export function creditsHTML() {
  return `Credits: ${CREDITS} · Move: arrows / WASD · Rest: . · Eat: E · Encounter: 1-6 · New seed: N · Retry: R`;
}
