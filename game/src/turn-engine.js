/**
 * Core keyboard turn-based roguelike state engine for CAIRNLINE.
 * Manages @ movement, region traversal (1..9), gear collection, True Clue discovery,
 * Summit quest completion, return-journey pass mutation, enemy AI telegraphs,
 * and permadeath / victory run outcome reporting.
 */

import { GEAR_CATALOG, MAP_COLS, MAP_ROWS, TILES } from './pass-data.js';
import { generateMountainPass } from './pass-generator.js';
import { evaluateTileGate, getNearbyHazardGate } from './gear-gates.js';
import { mutatePassForReturn } from './return-mutation.js';
import { buildTacticalOptions, executeTacticalOption, manhattan } from './tactical-encounters.js';

export function createRunState(rawSeed = 'CAIRN-4821') {
  const pass = generateMountainPass(rawSeed);
  const startRegion = pass.regions[0];

  const state = {
    seed: pass.seed,
    seedNum: pass.seedNum,
    quest: pass.quest,
    regions: pass.regions,
    regionIndex: 0, // 0..8 -> Regions 1..9
    phase: 'ascent', // 'ascent' | 'return'
    outcome: 'playing', // 'playing' | 'dead' | 'victory'
    deathCause: null,
    deathRegion: null,
    turn: 1,
    returnTriggeredTurn: null,
    player: {
      x: startRegion.entryPos.x,
      y: startRegion.entryPos.y,
      hp: 20,
      maxHp: 20,
      ward: 0,
      gear: {},
    },
    stats: {
      highestRegion: 1,
      regionsVisited: 1,
      enemiesDefeated: 0,
      hazardsCrossed: 0,
      tacticsUsed: {
        shove: 0,
        rockslide: 0,
        bypass: 0,
        lure: 0,
        snare: 0,
        brace: 0,
        melee: 0,
      },
    },
    log: [],
    popups: [],
    shakeFrames: 0,
    shakePower: 0,
    hitstopFrames: 0,
    selectedTacticIndex: 0,
    nearbyGate: null,
    activeEncounter: null,
  };

  pushLog(state, `SEED ${state.seed} · QUEST: ${state.quest.title}. Cross Regions 1->9 and return alive.`, 'quest');
  pushLog(state, 'Find the True Cairn Clue (?) and alpine gear (c/p/l/r/t/b) to master hazards & encounters.', 'info');
  refreshDerivedState(state);
  return state;
}

export function pushLog(state, text, tone = 'info') {
  state.log.unshift({ turn: state.turn, text, tone });
  if (state.log.length > 24) state.log.length = 24;
}

export function pushPopup(state, x, y, text, color = '#ffd166') {
  state.popups.push({ x, y, text, color, ttl: 26 });
  if (state.popups.length > 10) state.popups.shift();
}

export function grantGear(state, gearId, quiet = false) {
  const spec = GEAR_CATALOG[gearId];
  if (!spec) return;
  if (!state.player.gear[gearId]) {
    state.player.gear[gearId] = {
      id: gearId,
      charges: spec.maxCharges,
      maxCharges: spec.maxCharges,
    };
    if (!quiet) {
      pushLog(state, `GEAR FOUND: ${spec.name} — gates ${spec.gates} & unlocks [${spec.tacticName}].`, 'good');
    }
  } else {
    state.player.gear[gearId].charges = spec.maxCharges;
  }
}

export function updateEnemyTelegraphs(state) {
  const region = state.regions[state.regionIndex];
  const { x: px, y: py } = state.player;
  for (const enemy of region.enemies) {
    if (!enemy.alive) {
      enemy.telegraph = null;
      continue;
    }
    if (enemy.stunned > 0) {
      enemy.telegraph = { kind: 'stunned', label: `STUNNED (${enemy.stunned}t)`, tx: enemy.x, ty: enemy.y };
      continue;
    }
    if (enemy.blinded > 0) {
      enemy.telegraph = { kind: 'blinded', label: `BLINDED (${enemy.blinded}t)`, tx: enemy.x, ty: enemy.y };
      continue;
    }
    const dist = manhattan(enemy.x, enemy.y, px, py);
    if (dist <= 2) {
      enemy.telegraph = { kind: 'attack', label: enemy.intentLabel, tx: px, ty: py };
    } else if (dist <= 7) {
      const dx = Math.sign(px - enemy.x);
      const dy = Math.sign(py - enemy.y);
      const stepX = Math.abs(px - enemy.x) >= Math.abs(py - enemy.y) ? enemy.x + dx : enemy.x;
      const stepY = Math.abs(px - enemy.x) >= Math.abs(py - enemy.y) ? enemy.y : enemy.y + dy;
      enemy.telegraph = { kind: 'advance', label: 'Stalking closer', tx: stepX, ty: stepY };
    } else {
      enemy.telegraph = { kind: 'patrol', label: 'Patrolling ridge', tx: enemy.x, ty: enemy.y };
    }
  }
}

export function refreshDerivedState(state) {
  const region = state.regions[state.regionIndex];
  updateEnemyTelegraphs(state);
  state.activeEncounter = buildTacticalOptions(state);
  state.nearbyGate = getNearbyHazardGate(region, state.player);
  if (state.activeEncounter && state.selectedTacticIndex >= state.activeEncounter.options.length) {
    state.selectedTacticIndex = 0;
  }
}

function applyPlayerDamage(state, amount, causeLabel, playSfx) {
  if (amount <= 0 || state.outcome !== 'playing') return;
  let dmg = amount;
  if (state.player.ward > 0) {
    const absorbed = Math.min(state.player.ward, dmg);
    state.player.ward -= absorbed;
    dmg -= absorbed;
  }
  state.player.hp = Math.max(0, state.player.hp - dmg);
  pushPopup(state, state.player.x, state.player.y, `-${dmg} HP`, '#f25f5c');
  state.shakeFrames = 8;
  state.shakePower = 5;
  state.hitstopFrames = 3;
  if (playSfx) playSfx('hurt');

  if (state.player.hp <= 0) {
    state.outcome = 'dead';
    state.deathCause = causeLabel;
    state.deathRegion = state.regions[state.regionIndex].name;
    pushLog(state, `FALLEN IN ${state.deathRegion.toUpperCase()}: ${causeLabel}. Run ended.`, 'danger');
    if (playSfx) playSfx('death');
  }
}

function resolveEnemyTurns(state, playSfx) {
  if (state.outcome !== 'playing') return;
  const region = state.regions[state.regionIndex];
  const player = state.player;
  const onLedge = region.grid[player.y][player.x] === 'LEDGE';

  for (const enemy of region.enemies) {
    if (!enemy.alive || state.outcome !== 'playing') continue;

    if (enemy.exposed > 0) enemy.exposed--;

    if (enemy.stunned > 0) {
      enemy.stunned--;
      continue;
    }
    if (enemy.blinded > 0) {
      enemy.blinded--;
      continue;
    }

    const dist = manhattan(enemy.x, enemy.y, player.x, player.y);
    if (dist <= 1 || (dist === 2 && enemy.snared === 0 && enemy.telegraph?.kind === 'attack')) {
      const dmg = Math.max(1, enemy.atk - (onLedge ? 2 : 0));
      pushLog(
        state,
        `${enemy.name} lands ${enemy.intentLabel}${onLedge ? ' (High Ledge -2)' : ''} for ${dmg} DMG!`,
        'danger'
      );
      applyPlayerDamage(state, dmg, `${enemy.name} (${enemy.intentLabel})`, playSfx);
      continue;
    }

    if (enemy.snared > 0) {
      enemy.snared--;
      continue;
    }

    if (dist <= 7) {
      const candidates = [];
      const dx = Math.sign(player.x - enemy.x);
      const dy = Math.sign(player.y - enemy.y);
      if (dx !== 0) candidates.push([enemy.x + dx, enemy.y]);
      if (dy !== 0) candidates.push([enemy.x, enemy.y + dy]);

      for (const [nx, ny] of candidates) {
        if (nx < 1 || nx >= MAP_COLS - 1 || ny < 1 || ny >= MAP_ROWS - 1) continue;
        const tileId = region.grid[ny][nx];
        if (TILES[tileId].solid || tileId === 'CHASM') continue;
        if (nx === player.x && ny === player.y) continue;
        const occupied = region.enemies.some((o) => o.alive && o.id !== enemy.id && o.x === nx && o.y === ny);
        if (occupied) continue;
        enemy.x = nx;
        enemy.y = ny;
        break;
      }
    }
  }
}

function checkTileInteractions(state, playSfx) {
  const region = state.regions[state.regionIndex];
  const player = state.player;
  const tileId = region.grid[player.y][player.x];

  // Pick up gear or alpine rations
  for (const item of region.items) {
    if (!item.picked && item.x === player.x && item.y === player.y) {
      item.picked = true;
      if (item.kind === 'gear') {
        grantGear(state, item.gearId);
        pushPopup(state, player.x, player.y, `+${GEAR_CATALOG[item.gearId].short}`, GEAR_CATALOG[item.gearId].color);
      } else {
        player.hp = Math.min(player.maxHp, player.hp + 6);
        for (const g of Object.values(player.gear)) {
          g.charges = Math.min(g.maxCharges, g.charges + 1);
        }
        pushLog(state, 'SUPPLIES: +6 HP & +1 charge to all carried alpine gear.', 'good');
        pushPopup(state, player.x, player.y, '+6 HP / +GEAR', '#5cc88a');
      }
      if (playSfx) playSfx('pickup');
    }
  }

  // Inspect Cairn Clue (?)
  for (const clue of region.clues) {
    if (!clue.discovered && clue.x === player.x && clue.y === player.y) {
      clue.discovered = true;
      if (clue.isTrue) {
        state.quest.trueClueFound = true;
        state.quest.trueClueText = clue.text;
        pushLog(state, `TRUE CLUE FOUND! ${clue.text}`, 'quest');
        pushPopup(state, player.x, player.y, 'TRUE CLUE!', '#ffd166');
      } else {
        state.quest.rumorsRead++;
        pushLog(state, clue.text, 'warn');
        pushPopup(state, player.x, player.y, 'RUMOR', '#9bb3c7');
      }
      if (playSfx) playSfx('clue');
    }
  }

  // Sheltered Hearth (+) restores HP & 1 gear charge once per phase
  if (tileId === 'CAMP') {
    const key = `hearth-r${region.index}-${state.phase}`;
    if (!state[key]) {
      state[key] = true;
      player.hp = Math.min(player.maxHp, player.hp + 5);
      for (const g of Object.values(player.gear)) {
        g.charges = Math.min(g.maxCharges, g.charges + 1);
      }
      pushLog(state, `SHELTERED HEARTH (+): Warmed up (+5 HP & +1 gear charge).`, 'good');
      pushPopup(state, player.x, player.y, '+5 HP', '#ffbe55');
      if (playSfx) playSfx('pickup');
    }
  }

  // Summit Objective (!) in Region 9 — True Clue prevents curse/trap backlash!
  if (tileId === 'GOAL' && !state.quest.objectiveDone) {
    const summitLiving = region.enemies.filter((e) => e.alive && !e.ordinary);
    if (state.quest.type === 'beast' && summitLiving.length > 0) {
      pushLog(state, 'Drive out the Crag-Wyrm (W) before claiming the Summit!', 'warn');
    } else {
      if (!state.quest.trueClueFound) {
        const backlash = state.quest.type === 'curse' ? 6 : 4;
        pushLog(state, `NO TRUE CLUE! Unprepared Summit ward backlash deals ${backlash} DMG!`, 'danger');
        applyPlayerDamage(state, backlash, 'Unprepared Summit Ward Backlash', playSfx);
      } else {
        pushLog(state, `TRUE CLUE PAYOFF: ${state.quest.cluePayoff}!`, 'quest');
      }
      if (state.outcome === 'playing') {
        completeSummitObjective(state, playSfx);
      }
    }
  }

  // Travel East (>) to next region
  if (tileId === 'EXIT_E' && state.regionIndex < state.regions.length - 1) {
    travelRegion(state, 1, playSfx);
    return;
  }

  // Travel West (<) to previous region, OR complete Return Victory at Region 1
  if (tileId === 'EXIT_W' && state.regionIndex > 0) {
    travelRegion(state, -1, playSfx);
    return;
  }

  if (state.phase === 'return' && state.regionIndex === 0 && player.x <= 4) {
    state.outcome = 'victory';
    pushLog(state, `SUMMIT RETURN COMPLETE! ${state.quest.title} accomplished in ${state.turn} turns.`, 'quest');
    if (playSfx) playSfx('victory');
  }
}

export function completeSummitObjective(state, playSfx) {
  if (state.quest.objectiveDone) return;
  state.quest.objectiveDone = true;
  mutatePassForReturn(state);
  pushLog(state, `QUEST OBJECTIVE COMPLETE: ${state.quest.targetName}!`, 'quest');
  pushLog(state, 'THE MOUNTAIN CALLS BACK! Avalanches, Black Ice & Gales have altered Regions 8->1!', 'danger');
  pushPopup(state, state.player.x, state.player.y, 'PASS CHANGED!', '#ffbe55');
  state.shakeFrames = 12;
  state.shakePower = 6;
  if (playSfx) playSfx('rockslide');
}

export function travelRegion(state, delta, playSfx) {
  const nextIdx = state.regionIndex + delta;
  if (nextIdx < 0 || nextIdx >= state.regions.length) return false;
  state.regionIndex = nextIdx;
  const target = state.regions[nextIdx];

  if (delta > 0) {
    state.player.x = target.entryPos.x;
    state.player.y = target.entryPos.y;
  } else {
    state.player.x = target.exitPos.x;
    state.player.y = target.exitPos.y;
  }

  if (state.phase === 'ascent') {
    if (!target.visitedAscent) {
      target.visitedAscent = true;
      state.stats.regionsVisited++;
    }
    state.stats.highestRegion = Math.max(state.stats.highestRegion, target.index);
    pushLog(state, `ENTERED ${target.name} (${target.elevation}) — ${target.ambient}`, 'info');
  } else {
    target.visitedReturn = true;
    const summary = target.returnSummary || 'Storm front intensifies along the descent.';
    pushLog(state, `RETURN DESCENT -> ${target.name} [PASS CHANGED]: ${summary}`, 'warn');
  }

  if (playSfx) playSfx('step');
  refreshDerivedState(state);
  return true;
}

export function stepMove(state, dx, dy, playSfx) {
  if (state.outcome !== 'playing') return false;
  const region = state.regions[state.regionIndex];
  const nx = state.player.x + dx;
  const ny = state.player.y + dy;

  if (nx < 0 || nx >= MAP_COLS || ny < 0 || ny >= MAP_ROWS) return false;

  // Bumping into a living enemy triggers direct melee strike or warns to pick tactic
  const foe = region.enemies.find((e) => e.alive && e.x === nx && e.y === ny);
  if (foe) {
    const opts = buildTacticalOptions(state);
    const meleeOpt = opts?.options.find((o) => o.id === 'direct_strike');
    if (meleeOpt) {
      return performTactic(state, meleeOpt.id, playSfx);
    }
    return false;
  }

  const tileId = region.grid[ny][nx];
  const gate = evaluateTileGate(tileId, state.player);

  if (gate.blocked) {
    pushLog(state, gate.msg, 'warn');
    if (gate.dmg > 0) {
      applyPlayerDamage(state, gate.dmg, gate.msg, playSfx);
    }
    if (playSfx) playSfx('blocked');
    refreshDerivedState(state);
    return false;
  }

  state.player.x = nx;
  state.player.y = ny;
  state.turn++;

  if (gate.clearTo) {
    region.grid[ny][nx] = gate.clearTo;
  }
  if (gate.gateUsed) {
    state.stats.hazardsCrossed++;
    pushLog(state, gate.msg, 'good');
  } else if (gate.msg) {
    pushLog(state, gate.msg, 'danger');
  }
  if (gate.dmg > 0) {
    applyPlayerDamage(state, gate.dmg, `${TILES[tileId].name} without ${GEAR_CATALOG[gate.missingGear].name}`, playSfx);
  } else if (playSfx) {
    playSfx('step');
  }

  if (state.outcome === 'playing') {
    checkTileInteractions(state, playSfx);
  }
  if (state.outcome === 'playing') {
    resolveEnemyTurns(state, playSfx);
  }
  refreshDerivedState(state);
  return true;
}

export function performTactic(state, optionIdOrIndex, playSfx) {
  if (state.outcome !== 'playing') return false;
  const enc = state.activeEncounter || buildTacticalOptions(state);
  if (!enc) return false;

  const option = typeof optionIdOrIndex === 'number'
    ? enc.options[optionIdOrIndex]
    : enc.options.find((o) => o.id === optionIdOrIndex);

  if (!option || !option.available) {
    if (option) pushLog(state, `${option.title} unavailable: ${option.unavailableReason}.`, 'warn');
    return false;
  }

  const ok = executeTacticalOption(state, option, {
    log: (text, tone) => pushLog(state, text, tone),
    popup: (x, y, text, color) => pushPopup(state, x, y, text, color),
    triggerShake: (power) => {
      state.shakeFrames = 8;
      state.shakePower = power;
      state.hitstopFrames = 3;
    },
    playSfx,
  });

  if (!ok) return false;
  state.turn++;

  // Beast quest auto-completes once Summit Crag-Wyrm is driven out!
  if (state.regionIndex === 8 && state.quest.type === 'beast' && !state.quest.objectiveDone) {
    const wyrmAlive = state.regions[8].enemies.some((e) => e.alive && e.type === 'guardian');
    if (!wyrmAlive) {
      completeSummitObjective(state, playSfx);
    }
  }

  if (state.outcome === 'playing') {
    resolveEnemyTurns(state, playSfx);
  }
  refreshDerivedState(state);
  return true;
}

export function waitTurn(state, playSfx) {
  if (state.outcome !== 'playing') return false;
  state.turn++;
  pushLog(state, 'You steady your footing and read the ridge (Wait 1 turn).', 'info');
  resolveEnemyTurns(state, playSfx);
  refreshDerivedState(state);
  return true;
}
