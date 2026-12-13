/**
 * HUD, 9-region pass ribbon, ordinary-encounter tactical choice panel,
 * return-leg pass-change diff card, gear-gate inventory, and permadeath outcome ledger.
 */

import { GEAR_CATALOG } from './pass-data.js';

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createHudController(elements, callbacks) {
  const {
    topSeed,
    topPhase,
    topHp,
    topTurn,
    regionRibbon,
    mapRegionTitle,
    mapQuestBadge,
    mapClueBadge,
    logList,
    primaryPanel,
    questPanel,
    gearGrid,
    outcomeModal,
    muteBtn,
  } = elements;

  function renderRegionRibbon(state) {
    const html = state.regions.map((reg, idx) => {
      const current = idx === state.regionIndex;
      const visited = state.phase === 'return' ? reg.visitedReturn : reg.visitedAscent;
      const changed = state.phase === 'return' && reg.mutated;
      const isClueHere = reg.index === state.quest.clueRegion;
      const isSummit = reg.index === 9;
      const cls = [
        'region-node',
        current ? 'is-current' : '',
        visited ? 'is-visited' : '',
        changed ? 'is-changed' : '',
      ].filter(Boolean).join(' ');

      const tag = current
        ? '@'
        : isSummit
          ? (state.quest.objectiveDone ? '✓' : '!')
          : changed
            ? 'Δ'
            : (isClueHere && !state.quest.trueClueFound ? '?' : reg.index);

      return `
        <div class="${cls}" title="${escapeHtml(reg.name)} (${escapeHtml(reg.elevation)})">
          <span class="node-num">${reg.index}</span>
          <span class="node-badge">${tag}</span>
          <span class="node-name">${escapeHtml(reg.short.replace(/^R\d+\s*/, ''))}</span>
        </div>
      `;
    }).join('<span class="ribbon-link">─</span>');

    regionRibbon.innerHTML = html;
  }

  function renderPrimaryPanel(state) {
    const region = state.regions[state.regionIndex];

    // 1. Clean Expedition Chronology in sidebar when modal shows Run Outcome (avoids duplicate ledgers)
    if (state.outcome !== 'playing') {
      const dead = state.outcome === 'dead';
      const recentHtml = state.log.slice(0, 6).map((e) => `
        <div class="final-log-row tone-${e.tone}">
          <span class="log-turn">T${e.turn}</span>
          <span>${escapeHtml(e.text)}</span>
        </div>
      `).join('');
      primaryPanel.innerHTML = `
        <div class="panel-head ${dead ? 'is-danger' : 'is-victory'}">
          <span class="panel-tag">FINAL EXPEDITION LOG</span>
          <span class="panel-meta">TURN ${state.turn}</span>
        </div>
        <div class="final-log-box">${recentHtml}</div>
      `;
      return;
    }

    // 2. Active Encounter Tactical Choice Panel (FIRST-PLACE MEASURE)
    if (state.activeEncounter) {
      const enc = state.activeEncounter;
      const enemy = enc.enemy;
      const telegraph = enemy.telegraph ? enemy.telegraph.label : enemy.intentLabel;
      const returnDiffNote = state.phase === 'return' && region.returnChanges.length > 0
        ? `<div class="inline-return-alert"><strong>PASS CHANGED ON RETURN:</strong> ${escapeHtml(region.returnChanges.map((c) => `${c.kind} (${c.now})`).join(' · '))}</div>`
        : '';

      const cardsHtml = enc.options.slice(0, 4).map((opt, idx) => {
        const badgeCls = opt.badge.toLowerCase();
        const disabled = !opt.available;
        return `
          <button
            type="button"
            class="tactic-card ${disabled ? 'is-disabled' : ''} ${idx === 0 && !disabled ? 'is-featured' : ''}"
            data-tactic-index="${idx}"
            ${disabled ? 'disabled' : ''}
          >
            <div class="tactic-top">
              <span class="tactic-key">[${opt.key}]</span>
              <span class="tactic-title">${escapeHtml(opt.title)}</span>
              <span class="tactic-cost">${escapeHtml(opt.cost)}</span>
            </div>
            <div class="tactic-outcome badge-${badgeCls}">
              <span class="badge-pill">${escapeHtml(opt.badge)}</span>
              <span>${escapeHtml(opt.outcomeTag)}</span>
            </div>
            <div class="tactic-desc">${escapeHtml(disabled ? `${opt.unavailableReason} — ${opt.detail}` : opt.detail)}</div>
          </button>
        `;
      }).join('');

      primaryPanel.innerHTML = `
        <div class="panel-head is-encounter">
          <span class="panel-tag">${enemy.ordinary ? 'ORDINARY ENCOUNTER · TACTICAL CHOICE' : 'SUMMIT ENCOUNTER · TACTICAL CHOICE'}</span>
          <span class="panel-meta">DIST ${enc.dist}${enc.onLedge ? ' · ^ LEDGE +2 DEF' : ''}</span>
        </div>
        <div class="enemy-banner">
          <div class="enemy-id">
            <span class="enemy-glyph" style="color:${enemy.color}">${escapeHtml(enemy.glyph)}</span>
            <div>
              <div class="enemy-name">${escapeHtml(enemy.name)} <span class="enemy-hp">HP ${enemy.hp}/${enemy.maxHp}</span></div>
              <div class="enemy-intent">NEXT TURN: <strong>${escapeHtml(telegraph)}</strong></div>
            </div>
          </div>
          <div class="enemy-trait">${escapeHtml(enemy.trait)}</div>
        </div>
        ${returnDiffNote}
        <div class="tactic-list">${cardsHtml}</div>
      `;
      return;
    }

    // 3. Return Journey Pass-Changed Comparison Panel (2 punchy BEFORE -> NOW diffs so map leads)
    if (state.phase === 'return' && region.mutated) {
      const priority = ['COLLAPSED ICE SHELF', 'COLLAPSED SPAN', 'AVALANCHE', 'RETURN AMBUSH', 'NEW PREDATOR', 'GALE FRONT', 'WHITEOUT', 'BLACK ICE'];
      const sorted = region.returnChanges.slice().sort((a, b) => priority.indexOf(a.kind) - priority.indexOf(b.kind)).slice(0, 3);
      const diffRows = sorted.map((ch) => `
        <div class="diff-row">
          <div class="diff-kind">${escapeHtml(ch.kind)}</div>
          <div class="diff-compare">
            <span class="diff-before">${escapeHtml(ch.before)}</span>
            <span class="diff-arrow">→</span>
            <span class="diff-now">${escapeHtml(ch.now)}</span>
          </div>
        </div>
      `).join('');

      primaryPanel.innerHTML = `
        <div class="panel-head is-return">
          <span class="panel-tag">RETURN JOURNEY · SAME PASS SHIFTED</span>
          <span class="panel-meta">DESCEND TO R1</span>
        </div>
        <div class="return-box">
          <div class="return-lead">
            <strong>${escapeHtml(region.name)}</strong> scarred since ascent — orange-framed tiles mark new return hazards.
          </div>
          <div class="diff-list">${diffRows}</div>
          <div class="return-tip">Carry Pickaxe (%) · Crampons (=) · Pitons (~) · Cloak (") to survive descent to R1.</div>
        </div>
      `;
      return;
    }

    // 4. Exploration: True Clue & Nearby Gear-Gated Hazard Panel
    const gate = state.nearbyGate;
    const lockedExtra = !state.player.gear.pitons
      ? `
        <div class="gate-card is-locked">
          <div class="gate-title">
            <span class="gate-glyph">~</span>
            <strong>Crevasse Chasm</strong>
            <span class="gate-status">LOCKED · NEEDS PITONS</span>
          </div>
          <div class="gate-detail">Unbridged drop blocks direct East shortcut. Find <strong>Pitons &amp; Rope</strong> or route via High Ledge (^).</div>
        </div>
      `
      : '';
    const gateHtml = gate
      ? `
        <div class="gate-card ${gate.unlocked ? 'is-open' : 'is-locked'}">
          <div class="gate-title">
            <span class="gate-glyph">${escapeHtml(gate.glyph)}</span>
            <strong>${escapeHtml(gate.tileName)}</strong>
            <span class="gate-status">${gate.unlocked ? 'GATED SAFE' : 'DANGER LOCKED'}</span>
          </div>
          <div class="gate-detail">
            ${gate.unlocked
              ? `Your <strong>${escapeHtml(gate.gearName)}</strong> opens safe passage through ${escapeHtml(gate.tileName)} at 0 HP cost.`
              : `Unprepared crossing risks injury or block. Find <strong>${escapeHtml(gate.gearName)}</strong> or detour via High Ledges (^).`}
          </div>
        </div>
        ${lockedExtra}
      `
      : `
        <div class="gate-card is-neutral">
          <div class="gate-title"><strong>Trail Recon · ${escapeHtml(region.name)}</strong></div>
          <div class="gate-detail">${escapeHtml(region.ambient)} Step onto gear (c/p/l/r/t/b), cairns (?), or head East (&gt;) toward Region ${Math.min(9, region.index + 1)}.</div>
        </div>
      `;

    const clueBoxHtml = state.quest.trueClueFound
      ? `
        <div class="clue-callout is-found">
          <div class="clue-label">VERIFIED TRUE CLUE (REGION ${state.quest.clueRegion} CAIRN)</div>
          <div class="clue-body">${escapeHtml(state.quest.trueClueText)}</div>
          <div class="clue-payoff"><strong>PAYOFF:</strong> ${escapeHtml(state.quest.cluePayoff)}</div>
        </div>
      `
      : `
        <div class="clue-callout is-searching">
          <div class="clue-label">CAIRN CLUE UNREAD · SEARCH (?) MARKERS</div>
          <div class="clue-body">Inspect weathered cairns (?) in Regions 2–6. Rumors mislead; one True Clue reveals the Summit weakness and return hazards.</div>
        </div>
      `;

    primaryPanel.innerHTML = `
      <div class="panel-head is-explore">
        <span class="panel-tag">PASS RECON · CLUE & GEAR GATES</span>
        <span class="panel-meta">${escapeHtml(region.elevation)}</span>
      </div>
      ${clueBoxHtml}
      ${gateHtml}
      <div class="explore-controls-note">
        Move with <strong>WASD / Arrows</strong> to engage ordinary encounters — nearby terrain (<strong>= Ice, ~ Chasm, : Scree, ^ Ledge</strong>) unlocks gear tactics automatically.
      </div>
    `;
  }

  function renderQuestAndGear(state) {
    const q = state.quest;
    const goalText = q.objectiveDone ? q.returnGoal : q.ascentGoal;
    questPanel.innerHTML = `
      <div class="quest-row">
        <span class="quest-code">${escapeHtml(q.code)}</span>
        <strong class="quest-title">${escapeHtml(q.title)}</strong>
      </div>
      <div class="quest-goal">${escapeHtml(goalText)}</div>
      <div class="quest-clue-line ${q.trueClueFound ? 'is-found' : ''}">
        <strong>TRUE CLUE:</strong> ${escapeHtml(q.trueClueFound ? q.trueClueText : `Not yet found (inspect ? cairns; ${q.rumorsRead} rumor read)`)}
      </div>
    `;

    const gearKeys = ['crampons', 'pickaxe', 'lantern', 'pitons', 'cloak', 'bell'];
    gearGrid.innerHTML = gearKeys.map((id) => {
      const spec = GEAR_CATALOG[id];
      const owned = state.player.gear[id];
      return `
        <div class="gear-slot ${owned ? 'is-owned' : 'is-missing'}">
          <div class="gear-head">
            <span class="gear-glyph" style="color:${owned ? spec.color : '#52606d'}">${spec.glyph}</span>
            <span class="gear-name">${escapeHtml(spec.short)}</span>
            <span class="gear-charge">${owned ? `${owned.charges}/${owned.maxCharges}` : '—'}</span>
          </div>
          <div class="gear-gate">Gates ${escapeHtml(spec.gates)}</div>
        </div>
      `;
    }).join('');
  }

  function renderOutcomeModal(state) {
    if (state.outcome === 'playing') {
      outcomeModal.classList.add('is-hidden');
      outcomeModal.innerHTML = '';
      return;
    }
    const dead = state.outcome === 'dead';
    const t = state.stats.tacticsUsed;
    outcomeModal.classList.remove('is-hidden');
    outcomeModal.innerHTML = `
      <div class="modal-card ${dead ? 'is-danger' : 'is-victory'}">
        <div class="modal-eyebrow">${dead ? 'DEATH ENDS THE RUN · PERMADEATH' : 'THE MOUNTAIN ANSWERED · VICTORY'}</div>
        <h2 class="modal-title">${dead ? 'FALLEN IN THE MOUNTAIN PASS' : 'RETURNED FROM CAIRN SUMMIT'}</h2>
        <p class="modal-sub">${escapeHtml(dead ? `Cause: ${state.deathCause} in ${state.deathRegion}` : `${state.quest.title} completed and returned to Timberline Trailhead.`)}</p>
        <div class="modal-metrics">
          <div><span>SEED</span><strong>${escapeHtml(state.seed)}</strong></div>
          <div><span>QUEST</span><strong>${escapeHtml(state.quest.code)}</strong></div>
          <div><span>PROGRESS</span><strong>R${state.stats.highestRegion}/9 · ${state.phase.toUpperCase()}</strong></div>
          <div><span>TURNS</span><strong>${state.turn}</strong></div>
          <div><span>TRUE CLUE</span><strong>${state.quest.trueClueFound ? 'VERIFIED' : 'UNFOUND'}</strong></div>
          <div><span>TACTICS</span><strong>${t.shove} Shove · ${t.rockslide} Scree · ${t.bypass} Flare</strong></div>
        </div>
        <div class="modal-actions">
          <button type="button" class="action-btn is-primary" data-action="retry">[R] New Run (Same Seed)</button>
          <button type="button" class="action-btn" data-action="new-seed">[N] Roll New Seed</button>
        </div>
      </div>
    `;
  }

  function render(state) {
    const region = state.regions[state.regionIndex];
    topSeed.textContent = `SEED ${state.seed}`;
    topPhase.textContent = state.phase === 'return'
      ? 'RETURN LEG · PASS CHANGED'
      : 'ASCENT · REGIONS 1→9';
    topPhase.className = `pill-phase ${state.phase === 'return' ? 'is-return' : 'is-ascent'}`;

    topHp.textContent = `@ HP ${state.player.hp}/${state.player.maxHp}${state.player.ward > 0 ? ` (+${state.player.ward}W)` : ''}`;
    topHp.className = `pill-hp ${state.player.hp <= 6 ? 'is-low' : ''}`;
    topTurn.textContent = `TURN ${state.turn}`;

    mapRegionTitle.textContent = `REGION ${region.index}/9 · ${region.name.replace(/^\d+\.\s*/, '')} (${region.elevation})`;
    mapQuestBadge.textContent = `${state.quest.code}: ${state.quest.shortTitle}`;
    mapClueBadge.textContent = state.quest.trueClueFound
      ? `TRUE CLUE: R${state.quest.clueRegion} VERIFIED`
      : 'TRUE CLUE: SEARCH (?)';
    mapClueBadge.className = `map-badge ${state.quest.trueClueFound ? 'is-clue-found' : 'is-clue-wait'}`;

    renderRegionRibbon(state);
    renderPrimaryPanel(state);
    renderQuestAndGear(state);
    renderOutcomeModal(state);

    logList.innerHTML = state.log.slice(0, 3).map((entry) => `
      <div class="log-entry tone-${entry.tone}">
        <span class="log-turn">T${entry.turn}</span>
        <span>${escapeHtml(entry.text)}</span>
      </div>
    `).join('');

    if (muteBtn) {
      muteBtn.textContent = callbacks.isMuted() ? '[M] Muted' : '[M] Audio';
    }
  }

  // Event delegation for tactic buttons and restart/new-seed actions
  primaryPanel.addEventListener('click', (ev) => {
    const tacticBtn = ev.target.closest('[data-tactic-index]');
    if (tacticBtn) {
      callbacks.onTactic(Number(tacticBtn.dataset.tacticIndex));
      return;
    }
    const actionBtn = ev.target.closest('[data-action]');
    if (actionBtn) {
      if (actionBtn.dataset.action === 'retry') callbacks.onRetry();
      if (actionBtn.dataset.action === 'new-seed') callbacks.onNewSeed();
    }
  });

  outcomeModal.addEventListener('click', (ev) => {
    const actionBtn = ev.target.closest('[data-action]');
    if (!actionBtn) return;
    if (actionBtn.dataset.action === 'retry') callbacks.onRetry();
    if (actionBtn.dataset.action === 'new-seed') callbacks.onNewSeed();
  });

  return { render };
}
