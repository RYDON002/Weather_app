const hamburger = document.getElementById("hamburger");
const searchBox = document.getElementById("searchBox");
const cityInput = document.getElementById("cityInput");
const card = document.getElementById("card");
const forecastBoxes = document.querySelectorAll('.forecast-box');

const apiKey = "f04cc79d8492d97d5126bde2438e6a56";

hamburger.addEventListener("click", () => {
  searchBox.classList.toggle("active");
  cityInput.focus();
});

cityInput.addEventListener("keydown", async (e) => {
  if (e.key === "Enter") {
    const city = cityInput.value.trim();
    if (!city) return;

    try {
      const data = await getWeatherData(city);
      displayWeather(data);
      const forecastData = await getForecastData(city);
      displayForecast(forecastData);
    } catch {
      showError("City not found");
      clearForecastBoxes();
    }
  }
});

window.addEventListener("DOMContentLoaded", async () => {
  const data = await getWeatherData("Katsina");
  displayWeather(data);
  const forecastData = await getForecastData("Katsina");
  displayForecast(forecastData);
});
async function getForecastData(city) {
  const url = `https://api.openweathermap.org/data/2.5/forecast?q=${city}&appid=${apiKey}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error();
  const data = await res.json();
  const days = {};
  for (const entry of data.list) {
    const date = new Date(entry.dt * 1000);
    const day = date.toLocaleDateString('en-US', { weekday: 'short' });
    if (!days[day]) days[day] = entry;
    if (Object.keys(days).length === 3) break;
  }
  return Object.entries(days).map(([day, entry]) => ({
    day,
    temp: ((entry.main.temp - 273.15) * 9/5 + 32).toFixed(0),
    id: entry.weather[0].id
  }));
}

function displayForecast(forecastArr) {
  forecastBoxes.forEach((box, i) => {
    if (forecastArr[i]) {
      box.innerHTML = `${forecastArr[i].day}<br>${getWeatherEmoji(forecastArr[i].id)}<br>${forecastArr[i].temp}°`;
    }
  });
}

function clearForecastBoxes() {
  forecastBoxes.forEach((box) => {
    box.innerHTML = '';
  });
}

async function getWeatherData(city) {
  const url = `https://api.openweathermap.org/data/2.5/weather?q=${city}&appid=${apiKey}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error();
  return res.json();
}

function displayWeather(data) {
  const {
    name,
    main: { temp, humidity },
    weather: [{ description, id }]
  } = data;

  card.style.display = "block";
  card.innerHTML = `
    <h1 class="cityDisplay">${name}</h1>
    <p class="tempDisplay">${((temp - 273.15) * 9/5 + 32).toFixed(1)}°F</p>
    <p class="emojiDisplay">${getWeatherEmoji(id)}</p>
    <p class="decsDisplay">${description}</p>
    <p class="humidityDisplay">Humidity: ${humidity}%</p>
    <p class="iftarDisplay">Iftar: ${getIftarTime(name)}</p>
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

function getIftarTime(city) {
  const times = {
    Katsina: "6:45 PM",
    Lagos: "7:05 PM",
    Abuja: "6:55 PM",
    Kano: "6:50 PM"
  };
  return times[city] || "7:00 PM";
}

function showError(msg) {
  card.style.display = "block";
  card.innerHTML = `<p class="errorDisplay">${msg}</p>`;
}
