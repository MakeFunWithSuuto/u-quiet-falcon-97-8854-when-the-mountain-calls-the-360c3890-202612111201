/**
 * Ordinary-encounter tactical choice analyzer & executor for CAIRNLINE.
 * Evaluates adjacent ASCII terrain (= ice, ~ chasm, : loose scree, ^ ledge, # wall),
 * enemy telegraphed intent, and carried gear charges to produce real tactical choices
 * with transparent consequences and tradeoffs.
 */

import { GEAR_CATALOG, MAP_COLS, MAP_ROWS, TILES } from './pass-data.js';

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

export function findPrimaryEncounter(state) {
  const region = state.regions[state.regionIndex];
  const alive = region.enemies.filter((e) => e.alive);
  if (alive.length === 0) return null;

  let best = null;
  let bestDist = Infinity;
  for (const enemy of alive) {
    const d = manhattan(state.player.x, state.player.y, enemy.x, enemy.y);
    if (d <= 5 && d < bestDist) {
      best = enemy;
      bestDist = d;
    }
  }
  return best ? { enemy: best, dist: bestDist } : null;
}

function getPushDirection(px, py, ex, ey) {
  const dx = ex - px;
  const dy = ey - py;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return { dx: dx >= 0 ? 1 : -1, dy: 0, compass: dx >= 0 ? 'East' : 'West' };
  }
  return { dx: 0, dy: dy >= 0 ? 1 : -1, compass: dy >= 0 ? 'South' : 'North' };
}

function simulateShove(region, px, py, enemy) {
  const { dx, dy, compass } = getPushDirection(px, py, enemy.x, enemy.y);
  let x = enemy.x;
  let y = enemy.y;
  let steps = 2;
  let slidOnIce = false;
  let fellInChasm = false;
  let hitWall = false;
  let path = [];

  for (let i = 0; i < 6 && steps > 0; i++) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 1 || nx >= MAP_COLS - 1 || ny < 1 || ny >= MAP_ROWS - 1) {
      hitWall = true;
      break;
    }
    const tileId = region.grid[ny][nx];
    if (TILES[tileId].solid) {
      hitWall = true;
      break;
    }
    x = nx;
    y = ny;
    path.push({ x, y, tileId });
    if (tileId === 'CHASM') {
      fellInChasm = true;
      break;
    }
    if (tileId === 'ICE') {
      slidOnIce = true;
      // Black ice keeps momentum sliding!
      continue;
    }
    steps--;
  }

  return { dx, dy, compass, endX: x, endY: y, path, slidOnIce, fellInChasm, hitWall };
}

function findAdjacentScree(region, ex, ey) {
  const offsets = [
    [0, 0], [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, -1], [-1, -1], [1, 1], [-1, 1],
    [0, -2], [0, 2], [-2, 0], [2, 0],
  ];
  for (const [dx, dy] of offsets) {
    const x = ex + dx;
    const y = ey + dy;
    if (x >= 1 && x < MAP_COLS - 1 && y >= 1 && y < MAP_ROWS - 1) {
      if (region.grid[y][x] === 'SCREE') return { x, y };
    }
  }
  return null;
}

function findBaitTile(region, ex, ey) {
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [dx, dy] of dirs) {
    const x = ex + dx;
    const y = ey + dy;
    if (x < 1 || x >= MAP_COLS - 1 || y < 1 || y >= MAP_ROWS - 1) continue;
    const id = region.grid[y][x];
    if (id === 'CHASM' || id === 'ICE' || id === 'SCREE' || id === 'GALE') {
      return { x, y, tileId: id, tileName: TILES[id].name };
    }
  }
  return null;
}

export function buildTacticalOptions(state) {
  const found = findPrimaryEncounter(state);
  if (!found) return null;

  const { enemy, dist } = found;
  const region = state.regions[state.regionIndex];
  const player = state.player;
  const options = [];
  const onLedge = region.grid[player.y][player.x] === 'LEDGE';
  const enemyAtk = Math.max(1, enemy.atk - (onLedge ? 2 : 0) - (player.ward > 0 ? 3 : 0));
  const enemyWillHit = dist <= 2 && enemy.stunned === 0 && enemy.blinded === 0;

  // 1. CRAMPON SHOVE (requires Iron Crampons + dist <= 2; real dilemma: cracks = into ~ & burns scarce Grip!)
  if (player.gear.crampons) {
    const charges = player.gear.crampons.charges;
    const lastWarn = charges === 1 ? ' · LAST GRIP!' : '';
    const sim = simulateShove(region, player.x, player.y, enemy);
    let outcomeTag = `PUSH 2T · BREAKS LUNGE${lastWarn}`;
    let detail = `Shove ${enemy.name} ${sim.compass} to break ${enemy.intentLabel}; spends Grip.`;
    let badge = 'CONTROL';

    if (sim.fellInChasm) {
      outcomeTag = sim.slidOnIce
        ? `CHASM KILL · 0 DMG · CRACKS = TO ~${lastWarn}`
        : `CHASM KILL · 0 DMG · NO DROP${lastWarn}`;
      detail = sim.slidOnIce
        ? `Kills ${enemy.name} instantly, but shatters = Ice into ~ Chasm (blocks return shelf).`
        : `Plunges ${enemy.name} into ~ Chasm; loses ration drop & spends Grip.`;
      badge = 'LETHAL';
    } else if (sim.hitWall) {
      outcomeTag = `WALL SLAM: 6 DMG + STUN 2T${lastWarn}`;
      detail = `Slam ${enemy.name} into Granite Cliff (#) for 6 DMG + 2-turn Stun.`;
      badge = 'STUN';
    } else if (sim.slidOnIce) {
      outcomeTag = `ICE SKID: 4 DMG + STUN 1T${lastWarn}`;
      detail = `Send ${enemy.name} skidding ${sim.compass} across Black Ice (=).`;
      badge = 'ICE';
    }

    options.push({
      id: 'crampon_shove',
      key: String(options.length + 1),
      gearId: 'crampons',
      title: 'Crampon Shove',
      cost: charges > 0 ? `-1 Grip (${charges} left${charges === 1 ? '!' : ''})` : '0 Grip left',
      available: charges > 0 && dist <= 2,
      unavailableReason: charges <= 0 ? 'No Grip left' : 'Move within 2 tiles',
      badge,
      outcomeTag,
      detail,
      sim,
      highlightTiles: sim.path,
    });
  }

  // 2. PICKAXE SHATTER SCREE / CLEAVE (true rival option: kills cleanly for 11 DMG, but clogs return trail with % Rubble!)
  if (player.gear.pickaxe) {
    const charges = player.gear.pickaxe.charges;
    const scree = findAdjacentScree(region, enemy.x, enemy.y);
    const clueBonus = state.quest.trueClueFound && !enemy.ordinary ? 6 : 0;
    const screeDmg = 11 + clueBonus;
    if (scree) {
      const kills = enemy.hp <= screeDmg;
      options.push({
        id: 'pickaxe_scree',
        key: String(options.length + 1),
        gearId: 'pickaxe',
        title: 'Shatter Loose Scree',
        cost: charges > 0 ? `-1 Edge (${charges} left)` : '0 Edge left',
        available: charges > 0 && dist <= 3,
        unavailableReason: charges <= 0 ? 'No Edge left' : 'Move within 3 tiles',
        badge: 'ROCKSLIDE',
        outcomeTag: `${screeDmg} DMG${kills ? ' (KILL)' : ' + STUN 2T'} · SEALS TRAIL WITH % RUBBLE`,
        detail: `Saves Crampon Grip & kills ${enemy.name}, but buries the return corridor in % Rubble.`,
        scree,
        screeDmg,
        highlightTiles: [{ x: scree.x, y: scree.y, tileId: 'SCREE' }, { x: enemy.x, y: enemy.y, tileId: 'RUBBLE' }],
      });
    } else {
      const cleaveDmg = 8 + (state.quest.trueClueFound && !enemy.ordinary ? 3 : 0);
      options.push({
        id: 'pickaxe_cleave',
        key: String(options.length + 1),
        gearId: 'pickaxe',
        title: 'Pickaxe Armor Cleave',
        cost: charges > 0 ? `-1 Edge (${charges} left)` : '0 Edge left',
        available: charges > 0 && dist <= 2,
        unavailableReason: charges <= 0 ? 'No Edge left' : 'Move within 2 tiles',
        badge: 'HEAVY',
        outcomeTag: `${cleaveDmg} DMG + EXPOSE · TAKE ${enemyWillHit ? Math.max(1, enemyAtk - 1) : 0} DMG`,
        detail: `Heavy alpine swing breaks armor for ${cleaveDmg} DMG; commits to close range.`,
        cleaveDmg,
        highlightTiles: [{ x: enemy.x, y: enemy.y, tileId: 'FLOOR' }],
      });
    }
  }

  // 3. STORM LANTERN FLARE FLASH (requires Storm Lantern)
  if (player.gear.lantern) {
    const charges = player.gear.lantern.charges;
    const strong = enemy.fearsLight;
    options.push({
      id: 'lantern_flare',
      key: String(options.length + 1),
      gearId: 'lantern',
      title: 'Storm Lantern Flare',
      cost: charges > 0 ? `-1 Oil (${charges} left)` : '0 Oil left',
      available: charges > 0 && dist <= 4,
      unavailableReason: charges <= 0 ? 'No Oil left' : 'Out of flare range',
      badge: 'BYPASS',
      outcomeTag: strong
        ? 'BLIND & PANIC 3T · SLIP PAST · RETURNS LATER'
        : 'DAZZLE 2T · REDUCES ATK · FOE SURVIVES',
      detail: strong
        ? `Dazzle ${enemy.name} so you pass at 0 HP risk — warning: it stalks the return descent!`
        : `Blinding burst staggers ${enemy.name} for 2 turns, opening a safe retreat window.`,
      highlightTiles: [{ x: enemy.x, y: enemy.y, tileId: 'CAMP' }],
    });
  }

  // 4. PITON SNARE / COPPER BELL LURE / THERMAL BRACE (only if fewer than 3 gear tactics so Direct Strike is always visible as [4]!)
  if (player.gear.bell && options.length < 3) {
    const charges = player.gear.bell.charges;
    const bait = findBaitTile(region, enemy.x, enemy.y);
    options.push({
      id: 'bell_lure',
      key: String(options.length + 1),
      gearId: 'bell',
      title: 'Copper Bell Echo Lure',
      cost: charges > 0 ? `-1 Chime (${charges} left)` : '0 Chime left',
      available: charges > 0 && dist <= 4,
      unavailableReason: charges <= 0 ? 'No Chime left' : 'Out of echo range',
      badge: 'BAIT',
      outcomeTag: bait
        ? `PULLS ONTO ${bait.tileName.toUpperCase()} · 0 DMG TAKEN`
        : 'STUNS 1T + BREAKS WARD · 0 DMG TAKEN',
      detail: bait
        ? `Ring false echo to pull ${enemy.name} onto ${bait.tileName} without melee risk.`
        : `Resonant chime disrupts ${enemy.name} intent for 1 turn.`,
      bait,
      highlightTiles: bait ? [{ x: bait.x, y: bait.y, tileId: bait.tileId }] : [],
    });
  } else if (player.gear.pitons && options.length < 3) {
    const charges = player.gear.pitons.charges;
    options.push({
      id: 'piton_snare',
      key: String(options.length + 1),
      gearId: 'pitons',
      title: 'Piton Tether Snare',
      cost: charges > 0 ? `-1 Pin (${charges} left)` : '0 Pins left',
      available: charges > 0 && dist <= 3,
      unavailableReason: charges <= 0 ? 'No Pins left' : 'Move within 3 tiles',
      badge: 'SNARE',
      outcomeTag: 'SNARE 2T + EXPOSE (+3 DMG) · CANCELS CHARGE',
      detail: `Drive rope anchor across ${enemy.name}'s path, halting it and exposing its flank.`,
      highlightTiles: [{ x: enemy.x, y: enemy.y, tileId: 'LEDGE' }],
    });
  } else if (player.gear.cloak && options.length < 3) {
    const charges = player.gear.cloak.charges;
    options.push({
      id: 'cloak_brace',
      key: String(options.length + 1),
      gearId: 'cloak',
      title: 'Thermal Cloak Brace',
      cost: charges > 0 ? `-1 Warmth (${charges} left)` : '0 Warmth left',
      available: charges > 0,
      unavailableReason: 'No Warmth left',
      badge: 'COUNTER',
      outcomeTag: 'BLOCK 4 DMG + COUNTER 5 DMG · SAFE TRADE',
      detail: `Wrap thermal wool against frostbite & counter-strike as ${enemy.name} lunges.`,
      highlightTiles: [{ x: player.x, y: player.y, tileId: 'GALE' }],
    });
  }

  // Always include zero-cost DIRECT MELEE STRIKE as Option 4 so the player feels the true gear tradeoff!
  const meleeDmg = 5 + (enemy.exposed > 0 ? 3 : 0);
  const killsNow = enemy.hp <= meleeDmg;
  options.push({
    id: 'direct_strike',
    key: String(options.length + 1),
    gearId: null,
    title: 'Direct Trail Strike',
    cost: '0 Gear Cost',
    available: dist <= 2,
    unavailableReason: 'Step closer (WASD)',
    badge: killsNow ? 'FINISH' : 'RISKY',
    outcomeTag: killsNow
      ? `DEAL ${meleeDmg} DMG · KILLS FOE · 0 DMG TAKEN`
      : `DEAL ${meleeDmg} DMG · TAKE ${enemyWillHit ? enemyAtk : 0} DMG FROM LUNGE`,
    detail: killsNow
      ? `Finish ${enemy.name} cleanly without spending any gear charges.`
      : `Save gear charges by trading blows directly against ${enemy.intentLabel}.`,
    highlightTiles: [{ x: enemy.x, y: enemy.y, tileId: 'FLOOR' }],
  });

  return {
    enemy,
    dist,
    onLedge,
    options: options.slice(0, 5),
  };
}

export function executeTacticalOption(state, option, helpers) {
  const region = state.regions[state.regionIndex];
  const player = state.player;
  const found = findPrimaryEncounter(state);
  if (!found || !option || !option.available) return false;

  const { enemy } = found;
  const { log, popup, triggerShake, playSfx } = helpers;

  if (option.id === 'crampon_shove') {
    player.gear.crampons.charges--;
    const sim = option.sim;
    enemy.x = sim.endX;
    enemy.y = sim.endY;
    state.stats.tacticsUsed.shove++;

    if (sim.fellInChasm) {
      enemy.hp = 0;
      enemy.alive = false;
      state.stats.enemiesDefeated++;
      // Real consequence: shoving across Black Ice fractures the ice shelf into open Chasm (~)!
      for (const step of sim.path) {
        if (step.tileId === 'ICE') region.grid[step.y][step.x] = 'CHASM';
      }
      log(`CRAMPON SHOVE! ${enemy.name} plunges into Crevasse (~) — ice shelf cracks into Chasm (~)!`, 'good');
      popup(sim.endX, sim.endY, 'CHASM KILL!', '#7cd4f5');
      triggerShake(6);
      playSfx('chasm');
    } else if (sim.hitWall) {
      enemy.hp = Math.max(0, enemy.hp - 6);
      enemy.stunned = Math.max(enemy.stunned, 2);
      log(`CRAMPON SHOVE! Slammed ${enemy.name} into cliff (#) for 6 DMG + Stun 2t!`, 'good');
      popup(enemy.x, enemy.y, '-6 SLAM!', '#7cd4f5');
      if (enemy.hp <= 0) {
        enemy.alive = false;
        state.stats.enemiesDefeated++;
      }
      triggerShake(5);
      playSfx('hit');
    } else if (sim.slidOnIce) {
      enemy.hp = Math.max(0, enemy.hp - 4);
      enemy.stunned = Math.max(enemy.stunned, 1);
      log(`CRAMPON SHOVE! ${enemy.name} skids across Black Ice (=): 4 DMG + Stun 1t!`, 'good');
      popup(enemy.x, enemy.y, '-4 SLIDE!', '#7cd4f5');
      if (enemy.hp <= 0) {
        enemy.alive = false;
        state.stats.enemiesDefeated++;
      }
      triggerShake(3);
      playSfx('ice');
    } else {
      enemy.stunned = Math.max(enemy.stunned, 1);
      log(`CRAMPON SHOVE! Pushed ${enemy.name} 2 tiles ${sim.compass}, cancelling its lunge.`, 'good');
      popup(enemy.x, enemy.y, 'SHOVED!', '#7cd4f5');
      playSfx('hit');
    }
    return true;
  }

  if (option.id === 'pickaxe_scree') {
    player.gear.pickaxe.charges--;
    const scree = option.scree;
    const dmg = option.screeDmg || 11;
    region.grid[scree.y][scree.x] = 'RUBBLE';
    if (region.grid[enemy.y][enemy.x] === 'TRAIL' || region.grid[enemy.y][enemy.x] === 'FLOOR') {
      region.grid[enemy.y][enemy.x] = 'RUBBLE';
    }
    enemy.hp = Math.max(0, enemy.hp - dmg);
    enemy.stunned = Math.max(enemy.stunned, 2);
    state.stats.tacticsUsed.rockslide++;
    log(`SCREE COLLAPSE! Pickaxe rockslide hits ${enemy.name} (-${dmg} HP) — Rubble (%) seals tile.`, 'good');
    popup(enemy.x, enemy.y, `-${dmg} SCREE!`, '#f4a261');
    if (enemy.hp <= 0) {
      enemy.alive = false;
      state.stats.enemiesDefeated++;
    }
    triggerShake(7);
    playSfx('rockslide');
    return true;
  }

  if (option.id === 'pickaxe_cleave') {
    player.gear.pickaxe.charges--;
    const dmg = option.cleaveDmg || 8;
    enemy.hp = Math.max(0, enemy.hp - dmg);
    enemy.exposed = Math.max(enemy.exposed, 2);
    state.stats.tacticsUsed.rockslide++;
    log(`PICKAXE CLEAVE! Cracked ${enemy.name}'s guard for ${dmg} DMG (Exposed 2t).`, 'good');
    popup(enemy.x, enemy.y, `-${dmg} CLEAVE!`, '#f4a261');
    if (enemy.hp <= 0) {
      enemy.alive = false;
      state.stats.enemiesDefeated++;
    }
    triggerShake(4);
    playSfx('hit');
    return true;
  }

  if (option.id === 'lantern_flare') {
    player.gear.lantern.charges--;
    const turns = enemy.fearsLight ? 3 : 2;
    enemy.blinded = Math.max(enemy.blinded, turns);
    enemy.bypassed = true;
    state.stats.tacticsUsed.bypass++;
    // Push panicking foe 1 tile sideways/away so trail opens immediately
    const { dx, dy } = getPushDirection(player.x, player.y, enemy.x, enemy.y);
    const nx = enemy.x + dx;
    const ny = enemy.y + dy;
    if (nx >= 1 && nx < MAP_COLS - 1 && ny >= 1 && ny < MAP_ROWS - 1 && !TILES[region.grid[ny][nx]].solid && region.grid[ny][nx] !== 'CHASM') {
      enemy.x = nx;
      enemy.y = ny;
    }
    log(`FLARE FLASH! ${enemy.name} recoils blind (${turns}t) — slip past safely (warning: it remembers on descent).`, 'warn');
    popup(enemy.x, enemy.y, `BLIND ${turns}T!`, '#ffd166');
    playSfx('flare');
    return true;
  }

  if (option.id === 'bell_lure') {
    player.gear.bell.charges--;
    state.stats.tacticsUsed.lure++;
    if (option.bait) {
      enemy.x = option.bait.x;
      enemy.y = option.bait.y;
      if (option.bait.tileId === 'CHASM') {
        enemy.hp = 0;
        enemy.alive = false;
        state.stats.enemiesDefeated++;
        log(`ECHO LURE! ${enemy.name} lunges toward the phantom chime and plunges into the Crevasse (~)!`, 'good');
        popup(enemy.x, enemy.y, 'LURED -> CHASM!', '#c77dff');
        triggerShake(6);
      } else {
        enemy.stunned = Math.max(enemy.stunned, 1);
        enemy.exposed = Math.max(enemy.exposed, 2);
        log(`ECHO LURE! Baited ${enemy.name} onto ${option.bait.tileName} (Exposed 2t, Stun 1t).`, 'good');
        popup(enemy.x, enemy.y, 'BAITED!', '#c77dff');
      }
    } else {
      enemy.stunned = Math.max(enemy.stunned, 1);
      log(`COPPER BELL! Chime disorients ${enemy.name} (Stun 1t).`, 'good');
      popup(enemy.x, enemy.y, 'CHIME STUN!', '#c77dff');
    }
    playSfx('bell');
    return true;
  }

  if (option.id === 'piton_snare') {
    player.gear.pitons.charges--;
    enemy.snared = Math.max(enemy.snared, 2);
    enemy.stunned = Math.max(enemy.stunned, 1);
    enemy.exposed = Math.max(enemy.exposed, 2);
    state.stats.tacticsUsed.snare++;
    log(`PITON SNARE! Anchored rope trips ${enemy.name} (Snared 2t, Exposed +3 DMG).`, 'good');
    popup(enemy.x, enemy.y, 'SNARED!', '#a8dadc');
    playSfx('hit');
    return true;
  }

  if (option.id === 'cloak_brace') {
    player.gear.cloak.charges--;
    player.ward = 4;
    enemy.hp = Math.max(0, enemy.hp - 5);
    state.stats.tacticsUsed.brace++;
    log(`THERMAL BRACE! Ward +4 blocks gale/frost while countering ${enemy.name} for 5 DMG.`, 'good');
    popup(enemy.x, enemy.y, '-5 COUNTER!', '#5cc88a');
    if (enemy.hp <= 0) {
      enemy.alive = false;
      state.stats.enemiesDefeated++;
    }
    playSfx('hit');
    return true;
  }

  if (option.id === 'direct_strike') {
    const dmg = 5 + (enemy.exposed > 0 ? 3 : 0);
    enemy.hp = Math.max(0, enemy.hp - dmg);
    state.stats.tacticsUsed.melee++;
    log(`TRAIL STRIKE! Hit ${enemy.name} for ${dmg} DMG (0 gear spent).`, 'info');
    popup(enemy.x, enemy.y, `-${dmg} HP`, '#ffffff');
    if (enemy.hp <= 0) {
      enemy.alive = false;
      state.stats.enemiesDefeated++;
      log(`${enemy.name} defeated!`, 'good');
    }
    triggerShake(3);
    playSfx('hit');
    return true;
  }

  return false;
}
