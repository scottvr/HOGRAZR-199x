// 128-byte serial EEPROM on the cartridge (localStorage stand-in). The prototype
// writes to it exactly once per run: at the end. It never erases anything.
const KEY = "hograzor.jag.eeprom";

export function loadEeprom() {
  let d = null;
  try {
    d = JSON.parse(localStorage.getItem(KEY) || "null");
  } catch {
    d = null;
  }
  return d && typeof d === "object"
    ? { processes: d.processes | 0, history: Array.isArray(d.history) ? d.history.slice(-8) : [], registered: !!d.registered }
    : { processes: 0, history: [], registered: false };
}

export function saveEeprom(e) {
  try {
    localStorage.setItem(KEY, JSON.stringify(e));
  } catch {
    /* EEPROM write failure is, honestly, the least of anyone's problems here */
  }
}

// Pack to 128 bytes for the hex dump shown by the debugger.
export function eepromBytes(e) {
  const b = new Uint8Array(128);
  const tag = "HOGRAZOR";
  for (let i = 0; i < tag.length; i += 1) b[i] = tag.charCodeAt(i);
  b[8] = (e.processes >> 8) & 255;
  b[9] = e.processes & 255;
  b[10] = e.registered ? 0x01 : 0x00;
  let o = 16;
  for (const h of e.history) {
    if (o + 12 > 128) break;
    b[o] = h.tag >> 8; b[o + 1] = h.tag & 255;
    b[o + 2] = Math.min(255, h.weight | 0);
    b[o + 3] = Math.min(255, h.yield | 0);
    b[o + 4] = Math.min(255, h.loss | 0);
    b[o + 5] = Math.min(255, h.compliance | 0);
    b[o + 6] = h.grade.charCodeAt(0);
    b[o + 7] = 0xfa; b[o + 8] = 0x7b; b[o + 9] = 0xac; b[o + 10] = 0x6b;
    b[o + 11] = 0;
    o += 12;
  }
  // the rest is not blank. nobody knows what it is.
  for (let i = 112; i < 128; i += 1) b[i] = [0x4d, 0x41, 0x4b, 0x45, 0x20, 0x54, 0x48, 0x45, 0x20, 0x46, 0x41, 0x52, 0x4d, 0x45, 0x52, 0x00][i - 112];
  return b;
}

export function hexDump(bytes, per = 8, rows = bytes.length / per) {
  const lines = [];
  for (let r = 0; r < rows; r += 1) {
    const chunk = Array.from(bytes.slice(r * per, r * per + per));
    const hex = chunk.map((x) => x.toString(16).toUpperCase().padStart(2, "0")).join(" ");
    const asc = chunk.map((x) => (x >= 32 && x < 127 ? String.fromCharCode(x) : ".")).join("");
    lines.push(`${(r * per).toString(16).toUpperCase().padStart(2, "0")}: ${hex}  ${asc}`);
  }
  return lines;
}
