/**
 * Entry point for CAIRNLINE: When the Mountain Calls.
 * Connects the seeded turn engine, high-contrast ASCII canvas renderer, structured HUD,
 * keyboard/mouse controls, and procedural WebAudio alpine foley.
 */

import { createAudioEngine } from './audio.js';
import { createAsciiRenderer } from './ascii-canvas.js';
import { createHudController } from './hud.js';
import { bindKeyboardInput } from './input.js';
import { randomSeedCode } from './rng.js';
import {
  completeSummitObjective,
  createRunState,
  grantGear,
  performTactic,
  pushLog,
  refreshDerivedState,
  stepMove,
  travelRegion,
  waitTurn,
} from './turn-engine.js';

const params = new URLSearchParams(window.location.search);
const seedParam = params.get('seed');

const audio = createAudioEngine();
const canvas = document.getElementById('ascii-map');
const renderer = createAsciiRenderer(canvas);

const elements = {
  topSeed: document.getElementById('top-seed'),
  topPhase: document.getElementById('top-phase'),
  topHp: document.getElementById('top-hp'),
  topTurn: document.getElementById('top-turn'),
  regionRibbon: document.getElementById('region-ribbon'),
  mapRegionTitle: document.getElementById('map-region-title'),
  mapQuestBadge: document.getElementById('map-quest-badge'),
  mapClueBadge: document.getElementById('map-clue-badge'),
  logList: document.getElementById('log-list'),
  primaryPanel: document.getElementById('primary-panel'),
  questPanel: document.getElementById('quest-panel'),
  gearGrid: document.getElementById('gear-grid'),
  outcomeModal: document.getElementById('outcome-modal'),
  muteBtn: document.getElementById('btn-mute'),
};

let state = createRunState(seedParam || 'FROST-9104');

function renderAll() {
  renderer.render(state);
  hud.render(state);
}

const hud = createHudController(elements, {
  onTactic: (index) => {
    if (performTactic(state, index, audio.playSfx)) {
      renderAll();
    }
  },
  onRetry: () => {
    state = createRunState(state.seed);
    audio.playSfx('step');
    renderAll();
  },
  onNewSeed: () => {
    state = createRunState(randomSeedCode());
    audio.playSfx('clue');
    renderAll();
  },
  isMuted: () => audio.isMuted(),
});

bindKeyboardInput({
  move: (dx, dy) => {
    stepMove(state, dx, dy, audio.playSfx);
    renderAll();
  },
  tactic: (idx) => {
    performTactic(state, idx, audio.playSfx);
    renderAll();
  },
  wait: () => {
    waitTurn(state, audio.playSfx);
    renderAll();
  },
  retry: () => {
    state = createRunState(state.seed);
    audio.playSfx('step');
    renderAll();
  },
  newSeed: () => {
    state = createRunState(randomSeedCode());
    audio.playSfx('clue');
    renderAll();
  },
  toggleMute: () => {
    audio.toggleMute();
    renderAll();
  },
});

const btnRetry = document.getElementById('btn-retry');
const btnSeed = document.getElementById('btn-seed');
const btnMute = document.getElementById('btn-mute');
if (btnRetry) {
  btnRetry.addEventListener('click', () => {
    state = createRunState(state.seed);
    renderAll();
  });
}
if (btnSeed) {
  btnSeed.addEventListener('click', () => {
    state = createRunState(randomSeedCode());
    renderAll();
  });
}
if (btnMute) {
  btnMute.addEventListener('click', () => {
    audio.toggleMute();
    renderAll();
  });
}

function tick() {
  let dirty = false;
  if (state.hitstopFrames > 0) {
    state.hitstopFrames--;
    dirty = true;
  } else if (state.shakeFrames > 0) {
    state.shakeFrames--;
    dirty = true;
  }
  if (state.popups.length > 0) {
    for (let i = state.popups.length - 1; i >= 0; i--) {
      state.popups[i].ttl--;
      if (state.popups[i].ttl <= 0) state.popups.splice(i, 1);
    }
    dirty = true;
  }
  if (dirty) renderer.render(state);
  window.requestAnimationFrame(tick);
}

// Engine test hooks for automated browser playtesting
window.__CAIRNLINE__ = {
  getState: () => state,
  move: (dx, dy) => {
    const ok = stepMove(state, dx, dy, null);
    renderAll();
    return ok;
  },
  tactic: (idx) => {
    const ok = performTactic(state, idx, null);
    renderAll();
    return ok;
  },
  travel: (delta) => {
    const ok = travelRegion(state, delta, null);
    renderAll();
    return ok;
  },
  grantGear: (id) => {
    grantGear(state, id, true);
    refreshDerivedState(state);
    renderAll();
  },
  completeSummit: () => {
    completeSummitObjective(state, null);
    renderAll();
  },
  pushLog: (text, tone) => {
    pushLog(state, text, tone);
    renderAll();
  },
  refresh: () => {
    refreshDerivedState(state);
    renderAll();
  },
  loadSeed: (seed) => {
    state = createRunState(seed);
    renderAll();
  },
};

renderAll();
window.requestAnimationFrame(tick);
