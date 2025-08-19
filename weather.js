// ===== State =====
const LS_KEY = "weather.app.state.v1";
const state = loadState() || { units: "metric" };

const el = {
  q: document.getElementById("q"),
  searchBtn: document.getElementById("searchBtn"),
  geoBtn: document.getElementById("geoBtn"),
  units: document.getElementById("units"),
  themeBtn: document.getElementById("themeBtn"),
  city: document.getElementById("city"),
  summary: document.getElementById("summary"),
  updated: document.getElementById("updated"),
  temp: document.getElementById("temp"),
  feels: document.getElementById("feels"),
  humidity: document.getElementById("humidity"),
  wind: document.getElementById("wind"),
  hourly: document.getElementById("hourly"),
  days: document.getElementById("days"),
};

el.units.value = state.units || "metric";
if (state.theme === "light") document.documentElement.setAttribute("data-theme", "light");

// ===== Helpers =====
function loadState(){ try { return JSON.parse(localStorage.getItem(LS_KEY)); } catch { return null; } }
function saveState(){ localStorage.setItem(LS_KEY, JSON.stringify(state)); }

function fmtTemp(v){ return v == null ? "—" : Math.round(v) + "°"; }
function fmtWind(v, units){ if (v == null) return "—"; return `${Math.round(v)} ${units==='metric'?'km/h':'mph'}`; }
function emojiFor(code){
  const map = {0:'☀️',1:'🌤️',2:'⛅',3:'☁️',45:'🌫️',48:'🌫️',51:'🌦️',53:'🌦️',55:'🌧️',61:'🌦️',63:'🌧️',65:'🌧️',66:'🌧️',67:'🌧️',71:'❄️',73:'❄️',75:'❄️',80:'🌧️',81:'🌧️',82:'🌧️',95:'⛈️',96:'⛈️',99:'⛈️'};
  return map[code] || '🌡️';
}
function nameFor(code){
  const map = {0:'Clear sky',1:'Mainly clear',2:'Partly cloudy',3:'Overcast',45:'Fog',48:'Rime fog',51:'Light drizzle',53:'Drizzle',55:'Dense drizzle',61:'Light rain',63:'Rain',65:'Heavy rain',66:'Freezing rain',67:'Freezing rain',71:'Snow fall',73:'Snow',75:'Heavy snow',80:'Rain showers',81:'Rain showers',82:'Violent showers',95:'Thunderstorm',96:'Thunder w/ hail',99:'Thunder w/ hail'};
  return map[code] || 'Weather';
}
function setLoading(on){ if (on) el.summary.textContent = "Loading…"; }

// ===== API =====
async function geocodeCity(q){
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.searchParams.set("name", q);
  url.searchParams.set("count", "1");
  url.searchParams.set("language", "en");
  const res = await fetch(url);
  if (!res.ok) throw new Error("Geocoding failed");
  const data = await res.json();
  const loc = data.results?.[0];
  if (!loc) throw new Error("City not found");
  return { name: `${loc.name}${loc.admin1 ? ", " + loc.admin1 : ""}, ${loc.country_code}`, lat: loc.latitude, lon: loc.longitude, tz: loc.timezone };
}

async function fetchWeather(lat, lon, units){
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", lat);
  url.searchParams.set("longitude", lon);
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("current_weather", "true");
  url.searchParams.set("hourly", "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation_probability");
  url.searchParams.set("daily", "weathercode,temperature_2m_max,temperature_2m_min,precipitation_probability_max");
  if (units === "imperial") { url.searchParams.set("temperature_unit","fahrenheit"); url.searchParams.set("windspeed_unit","mph"); }
  else { url.searchParams.set("temperature_unit","celsius"); url.searchParams.set("windspeed_unit","kmh"); }
  const res = await fetch(url);
  if (!res.ok) throw new Error("Weather fetch failed");
  return res.json();
}

// ===== Renderers =====
function renderCurrent(name, wx, units){
  const cw = wx.current_weather;
  const H = wx.hourly;
  const idx = H.time.findIndex(t => t === cw.time);
  const humidity = idx >= 0 ? H.relative_humidity_2m[idx] : null;

  el.city.textContent = `${emojiFor(cw.weathercode)}  ${name}`;
  el.summary.textContent = nameFor(cw.weathercode);
  el.updated.textContent = `Updated: ${new Date(cw.time).toLocaleString()}`;
  el.temp.textContent = fmtTemp(cw.temperature);
  el.feels.textContent = `Feels: ${fmtTemp(H.apparent_temperature[idx])}`;
  el.wind.textContent = `Wind: ${fmtWind(cw.windspeed, units)}`;
  el.humidity.textContent = `Humidity: ${humidity ?? "—"}%`;
}

function renderHourly(wx){
  const now = Date.now();
  const H = wx.hourly;
  const items = [];
  for (let i = 0; i < H.time.length && items.length < 24; i++){
    const t = new Date(H.time[i]).getTime();
    if (t >= now) items.push({ time: H.time[i], temp: H.temperature_2m[i], pop: H.precipitation_probability?.[i] });
  }
  el.hourly.innerHTML = "";
  for (const h of items){
    const div = document.createElement("div");
    div.className = "hour";
    const tm = new Date(h.time);
    div.innerHTML = `
      <time>${tm.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</time>
      <div style="font-size:20px;font-weight:700">${fmtTemp(h.temp)}</div>
      <div class="muted">POP ${h.pop ?? "—"}%</div>
    `;
    el.hourly.appendChild(div);
  }
}

function renderDaily(wx){
  const D = wx.daily;
  el.days.innerHTML = "";
  for (let i = 0; i < D.time.length; i++){
    const d = { date: new Date(D.time[i]), code: D.weathercode[i], tmax: D.temperature_2m_max[i], tmin: D.temperature_2m_min[i], pop: D.precipitation_probability_max?.[i] };
    const name = d.date.toLocaleDateString([], {weekday:'short'});
    const card = document.createElement("div");
    card.className = "day";
    card.innerHTML = `
      <div class="name">${name}</div>
      <div style="font-size:24px">${emojiFor(d.code)}</div>
      <div class="range">${fmtTemp(d.tmin)} / ${fmtTemp(d.tmax)}</div>
      <div class="muted">POP ${d.pop ?? "—"}%</div>
    `;
    el.days.appendChild(card);
  }
}

// ===== Flows =====
async function search(q){
  if (!q) return;
  try{
    setLoading(true);
    const loc = await geocodeCity(q);
    const wx = await fetchWeather(loc.lat, loc.lon, state.units);
    state.last = { ...loc, units: state.units };
    saveState();
    renderCurrent(loc.name, wx, state.units);
    renderHourly(wx);
    renderDaily(wx);
  }catch(err){
    console.error(err);
    el.city.textContent = "Oops";
    el.summary.textContent = err.message || "Something went wrong";
    el.hourly.innerHTML = "";
    el.days.innerHTML = "";
  }finally{ setLoading(false); }
}

async function byCoords(){
  if (!navigator.geolocation){ alert("Geolocation not supported"); return; }
  navigator.geolocation.getCurrentPosition(async pos => {
    try{
      setLoading(true);
      const { latitude:lat, longitude:lon } = pos.coords;
      const near = await fetch(`https://geocoding-api.open-meteo.com/v1/reverse?latitude=${lat}&longitude=${lon}&language=en&count=1`).then(r=>r.json());
      const name = near?.results?.[0] ? `${near.results[0].name}${near.results[0].admin1? ", "+near.results[0].admin1:""}, ${near.results[0].country_code}` : `Lat ${lat.toFixed(2)}, Lon ${lon.toFixed(2)}`;
      const wx = await fetchWeather(lat, lon, state.units);
      state.last = { name, lat, lon, units: state.units };
      saveState();
      renderCurrent(name, wx, state.units);
      renderHourly(wx);
      renderDaily(wx);
    }catch(err){
      console.error(err);
      el.summary.textContent = err.message || "Geolocation failed";
    }finally{ setLoading(false); }
  }, err => alert(err.message || "Permission denied"));
}

// ===== Events =====
el.searchBtn.addEventListener("click", () => search(el.q.value.trim()));
el.q.addEventListener("keydown", e => { if (e.key === "Enter") search(el.q.value.trim()); });
el.geoBtn.addEventListener("click", byCoords);

el.units.addEventListener("change", async () => {
  state.units = el.units.value; saveState();
  if (state.last){
    const wx = await fetchWeather(state.last.lat, state.last.lon, state.units);
    renderCurrent(state.last.name, wx, state.units);
    renderHourly(wx); renderDaily(wx);
  }
});

el.themeBtn.addEventListener("click", () => {
  const isLight = document.documentElement.getAttribute("data-theme") === "light";
  if (isLight) document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", "light");
  state.theme = isLight ? "dark" : "light";
  saveState();
});

// ===== Init =====
(async function init(){
  if (state.last){
    el.q.value = state.last.name;
    const wx = await fetchWeather(state.last.lat, state.last.lon, state.units);
    renderCurrent(state.last.name, wx, state.units);
    renderHourly(wx); renderDaily(wx);
  } else {
    search("Bangkok");
  }
})();
