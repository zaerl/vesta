// Vestaboard Note layout: 3 rows of 15 characters.
export const ROWS = 3;
export const COLUMNS = 15;

// Character codes from https://docs.vestaboard.com/docs/charactercodes
// Colors are written as emoji squares, so they can be used directly in a line of text.
// Appearance below is for a black Vestaboard through the Cloud API.
const CODES = new Map([
  [" ", 0], // Blank: shows black on a black board
  ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((c, i) => [c, i + 1]),
  ..."1234567890".split("").map((c, i) => [c, i + 27]),
  ["!", 37], ["@", 38], ["#", 39], ["$", 40], ["(", 41], [")", 42],
  ["-", 44], ["+", 46], ["&", 47], ["=", 48], [";", 49], [":", 50],
  ["'", 52], ['"', 53], ["%", 54], [",", 55], [".", 56], ["/", 59], ["?", 60],
  ["❤", 62], // Heart: Vestaboard Note only (a degree sign on the flagship board)
  ["🟥", 63], // Red
  ["🟧", 64], // Orange
  ["🟨", 65], // Yellow
  ["🟩", 66], // Green
  ["🟦", 67], // Blue
  ["🟪", 68], // Violet
  ["⬜", 69], // White
  ["⬛", 70], // Black
  ["█", 71], // Filled: white on a black board
]);

// Red, orange, yellow, green, blue, violet.
const COLOR_CODES = [63, 64, 65, 66, 67, 68];

// Uppercases, strips accents (È -> E) and keeps only characters the board can show.
export function normalize(line) {
  const chars = [
    ...line
      .normalize("NFD")
      .replace(/[\p{M}️]/gu, "")
      .toUpperCase()
      .replace(/[’‘]/g, "'")
      .replace(/[–—]/g, "-"),
  ].map((c) => (CODES.has(c) ? c : " "));

  // Collapse runs of blanks (including ones left by unsupported characters) and trim.
  const collapsed = chars.filter((c, i) => c !== " " || (i > 0 && chars[i - 1] !== " "));

  while(collapsed.at(-1) === " ") {
    collapsed.pop();
  }

  return collapsed.slice(0, COLUMNS);
}

// A random color that differs from `previous` (the tile to the left).
function randomColor(previous) {
  const choices = COLOR_CODES.filter((code) => code !== previous);

  return choices[Math.floor(Math.random() * choices.length)];
}

// Replaces every blank tile (padding and gaps between words) with a random color,
// never the same color as the tile immediately to its left.
export function fillBlanksWithColors(characters) {
  return characters.map((row) => {
    const filled = [];

    for(const code of row) {
      filled.push(code === 0 ? randomColor(filled.at(-1)) : code);
    }

    return filled;
  });
}

// Turns up to 3 lines of text into the 3x15 `characters` array, left-aligned.
export function toCharacters(lines) {
  return Array.from({ length: ROWS }, (_, row) => {
    const chars = normalize(lines[row] ?? "");

    return Array.from({ length: COLUMNS }, (_, col) => CODES.get(chars[col] ?? " "));
  });
}

// Builds a 3x15 array with every tile set to the same code, e.g. fill(CODE.heart).
export function fill(code) {
  return Array.from({ length: ROWS }, () => Array(COLUMNS).fill(code));
}

export const CODE = {
  blank: 0, heart: 62, red: 63, orange: 64, yellow: 65, green: 66, blue: 67, violet: 68, white: 69,
  black: 70, filled: 71
};

// Sends any 3x15 array of character codes to the board through the Cloud API.
export async function sendCharacters(characters, token) {
  const valid =
    characters.length === ROWS &&
    characters.every((row) => row.length === COLUMNS && row.every((code) => Number.isInteger(code) && code >= 0 && code <= 71));

  if(!valid) {
    throw new Error(`characters must be ${ROWS} rows of ${COLUMNS} codes between 0 and 71`);
  }

  await post({ characters }, token);
}

// Sends plain text; Vestaboard lays it out on the board itself.
export async function sendText(text, token) {
  if(!text.trim()) {
    throw new Error("text must not be empty");
  }

  await post({ text }, token);
}

async function post(body, token) {
  const response = await fetch("https://cloud.vestaboard.com/", {
    body: JSON.stringify(body),
    headers: {
      "Content-Type": "application/json",
      "X-Vestaboard-Token": token,
    },
    method: "POST",
  });

  if(!response.ok) {
    throw new Error(`Vestaboard rejected the message: ${response.status} ${await response.text()}`);
  }
}

// Renders the array as text, for checking the layout in the terminal.
export function preview(characters) {
  const decode = new Map([...CODES].map(([c, code]) => [code, c]));
  const border = "+" + "-".repeat(COLUMNS) + "+";
  const rows = characters.map((row) => "|" + row.map((code) => decode.get(code) ?? "?").join("") + "|");

  return [border, ...rows, border].join("\n");
}
