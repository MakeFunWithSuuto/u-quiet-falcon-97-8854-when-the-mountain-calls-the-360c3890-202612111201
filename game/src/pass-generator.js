/**
 * Seeded procedural generator for the 9 connected mountain pass regions (34x15 high-legibility ASCII grid).
 * Guarantees a navigable pass from Region 1 to Region 9, exactly one quest per seed,
 * one verified True Clue with real mechanical leverage, gear caches ahead of gated hazards,
 * and ordinary encounters positioned beside authentic alpine terrain features.
 */

import { createRng, hashSeed, normalizeSeed } from './rng.js';
import { ENEMY_TYPES, GEAR_CATALOG, MAP_COLS, MAP_ROWS, QUEST_ARCHETYPES, REGIONS } from './pass-data.js';

function makeBlankGrid() {
  const grid = [];
  for (let y = 0; y < MAP_ROWS; y++) {
    grid.push(new Array(MAP_COLS).fill('WALL'));
  }
  return grid;
}

function inBounds(x, y) {
  return x >= 1 && x < MAP_COLS - 1 && y >= 1 && y < MAP_ROWS - 1;
}

function carveRect(grid, x0, y0, w, h, tileId = 'FLOOR') {
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      if (inBounds(x, y)) grid[y][x] = tileId;
    }
  }
}

function carveLine(grid, x0, y0, x1, y1, tileId = 'TRAIL') {
  let x = x0;
  let y = y0;
  while (true) {
    if (inBounds(x, y)) grid[y][x] = tileId;
    if (x === x1 && y === y1) break;
    if (x !== x1) x += x < x1 ? 1 : -1;
    else if (y !== y1) y += y < y1 ? 1 : -1;
  }
}

function buildEnemy(typeKey, x, y, regionIndex, idSuffix) {
  const tpl = ENEMY_TYPES[typeKey];
  const scale = regionIndex >= 7 ? 2 : regionIndex >= 4 ? 1 : 0;
  return {
    id: `r${regionIndex}-${typeKey}-${idSuffix}`,
    type: typeKey,
    glyph: tpl.glyph,
    name: tpl.name,
    color: tpl.color,
    x,
    y,
    hp: tpl.hp + scale,
    maxHp: tpl.hp + scale,
    atk: tpl.atk + (regionIndex >= 7 ? 1 : 0),
    intentLabel: tpl.intentLabel,
    fearsLight: tpl.fearsLight,
    lightweight: tpl.lightweight,
    ordinary: tpl.ordinary,
    trait: tpl.trait,
    stunned: 0,
    blinded: 0,
    snared: 0,
    exposed: 0,
    alive: true,
    bypassed: false,
    telegraph: null,
  };
}

function buildRegionMap(regionMeta, rng, quest, gearPlan, clueRegionIndex) {
  const grid = makeBlankGrid();
  const rIdx = regionMeta.index;
  const entryY = Math.floor(MAP_ROWS / 2); // 7
  const exitY = Math.max(3, Math.min(MAP_ROWS - 4, entryY + rng.int(-2, 2)));

  // Carve sculpted alpine pass chambers with rock walls & elevation ledges
  carveRect(grid, 2, entryY - 3, 7, 7, 'FLOOR');
  carveRect(grid, 9, 2, 10, MAP_ROWS - 4, 'FLOOR');
  carveRect(grid, 19, 2, 8, MAP_ROWS - 4, 'FLOOR');
  carveRect(grid, 26, exitY - 3, 6, 7, 'FLOOR');

  // Granite pillars for wall-slam tactics & alpine silhouette
  const pillars = [
    [10, 4], [14, 10], [21, 4], [23, 10],
  ];
  for (const [px, py] of pillars) {
    if (rng.chance(0.75) && inBounds(px, py)) grid[py][px] = 'WALL';
  }

  // Main cairn trail West -> East
  const midY1 = Math.max(4, Math.min(MAP_ROWS - 5, entryY + rng.int(-1, 1)));
  const midY2 = Math.max(4, Math.min(MAP_ROWS - 5, exitY + rng.int(-1, 1)));
  carveLine(grid, 2, entryY, 13, midY1, 'TRAIL');
  carveLine(grid, 13, midY1, 22, midY2, 'TRAIL');
  carveLine(grid, 22, midY2, MAP_COLS - 3, exitY, 'TRAIL');

  // Tactical High Ledges (^)
  const ledges = [
    [12, Math.max(2, midY1 - 2)],
    [20, Math.min(MAP_ROWS - 3, midY2 + 2)],
  ];
  for (const [lx, ly] of ledges) {
    if (inBounds(lx, ly)) grid[ly][lx] = 'LEDGE';
  }

  // Region hazards & gear-gated features
  const hazardGates = [];
  if (rIdx >= 2) {
    const screeSpots = [[15, midY1 - 1], [15, midY1 - 2], [22, midY2 - 1]];
    for (const [sx, sy] of screeSpots) {
      if (inBounds(sx, sy)) grid[sy][sx] = 'SCREE';
    }
  }

  if (rIdx === 3 || rIdx === 4 || rIdx === 6) {
    // Black ice shelf bordering a crevasse chasm, with a north ledge detour
    const ix = 16;
    const iy = midY1;
    for (let dy = -1; dy <= 1; dy++) {
      if (inBounds(ix, iy + dy)) grid[iy + dy][ix] = 'ICE';
      if (inBounds(ix + 1, iy + dy)) grid[iy + dy][ix + 1] = 'ICE';
      if (inBounds(ix + 2, iy + dy)) grid[iy + dy][ix + 2] = 'CHASM';
    }
    if (inBounds(ix + 2, iy - 2)) grid[iy - 2][ix + 2] = 'LEDGE';
    if (inBounds(ix + 1, iy - 2)) grid[iy - 2][ix + 1] = 'TRAIL';
    if (inBounds(ix, iy - 2)) grid[iy - 2][ix] = 'TRAIL';
    hazardGates.push({ type: 'ice', gear: 'crampons', x: ix, y: iy, label: 'Black Ice Shelf' });
  }

  if (rIdx === 5 || rIdx === 8) {
    const cx = 19;
    for (let y = 3; y < MAP_ROWS - 3; y++) {
      grid[y][cx] = 'CHASM';
    }
    grid[3][cx] = 'SCREE';
    hazardGates.push({ type: 'chasm', gear: 'pitons', x: cx, y: midY2, label: 'Rope Chasm Crossing' });
  }

  if (rIdx === 6) {
    for (let y = 3; y <= 11; y++) {
      for (let x = 22; x <= 25; x++) {
        if (inBounds(x, y) && grid[y][x] !== 'WALL') grid[y][x] = 'FOG';
      }
    }
    hazardGates.push({ type: 'fog', gear: 'lantern', x: 23, y: midY2, label: 'Whiteout Squall' });
  }

  if (rIdx === 7 || rIdx === 9) {
    for (let y = 3; y <= 11; y++) {
      if (inBounds(18, y) && grid[y][18] !== 'WALL') grid[y][18] = 'GALE';
      if (inBounds(19, y) && grid[y][19] !== 'WALL') grid[y][19] = 'GALE';
    }
    hazardGates.push({ type: 'gale', gear: 'cloak', x: 18, y: midY2, label: 'Razor Wind Vent' });
  }

  if (rIdx === 8 || (rIdx === 7 && quest.type === 'curse')) {
    for (let y = 4; y <= 10; y++) {
      if (inBounds(24, y) && grid[y][24] !== 'WALL') grid[y][24] = 'WARD';
    }
    hazardGates.push({ type: 'ward', gear: 'bell', x: 24, y: midY2, label: 'Curse Echo Ward' });
  }

  if (rIdx === 1 || rIdx === 4 || rIdx === 7) {
    grid[Math.min(MAP_ROWS - 3, entryY + 2)][5] = 'CAMP';
  }

  if (rIdx > 1) grid[entryY][2] = 'EXIT_W';
  if (rIdx < 9) grid[exitY][MAP_COLS - 3] = 'EXIT_E';
  if (rIdx === 9) grid[exitY][MAP_COLS - 4] = 'GOAL';

  // Gear caches placed ahead of the dangers they gate
  const items = [];
  const gearForHere = gearPlan[rIdx] || [];
  gearForHere.forEach((gearId, idx) => {
    const g = GEAR_CATALOG[gearId];
    const gx = 7 + idx * 5;
    const gy = Math.max(3, Math.min(MAP_ROWS - 4, entryY + (idx % 2 === 0 ? -2 : 2)));
    grid[gy][gx] = 'FLOOR';
    items.push({
      id: `gear-${gearId}`,
      kind: 'gear',
      gearId,
      glyph: g.glyph,
      name: g.name,
      color: g.color,
      x: gx,
      y: gy,
      picked: false,
    });
  });

  if (rIdx === 2 || rIdx === 5 || rIdx === 8) {
    const sx = 12;
    const sy = Math.min(MAP_ROWS - 3, midY1 + 3);
    grid[sy][sx] = 'FLOOR';
    items.push({
      id: `supply-r${rIdx}`,
      kind: 'supply',
      glyph: '+',
      name: 'Alpine Ration & Oil',
      color: '#5cc88a',
      x: sx,
      y: sy,
      picked: false,
    });
  }

  // True Clue Cairn (?) and Rumor decoys
  const clues = [];
  if (rIdx === clueRegionIndex) {
    const cx = 10;
    const cy = Math.max(3, midY1 - 1);
    grid[cy][cx] = 'TRAIL';
    clues.push({
      id: `clue-true-r${rIdx}`,
      isTrue: true,
      glyph: '?',
      title: `True Cairn Clue (Region ${rIdx})`,
      text: rng.pick(quest.clueTemplates),
      x: cx,
      y: cy,
      discovered: false,
    });
  } else if (rIdx === 2 || rIdx === 6) {
    const rx = 11;
    const ry = Math.min(MAP_ROWS - 3, midY1 + 2);
    grid[ry][rx] = 'TRAIL';
    clues.push({
      id: `clue-rumor-r${rIdx}`,
      isTrue: false,
      glyph: '?',
      title: `Weathered Note (Region ${rIdx})`,
      text: rng.pick(quest.rumorTemplates),
      x: rx,
      y: ry,
      discovered: false,
    });
  }

  // Ordinary Encounters & Summit Guardian
  const enemies = [];
  if (rIdx >= 2 && rIdx <= 8) {
    const poolByRegion = {
      2: ['wolf', 'hawk'],
      3: ['wolf', 'ram'],
      4: ['wolf', 'ram'],
      5: ['ram', 'hawk'],
      6: ['stalker', 'wolf'],
      7: ['hawk', 'golem'],
      8: ['stalker', 'golem'],
    };
    const pool = poolByRegion[rIdx];
    const e1x = 15;
    const e1y = midY1;
    grid[e1y][e1x] = 'TRAIL';
    enemies.push(buildEnemy(pool[0], e1x, e1y, rIdx, 1));

    const e2x = 24;
    const e2y = midY2;
    if (grid[e2y][e2x] === 'WALL' || grid[e2y][e2x] === 'CHASM') grid[e2y][e2x] = 'FLOOR';
    enemies.push(buildEnemy(pool[1], e2x, e2y, rIdx, 2));
  } else if (rIdx === 9) {
    if (quest.type === 'beast') {
      grid[exitY][MAP_COLS - 7] = 'TRAIL';
      enemies.push(buildEnemy('guardian', MAP_COLS - 7, exitY, 9, 1));
    } else {
      grid[exitY][MAP_COLS - 7] = 'TRAIL';
      enemies.push(buildEnemy('golem', MAP_COLS - 7, exitY, 9, 1));
      grid[Math.max(3, exitY - 2)][MAP_COLS - 10] = 'TRAIL';
      enemies.push(buildEnemy('stalker', MAP_COLS - 10, Math.max(3, exitY - 2), 9, 2));
    }
  }

  return {
    ...regionMeta,
    grid,
    originalGrid: grid.map((row) => row.slice()),
    entryPos: { x: 3, y: entryY },
    exitPos: { x: MAP_COLS - 4, y: exitY },
    goalPos: rIdx === 9 ? { x: MAP_COLS - 4, y: exitY } : null,
    items,
    clues,
    enemies,
    hazardGates,
    visitedAscent: rIdx === 1,
    visitedReturn: false,
    mutated: false,
    returnSummary: null,
    returnChanges: [],
  };
}

export function generateMountainPass(rawSeed) {
  const seed = normalizeSeed(rawSeed);
  const seedNum = hashSeed(seed);
  const rng = createRng(seedNum);

  const questTemplate = QUEST_ARCHETYPES[seedNum % QUEST_ARCHETYPES.length];
  const quest = {
    type: questTemplate.type,
    code: questTemplate.code,
    title: questTemplate.title,
    shortTitle: questTemplate.shortTitle,
    targetName: questTemplate.targetName,
    targetGlyph: questTemplate.targetGlyph,
    ascentGoal: questTemplate.ascentGoal,
    returnGoal: questTemplate.returnGoal,
    cluePayoff: questTemplate.cluePayoff,
    objectiveDone: false,
    clueRegion: 3 + (seedNum % 3),
    trueClueFound: false,
    trueClueText: '',
    rumorsRead: 0,
  };

  const gearPlan = {
    1: ['crampons', 'pickaxe'],
    2: ['lantern'],
    4: ['pitons'],
    5: ['cloak'],
    6: ['bell'],
  };

  const regions = REGIONS.map((meta) =>
    buildRegionMap(meta, rng, questTemplate, gearPlan, quest.clueRegion)
  );

  const clueRegionObj = regions[quest.clueRegion - 1];
  const trueClueObj = clueRegionObj.clues.find((c) => c.isTrue);
  quest.trueClueHiddenText = trueClueObj ? trueClueObj.text : questTemplate.clueTemplates[0];

  return { seed, seedNum, quest, regions };
}
