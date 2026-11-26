// Jaguar controller abstraction: D-pad, A/B/C, PAUSE, OPTION and the 12-key keypad.
// Keyboard: arrows/WASD, Z/X/C (or Space = B), Enter/P = PAUSE, O/Tab = OPTION,
// digit row or numpad = keypad, '-' or numpad * = '*', '=' or numpad + = '#'.

const KEYMAP = {
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  KeyZ: "a", KeyJ: "a", KeyX: "b", Space: "b", KeyK: "b", KeyC: "c", KeyL: "c",
  Enter: "pause", KeyP: "pause", KeyO: "option", Tab: "option",
  Minus: "*", NumpadMultiply: "*", Equal: "#", NumpadAdd: "#", NumpadDivide: "#",
};
for (let i = 0; i <= 9; i += 1) {
  KEYMAP[`Digit${i}`] = String(i);
  KEYMAP[`Numpad${i}`] = String(i);
}

export const BUTTONS = ["up", "down", "left", "right", "a", "b", "c", "pause", "option",
  "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "#"];

export function createInput() {
  const held = Object.create(null);
  const pressed = Object.create(null);
  const virt = Object.create(null); // on-screen / autopilot
  const pad = Object.create(null);
  const listeners = [];
  let enabled = true;
  let lastAnyAt = 0;

  function press(btn) {
    if (!held[btn]) pressed[btn] = true;
    held[btn] = true;
    lastAnyAt = performance.now();
    for (const l of listeners) l(btn);
  }
  function release(btn) {
    held[btn] = false;
  }

  window.addEventListener("keydown", (e) => {
    if (!enabled) return;
    let btn = KEYMAP[e.code];
    if (e.key === "*") btn = "*";
    if (e.key === "#") btn = "#";
    if (!btn) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    if (e.repeat) return;
    press(btn);
  });
  window.addEventListener("keyup", (e) => {
    let btn = KEYMAP[e.code];
    if (e.key === "*") btn = "*";
    if (e.key === "#") btn = "#";
    if (btn) {
      release(btn);
      // shift+8 / shift+3 release
      if (e.code === "Digit8") release("*");
      if (e.code === "Digit3") release("#");
    }
  });
  window.addEventListener("blur", () => {
    for (const k of Object.keys(held)) held[k] = false;
  });

  function pollGamepad() {
    const gps = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = gps && Array.from(gps).find((g) => g && g.connected);
    const now = Object.create(null);
    if (gp) {
      const b = (i) => gp.buttons[i] && gp.buttons[i].pressed;
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      now.up = b(12) || ay < -0.45;
      now.down = b(13) || ay > 0.45;
      now.left = b(14) || ax < -0.45;
      now.right = b(15) || ax > 0.45;
      now.a = b(0);
      now.b = b(1) || b(2);
      now.c = b(3);
      now.pause = b(9);
      now.option = b(8);
      // shoulder buttons cycle keypad 1-4 for the classroom
      now["1"] = b(4);
      now["4"] = b(5);
    }
    for (const k of ["up", "down", "left", "right", "a", "b", "c", "pause", "option", "1", "4"]) {
      if (now[k] && !pad[k]) press(k);
      if (!now[k] && pad[k]) release(k);
      pad[k] = !!now[k];
    }
  }

  return {
    held,
    pressed,
    virt,
    press,
    release,
    poll() {
      pollGamepad();
      for (const k of Object.keys(virt)) {
        if (virt[k] && !held[k]) press(k);
        if (!virt[k] && held[k] && !pad[k]) release(k);
      }
    },
    endFrame() {
      for (const k of Object.keys(pressed)) pressed[k] = false;
    },
    axis() {
      return {
        x: (held.right ? 1 : 0) - (held.left ? 1 : 0),
        y: (held.up ? 1 : 0) - (held.down ? 1 : 0),
      };
    },
    any() {
      return BUTTONS.some((b) => pressed[b]);
    },
    keypadPressed() {
      for (const k of ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "#"]) if (pressed[k]) return k;
      return null;
    },
    onPress(fn) {
      listeners.push(fn);
    },
    setEnabled(v) {
      enabled = v;
    },
    idleFor() {
      return (performance.now() - lastAnyAt) / 1000;
    },
  };
}
