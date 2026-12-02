import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";

const run = promisify(execFile);

// Asks Music.app for the current track, without launching it.
// Returns { album, artist, name, year, state } or null when Music is stopped or not running (a paused track still counts).
const SCRIPT = `
if application "Music" is not running then return ""
tell application "Music"
  if player state is stopped then return ""
  set t to current track
  set albumArtist to album artist of t
  if albumArtist is "" then set albumArtist to artist of t
  return (player state as text) & linefeed & album of t & linefeed & albumArtist & linefeed & year of t & linefeed & name of t
end tell`;

export async function getNowPlaying() {
  // MUSIC_SAMPLE: a JSON file { "album", "artist", "year", "name" } used instead of Music.app (for testing).
  if(process.env.MUSIC_SAMPLE) return {
    state: "playing",
    ...JSON.parse(await readFile(process.env.MUSIC_SAMPLE, "utf8"))
  };

  const { stdout } = await run("osascript", ["-e", SCRIPT]);

  if(!stdout.trim()) {
    return null;
  }

  const [state, album, artist, year, ...name] = stdout.replace(/\n$/, "").split("\n");

  return { album, artist, name: name.join(" "), state, year: Number(year) || null };
}

// Drops edition and release-type noise so the name fits in 15 tiles:
// "Abbey Road (Remastered)" -> "Abbey Road", "Song - Single" -> "Song".
export function shortenAlbum(album) {
  const short = album
    .replace(/\s*[([][^)\]]*[)\]]/g, "")
    .replace(/\s+-\s+(Single|EP)$/i, "")
    .trim();

  return short || album;
}
