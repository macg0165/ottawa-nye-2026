/* ==========================================================================
   Ottawa NYE 2026 — Info Page Interactivity
   - Live Open-Meteo Forecast Refresh (Ottawa 45.4215, -75.6972)
   - Persistent LocalStorage Checklist
   ========================================================================== */
(function () {
  'use strict';

  // 1. Checklist persistence
  const STORAGE_KEY = 'ottawa-nye-2026-checklist-v1';
  const checklistEl = document.getElementById('action-checklist');

  if (checklistEl) {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch (_) {
      saved = {};
    }

    const inputs = checklistEl.querySelectorAll('input[type="checkbox"][data-check-id]');
    inputs.forEach((input) => {
      const id = input.getAttribute('data-check-id');
      const label = input.closest('.checklist-item');
      if (saved[id]) {
        input.checked = true;
        if (label) label.classList.add('checked');
      }
      input.addEventListener('change', () => {
        saved[id] = input.checked;
        if (label) label.classList.toggle('checked', input.checked);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
        } catch (_) {}
      });
    });
  }

  // 2. Live Weather Refresh via Open-Meteo (no API key needed)
  const refreshBtn = document.getElementById('refresh-weather-btn');
  const statusEl = document.getElementById('weather-live-status');
  const updatedLabel = document.getElementById('weather-updated-label');
  const headlineTemp = document.getElementById('weather-headline-temp');
  const headlineCond = document.getElementById('weather-headline-cond');
  const periodsGrid = document.getElementById('weather-periods-grid');

  const WMO_DESC = {
    0: 'Clear skies',
    1: 'Mainly clear',
    2: 'Partly cloudy',
    3: 'Overcast',
    45: 'Foggy',
    48: 'Freezing fog',
    51: 'Light drizzle',
    56: 'Freezing drizzle',
    61: 'Light rain',
    66: 'Freezing rain',
    71: 'Light snow flurries',
    73: 'Moderate snow',
    75: 'Heavy snow',
    77: 'Snow grains',
    85: 'Snow showers',
    86: 'Heavy snow showers',
  };

  function describeWmo(code) {
    return WMO_DESC[code] || 'Winter clouds / flurries';
  }

  async function fetchLiveOttawaForecast() {
    if (!refreshBtn) return;
    refreshBtn.disabled = true;
    statusEl.textContent = 'Fetching live Ottawa forecast from Open-Meteo…';

    try {
      const url =
        'https://api.open-meteo.com/v1/forecast?latitude=45.4215&longitude=-75.6972' +
        '&hourly=temperature_2m,apparent_temperature,precipitation_probability,weather_code,wind_speed_10m' +
        '&daily=temperature_2m_max,temperature_2m_min,weather_code' +
        '&timezone=America%2FToronto&start_date=2026-12-31&end_date=2027-01-01';

      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();

      if (!data.hourly || !data.hourly.time || !data.daily) {
        throw new Error('Unexpected response');
      }

      const maxT = Math.round(data.daily.temperature_2m_max[0]);
      const minT = Math.round(data.daily.temperature_2m_min[0]);
      const dayCode = data.daily.weather_code[0];

      headlineTemp.textContent = `${maxT}° / ${minT}°C`;
      headlineCond.textContent = `Live Dec 31 Outlook · ${describeWmo(dayCode)}`;

      // Pick representative hours: 09:00, 14:00, 20:30 (20:00), and 00:00 Jan 1
      const slots = [
        { label: 'Morning (9 AM)', key: '2026-12-31T09:00', highlight: false },
        { label: 'Afternoon (2 PM)', key: '2026-12-31T14:00', highlight: false },
        { label: 'Evening (8 PM)', key: '2026-12-31T20:00', highlight: false },
        { label: 'Midnight (12 AM)', key: '2027-01-01T00:00', highlight: true },
      ];

      const html = slots
        .map((slot) => {
          const idx = data.hourly.time.indexOf(slot.key);
          if (idx === -1) return '';
          const temp = Math.round(data.hourly.temperature_2m[idx]);
          const feels = Math.round(data.hourly.apparent_temperature[idx]);
          const pop = data.hourly.precipitation_probability[idx];
          const wind = Math.round(data.hourly.wind_speed_10m[idx]);
          const desc = describeWmo(data.hourly.weather_code[idx]);
          return `
            <div class="weather-period${slot.highlight ? ' midnight-highlight' : ''}">
              <span class="wp-label">${slot.label}</span>
              <span class="wp-temp">${temp}°C</span>
              <span class="wp-feels">Feels like ${feels}°C</span>
              <span class="wp-note">${pop != null ? pop + '% POP · ' : ''}${desc} · ${wind} km/h</span>
            </div>
          `;
        })
        .join('');

      if (html) periodsGrid.innerHTML = html;

      const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      updatedLabel.textContent = `Live Open-Meteo · Updated ${nowStr}`;
      statusEl.textContent = 'Live Ottawa model updated successfully.';
    } catch (err) {
      statusEl.textContent = 'Could not reach Open-Meteo — showing verified Dec 29 Environment Canada snapshot.';
    } finally {
      refreshBtn.disabled = false;
    }
  }

  if (refreshBtn) {
    refreshBtn.addEventListener('click', fetchLiveOttawaForecast);
  }
})();
