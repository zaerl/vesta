import { readFile } from "node:fs/promises";
import { CODE } from "./board.js";

// Short names for WMO weather codes (https://open-meteo.com/en/docs), at most 11 characters
// so they fit after the temperature on one 15-tile row.
const CONDITIONS = [
  [[0], "Clear"],
  [[1, 2], "Some clouds"],
  [[3], "Cloudy"],
  [[45, 48], "Fog"],
  [[51, 53, 55, 56, 57], "Drizzle"],
  [[61, 63, 80, 81], "Rain"],
  [[65, 82], "Heavy rain"],
  [[66, 67], "Icy rain"],
  [[71, 73, 75, 77, 85, 86], "Snow"],
  [[95, 96, 99], "Storm"],
];

export function describe(code) {
  return CONDITIONS.find(([codes]) => codes.includes(code))?.[1] ?? "";
}

// Parses "43.77,11.25" (latitude, longitude).
export function parseLocation(value) {
  const [latitude, longitude] = (value ?? "").split(",").map((part) => Number(part.trim()));

  if(!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }

  return { latitude, longitude };
}

// Current weather, today's high and low, and the rain chance for the next `hours` hours,
// from Open-Meteo (free, no key). Times are in the location's own time zone.
export async function getWeather({ latitude, longitude }, { hours = 15 } = {}) {
  let data;

  // WEATHER_SAMPLE: a saved Open-Meteo response used instead of the network (for testing).
  if(process.env.WEATHER_SAMPLE) {
    data = JSON.parse(await readFile(process.env.WEATHER_SAMPLE, "utf8"));
  } else {
    const url = new URL("https://api.open-meteo.com/v1/forecast");
    url.search = new URLSearchParams({
      latitude,
      longitude,
      current: "temperature_2m,weather_code",
      daily: "temperature_2m_max,temperature_2m_min",
      hourly: "precipitation_probability",
      timezone: "auto",
      forecast_days: 2,
    });

    const response = await fetch(url);

    if(!response.ok) {
      throw new Error(`Open-Meteo answered ${response.status} ${await response.text()}`);
    }

    data = await response.json();
  }

  // Hourly times look like "2026-11-24T14:00"; start from the current hour.
  const thisHour = data.current.time.slice(0, 13);
  const start = Math.max(0, data.hourly.time.findIndex((time) => time.slice(0, 13) >= thisHour));

  return {
    temperature: Math.round(data.current.temperature_2m),
    condition: describe(data.current.weather_code),
    high: Math.round(data.daily.temperature_2m_max[0]),
    low: Math.round(data.daily.temperature_2m_min[0]),
    rainChances: data.hourly.precipitation_probability.slice(start, start + hours),
  };
}

// One tile per hour: black when dry, blue when rain is possible, violet when it is likely.
export function rainBar(chances) {
  return chances.map((chance) => (chance >= 60 ? CODE.violet : chance >= 25 ? CODE.blue : CODE.black));
}
