// After the impact. A game console has nowhere to exit to. This one does anyway:
// the prototype was built to run attached to a PC dev station, and when the
// process completes, it hands control back to it.
import { drawText, W, H, rgb } from "./common.js";
import { eepromBytes, hexDump } from "../eeprom.js";

const GREEN = [168, 200, 168];
const DIM = [110, 130, 110];

export function createTerminal(game, onRun) {
  const { eeprom, G, sfx, audio } = game;
  const lines = [];
  const queue = [];
  let typed = "";
  let ready = false;
  let wait = 0.4;
  let blink = 0;
  let running = false;

  const pad4 = (n) => String(n).padStart(4, "0");
  const emit = (s = "", delay = 0.06, color = GREEN) => queue.push({ s, delay, color });

  emit("*** GPU HALTED   PC=$F03A1C", 0.5, DIM);
  emit("*** DSP HALTED   PC=$F1B0E0", 0.25, DIM);
  emit("*** OBJECT LIST TERMINATED (STOP)", 0.25, DIM);
  emit("*** CD: TRACK 01 END OF DATA", 0.25, DIM);
  emit("", 0.3);
  emit(`EEPROM WRITE OK  [PROCESS ${pad4(eeprom.processes)}]`, 0.6);
  emit("", 0.2);

  function prompt() {
    ready = true;
  }

  function print(s, color = GREEN) {
    for (const l of String(s).split("\n")) {
      lines.push({ s: l, color });
    }
    while (lines.length > 24) lines.shift();
  }

  const FILES = [
    ["HOGRAZR", "COF", "1,048,576"],
    ["FATBACK", "DAT", "  227,000"],
    ["FRANK", "WAV", "   ??,???"],
    ["README", "TXT", "    1,994"],
    ["YIELD", "TBL", `   ${String(eeprom.processes * 12).padStart(6, " ")}`],
  ];

  function run(cmdRaw) {
    const cmd = cmdRaw.trim().toUpperCase();
    const [verb, ...args] = cmd.split(/\s+/);
    const arg = args.join(" ");
    if (!verb) return;
    switch (verb) {
      case "HELP":
      case "?":
        print("DIR  TYPE <FILE>  EEPROM  RUN  REGISTER  CLS  EXIT");
        break;
      case "DIR":
        print(" VOLUME IN DRIVE C IS FARMWARE");
        print(" DIRECTORY OF C:\\HOGRAZR");
        print("");
        for (const [n, e, s] of FILES) print(`${n.padEnd(8, " ")} ${e}  ${s}  03-14-95`);
        print(`        ${FILES.length} FILE(S)`);
        break;
      case "TYPE": {
        const f = arg.replace(/^C:\\HOGRAZR\\/, "");
        if (f === "README.TXT" || f === "README") {
          print("HOGRAZOR (FATBACK) JAGUAR CD PROTO 0.9.4");
          print("THIS BUILD IS NOT TO LEAVE THE FACILITY.");
          print("KNOWN ISSUES:");
          print(" - PROCESS CANNOT BE RESET (BY DESIGN)");
          print(" - FRANK APPEARS IN BUILDS WHERE FRANK");
          print("   WAS REMOVED");
          print(" - MOUTH.RAW IS NOT IN THE BUILD. IT IS");
          print("   NOT IN THE BUILD.");
          print(" - EEPROM CANNOT BE ERASED");
        } else if (f === "FRANK.WAV" || f === "FRANK") {
          print("RIFF....WAVEfmt ......D...D......data");
          print("@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@");
          audio.slice(225.95, 0.95, { rate: 0.82, gain: 1, wet: 0.6 });
        } else if (f === "YIELD.TBL" || f === "YIELD") {
          print(" TAG   WT  YIELD  LOSS  COMP  GRADE");
          for (const h of eeprom.history) {
            print(`#${pad4(h.tag)} ${String(h.weight).padStart(4)} ${String(h.yield.toFixed ? h.yield.toFixed(1) : h.yield).padStart(5)}  ${String(h.loss.toFixed ? h.loss.toFixed(1) : h.loss).padStart(4)}  ${String(h.compliance).padStart(4)}  ${h.grade}`);
          }
        } else if (f === "FATBACK.DAT" || f === "HOGRAZR.COF") {
          print("BINARY FILE. IT WOULD NOT HELP.");
        } else if (f === "MOUTH.RAW") {
          print("FILE NOT FOUND");
          game.mouth(1);
        } else print("FILE NOT FOUND");
        break;
      }
      case "EEPROM":
        for (const l of hexDump(eepromBytes(eeprom)).slice(0, 16)) print(l, DIM);
        break;
      case "RUN":
      case "HOGRAZR":
      case "HOGRAZR.COF":
        print("LOADING HOGRAZR.COF...");
        running = true;
        setTimeout(onRun, 900);
        break;
      case "REGISTER":
        print("SEND $8.00 CASH OR MONEY ORDER TO");
        print("FARMWARE TOOLS  P.O. BOX 1947");
        print("STOCKTON IA 52769");
        print("REGISTRATION UNLOCKS THE FULL PROCESS.");
        break;
      case "CLS":
        lines.length = 0;
        break;
      case "EXIT":
      case "QUIT":
      case "BYE":
        print("THERE IS NOTHING TO EXIT TO.");
        break;
      case "CD":
      case "CD..":
        print("ACCESS DENIED");
        break;
      case "DEL":
      case "ERASE":
      case "FORMAT":
        print("THE PROCESS CANNOT BE UNDONE.");
        break;
      case "VER":
        print("FARMWARE DEV STATION  DOS 5.0  JAG LINK 2.11");
        break;
      case "FRANK":
        print("HE'S AT THE END OF A VERY LONG SHIFT.");
        break;
      default:
        print("BAD COMMAND OR FILE NAME");
    }
  }

  function onKey(e) {
    if (!ready || running) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Enter") {
      e.preventDefault();
      print(`C:\\HOGRAZR>${typed}`);
      const c = typed;
      typed = "";
      sfx.beep({ f: 1500, len: 0.015, gain: 0.05 });
      run(c);
    } else if (e.key === "Backspace") {
      e.preventDefault();
      typed = typed.slice(0, -1);
    } else if (e.key.length === 1 && typed.length < 36) {
      e.preventDefault();
      typed += e.key.toUpperCase();
      sfx.beep({ f: 2400, len: 0.008, gain: 0.03 });
    }
  }
  window.addEventListener("keydown", onKey);

  // touch users: tap the screen to get RUN
  const tap = () => { if (ready && !running) { typed = "RUN"; } };
  document.getElementById("screen")?.addEventListener("pointerdown", tap);

  return {
    update(dt) {
      blink += dt;
      if (queue.length) {
        wait -= dt;
        if (wait <= 0) {
          const q = queue.shift();
          print(q.s, q.color);
          wait = queue.length ? queue[0].delay : 0;
          if (!queue.length) prompt();
        }
      }
    },
    render(R) {
      R.clear(rgb(0, 0, 0));
      let y = 8;
      for (const l of lines) {
        drawText(R, l.s, 6, y, l.color);
        y += 9;
      }
      if (ready) {
        const p = `C:\\HOGRAZR>${typed}`;
        drawText(R, p, 6, y, GREEN);
        if (Math.floor(blink * 2.6) % 2 === 0) R.fillRect(6 + p.length * 6, y + 6, 5, 2, rgb(...GREEN));
      }
    },
  };
}
