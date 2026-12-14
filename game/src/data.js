// Emberfall Tactics — data: unit classes, terrain, and the three skirmish maps.
// Everything here is original: names, stats, maps and flavour are invented for this game.

export const COLS = 14;
export const ROWS = 10;
export const TILE = 58;
export const BOARD_X = 22;
export const BOARD_Y = 104;

// Terrain legend used by the map strings below.
//   .  meadow      plain ground, no modifier
//   f  pinewood    cover: +20 evade, movement costs 2
//   ^  high crag   +15 hit and +2 damage when attacking from here, movement costs 2
//   r  ruins       cover: +15 evade, movement costs 1
//   ~  river       impassable
//   =  ford        shallow crossing, movement costs 2
//   #  stone wall  impassable, blocks line of sight
export const TERRAIN = {
  '.': { name: 'Meadow',    move: 1, evade: 0,  pass: true,  blocks: false, hint: 'Open ground.' },
  'f': { name: 'Pinewood',  move: 2, evade: 20, pass: true,  blocks: false, hint: '+20 evade, slow to cross.' },
  '^': { name: 'High crag', move: 2, evade: 5,  pass: true,  blocks: false, hint: '+15 hit, +2 dmg from above.' },
  'r': { name: 'Ruins',     move: 1, evade: 15, pass: true,  blocks: false, hint: '+15 evade behind broken stone.' },
  '~': { name: 'River',     move: 99, evade: 0, pass: false, blocks: false, hint: 'Too deep to cross.' },
  '=': { name: 'Ford',      move: 2, evade: 0,  pass: true,  blocks: false, hint: 'Shallow stones, slow crossing.' },
  '#': { name: 'Stone wall', move: 99, evade: 0, pass: false, blocks: true,  hint: 'Blocks movement and sight.' },
};

// Hero classes. range is [min, max] in Manhattan tiles; a min above 1 means the
// unit cannot shoot an enemy standing right next to it.
export const HEROES = [
  { key: 'knight', name: 'Bram',  title: 'Oath Knight', hp: 34, atk: 11, def: 4, move: 4, range: [1, 1],
    hit: 88, crit: 10, color: '#d8b25c', cloak: '#7a2e22', weapon: 'sword',
    ability: { name: 'Shield Wall', cd: 3, desc: 'Gain a 12-point shield and brace: +20 evade until next turn.' },
    blurb: 'Front line. Soaks hits, counters hard.' },
  { key: 'archer', name: 'Sella', title: 'Thorn Archer', hp: 22, atk: 10, def: 1, move: 5, range: [2, 3],
    hit: 90, crit: 18, color: '#7fb069', cloak: '#2e4a2a', weapon: 'bow',
    ability: { name: 'Volley', cd: 3, desc: 'Rain arrows on a 3x3 area at range 2-4: 7 damage, no counter.' },
    blurb: 'Long bow. Deadly from crags and pinewood.' },
  { key: 'mage', name: 'Ivo', title: 'Ember Mage', hp: 20, atk: 12, def: 0, move: 4, range: [1, 2],
    hit: 84, crit: 12, color: '#e07a3f', cloak: '#4a2438', weapon: 'staff',
    ability: { name: 'Ember Nova', cd: 4, desc: 'Blast a 3x3 area at range 1-3: 9 damage and Burning (3/turn).' },
    blurb: 'Glass cannon. Sets the field alight.' },
  { key: 'cleric', name: 'Mira', title: 'Dawn Cleric', hp: 24, atk: 7, def: 2, move: 4, range: [1, 2],
    hit: 86, crit: 5, color: '#f2e3b3', cloak: '#8a6d2f', weapon: 'mace',
    ability: { name: 'Dawn Mend', cd: 2, desc: 'Heal an ally at range 0-3 for 14 and cleanse Burning/Poison.' },
    blurb: 'Keeps the company standing.' },
  { key: 'scout', name: 'Pell', title: 'Fen Scout', hp: 24, atk: 9, def: 2, move: 6, range: [1, 1],
    hit: 92, crit: 22, color: '#5fa8a0', cloak: '#23424a', weapon: 'dagger',
    ability: { name: 'Viper Fang', cd: 3, desc: 'Strike an adjacent foe: 8 damage and Poison (4/turn), then step back 1 tile.' },
    blurb: 'Fastest feet in the vale. Crits often.' },
];

// Enemy classes — the Ashen Host.
export const FOES = {
  brute:     { name: 'Ash Brute',    hp: 30, atk: 11, def: 3, move: 4, range: [1, 1], hit: 82, crit: 8,
               color: '#9c4a3c', cloak: '#3a2320', weapon: 'axe',    blurb: 'Slow, heavy, relentless.' },
  skirmisher:{ name: 'Cinder Skirmisher', hp: 20, atk: 9, def: 1, move: 6, range: [1, 1], hit: 88, crit: 16,
               color: '#c46a4a', cloak: '#40261c', weapon: 'dagger', blurb: 'Darts in, bleeds you, darts out.' },
  spitter:   { name: 'Slag Spitter', hp: 19, atk: 10, def: 0, move: 4, range: [2, 3], hit: 85, crit: 10,
               color: '#b0894a', cloak: '#38301e', weapon: 'bow',    blurb: 'Lobs slag from the back rank.' },
  hexer:     { name: 'Gloom Hexer',  hp: 18, atk: 11, def: 0, move: 4, range: [1, 2], hit: 84, crit: 8,
               color: '#8a6bb8', cloak: '#2c2140', weapon: 'staff',  blurb: 'Curses that leave you Burning.' },
  warden:    { name: 'The Ash Warden', hp: 50, atk: 14, def: 5, move: 4, range: [1, 1], hit: 86, crit: 12,
               color: '#e04a3a', cloak: '#2a1214', weapon: 'sword', boss: true,
               blurb: 'Boss of the Host. Kill him and the field breaks.' },
};

// Three skirmishes. Heroes start on the west edge, the Host holds the east.
// `foes` entries are [classKey, x, y]; heroes deploy at `deploy` in HEROES order.
export const MAPS = [
  {
    name: 'Skirmish I — Ford of Cinders',
    objective: 'Defeat the whole Ashen Host',
    brief: 'The Host holds the far bank. Cross at the ford, use the pinewood for cover, and put Sella on the crag.',
    palette: { sky: '#2b1d12', ground: ['#6d7a3f', '#647239', '#758447'], water: '#3d6b7a', accent: '#e8b25c' },
    rows: [
      '..f....~~..f...',
      '.f...^.~~....r.',
      '....f..~~.f....',
      '..r....==...f..',
      '....f..~~..^...',
      '.f.....~~......',
      '...^f..==..r.f.',
      '......~~....f..',
      '..f.r.~~.f.....',
      '....f.~~...^...',
    ],
    deploy: [[1, 2], [0, 4], [1, 6], [0, 7], [2, 8]],
    foes: [
      ['brute', 10, 3], ['skirmisher', 11, 6], ['spitter', 12, 2],
      ['brute', 12, 7], ['hexer', 13, 5], ['skirmisher', 10, 8],
    ],
  },
  {
    name: 'Skirmish II — Ruins of Vesskar',
    objective: 'Defeat the whole Ashen Host',
    brief: 'Broken walls split the field. Walls block sight — flank through the gaps and never end a turn in the open.',
    palette: { sky: '#201a24', ground: ['#7a7050', '#716747', '#837757'], water: '#3d5a6b', accent: '#c9a8e8' },
    rows: [
      '..r...#....f...',
      '.f....#..r.....',
      '....r.#....^...',
      '..f...#..f.....',
      '......#....r...',
      '.^....#..f.....',
      '...f.....#..f..',
      '....r..f.#.....',
      '..f......#..r..',
      '.....r...#..^..',
    ],
    deploy: [[1, 1], [0, 3], [1, 5], [0, 7], [2, 8]],
    foes: [
      ['brute', 9, 2], ['skirmisher', 11, 4], ['spitter', 12, 1], ['hexer', 12, 6],
      ['brute', 10, 8], ['skirmisher', 13, 8], ['spitter', 13, 3],
    ],
  },
  {
    name: 'Skirmish III — The Ash Warden',
    objective: 'Slay the Ash Warden',
    brief: 'The Warden waits beyond the river with his guard. You win the moment he falls — but he hits like a falling gate.',
    palette: { sky: '#26120f', ground: ['#6b5a3d', '#625234', '#746244'], water: '#7a3d2e', accent: '#ff8a5c' },
    rows: [
      '..f....~~..^...',
      '....^.~~...f.r.',
      '.f.....~~......',
      '...r...==..f...',
      '..f....~~..#...',
      '.....f.~~..#^..',
      '.^.....==......',
      '....f..~~.r.f..',
      '..r....~~......',
      '....f..~~..f...',
    ],
    deploy: [[1, 2], [0, 4], [1, 6], [0, 8], [2, 4]],
    foes: [
      ['brute', 10, 2], ['skirmisher', 11, 7], ['spitter', 12, 3], ['hexer', 12, 6],
      ['brute', 10, 8], ['warden', 12, 5], ['skirmisher', 9, 5], ['spitter', 13, 1],
    ],
  },
];
