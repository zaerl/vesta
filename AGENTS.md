# Vesta

A small command-line script that sets what a Vestaboard Note shows: the next
upcoming entry from the user's calendars (iCloud and Google), the album playing
in Apple Music, the weather, a test pattern, an all-black board, or any text. `--auto` picks the
most relevant of these by itself.

## Usage

```sh
./vesta.sh --auto         # event about to start, else album playing, else weather
./vesta.sh --calendar     # next calendar event, as a 3x15 characters array
./vesta.sh --music        # album playing in Apple Music: album, artist, year
./vesta.sh --weather      # temperature, condition, high/low, rain chance by hour
./vesta.sh --hearts       # test pattern: every tile a heart
./vesta.sh --reset        # every tile black (blank)
./vesta.sh "Some text"    # first argument, sent with the { "text": ... } API
```

With no arguments it prints the usage; an unknown `--option` is an error. If
any `--` option is given, positional text is ignored.

## How it works

1. `vesta.sh` is the entry point. It switches to the script's own folder, loads
   `.env` if present and runs `vesta.js` with the same arguments.
2. `--calendar`: `vesta.js` reads `CALENDAR_URLS`, asks `calendar.js` for the
   next event and formats it as three lines:
   1. the event name
   2. the date as dd/mm/yyyy (`26/11/2026`)
   3. the start and end hour (`15:00 16:00`, or `ALL DAY`)
   `board.js` turns them into the Note's 3x15 `characters` array, then every
   blank tile (padding and gaps between words) becomes a random color, red to
   violet, never the same as the tile on its left (`fillBlanksWithColors`).
3. `--music`: `music.js` asks Music.app (via `osascript`, without launching
   it) for the current track and shows three lines: the album (edition notes
   like "(Remastered)" and "- Single" removed), the artist, and the year, or
   the track name when there is no year (streamed tracks report none). When
   Music is stopped it shows "Nothing playing".
4. `--weather`: `weather.js` asks Open-Meteo (free, no key) for the weather at
   `WEATHER_LOCATION`. Row 1 is the temperature and condition (`16C CLOUDY`),
   row 2 today's high and low (`HI 17 LO 5`), and row 3 is one tile per hour
   for the next 15 hours: black when dry, blue when the rain chance is 25% or
   more, violet at 60% or more.
5. `--auto` shows the calendar when the next event starts within
   `AUTO_EVENT_MINUTES` (default 30), otherwise the album when Music is
   playing (not paused), otherwise the weather (or the calendar when there is
   no `WEATHER_LOCATION`). It saves what it sent in `.vesta-state.json` and
   sends nothing when the content is the same (random colors aside), so it is
   safe to run every few minutes. Any other successful send deletes the file,
   so the next `--auto` sends again.
6. `--calendar`, `--music`, `--weather`, `--hearts` and `--reset` print a preview and send
   `{ "characters": [[...]] }` with `sendCharacters`. Plain text is printed and
   sent as `{ "text": "..." }` with `sendText`, and Vestaboard lays it out.
7. Everything goes to the Vestaboard Cloud API
   (`https://cloud.vestaboard.com/`, header `X-Vestaboard-Token`). Without
   `VESTABOARD_TOKEN` nothing is sent, which is the way to test safely.

`calendar.js` downloads every iCal feed in parallel with `node-ical`, expands
repeating events (respecting EXDATEs and moved occurrences), skips cancelled
and past events, and returns the soonest event in the next 60 days, or `null`.
A feed that fails to load is skipped with a warning.

To send any other layout, build a 3x15 array of codes and pass it to
`sendCharacters(characters, token)` from `board.js` (`fill(code)` and the
`CODE` names help).

## Files

- `vesta.sh`: launcher; works from any directory.
- `vesta.js`: argument handling, calendar formatting, sending.
- `board.js`: Vestaboard Note layout (3 rows x 15 columns) and character codes
  (https://docs.vestaboard.com/docs/charactercodes). Text is uppercased,
  accents are stripped, unsupported characters become blanks, and each line is
  cut to 15 characters. Color tiles are written as emoji squares in the text:
  🟥 red, 🟧 orange, 🟨 yellow, 🟩 green, 🟦 blue, 🟪 violet, ⬜ white,
  ⬛ black, █ filled. The board is a black Vestaboard Note, so a blank tile is
  black and "filled" is white.
- `calendar.js`: fetching and merging calendars, picking the next event.
- `music.js`: current Apple Music track.
- `weather.js`: Open-Meteo forecast and the rain-chance row.
- `.vesta-state.json`: what `--auto` last sent (not committed).
- `.env.example`: template for `.env` (copy it; never commit `.env`).

## Configuration

Set in `.env`:

- `CALENDAR_URLS`: iCal links separated by spaces or commas. Accepts
  `https://`, `webcal://` (iCloud public calendar links) and local `.ics` paths
  (useful for testing).
- `VESTABOARD_TOKEN`: Vestaboard Cloud API token.
- `WEATHER_LOCATION`: `latitude,longitude` for `--weather` and `--auto`.
- `AUTO_EVENT_MINUTES`: how soon an event must start for `--auto` to show it.

The first two are secrets: a calendar link gives read access to that calendar.
Keep them out of code, logs and commits.

## Conventions

- Node.js with ES modules (`"type": "module"` in `package.json`); top-level
  `await` is used.
- Only dependency is `node-ical`; prefer built-ins (`fetch`, `--env-file`) over
  adding packages.
- Times are formatted in the machine's local time zone with the `en-GB` locale.

## Testing

There is no test suite. Never run `./vesta.sh` with the real `.env` token
while testing: it sends to the user's board. To check changes, point
`CALENDAR_URLS` at local sample `.ics` files and run with an empty token (an
empty variable on the command line overrides `.env`):

```sh
CALENDAR_URLS="/path/to/sample.ics" VESTABOARD_TOKEN= ./vesta.sh --calendar
```

For `--music`, `MUSIC_SAMPLE` points at a JSON file used instead of Music.app:
`{ "album": "...", "artist": "...", "year": 1969, "name": "..." }`.

```sh
MUSIC_SAMPLE="/path/to/sample.json" VESTABOARD_TOKEN= ./vesta.sh --music
```

For `--weather`, `WEATHER_SAMPLE` points at a saved Open-Meteo response used
instead of the network. `--auto` only writes `.vesta-state.json` after a real
send, so tests with an empty token never touch it.
