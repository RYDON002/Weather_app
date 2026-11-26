const hamburger = document.getElementById("hamburger");
const searchBox = document.getElementById("searchBox");
const cityInput = document.getElementById("cityInput");
const unitToggle = document.getElementById("unitToggle");
const card = document.getElementById("card");
const forecastBoxes = document.querySelectorAll(".forecast-box");

const apiKey = "f04cc79d8492d97d5126bde2438e6a56";

let useCelsius = true;
let currentCity = "Katsina, NG";
let latestWeatherData = null;
let latestForecastEntries = null;
let latestIftarTime = null;

// Common spelling aliases so searches land on the expected major city
const CITY_ALIASES = {
  makka: "Makkah, SA",
  makkah: "Makkah, SA",
  mecca: "Makkah, SA",
  madina: "Madinah, SA",
  medina: "Madinah, SA"
};

hamburger.addEventListener("click", () => {
  searchBox.classList.toggle("active");
  if (searchBox.classList.contains("active")) {
    cityInput.focus();
  }
});

unitToggle.addEventListener("click", () => {
  useCelsius = !useCelsius;
  unitToggle.textContent = useCelsius ? "°C" : "°F";
  if (latestWeatherData) {
    displayWeather(latestWeatherData, latestIftarTime);
  }
  if (latestForecastEntries) {
    displayForecast(buildThreeDayForecast(latestForecastEntries));
  }
});

cityInput.addEventListener("keydown", async (e) => {
  if (e.key === "Enter") {
    const rawCity = cityInput.value.trim();
    if (!rawCity) return;
    await loadCityWeather(rawCity);
  }
});

window.addEventListener("DOMContentLoaded", async () => {
  await loadCityWeather(currentCity);
});

function normalizeCityQuery(rawInput) {
  const key = rawInput.trim().toLowerCase();
  return CITY_ALIASES[key] || rawInput.trim();
}

async function resolveCoordinates(cityQuery) {
  const normalized = normalizeCityQuery(cityQuery);
  const geoUrl = `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(normalized)}&limit=1&appid=${apiKey}`;
  const res = await fetch(geoUrl);
  if (!res.ok) throw new Error("Geocoding failed");
  const results = await res.json();
  if (!Array.isArray(results) || results.length === 0) {
    throw new Error("City not found");
  }
  return results[0]; // { name, lat, lon, country, state }
}

async function getWeatherByCoords(lat, lon) {
  const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${apiKey}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Weather fetch failed");
  return res.json();
}

async function getForecastByCoords(lat, lon) {
  const url = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&appid=${apiKey}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Forecast fetch failed");
  const data = await res.json();
  if (!Array.isArray(data.list) || data.list.length === 0) {
    throw new Error("Empty forecast list");
  }
  return data.list;
}

async function getRealMaghribTime(lat, lon, fallbackWeatherData) {
  try {
    // Method 4 = Umm Al-Qura University, Makkah (returns Maghrib in the city's exact local timezone)
    const url = `https://api.aladhan.com/v1/timings?latitude=${lat}&longitude=${lon}&method=4`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("AlAdhan API error");
    const json = await res.json();
    const maghrib24 = json?.data?.timings?.Maghrib; // e.g. "17:39" or "17:39 (AST)"
    if (!maghrib24) throw new Error("Missing Maghrib timing");

    const cleanTime = maghrib24.split(" ")[0]; // "17:39"
    const [hourStr, minStr] = cleanTime.split(":");
    let hour = Number(hourStr);
    const period = hour >= 12 ? "PM" : "AM";
    hour = hour % 12 || 12;
    return `${hour}:${minStr} ${period}`;
  } catch {
    // Fallback to OpenWeatherMap local-shifted sunset if AlAdhan is unreachable
    if (fallbackWeatherData?.sys?.sunset && typeof fallbackWeatherData.timezone === "number") {
      return formatCityLocalTime(fallbackWeatherData.sys.sunset, fallbackWeatherData.timezone);
    }
    return "Unavailable";
  }
}

async function loadCityWeather(cityQuery) {
  try {
    const location = await resolveCoordinates(cityQuery);
    const { lat, lon, name, country } = location;

    const [weatherData, forecastList] = await Promise.all([
      getWeatherByCoords(lat, lon),
      getForecastByCoords(lat, lon)
    ]);

    // Preserve clean resolved name + country code (e.g., "Makkah, SA" or "Abuja, NG")
    weatherData.resolvedLabel = country ? `${name}, ${country}` : name;

    const iftarTime = await getRealMaghribTime(lat, lon, weatherData);

    currentCity = weatherData.resolvedLabel;
    latestWeatherData = weatherData;
    latestForecastEntries = forecastList;
    latestIftarTime = iftarTime;

    displayWeather(weatherData, iftarTime);
    displayForecast(buildThreeDayForecast(forecastList));
  } catch {
    latestWeatherData = null;
    latestForecastEntries = null;
    latestIftarTime = null;
    showError("City not found");
    clearForecastBoxes();
  }
}

function kelvinToDisplayTemp(kelvin, decimals = 0) {
  const value = useCelsius
    ? kelvin - 273.15
    : ((kelvin - 273.15) * 9) / 5 + 32;
  return Number(value.toFixed(decimals));
}

function getUnitSymbol() {
  return useCelsius ? "°C" : "°F";
}

function formatCityLocalTime(unixSeconds, timezoneOffsetSeconds) {
  const shiftedDate = new Date((unixSeconds + timezoneOffsetSeconds) * 1000);
  let hours = shiftedDate.getUTCHours();
  const minutes = String(shiftedDate.getUTCMinutes()).padStart(2, "0");
  const period = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${period}`;
}

function buildThreeDayForecast(list) {
  const groupedByDate = {};

  for (const entry of list) {
    const [dateKey, timePart] = entry.dt_txt.split(" ");
    if (!groupedByDate[dateKey]) {
      groupedByDate[dateKey] = {
        entries: [],
        preferred: null
      };
    }
    groupedByDate[dateKey].entries.push(entry);

    if (timePart === "12:00:00" || (!groupedByDate[dateKey].preferred && timePart === "15:00:00")) {
      groupedByDate[dateKey].preferred = entry;
    }
  }

  const unitSymbol = getUnitSymbol();

  return Object.entries(groupedByDate)
    .slice(0, 3)
    .map(([dateKey, group]) => {
      const chosen = group.preferred || group.entries[Math.floor(group.entries.length / 2)];
      const [year, month, day] = dateKey.split("-").map(Number);
      const utcDate = new Date(Date.UTC(year, month - 1, day));
      const weekday = utcDate.toLocaleDateString("en-US", {
        weekday: "short",
        timeZone: "UTC"
      });

      return {
        day: weekday,
        temp: kelvinToDisplayTemp(chosen.main.temp, 0),
        unit: unitSymbol,
        id: chosen.weather[0].id
      };
    });
}

function displayForecast(forecastArr) {
  forecastBoxes.forEach((box, i) => {
    const item = forecastArr[i];
    if (item) {
      box.innerHTML = `${item.day}<br>${getWeatherEmoji(item.id)}<br>${item.temp}${item.unit}`;
    } else {
      box.innerHTML = `--<br>☁️<br>--${getUnitSymbol()}`;
    }
  });
}

function clearForecastBoxes() {
  const unitSymbol = getUnitSymbol();
  forecastBoxes.forEach((box) => {
    box.innerHTML = `--<br>☁️<br>--${unitSymbol}`;
  });
}

function displayWeather(data, iftarTime) {
  const {
    name,
    resolvedLabel,
    main: { temp, humidity },
    weather: [{ description, id }]
  } = data;

  const formattedTemp = kelvinToDisplayTemp(temp, 1).toFixed(1);
  const unitSymbol = getUnitSymbol();

  card.style.display = "block";
  card.innerHTML = `
    <h1 class="cityDisplay">${resolvedLabel || name}</h1>
    <p class="tempDisplay">${formattedTemp}${unitSymbol}</p>
    <p class="emojiDisplay">${getWeatherEmoji(id)}</p>
    <p class="decsDisplay">${description}</p>
    <p class="humidityDisplay">Humidity: ${humidity}%</p>
    <p class="iftarDisplay">Iftar (Maghrib): ${iftarTime || "Unavailable"}</p>
  `;
}

function getWeatherEmoji(id) {
  if (id < 300) return "⛈️";
  if (id < 400) return "🌦️";
  if (id < 600) return "🌧️";
  if (id < 700) return "❄️";
  if (id < 800) return "🌫️";
  if (id === 800) return "☀️";
  return "☁️";
}

function showError(msg) {
  card.style.display = "block";
  card.innerHTML = `<p class="errorDisplay">${msg}</p>`;
}