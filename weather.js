import { readStorage, writeStorage } from "./utils.js";

const CACHE_KEY = "yolarkadasim-weather-cache-v1";
const MAX_CACHE_AGE = 60 * 60 * 1000;
const REQUEST_TIMEOUT = 12000;

function isValidWeather(value) {
  return value
    && Number.isFinite(value.fetchedAt)
    && Number.isFinite(value.coords?.latitude)
    && Number.isFinite(value.coords?.longitude)
    && value.data?.current
    && Number.isFinite(value.data.current.temperature_2m);
}

function loadCache() {
  const stored = readStorage(CACHE_KEY);
  if (!stored) return {};
  try {
    const parsed = JSON.parse(stored);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, value]) => isValidWeather(value)));
  } catch (error) {
    console.warn("Weather cache could not be parsed.", error);
    return {};
  }
}

export function createWeatherService({ fetcher = window.fetch.bind(window), now = Date.now } = {}) {
  const cache = new Map(Object.entries(loadCache()));
  const pending = new Map();

  function persistCache() {
    writeStorage(CACHE_KEY, JSON.stringify(Object.fromEntries(cache)));
  }

  async function fetchWeather(city, coords) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
    const params = new URLSearchParams({
      latitude: String(coords.latitude),
      longitude: String(coords.longitude),
      current: "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m",
      daily: "sunrise,sunset",
      forecast_days: "1",
      timezone: "auto"
    });

    try {
      const response = await fetcher(`https://api.open-meteo.com/v1/forecast?${params}`);
      if (!response.ok) {
        const error = new Error("Hava durumu şu anda alınamıyor.");
        if (response.status === 429) error.code = "rate-limit";
        throw error;
      }

      const data = await response.json();
      const result = { coords, data, fetchedAt: now(), stale: false };
      if (!isValidWeather(result)) throw new Error("Hava durumu yanıtı geçersiz.");
      cache.set(city, result);
      persistCache();
      return result;
    } finally {
      window.clearTimeout(timeout);
    }
  }

  async function getWeather(city, coords, { force = false } = {}) {
    const cached = cache.get(city);
    if (!force && cached && now() - cached.fetchedAt < MAX_CACHE_AGE) return cached;
    if (pending.has(city)) return pending.get(city);

    const request = fetchWeather(city, coords).catch((error) => {
      if (cached && isValidWeather(cached) && now() - cached.fetchedAt < MAX_CACHE_AGE) {
        return { ...cached, stale: true };
      }
      throw error;
    }).finally(() => pending.delete(city));

    pending.set(city, request);
    return request;
  }

  return { getWeather, clear(city) { cache.delete(city); } };
}
