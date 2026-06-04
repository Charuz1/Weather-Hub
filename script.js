/**
 * Weather Forecast SPA - Application Logic
 * Integrates OpenWeather API with Geolocation support and custom mock fallback.
 */

// OpenWeather API Key Configuration
// Replace "YOUR_API_KEY" with your actual OpenWeather API key
const API_KEY = "YOUR_API_KEY";

// DOM Elements
const searchForm = document.getElementById('search-form');
const cityInput = document.getElementById('city-input');
const searchBtn = document.getElementById('search-btn');
const locationBtn = document.getElementById('location-btn');
const errorBanner = document.getElementById('error-banner');
const errorMessageText = document.getElementById('error-message');
const closeErrorBtn = document.getElementById('close-error');
const loadingSpinner = document.getElementById('loading-spinner');
const weatherContent = document.getElementById('weather-content');

// Weather Details DOM Targets
const cityNameEl = document.getElementById('city-name');
const countryCodeEl = document.getElementById('country-code');
const currentDateEl = document.getElementById('current-date');
const currentTempEl = document.getElementById('current-temp');
const weatherIconEl = document.getElementById('weather-main-icon');
const weatherConditionEl = document.getElementById('weather-condition');
const weatherDescEl = document.getElementById('weather-desc');

const feelsLikeEl = document.getElementById('feels-like');
const humidityEl = document.getElementById('humidity');
const windSpeedEl = document.getElementById('wind-speed');
const pressureEl = document.getElementById('pressure');
const visibilityEl = document.getElementById('visibility');
const forecastContainer = document.getElementById('forecast-container');

// Mock Data Database for API Fallback
const MOCK_CITIES = {
    "london": {
        current: {
            name: "London",
            sys: { country: "GB" },
            main: { temp: 19.5, feels_like: 18.2, humidity: 72, pressure: 1015 },
            wind: { speed: 4.6 },
            visibility: 10000,
            weather: [{ main: "Clouds", description: "scattered clouds", icon: "03d" }]
        },
        forecast: [
            { day: "Friday", temp: 20, icon: "02d", desc: "few clouds" },
            { day: "Saturday", temp: 22, icon: "01d", desc: "clear sky" },
            { day: "Sunday", temp: 18, icon: "10d", desc: "light rain" },
            { day: "Monday", temp: 17, icon: "04d", desc: "broken clouds" },
            { day: "Tuesday", temp: 19, icon: "03d", desc: "scattered clouds" }
        ]
    },
    "tokyo": {
        current: {
            name: "Tokyo",
            sys: { country: "JP" },
            main: { temp: 25.8, feels_like: 26.2, humidity: 65, pressure: 1008 },
            wind: { speed: 3.1 },
            visibility: 9000,
            weather: [{ main: "Clear", description: "clear sky", icon: "01d" }]
        },
        forecast: [
            { day: "Friday", temp: 27, icon: "01d", desc: "clear sky" },
            { day: "Saturday", temp: 28, icon: "02d", desc: "few clouds" },
            { day: "Sunday", temp: 24, icon: "03d", desc: "scattered clouds" },
            { day: "Monday", temp: 23, icon: "09d", desc: "shower rain" },
            { day: "Tuesday", temp: 26, icon: "02d", desc: "few clouds" }
        ]
    },
    "new york": {
        current: {
            name: "New York",
            sys: { country: "US" },
            main: { temp: 21.0, feels_like: 20.8, humidity: 55, pressure: 1012 },
            wind: { speed: 5.2 },
            visibility: 10000,
            weather: [{ main: "Clouds", description: "broken clouds", icon: "04d" }]
        },
        forecast: [
            { day: "Friday", temp: 23, icon: "03d", desc: "scattered clouds" },
            { day: "Saturday", temp: 24, icon: "01d", desc: "clear sky" },
            { day: "Sunday", temp: 20, icon: "10d", desc: "moderate rain" },
            { day: "Monday", temp: 19, icon: "09d", desc: "rain showers" },
            { day: "Tuesday", temp: 22, icon: "02d", desc: "few clouds" }
        ]
    },
    "sydney": {
        current: {
            name: "Sydney",
            sys: { country: "AU" },
            main: { temp: 16.2, feels_like: 15.5, humidity: 80, pressure: 1022 },
            wind: { speed: 6.7 },
            visibility: 8000,
            weather: [{ main: "Rain", description: "light rain showers", icon: "09d" }]
        },
        forecast: [
            { day: "Friday", temp: 15, icon: "10d", desc: "light rain" },
            { day: "Saturday", temp: 17, icon: "03d", desc: "scattered clouds" },
            { day: "Sunday", temp: 18, icon: "01d", desc: "clear sky" },
            { day: "Monday", temp: 19, icon: "02d", desc: "few clouds" },
            { day: "Tuesday", temp: 16, icon: "04d", desc: "broken clouds" }
        ]
    }
};

// Main Initialization
document.addEventListener("DOMContentLoaded", () => {
    // Initialise Lucide icons
    lucide.createIcons();
    
    // Automatically load current location weather on startup
    initApp();
});

// Setup event listeners
searchForm.addEventListener('submit', handleSearchSubmit);
locationBtn.addEventListener('click', handleLocationRequest);
closeErrorBtn.addEventListener('click', hideError);

/**
 * Fallback to IP-based Geolocation using a free service (e.g. ipapi.co)
 * This allows locating the user even if they are in a local file:// context
 * or if they have blocked geolocation permissions in their browser.
 */
async function fallbackToIPGeolocation() {
    console.info("Attempting IP-based geolocation fallback...");
    try {
        const response = await fetch('https://ipapi.co/json/');
        if (!response.ok) throw new Error("IP geolocation service failed.");
        const data = await response.json();
        
        if (isApiKeyConfigured()) {
            if (data.latitude && data.longitude) {
                await fetchWeatherByCoords(data.latitude, data.longitude);
            } else if (data.city) {
                await fetchWeatherByCity(data.city);
            } else {
                throw new Error("No coordinates or city returned.");
            }
        } else {
            // Mock mode: generate dynamic mock weather for their actual local city
            const cityName = data.city || "Current Location";
            const country = data.country_code || "GPS";
            
            showLoading();
            setTimeout(() => {
                const result = generateDynamicMockData(cityName);
                result.current.sys.country = country;
                updateUI(result.current, result.forecast);
                hideLoading();
            }, 600);
        }
    } catch (err) {
        console.warn("IP Geolocation fallback failed:", err);
        // Final fallback: load London
        await fetchWeatherByCity("London");
    }
}

/**
 * Initialize application - triggers location loading or default fallback
 */
function initApp() {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const lat = position.coords.latitude;
                const lon = position.coords.longitude;
                fetchWeatherByCoords(lat, lon);
            },
            (error) => {
                console.warn("Browser geolocation denied or failed. Trying IP geolocation...", error);
                fallbackToIPGeolocation();
            },
            { timeout: 4000 }
        );
    } else {
        console.warn("Browser geolocation not supported. Trying IP geolocation...");
        fallbackToIPGeolocation();
    }
}

/**
 * Handle Search Form Submission
 */
async function handleSearchSubmit(e) {
    e.preventDefault();
    const city = cityInput.value.trim();
    if (city) {
        await fetchWeatherByCity(city);
    }
}

/**
 * Handle Location Request Button click
 */
async function handleLocationRequest() {
    hideError();
    showLoading();
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const lat = position.coords.latitude;
                const lon = position.coords.longitude;
                await fetchWeatherByCoords(lat, lon);
            },
            async (error) => {
                console.warn("Browser geolocation failed. Trying IP geolocation...", error);
                await fallbackToIPGeolocation();
            },
            { timeout: 5000 }
        );
    } else {
        console.warn("Browser geolocation unsupported. Trying IP geolocation...");
        await fallbackToIPGeolocation();
    }
}

/**
 * Checks if the API key has been changed from default placeholder
 */
function isApiKeyConfigured() {
    return API_KEY && API_KEY !== "YOUR_API_KEY" && API_KEY.trim() !== "";
}

/**
 * Fetch Weather Data by City Name
 */
async function fetchWeatherByCity(city) {
    hideError();
    showLoading();

    try {
        if (!isApiKeyConfigured()) {
            // Trigger beautiful mock database to allow instant UI testing
            await simulateMockFetch(city);
            return;
        }

        // Live API URLs
        const currentUrl = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=metric`;
        const forecastUrl = `https://api.openweathermap.org/data/2.5/forecast?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=metric`;

        const [currentRes, forecastRes] = await Promise.all([
            fetch(currentUrl),
            fetch(forecastUrl)
        ]);

        if (!currentRes.ok) {
            if (currentRes.status === 404) {
                throw new Error(`City "${city}" not found. Please try again.`);
            }
            throw new Error("Could not retrieve current weather data.");
        }

        if (!forecastRes.ok) {
            throw new Error("Could not retrieve weather forecast.");
        }

        const currentData = await currentRes.json();
        const forecastData = await forecastRes.json();

        const formattedForecast = extractDailyForecast(forecastData.list);
        updateUI(currentData, formattedForecast);

    } catch (err) {
        console.error(err);
        showError(err.message || "An unexpected error occurred.");
    } finally {
        hideLoading();
    }
}

/**
 * Fetch Weather Data by Latitude and Longitude
 */
async function fetchWeatherByCoords(lat, lon) {
    hideError();
    showLoading();

    try {
        if (!isApiKeyConfigured()) {
            // Load custom mock location data
            await simulateMockFetchCoords(lat, lon);
            return;
        }

        const currentUrl = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`;
        const forecastUrl = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`;

        const [currentRes, forecastRes] = await Promise.all([
            fetch(currentUrl),
            fetch(forecastUrl)
        ]);

        if (!currentRes.ok || !forecastRes.ok) {
            throw new Error("Failed to fetch weather data for your location.");
        }

        const currentData = await currentRes.json();
        const forecastData = await forecastRes.json();

        const formattedForecast = extractDailyForecast(forecastData.list);
        updateUI(currentData, formattedForecast);

    } catch (err) {
        console.error(err);
        showError(err.message || "Could not retrieve weather for your coordinates.");
    } finally {
        hideLoading();
    }
}

/**
 * Extract 5-day forecast, grouping raw 3-hourly slots and taking the midday slot
 */
function extractDailyForecast(forecastList) {
    const daysGroup = {};
    
    // Group slots by date string
    forecastList.forEach(item => {
        const date = new Date(item.dt * 1000);
        const dateString = date.toDateString();
        if (!daysGroup[dateString]) {
            daysGroup[dateString] = [];
        }
        daysGroup[dateString].push(item);
    });

    const todayStr = new Date().toDateString();
    const dailyData = [];
    const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

    // Select the best forecast slot for each of the next 5 days
    Object.keys(daysGroup).forEach(dayStr => {
        if (dayStr !== todayStr && dailyData.length < 5) {
            const dayForecasts = daysGroup[dayStr];
            
            // Choose slot closest to 12:00 PM
            let bestChoice = dayForecasts[0];
            let minDiff = Infinity;
            
            dayForecasts.forEach(forecast => {
                const hour = new Date(forecast.dt * 1000).getHours();
                const diff = Math.abs(hour - 12);
                if (diff < minDiff) {
                    minDiff = diff;
                    bestChoice = forecast;
                }
            });

            const forecastDate = new Date(bestChoice.dt * 1000);
            dailyData.push({
                day: weekdays[forecastDate.getDay()],
                temp: Math.round(bestChoice.main.temp),
                icon: bestChoice.weather[0].icon,
                desc: bestChoice.weather[0].description
            });
        }
    });

    return dailyData;
}

/**
 * Updates all DOM elements with the new weather data
 */
function updateUI(current, forecast) {
    // Current details
    cityNameEl.textContent = current.name;
    countryCodeEl.textContent = current.sys.country;
    currentDateEl.textContent = new Date().toLocaleDateString('en-US', {
        weekday: 'long', 
        month: 'short', 
        day: 'numeric'
    });
    
    currentTempEl.textContent = Math.round(current.main.temp);
    
    const condition = current.weather[0];
    weatherConditionEl.textContent = condition.main;
    weatherDescEl.textContent = condition.description;
    
    // Set OpenWeather Icon
    weatherIconEl.src = `https://openweathermap.org/img/wn/${condition.icon}@4x.png`;
    weatherIconEl.alt = condition.description;

    // Detailed metrics
    feelsLikeEl.textContent = `${Math.round(current.main.feels_like)}°C`;
    humidityEl.textContent = `${current.main.humidity}%`;
    windSpeedEl.textContent = `${Math.round(current.wind.speed * 3.6)} km/h`; // convert m/s to km/h
    pressureEl.textContent = `${current.main.pressure} hPa`;
    visibilityEl.textContent = `${(current.visibility / 1000).toFixed(1)} km`;

    // 5-Day Forecast Grid
    forecastContainer.innerHTML = '';
    forecast.forEach(item => {
        const forecastHtml = `
            <div class="forecast-item">
                <span class="forecast-day">${item.day}</span>
                <div class="forecast-icon-desc">
                    <img class="forecast-icon" src="https://openweathermap.org/img/wn/${item.icon}.png" alt="${item.desc}" />
                    <span class="forecast-desc">${item.desc}</span>
                </div>
                <span class="forecast-temp">${item.temp}°C</span>
            </div>
        `;
        forecastContainer.insertAdjacentHTML('beforeend', forecastHtml);
    });

    // Refresh Lucide Icons (handles dynamically injected icons, if any)
    lucide.createIcons();
}

/**
 * Simulate fetch network latency and serve mock data
 */
function simulateMockFetch(city) {
    return new Promise((resolve, reject) => {
        console.info(`API Key not configured. Loading mock data for city: "${city}"`);
        
        setTimeout(() => {
            try {
                const normalized = city.trim().toLowerCase();
                if (normalized === "error" || normalized === "notfound") {
                    throw new Error(`City "${city}" not found. Please try again.`);
                }

                let result;
                if (MOCK_CITIES[normalized]) {
                    result = MOCK_CITIES[normalized];
                } else {
                    // Generate realistic customized mock object for searched city
                    result = generateDynamicMockData(city);
                }
                
                updateUI(result.current, result.forecast);
                resolve();
            } catch (err) {
                reject(err);
            }
        }, 600); // 600ms latency simulation
    });
}

/**
 * Simulate fetch network latency and serve mock coordinates
 */
function simulateMockFetchCoords(lat, lon) {
    return new Promise((resolve) => {
        console.info(`API Key not configured. Simulating coordinate weather for: Lat ${lat.toFixed(4)}, Lon ${lon.toFixed(4)}`);
        
        setTimeout(() => {
            const result = generateDynamicMockData("Current Location");
            result.current.sys.country = "GPS";
            updateUI(result.current, result.forecast);
            resolve();
        }, 600);
    });
}

/**
 * Generates realistic randomized forecast data based on city name seed
 */
function generateDynamicMockData(cityName) {
    const capitalizedName = cityName.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    
    // Seed using characters of city name
    const seed = cityName.split('').reduce((sum, c) => sum + c.charCodeAt(0), 0);
    
    // Values derived from seed
    const temp = Math.round((seed % 12) + 14); // 14°C to 26°C
    const humidity = (seed % 35) + 55;        // 55% to 90%
    const pressure = (seed % 15) + 1008;      // 1008 to 1023 hPa
    const windSpeed = parseFloat(((seed % 8) + 2).toFixed(1)); // 2 to 10 m/s
    
    const conditionList = ["Clear", "Clouds", "Rain", "Drizzle"];
    const condition = conditionList[seed % conditionList.length];
    
    let mainIcon = "01d";
    let subDesc = "clear sky";
    if (condition === "Clouds") {
        mainIcon = "03d";
        subDesc = "broken clouds";
    } else if (condition === "Rain") {
        mainIcon = "10d";
        subDesc = "moderate rain showers";
    } else if (condition === "Drizzle") {
        mainIcon = "09d";
        subDesc = "light intensity drizzle";
    }

    // Weekly calendar calculations
    const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const todayVal = new Date().getDay();
    const forecast = [];

    for (let i = 1; i <= 5; i++) {
        const targetDay = (todayVal + i) % 7;
        const dayTemp = temp + Math.round(Math.sin(i * 1.5) * 4);
        const dayCond = conditionList[(seed + i) % conditionList.length];
        
        let dayIcon = "01d";
        let dayDesc = "clear sky";
        if (dayCond === "Clouds") {
            dayIcon = "02d";
            dayDesc = "few clouds";
        } else if (dayCond === "Rain") {
            dayIcon = "10d";
            dayDesc = "light rain";
        } else if (dayCond === "Drizzle") {
            dayIcon = "09d";
            dayDesc = "drizzle";
        }

        forecast.push({
            day: weekdays[targetDay],
            temp: dayTemp,
            icon: dayIcon,
            desc: dayDesc
        });
    }

    return {
        current: {
            name: capitalizedName,
            sys: { country: "LOC" },
            main: { temp: temp, feels_like: temp - 1, humidity: humidity, pressure: pressure },
            wind: { speed: windSpeed },
            visibility: 10000,
            weather: [{ main: condition, description: subDesc, icon: mainIcon }]
        },
        forecast: forecast
    };
}

// UI State Management helpers
function showLoading() {
    loadingSpinner.classList.remove('hidden');
    weatherContent.classList.add('hidden');
}

function hideLoading() {
    loadingSpinner.classList.add('hidden');
    weatherContent.classList.remove('hidden');
}

function showError(msg) {
    errorMessageText.textContent = msg;
    errorBanner.classList.remove('hidden');
}

function hideError() {
    errorBanner.classList.add('hidden');
}
