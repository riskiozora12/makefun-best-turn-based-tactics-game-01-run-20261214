// Emberfall Tactics — game shell: input (mouse + keyboard), turn flow,
// enemy phase sequencing, abilities, effects, and screenshot staging.
// Rules live in engine.js, drawing in render.js, data in data.js.

import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, MAPS } from './data.js';
import {
  newBattle, reachable, pathTo, attackTiles, canAttack, forecast,
  resolveAttack, applyDamage, tickStatuses, checkEnd, planEnemyMove,
  unitAt, alive, dist, key,
} from './engine.js';
import { draw, tilePx, tilePy, W, H } from './render.js';
import { unlockAudio, toggleMute, isMuted, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seedParam = Number(params.get('seed')) || 20261214;

let state = null;
let undoSnapshot = null;
let endAnnounced = false;

const ui = {
  screen: 'title', mouse: { x: -99, y: -99 }, hover: null, selected: null,
  reach: null, attackTiles: null, path: null, forecast: null,
  mode: 'select', abilityTiles: null, abilityArea: null,
  canUndo: false, hint: null, muted: false, help: false, tutorial: false, buttons: [],
};

function fitCanvas() {
  const scale = Math.min(innerWidth / W, innerHeight / H);
  canvas.style.width = Math.floor(W * scale) + 'px';
  canvas.style.height = Math.floor(H * scale) + 'px';
}
addEventListener('resize', fitCanvas);
fitCanvas();

// ---- helpers ---------------------------------------------------------------
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function logLine(str) {
  state.log.push(str.length > 54 ? str.slice(0, 53) + '…' : str);
  if (state.log.length > 30) state.log.shift();
}
function floater(x, y, str, color = '#fff', size = 21) {
  state.floaters.push({
    x: tilePx(x) + TILE / 2, y: tilePy(y) + 8, str, color, size, life: 1.25,
  });
}
function burst(x, y, colors, n = 16, speed = 130) {
  const cx = tilePx(x) + TILE / 2, cy = tilePy(y) + TILE / 2;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.9);
    state.particles.push({
      x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50,
      r: 1.6 + Math.random() * 3, color: colors[i % colors.length],
      life: 0.55 + Math.random() * 0.5, maxLife: 1,
    });
  }
}
function banner(str) { state.banner = str; state.bannerT = 1.5; }

function refreshSelection() {
  const sel = ui.selected;
  ui.reach = sel && !sel.moved && !sel.done ? reachable(state, sel) : null;
  ui.attackTiles = sel && !sel.acted ? attackTiles(state, sel) : null;
  ui.path = null; ui.forecast = null; ui.abilityArea = null;
  if (sel && ui.hover) {
    const target = unitAt(state, ui.hover.x, ui.hover.y);
    if (ui.mode === 'ability') {
      ui.abilityArea = abilityAreaAt(sel, ui.hover);
      if (target && target.side === 'enemy' && sel.key === 'scout')
        ui.forecast = { target, f: { hit: 100, dmg: 8, crit: 0, counter: null, kills: 8 >= target.hp } };
    } else if (target && target.side === 'enemy' && !sel.acted && canAttack(state, sel, target)) {
      ui.forecast = { target, f: forecast(state, sel, target) };
    } else if (ui.reach && ui.reach.has(key(ui.hover.x, ui.hover.y))
      && !(ui.hover.x === sel.x && ui.hover.y === sel.y)) {
      ui.path = pathTo(ui.reach, ui.hover.x, ui.hover.y);
    }
  }
  ui.canUndo = !!undoSnapshot && state.phase === 'player';
}

function selectUnit(u, silent = false) {
  ui.selected = u; ui.mode = 'select'; ui.abilityTiles = null;
  if (u) {
    state.cursor = { x: u.x, y: u.y };
    if (!silent) sfx.select();
    ui.hint = u.done ? `${u.name} has acted. Tab for the next hero, Space to end the turn.`
      : `${u.name}: blue tile moves · red foe attacks · [2] ${u.ability.name}`;
  }
  refreshSelection();
}

function startBattle(mapIndex, seed = seedParam) {
  state = newBattle(mapIndex, seed);
  ui.screen = 'battle'; ui.help = false; ui.tutorial = !params.get('shot');
  undoSnapshot = null; endAnnounced = false;
  logLine(`${state.map.name} — ${state.map.objective}.`);
  logLine('Your move, commander.');
  banner('▶ YOUR TURN');
  selectUnit(alive(state, 'player')[0], true);
  refreshSelection();
}

// ---- presenting combat events ----------------------------------------------
function presentEvents(events) {
  for (const ev of events) {
    if (ev.type === 'hit' || ev.type === 'crit') {
      floater(ev.defender.x, ev.defender.y, ev.type === 'crit' ? `CRIT ${ev.dmg}!` : `-${ev.dmg}`,
        ev.type === 'crit' ? '#ffd24a' : '#ff8a6a', ev.type === 'crit' ? 27 : 22);
      burst(ev.defender.x, ev.defender.y, ['#ffb08a', '#e05a4a', '#fff2d9'], ev.type === 'crit' ? 26 : 15);
      state.shake = Math.max(state.shake, ev.type === 'crit' ? 0.8 : 0.4);
      logLine(`${ev.attacker.name} hits ${ev.defender.name} for ${ev.dmg}${ev.type === 'crit' ? ' — CRITICAL!' : ''}`);
      if (ev.type === 'crit') sfx.crit(); else sfx.hit();
    } else if (ev.type === 'miss' || ev.type === 'counter-miss') {
      floater(ev.defender.x, ev.defender.y, 'MISS', '#bcd8f2', 19);
      logLine(`${ev.attacker.name} misses ${ev.defender.name} — ${ev.why || 'turned aside'}.`);
      sfx.miss();
    } else if (ev.type === 'counter') {
      floater(ev.defender.x, ev.defender.y, `-${ev.dmg}`, '#ffb08a', 20);
      burst(ev.defender.x, ev.defender.y, ['#ffb08a', '#fff2d9'], 12);
      logLine(`${ev.attacker.name} counters for ${ev.dmg}.`);
      sfx.hurt();
    } else if (ev.type === 'death') {
      floater(ev.unit.x, ev.unit.y, ev.unit.boss ? 'WARDEN FALLS!' : '☠', '#ffd24a', 24);
      burst(ev.unit.x, ev.unit.y, ['#ffd24a', '#ff8a4a', '#8a8175'], 30, 170);
      logLine(`${ev.unit.name} falls!`);
      sfx.death();
    } else if (ev.type === 'burn' || ev.type === 'poison') {
      floater(ev.unit.x, ev.unit.y, ev.type === 'burn' ? `🔥-${ev.dmg}` : `☠-${ev.dmg}`,
        ev.type === 'burn' ? '#ff9a4a' : '#9ae06a', 19);
      logLine(`${ev.unit.name} suffers ${ev.dmg} ${ev.type === 'burn' ? 'burning' : 'poison'} damage.`);
      if (ev.killed) { logLine(`${ev.unit.name} falls!`); sfx.death(); }
    }
  }
}

function afterAction() {
  const ended = checkEnd(state);
  if (ended && !endAnnounced) {
    endAnnounced = true;
    if (ended === 'won') { sfx.victory(); banner('★ VICTORY'); }
    else { sfx.defeat(); banner('☠ DEFEAT'); }
    logLine(ended === 'won' ? 'The field is yours!' : 'The company has fallen…');
  }
  refreshSelection();
}

// ---- player actions ----------------------------------------------------------
function moveSelectedTo(x, y) {
  const sel = ui.selected;
  if (!sel || sel.moved || sel.done || !ui.reach || !ui.reach.has(key(x, y))) return false;
  if (x === sel.x && y === sel.y) return false;
  undoSnapshot = { unit: sel, x: sel.x, y: sel.y };
  sel.x = x; sel.y = y; sel.moved = true;
  state.cursor = { x, y };
  sfx.step(); setTimeout(() => sfx.step(), 120); setTimeout(() => sfx.step(), 240);
  ui.hint = `${sel.name} moved. Attack a red foe, use [2] ${sel.ability.name}, Wait [W], or Undo [U].`;
  refreshSelection();
  return true;
}

function attackWith(sel, target) {
  if (sel.weapon === 'bow') sfx.bow();
  else if (sel.weapon === 'staff' || sel.weapon === 'mace') sfx.spell();
  else sfx.swing();
  const events = resolveAttack(state, sel, target, []);
  sel.acted = true; sel.done = true;
  undoSnapshot = null;
  presentEvents(events);
  selectNextIdle(sel);
  afterAction();
}

function selectNextIdle(after) {
  const idle = alive(state, 'player').filter(u => !u.done && u !== after);
  if (idle.length) selectUnit(idle[0], true);
  else ui.hint = 'Everyone has acted — press Space / END TURN.';
}

function waitUnit(u) {
  if (!u || u.done) return;
  u.done = true; u.acted = true; u.moved = true;
  undoSnapshot = null;
  logLine(`${u.name} holds position.`);
  sfx.confirm();
  selectNextIdle(u);
  refreshSelection();
}

function undoMove() {
  if (!undoSnapshot || state.phase !== 'player') return;
  const { unit, x, y } = undoSnapshot;
  if (unit.acted) return;
  unit.x = x; unit.y = y; unit.moved = false;
  undoSnapshot = null;
  logLine(`${unit.name} steps back.`);
  sfx.cancel();
  selectUnit(unit, true);
}

// ---- abilities ---------------------------------------------------------------
function abilityTilesFor(u) {
  const tiles = [];
  const rangeByKey = { archer: [2, 4], mage: [1, 3], cleric: [0, 3], scout: [1, 1] };
  const range = rangeByKey[u.key];
  if (!range) return tiles;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - u.x) + Math.abs(y - u.y);
    if (d >= range[0] && d <= range[1]) tiles.push({ x, y });
  }
  return tiles;
}
function abilityAreaAt(u, tile) {
  if (u.key !== 'archer' && u.key !== 'mage') return null;
  const area = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = tile.x + dx, y = tile.y + dy;
    if (x >= 0 && y >= 0 && x < COLS && y < ROWS) area.push({ x, y });
  }
  return area;
}

function armAbility() {
  const sel = ui.selected;
  if (!sel || sel.acted || sel.cd > 0 || state.phase !== 'player') return;
  if (sel.key === 'knight') { // Shield Wall is instant, no targeting
    sel.shield += 12; sel.brace = 2; sel.cd = sel.ability.cd;
    sel.acted = true; sel.done = true; undoSnapshot = null;
    floater(sel.x, sel.y, '⛨ SHIELD WALL', '#8cc8ff', 20);
    burst(sel.x, sel.y, ['#8cc8ff', '#fff2d9'], 18, 90);
    logLine(`${sel.name} raises the Shield Wall (+12 shield, braced).`);
    sfx.shield();
    selectNextIdle(sel); afterAction();
    return;
  }
  ui.mode = 'ability';
  ui.abilityTiles = abilityTilesFor(sel);
  ui.hint = `${sel.ability.name}: click a highlighted target. Esc cancels.`;
  sfx.select();
  refreshSelection();
}

function useAbilityAt(x, y) {
  const sel = ui.selected;
  if (!sel || ui.mode !== 'ability') return false;
  const inRange = ui.abilityTiles.some(t => t.x === x && t.y === y);
  if (!inRange) return false;
  const target = unitAt(state, x, y);
  let used = false;
  if (sel.key === 'archer' || sel.key === 'mage') {
    const area = abilityAreaAt(sel, { x, y });
    const victims = alive(state, 'enemy').filter(u => area.some(t => t.x === u.x && t.y === u.y));
    const dmg = sel.key === 'archer' ? 7 : 9;
    for (const t of area) burst(t.x, t.y, sel.key === 'archer' ? ['#d8e6a0', '#7fb069'] : ['#ff9a4a', '#e04a3a', '#ffd24a'], 9, 110);
    state.shake = Math.max(state.shake, 0.55);
    if (sel.key === 'archer') sfx.bow(); else sfx.spell();
    setTimeout(() => sfx.hit(), 90);
    for (const v of victims) {
      const res = applyDamage(state, v, dmg, sel);
      if (sel.key === 'mage' && !v.dead) v.burn = Math.max(v.burn, 2);
      floater(v.x, v.y, `-${dmg}`, '#ffb08a', 22);
      logLine(`${sel.ability.name} hits ${v.name} for ${dmg}${sel.key === 'mage' && !v.dead ? ' and sets them Burning' : ''}.`);
      if (res.killed) presentEvents([{ type: 'death', unit: v }]);
    }
    if (!victims.length) logLine(`${sel.ability.name} scorches empty ground.`);
    used = true;
  } else if (sel.key === 'cleric') {
    if (!target || target.side !== 'player') { ui.hint = 'Dawn Mend needs an ally — click a hero.'; return false; }
    const healed = Math.min(14, target.maxHp - target.hp);
    target.hp += healed; target.burn = 0; target.poison = 0;
    state.stats.heals += healed;
    floater(target.x, target.y, `+${healed} ✦`, '#a8e68a', 23);
    burst(target.x, target.y, ['#a8e68a', '#fff2c9'], 20, 80);
    logLine(`${sel.name} mends ${target.name} for ${healed} and cleanses them.`);
    sfx.heal();
    used = true;
  } else if (sel.key === 'scout') {
    if (!target || target.side !== 'enemy') { ui.hint = 'Viper Fang needs an adjacent foe.'; return false; }
    const res = applyDamage(state, target, 8, sel);
    if (!target.dead) target.poison = Math.max(target.poison, 2);
    floater(target.x, target.y, '-8 ☠', '#9ae06a', 22);
    burst(target.x, target.y, ['#9ae06a', '#5fa8a0'], 16);
    logLine(`${sel.name}'s Viper Fang poisons ${target.name} for 8.`);
    sfx.swing(); setTimeout(() => sfx.hit(), 80);
    if (res.killed) presentEvents([{ type: 'death', unit: target }]);
    // step back one tile away from the victim if free
    const bx = sel.x + Math.sign(sel.x - target.x), by = sel.y + Math.sign(sel.y - target.y);
    if (bx >= 0 && by >= 0 && bx < COLS && by < ROWS && !unitAt(state, bx, by)) { sel.x = bx; sel.y = by; }
    used = true;
  }
  if (!used) return false;
  sel.cd = sel.ability.cd; sel.acted = true; sel.done = true;
  undoSnapshot = null;
  ui.mode = 'select'; ui.abilityTiles = null;
  selectNextIdle(sel);
  afterAction();
  return true;
}

// ---- turn flow ---------------------------------------------------------------
function endTurn() {
  if (state.phase !== 'player') return;
  ui.mode = 'select'; ui.abilityTiles = null; undoSnapshot = null;
  state.phase = 'enemy';
  banner('✦ ENEMY TURN');
  sfx.enemyTurn();
  logLine('— Enemy phase —');
  presentEvents(tickStatuses(state, 'enemy'));
  if (checkEnd(state)) { afterAction(); return; }
  state.aiQueue = alive(state, 'enemy').sort((a, b) => b.move - a.move);
  state.aiTimer = 0.85;
  refreshSelection();
}

function runEnemyStep() {
  const foe = state.aiQueue.shift();
  if (!foe) { beginPlayerTurn(); return; }
  if (foe.dead) { state.aiTimer = 0.12; return; }
  const plan = planEnemyMove(state, foe);
  if (plan && (plan.x !== foe.x || plan.y !== foe.y)) {
    foe.x = plan.x; foe.y = plan.y;
    sfx.step();
  }
  const target = plan && plan.target && !plan.target.dead && canAttack(state, foe, plan.target)
    ? plan.target
    : alive(state, 'player').find(h => canAttack(state, foe, h));
  if (target) {
    if (foe.weapon === 'bow') sfx.bow();
    else if (foe.weapon === 'staff') sfx.spell();
    else sfx.swing();
    presentEvents(resolveAttack(state, foe, target, []));
  } else {
    logLine(`${foe.name} advances.`);
  }
  foe.done = true;
  state.aiTimer = 0.8;
  afterAction();
  if (state.phase === 'enemy' && state.aiQueue.length === 0) state.aiTimer = Math.min(state.aiTimer, 0.55);
}

function beginPlayerTurn() {
  if (state.phase !== 'enemy') return;
  state.turn++;
  state.phase = 'player';
  banner(`▶ YOUR TURN ${state.turn}`);
  sfx.turn();
  logLine(`— Turn ${state.turn}: your move —`);
  presentEvents(tickStatuses(state, 'player'));
  for (const u of alive(state, 'player')) { u.moved = false; u.acted = false; u.done = false; }
  for (const u of alive(state, 'enemy')) u.done = false;
  undoSnapshot = null;
  const first = alive(state, 'player')[0];
  if (first) selectUnit(first, true);
  afterAction();
}

// ---- input -------------------------------------------------------------------
function canvasPos(ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (ev.clientX - rect.left) * (W / rect.width),
    y: (ev.clientY - rect.top) * (H / rect.height),
  };
}
function tileFromPos(p) {
  const x = Math.floor((p.x - BOARD_X) / TILE);
  const y = Math.floor((p.y - BOARD_Y) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

canvas.addEventListener('pointermove', (ev) => {
  ui.mouse = canvasPos(ev);
  const t = tileFromPos(ui.mouse);
  const changed = JSON.stringify(t) !== JSON.stringify(ui.hover);
  ui.hover = t;
  if (t && state) state.cursor = t;
  if (changed && state && ui.screen === 'battle') refreshSelection();
});

canvas.addEventListener('pointerdown', (ev) => {
  unlockAudio();
  ui.mouse = canvasPos(ev);
  const btn = [...ui.buttons].reverse().find(b =>
    !b.disabled && ui.mouse.x >= b.x && ui.mouse.x <= b.x + b.w
    && ui.mouse.y >= b.y && ui.mouse.y <= b.y + b.h);
  if (btn) { handleButton(btn.id); return; }
  if (ui.screen !== 'battle' || !state) return;
  if (ui.help) return;
  const t = tileFromPos(ui.mouse);
  if (!t) return;
  ui.hover = t; state.cursor = t;
  handleTileClick(t.x, t.y);
});

function handleTileClick(x, y) {
  if (state.phase !== 'player') return;
  const clicked = unitAt(state, x, y);
  if (ui.mode === 'ability') {
    if (useAbilityAt(x, y)) return;
    ui.mode = 'select'; ui.abilityTiles = null; sfx.cancel(); refreshSelection();
    return;
  }
  const sel = ui.selected;
  if (sel && clicked && clicked.side === 'enemy' && !sel.acted && canAttack(state, sel, clicked)) {
    attackWith(sel, clicked);
    return;
  }
  if (clicked && clicked.side === 'player') { selectUnit(clicked); return; }
  if (sel && moveSelectedTo(x, y)) return;
  if (clicked && clicked.side === 'enemy') {
    ui.hint = `${clicked.name}: ${clicked.hp} HP, range ${clicked.range[0]}–${clicked.range[1]}. Move a hero into red range to strike.`;
    sfx.cancel();
  }
}

function handleButton(id) {
  unlockAudio();
  if (id.startsWith('map')) { sfx.confirm(); startBattle(Number(id.slice(3))); return; }
  switch (id) {
    case 'endturn': endTurn(); break;
    case 'ability': armAbility(); break;
    case 'wait': waitUnit(ui.selected); break;
    case 'undo': undoMove(); break;
    case 'help': ui.help = true; sfx.select(); break;
    case 'closehelp': ui.help = false; sfx.cancel(); break;
    case 'skiptutorial': ui.tutorial = false; sfx.confirm(); break;
    case 'nextmap': sfx.confirm(); startBattle(Math.min(MAPS.length - 1, state.mapIndex + 1)); break;
    case 'replay': sfx.confirm(); startBattle(state.mapIndex); break;
    case 'title': ui.screen = 'title'; state = null; ui.selected = null; sfx.cancel(); break;
  }
}

addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if ([' ', 'tab', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) ev.preventDefault();
  unlockAudio();
  if (k === 'm') { ui.muted = toggleMute(); return; }
  if (ui.screen === 'title') {
    if (k === '1' || k === 'enter' || k === ' ') startBattle(0);
    if (k === '2') startBattle(1);
    if (k === '3') startBattle(2);
    return;
  }
  if (!state) return;
  if (k === 'h') { ui.help = !ui.help; return; }
  if (ui.help) { if (k === 'escape') ui.help = false; return; }
  if (k === 'r') { startBattle(state.mapIndex); return; }
  if (state.phase === 'won' || state.phase === 'lost') {
    if (k === 'enter' && state.phase === 'won' && state.mapIndex < MAPS.length - 1)
      startBattle(state.mapIndex + 1);
    else if (k === 'enter') startBattle(state.mapIndex);
    return;
  }
  if (state.phase !== 'player') return;
  const cursor = state.cursor;
  if (k === 'tab') {
    const heroes = alive(state, 'player');
    const idx = heroes.findIndex(u => ui.selected && u.id === ui.selected.id);
    const next = heroes.slice(idx + 1).concat(heroes.slice(0, idx + 1)).find(u => !u.done)
      || heroes[(idx + 1) % heroes.length];
    if (next) selectUnit(next);
  } else if (k === ' ' || k === 'e') endTurn();
  else if (k === '2' || k === 'q') armAbility();
  else if (k === 'w' && ev.shiftKey === false && cursor && unitAt(state, cursor.x, cursor.y) === ui.selected && false) { /* reserved */ }
  else if (k === 'arrowup' || k === 'w') moveCursor(0, -1);
  else if (k === 'arrowdown' || k === 's') moveCursor(0, 1);
  else if (k === 'arrowleft' || k === 'a') moveCursor(-1, 0);
  else if (k === 'arrowright' || k === 'd') moveCursor(1, 0);
  else if (k === 'enter') { ui.hover = { ...cursor }; handleTileClick(cursor.x, cursor.y); }
  else if (k === 'u') undoMove();
  else if (k === 'v') waitUnit(ui.selected);
  else if (k === 'escape') {
    if (ui.mode === 'ability') { ui.mode = 'select'; ui.abilityTiles = null; refreshSelection(); }
    else if (ui.tutorial) ui.tutorial = false;
  }
  // W doubles as cursor-up; Wait also lives on its button and V. (documented in help)
});
function moveCursor(dx, dy) {
  state.cursor = {
    x: clamp(state.cursor.x + dx, 0, COLS - 1),
    y: clamp(state.cursor.y + dy, 0, ROWS - 1),
  };
  ui.hover = { ...state.cursor };
  refreshSelection();
}

// ---- update loop ---------------------------------------------------------------
let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const time = now / 1000;
  if (state) {
    state.time += dt;
    state.shake = Math.max(0, state.shake - dt * 2.2);
    state.bannerT = Math.max(0, state.bannerT - dt);
    for (const u of state.units) {
      const speed = 7 * dt;
      u.px += clamp(u.x - u.px, -speed, speed);
      u.py += clamp(u.y - u.py, -speed, speed);
      u.flash = Math.max(0, u.flash - dt * 3);
      u.lunge = Math.max(0, u.lunge - dt * 3.2);
      if (u.dead) u.deathT += dt;
    }
    for (const f of state.floaters) { f.y -= dt * 34; f.life -= dt; }
    state.floaters = state.floaters.filter(f => f.life > 0);
    for (const p of state.particles) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt;
    }
    state.particles = state.particles.filter(p => p.life > 0);
    if (state.phase === 'enemy') {
      state.aiTimer -= dt;
      if (state.aiTimer <= 0) runEnemyStep();
    }
  }
  draw(ctx, state, ui, time);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---- screenshot staging ----------------------------------------------------------
// ?shot=cover|combat|forecast|victory&seed=N builds a deterministic mid-battle
// tableau: real units, real ranges, real forecast — just arranged for the camera.
function place(u, x, y, hp) {
  u.x = x; u.y = y; u.px = x; u.py = y;
  if (hp !== undefined) u.hp = hp;
}
function stageShot(kind) {
  if (kind === 'cover') {
    startBattle(0);
    const [knight, archer, mage, cleric, scout] = state.units.filter(u => u.side === 'player');
    const foes = state.units.filter(u => u.side === 'enemy');
    place(knight, 8, 3, 27); place(archer, 6, 3, 22); place(mage, 4, 6, 17);
    place(cleric, 5, 5, 24); place(scout, 8, 6, 19);
    place(foes[0], 9, 3, 18); place(foes[1], 10, 5, 20); place(foes[2], 11, 2, 14);
    place(foes[3], 12, 7, 30); place(foes[4], 13, 5, 18); place(foes[5], 10, 8, 12);
    scout.poison = 0; foes[0].burn = 2; knight.shield = 8;
    state.turn = 3; state.stats.kills = 0;
    state.log = ['Sella hits Slag Spitter for 8.', 'Ivo sets Ash Brute Burning.',
      'Ash Brute hits Bram for 5 — shield absorbs it.', 'Turn 3: your move, commander.'];
    ui.tutorial = false; state.bannerT = 0;
    selectUnit(archer, true);
    ui.hover = { x: 9, y: 3 }; state.cursor = { x: 9, y: 3 };
    refreshSelection();
    floater(9, 3, '🔥-3', '#ff9a4a', 19);
  } else if (kind === 'combat') {
    startBattle(1);
    const [knight, archer, mage, cleric, scout] = state.units.filter(u => u.side === 'player');
    const foes = state.units.filter(u => u.side === 'enemy');
    place(knight, 5, 4, 30); place(archer, 4, 2, 22); place(mage, 5, 6, 20);
    place(cleric, 3, 7, 21); place(scout, 7, 7, 24);
    place(foes[0], 8, 5, 21); place(foes[1], 9, 6, 15); place(foes[2], 10, 4, 19);
    place(foes[3], 11, 7, 18); place(foes[4], 9, 8, 26); place(foes[5], 12, 8, 20);
    place(foes[6], 12, 3, 11);
    knight.shield = 12; knight.brace = 1;
    state.turn = 4;
    state.log = ['Bram raises the Shield Wall (+12 shield, braced).',
      'Pell poisons Cinder Skirmisher for 8.', 'Turn 4: your move, commander.'];
    ui.tutorial = false; state.bannerT = 0;
    selectUnit(mage, true);
    armAbility();
    ui.hover = { x: 8, y: 6 }; state.cursor = { x: 8, y: 6 };
    refreshSelection();
    burst(8, 5, ['#ff9a4a', '#e04a3a', '#ffd24a'], 22, 130);
    burst(9, 6, ['#ff9a4a', '#ffd24a'], 16, 110);
    floater(8, 5, '-9', '#ffb08a', 23);
    floater(9, 6, '🔥 BURNING', '#ff9a4a', 17);
  } else if (kind === 'forecast') {
    startBattle(2);
    const [knight, archer, mage, cleric, scout] = state.units.filter(u => u.side === 'player');
    const foes = state.units.filter(u => u.side === 'enemy');
    const warden = foes.find(u => u.boss);
    place(knight, 10, 5, 24); place(archer, 9, 4, 22); place(mage, 8, 6, 15);
    place(cleric, 7, 5, 24); place(scout, 10, 7, 18);
    place(warden, 11, 5, 31);
    place(foes[0], 11, 3, 22); place(foes[1], 12, 7, 20); place(foes[2], 12, 3, 19);
    place(foes[3], 13, 6, 12); place(foes[4], 11, 8, 30); place(foes[6], 12, 8, 9);
    place(foes[7], 13, 1, 19);
    knight.shield = 6; warden.burn = 1;
    state.turn = 6;
    state.log = ['Mira mends Bram for 11 and cleanses him.',
      'Sella crits Gloom Hexer for 14 — CRITICAL!', 'Turn 6: the Warden is in reach.'];
    ui.tutorial = false; state.bannerT = 0;
    selectUnit(archer, true);
    ui.hover = { x: 11, y: 5 }; state.cursor = { x: 11, y: 5 };
    refreshSelection();
    floater(11, 5, '♛', '#ffd24a', 22);
  } else if (kind === 'victory') {
    startBattle(0);
    const heroes = state.units.filter(u => u.side === 'player');
    const foes = state.units.filter(u => u.side === 'enemy');
    place(heroes[0], 9, 3, 21); place(heroes[1], 8, 4, 22); place(heroes[2], 7, 6, 14);
    place(heroes[3], 6, 5, 24); place(heroes[4], 10, 6, 17);
    foes.forEach((f, i) => { place(f, 10 + (i % 3), 2 + i); f.dead = true; f.hp = 0; f.deathT = 2; });
    heroes[1].kills = 3; heroes[1].damageDealt = 64;
    heroes[0].kills = 2; heroes[0].damageDealt = 48;
    state.turn = 7; state.stats = { kills: 6, losses: 0, damage: 171, heals: 25 };
    state.phase = 'won'; endAnnounced = true;
    state.log = ['Sella hits Gloom Hexer for 9.', 'Gloom Hexer falls!', 'The field is yours!'];
    ui.tutorial = false; state.bannerT = 0;
    selectUnit(heroes[1], true);
    refreshSelection();
    burst(9, 3, ['#ffd24a', '#ff9a4a', '#a8e68a'], 26, 150);
  }
}

const shot = params.get('shot');
if (shot) stageShot(shot);

// Debug / play-test hook (also handy for curious players in the console).
window.__game = {
  get state() { return state; },
  get ui() { return ui; },
  start: startBattle, endTurn, selectUnit, handleTileClick, armAbility, useAbilityAt,
  stageShot, isMuted,
};
