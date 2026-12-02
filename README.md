# Vesta

`vesta.sh` is a macOS bash script that let you control your Vestaboard®.

```bash
npm i
```

Duplicate the `.env.example` file and create a `.env`.

1. `VESTABOARD_TOKEN`, you need to create the API token on the Vestaboard app
2. `CALENDAR_URLS`, if you want to use the calendar
3. `WEATHER_LOCATION`, set to your latitude/longitude

Run with `./vesta.sh --auto` to show on the board what the script think is the best thing to show.
Otherwise:

| Flag | Results |
| ---- | ------- |
| `--calendar` | Show the next event in your calendar |
| `--music` | Your current Apple Music song played |
| `--weather` | Current weather |
| `--hearts` | Fill the board with ❤️ |
| `--reset` | Reset the board |

TODO:

1. Support Spotify
2. Get lat/lng from the OS if not passed
3. Better truncation of the song names
