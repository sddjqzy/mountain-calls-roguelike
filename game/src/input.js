// Keyboard input, one turn per press. Movement keys (arrows, HJKL and the QEZC
// diagonals) queue a step; the one-shot keys (start, pause, herb, torch, restart)
// queue as bit flags and are taken once by the loop, so a press between two frames
// is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_HERB = 4;
export const ACTION_TORCH = 8;
export const ACTION_RESTART = 16;

const MOVES = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  KeyH: [-1, 0],
  KeyJ: [0, 1],
  KeyK: [0, -1],
  KeyL: [1, 0],
  KeyQ: [-1, -1],
  KeyE: [1, -1],
  KeyZ: [-1, 1],
  KeyC: [1, 1],
  Numpad8: [0, -1],
  Numpad2: [0, 1],
  Numpad4: [-1, 0],
  Numpad6: [1, 0],
  Numpad7: [-1, -1],
  Numpad9: [1, -1],
  Numpad1: [-1, 1],
  Numpad3: [1, 1],
};
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  let queuedStep = null;
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (MOVES[event.code]) {
      queuedStep = MOVES[event.code];
    } else if (CONFIRM.has(event.code)) {
      // Space is both "wait a turn" and "confirm": the loop tells them apart by screen.
      actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyF') {
      actions |= ACTION_HERB;
    } else if (event.code === 'KeyT') {
      actions |= ACTION_TORCH;
    } else if (event.code === 'KeyR') {
      actions |= ACTION_RESTART;
    } else if (event.code === 'Period') {
      queuedStep = [0, 0];
    } else {
      return;
    }
    event.preventDefault();
  });
  window.addEventListener('blur', () => {
    queuedStep = null;
  });
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The queued step ([dx, dy], or [0, 0] to wait), taken once. */
    takeStep() {
      const step = queuedStep;
      queuedStep = null;
      return step;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
