/* ==========================================================================
   Ottawa NYE 2026 — Venues Filtering, Card Rendering & Interactive Leaflet Map
   ========================================================================== */
(function () {
  'use strict';

  const venues = window.OTTAWA_NYE_VENUES || [];
  const landmarks = window.OTTAWA_NYE_LANDMARKS || [];

  // DOM Elements
  const gridEl = document.getElementById('venue-grid');
  const workspaceEl = document.getElementById('main-content');
  const searchInput = document.getElementById('search-input');
  const searchClearBtn = document.getElementById('search-clear');
  const filterToggleBtn = document.getElementById('filter-toggle-btn');
  const filtersPanel = document.getElementById('filters-panel');
  const filterCountBadge = document.getElementById('filter-count-badge');
  const resultsCountEl = document.getElementById('results-count');
  const clearFiltersBtn = document.getElementById('clear-filters-btn');
  const sortSelect = document.getElementById('sort-select');

  const filterLocation = document.getElementById('filter-location');
  const filterClosing = document.getElementById('filter-closing');
  const filterCover = document.getElementById('filter-cover');
  const filterWalkin = document.getElementById('filter-walkin');
  const filterPrice = document.getElementById('filter-price');

  const presetChips = Array.from(document.querySelectorAll('.preset-chip'));
  const viewSwitchBtns = Array.from(document.querySelectorAll('.view-switch-btn'));
  const toggleLandmarksBtn = document.getElementById('toggle-landmarks-btn');
  const fitMapBtn = document.getElementById('fit-map-btn');

  // State
  const state = {
    search: '',
    location: 'all',
    closing: 'all',
    cover: 'all',
    walkin: 'all',
    price: 'all',
    preset: 'all',
    sort: 'featured',
    showLandmarks: true,
    activeVenueId: null,
  };

  // Corridor Metadata
  const CORRIDOR_META = {
    lansdowne: { label: 'Lansdowne / Glebe', color: '#1B6B50', badgeClass: 'badge-lansdowne' },
    downtown: { label: 'Downtown / Centretown', color: '#1D4F7A', badgeClass: 'badge-downtown' },
    byward: { label: 'ByWard / Lowertown', color: '#A64128', badgeClass: 'badge-byward' },
  };

  const WALKIN_META = {
    walkin: { label: 'Walk-In Friendly', badgeClass: 'badge-status-walkin' },
    door: { label: 'Door Tix Avail.', badgeClass: 'badge-status-door' },
    limited: { label: 'Limited / Selling Fast', badgeClass: 'badge-status-limited' },
    ticket: { label: 'Ticket / Res. Req.', badgeClass: 'badge-status-ticket' },
    soldout: { label: 'Sold Out Online', badgeClass: 'badge-status-soldout' },
  };

  // Helpers
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderPriceTier(level) {
    const filled = '$'.repeat(level);
    const muted = '$'.repeat(Math.max(0, 4 - level));
    return `<span class="price-tier" title="Priciness: ${filled} of $$$$">${filled}<span class="muted-dollar">${muted}</span></span>`;
  }

  function getGoogleMapsUrl(v) {
    if (v.mapsUrl) return v.mapsUrl;
    const query = encodeURIComponent(`${v.name}, ${v.address}, Ottawa, ON`);
    return `https://www.google.com/maps/search/?api=1&query=${query}`;
  }

  // Filtering logic
  function matchesFilters(v) {
    // 1. Text search
    if (state.search) {
      const q = state.search.toLowerCase();
      const hay = [
        v.name,
        v.address,
        v.category,
        v.description,
        v.eventTitle,
        v.eventDetails,
        v.coverText,
        v.sourceName,
        (v.tags || []).join(' '),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    // 2. Location
    if (state.location !== 'all' && v.corridor !== state.location) return false;

    // 3. Closing time
    if (state.closing !== 'all') {
      const ch = v.closeHour; // 24+ format: 23 = 11 PM, 24 = 12 AM, 25 = 1 AM, 26 = 2 AM, 27 = 3 AM, 29 = 5 AM, null = confirm/late
      if (state.closing === 'late-owl' && !(ch !== null && ch >= 26.5)) return false;
      if (state.closing === '2am-plus' && !(ch !== null && ch >= 26)) return false;
      if (state.closing === '1am' && !(ch !== null && ch >= 25 && ch < 26)) return false;
      if (state.closing === 'early' && !(ch !== null && ch <= 24.5)) return false;
      if (state.closing === 'confirm' && !(ch === null || v.confirmHours)) return false;
    }

    // 4. Cover charge
    if (state.cover !== 'all') {
      const c = v.coverMin; // numeric minimum cover in CAD
      if (state.cover === 'free' && c !== 0) return false;
      if (state.cover === 'under-25' && !(c > 0 && c < 25)) return false;
      if (state.cover === '25-50' && !(c >= 25 && c <= 50)) return false;
      if (state.cover === 'over-50' && !(c > 50)) return false;
    }

    // 5. Walk-in friendliness
    if (state.walkin !== 'all' && v.walkin !== state.walkin) return false;

    // 6. Priciness
    if (state.price !== 'all' && String(v.priciness) !== state.price) return false;

    // 7. Special presets not already expressed via selects
    if (state.preset === 'standout' && !v.standout) return false;
    if (state.preset === 'live' && !(v.tags && (v.tags.includes('live-music') || v.tags.includes('comedy') || v.tags.includes('jazz')))) {
      return false;
    }

    return true;
  }

  function sortVenues(list) {
    const arr = list.slice();
    switch (state.sort) {
      case 'cover-asc':
        arr.sort((a, b) => a.coverMin - b.coverMin || a.name.localeCompare(b.name));
        break;
      case 'close-desc':
        arr.sort((a, b) => (b.closeHour || 25.5) - (a.closeHour || 25.5) || a.name.localeCompare(b.name));
        break;
      case 'price-asc':
        arr.sort((a, b) => a.priciness - b.priciness || a.coverMin - b.coverMin || a.name.localeCompare(b.name));
        break;
      case 'name-asc':
        arr.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case 'featured':
      default:
        arr.sort((a, b) => {
          const sa = a.standout ? 1 : 0;
          const sb = b.standout ? 1 : 0;
          if (sb !== sa) return sb - sa;
          const ea = a.hasEvent ? 1 : 0;
          const eb = b.hasEvent ? 1 : 0;
          if (eb !== ea) return eb - ea;
          return a.idOrder - b.idOrder;
        });
        break;
    }
    return arr;
  }

  function countActiveFilters() {
    let n = 0;
    if (state.location !== 'all') n++;
    if (state.closing !== 'all') n++;
    if (state.cover !== 'all') n++;
    if (state.walkin !== 'all') n++;
    if (state.price !== 'all') n++;
    if (state.preset === 'standout' || state.preset === 'live') n++;
    if (state.search.trim()) n++;
    return n;
  }

  function syncSelectVisuals() {
    const pairs = [
      [filterLocation, state.location],
      [filterClosing, state.closing],
      [filterCover, state.cover],
      [filterWalkin, state.walkin],
      [filterPrice, state.price],
    ];
    pairs.forEach(([el, val]) => {
      el.value = val;
      el.classList.toggle('has-value', val !== 'all');
    });

    const activeCount = countActiveFilters();
    filterCountBadge.textContent = String(activeCount);
    filterCountBadge.classList.toggle('hidden', activeCount === 0);
    clearFiltersBtn.classList.toggle('visible', activeCount > 0);
    searchClearBtn.classList.toggle('visible', state.search.length > 0);
  }

  // Render Cards
  function renderCards(list) {
    resultsCountEl.textContent = `Showing ${list.length} of ${venues.length} venues`;

    if (list.length === 0) {
      gridEl.innerHTML = `
        <div class="empty-state">
          <h3>No venues match those filters</h3>
          <p>Try broadening your cover charge, closing time, or corridor filter.</p>
          <button id="empty-reset-btn" class="btn btn-primary" type="button">Reset all filters</button>
        </div>
      `;
      const btn = document.getElementById('empty-reset-btn');
      if (btn) btn.addEventListener('click', resetAllFilters);
      return;
    }

    const html = list
      .map((v) => {
        const cor = CORRIDOR_META[v.corridor] || CORRIDOR_META.downtown;
        const wk = WALKIN_META[v.walkin] || WALKIN_META.walkin;
        const mapsHref = getGoogleMapsUrl(v);
        const isHighlighted = state.activeVenueId === v.id;

        const sourceHtml = v.sourceUrl
          ? `<a href="${escapeHtml(v.sourceUrl)}" target="_blank" rel="noopener">${escapeHtml(v.sourceName)} ↗</a>`
          : `<span>${escapeHtml(v.sourceName)}</span>`;

        const phoneHtml = v.phone
          ? `<a class="phone-link" href="tel:${escapeHtml(v.phone.replace(/[^0-9+]/g, ''))}">${escapeHtml(v.phone)}</a>`
          : '';

        const eventBlockHtml = v.hasEvent
          ? `
            <div class="event-block">
              <div class="event-block-label">NYE Event · Dec 31</div>
              <div class="event-title">${escapeHtml(v.eventTitle)}</div>
              <p class="event-details">${escapeHtml(v.eventDetails)}</p>
            </div>
          `
          : `
            <div class="event-block walkin-regular">
              <div class="event-block-label">Regular Service · Walk-In Option</div>
              <p class="event-details">${escapeHtml(v.eventDetails)}</p>
            </div>
          `;

        return `
          <article class="venue-card${isHighlighted ? ' highlighted' : ''}" id="card-${escapeHtml(v.id)}" data-venue-id="${escapeHtml(v.id)}">
            <div class="card-top">
              <div class="card-badges">
                <span class="badge ${cor.badgeClass}">${escapeHtml(cor.label)}</span>
                <span class="badge ${wk.badgeClass}">${escapeHtml(wk.label)}</span>
                ${v.standout ? '<span class="badge badge-featured">Spotlight</span>' : ''}
              </div>
              ${renderPriceTier(v.priciness)}
            </div>

            <div class="card-header">
              <h3 class="venue-name">${escapeHtml(v.name)}</h3>
              <div class="venue-address-row">
                <span>${escapeHtml(v.address)}</span>
                <a class="maps-link" href="${escapeHtml(mapsHref)}" target="_blank" rel="noopener" title="Open ${escapeHtml(v.name)} in Google Maps">
                  Google Maps ↗
                </a>
                <button class="pin-btn" type="button" data-focus-id="${escapeHtml(v.id)}" title="Locate on interactive map">
                  Locate on map
                </button>
              </div>
            </div>

            <p class="venue-desc"><strong>${escapeHtml(v.category)}</strong> — ${escapeHtml(v.description)}</p>

            ${eventBlockHtml}

            <div class="card-specs">
              <div class="spec-item">
                <span class="spec-label">Cover / Cost</span>
                <span class="spec-val mono">${escapeHtml(v.coverText)}</span>
              </div>
              <div class="spec-item">
                <span class="spec-label">Hours / Close</span>
                <span class="spec-val mono">${escapeHtml(v.hoursText)}</span>
              </div>
              <div class="spec-item">
                <span class="spec-label">Availability</span>
                <span class="spec-val">${escapeHtml(v.availabilityText)}</span>
              </div>
            </div>

            <div class="card-footer">
              <div class="source-line">
                <span>Source:</span>
                ${sourceHtml}
              </div>
              ${phoneHtml}
            </div>
          </article>
        `;
      })
      .join('');

    gridEl.innerHTML = html;

    // Bind Locate-on-Map buttons
    gridEl.querySelectorAll('[data-focus-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-focus-id');
        focusVenueOnMap(id);
      });
    });
  }

  // ==========================================================================
  // Interactive Leaflet Map
  // ==========================================================================
  let map = null;
  let venueLayer = null;
  let landmarkLayer = null;
  const markerById = new Map();

  function createVenueMarkerIcon(corridor, isActive, isSoldOut) {
    const color = isSoldOut
      ? '#9B2323'
      : (CORRIDOR_META[corridor] || CORRIDOR_META.downtown).color;
    const size = isActive ? 22 : 15;
    const border = isActive ? 3 : 2;
    const ring = isActive
      ? `box-shadow: 0 0 0 4px rgba(217, 164, 65, 0.55), 0 2px 6px rgba(0,0,0,0.35);`
      : `box-shadow: 0 1px 4px rgba(0,0,0,0.35);`;

    return L.divIcon({
      className: 'custom-venue-pin',
      html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${color};border:${border}px solid #FFFFFF;${ring}"></div>`,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
      popupAnchor: [0, -size / 2 - 2],
    });
  }

  function createLandmarkIcon(type) {
    const bg = type === 'transit' ? '#14191F' : '#B07619';
    const label = type === 'transit' ? 'T' : 'P';
    return L.divIcon({
      className: 'custom-landmark-pin',
      html: `<div style="width:22px;height:22px;border-radius:5px;background:${bg};color:#FFFFFF;border:2px solid #FFFFFF;font-family:JetBrains Mono,monospace;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 5px rgba(0,0,0,0.3);">${label}</div>`,
      iconSize: [22, 22],
      iconAnchor: [11, 11],
      popupAnchor: [0, -12],
    });
  }

  function initMap() {
    if (typeof L === 'undefined') {
      const el = document.getElementById('venues-map');
      if (el) {
        el.innerHTML = '<div style="padding:24px;text-align:center;color:#48505C;">Interactive map failed to load Leaflet library. Check network connectivity.</div>';
      }
      return;
    }

    map = L.map('venues-map', {
      center: [45.4175, -75.6935],
      zoom: 13,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    venueLayer = L.layerGroup().addTo(map);
    landmarkLayer = L.layerGroup().addTo(map);

    renderLandmarks();
  }

  function renderLandmarks() {
    if (!map || !landmarkLayer) return;
    landmarkLayer.clearLayers();
    if (!state.showLandmarks) return;

    landmarks.forEach((lm) => {
      const m = L.marker([lm.lat, lm.lng], {
        icon: createLandmarkIcon(lm.type),
        zIndexOffset: 200,
      });
      m.bindPopup(`
        <div class="popup-title">${escapeHtml(lm.name)}</div>
        <div class="popup-meta">${escapeHtml(lm.details)}</div>
        <div class="popup-actions">
          <a class="popup-btn popup-btn-secondary" href="${escapeHtml(lm.mapsUrl)}" target="_blank" rel="noopener">Google Maps ↗</a>
        </div>
      `);
      landmarkLayer.addLayer(m);
    });
  }

  function updateMapMarkers(filteredList, shouldFit) {
    if (!map || !venueLayer) return;
    venueLayer.clearLayers();
    markerById.clear();

    const bounds = [];

    filteredList.forEach((v) => {
      if (typeof v.lat !== 'number' || typeof v.lng !== 'number') return;
      const isActive = state.activeVenueId === v.id;
      const marker = L.marker([v.lat, v.lng], {
        icon: createVenueMarkerIcon(v.corridor, isActive, v.walkin === 'soldout'),
        zIndexOffset: isActive ? 900 : 100,
      });

      const wk = WALKIN_META[v.walkin] || WALKIN_META.walkin;
      const mapsHref = getGoogleMapsUrl(v);
      const popupHtml = `
        <div class="popup-title">${escapeHtml(v.name)}</div>
        <div class="popup-meta">
          <strong>${escapeHtml(v.coverText)}</strong> · ${escapeHtml(v.hoursText)}<br/>
          ${escapeHtml(wk.label)} · ${'$'.repeat(v.priciness)}<br/>
          ${escapeHtml(v.address)}
        </div>
        <div class="popup-actions">
          <button class="popup-btn popup-btn-primary" type="button" onclick="window.__scrollToVenueCard('${escapeHtml(v.id)}')">View Details</button>
          <a class="popup-btn popup-btn-secondary" href="${escapeHtml(mapsHref)}" target="_blank" rel="noopener">Maps ↗</a>
        </div>
      `;

      marker.bindPopup(popupHtml);
      marker.on('click', () => {
        highlightCard(v.id, false);
      });

      venueLayer.addLayer(marker);
      markerById.set(v.id, marker);
      bounds.push([v.lat, v.lng]);
    });

    if (shouldFit && bounds.length > 0) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    }
  }

  function highlightCard(id, scrollIntoView) {
    state.activeVenueId = id;
    document.querySelectorAll('.venue-card.highlighted').forEach((el) => el.classList.remove('highlighted'));
    const card = document.getElementById(`card-${id}`);
    if (card) {
      card.classList.add('highlighted');
      if (scrollIntoView) {
        // Ensure list is visible on mobile
        if (window.innerWidth < 1024 && workspaceEl.getAttribute('data-mobile-view') === 'map') {
          setMobileView('list');
        }
        setTimeout(() => {
          card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 60);
      }
    }
  }

  window.__scrollToVenueCard = function (id) {
    highlightCard(id, true);
  };

  function focusVenueOnMap(id) {
    state.activeVenueId = id;
    highlightCard(id, false);

    // Switch to map view on mobile so user sees the pin immediately
    if (window.innerWidth < 1024) {
      setMobileView('map');
    }

    const marker = markerById.get(id);
    if (map && marker) {
      setTimeout(() => {
        map.invalidateSize();
        const ll = marker.getLatLng();
        map.setView(ll, Math.max(map.getZoom(), 15), { animate: true });
        marker.openPopup();
      }, 80);
    }
  }

  function setMobileView(view) {
    workspaceEl.setAttribute('data-mobile-view', view);
    viewSwitchBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-view') === view);
    });
    if (view === 'map' && map) {
      setTimeout(() => {
        map.invalidateSize();
        const rect = workspaceEl.getBoundingClientRect();
        window.scrollTo({ top: Math.max(0, window.scrollY + rect.top - 66), behavior: 'smooth' });
      }, 60);
    }
  }

  // Main render pipeline
  function render(fitBounds = false) {
    syncSelectVisuals();
    const filtered = sortVenues(venues.filter(matchesFilters));
    renderCards(filtered);
    updateMapMarkers(filtered, fitBounds);
  }

  function resetAllFilters() {
    state.search = '';
    state.location = 'all';
    state.closing = 'all';
    state.cover = 'all';
    state.walkin = 'all';
    state.price = 'all';
    state.preset = 'all';
    searchInput.value = '';
    setActivePresetChip('all');
    render(true);
  }

  function setActivePresetChip(preset) {
    presetChips.forEach((chip) => {
      chip.classList.toggle('active', chip.getAttribute('data-preset') === preset);
    });
  }

  // Event Listeners
  searchInput.addEventListener('input', (e) => {
    state.search = e.target.value;
    render(false);
  });

  searchClearBtn.addEventListener('click', () => {
    state.search = '';
    searchInput.value = '';
    searchInput.focus();
    render(false);
  });

  filterLocation.addEventListener('change', (e) => {
    state.location = e.target.value;
    state.preset = 'custom';
    setActivePresetChip('');
    render(true);
  });

  filterClosing.addEventListener('change', (e) => {
    state.closing = e.target.value;
    state.preset = 'custom';
    setActivePresetChip('');
    render(false);
  });

  filterCover.addEventListener('change', (e) => {
    state.cover = e.target.value;
    state.preset = 'custom';
    setActivePresetChip('');
    render(false);
  });

  filterWalkin.addEventListener('change', (e) => {
    state.walkin = e.target.value;
    state.preset = 'custom';
    setActivePresetChip('');
    render(false);
  });

  filterPrice.addEventListener('change', (e) => {
    state.price = e.target.value;
    state.preset = 'custom';
    setActivePresetChip('');
    render(false);
  });

  sortSelect.addEventListener('change', (e) => {
    state.sort = e.target.value;
    render(false);
  });

  clearFiltersBtn.addEventListener('click', resetAllFilters);

  // Quick Presets
  presetChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const preset = chip.getAttribute('data-preset');
      state.preset = preset;
      // Reset selects first so presets behave predictably
      state.location = 'all';
      state.closing = 'all';
      state.cover = 'all';
      state.walkin = 'all';
      state.price = 'all';

      if (preset === 'free') {
        state.cover = 'free';
      } else if (preset === 'walkin') {
        state.walkin = 'walkin';
      } else if (preset === 'late') {
        state.closing = '2am-plus';
      } else if (preset === 'late-owl') {
        state.closing = 'late-owl';
      }

      setActivePresetChip(preset);
      render(true);
    });
  });

  // Mobile Filter Drawer Toggle
  filterToggleBtn.addEventListener('click', () => {
    const isOpen = filtersPanel.classList.toggle('open');
    filterToggleBtn.setAttribute('aria-expanded', String(isOpen));
  });

  // Mobile List / Map View Switch
  viewSwitchBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      setMobileView(btn.getAttribute('data-view'));
    });
  });

  // Map Toolbar Actions
  toggleLandmarksBtn.addEventListener('click', () => {
    state.showLandmarks = !state.showLandmarks;
    toggleLandmarksBtn.classList.toggle('active', state.showLandmarks);
    renderLandmarks();
  });

  fitMapBtn.addEventListener('click', () => {
    const filtered = venues.filter(matchesFilters);
    updateMapMarkers(filtered, true);
  });

  // Initialize
  initMap();
  render(true);
})();
