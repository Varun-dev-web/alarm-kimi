/* ============================================================
   CLOCKWISsrrseE — alarm clock + weather analytics dashboard
   Vanilla JS + Chart.js + Open-Meteo
   ============================================================ */
'use strict';

/* ---------------- State ---------------- */
const state = {
  lat: 13.0878,
  lon: 80.2785,
  locationName: 'Chennai, India',
  unit: localStorage.getItem('cw_unit') || 'C',        // 'C' | 'F'
  hour12: localStorage.getItem('cw_hour12') !== '0',    // true = 12h
  graphBg: localStorage.getItem('cw_graphbg') === '1',
  weather: null,
  chart: null,
  bgChart: null,
  activeDataset: 'temperature',
  activeTimescale: 'hourly',
  alarms: JSON.parse(localStorage.getItem('cw_alarms') || '[]'),
  tasks: JSON.parse(localStorage.getItem('cw_tasks') || '[]'),
  ringingAlarm: null,
  ytPlayer: null,
  audioCtx: null,
  audioNodes: null,
  editingAlarmId: null,
  selectedDays: [],
};

const LS_LOC = 'cw_location';

/* ---------------- DOM refs ---------------- */
const $ = id => document.getElementById(id);
const clockTime=$('clockTime'), clockAmPm=$('clockAmPm'), clockSec=$('clockSec'),
      clockDate=$('clockDate'), clockDay=$('clockDay'), clockLocation=$('clockLocation'),
      headerLocation=$('headerLocation'), headerTemp=$('headerTemp'), headerCondition=$('headerCondition'),
      upcomingAlarms=$('upcomingAlarms'), addAlarmBtn=$('addAlarmBtn'),
      graphTitle=$('graphTitle'), weatherChart=$('weatherChart'),
      wsTemp=$('wsTemp'), wsCond=$('wsCond'), wsFeels=$('wsFeels'),
      wsHumidity=$('wsHumidity'), wsWind=$('wsWind'), wsPressure=$('wsPressure'),
      wsRain=$('wsRain'), wsUV=$('wsUV'), wsCloud=$('wsCloud'),
      taskInput=$('taskInput'), taskAddBtn=$('taskAddBtn'), taskList=$('taskList'),
      notesArea=$('notesArea'),
      locationInput=$('locationInput'), locationSearchBtn=$('locationSearchBtn'),
      locResults=$('locResults'), bbCurrent=$('bbCurrent'),
      geoBtn=$('geoBtn'), unitBtn=$('unitBtn'), hourBtn=$('hourBtn'),
      graphBgBtn=$('graphBgBtn'), settingsBtn=$('settingsBtn'),
      alarmModal=$('alarmModal'), alarmModalTitle=$('alarmModalTitle'),
      alarmTime=$('alarmTime'), alarmName=$('alarmName'), dayPicker=$('dayPicker'),
      alarmSound=$('alarmSound'), alarmYoutube=$('alarmYoutube'),
      alarmCancelBtn=$('alarmCancelBtn'), alarmSaveBtn=$('alarmSaveBtn'),
      alarmsListModal=$('alarmsListModal'), alarmsList=$('alarmsList'), alarmsListClose=$('alarmsListClose'),
      alarmOverlay=$('alarmOverlay'), alarmRingTime=$('alarmRingTime'), alarmRingName=$('alarmRingName'),
      alarmYtWrap=$('alarmYtWrap'), alarmYtPlayer=$('alarmYtPlayer'), ytNote=$('ytNote'),
      snoozeBtn=$('snoozeBtn'), stopBtn=$('stopBtn'), clockPanel=$('clockPanel');

/* ============================================================
   CLOCK
   ============================================================ */
function updateClock(){
  const now = new Date();
  let h = now.getHours();
  const m = now.getMinutes();
  const s = now.getSeconds();
  const isPM = h >= 12;

  if (state.hour12){
    clockAmPm.textContent = isPM ? 'PM' : 'AM';
    clockAmPm.style.display = '';
    h = h % 12 || 12;
  } else {
    clockAmPm.style.display = 'none';
  }
  const timeString = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
  clockTime.textContent = timeString;
  clockTime.dataset.text = timeString;
  clockSec.textContent = `${String(s).padStart(2,'0')} SEC`;

  const days = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  clockDay.textContent = days[now.getDay()];
  clockDate.textContent = `${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()}`;
}

/* ============================================================
   WEATHER — Open-Meteo
   ============================================================ */
const HOURLY = 'temperature_2m,dew_point_2m,relative_humidity_2m,apparent_temperature,precipitation_probability,precipitation,rain,showers,snowfall,weather_code,pressure_msl,cloud_cover,visibility,wind_speed_10m,wind_gusts_10m,uv_index';
const DAILY = 'weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,sunrise,sunset,precipitation_sum,rain_sum,showers_sum,snowfall_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,uv_index_max';
const CURRENT = 'temperature_2m,apparent_temperature,relative_humidity_2m,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m';

function weatherURL(lat, lon){
  return `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&daily=${DAILY}&hourly=${HOURLY}&current=${CURRENT}&timezone=auto&forecast_days=7`;
}

async function fetchWeather(){
  try{
    const res = await fetch(weatherURL(state.lat, state.lon));
    if(!res.ok) throw new Error('Weather fetch failed');
    state.weather = await res.json();
    updateWeatherUI();
    updateWeatherChart();
  }catch(err){
    console.error(err);
    wsCond.textContent = 'Weather unavailable';
  }
}

function convertT(c){ return state.unit === 'F' ? c * 9/5 + 32 : c; }
function tUnit(){ return state.unit === 'F' ? '°F' : '°C'; }
function fmtT(c){ return `${Math.round(convertT(c))}${tUnit()}`; }

function weatherInfo(code){
  const map = {
    0:['Clear sky','☀'],1:['Mainly clear','🌤'],2:['Partly cloudy','⛅'],3:['Overcast','☁'],
    45:['Fog','🌫'],48:['Depositing rime fog','🌫'],
    51:['Light drizzle','🌦'],53:['Drizzle','🌦'],55:['Dense drizzle','🌧'],
    56:['Freezing drizzle','🌧'],57:['Freezing drizzle','🌧'],
    61:['Slight rain','🌧'],63:['Rain','🌧'],65:['Heavy rain','🌧'],
    66:['Freezing rain','🌧'],67:['Freezing rain','🌧'],
    71:['Slight snow','🌨'],73:['Snow','🌨'],75:['Heavy snow','❄'],77:['Snow grains','❄'],
    80:['Slight showers','🌦'],81:['Rain showers','🌧'],82:['Violent showers','⛈'],
    85:['Snow showers','🌨'],86:['Snow showers','❄'],
    95:['Thunderstorm','⛈'],96:['Thunderstorm w/ hail','⛈'],99:['Thunderstorm w/ hail','⛈'],
  };
  return map[code] || ['Unknown','🌡'];
}

function updateWeatherUI(){
  const w = state.weather;
  if(!w) return;
  const c = w.current;
  const [condText, condIcon] = weatherInfo(c.weather_code);

  wsTemp.textContent = fmtT(c.temperature_2m);
  wsCond.textContent = `${condIcon} ${condText}`;
  wsFeels.textContent = `Feels like ${fmtT(c.apparent_temperature)}`;
  wsHumidity.textContent = `${c.relative_humidity_2m}%`;
  wsWind.textContent = `${Math.round(c.wind_speed_10m)} km/h`;
  wsPressure.textContent = `${Math.round(c.pressure_msl)} hPa`;
  wsRain.textContent = `${(c.rain + c.showers).toFixed(1)} mm`;
  wsCloud.textContent = `${c.cloud_cover}%`;

  // UV from today's daily
  const todayUV = w.daily.uv_index_max?.[0];
  wsUV.textContent = todayUV != null ? todayUV.toFixed(1) : '—';

  headerLocation.textContent = state.locationName;
  headerTemp.textContent = fmtT(c.temperature_2m);
  headerTemp.classList.remove('hidden');
  headerCondition.textContent = condText;
  headerCondition.classList.remove('hidden');

  clockLocation.textContent = state.locationName.split(',')[0];
  bbCurrent.innerHTML = `Current: <b>${state.locationName}</b> (${state.lat.toFixed(2)}, ${state.lon.toFixed(2)})`;
}

/* ============================================================
   CHARTS
   ============================================================ */
const DATASETS = {
  temperature: {
    title:'Temperature', unit:()=>tUnit(),
    hourly: [
      {key:'temperature_2m', label:'Temperature', color:'#5eead4'},
      {key:'apparent_temperature', label:'Feels like', color:'#7dd3fc'},
      {key:'dew_point_2m', label:'Dew point', color:'#a78bfa'},
    ],
    daily: [
      {key:'temperature_2m_max', label:'High', color:'#5eead4'},
      {key:'temperature_2m_min', label:'Low', color:'#7dd3fc'},
      {key:'apparent_temperature_max', label:'Feels high', color:'#a78bfa'},
    ],
  },
  precipitation: {
    title:'Precipitation', unit:()=> state.activeTimescale==='hourly' ? '% / mm' : 'mm',
    hourly: [
      {key:'precipitation_probability', label:'Probability %', color:'#7dd3fc', yAxisID:'y1'},
      {key:'precipitation', label:'Precip mm', color:'#5eead4'},
      {key:'rain', label:'Rain mm', color:'#38bdf8'},
      {key:'showers', label:'Showers mm', color:'#818cf8'},
    ],
    daily: [
      {key:'precipitation_probability_max', label:'Probability %', color:'#7dd3fc', yAxisID:'y1'},
      {key:'precipitation_sum', label:'Total mm', color:'#5eead4'},
      {key:'rain_sum', label:'Rain mm', color:'#38bdf8'},
      {key:'showers_sum', label:'Showers mm', color:'#818cf8'},
    ],
  },
  humidity: {
    title:'Humidity', unit:()=>'%',
    hourly: [{key:'relative_humidity_2m', label:'Relative humidity', color:'#5eead4'}],
    daily: [],
  },
  wind: {
    title:'Wind', unit:()=>'km/h',
    hourly: [
      {key:'wind_speed_10m', label:'Wind speed', color:'#5eead4'},
      {key:'wind_gusts_10m', label:'Gusts', color:'#fbbf24'},
    ],
    daily: [
      {key:'wind_speed_10m_max', label:'Max wind', color:'#5eead4'},
      {key:'wind_gusts_10m_max', label:'Max gusts', color:'#fbbf24'},
    ],
  },
  pressure: {
    title:'Pressure', unit:()=>'hPa',
    hourly: [{key:'pressure_msl', label:'Pressure MSL', color:'#a78bfa'}],
    daily: [],
  },
  cloud: {
    title:'Cloud & Visibility', unit:()=> state.activeTimescale==='hourly' ? '% / km' : '%',
    hourly: [
      {key:'cloud_cover', label:'Cloud cover %', color:'#94a3b8', yAxisID:'y'},
      {key:'visibility', label:'Visibility km', color:'#5eead4', yAxisID:'y1', divide:1000},
    ],
    daily: [{key:'cloud_cover', label:'Cloud cover %', color:'#94a3b8'}],
  },
  uv: {
    title:'UV Index', unit:()=>'UV',
    hourly: [{key:'uv_index', label:'UV index', color:'#fbbf24'}],
    daily: [{key:'uv_index_max', label:'Max UV', color:'#fbbf24'}],
  },
};

function chartLabels(){
  const w = state.weather;
  if(!w) return [];
  if(state.activeTimescale === 'hourly'){
    return w.hourly.time.slice(0, 48).map(t => {
      const d = new Date(t);
      return d.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
    });
  }
  return w.daily.time.map(t => new Date(t + 'T12:00').toLocaleDateString([], {weekday:'short', month:'short', day:'numeric'}));
}

function chartValues(key, divide){
  const w = state.weather;
  if(!w) return [];
  let vals;
  if(state.activeTimescale === 'hourly'){
    vals = w.hourly[key]?.slice(0, 48) || [];
  } else {
    vals = w.daily[key] || [];
  }
  if(key.toLowerCase().includes('temperature') || key.includes('dew_point')){
    vals = vals.map(convertT);
  }
  if(divide) vals = vals.map(v => v / divide);
  return vals;
}

function buildChartConfig(){
  const ds = DATASETS[state.activeDataset];
  const sets = ds[state.activeTimescale];
  const labels = chartLabels();
  const hasY1 = sets.some(s => s.yAxisID === 'y1');

  return {
    type:'line',
    data:{
      labels,
      datasets: sets.map(s => ({
        label: s.label,
        data: chartValues(s.key, s.divide),
        borderColor: s.color,
        backgroundColor: s.color + '22',
        borderWidth: 2,
        pointRadius: 0,
        pointHoverRadius: 5,
        pointHoverBackgroundColor: s.color,
        tension: 0.4,
        fill: true,
        yAxisID: s.yAxisID || 'y',
      })),
    },
    options:{
      responsive:true,
      maintainAspectRatio:false,
      interaction:{mode:'index', intersect:false},
      plugins:{
        legend:{
          labels:{color:'#8b95a7', boxWidth:12, boxHeight:12, usePointStyle:true, font:{size:11}}
        },
        tooltip:{
          backgroundColor:'#1a2230',
          borderColor:'rgba(255,255,255,.1)',
          borderWidth:1,
          titleColor:'#e8ecf4',
          bodyColor:'#c4ccd9',
          padding:10,
          cornerRadius:8,
          callbacks:{
            label: ctx => ` ${ctx.dataset.label}: ${ctx.parsed.y.toFixed(1)} ${ds.unit()}`,
          },
        },
      },
      scales:{
        x:{
          grid:{color:'rgba(255,255,255,.04)'},
          ticks:{color:'#8b95a7', maxTicksLimit:8, font:{size:10.5}},
        },
        y:{
          grid:{color:'rgba(255,255,255,.05)'},
          ticks:{color:'#8b95a7', font:{size:10.5}, callback:v=>v},
          title:{display:true, text:ds.unit(), color:'#5eead4', font:{size:10}},
        },
        ...(hasY1 ? {y1:{
          position:'right',
          grid:{drawOnChartArea:false},
          ticks:{color:'#7dd3fc', font:{size:10.5}},
        }} : {}),
      },
    },
  };
}

function updateWeatherChart(){
  if(!state.weather) return;
  const ds = DATASETS[state.activeDataset];
  graphTitle.textContent = ds.title;
  const cfg = buildChartConfig();
  if(state.chart){ state.chart.destroy(); }
  state.chart = new Chart(weatherChart, cfg);
  updateBgChart();
}

function updateBgChart(){
  if(!state.graphBg || !state.weather) return;
  const cfg = buildChartConfig();
  cfg.options.plugins.legend.display = false;
  cfg.options.plugins.tooltip.enabled = false;
  cfg.options.animation = false;
  const c = $('bgChartCanvas');
  if(state.bgChart){ state.bgChart.destroy(); }
  state.bgChart = new Chart(c, cfg);
}

/* ============================================================
   LOCATION
   ============================================================ */
function saveLocation(){
  localStorage.setItem(LS_LOC, JSON.stringify({lat:state.lat, lon:state.lon, name:state.locationName}));
}

async function reverseGeocode(lat, lon){
  try{
    const res = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`);
    const j = await res.json();
    const parts = [j.city || j.locality, j.principalSubdivision || j.countryName].filter(Boolean);
    return parts.join(', ') || `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
  }catch{
    return `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
  }
}

function setLocation(lat, lon, name){
  state.lat = lat; state.lon = lon; state.locationName = name;
  saveLocation();
  fetchWeather();
}

function getUserLocation(){
  if(!navigator.geolocation){
    locationInput.focus();
    return;
  }
  navigator.geolocation.getCurrentPosition(
    async pos => {
      const {latitude, longitude} = pos.coords;
      const name = await reverseGeocode(latitude, longitude);
      setLocation(latitude, longitude, name);
    },
    () => {
      headerLocation.textContent = 'Location denied — search below';
      locationInput.focus();
    },
    {timeout:10000}
  );
}

async function searchLocation(){
  const q = locationInput.value.trim();
  if(!q) return;
  try{
    const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`);
    const j = await res.json();
    locResults.innerHTML = '';
    if(!j.results || !j.results.length){
      locResults.innerHTML = '<div class="loc-result-item"><span class="loc-result-name">No results found</span></div>';
    } else {
      j.results.forEach(r => {
        const el = document.createElement('div');
        el.className = 'loc-result-item';
        const admin = [r.admin1, r.country].filter(Boolean).join(', ');
        el.innerHTML = `<span class="loc-result-name">${r.name}</span><span class="loc-result-admin">${admin}</span>`;
        el.addEventListener('click', () => {
          const name = [r.name, r.country].filter(Boolean).join(', ');
          setLocation(r.latitude, r.longitude, name);
          locResults.classList.add('hidden');
          locationInput.value = '';
        });
        locResults.appendChild(el);
      });
    }
    locResults.classList.remove('hidden');
  }catch(err){
    console.error(err);
  }
}

/* ============================================================
   ALARMS
   ============================================================ */
const DAY_LETTERS = ['Su','Mo','Tu','We','Th','Fr','Sa'];

function saveAlarms(){
  localStorage.setItem('cw_alarms', JSON.stringify(state.alarms));
}

function fmtAlarmTime(h, m){
  if(state.hour12){
    const ap = h >= 12 ? 'PM' : 'AM';
    return `${h % 12 || 12}:${String(m).padStart(2,'0')} ${ap}`;
  }
  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
}

function renderUpcomingAlarms(){
  upcomingAlarms.innerHTML = '';
  const sorted = [...state.alarms].sort((a,b) => (a.h*60+a.m) - (b.h*60+b.m));
  if(!sorted.length){
    upcomingAlarms.innerHTML = '<div class="empty-msg" style="padding:8px">No alarms set</div>';
    return;
  }
  sorted.forEach(a => {
    const el = document.createElement('div');
    el.className = 'ua-item' + (a.enabled ? '' : ' off');
    const days = a.days.length === 7 ? 'Every day' : a.days.length === 0 ? 'Once' :
      a.days.sort((x,y)=>x-y).map(d=>DAY_LETTERS[d]).join(' ');
    el.innerHTML = `
      <span class="ua-time">${fmtAlarmTime(a.h, a.m)}</span>
      <span class="ua-name">${a.name || 'Alarm'}</span>
      <span class="ua-days">${days}</span>
      <button class="ua-toggle ${a.enabled?'on':''}">${a.enabled?'ON':'OFF'}</button>
      <button class="ua-del" title="Delete">✕</button>`;
    el.querySelector('.ua-toggle').addEventListener('click', () => {
      a.enabled = !a.enabled; saveAlarms(); renderUpcomingAlarms(); renderAlarmsList();
    });
    el.querySelector('.ua-del').addEventListener('click', () => {
      state.alarms = state.alarms.filter(x => x.id !== a.id);
      saveAlarms(); renderUpcomingAlarms(); renderAlarmsList();
    });
    upcomingAlarms.appendChild(el);
  });
}

function renderAlarmsList(){
  alarmsList.innerHTML = '';
  if(!state.alarms.length){
    alarmsList.innerHTML = '<div class="empty-msg">No alarms yet — create one with “+ New Alarm”.</div>';
    return;
  }
  [...state.alarms].sort((a,b)=>(a.h*60+a.m)-(b.h*60+b.m)).forEach(a => {
    const row = document.createElement('div');
    row.className = 'alarm-row' + (a.enabled ? '' : ' off');
    const days = a.days.length === 7 ? 'Every day' : a.days.length === 0 ? 'Once (next occurrence)' :
      a.days.sort((x,y)=>x-y).map(d=>DAY_LETTERS[d]).join(' ');
    row.innerHTML = `
      <div class="alarm-row-time">${fmtAlarmTime(a.h,a.m)}</div>
      <div class="alarm-row-info">
        <div class="alarm-row-name">${a.name || 'Alarm'} ${a.youtube ? '📺' : ''}</div>
        <div class="alarm-row-days">${days} · ${a.sound}</div>
      </div>
      <div class="alarm-row-actions">
        <button class="icon-btn edit">Edit</button>
        <button class="icon-btn toggle">${a.enabled?'Disable':'Enable'}</button>
        <button class="icon-btn danger del">Delete</button>
      </div>`;
    row.querySelector('.edit').addEventListener('click', () => openAlarmModal(a.id));
    row.querySelector('.toggle').addEventListener('click', () => {
      a.enabled = !a.enabled; saveAlarms(); renderUpcomingAlarms(); renderAlarmsList();
    });
    row.querySelector('.del').addEventListener('click', () => {
      state.alarms = state.alarms.filter(x => x.id !== a.id);
      saveAlarms(); renderUpcomingAlarms(); renderAlarmsList();
    });
    alarmsList.appendChild(row);
  });
}

function openAlarmModal(editId){
  state.editingAlarmId = editId || null;
  const a = editId ? state.alarms.find(x => x.id === editId) : null;
  alarmModalTitle.textContent = a ? 'Edit Alarm' : 'New Alarm';
  alarmTime.value = a ? `${String(a.h).padStart(2,'0')}:${String(a.m).padStart(2,'0')}` : '';
  alarmName.value = a ? (a.name || '') : '';
  alarmSound.value = a ? a.sound : 'chime';
  alarmYoutube.value = a ? (a.youtube || '') : '';
  state.selectedDays = a ? [...a.days] : [1,2,3,4,5];
  dayPicker.querySelectorAll('.day-btn').forEach(b => {
    b.classList.toggle('active', state.selectedDays.includes(+b.dataset.day));
  });
  alarmModal.classList.remove('hidden');
}

function closeAlarmModal(){ alarmModal.classList.add('hidden'); }

function saveAlarmFromModal(){
  const [h, m] = (alarmTime.value || '07:00').split(':').map(Number);
  const data = {
    id: state.editingAlarmId || Date.now(),
    h, m,
    name: alarmName.value.trim(),
    days: [...state.selectedDays].sort((a,b)=>a-b),
    sound: alarmSound.value,
    youtube: alarmYoutube.value.trim(),
    enabled: true,
  };
  if(state.editingAlarmId){
    const i = state.alarms.findIndex(x => x.id === state.editingAlarmId);
    if(i > -1) state.alarms[i] = {...state.alarms[i], ...data};
  } else {
    state.alarms.push(data);
  }
  saveAlarms();
  renderUpcomingAlarms();
  renderAlarmsList();
  closeAlarmModal();
}

/* ---------------- Alarm ringing ---------------- */
function extractYouTubeId(url){
  if(!url) return null;
  const m = url.match(/(?:youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/);
  return m ? m[1] : null;
}

function startFallbackSound(type){
  stopFallbackSound();
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  state.audioCtx = ctx;
  const gain = ctx.createGain();
  gain.gain.value = 0.001;
  gain.connect(ctx.destination);
  state.audioNodes = {gain};

  const patterns = {
    chime: [[880,0,.4],[660,.5,.4],[880,1.0,.6]],
    beep:  [[1046,0,.25],[1046,.4,.25],[1046,.8,.25],[1046,1.2,.5]],
    pulse: [[523,0,.3],[784,.35,.3],[523,.7,.3],[784,1.05,.3]],
    none:  [],
  };
  const notes = patterns[type] || patterns.chime;
  const oscs = [];
  notes.forEach(([freq, delay, dur]) => {
    const o = ctx.createOscillator();
    o.type = type === 'beep' ? 'square' : 'sine';
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime + delay);
    g.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + delay + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(ctx.currentTime + delay);
    o.stop(ctx.currentTime + delay + dur + 0.1);
    oscs.push(o);
  });
  state.audioNodes.oscs = oscs;
}

function stopFallbackSound(){
  if(state.audioNodes?.oscs){
    state.audioNodes.oscs.forEach(o => { try{ o.stop(); }catch{} });
  }
  if(state.audioCtx){ try{ state.audioCtx.close(); }catch{} }
  state.audioCtx = null;
  state.audioNodes = null;
}

function triggerAlarm(alarm){
  state.ringingAlarm = alarm;
  const now = new Date();
  alarmRingTime.textContent = fmtAlarmTime(now.getHours(), now.getMinutes());
  alarmRingName.textContent = alarm.name || 'Alarm';

  const ytId = extractYouTubeId(alarm.youtube);
  alarmYtWrap.classList.add('hidden');
  ytNote.classList.add('hidden');
  if(ytId){
    alarmYtWrap.classList.remove('hidden');
    alarmYtPlayer.innerHTML =
      `<iframe src="https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0" allow="autoplay; encrypted-media" allowfullscreen></iframe>`;
    // If autoplay is blocked, the iframe shows a play prompt — surface a note after a delay.
    setTimeout(() => {
      if(state.ringingAlarm === alarm) ytNote.classList.remove('hidden');
    }, 1800);
  }

  startFallbackSound(alarm.sound);
  alarmOverlay.classList.remove('hidden');
}

function stopAlarm(){
  stopFallbackSound();
  alarmYtPlayer.innerHTML = '';
  alarmOverlay.classList.add('hidden');
  const a = state.ringingAlarm;
  state.ringingAlarm = null;
  // One-time alarm (no days selected) → disable after ringing
  if(a && a.days.length === 0){
    a.enabled = false;
    saveAlarms(); renderUpcomingAlarms(); renderAlarmsList();
  }
}

function snoozeAlarm(){
  const a = state.ringingAlarm;
  if(!a) return;
  stopAlarm();
  const now = new Date();
  now.setMinutes(now.getMinutes() + 5);
  const snoozed = {...a, id: Date.now(), h: now.getHours(), m: now.getMinutes(),
    days: [], enabled: true, name: (a.name || 'Alarm') + ' (snoozed)'};
  state.alarms.push(snoozed);
  saveAlarms(); renderUpcomingAlarms();
}

function checkAlarms(){
  if(state.ringingAlarm) return;
  const now = new Date();
  const curH = now.getHours(), curM = now.getMinutes(), curDay = now.getDay();
  state.alarms.forEach(a => {
    if(!a.enabled) return;
    if(a.h !== curH || a.m !== curM) return;
    if(a.days.length && !a.days.includes(curDay)) return;
    if(a._lastRing === `${curDay}-${curH}:${curM}`) return;
    a._lastRing = `${curDay}-${curH}:${curM}`;
    triggerAlarm(a);
  });
}

/* ============================================================
   TASKS & NOTES
   ============================================================ */
function saveTasks(){ localStorage.setItem('cw_tasks', JSON.stringify(state.tasks)); }

function renderTasks(){
  taskList.innerHTML = '';
  state.tasks.forEach(t => {
    const li = document.createElement('li');
    li.className = 'task-item' + (t.done ? ' done' : '');
    li.innerHTML = `
      <input type="checkbox" class="task-check" ${t.done?'checked':''}>
      <span class="task-text"></span>
      <button class="task-del" title="Delete">✕</button>`;
    li.querySelector('.task-text').textContent = t.text;
    li.querySelector('.task-check').addEventListener('change', e => {
      t.done = e.target.checked;
      saveTasks(); renderTasks();
    });
    li.querySelector('.task-del').addEventListener('click', () => {
      state.tasks = state.tasks.filter(x => x.id !== t.id);
      saveTasks(); renderTasks();
    });
    taskList.appendChild(li);
  });
}

function addTask(){
  const text = taskInput.value.trim();
  if(!text) return;
  state.tasks.push({id: Date.now(), text, done: false});
  taskInput.value = '';
  saveTasks(); renderTasks();
}

/* ============================================================
   SETTINGS / EVENTS
   ============================================================ */
function applyGraphBgMode(){
  clockPanel.classList.toggle('graph-bg-mode', state.graphBg);
  graphBgBtn.textContent = `Graph BG: ${state.graphBg ? 'ON' : 'OFF'}`;
  if(state.graphBg && !document.getElementById('bgChartCanvas')){
    const c = document.createElement('canvas');
    c.id = 'bgChartCanvas';
    clockPanel.insertBefore(c, clockPanel.firstChild);
  }
  updateBgChart();
}

function bindEvents(){
  // Clock tick
  setInterval(updateClock, 1000);
  setInterval(checkAlarms, 1000);
  updateClock();

  // Graph controls
  document.querySelectorAll('#datasetSeg .seg-btn').forEach(b => {
    b.addEventListener('click', () => {
      document.querySelectorAll('#datasetSeg .seg-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      state.activeDataset = b.dataset.ds;
      // humidity/pressure only have hourly — auto-switch
      if(state.activeTimescale === 'daily' && !DATASETS[state.activeDataset].daily.length){
        state.activeTimescale = 'hourly';
        document.querySelectorAll('#timescaleSeg .seg-btn').forEach(x =>
          x.classList.toggle('active', x.dataset.ts === 'hourly'));
      }
      updateWeatherChart();
    });
  });
  document.querySelectorAll('#timescaleSeg .seg-btn').forEach(b => {
    b.addEventListener('click', () => {
      if(!DATASETS[state.activeDataset][b.dataset.ts].length) return;
      document.querySelectorAll('#timescaleSeg .seg-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      state.activeTimescale = b.dataset.ts;
      updateWeatherChart();
    });
  });

  // Alarms
  addAlarmBtn.addEventListener('click', () => openAlarmModal());
  alarmCancelBtn.addEventListener('click', closeAlarmModal);
  alarmSaveBtn.addEventListener('click', saveAlarmFromModal);
  alarmModal.addEventListener('click', e => { if(e.target === alarmModal) closeAlarmModal(); });
  dayPicker.querySelectorAll('.day-btn').forEach(b => {
    b.addEventListener('click', () => {
      const d = +b.dataset.day;
      if(state.selectedDays.includes(d)){
        state.selectedDays = state.selectedDays.filter(x => x !== d);
        b.classList.remove('active');
      } else {
        state.selectedDays.push(d);
        b.classList.add('active');
      }
    });
  });
  settingsBtn.addEventListener('click', () => { renderAlarmsList(); alarmsListModal.classList.remove('hidden'); });
  alarmsListClose.addEventListener('click', () => alarmsListModal.classList.add('hidden'));
  alarmsListModal.addEventListener('click', e => { if(e.target === alarmsListModal) alarmsListModal.classList.add('hidden'); });

  snoozeBtn.addEventListener('click', snoozeAlarm);
  stopBtn.addEventListener('click', stopAlarm);

  // Tasks
  taskAddBtn.addEventListener('click', addTask);
  taskInput.addEventListener('keydown', e => { if(e.key === 'Enter') addTask(); });
  notesArea.addEventListener('input', () => localStorage.setItem('cw_notes', notesArea.value));

  // Location
  locationSearchBtn.addEventListener('click', searchLocation);
  locationInput.addEventListener('keydown', e => { if(e.key === 'Enter') searchLocation(); });
  document.addEventListener('click', e => {
    if(!locResults.contains(e.target) && e.target !== locationInput && e.target !== locationSearchBtn){
      locResults.classList.add('hidden');
    }
  });
  geoBtn.addEventListener('click', getUserLocation);

  // Unit / hour / graph-bg toggles
  unitBtn.textContent = state.unit === 'F' ? '°F' : '°C';
  unitBtn.addEventListener('click', () => {
    state.unit = state.unit === 'C' ? 'F' : 'C';
    localStorage.setItem('cw_unit', state.unit);
    unitBtn.textContent = state.unit === 'F' ? '°F' : '°C';
    updateWeatherUI(); updateWeatherChart();
  });
  hourBtn.textContent = state.hour12 ? '12h' : '24h';
  hourBtn.addEventListener('click', () => {
    state.hour12 = !state.hour12;
    localStorage.setItem('cw_hour12', state.hour12 ? '1' : '0');
    hourBtn.textContent = state.hour12 ? '12h' : '24h';
    updateClock(); renderUpcomingAlarms(); renderAlarmsList();
  });
  graphBgBtn.addEventListener('click', () => {
    state.graphBg = !state.graphBg;
    localStorage.setItem('cw_graphbg', state.graphBg ? '1' : '0');
    applyGraphBgMode();
  });
}

/* ============================================================
   INIT
   ============================================================ */
function init(){
  bindEvents();
  renderTasks();
  renderUpcomingAlarms();
  notesArea.value = localStorage.getItem('cw_notes') || '';
  applyGraphBgMode();

  const saved = JSON.parse(localStorage.getItem(LS_LOC) || 'null');
  if(saved){
    setLocation(saved.lat, saved.lon, saved.name);
  } else {
    getUserLocation();
    fetchWeather(); // default while locating
  }
}

document.addEventListener('DOMContentLoaded', init);
