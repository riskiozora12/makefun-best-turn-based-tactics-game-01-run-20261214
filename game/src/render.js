// Emberfall Tactics — rendering: terrain, procedural unit sprites, range
// overlays, turn-order strip, forecast card, log, title and end screens.
// All art is drawn with canvas paths at runtime; there are no image assets.

import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, TERRAIN, MAPS } from './data.js';
import { tileAt, terrainAt, unitAt, alive, forecast, starsFor, scoreFor } from './engine.js';

export const W = 1280, H = 800;
const PANEL_X = 850, PANEL_W = 408;

const INK = '#f3e9d2', DIM = '#c9b896', FAINT = '#9a8663';
const GOLD = '#e8b25c', RED = '#e05a4a', BLUE = '#5aa7e8', GREEN = '#7fb069';

function hash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) | 0;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}
export const tilePx = (x) => BOARD_X + x * TILE;
export const tilePy = (y) => BOARD_Y + y * TILE;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(ctx, x, y, w, h, fill = 'rgba(32,24,16,0.92)') {
  rr(ctx, x, y, w, h, 10); ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = 'rgba(232,178,92,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
}
function text(ctx, str, x, y, size = 15, color = INK, align = 'left', weight = 'normal', font = 'Georgia, serif') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}
function wrap(ctx, str, x, y, maxW, size = 14, color = DIM, lh = 19) {
  ctx.font = `${size}px Georgia, serif`;
  const words = str.split(' '); let line = '', yy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) { text(ctx, line, x, yy, size, color); line = word; yy += lh; }
    else line = test;
  }
  if (line) { text(ctx, line, x, yy, size, color); yy += lh; }
  return yy;
}

function button(ctx, ui, id, x, y, w, h, label, opts = {}) {
  const hover = ui.mouse.x >= x && ui.mouse.x <= x + w && ui.mouse.y >= y && ui.mouse.y <= y + h;
  const disabled = !!opts.disabled;
  rr(ctx, x, y, w, h, 8);
  ctx.fillStyle = disabled ? 'rgba(70,58,42,0.7)'
    : opts.primary ? (hover ? '#c98a2e' : '#a86f22')
    : hover ? 'rgba(96,72,40,0.95)' : 'rgba(58,44,28,0.95)';
  ctx.fill();
  ctx.strokeStyle = opts.primary ? GOLD : 'rgba(232,178,92,0.5)';
  ctx.lineWidth = hover && !disabled ? 2 : 1.2; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + (opts.sub ? -2 : 5), opts.size || 16,
    disabled ? FAINT : INK, 'center', 'bold');
  if (opts.sub) text(ctx, opts.sub, x + w / 2, y + h / 2 + 16, 11.5, disabled ? FAINT : DIM, 'center');
  ui.buttons.push({ id, x, y, w, h, disabled });
}

// ---- terrain -------------------------------------------------------------
function drawTile(ctx, state, x, y, time) {
  const px = tilePx(x), py = tilePy(y), t = tileAt(state, x, y);
  const pal = state.map.palette;
  const v = hash(x, y);
  ctx.fillStyle = pal.ground[Math.floor(v * 3) % 3];
  ctx.fillRect(px, py, TILE, TILE);
  // mottle
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let i = 0; i < 3; i++) {
    const gx = px + 6 + hash(x, y, i + 1) * (TILE - 14);
    const gy = py + 6 + hash(x, y, i + 7) * (TILE - 14);
    ctx.beginPath(); ctx.ellipse(gx, gy, 5 + hash(x, y, i + 3) * 7, 3.5, hash(x, y, i) * 3, 0, 7); ctx.fill();
  }
  // grass tufts
  ctx.strokeStyle = 'rgba(30,42,18,0.55)'; ctx.lineWidth = 1.4;
  for (let i = 0; i < 4; i++) {
    const gx = px + 5 + hash(x, y, 20 + i) * (TILE - 10);
    const gy = py + 10 + hash(x, y, 30 + i) * (TILE - 14);
    ctx.beginPath();
    ctx.moveTo(gx, gy); ctx.lineTo(gx - 2.5, gy - 6);
    ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 4.5, gy - 7);
    ctx.stroke();
  }
  if (t === '~' || t === '=') {
    ctx.fillStyle = pal.water; ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 12 + i * 17 + Math.sin(time * 1.6 + x * 1.3 + i * 2) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 6, wy);
      ctx.quadraticCurveTo(px + TILE / 2, wy - 5, px + TILE - 6, wy);
      ctx.stroke();
    }
    if (t === '=') { // ford stepping stones
      ctx.fillStyle = '#8d8574';
      for (let i = 0; i < 4; i++) {
        const sx = px + 10 + hash(x, y, 40 + i) * (TILE - 20);
        const sy = py + 9 + i * 13;
        ctx.beginPath(); ctx.ellipse(sx, sy, 9, 5.5, 0.3, 0, 7); ctx.fill();
        ctx.fillStyle = '#a39a86';
        ctx.beginPath(); ctx.ellipse(sx - 2, sy - 1.5, 6, 3.5, 0.3, 0, 7); ctx.fill();
        ctx.fillStyle = '#8d8574';
      }
    }
  }
  if (t === 'f') drawPines(ctx, px, py, x, y);
  if (t === '^') drawCrag(ctx, px, py, x, y);
  if (t === 'r') drawRuins(ctx, px, py, x, y);
  if (t === '#') drawWall(ctx, px, py, x, y);
  ctx.strokeStyle = 'rgba(20,14,8,0.28)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function drawPines(ctx, px, py, x, y) {
  const trees = [[16, 34, 1], [38, 26, 0.8], [28, 46, 0.65]];
  for (const [ox, oy, s] of trees) {
    const tx = px + ox + (hash(x, y, ox) - 0.5) * 6, ty = py + oy;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(tx, ty + 3, 13 * s, 4.5 * s, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#5a3d22'; ctx.fillRect(tx - 2 * s, ty - 6 * s, 4 * s, 8 * s);
    for (let i = 0; i < 3; i++) {
      const wdt = (15 - i * 3.6) * s, top = ty - (12 + i * 9) * s;
      ctx.fillStyle = ['#2e5230', '#38643a', '#437647'][i];
      ctx.beginPath();
      ctx.moveTo(tx - wdt, top + 13 * s); ctx.lineTo(tx, top); ctx.lineTo(tx + wdt, top + 13 * s);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,220,150,0.5)';
    ctx.beginPath(); ctx.arc(tx, ty - 30 * s, 1.8 * s, 0, 7); ctx.fill();
  }
}
function drawCrag(ctx, px, py, x, y) {
  const j = (hash(x, y, 5) - 0.5) * 6;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(px + 29, py + 50, 24, 6, 0, 0, 7); ctx.fill();
  const rock = (cx, base, wdt, hgt, c1, c2) => {
    ctx.fillStyle = c1;
    ctx.beginPath();
    ctx.moveTo(cx - wdt, base); ctx.lineTo(cx + j, base - hgt); ctx.lineTo(cx + wdt, base);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = c2;
    ctx.beginPath();
    ctx.moveTo(cx + j, base - hgt); ctx.lineTo(cx + wdt, base); ctx.lineTo(cx + 2, base);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,246,220,0.85)';
    ctx.beginPath();
    ctx.moveTo(cx + j - 5, base - hgt + 8); ctx.lineTo(cx + j, base - hgt); ctx.lineTo(cx + j + 6, base - hgt + 9);
    ctx.lineTo(cx + j + 1, base - hgt + 5); ctx.closePath(); ctx.fill();
  };
  rock(px + 20, py + 50, 17, 34, '#7d7466', '#655c4e');
  rock(px + 40, py + 52, 14, 24, '#8a8071', '#716657');
  text(ctx, '▲', px + 29, py + 16, 11, 'rgba(255,226,160,0.9)', 'center', 'bold');
}
function drawRuins(ctx, px, py, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(px + 29, py + 50, 23, 6, 0, 0, 7); ctx.fill();
  const stone = (sx, sy, w, h, c) => {
    ctx.fillStyle = c; ctx.fillRect(px + sx, py + sy, w, h);
    ctx.strokeStyle = 'rgba(40,32,20,0.5)'; ctx.lineWidth = 1;
    ctx.strokeRect(px + sx + 0.5, py + sy + 0.5, w - 1, h - 1);
  };
  stone(8, 26, 12, 24, '#9a8f78'); stone(6, 20, 16, 7, '#aca084');
  stone(36, 34, 13, 16, '#8d8271'); stone(34, 29, 17, 6, '#9d927c');
  stone(22, 44, 15, 7, '#857a66');
  ctx.strokeStyle = 'rgba(60,80,40,0.8)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(px + 12, py + 50); ctx.quadraticCurveTo(px + 8, py + 36, px + 14, py + 27); ctx.stroke();
  text(ctx, '⛨', px + 47, py + 15, 12, 'rgba(240,230,200,0.75)', 'center');
}
function drawWall(ctx, px, py, x, y) {
  ctx.fillStyle = '#6e6257'; ctx.fillRect(px + 2, py + 8, TILE - 4, TILE - 12);
  ctx.fillStyle = '#7f7365'; ctx.fillRect(px + 2, py + 8, TILE - 4, 8);
  ctx.strokeStyle = 'rgba(30,24,16,0.65)'; ctx.lineWidth = 1.4;
  for (let rI = 0; rI < 3; rI++) {
    const wy = py + 20 + rI * 12;
    ctx.beginPath(); ctx.moveTo(px + 2, wy); ctx.lineTo(px + TILE - 2, wy); ctx.stroke();
    for (let cI = 0; cI < 3; cI++) {
      const wx = px + 14 + cI * 16 + (rI % 2) * 8;
      ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(wx, wy + 12); ctx.stroke();
    }
  }
  ctx.fillStyle = '#8d8073';
  for (let i = 0; i < 4; i++) ctx.fillRect(px + 3 + i * 14, py + 2, 10, 8);
  ctx.strokeStyle = 'rgba(20,14,8,0.5)'; ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
}

// ---- unit sprites ----------------------------------------------------------
function drawUnit(ctx, state, u, time, ui) {
  const cx = tilePx(u.px) + TILE / 2 + (u.lunge > 0 ? u.lungeDx * 12 * Math.sin(u.lunge * Math.PI) : 0);
  const bob = u.dead ? 0 : Math.sin(time * 2.4 + u.id * 1.7) * 1.6;
  const cy = tilePy(u.py) + TILE / 2 + 4 + bob + (u.lunge > 0 ? u.lungeDy * 12 * Math.sin(u.lunge * Math.PI) : 0);
  const s = u.boss ? 1.28 : 1;
  ctx.save();
  if (u.dead) ctx.globalAlpha = Math.max(0, 1 - u.deathT * 1.4);
  // team ring
  const ringColor = u.side === 'player' ? BLUE : RED;
  ctx.strokeStyle = ringColor; ctx.lineWidth = u.boss ? 3.4 : 2.6;
  ctx.beginPath(); ctx.ellipse(cx, tilePy(u.py) + TILE - 9, 19 * s, 7 * s, 0, 0, 7); ctx.stroke();
  ctx.fillStyle = u.side === 'player' ? 'rgba(90,167,232,0.20)' : 'rgba(224,90,74,0.20)';
  ctx.beginPath(); ctx.ellipse(cx, tilePy(u.py) + TILE - 9, 19 * s, 7 * s, 0, 0, 7); ctx.fill();
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 20 * s, 15 * s, 5 * s, 0, 0, 7); ctx.fill();
  if (u.shield > 0) {
    ctx.strokeStyle = 'rgba(140,200,255,0.85)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(cx, cy - 4 * s, 24 * s, Math.PI * 0.15, Math.PI * 1.85); ctx.stroke();
  }
  const grey = u.side === 'player' && u.done && state.phase === 'player';
  const cloak = grey ? '#5c554b' : u.cloak;
  const main = grey ? '#8a8175' : u.color;
  // cloak / body
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(cx - 13 * s, cy + 20 * s);
  ctx.quadraticCurveTo(cx - 15 * s, cy - 6 * s, cx - 7 * s, cy - 13 * s);
  ctx.lineTo(cx + 7 * s, cy - 13 * s);
  ctx.quadraticCurveTo(cx + 15 * s, cy - 6 * s, cx + 13 * s, cy + 20 * s);
  ctx.closePath(); ctx.fill();
  // chest / tabard
  ctx.fillStyle = main;
  ctx.beginPath();
  ctx.moveTo(cx - 7 * s, cy - 12 * s); ctx.lineTo(cx + 7 * s, cy - 12 * s);
  ctx.lineTo(cx + 5 * s, cy + 12 * s); ctx.lineTo(cx - 5 * s, cy + 12 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(cx - 7 * s, cy + 6 * s, 14 * s, 3.4 * s);
  // boots peeking under the cloak
  ctx.fillStyle = '#2c1e12';
  ctx.beginPath(); ctx.ellipse(cx - 6 * s, cy + 21 * s, 5 * s, 2.6 * s, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + 6 * s, cy + 21 * s, 5 * s, 2.6 * s, 0, 0, 7); ctx.fill();
  // head + helm/hood
  ctx.fillStyle = '#e8c39a';
  ctx.beginPath(); ctx.arc(cx, cy - 19 * s, 8 * s, 0, 7); ctx.fill();
  ctx.fillStyle = main;
  ctx.beginPath(); ctx.arc(cx, cy - 21 * s, 8.6 * s, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.fillRect(cx - 8.6 * s, cy - 22 * s, 17.2 * s, 3 * s);
  if (u.boss) { // horned crown
    ctx.strokeStyle = '#2a1214'; ctx.lineWidth = 3.4 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - 7 * s, cy - 26 * s);
    ctx.quadraticCurveTo(cx - 16 * s, cy - 34 * s, cx - 13 * s, cy - 40 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 7 * s, cy - 26 * s);
    ctx.quadraticCurveTo(cx + 16 * s, cy - 34 * s, cx + 13 * s, cy - 40 * s); ctx.stroke();
    ctx.fillStyle = '#ff6a4a';
    ctx.beginPath(); ctx.arc(cx, cy - 28 * s, 3 * s, 0, 7); ctx.fill();
  }
  // eyes
  ctx.fillStyle = u.side === 'enemy' ? '#ff5a3c' : '#2c2118';
  ctx.fillRect(cx - 4 * s, cy - 20 * s, 2.2 * s, 2.2 * s);
  ctx.fillRect(cx + 2 * s, cy - 20 * s, 2.2 * s, 2.2 * s);
  drawWeapon(ctx, u, cx, cy, s, main, time);
  if (u.flash > 0) {
    ctx.globalAlpha = u.flash * 0.55;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(cx, cy - 6 * s, 21 * s, 0, 7); ctx.fill();
    ctx.globalAlpha = u.dead ? Math.max(0, 1 - u.deathT * 1.4) : 1;
  }
  ctx.restore();
  if (!u.dead) drawHpBar(ctx, u, cx, tilePy(u.py) + 3);
  // status pips
  const pips = [];
  if (u.burn > 0) pips.push(['🔥', '#ff8a4a']);
  if (u.poison > 0) pips.push(['☠', '#9ae06a']);
  if (u.shield > 0) pips.push(['⛨' + u.shield, '#8cc8ff']);
  pips.forEach(([glyph, col], i) =>
    text(ctx, glyph, tilePx(u.px) + 9 + i * 17, tilePy(u.py) + 17, 11, col, 'left', 'bold'));
  if (grey) text(ctx, '✓', tilePx(u.px) + TILE - 8, tilePy(u.py) + 16, 15, '#b8e6a0', 'center', 'bold');
}

function drawWeapon(ctx, u, cx, cy, s, main, time) {
  const hx = cx + 12 * s, hy = cy - 2 * s;
  ctx.lineCap = 'round';
  if (u.weapon === 'sword' || u.weapon === 'dagger') {
    const len = u.weapon === 'sword' ? 24 : 16;
    ctx.strokeStyle = '#dfe6ea'; ctx.lineWidth = 3.4 * s;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + len * 0.55 * s, hy - len * 0.85 * s); ctx.stroke();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(hx - 4 * s, hy - 3 * s); ctx.lineTo(hx + 5 * s, hy + 4 * s); ctx.stroke();
    if (u.key === 'knight') { // kite shield on the other arm
      ctx.fillStyle = '#8a3324';
      ctx.beginPath();
      ctx.moveTo(cx - 19 * s, cy - 10 * s); ctx.lineTo(cx - 8 * s, cy - 12 * s);
      ctx.lineTo(cx - 9 * s, cy + 6 * s); ctx.lineTo(cx - 14 * s, cy + 15 * s);
      ctx.lineTo(cx - 18 * s, cy + 5 * s); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 1.8 * s; ctx.stroke();
      text(ctx, '✦', cx - 13.5 * s, cy + 3 * s, 11 * s, GOLD, 'center', 'bold');
    }
  } else if (u.weapon === 'axe') {
    ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 3.6 * s;
    ctx.beginPath(); ctx.moveTo(hx - 3 * s, hy + 8 * s); ctx.lineTo(hx + 8 * s, hy - 18 * s); ctx.stroke();
    ctx.fillStyle = '#c8ccd2';
    ctx.beginPath();
    ctx.moveTo(hx + 8 * s, hy - 20 * s);
    ctx.quadraticCurveTo(hx + 22 * s, hy - 16 * s, hx + 18 * s, hy - 4 * s);
    ctx.quadraticCurveTo(hx + 10 * s, hy - 8 * s, hx + 6 * s, hy - 8 * s);
    ctx.closePath(); ctx.fill();
  } else if (u.weapon === 'bow') {
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.arc(hx + 2 * s, hy - 6 * s, 15 * s, -Math.PI * 0.42, Math.PI * 0.42); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,230,200,0.8)'; ctx.lineWidth = 1.2 * s;
    const topX = hx + 2 * s + 15 * s * Math.cos(-Math.PI * 0.42);
    const topY = hy - 6 * s + 15 * s * Math.sin(-Math.PI * 0.42);
    const botY = hy - 6 * s + 15 * s * Math.sin(Math.PI * 0.42);
    ctx.beginPath(); ctx.moveTo(topX, topY); ctx.lineTo(hx - 4 * s, hy - 6 * s); ctx.lineTo(topX, botY); ctx.stroke();
    ctx.strokeStyle = '#d8c9a3'; ctx.lineWidth = 2 * s;
    ctx.beginPath(); ctx.moveTo(hx - 4 * s, hy - 6 * s); ctx.lineTo(hx + 16 * s, hy - 6 * s); ctx.stroke();
  } else if (u.weapon === 'staff') {
    ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 3.4 * s;
    ctx.beginPath(); ctx.moveTo(hx, hy + 16 * s); ctx.lineTo(hx + 5 * s, hy - 24 * s); ctx.stroke();
    const glow = 0.65 + Math.sin(time * 3.2 + u.id) * 0.35;
    ctx.fillStyle = u.side === 'enemy' ? `rgba(178,132,255,${glow})` : `rgba(255,150,70,${glow})`;
    ctx.beginPath(); ctx.arc(hx + 6 * s, hy - 28 * s, 6 * s, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(hx + 4 * s, hy - 30 * s, 2 * s, 0, 7); ctx.fill();
  } else if (u.weapon === 'mace') {
    ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 3.4 * s;
    ctx.beginPath(); ctx.moveTo(hx, hy + 8 * s); ctx.lineTo(hx + 7 * s, hy - 12 * s); ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(hx + 9 * s, hy - 17 * s, 6.5 * s, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff2c9'; ctx.lineWidth = 1.6 * s;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + 0.4;
      ctx.beginPath();
      ctx.moveTo(hx + 9 * s + Math.cos(a) * 7 * s, hy - 17 * s + Math.sin(a) * 7 * s);
      ctx.lineTo(hx + 9 * s + Math.cos(a) * 11 * s, hy - 17 * s + Math.sin(a) * 11 * s);
      ctx.stroke();
    }
  }
}

function drawHpBar(ctx, u, cx, topY) {
  const w = u.boss ? 52 : 42, h = 7;
  const x = cx - w / 2;
  ctx.fillStyle = 'rgba(10,8,6,0.78)'; rr(ctx, x - 1, topY - 1, w + 2, h + 2, 3); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = u.side === 'player' ? (frac > 0.35 ? '#69c24a' : '#e8b25c') : (frac > 0.35 ? '#e05a4a' : '#ff8a3c');
  if (frac > 0) { rr(ctx, x, topY, Math.max(4, w * frac), h, 3); ctx.fill(); }
  if (u.shield > 0) {
    ctx.fillStyle = '#8cc8ff';
    rr(ctx, x, topY - 4, Math.min(w, u.shield * 2.2), 3, 2); ctx.fill();
  }
  ctx.font = 'bold 11px Georgia, serif'; ctx.textAlign = 'left';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,12,6,0.85)';
  ctx.strokeText(`${u.hp}`, x + w + 3, topY + h - 0.5);
  ctx.fillStyle = '#fff'; ctx.fillText(`${u.hp}`, x + w + 3, topY + h - 0.5);
}

// ---- overlays --------------------------------------------------------------
function drawOverlays(ctx, state, ui, time) {
  const sel = ui.selected;
  if (sel && state.phase === 'player' && ui.mode !== 'ability') {
    if (!sel.moved && ui.reach) {
      for (const node of ui.reach.values()) {
        if (node.x === sel.x && node.y === sel.y) continue;
        const px = tilePx(node.x), py = tilePy(node.y);
        ctx.fillStyle = 'rgba(70,140,235,0.25)';
        rr(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(140,190,255,0.75)'; ctx.lineWidth = 1.4; ctx.stroke();
        text(ctx, `${node.cost}`, px + TILE - 9, py + TILE - 7, 10.5, 'rgba(220,238,255,0.9)', 'center', 'bold');
      }
    }
    if (!sel.acted && ui.attackTiles) {
      for (const t of ui.attackTiles) {
        const px = tilePx(t.x), py = tilePy(t.y);
        const foeThere = unitAt(state, t.x, t.y)?.side === 'enemy';
        const pulse = (foeThere ? 0.30 : 0.10) + Math.sin(time * 4) * 0.04;
        ctx.fillStyle = `rgba(224,60,44,${pulse})`;
        rr(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 7); ctx.fill();
        ctx.strokeStyle = foeThere ? 'rgba(255,140,115,0.95)' : 'rgba(255,120,100,0.45)';
        ctx.lineWidth = foeThere ? 2.2 : 1.2; ctx.stroke();
        if (foeThere) text(ctx, '◎', px + TILE - 10, py + 15, 14, '#ffd2c4', 'center', 'bold');
      }
    }
  }
  if (ui.mode === 'ability' && ui.abilityTiles) {
    for (const t of ui.abilityTiles) {
      const px = tilePx(t.x), py = tilePy(t.y);
      ctx.fillStyle = 'rgba(255,150,50,0.32)';
      rr(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,190,110,0.9)'; ctx.lineWidth = 1.6; ctx.stroke();
    }
    if (ui.hover && ui.abilityArea) {
      for (const t of ui.abilityArea) {
        ctx.fillStyle = 'rgba(255,90,40,0.45)';
        rr(ctx, tilePx(t.x) + 2, tilePy(t.y) + 2, TILE - 4, TILE - 4, 7); ctx.fill();
      }
    }
  }
  // path preview
  if (ui.path && ui.path.length > 1) {
    ctx.strokeStyle = 'rgba(255,240,200,0.95)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.setLineDash([1, 9]);
    ctx.beginPath();
    ui.path.forEach((p, i) => {
      const cx = tilePx(p.x) + TILE / 2, cy = tilePy(p.y) + TILE / 2;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke(); ctx.setLineDash([]);
    const end = ui.path[ui.path.length - 1];
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(tilePx(end.x) + TILE / 2, tilePy(end.y) + TILE / 2, 13, 0, 7); ctx.stroke();
  }
  // selected ring + hover/cursor
  if (sel && !sel.dead) {
    const cx = tilePx(sel.px) + TILE / 2, cy = tilePy(sel.py) + TILE / 2;
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, 25 + Math.sin(time * 5) * 2, 0, 7); ctx.stroke();
    // bouncing arrow
    const ay = tilePy(sel.py) - 8 + Math.sin(time * 5) * 3;
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.moveTo(cx - 8, ay - 10); ctx.lineTo(cx + 8, ay - 10); ctx.lineTo(cx, ay); ctx.closePath(); ctx.fill();
  }
  const focus = ui.hover || state.cursor;
  if (focus) {
    ctx.strokeStyle = 'rgba(255,246,220,0.9)'; ctx.lineWidth = 2.2;
    rr(ctx, tilePx(focus.x) + 2, tilePy(focus.y) + 2, TILE - 4, TILE - 4, 6); ctx.stroke();
  }
}

// ---- chrome: top bar, turn order, side panel -------------------------------
function drawTopBar(ctx, state, ui, time) {
  ctx.fillStyle = '#241a10'; ctx.fillRect(0, 0, W, 92);
  ctx.fillStyle = 'rgba(232,178,92,0.55)'; ctx.fillRect(0, 92, W, 2);
  text(ctx, '⚔ EMBERFALL TACTICS', 22, 34, 25, GOLD, 'left', 'bold');
  text(ctx, state.map.name, 22, 58, 14.5, DIM);
  text(ctx, `Objective: ${state.map.objective}`, 22, 78, 13.5, FAINT);
  // phase banner
  const phaseLabel = state.phase === 'player' ? `▶ YOUR TURN ${state.turn}`
    : state.phase === 'enemy' ? `✦ ENEMY TURN ${state.turn}`
    : state.phase === 'won' ? '★ VICTORY' : '☠ DEFEAT';
  const phaseColor = state.phase === 'player' ? '#8fd0ff' : state.phase === 'enemy' ? '#ff9a86' : GOLD;
  panel(ctx, 470, 12, 210, 68, 'rgba(20,14,9,0.9)');
  text(ctx, phaseLabel, 575, 44, 21, phaseColor, 'center', 'bold');
  const heroesLeft = alive(state, 'player').filter(u => !u.done).length;
  text(ctx, state.phase === 'player' ? `${heroesLeft} hero${heroesLeft === 1 ? '' : 'es'} still to act`
    : `${alive(state, 'enemy').length} foes remain`, 575, 66, 13, DIM, 'center');
  // turn order strip
  text(ctx, 'TURN ORDER', 700, 26, 11.5, FAINT, 'left', 'bold');
  const order = [...state.units].filter(u => !u.dead)
    .sort((a, b) => (a.side === b.side ? b.move - a.move : a.side === 'player' ? -1 : 1));
  order.slice(0, 13).forEach((u, i) => {
    const x = 700 + i * 43, y = 34;
    const isSel = ui.selected && ui.selected.id === u.id;
    const spent = u.side === 'player' ? u.done : state.phase === 'player';
    rr(ctx, x, y, 38, 44, 7);
    ctx.fillStyle = isSel ? 'rgba(168,111,34,0.95)' : spent ? 'rgba(52,42,30,0.85)'
      : u.side === 'player' ? 'rgba(38,66,96,0.95)' : 'rgba(96,40,32,0.95)';
    ctx.fill();
    ctx.strokeStyle = isSel ? GOLD : 'rgba(232,178,92,0.4)'; ctx.lineWidth = isSel ? 2.2 : 1.1; ctx.stroke();
    ctx.fillStyle = u.color;
    ctx.beginPath(); ctx.arc(x + 19, y + 15, 9, 0, 7); ctx.fill();
    text(ctx, u.boss ? '♛' : u.name[0], x + 19, y + 20, 13, '#1c140c', 'center', 'bold');
    text(ctx, `${u.hp}`, x + 19, y + 38, 11.5, spent ? FAINT : INK, 'center', 'bold');
  });
}

function statChip(ctx, x, y, label, value, color = INK) {
  rr(ctx, x, y, 88, 40, 7);
  ctx.fillStyle = 'rgba(58,44,28,0.85)'; ctx.fill();
  ctx.strokeStyle = 'rgba(232,178,92,0.35)'; ctx.lineWidth = 1; ctx.stroke();
  text(ctx, label, x + 44, y + 15, 10.5, FAINT, 'center', 'bold');
  text(ctx, value, x + 44, y + 33, 17, color, 'center', 'bold');
}

function drawSidePanel(ctx, state, ui, time) {
  panel(ctx, PANEL_X, 104, PANEL_W, 580);
  const x = PANEL_X + 18, w = PANEL_W - 36;
  let y = 132;
  const sel = ui.selected;
  const hoverUnit = ui.hover ? unitAt(state, ui.hover.x, ui.hover.y) : null;
  const focus = hoverUnit || sel;

  if (focus) {
    // portrait disc
    ctx.fillStyle = focus.cloak;
    ctx.beginPath(); ctx.arc(x + 26, y + 16, 25, 0, 7); ctx.fill();
    ctx.strokeStyle = focus.side === 'player' ? BLUE : RED; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.fillStyle = focus.color;
    ctx.beginPath(); ctx.arc(x + 26, y + 12, 13, 0, 7); ctx.fill();
    text(ctx, focus.boss ? '♛' : focus.name[0], x + 26, y + 18, 17, '#1c140c', 'center', 'bold');
    text(ctx, focus.name, x + 62, y + 8, 22, INK, 'left', 'bold');
    text(ctx, `${focus.title} · ${focus.side === 'player' ? 'Your company' : 'Ashen Host'}`,
      x + 62, y + 29, 13.5, focus.side === 'player' ? '#8fd0ff' : '#ff9a86');
    y += 48;
    // HP bar
    rr(ctx, x, y, w, 17, 5); ctx.fillStyle = 'rgba(10,8,6,0.8)'; ctx.fill();
    const frac = focus.hp / focus.maxHp;
    ctx.fillStyle = focus.side === 'player' ? '#69c24a' : '#e05a4a';
    if (frac > 0) { rr(ctx, x, y, Math.max(8, w * frac), 17, 5); ctx.fill(); }
    text(ctx, `HP ${focus.hp} / ${focus.maxHp}${focus.shield ? `  ⛨ +${focus.shield} shield` : ''}`,
      x + w / 2, y + 13, 13, '#fff', 'center', 'bold');
    y += 27;
    statChip(ctx, x, y, 'MOVE', `${focus.move}`, '#8fd0ff');
    statChip(ctx, x + 96, y, 'RANGE', focus.range[0] === focus.range[1] ? `${focus.range[0]}` : `${focus.range[0]}–${focus.range[1]}`, '#ffb08a');
    statChip(ctx, x + 192, y, 'ATTACK', `${focus.atk}`, RED);
    statChip(ctx, x + 288, y, 'DEFENCE', `${focus.def}`, GREEN);
    y += 52;
    const status = [];
    if (focus.burn > 0) status.push(`🔥 Burning ${focus.burn}`);
    if (focus.poison > 0) status.push(`☠ Poison ${focus.poison}`);
    if (focus.brace > 0) status.push('⛨ Braced');
    if (focus.side === 'player') status.push(focus.done ? '✓ Done' : focus.moved ? 'Moved' : 'Ready');
    text(ctx, status.join('   ') || focus.blurb, x, y + 4, 13.5, DIM);
    y += 16;
    if (focus.ability) {
      text(ctx, `✦ ${focus.ability.name}${focus.cd > 0 ? `  (cooldown ${focus.cd})` : ''}`, x, y + 12, 15, GOLD, 'left', 'bold');
      y = wrap(ctx, focus.ability.desc, x, y + 31, w, 13, DIM, 17) + 2;
    } else {
      y = wrap(ctx, focus.blurb, x, y + 16, w, 13, DIM, 17) + 2;
    }
  } else {
    text(ctx, 'Select a hero', x, y + 10, 21, INK, 'left', 'bold');
    y = wrap(ctx, 'Blue tiles are movement, red tiles are attack range. Click a hero, then a blue tile to move or a red foe to strike. Hover any foe for the damage forecast.',
      x, y + 36, w, 14, DIM, 20) + 6;
  }

  // forecast card — the heart of the tactics read
  const fc = ui.forecast;
  if (fc && sel) {
    panel(ctx, x, y, w, 118, 'rgba(64,32,20,0.95)');
    text(ctx, '⚔ DAMAGE FORECAST', x + 14, y + 24, 13, GOLD, 'left', 'bold');
    text(ctx, `${sel.name} → ${fc.target.name}`, x + 14, y + 48, 18, INK, 'left', 'bold');
    text(ctx, `${fc.f.hit}% hit`, x + 14, y + 76, 20, '#8fd0ff', 'left', 'bold');
    text(ctx, `${fc.f.dmg} dmg`, x + 118, y + 76, 20, '#ffb08a', 'left', 'bold');
    text(ctx, `${fc.f.crit}% crit`, x + 212, y + 76, 20, GOLD, 'left', 'bold');
    if (fc.f.kills) text(ctx, '☠ LETHAL', x + w - 14, y + 76, 17, RED, 'right', 'bold');
    text(ctx, fc.f.counter
      ? `Counter: ${fc.f.counter.hit}% for ${fc.f.counter.dmg} dmg — ${fc.target.name} strikes back.`
      : 'No counter — they cannot reach you. Free hit!',
      x + 14, y + 100, 13.5, DIM);
    y += 130;
  } else if (ui.mode === 'ability' && sel) {
    const inBlast = ui.abilityArea
      ? ui.abilityArea.map(t => unitAt(state, t.x, t.y)).filter(u => u && u.side === 'enemy')
      : [];
    panel(ctx, x, y, w, 62, 'rgba(74,40,18,0.95)');
    text(ctx, `✦ ${sel.ability.name}`, x + 14, y + 24, 16, GOLD, 'left', 'bold');
    text(ctx, ui.abilityArea ? `${inBlast.length} foe${inBlast.length === 1 ? '' : 's'} in the blast` : 'pick a target',
      x + w - 14, y + 24, 13.5, '#ffb08a', 'right', 'bold');
    text(ctx, inBlast.length ? inBlast.map(u => u.name).join(', ') : 'Orange tiles are in range; the 3×3 blast follows your cursor.',
      x + 14, y + 46, 13.5, DIM);
    y += 74;
  } else if (ui.hover && inBoard(ui.hover)) {
    const terr = terrainAt(state, ui.hover.x, ui.hover.y);
    panel(ctx, x, y, w, 62, 'rgba(40,32,20,0.92)');
    text(ctx, `${terr.name}`, x + 14, y + 24, 16, INK, 'left', 'bold');
    text(ctx, terr.evade ? `+${terr.evade} evade` : '', x + w - 14, y + 24, 13.5, '#8fd0ff', 'right', 'bold');
    text(ctx, terr.hint, x + 14, y + 46, 13.5, DIM);
    y += 74;
  }

  // action buttons
  const btnY = 104 + 580 - 178;
  if (sel && sel.ability && state.phase === 'player') {
    button(ctx, ui, 'ability', x, btnY, w, 46,
      ui.mode === 'ability' ? '✦ Choose a target… (Esc to cancel)' : `✦ ${sel.ability.name}  [2]`,
      { disabled: sel.acted || sel.cd > 0, sub: sel.cd > 0 ? `ready in ${sel.cd} turn${sel.cd > 1 ? 's' : ''}` : sel.ability.desc.slice(0, 58) + '…' });
  }
  button(ctx, ui, 'wait', x, btnY + 54, 118, 42, 'Wait  [V]', { disabled: !sel || sel.done || state.phase !== 'player' });
  button(ctx, ui, 'undo', x + 126, btnY + 54, 118, 42, 'Undo  [U]', { disabled: !ui.canUndo });
  button(ctx, ui, 'help', x + 252, btnY + 54, 118, 42, 'Help  [H]');
  button(ctx, ui, 'endturn', x, btnY + 104, w, 52,
    state.phase === 'enemy' ? '✦ Enemy phase…' : '▶ END TURN  [Space]',
    { primary: true, disabled: state.phase !== 'player', size: 19 });

  // battle log in whatever space is left above the buttons (never under the forecast)
  const logTop = Math.max(y + 6, btnY - 96);
  const logLines = Math.max(0, Math.min(4, Math.floor((btnY - 8 - logTop - 14) / 19)));
  if (logLines > 0) {
    text(ctx, 'BATTLE LOG', x, logTop + 12, 11.5, FAINT, 'left', 'bold');
    state.log.slice(-logLines).forEach((line, i) => {
      text(ctx, line, x, logTop + 32 + i * 19, 13, i === logLines - 1 ? INK : DIM);
    });
  }
}
const inBoard = (p) => p.x >= 0 && p.y >= 0 && p.x < COLS && p.y < ROWS;

function drawBottomBar(ctx, state, ui) {
  ctx.fillStyle = '#241a10'; ctx.fillRect(0, 696, W, H - 696);
  ctx.fillStyle = 'rgba(232,178,92,0.55)'; ctx.fillRect(0, 696, W, 2);
  const heroes = alive(state, 'player').length, foes = alive(state, 'enemy').length;
  text(ctx, `Company ${heroes}  vs  Ashen Host ${foes}     Turn ${state.turn}     Kills ${state.stats.kills}`,
    22, 726, 15.5, INK, 'left', 'bold');
  text(ctx, ui.hint || 'Click hero → blue tile moves · red foe attacks · Tab next hero · Space end turn',
    22, 752, 14, DIM);
  text(ctx, 'Tab cycle · WASD cursor · Enter confirm · 2 ability · U undo · M mute · R restart · H help',
    22, 776, 12.5, FAINT);
  text(ctx, ui.muted ? '🔇 muted [M]' : '🔊 sound [M]', W - 22, 726, 14, DIM, 'right');
  text(ctx, 'Pinewood/ruins = cover · crag = high ground · river blocks · ford crosses',
    W - 22, 752, 12.5, FAINT, 'right');
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.min(1, f.life * 1.6);
    ctx.font = `bold ${f.size}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,12,6,0.85)';
    ctx.strokeText(f.str, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.str, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

// ---- screens ---------------------------------------------------------------
function drawTitle(ctx, ui, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#2b1a10'); grad.addColorStop(0.55, '#3d2415'); grad.addColorStop(1, '#1c120a');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // drifting embers
  for (let i = 0; i < 70; i++) {
    const ex = (hash(i, 3) * W + time * (8 + hash(i, 5) * 22)) % W;
    const ey = H - ((hash(i, 7) * H + time * (14 + hash(i, 9) * 30)) % H);
    ctx.globalAlpha = 0.25 + hash(i, 11) * 0.6;
    ctx.fillStyle = i % 4 ? '#ff9a4a' : '#ffd28a';
    ctx.beginPath(); ctx.arc(ex, ey, 1.4 + hash(i, 13) * 2.4, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // distant ridge + pine silhouettes
  ctx.fillStyle = 'rgba(24,14,8,0.85)';
  ctx.beginPath(); ctx.moveTo(0, 560);
  for (let i = 0; i <= 16; i++) ctx.lineTo(i * 80, 520 - Math.abs(Math.sin(i * 1.7)) * 90 - hash(i, 2) * 30);
  ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  text(ctx, '⚔', W / 2, 128, 54, GOLD, 'center');
  text(ctx, 'EMBERFALL TACTICS', W / 2, 196, 64, '#f6e3bb', 'center', 'bold');
  text(ctx, 'Five heroes. One burning vale. Every tile is a decision.', W / 2, 234, 19, DIM, 'center');
  text(ctx, 'Turn-based tactics — move on blue, strike on red, read the forecast before you commit.',
    W / 2, 262, 15.5, FAINT, 'center');

  MAPS.forEach((map, i) => {
    const x = 130 + i * 360, y = 306, w = 330, h = 218;
    const hover = ui.mouse.x >= x && ui.mouse.x <= x + w && ui.mouse.y >= y && ui.mouse.y <= y + h;
    panel(ctx, x, y, w, h, hover ? 'rgba(74,50,26,0.96)' : 'rgba(36,26,16,0.94)');
    if (hover) { ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4; rr(ctx, x, y, w, h, 10); ctx.stroke(); }
    text(ctx, map.name, x + 20, y + 38, 18.5, INK, 'left', 'bold');
    text(ctx, `Objective: ${map.objective}`, x + 20, y + 64, 13.5, GOLD);
    text(ctx, `${map.foes.length} foes · 14×10 grid`, x + 20, y + 86, 13, FAINT);
    wrap(ctx, map.brief, x + 20, y + 116, w - 40, 13.5, DIM, 19);
    button(ctx, ui, 'map' + i, x + 20, y + h - 52, w - 40, 38,
      i === 0 ? '▶  Begin Skirmish I' : `▶  Play Skirmish ${['I', 'II', 'III'][i]}`, { primary: hover });
  });
  text(ctx, 'Your company:  Bram the Oath Knight · Sella the Thorn Archer · Ivo the Ember Mage · Mira the Dawn Cleric · Pell the Fen Scout',
    W / 2, 578, 15.5, DIM, 'center');
  text(ctx, 'Mouse: click hero, blue tile, red foe   ·   Keys: Tab cycle · Space end turn · 2 ability · H help · M mute',
    W / 2, 610, 14, FAINT, 'center');
  text(ctx, 'Cover, high ground, counters, burning and poison — positioning wins battles, not luck.',
    W / 2, 642, 14, FAINT, 'center');
}

function drawHelp(ctx, ui) {
  ctx.fillStyle = 'rgba(12,8,5,0.72)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, 290, 96, 700, 608, 'rgba(34,25,16,0.98)');
  text(ctx, 'How to play Emberfall Tactics', 640, 146, 28, GOLD, 'center', 'bold');
  const lines = [
    ['Goal', 'Defeat the Ashen Host (or slay the Ash Warden in Skirmish III) before your company falls.'],
    ['Your turn', 'Each hero may move once (blue tiles, number = movement cost) and act once: attack a red foe, use an ability, or Wait.'],
    ['Forecast', 'Hover a foe in range: hit %, damage, crit and the counter-attack are shown before you commit. No surprises.'],
    ['Terrain', 'Pinewood +20 evade · Ruins +15 evade · High crag +15 hit & +2 damage · River and walls block · Ford crosses slowly.'],
    ['Status', 'Burning 3/turn, Poison 4/turn, Shield absorbs damage, Braced +20 evade. Mira cleanses with Dawn Mend.'],
    ['Abilities', 'Every hero has a signature ability on a cooldown — Shield Wall, Volley, Ember Nova, Dawn Mend, Viper Fang.'],
    ['Keys', 'Tab next hero · WASD/arrows cursor · Enter confirm · Space end turn · 2 ability · V wait · U undo move · R restart · M mute · Esc cancel.'],
    ['Undo', 'Moved somewhere silly? Undo takes back the last move, as long as that hero has not acted yet.'],
  ];
  let y = 186;
  for (const [head, body] of lines) {
    text(ctx, head, 336, y, 16, GOLD, 'left', 'bold');
    y = wrap(ctx, body, 452, y, 492, 14.5, INK, 20) + 12;
  }
  button(ctx, ui, 'closehelp', 520, 632, 240, 46, 'Back to battle  [H]', { primary: true });
}

function drawTutorial(ctx, ui) {
  panel(ctx, 120, 560, 620, 118, 'rgba(24,17,11,0.96)');
  text(ctx, '✦ First orders', 146, 592, 18, GOLD, 'left', 'bold');
  wrap(ctx, 'Click a hero — blue tiles show where they can move, red tiles where they can strike. Hover a foe to read the damage forecast, then click to attack. Press Space when everyone has acted.',
    146, 618, 470, 14, INK, 20);
  button(ctx, ui, 'skiptutorial', 632, 596, 84, 40, 'Got it');
}

function drawEndScreen(ctx, state, ui) {
  ctx.fillStyle = 'rgba(12,8,5,0.62)'; ctx.fillRect(0, 0, W, H);
  const won = state.phase === 'won';
  panel(ctx, 340, 132, 600, 536, 'rgba(34,25,16,0.98)');
  text(ctx, won ? '★ VICTORY ★' : '☠ DEFEAT', 640, 208, 52, won ? GOLD : RED, 'center', 'bold');
  text(ctx, won ? `${state.map.name} — the field is yours.` : 'The company has fallen. The vale burns on.',
    640, 244, 16.5, DIM, 'center');
  if (won) {
    const stars = starsFor(state);
    text(ctx, '★'.repeat(stars) + '☆'.repeat(3 - stars), 640, 298, 44, GOLD, 'center');
    text(ctx, stars === 3 ? 'Flawless and swift — a legend of the vale.'
      : stars === 2 ? 'A fine victory. Faster, or bloodless, for the third star.'
      : 'Won, at a price. The company remembers.', 640, 326, 14.5, FAINT, 'center');
  }
  const mvp = [...state.units].filter(u => u.side === 'player')
    .sort((a, b) => b.damageDealt + b.kills * 40 - (a.damageDealt + a.kills * 40))[0];
  const rows = [
    ['Turns taken', `${state.turn}`],
    ['Foes defeated', `${state.stats.kills}`],
    ['Heroes lost', `${state.stats.losses}`],
    ['Damage dealt', `${state.stats.damage}`],
    ['Healing done', `${state.stats.heals}`],
    ['MVP', mvp ? `${mvp.name} — ${mvp.kills} kills, ${mvp.damageDealt} damage` : '—'],
    ['Score', `${scoreFor(state)}`],
  ];
  let y = 372;
  for (const [k, v] of rows) {
    text(ctx, k, 470, y, 16, DIM);
    text(ctx, v, 810, y, 16, INK, 'right', 'bold');
    y += 29;
  }
  const hasNext = won && state.mapIndex < MAPS.length - 1;
  if (hasNext) button(ctx, ui, 'nextmap', 420, 558, 200, 48, '▶ Next skirmish', { primary: true });
  button(ctx, ui, 'replay', hasNext ? 640 : 420, 558, 200, 48, won ? '↻ Replay map' : '↻ Try again', { primary: !hasNext });
  if (!hasNext) button(ctx, ui, 'title', 640, 558, 200, 48, '⌂ Title screen');
  if (hasNext) button(ctx, ui, 'title', 540, 616, 200, 38, '⌂ Title screen');
}

export function draw(ctx, state, ui, time) {
  ui.buttons = [];
  ctx.save();
  if (state && state.shake > 0) {
    const m = state.shake * 7;
    ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
  }
  if (ui.screen === 'title' || !state) {
    drawTitle(ctx, ui, time);
    ctx.restore();
    return;
  }
  ctx.fillStyle = state.map.palette.sky; ctx.fillRect(0, 0, W, H);
  // board frame
  rr(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 12);
  ctx.fillStyle = '#1e150d'; ctx.fill();
  ctx.strokeStyle = 'rgba(232,178,92,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(ctx, state, x, y, time);
  drawOverlays(ctx, state, ui, time);
  const sorted = [...state.units].sort((a, b) => a.py - b.py);
  for (const u of sorted) if (!u.dead || u.deathT < 0.8) drawUnit(ctx, state, u, time, ui);
  drawParticles(ctx, state);
  drawTopBar(ctx, state, ui, time);
  drawSidePanel(ctx, state, ui, time);
  drawBottomBar(ctx, state, ui);
  if (state.banner && state.bannerT > 0) {
    const a = Math.min(1, state.bannerT * 2);
    ctx.globalAlpha = a;
    panel(ctx, 240, 356, 520, 84, 'rgba(24,16,10,0.92)');
    text(ctx, state.banner, 500, 410, 34, state.banner.includes('ENEMY') ? '#ff9a86' : '#8fd0ff', 'center', 'bold');
    ctx.globalAlpha = 1;
  }
  if (ui.tutorial && state.phase === 'player') drawTutorial(ctx, ui);
  if (state.phase === 'won' || state.phase === 'lost') drawEndScreen(ctx, state, ui);
  if (ui.help) drawHelp(ctx, ui);
  ctx.restore();
}
