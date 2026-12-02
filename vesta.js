import { readFile, rm, writeFile } from "node:fs/promises";
import { CODE, COLUMNS, fill, fillBlanksWithColors, preview, sendCharacters, sendText, toCharacters } from "./board.js";
import { getNextEvent } from "./calendar.js";
import { getNowPlaying, shortenAlbum } from "./music.js";
import { getWeather, parseLocation, rainBar } from "./weather.js";

// Space- or comma-separated list of iCal links (Google secret address, iCloud public link).
const calendarSources = (process.env.CALENDAR_URLS ?? "").split(/[\s,]+/).filter(Boolean);
const location = parseLocation(process.env.WEATHER_LOCATION);
// --auto shows an event when it starts within this many minutes.
const eventMinutes = Number(process.env.AUTO_EVENT_MINUTES) || 30;
const token = process.env.VESTABOARD_TOKEN;

// --auto remembers what it last sent here, so it only sends when the board would change.
const STATE_FILE = ".vesta-state.json";

const time = (date) => date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

// Three lines: event name, date, start and end hour.
function formatEvent(event) {
  if(!event) return ["No upcoming", "events"];

  const title = typeof event.summary === "string" ? event.summary : (event.summary?.val ?? "(no title)");
  const date = event.start.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
  const hours = event.isFullDay ? "All day" : `${time(event.start)} ${time(event.end)}`;

  return [title, date, hours];
}

// Three lines: album, artist, and the year (or the track name when there is none).
function formatTrack(track) {
  if(!track) return ["Nothing", "playing"];
  return [shortenAlbum(track.album), track.artist, track.year ? String(track.year) : (track.name ?? "")];
}

// Each screen returns { characters, key }: `key` identifies the content, without the random
// colors, so --auto can tell whether the board would actually change.

function calendarScreen(event) {
  const lines = formatEvent(event);
  return { characters: fillBlanksWithColors(toCharacters(lines)), key: JSON.stringify(["calendar", lines]) };
}

function musicScreen(track) {
  const lines = formatTrack(track);
  return { characters: toCharacters(lines), key: JSON.stringify(["music", lines]) };
}

// Temperature and condition, today's high and low, and a row of 15 tiles for the
// rain chance in the coming hours.
function weatherScreen(weather) {
  const lines = [`${weather.temperature}C ${weather.condition}`, `Hi ${weather.high} Lo ${weather.low}`];
  const bar = rainBar(weather.rainChances);
  while (bar.length < COLUMNS) bar.push(CODE.black);

  const characters = toCharacters(lines);
  characters[2] = bar;
  return { characters, key: JSON.stringify(["weather", lines, bar]) };
}

function requireCalendar() {
  if(calendarSources.length === 0) fail("Set CALENDAR_URLS in .env (see .env.example).");
}

function requireLocation() {
  if(!location) fail("Set WEATHER_LOCATION in .env as latitude,longitude (see .env.example).");
}

// Picks what is most relevant now: an event about to start, then the album playing, then the weather.
async function autoScreen() {
  if(calendarSources.length > 0) {
    const event = await getNextEvent(calendarSources);
    if(event && event.start - Date.now() <= eventMinutes * 60 * 1000) return calendarScreen(event);
  }

  const track = await getNowPlaying().catch(() => null);
  if(track?.state === "playing") return musicScreen(track);

  if(location) return weatherScreen(await getWeather(location));
  if(calendarSources.length > 0) return calendarScreen(await getNextEvent(calendarSources));
  fail("--auto needs WEATHER_LOCATION or CALENDAR_URLS in .env (see .env.example).");
}

async function lastSentKey() {
  try {
    return JSON.parse(await readFile(STATE_FILE, "utf8")).key;
  } catch {
    return null;
  }
}

const USAGE = `Usage:
  vesta.sh --auto       show what matters now: an event about to start,
                        the album playing, or the weather (sends only on change)
  vesta.sh --calendar   show the next calendar event
  vesta.sh --music      show the album playing in Apple Music
  vesta.sh --weather    show the weather and the rain chance by hour
  vesta.sh --hearts     fill the board (test pattern)
  vesta.sh --reset      turn every tile black
  vesta.sh "Some text"  send the text as it is`;

function fail(message) {
  console.error(message);
  process.exit(1);
}

const args = process.argv.slice(2);
const options = args.filter((arg) => arg.startsWith("--"));

let screen;

if(options.includes("--auto")) {
  screen = await autoScreen();
} else if(options.includes("--calendar")) {
  requireCalendar();
  screen = calendarScreen(await getNextEvent(calendarSources));
} else if(options.includes("--music")) {
  screen = musicScreen(await getNowPlaying());
} else if(options.includes("--weather")) {
  requireLocation();
  screen = weatherScreen(await getWeather(location));
} else if(options.includes("--hearts")) {
  // Test pattern: every tile is the same.
  screen = { characters: fill(CODE.heart) };
} else if(options.includes("--reset")) {
  // Every tile blank, which is black on a black board.
  screen = { characters: fill(CODE.blank) };
} else if(options.length > 0) {
  fail(`Unknown option ${options[0]}\n\n${USAGE}`);
} else if(args.length > 0 && args[0].trim()) {
  screen = { text: args[0] };
} else {
  fail(USAGE);
}

console.log(screen.text ?? preview(screen.characters));

const auto = options.includes("--auto");
if(auto && screen.key === (await lastSentKey())) {
  console.log("The board already shows this, so nothing was sent.");
  process.exit(0);
}

if(!token) {
  console.warn("VESTABOARD_TOKEN is not set, so nothing was sent to the board.");
  process.exit(0);
}

try {
  if(screen.text) await sendText(screen.text, token);
  else await sendCharacters(screen.characters, token);
  // Anything sent by hand replaces what --auto last sent, so forget it and let the next --auto send again.
  if(auto) await writeFile(STATE_FILE, JSON.stringify({ key: screen.key, sentAt: new Date().toISOString() }) + "\n");
  else await rm(STATE_FILE, { force: true });
  console.log("Sent to the board.");
} catch (error) {
  fail(error.message);
}
