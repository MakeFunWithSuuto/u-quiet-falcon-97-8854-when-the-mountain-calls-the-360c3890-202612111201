/**
 * Gear-gated environmental hazard checks for CAIRNLINE.
 * Every piece of gear found in the mountain pass directly opens safe passage
 * through a specific alpine danger while also enabling combat tactics.
 */

import { GEAR_CATALOG, TILES } from './pass-data.js';

export function hasGear(player, gearId) {
  return Boolean(player.gear[gearId]);
}

export function evaluateTileGate(tileId, player) {
  const tile = TILES[tileId];
  if (!tile) return { blocked: true, dmg: 0, msg: 'Impassable rock.' };
  if (tile.solid) return { blocked: true, dmg: 0, msg: 'Sheer granite cliff.' };

  if (!tile.gateGear) {
    return { blocked: false, dmg: 0, gateUsed: null, msg: null };
  }

  const reqGear = GEAR_CATALOG[tile.gateGear];
  const carried = hasGear(player, tile.gateGear);

  if (tileId === 'CHASM') {
    if (carried) {
      return {
        blocked: false,
        dmg: 0,
        gateUsed: 'pitons',
        msg: 'Pitons & Rope anchor across the Crevasse (~) safely.',
      };
    }
    return {
      blocked: true,
      dmg: 0,
      missingGear: 'pitons',
      msg: `BLOCKED: Crevasse Chasm (~) requires ${reqGear.name} to cross!`,
    };
  }

  if (tileId === 'RUBBLE') {
    if (carried) {
      return {
        blocked: false,
        dmg: 0,
        clearTo: 'TRAIL',
        gateUsed: 'pickaxe',
        msg: 'Alpine Pickaxe breaks through Avalanche Rubble (%)!',
      };
    }
    return {
      blocked: true,
      dmg: 0,
      missingGear: 'pickaxe',
      msg: `BLOCKED: Avalanche Rubble (%) requires ${reqGear.name} to clear!`,
    };
  }

  if (tileId === 'ICE') {
    if (carried) {
      return {
        blocked: false,
        dmg: 0,
        gateUsed: 'crampons',
        msg: 'Iron Crampons bite into Black Ice (=) with full traction.',
      };
    }
    return {
      blocked: false,
      dmg: 3,
      slip: true,
      missingGear: 'crampons',
      msg: 'NO CRAMPONS! You skid across Black Ice (=) and take 3 bruising DMG!',
    };
  }

  if (tileId === 'FOG') {
    if (carried) {
      return {
        blocked: false,
        dmg: 0,
        gateUsed: 'lantern',
        msg: 'Storm Lantern cuts through Whiteout Fog (;).',
      };
    }
    return {
      blocked: false,
      dmg: 2,
      missingGear: 'lantern',
      msg: 'NO LANTERN! Disoriented in Whiteout Fog (;) — frostbite deals 2 DMG.',
    };
  }

  if (tileId === 'GALE') {
    if (carried) {
      return {
        blocked: false,
        dmg: 0,
        gateUsed: 'cloak',
        msg: 'Thermal Cloak shields you against Razor Wind Vent (").',
      };
    }
    return {
      blocked: false,
      dmg: 3,
      missingGear: 'cloak',
      msg: 'NO THERMAL CLOAK! Razor Wind Vent (") shears you for 3 frost DMG!',
    };
  }

  if (tileId === 'WARD') {
    if (carried) {
      return {
        blocked: false,
        dmg: 0,
        clearTo: 'TRAIL',
        gateUsed: 'bell',
        msg: 'Copper Bell chime dissolves the Curse Echo Ward (*)!',
      };
    }
    return {
      blocked: true,
      dmg: 2,
      missingGear: 'bell',
      msg: `BLOCKED: Curse Ward (*) repels you (-2 HP). Find ${reqGear.name}!`,
    };
  }

  return { blocked: false, dmg: 0, gateUsed: null, msg: null };
}

export function getNearbyHazardGate(region, player) {
  const dirs = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [2, 0], [-2, 0], [0, 2], [0, -2],
  ];
  for (const [dx, dy] of dirs) {
    const nx = player.x + dx;
    const ny = player.y + dy;
    if (ny < 0 || ny >= region.grid.length || nx < 0 || nx >= region.grid[0].length) continue;
    const tileId = region.grid[ny][nx];
    const tile = TILES[tileId];
    if (tile && tile.gateGear) {
      const gear = GEAR_CATALOG[tile.gateGear];
      return {
        tileId,
        tileName: tile.name,
        glyph: tile.glyph,
        gearId: tile.gateGear,
        gearName: gear.name,
        unlocked: hasGear(player, tile.gateGear),
        x: nx,
        y: ny,
      };
    }
  }
  return null;
}
