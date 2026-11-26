// Song-locked structure. Times are in seconds of the CD track (verified against the
// stereo mix envelope: drums enter ~45.5, silence 33.5-35.4, dropout 114.5, beat
// halts ~175.3, returns ~189, final sample ends ~226.85).

export const SONG_END = 226.9;
export const BEAT = 2.575 / 4; // ~93.2 bpm (double-time feel 186)
export const BEAT_ZERO = 46.12;

export const SCENES = [
  { key: "TITLE", start: 0, end: 11.0 },
  { key: "PEN", start: 11.0, end: 45.5, label: "HOLDING PEN", card: "STAGE 1" },
  { key: "FEED", start: 45.5, end: 110, label: "FEEDTIME", card: "STAGE 2" },
  { key: "WEIGH", start: 110, end: 135, label: "WEIGH LINE", card: "STAGE 3" },
  { key: "CLASS", start: 135, end: 165, label: "CLASSROOM", card: "STAGE 4" },
  { key: "CHUTE", start: 165, end: 175.3, label: "RUNWAY", card: "STAGE 5" },
  { key: "INSPECT", start: 175.3, end: 189, label: "INSPECTION", card: "STAGE 6" },
  { key: "FATBACK", start: 189, end: 220, label: "FATBACK" },
  { key: "WHITE", start: 220, end: SONG_END },
];

export function sceneAt(t) {
  for (const s of SCENES) if (t >= s.start && t < s.end) return s;
  return null; // past the end
}

// Closed captions of the narration in the CD track (approximate, as remembered).
export const CAPTIONS = [
  [28.3, 2.0, "THIS IS THE END OF THE LINE FOR THE..."],
  [30.3, 2.6, "HOGRAZOR"],
  [38.2, 2.2, "MEAT TYPE HOGS"],
  [40.5, 2.4, "THERE ARE THOUSANDS OF HOG RAISERS"],
  [43.0, 2.3, "MEAT TYPE HOGS"],
  [45.6, 3.0, "BUT NOT ALL... WILL BE AS HAPPY"],
  [50.0, 3.4, "SOME HOGS ARE SIMPLY NOT... WORTH AS MUCH... POUND FOR POUND"],
  [55.5, 3.5, "THIS IS THE STORY OF THE HOGS THAT ARE WORTH..."],
  [59.5, 3.0, "MORE MONEY... M-M-M-MORE MONEY"],
  [62.8, 2.6, "THE SIZE OF THE HOG... MAN'S... PLEASURE"],
  [65.5, 1.6, "DEPENDS ON MANY THINGS"],
  [67.0, 2.0, "MOST OF WHICH HAPPENED LONG BEFORE THE HOG"],
  [69.0, 2.0, "IS CARRYING TOO MUCH... FAT"],
  [71.0, 1.6, "TO BE SUITABLE... FOR THE AMERICAN HOUSEWIFE"],
  [72.6, 3.4, "ALL THE BABY PIGS ARE FED AND CARED FOR"],
  [76.0, 3.6, "ALL THE BABY PIGS ARE FED AND CARED FOR"],
  [80.0, 2.5, "THE STORY OF... MEAT TYPE HOGS"],
  [82.6, 2.3, "MAKE THE FARMER HAPPY"],
  [85.0, 3.6, "FRANK FARMER... MAKE THE FARMER HAPPY"],
  [90.0, 2.0, "HERE'S ANOTHER LOAD OF HOGS"],
  [92.0, 3.0, "TAKE A GOOD LOOK AT THEM AS THEY COME OFF THE TRUCK"],
  [95.0, 3.0, "THEY'RE NOT OVER-FAT... BUT ARE LONG AND MEATY"],
  [98.0, 2.0, "A WELL-ROUNDED TURN OVER THE LOIN"],
  [100.0, 3.0, "THIS TYPE OF HOG GIVES A HIGH PERCENTAGE OF THE LEAN CUTS"],
  [103.0, 2.0, "CUTS.. CUT CUT CUTS"],
  [105.0, 1.8, "HOGRAZOR HOGRAZOR"],
  [106.8, 1.2, "CUTS CUTS"],
  [108.0, 2.0, "HOGRAZOR HOGRAZOR"],
  [111.0, 3.4, "FIND OUT WHAT THESE HOGS ARE WORTH"],
  [115.3, 2.4, "LOOK THEM OVER... L-LOOK THEM OVER"],
  [117.8, 2.4, "LOOK THEM OVER... L-LOOK THEM OVER"],
  [120.4, 2.2, "LOOK THEM OVER"],
  [127.5, 3.0, "HOGRAZOR"],
  [131.0, 3.5, "[NARRATION, REVERSED]"],
  [145.0, 2.4, "HERE'S ANOTHER FAMILIAR... SCENE"],
  [147.4, 2.0, "EVERYONE IN THE MEAT INDUSTRY"],
  [149.4, 1.8, "IS TRYING TO PLEASE"],
  [151.2, 1.2, "PACKER"],
  [152.4, 2.0, "IS TRYING TO PLEASE"],
  [155.0, 2.0, "LET'S FOLLOW THIS YOUNG LADY"],
  [157.0, 2.0, "THERE ARE ALL KINDS OF MEAT"],
  [159.0, 2.0, "EACH COMPETING FOR HER ATTENTION"],
  [161.0, 2.0, "EVERYONE IN THE MEAT INDUSTRY"],
  [163.0, 2.0, "A MEAT TYPE HOG"],
  [175.6, 3.4, "SHE HAS TOO MUCH FAT"],
  [189.3, 2.2, "THE HOG IS TOO FAT"],
  [191.5, 2.0, "SHOPPING... SHOPPING"],
  [193.6, 2.8, "NOT ENOUGH LEAN MEAT"],
  [196.6, 3.0, "FAT PIG. AMERICAN HOUSEWIFE."],
  [199.8, 3.0, "NOT ENOUGH LEAN MEAT"],
  [205.6, 2.8, "NOT ENOUGH LEAN MEAT"],
  [208.6, 3.0, "FAT PIG. AMERICAN HOUSEWIFE."],
  [211.8, 3.0, "NOT ENOUGH LEAN MEAT"],
  [218.0, 2.0, "FRANK FARMER. MAKE THE FARMER HAPPY"],
  [220.0, 2.0, "MANY JOBS ARE DONE BY MACHINES"],
  [222.0, 1.0, "FAT HOG"],
  [223.0, 1.3, "IT'S A PAINLESS PROCESS"],
  [224.3, 1.0, "AMERICAN HOUSEWIFE"],
  [225.3, 0.8, "THE HOG IS TOO FAT"],
  [226.1, 0.8, "MAKE THE FARMER HAPPY"],
];

export function captionAt(t) {
  for (let i = CAPTIONS.length - 1; i >= 0; i -= 1) {
    const [s, d, txt] = CAPTIONS[i];
    if (t >= s && t < s + d) return { text: txt, age: t - s };
  }
  return null;
}
