/**
 * Deterministic seeded PRNG (FNV-1a hash + Mulberry32) for CAIRNLINE.
 * Every seed string or integer produces the exact same 9-region mountain pass,
 * single quest, true clue, gear layout, and return-leg weather shifts.
 */

export function normalizeSeed(raw) {
  if (raw === undefined || raw === null || raw === '') return 'CAIRN-4821';
  const cleaned = String(raw).trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  return cleaned.length > 0 ? cleaned.slice(0, 18) : 'CAIRN-4821';
}

export function hashSeed(seedText) {
  const s = normalizeSeed(seedText);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function createRng(seedInput) {
  let state = (typeof seedInput === 'number' ? seedInput : hashSeed(seedInput)) >>> 0;
  if (state === 0) state = 0x6d2b79f5;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function int(min, max) {
    return min + Math.floor(next() * (max - min + 1));
  }

  function pick(list) {
    return list[Math.floor(next() * list.length)];
  }

  function chance(probability) {
    return next() < probability;
  }

  function shuffle(list) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  return { next, int, pick, chance, shuffle };
}

const SEED_PREFIXES = ['CAIRN', 'FROST', 'RIDGE', 'SHALE', 'CRAG', 'GALE', 'SPIRE', 'DRIFT'];

export function randomSeedCode() {
  const prefix = SEED_PREFIXES[Math.floor(Math.random() * SEED_PREFIXES.length)];
  const num = 1000 + Math.floor(Math.random() * 8999);
  return `${prefix}-${num}`;
}
