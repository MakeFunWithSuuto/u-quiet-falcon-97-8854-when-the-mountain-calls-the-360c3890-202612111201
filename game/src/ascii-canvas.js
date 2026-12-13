/**
 * High-contrast ASCII map canvas renderer for CAIRNLINE (34x15 grid, 23x30px cells).
 * Draws large, thumbnail-legible monospace ASCII glyphs with radial lantern illumination,
 * telegraphed enemy lunge vectors, compact [1]/[2] tactical terrain pips, and return-storm accents.
 */

import { MAP_COLS, MAP_ROWS, TILES } from './pass-data.js';

export function createAsciiRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const CELL_W = 23;
  const CELL_H = 30;
  const PAD_X = 10;
  const PAD_Y = 8;
  const LOGICAL_W = PAD_X * 2 + MAP_COLS * CELL_W;
  const LOGICAL_H = PAD_Y * 2 + MAP_ROWS * CELL_H;

  function syncCanvasSize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(LOGICAL_W * dpr) || canvas.height !== Math.round(LOGICAL_H * dpr)) {
      canvas.width = Math.round(LOGICAL_W * dpr);
      canvas.height = Math.round(LOGICAL_H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function cellCenter(x, y) {
    return {
      cx: PAD_X + x * CELL_W + CELL_W / 2,
      cy: PAD_Y + y * CELL_H + CELL_H / 2,
    };
  }

  function drawCornerPip(x, y, label, bgColor, fgColor = '#0a0f14') {
    const px = PAD_X + x * CELL_W;
    const py = PAD_Y + y * CELL_H;
    ctx.fillStyle = bgColor;
    ctx.fillRect(px + CELL_W - 14, py, 14, 12);
    ctx.font = '900 10px "JetBrains Mono", "Fira Code", Consolas, monospace';
    ctx.fillStyle = fgColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, px + CELL_W - 7, py + 6.5);
  }

  function drawTileBackground(x, y, tile, isMutatedTile, returnPhase) {
    const px = PAD_X + x * CELL_W;
    const py = PAD_Y + y * CELL_H;
    ctx.fillStyle = tile.bg;
    ctx.fillRect(px, py, CELL_W, CELL_H);

    if (tile.id === 'WALL') {
      ctx.fillStyle = '#212d38';
      ctx.fillRect(px + 1, py + 1, CELL_W - 2, 4);
    } else if (tile.id === 'ICE') {
      ctx.fillStyle = 'rgba(124, 212, 245, 0.16)';
      ctx.fillRect(px + 1, py + 1, CELL_W - 2, CELL_H - 2);
    } else if (tile.id === 'CHASM') {
      ctx.fillStyle = '#03060a';
      ctx.fillRect(px + 1, py + 1, CELL_W - 2, CELL_H - 2);
      ctx.strokeStyle = 'rgba(72, 130, 175, 0.42)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, CELL_W - 1, CELL_H - 1);
    } else if (tile.id === 'RUBBLE') {
      ctx.fillStyle = 'rgba(244, 162, 97, 0.22)';
      ctx.fillRect(px + 1, py + 1, CELL_W - 2, CELL_H - 2);
    } else if (tile.id === 'GALE') {
      ctx.fillStyle = 'rgba(100, 223, 223, 0.16)';
      ctx.fillRect(px + 1, py + 1, CELL_W - 2, CELL_H - 2);
    } else if (tile.id === 'LEDGE') {
      ctx.fillStyle = 'rgba(216, 180, 108, 0.16)';
      ctx.fillRect(px + 1, py + 1, CELL_W - 2, CELL_H - 2);
    }

    if (returnPhase && isMutatedTile) {
      ctx.strokeStyle = 'rgba(244, 132, 85, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(px + 0.7, py + 0.7, CELL_W - 1.4, CELL_H - 1.4);
    }
  }

  function render(state) {
    syncCanvasSize();
    const region = state.regions[state.regionIndex];
    const player = state.player;
    const returnPhase = state.phase === 'return';

    ctx.save();
    if (state.shakeFrames > 0) {
      const mag = state.shakePower * (state.shakeFrames / 10);
      ctx.translate(Math.sin(state.shakeFrames * 7.3) * mag, Math.cos(state.shakeFrames * 9.1) * mag * 0.6);
    }

    ctx.fillStyle = returnPhase ? '#140f13' : '#0b1016';
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    if (returnPhase) {
      const grad = ctx.createLinearGradient(0, 0, LOGICAL_W, LOGICAL_H);
      grad.addColorStop(0, 'rgba(235, 104, 62, 0.11)');
      grad.addColorStop(0.55, 'rgba(18, 22, 32, 0)');
      grad.addColorStop(1, 'rgba(124, 212, 245, 0.09)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    }

    // Draw large, crisp ASCII terrain glyphs
    ctx.font = '700 22px "JetBrains Mono", "Fira Code", "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let y = 0; y < MAP_ROWS; y++) {
      for (let x = 0; x < MAP_COLS; x++) {
        const tileId = region.grid[y][x];
        const origId = region.originalGrid[y][x];
        const tile = TILES[tileId];
        const isMutated = returnPhase && tileId !== origId;
        drawTileBackground(x, y, tile, isMutated, returnPhase);

        const { cx, cy } = cellCenter(x, y);
        ctx.fillStyle = tile.fg;
        ctx.fillText(tile.glyph, cx, cy + 1);
      }
    }

    // Warm lantern radial glow centered on @
    const pCenter = cellCenter(player.x, player.y);
    const lanternRadius = player.gear.lantern ? 220 : 155;
    const aura = ctx.createRadialGradient(pCenter.cx, pCenter.cy, 10, pCenter.cx, pCenter.cy, lanternRadius);
    aura.addColorStop(0, 'rgba(255, 198, 92, 0.22)');
    aura.addColorStop(0.5, 'rgba(255, 190, 85, 0.07)');
    aura.addColorStop(1, 'rgba(255, 190, 85, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(PAD_X, PAD_Y, MAP_COLS * CELL_W, MAP_ROWS * CELL_H);

    // Subtle in-grid tactical vector overlays (no bulky text banners)
    if (state.activeEncounter && state.outcome === 'playing') {
      const enc = state.activeEncounter;
      const shoveOpt = enc.options.find((o) => o.id === 'crampon_shove' && o.available);
      if (shoveOpt && shoveOpt.sim && shoveOpt.sim.path.length > 0) {
        ctx.save();
        for (const step of shoveOpt.sim.path) {
          const sx = PAD_X + step.x * CELL_W;
          const sy = PAD_Y + step.y * CELL_H;
          ctx.fillStyle = shoveOpt.sim.fellInChasm
            ? 'rgba(124, 212, 245, 0.24)'
            : 'rgba(124, 212, 245, 0.14)';
          ctx.fillRect(sx + 1, sy + 1, CELL_W - 2, CELL_H - 2);
          ctx.strokeStyle = '#7cd4f5';
          ctx.lineWidth = 1.6;
          ctx.strokeRect(sx + 1, sy + 1, CELL_W - 2, CELL_H - 2);
        }
        const last = shoveOpt.sim.path[shoveOpt.sim.path.length - 1];
        const ePos = cellCenter(enc.enemy.x, enc.enemy.y);
        const lPos = cellCenter(last.x, last.y);
        ctx.strokeStyle = '#7cd4f5';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.moveTo(ePos.cx, ePos.cy);
        ctx.lineTo(lPos.cx, lPos.cy);
        ctx.stroke();
        ctx.setLineDash([]);
        drawCornerPip(last.x, last.y, '1', '#7cd4f5');
        ctx.restore();
      }

      const screeOpt = enc.options.find((o) => o.id === 'pickaxe_scree' && o.available);
      if (screeOpt && screeOpt.scree) {
        const sx = PAD_X + screeOpt.scree.x * CELL_W;
        const sy = PAD_Y + screeOpt.scree.y * CELL_H;
        ctx.strokeStyle = '#f4a261';
        ctx.lineWidth = 2;
        ctx.strokeRect(sx + 1, sy + 1, CELL_W - 2, CELL_H - 2);
        drawCornerPip(screeOpt.scree.x, screeOpt.scree.y, '2', '#f4a261');
      }
    }

    // Draw Cairn Clues (?)
    ctx.font = '800 22px "JetBrains Mono", "Fira Code", "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const clue of region.clues) {
      const px = PAD_X + clue.x * CELL_W;
      const py = PAD_Y + clue.y * CELL_H;
      const { cx, cy } = cellCenter(clue.x, clue.y);
      ctx.fillStyle = clue.discovered ? 'rgba(92, 200, 138, 0.24)' : 'rgba(255, 209, 102, 0.26)';
      ctx.fillRect(px + 1, py + 1, CELL_W - 2, CELL_H - 2);
      ctx.strokeStyle = clue.discovered ? '#5cc88a' : '#ffd166';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 1, py + 1, CELL_W - 2, CELL_H - 2);
      ctx.fillStyle = clue.discovered ? '#8bf0b3' : '#ffd166';
      ctx.fillText('?', cx, cy + 1);
    }

    // Draw Gear & Supply pickups
    for (const item of region.items) {
      if (item.picked) continue;
      const px = PAD_X + item.x * CELL_W;
      const py = PAD_Y + item.y * CELL_H;
      const { cx, cy } = cellCenter(item.x, item.y);
      ctx.fillStyle = 'rgba(100, 223, 223, 0.16)';
      ctx.fillRect(px + 1, py + 1, CELL_W - 2, CELL_H - 2);
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(px + 1.5, py + 1.5, CELL_W - 3, CELL_H - 3);
      ctx.fillStyle = item.color;
      ctx.fillText(item.glyph, cx, cy + 1);
    }

    // Draw Enemies & telegraphed lunge vectors
    for (const enemy of region.enemies) {
      if (!enemy.alive) continue;
      const px = PAD_X + enemy.x * CELL_W;
      const py = PAD_Y + enemy.y * CELL_H;
      const ePos = cellCenter(enemy.x, enemy.y);

      if (enemy.telegraph && enemy.telegraph.kind === 'attack' && state.outcome === 'playing') {
        ctx.save();
        ctx.strokeStyle = 'rgba(242, 95, 92, 0.92)';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(ePos.cx, ePos.cy);
        ctx.lineTo(pCenter.cx, pCenter.cy);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      ctx.fillStyle = enemy.blinded > 0
        ? 'rgba(255, 209, 102, 0.28)'
        : enemy.stunned > 0
          ? 'rgba(124, 212, 245, 0.28)'
          : 'rgba(242, 95, 92, 0.28)';
      ctx.fillRect(px + 1, py + 1, CELL_W - 2, CELL_H - 2);
      ctx.strokeStyle = enemy.blinded > 0 ? '#ffd166' : enemy.color;
      ctx.lineWidth = 1.8;
      ctx.strokeRect(px + 1, py + 1, CELL_W - 2, CELL_H - 2);

      ctx.font = '900 24px "JetBrains Mono", "Fira Code", "Cascadia Mono", Consolas, monospace';
      ctx.fillStyle = enemy.blinded > 0 ? '#ffd166' : enemy.color;
      ctx.fillText(enemy.glyph, ePos.cx, ePos.cy + 1);
    }

    // Draw Adventurer @ (or X on permadeath) — vivid gold-white focal point
    {
      const px = PAD_X + player.x * CELL_W;
      const py = PAD_Y + player.y * CELL_H;
      const dead = state.outcome === 'dead';
      ctx.fillStyle = dead ? 'rgba(242, 95, 92, 0.38)' : 'rgba(255, 198, 92, 0.32)';
      ctx.fillRect(px, py, CELL_W, CELL_H);
      ctx.strokeStyle = dead ? '#ff6b6b' : '#ffd166';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(px + 0.5, py + 0.5, CELL_W - 1, CELL_H - 1);

      ctx.font = '900 24px "JetBrains Mono", "Fira Code", "Cascadia Mono", Consolas, monospace';
      ctx.fillStyle = dead ? '#ff7a7a' : '#fff3c4';
      ctx.fillText(dead ? 'X' : '@', pCenter.cx, pCenter.cy + 1);
    }

    // Floating combat popups during active play
    ctx.font = '800 13px "JetBrains Mono", "Fira Code", Consolas, monospace';
    ctx.textAlign = 'center';
    for (const pop of state.popups) {
      const pos = cellCenter(pop.x, pop.y);
      const rise = (26 - pop.ttl) * 0.8;
      ctx.fillStyle = 'rgba(8, 12, 18, 0.88)';
      const w = ctx.measureText(pop.text).width + 10;
      ctx.fillRect(pos.cx - w / 2, pos.cy - 22 - rise, w, 18);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pos.cx, pos.cy - 13 - rise);
    }

    ctx.strokeStyle = returnPhase ? '#e07a5f' : '#314254';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, LOGICAL_W - 2, LOGICAL_H - 2);
    ctx.restore();
  }

  return { render, LOGICAL_W, LOGICAL_H };
}
