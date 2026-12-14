// Emberfall Tactics — engine: seeded RNG, grid queries, movement (Dijkstra),
// line of sight, combat maths and the enemy AI brain. Pure logic, no drawing.

import { COLS, ROWS, TERRAIN, HEROES, FOES, MAPS } from './data.js';

// Deterministic RNG so a seed always replays the same battle (and screenshots stage cleanly).
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

let nextId = 1;
function makeUnit(spec, side, x, y) {
  return {
    id: nextId++, side, key: spec.key || spec.name, name: spec.name,
    title: spec.title || spec.name, x, y, px: x, py: y, // px/py = drawn position (tweened)
    hp: spec.hp, maxHp: spec.hp, atk: spec.atk, def: spec.def,
    move: spec.move, range: spec.range, hit: spec.hit, crit: spec.crit,
    color: spec.color, cloak: spec.cloak, weapon: spec.weapon, boss: !!spec.boss,
    ability: spec.ability || null, blurb: spec.blurb || '',
    moved: false, acted: false, done: false, cd: 0,
    shield: 0, burn: 0, poison: 0, brace: 0, kills: 0, damageDealt: 0,
    flash: 0, lunge: 0, lungeDx: 0, lungeDy: 0, dead: false, deathT: 0,
  };
}

export function newBattle(mapIndex, seed) {
  const map = MAPS[mapIndex];
  const units = [];
  HEROES.forEach((spec, i) => {
    const [x, y] = map.deploy[i];
    units.push(makeUnit(spec, 'player', x, y));
  });
  for (const [foeKey, x, y] of map.foes) {
    const spec = { ...FOES[foeKey], key: foeKey };
    units.push(makeUnit(spec, 'enemy', x, y));
  }
  return {
    mapIndex, map, units, turn: 1, phase: 'player', // player | enemy | won | lost
    rng: mulberry32(seed), seed,
    selectedId: null, hover: null, cursor: { x: 1, y: 2 },
    mode: 'select', // select | ability
    log: [], floaters: [], particles: [], shake: 0, banner: null, bannerT: 0,
    stats: { kills: 0, losses: 0, damage: 0, heals: 0 },
    aiQueue: [], aiTimer: 0, busy: false, time: 0,
  };
}

export const tileAt = (state, x, y) => state.map.rows[y][x];
export const terrainAt = (state, x, y) => TERRAIN[tileAt(state, x, y)];
export const unitAt = (state, x, y) =>
  state.units.find(u => !u.dead && u.x === x && u.y === y) || null;
export const alive = (state, side) => state.units.filter(u => !u.dead && u.side === side);

// Dijkstra over terrain costs. Enemy-occupied tiles block; friendly tiles can be
// passed through but not stopped on. Returns Map key -> {x,y,cost,prev}.
export function reachable(state, unit) {
  const start = key(unit.x, unit.y);
  const best = new Map([[start, { x: unit.x, y: unit.y, cost: 0, prev: null }]]);
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const terr = terrainAt(state, nx, ny);
      if (!terr.pass) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + terr.move;
      if (cost > unit.move) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { x: nx, y: ny, cost, prev: key(cur.x, cur.y) });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Cannot end on an occupied tile (other than your own start).
  for (const [k, node] of [...best]) {
    const occ = unitAt(state, node.x, node.y);
    if (occ && occ.id !== unit.id) best.delete(k);
  }
  return best;
}

export function pathTo(reach, x, y) {
  const path = [];
  let node = reach.get(key(x, y));
  while (node) { path.unshift({ x: node.x, y: node.y }); node = node.prev ? reach.get(node.prev) : null; }
  return path;
}

// Bresenham line; walls block sight (endpoints never block their own shot).
export function hasLineOfSight(state, a, b) {
  let x0 = a.x, y0 = a.y;
  const dx = Math.abs(b.x - x0), dy = Math.abs(b.y - y0);
  const sx = x0 < b.x ? 1 : -1, sy = y0 < b.y ? 1 : -1;
  let err = dx - dy;
  for (let guard = 0; guard < 64; guard++) {
    if (x0 === b.x && y0 === b.y) return true;
    if (!(x0 === a.x && y0 === a.y) && terrainAt(state, x0, y0).blocks) return false;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x0 += sx; }
    if (e2 < dx) { err += dx; y0 += sy; }
  }
  return true;
}

export function canAttack(state, attacker, target) {
  if (!target || target.dead || attacker.side === target.side) return false;
  const d = dist(attacker, target);
  if (d < attacker.range[0] || d > attacker.range[1]) return false;
  return hasLineOfSight(state, attacker, target);
}

// Tiles a unit could attack from where it stands (for the red overlay).
export function attackTiles(state, unit) {
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
    if (d >= unit.range[0] && d <= unit.range[1] && hasLineOfSight(state, unit, { x, y }))
      tiles.push({ x, y });
  }
  return tiles;
}

// The full combat forecast the UI shows before you commit: hit %, damage,
// crit chance, and whether the defender can counter (and for how much).
export function forecast(state, attacker, defender) {
  const atkTerr = tileAt(state, attacker.x, attacker.y);
  const defTerr = terrainAt(state, defender.x, defender.y);
  let hit = attacker.hit - defTerr.evade - (defender.brace > 0 ? 20 : 0);
  let dmg = attacker.atk - defender.def;
  if (atkTerr === '^') { hit += 15; dmg += 2; }
  if (tileAt(state, defender.x, defender.y) === '^') hit -= 5;
  hit = Math.max(35, Math.min(98, hit));
  dmg = Math.max(1, dmg);
  const counter = canAttack(state, defender, attacker)
    ? (() => {
        const c = forecastRaw(state, defender, attacker);
        return { hit: c.hit, dmg: Math.max(1, Math.floor(c.dmg * 0.7)) };
      })()
    : null;
  return { hit, dmg, crit: attacker.crit, counter, kills: dmg >= defender.hp + defender.shield };
}
function forecastRaw(state, attacker, defender) {
  const atkTerr = tileAt(state, attacker.x, attacker.y);
  const defTerr = terrainAt(state, defender.x, defender.y);
  let hit = attacker.hit - defTerr.evade - (defender.brace > 0 ? 20 : 0);
  let dmg = attacker.atk - defender.def;
  if (atkTerr === '^') { hit += 15; dmg += 2; }
  return { hit: Math.max(35, Math.min(98, hit)), dmg: Math.max(1, dmg) };
}

// Apply damage through shield first. Returns {dealt, killed}.
export function applyDamage(state, target, amount, source) {
  let left = amount;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, left);
    target.shield -= absorbed; left -= absorbed;
  }
  target.hp -= left;
  target.flash = 1;
  if (source) { source.damageDealt += amount; if (source.side === 'player') state.stats.damage += amount; }
  let killed = false;
  if (target.hp <= 0 && !target.dead) {
    target.hp = 0; target.dead = true; target.deathT = 0; killed = true;
    if (source) source.kills++;
    if (target.side === 'enemy') state.stats.kills++; else state.stats.losses++;
  }
  return { dealt: amount, killed };
}

// Resolve one attack (with optional counter). Emits events the UI animates:
// {type:'hit'|'miss'|'crit'|'counter'|'death', ...}. Caller handles visuals.
export function resolveAttack(state, attacker, defender, events, allowCounter = true) {
  const f = forecast(state, attacker, defender);
  const roll = state.rng() * 100;
  attacker.lunge = 1;
  attacker.lungeDx = Math.sign(defender.x - attacker.x);
  attacker.lungeDy = Math.sign(defender.y - attacker.y);
  if (roll >= f.hit) {
    events.push({ type: 'miss', attacker, defender, why: missReason(state, defender) });
  } else {
    const crit = state.rng() * 100 < f.crit;
    const dmg = crit ? Math.round(f.dmg * 1.6) : f.dmg;
    const res = applyDamage(state, defender, dmg, attacker);
    events.push({ type: crit ? 'crit' : 'hit', attacker, defender, dmg, killed: res.killed });
    if (attacker.key === 'hexer' && !defender.dead) defender.burn = Math.max(defender.burn, 2);
    if (res.killed) events.push({ type: 'death', unit: defender });
  }
  if (allowCounter && !defender.dead && canAttack(state, defender, attacker)) {
    const cf = forecast(state, defender, attacker);
    const croll = state.rng() * 100;
    defender.lunge = 1;
    defender.lungeDx = Math.sign(attacker.x - defender.x);
    defender.lungeDy = Math.sign(attacker.y - defender.y);
    if (croll >= cf.hit) {
      events.push({ type: 'counter-miss', attacker: defender, defender: attacker });
    } else {
      const dmg = Math.max(1, Math.floor(cf.dmg * 0.7));
      const res = applyDamage(state, attacker, dmg, defender);
      events.push({ type: 'counter', attacker: defender, defender: attacker, dmg, killed: res.killed });
      if (res.killed) events.push({ type: 'death', unit: attacker });
    }
  }
  return events;
}

function missReason(state, defender) {
  const t = tileAt(state, defender.x, defender.y);
  if (t === 'f') return 'the pines swallowed the blow';
  if (t === 'r') return 'broken stone turned it aside';
  if (defender.brace > 0) return 'the shield wall held';
  return 'it whistled past';
}

// Status ticks at the start of a side's phase. Returns event list for floaters/log.
export function tickStatuses(state, side) {
  const events = [];
  for (const u of alive(state, side)) {
    if (u.burn > 0) {
      const res = applyDamage(state, u, 3, null);
      events.push({ type: 'burn', unit: u, dmg: 3, killed: res.killed });
      u.burn--;
    }
    if (!u.dead && u.poison > 0) {
      const res = applyDamage(state, u, 4, null);
      events.push({ type: 'poison', unit: u, dmg: 4, killed: res.killed });
      u.poison--;
    }
    if (u.brace > 0) u.brace--;
    if (u.cd > 0) u.cd--;
  }
  return events;
}

export function checkEnd(state) {
  const heroes = alive(state, 'player');
  const foes = alive(state, 'enemy');
  const bossDown = state.units.some(u => u.boss && u.dead);
  if (heroes.length === 0) { state.phase = 'lost'; return 'lost'; }
  if (foes.length === 0 || bossDown) { state.phase = 'won'; return 'won'; }
  return null;
}

// ---- Enemy AI ------------------------------------------------------------
// Each foe scores every tile it can reach: can it attack from there, how good
// is the target (low HP, squishy, already hurt), terrain safety, and distance
// to the nearest hero. Then it moves and attacks the best target in range.
export function planEnemyMove(state, foe) {
  const heroes = alive(state, 'player');
  if (!heroes.length) return null;
  const reach = reachable(state, foe);
  let best = null;
  for (const node of reach.values()) {
    const ghost = { ...foe, x: node.x, y: node.y };
    let score = -node.cost * 0.6;
    const terr = tileAt(state, node.x, node.y);
    if (terr === 'f' || terr === 'r') score += 6;         // take cover
    if (terr === '^') score += 8;                          // take the high ground
    let target = null, targetScore = -Infinity;
    for (const hero of heroes) {
      if (!canAttack(state, ghost, hero)) continue;
      const f = forecast(state, ghost, hero);
      let s = f.dmg * (f.hit / 100) * 2;
      if (f.kills) s += 60;                                // finish them
      s += (1 - hero.hp / hero.maxHp) * 18;                // focus the wounded
      if (hero.key === 'cleric' || hero.key === 'mage' || hero.key === 'archer') s += 10; // squishies first
      if (f.counter) s -= f.counter.dmg * 0.8;             // respect the counter
      if (s > targetScore) { targetScore = s; target = hero; }
    }
    if (target) score += 100 + targetScore;
    else {
      const nearest = Math.min(...heroes.map(h => Math.abs(h.x - node.x) + Math.abs(h.y - node.y)));
      score -= nearest * 4;
      // Ranged foes keep their distance instead of walking into melee.
      if (foe.range[0] > 1 && nearest <= 1) score -= 25;
    }
    if (!best || score > best.score) best = { x: node.x, y: node.y, target, score, reach };
  }
  return best;
}

export function starsFor(state) {
  if (state.phase !== 'won') return 0;
  let stars = 1;
  if (state.stats.losses === 0) stars++;
  if (state.turn <= 8) stars++;
  return stars;
}

export function scoreFor(state) {
  const hpLeft = alive(state, 'player').reduce((s, u) => s + u.hp, 0);
  return Math.max(0, state.stats.kills * 300 + hpLeft * 12 + state.stats.damage * 4
    - (state.turn - 1) * 90 - state.stats.losses * 250);
}
