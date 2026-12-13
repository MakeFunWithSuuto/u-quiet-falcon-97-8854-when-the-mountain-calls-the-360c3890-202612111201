/**
 * Return-journey pass mutation engine for CAIRNLINE.
 * Once the Summit quest objective is completed in Region 9, the mountain
 * answers: Regions 1-8 visibly transform with avalanche rubble (%),
 * cracked black ice (=), whiteout gales ("), collapsed rope chasms (~),
 * and returning bypassed foes so the descent demands new gear choices.
 */

import { createRng } from './rng.js';
import { ENEMY_TYPES, MAP_COLS, MAP_ROWS } from './pass-data.js';

function spawnReturnHunter(typeKey, x, y, regionIndex, suffix, labelOverride = null) {
  const tpl = ENEMY_TYPES[typeKey];
  return {
    id: `ret-r${regionIndex}-${typeKey}-${suffix}`,
    type: typeKey,
    glyph: tpl.glyph,
    name: labelOverride || tpl.name,
    color: tpl.color,
    x,
    y,
    hp: tpl.hp + 2,
    maxHp: tpl.hp + 2,
    atk: tpl.atk + 1,
    intentLabel: tpl.intentLabel,
    fearsLight: tpl.fearsLight,
    lightweight: tpl.lightweight,
    ordinary: true,
    trait: tpl.trait,
    stunned: 0,
    blinded: 0,
    snared: 0,
    exposed: 0,
    alive: true,
    bypassed: false,
    returnedHunter: true,
    telegraph: null,
  };
}

export function mutatePassForReturn(state) {
  if (state.phase === 'return') return;
  state.phase = 'return';
  state.returnTriggeredTurn = state.turn;

  const rng = createRng(`${state.seed}-RETURN`);

  for (let i = 0; i < state.regions.length - 1; i++) {
    const region = state.regions[i];
    const rIdx = region.index;
    const grid = region.grid;
    const changes = [];

    // 1. Avalanche rubble (%) seals previously clear trail sections (gated by Pickaxe)
    let rubblePlaced = 0;
    for (let x = 10; x <= 24; x += 4) {
      for (let y = 3; y < MAP_ROWS - 3; y++) {
        if (grid[y][x] === 'TRAIL' && rng.chance(0.55) && rubblePlaced < 6) {
          grid[y][x] = 'RUBBLE';
          rubblePlaced++;
        }
      }
    }
    if (rubblePlaced > 0) {
      changes.push({
        kind: 'AVALANCHE',
        before: 'Open cairn trail (,)',
        now: `${rubblePlaced} Avalanche Rubble (%) chokes [Pickaxe]`,
      });
    }

    // 2. Freeze-thaw cracks existing Black Ice (=) into wider Chasm (~) & glazes snow
    let crackedChasm = 0;
    let iceCount = 0;
    for (let y = 3; y < MAP_ROWS - 3; y++) {
      for (let x = 8; x < MAP_COLS - 8; x++) {
        if (grid[y][x] === 'ICE' && x >= 17 && crackedChasm < 4) {
          grid[y][x] = 'CHASM';
          crackedChasm++;
        } else if (grid[y][x] === 'FLOOR' && rng.chance(0.08) && iceCount < 7) {
          grid[y][x] = 'ICE';
          iceCount++;
        }
      }
    }
    if (crackedChasm > 0) {
      changes.push({
        kind: 'COLLAPSED ICE SHELF',
        before: 'Crossable Black Ice (=)',
        now: 'Shattered into wider Crevasse (~) [Pitons]',
      });
    } else if (iceCount > 0) {
      changes.push({
        kind: 'BLACK ICE',
        before: 'Packed snow (.)',
        now: `${iceCount} Black Ice (=) sheets [Crampons]`,
      });
    }

    // 3. Storm front pushes Razor Gales (") or Whiteout Fog (;) into middle regions
    if (rIdx >= 3 && rIdx <= 8) {
      const stormTile = rIdx % 2 === 0 ? 'GALE' : 'FOG';
      const stormX = 12 + (rIdx % 3) * 3;
      for (let y = 3; y <= MAP_ROWS - 4; y++) {
        if (grid[y][stormX] === 'FLOOR' || grid[y][stormX] === 'TRAIL') {
          grid[y][stormX] = stormTile;
        }
      }
      changes.push({
        kind: stormTile === 'FOG' ? 'WHITEOUT' : 'GALE FRONT',
        before: 'Calm ascent air',
        now: stormTile === 'FOG'
          ? 'Whiteout Fog (;) sweeps ridge [Lantern]'
          : 'Razor Gale (") cuts across trail [Cloak]',
      });
    }

    // 4. Region 5 Rope Chasm widens on return
    if (rIdx === 5) {
      for (let y = 4; y <= MAP_ROWS - 5; y++) {
        if (grid[y][20] !== 'WALL') grid[y][20] = 'CHASM';
      }
      changes.push({
        kind: 'COLLAPSED SPAN',
        before: 'Single chasm span',
        now: 'Bridge snapped — wider Crevasse (~) [Pitons]',
      });
    }

    // 5. Bypassed foes from ascent stalk the return trail, or a Rime Stalker enters the pass
    const bypassedFoes = region.enemies.filter((e) => e.alive && e.bypassed);
    if (bypassedFoes.length > 0) {
      for (const foe of bypassedFoes) {
        foe.blinded = 0;
        foe.stunned = 0;
        foe.hp = foe.maxHp;
        foe.name = `Returning ${foe.name}`;
        foe.returnedHunter = true;
      }
      changes.push({
        kind: 'RETURN AMBUSH',
        before: 'Blinded on ascent',
        now: `${bypassedFoes[0].name} hunts the descent`,
      });
    } else if (rIdx === 7 || rIdx === 5 || rIdx === 4) {
      const sx = 12;
      const sy = Math.floor(MAP_ROWS / 2);
      if (grid[sy][sx] === 'WALL' || grid[sy][sx] === 'CHASM') grid[sy][sx] = 'TRAIL';
      region.enemies.push(spawnReturnHunter('stalker', sx, sy, rIdx, 'shift', 'Return Rime Stalker'));
      changes.push({
        kind: 'NEW PREDATOR',
        before: 'Cleared on ascent',
        now: 'Return Rime Stalker (s) stalks descent',
      });
    }

    region.mutated = true;
    region.returnChanges = changes;
    region.returnSummary = changes.map((c) => `${c.kind}: ${c.now}`).join(' | ');
  }
}
