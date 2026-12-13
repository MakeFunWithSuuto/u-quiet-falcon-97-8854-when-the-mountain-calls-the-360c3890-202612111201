/**
 * Keyboard & button input handler for CAIRNLINE.
 * Supports WASD, Arrow keys, Vi keys (HJKL), numeric 1-5 tactical choices,
 * Space/. wait, R retry same seed, N roll new seed, and M mute toggle.
 */

export function bindKeyboardInput(actions) {
  function onKeyDown(ev) {
    if (ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA')) return;
    const key = ev.key;

    if (key === 'ArrowUp' || key === 'w' || key === 'W' || key === 'k' || key === 'K') {
      ev.preventDefault();
      actions.move(0, -1);
    } else if (key === 'ArrowDown' || key === 's' || key === 'S' || key === 'j' || key === 'J') {
      ev.preventDefault();
      actions.move(0, 1);
    } else if (key === 'ArrowLeft' || key === 'a' || key === 'A' || key === 'h' || key === 'H') {
      ev.preventDefault();
      actions.move(-1, 0);
    } else if (key === 'ArrowRight' || key === 'd' || key === 'D' || key === 'l' || key === 'L') {
      ev.preventDefault();
      actions.move(1, 0);
    } else if (key === '1' || key === '2' || key === '3' || key === '4' || key === '5') {
      ev.preventDefault();
      actions.tactic(Number(key) - 1);
    } else if (key === ' ' || key === '.') {
      ev.preventDefault();
      actions.wait();
    } else if (key === 'r' || key === 'R') {
      ev.preventDefault();
      actions.retry();
    } else if (key === 'n' || key === 'N') {
      ev.preventDefault();
      actions.newSeed();
    } else if (key === 'm' || key === 'M') {
      ev.preventDefault();
      actions.toggleMute();
    }
  }

  window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
}
