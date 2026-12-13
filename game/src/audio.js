/**
 * Original procedural WebAudio alpine foley synthesizer for CAIRNLINE.
 * Produces crisp, short tactile feedback (snow crunch, pickaxe clang,
 * ice slide, flare whoosh, copper bell chime, rockslide rumble) with zero external audio files.
 */

export function createAudioEngine() {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    if (!ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        try {
          ctx = new AudioCtx();
        } catch {
          return null;
        }
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freqStart, freqEnd, duration, type = 'triangle', gainPeak = 0.08) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playSfx(kind) {
    if (muted) return;
    switch (kind) {
      case 'step':
        playTone(170, 110, 0.045, 'triangle', 0.035);
        break;
      case 'hit':
        playTone(260, 85, 0.11, 'sawtooth', 0.09);
        break;
      case 'ice':
        playTone(920, 460, 0.14, 'sine', 0.07);
        break;
      case 'chasm':
        playTone(420, 75, 0.28, 'sawtooth', 0.08);
        break;
      case 'rockslide':
        playTone(130, 48, 0.24, 'square', 0.08);
        break;
      case 'flare':
        playTone(540, 1180, 0.16, 'sine', 0.07);
        break;
      case 'bell':
        playTone(880, 860, 0.32, 'sine', 0.08);
        break;
      case 'pickup':
        playTone(440, 660, 0.13, 'triangle', 0.07);
        break;
      case 'clue':
        playTone(523, 784, 0.2, 'triangle', 0.08);
        break;
      case 'blocked':
        playTone(150, 95, 0.09, 'square', 0.06);
        break;
      case 'hurt':
        playTone(190, 62, 0.16, 'sawtooth', 0.1);
        break;
      case 'death':
        playTone(220, 55, 0.45, 'sawtooth', 0.1);
        break;
      case 'victory':
        playTone(523, 1046, 0.35, 'triangle', 0.09);
        break;
      default:
        break;
    }
  }

  function toggleMute() {
    muted = !muted;
    return muted;
  }

  return { playSfx, toggleMute, isMuted: () => muted };
}
