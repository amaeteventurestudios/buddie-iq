// Buddie IQ platform demo.
// Everything here is simulated in the browser: sites, plants, readings and care events.
// No customer data, no network calls.

// ------------------------------------------------------------------ random
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ model
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const START = new Date(2026, 11, 1, 7, 0, 0).getTime(); // Mon 1 Dec 2026, 7:00 AM local
const HISTORY_DAYS = 30;
const SAMPLE_EVERY = 6; // hours between stored history points

const SPECIES = [
  { name: 'Snake plant', rate: 0.026, thr: 0.18 },
  { name: 'ZZ plant', rate: 0.03, thr: 0.2 },
  { name: 'Pothos', rate: 0.056, thr: 0.32 },
  { name: 'Peace lily', rate: 0.07, thr: 0.38 },
  { name: 'Fiddle leaf fig', rate: 0.05, thr: 0.33 },
  { name: 'Monstera', rate: 0.05, thr: 0.32 },
  { name: 'Kentia palm', rate: 0.045, thr: 0.3 },
  { name: 'Dracaena', rate: 0.04, thr: 0.27 },
];

const SITES = [
  { id: 'dt', name: 'Downtown office tower', area: 'Financial District', floors: 4, x: 520, y: 120, visitDay: 1, temp: 70 },
  { id: 'tc', name: 'Tech campus, Building 2', area: 'Mission Bay', floors: 3, x: 470, y: 340, visitDay: 2, temp: 71 },
  { id: 'lo', name: 'Law office', area: 'Union Square', floors: 2, x: 360, y: 190, visitDay: 3, temp: 69 },
  { id: 'ho', name: 'Hotel lobby and atrium', area: 'Embarcadero', floors: 1, x: 470, y: 45, visitDay: 4, temp: 72 },
  { id: 'md', name: 'Medical office building', area: 'Hayes Valley', floors: 2, x: 190, y: 270, visitDay: 2, temp: 70 },
  { id: 'cw', name: 'Coworking space', area: 'SoMa', floors: 2, x: 400, y: 260, visitDay: 5, temp: 71 },
];

// floor templates: rooms in a 100 x 60 plan
const TEMPLATES = [
  {
    rooms: [
      { n: 'Lobby', x: 2, y: 2, w: 26, h: 26 }, { n: 'Open office', x: 30, y: 2, w: 44, h: 38, desks: true },
      { n: 'Meeting A', x: 76, y: 2, w: 22, h: 18 }, { n: 'Meeting B', x: 76, y: 22, w: 22, h: 18 },
      { n: 'Kitchen', x: 2, y: 30, w: 26, h: 28 }, { n: 'Corridor', x: 30, y: 42, w: 68, h: 16 },
    ],
  },
  {
    rooms: [
      { n: 'Reception', x: 2, y: 2, w: 30, h: 20 }, { n: 'Workspace', x: 34, y: 2, w: 64, h: 30, desks: true },
      { n: 'Lounge', x: 2, y: 24, w: 30, h: 34 }, { n: 'Board room', x: 34, y: 34, w: 30, h: 24 },
      { n: 'Focus rooms', x: 66, y: 34, w: 32, h: 24 },
    ],
  },
  {
    rooms: [
      { n: 'Atrium', x: 2, y: 2, w: 52, h: 34 }, { n: 'Cafe', x: 56, y: 2, w: 42, h: 20 },
      { n: 'Offices', x: 56, y: 24, w: 42, h: 34, desks: true }, { n: 'Waiting area', x: 2, y: 38, w: 52, h: 20 },
    ],
  },
];

const CONN = ['Cellular', 'Ethernet', 'Wi-Fi'];

function build() {
  const r = rng(20261201);
  const plants = [];
  const floors = [];
  const devices = [];
  let pid = 0;
  for (const s of SITES) {
    for (let f = 1; f <= s.floors; f++) {
      const tpl = TEMPLATES[(s.id.charCodeAt(0) + f) % TEMPLATES.length];
      const fl = { siteId: s.id, n: f, tpl, hubs: [] };
      floors.push(fl);
      const count = 9 + Math.floor(r() * 12);
      const hub = { id: `H-${s.id.toUpperCase()}${f}`, kind: 'Hub', siteId: s.id, floor: f, x: 50, y: 30, conn: CONN[Math.floor(r() * 3)], lastMin: 1 + Math.floor(r() * 9) };
      fl.hubs.push(hub); devices.push(hub);
      if (count > 14) {
        const ext = { id: `E-${s.id.toUpperCase()}${f}`, kind: 'Extender', siteId: s.id, floor: f, x: 86, y: 40, conn: 'Via hub', lastMin: 1 + Math.floor(r() * 9) };
        hub.x = 34; fl.hubs.push(ext); devices.push(ext);
      }
      for (let i = 0; i < count; i++) {
        const room = tpl.rooms[Math.floor(r() * tpl.rooms.length)];
        // place along the room edge, inset
        const side = Math.floor(r() * 4);
        const t = 0.15 + r() * 0.7;
        let x, y;
        if (side === 0) { x = room.x + room.w * (0.45 + t * 0.5); y = room.y + 2.2; }
        else if (side === 1) { x = room.x + room.w - 2.2; y = room.y + 5.5 + (room.h - 8) * ((t - 0.15) / 0.7); }
        else if (side === 2) { x = room.x + room.w * t; y = room.y + room.h - 2.2; }
        else { x = room.x + 2.2; y = room.y + 5.5 + (room.h - 8) * ((t - 0.15) / 0.7); }
        const sp = SPECIES[Math.floor(r() * SPECIES.length)];
        const light = 0.8 + r() * 0.5;
        const pot = 0.75 + r() * 0.45;
        const near = fl.hubs.reduce((b, h) => (Math.hypot(h.x - x, h.y - y) < Math.hypot(b.x - x, b.y - y) ? h : b), fl.hubs[0]);
        plants.push({
          id: `P-${String(++pid).padStart(4, '0')}`, siteId: s.id, floor: f, room: room.n, x, y, sp,
          dry: sp.rate * light / pot, light, pot, m: 0.55 + r() * 0.3, hist: [], hubId: near.id,
          weak: r() < 0.012, tempOff: (r() - 0.5) * 3, lastWater: null, noise: rng(pid * 977),
        });
      }
    }
  }
  return { plants, floors, devices };
}

const state = {
  t: START - HISTORY_DAYS * DAY,
  data: null,
  care: [],
  view: 'portfolio',
  site: 'tc', floor: 1, plant: null,
  reportSite: 'tc',
  playing: false,
};

function siteOf(id) { return SITES.find((s) => s.id === id); }
function plantsAt(siteId, floor) { return state.data.plants.filter((p) => p.siteId === siteId && (floor == null || p.floor === floor)); }
function status(p) {
  if (p.m < p.sp.thr) return 'care';
  if (daysLeft(p) < 1) return 'soon';
  return 'ok';
}
function daysLeft(p) { return Math.max(0, (p.m - p.sp.thr) / p.dry); }

function water(p, t, who) {
  p.m = 0.82 + p.noise() * 0.08;
  p.lastWater = t;
  state.care.push({ t, siteId: p.siteId, plantId: p.id, who });
}

// advance one hour
function stepHour(past) {
  const t = state.t;
  const d = new Date(t);
  const hour = d.getHours();
  const dayFactor = hour >= 8 && hour <= 18 ? 1.25 : 0.8; // drier in the working day
  for (const p of state.data.plants) {
    p.m -= (p.dry / 24) * dayFactor * (0.9 + p.noise() * 0.2);
    if (p.m < 0.04) p.m = 0.04;
  }
  if (past === 'route') {
    // with Buddie IQ: each morning the route waters only what the probes flagged
    if (hour === 10) for (const p of state.data.plants) if (!p.skip && daysLeft(p) < 2) water(p, t, 'Buddie IQ route');
  } else if (past) {
    // before Buddie IQ: a technician visits each site once a week and waters what looks dry
    if (hour === 10) {
      for (const s of SITES) {
        if (d.getDay() === s.visitDay) {
          for (const p of plantsAt(s.id)) if (p.m < p.sp.thr + 0.14) water(p, t, 'Scheduled visit');
        }
      }
    }
  }
  state.t += HOUR;
  if (Math.round((state.t - START) / HOUR) % SAMPLE_EVERY === 0) {
    for (const p of state.data.plants) {
      p.hist.push([state.t, p.m]);
      if (p.hist.length > (HISTORY_DAYS * 24) / SAMPLE_EVERY + 1) p.hist.shift();
    }
  }
}

function init() {
  state.data = build();
  state.care = [];
  state.t = START - HISTORY_DAYS * DAY;
  while (state.t < START - 5 * DAY) stepHour(true);
  while (state.t < START - 3 * DAY) stepHour('route');
  // a few plants at two sites were left off the last routes, so today has work to show
  for (const id of ['tc', 'lo', 'md']) {
    plantsAt(id).filter((p) => p.sp.rate >= 0.045).sort((a, b) => daysLeft(a) - daysLeft(b)).slice(0, id === 'md' ? 2 : 4).forEach((p) => { p.skip = true; });
  }
  while (state.t < START) stepHour('route');
  for (const p of state.data.plants) p.skip = false;
  state.plant = null;
}

// ------------------------------------------------------------------ format
const fmtDate = (t, o) => new Date(t).toLocaleString('en-US', o);
const nowLabel = () => fmtDate(state.t, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const pct = (v) => `${Math.round(v * 100)}%`;
const tempF = (p) => {
  const h = new Date(state.t).getHours();
  return (siteOf(p.siteId).temp + p.tempOff + 2 * Math.sin(((h - 9) / 24) * Math.PI * 2)).toFixed(1);
};
const ago = (t) => {
  if (!t) return 'Not yet';
  const h = Math.round((state.t - t) / HOUR);
  if (h < 1) return 'Just now';
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
};
const pill = (s) => ({ ok: '<span class="pill ok">Healthy</span>', soon: '<span class="pill soon">Water within 24 h</span>', care: '<span class="pill care">Needs water</span>' })[s];
const colorOf = (s) => ({ ok: '#4fe08a', soon: '#7cc4ff', care: '#f2b33d' })[s];

// ------------------------------------------------------------------ route
function route() {
  const stops = [];
  for (const s of SITES) {
    const ps = plantsAt(s.id);
    const care = ps.filter((p) => status(p) === 'care');
    if (!care.length) continue;
    const soon = ps.filter((p) => status(p) === 'soon');
    stops.push({ s, care, soon, all: ps.length });
  }
  // order: rough nearest-neighbour from the depot at the left of the map
  const ordered = [];
  let at = { x: 120, y: 300 };
  const left = [...stops];
  while (left.length) {
    left.sort((a, b) => Math.hypot(a.s.x - at.x, a.s.y - at.y) - Math.hypot(b.s.x - at.x, b.s.y - at.y));
    const n = left.shift(); ordered.push(n); at = n.s;
  }
  return ordered;
}

// ------------------------------------------------------------------ views
const $view = document.getElementById('view');
const titles = { portfolio: 'Portfolio', building: 'Buildings', route: "Today's route", reports: 'Reports', devices: 'Devices' };

function kpi(label, value, cls = '', small = '') {
  return `<div class="kpi ${cls}"><dt>${label}</dt><dd>${value}${small ? `<small>${small}</small>` : ''}</dd></div>`;
}

function viewPortfolio() {
  const ps = state.data.plants;
  const care = ps.filter((p) => status(p) === 'care').length;
  const healthy = ps.filter((p) => status(p) !== 'care').length;
  const stops = route();
  const rows = SITES.map((s) => {
    const sp = plantsAt(s.id);
    const h = sp.filter((p) => status(p) !== 'care').length;
    const c = sp.length - h;
    const next = Math.min(...sp.map(daysLeft));
    const nd = Math.floor(next);
    const nextL = c ? '<span class="pill care">Today</span>' : nd < 1 ? '<span class="pill soon">Tomorrow</span>' : `in ${nd + 1} days`;
    return `<tr class="link" data-site="${s.id}"><td><b>${s.name}</b><br><span class="sub muted">${s.area}</span></td><td class="r hide-s">${s.floors}</td><td class="r">${sp.length}</td>
      <td class="hide-s"><div class="bar-h"><i style="width:${(h / sp.length) * 100}%"></i></div></td><td class="r">${c ? `<b style="color:var(--amber)">${c}</b>` : '0'}</td><td>${nextL}</td></tr>`;
  }).join('');
  return `
  <dl class="kpis">
    ${kpi('Plants monitored', ps.length, '', `across ${SITES.length} sites`)}
    ${kpi('Healthy right now', pct(healthy / ps.length), 'good')}
    ${kpi('Need care today', care, care ? 'warn' : 'good', `of ${ps.length} plants`)}
    ${kpi('Sites to visit today', stops.length, '', `of ${SITES.length}`)}
  </dl>
  <div class="grid-2">
    <section class="card">
      <div class="card-h"><h2>Sites</h2><span class="sub">Click a site to open it</span></div>
      <table class="tbl"><thead><tr><th>Site</th><th class="r hide-s">Floors</th><th class="r">Plants</th><th class="hide-s">Healthy</th><th class="r">Need care</th><th>Next visit</th></tr></thead><tbody>${rows}</tbody></table>
    </section>
    <section class="card">
      <div class="card-h"><h2>Map</h2><span class="sub">Size is plant count, colour is health</span></div>
      ${mapSvg()}
      <div class="card-b legend-row"><span><i style="background:#4fe08a"></i>All healthy</span><span><i style="background:#f2b33d"></i>Plants need care</span></div>
    </section>
  </div>`;
}

function mapSvg() {
  const streets = [];
  for (let x = 40; x < 800; x += 46) streets.push(`<line class="street" x1="${x}" y1="0" x2="${x - 60}" y2="420"/>`);
  for (let y = 30; y < 420; y += 42) streets.push(`<line class="street" x1="0" y1="${y}" x2="800" y2="${y + 18}"/>`);
  const sites = SITES.map((s) => {
    const sp = plantsAt(s.id);
    const c = sp.filter((p) => status(p) === 'care').length;
    const col = c ? '#f2b33d' : '#4fe08a';
    const r = 7 + Math.sqrt(sp.length) * 1.1;
    return `<g class="site" data-site="${s.id}" tabindex="0" role="button" aria-label="${s.name}, ${sp.length} plants, ${c} need care">
      <circle cx="${s.x}" cy="${s.y}" r="${r + 8}" fill="${col}" opacity="0.12"/>
      <circle cx="${s.x}" cy="${s.y}" r="${r}" fill="${col}" opacity="0.9"/>
      <text x="${s.x}" y="${s.y + 5}" text-anchor="middle" style="fill:#04130a;font-size:14px;font-weight:700">${c || ''}</text>
      <text x="${s.x + r + 8}" y="${s.y - 2}" style="fill:#eef2ef;font-size:17px;font-weight:600">${s.name}</text><text x="${s.x + r + 8}" y="${s.y + 17}" style="fill:#98a49e;font-size:15px">${sp.length} plants</text></g>`;
  }).join('');
  return `<svg class="map" viewBox="0 0 800 420" role="img" aria-label="Map of the sites">
    <rect width="800" height="420" fill="#080d0c"/>
    <path class="water" d="M720 0 H800 V420 H700 C690 360 760 330 740 260 C720 200 770 150 735 90 C715 55 735 25 720 0Z"/>
    <path class="park" d="M60 150 h120 v70 h-120z"/>
    ${streets.join('')}
    <line class="street main" x1="0" y1="380" x2="760" y2="40"/>
    <line class="street main" x1="100" y1="0" x2="420" y2="420"/>
    <g><circle cx="120" cy="300" r="6" fill="#eef2ef"/><text x="132" y="305" style="fill:#98a49e;font-size:15px">Your depot</text></g>
    ${sites}
  </svg>`;
}

function floorSvg(siteId, floor) {
  const fl = state.data.floors.find((f) => f.siteId === siteId && f.n === floor);
  const rooms = fl.tpl.rooms.map((rm) => {
    let desks = '';
    if (rm.desks) {
      for (let dx = rm.x + 5; dx < rm.x + rm.w - 8; dx += 9) for (let dy = rm.y + 7; dy < rm.y + rm.h - 6; dy += 8) desks += `<rect class="desk" x="${dx}" y="${dy}" width="6.5" height="3" rx="0.4"/>`;
    }
    return `<rect class="room" x="${rm.x}" y="${rm.y}" width="${rm.w}" height="${rm.h}" rx="0.6"/>${desks}<text class="room-l" x="${rm.x + 1.6}" y="${rm.y + 3.4}">${rm.n}</text>`;
  }).join('');
  const hubs = fl.hubs.map((h) => `<circle class="hub-r" cx="${h.x}" cy="${h.y}" r="${h.kind === 'Hub' ? 30 : 24}"/><rect class="hubm" x="${h.x - 1.1}" y="${h.y - 1.5}" width="2.2" height="3" rx="0.6"><title>${h.kind} ${h.id}</title></rect><rect x="${h.x - 0.6}" y="${h.y + 0.8}" width="1.2" height="0.3" fill="#4fe08a"/>`).join('');
  const ps = plantsAt(siteId, floor).map((p) => {
    const s = status(p);
    const sel = state.plant === p.id ? ' sel' : '';
    return `<g class="p ${s}${sel}" data-plant="${p.id}" tabindex="0" role="button" aria-label="${p.sp.name} in ${p.room}, ${pct(p.m)} moisture">
      ${s === 'care' ? `<circle class="pulse" cx="${p.x}" cy="${p.y}" r="1.4"/>` : ''}
      <circle class="dot" cx="${p.x}" cy="${p.y}" r="1.4" fill="${colorOf(s)}"/>
      <circle class="ring" cx="${p.x}" cy="${p.y}" r="2.3" fill="none"/></g>`;
  }).join('');
  return `<svg class="plan" viewBox="0 0 100 60" role="img" aria-label="Floor plan of floor ${floor}"><rect class="wall" x="1" y="1" width="98" height="58" rx="0.8"/>${rooms}${hubs}${ps}</svg>`;
}

function chartSvg(p) {
  const W = 360, H = 150, pad = { l: 28, r: 8, t: 10, b: 22 };
  const t0 = state.t - HISTORY_DAYS * DAY;
  const X = (t) => pad.l + ((t - t0) / (HISTORY_DAYS * DAY)) * (W - pad.l - pad.r);
  const Y = (v) => pad.t + (1 - v) * (H - pad.t - pad.b);
  const pts = p.hist.filter(([t]) => t >= t0).map(([t, v]) => `${X(t).toFixed(1)},${Y(v).toFixed(1)}`);
  pts.push(`${X(state.t).toFixed(1)},${Y(p.m).toFixed(1)}`);
  const area = `M${pts[0]} L${pts.join(' L')} L${X(state.t).toFixed(1)},${Y(0)} L${pad.l},${Y(0)}Z`;
  const ev = state.care.filter((c) => c.plantId === p.id && c.t >= t0).map((c) => `<rect class="water-ev" x="${X(c.t) - 1}" y="${H - pad.b + 4}" width="2" height="6" rx="1"><title>Watered ${fmtDate(c.t, { month: 'short', day: 'numeric' })}</title></rect>`).join('');
  const grid = [0.25, 0.5, 0.75, 1].map((v) => `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="2" y="${Y(v) + 3}">${Math.round(v * 100)}</text>`).join('');
  const days = [30, 20, 10, 0].map((d) => `<text x="${X(state.t - d * DAY) - (d ? 8 : 18)}" y="${H - 2}">${d ? `${d} d` : 'now'}</text>`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Soil moisture over the last 30 days">
    <defs><linearGradient id="ag" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#4fe08a" stop-opacity="0.28"/><stop offset="1" stop-color="#4fe08a" stop-opacity="0"/></linearGradient></defs>
    ${grid}<rect class="band" x="${pad.l}" y="${Y(0.9)}" width="${W - pad.l - pad.r}" height="${Y(p.sp.thr + 0.1) - Y(0.9)}"/>
    <line class="thr" x1="${pad.l}" x2="${W - pad.r}" y1="${Y(p.sp.thr)}" y2="${Y(p.sp.thr)}"/>
    <path class="area" d="${area}"/><polyline class="line" points="${pts.join(' ')}"/>${ev}${days}</svg>`;
}

function plantPanel(p) {
  if (!p) return `<section class="card"><div class="empty"><b>Pick a plant</b>Click any dot on the floor plan to see its soil over the last 30 days.</div></section>`;
  const s = status(p);
  const dl = daysLeft(p);
  const depth = (k) => Math.min(0.98, Math.max(0.02, p.m + k));
  const dryOn = s === 'care' ? 'Now' : fmtDate(state.t + dl * DAY, { weekday: 'short', month: 'short', day: 'numeric' });
  const hub = state.data.devices.find((d) => d.id === p.hubId);
  return `<section class="card">
    <div class="panel-h"><p class="kind">${p.sp.name} &middot; ${p.room}, floor ${p.floor}</p><h2>${p.id}</h2></div>
    <div class="big-read"><b>${pct(p.m)}</b><span>soil moisture</span>${pill(s)}</div>
    <div class="card-b">${chartSvg(p)}<div class="legend-row" style="margin-top:6px"><span><i style="background:#4fe08a"></i>Moisture</span><span><i style="background:#f2b33d"></i>Water below this line</span><span><i style="background:#7cc4ff;border-radius:2px"></i>Watered</span></div></div>
    <dl class="depths">
      <div class="depth"><dt>Top</dt><dd>${pct(depth(-0.07))}</dd><div class="bar-h"><i style="width:${depth(-0.07) * 100}%"></i></div></div>
      <div class="depth"><dt>Middle</dt><dd>${pct(depth(0))}</dd><div class="bar-h"><i style="width:${depth(0) * 100}%"></i></div></div>
      <div class="depth"><dt>Roots</dt><dd>${pct(depth(0.06))}</dd><div class="bar-h"><i style="width:${depth(0.06) * 100}%"></i></div></div>
    </dl>
    <dl class="facts-l">
      <div><dt>Dry by</dt><dd>${dryOn}</dd></div>
      <div><dt>Soil temperature</dt><dd>${tempF(p)} &deg;F</dd></div>
      <div><dt>Last watered</dt><dd>${ago(p.lastWater)}</dd></div>
      <div><dt>Probe</dt><dd>${p.weak ? '<span class="pill soon">Weak signal</span>' : '<span class="pill ok">Online</span>'}</dd></div>
      <div><dt>Read by</dt><dd>${hub.kind} ${hub.id}</dd></div>
      <div><dt>Battery</dt><dd>None needed</dd></div>
    </dl>
  </section>`;
}

function viewBuilding() {
  const s = siteOf(state.site);
  if (state.floor > s.floors) state.floor = 1;
  const ps = plantsAt(s.id);
  const fps = plantsAt(s.id, state.floor);
  const care = ps.filter((p) => status(p) === 'care').length;
  const opts = SITES.map((x) => `<option value="${x.id}"${x.id === s.id ? ' selected' : ''}>${x.name}</option>`).join('');
  const floors = Array.from({ length: s.floors }, (_, i) => i + 1).map((n) => {
    const c = plantsAt(s.id, n).filter((p) => status(p) === 'care').length;
    return `<button data-floor="${n}" aria-pressed="${n === state.floor}">Floor ${n}${c ? ` <span style="color:var(--amber)">&bull; ${c}</span>` : ''}</button>`;
  }).join('');
  const p = state.data.plants.find((x) => x.id === state.plant && x.siteId === s.id);
  return `
  <div class="route-sum"><select class="sel" id="site-sel" aria-label="Site">${opts}</select><div class="seg" role="group" aria-label="Floor">${floors}</div></div>
  <dl class="kpis">
    ${kpi('Plants in this building', ps.length)}
    ${kpi('On this floor', fps.length)}
    ${kpi('Need care', care, care ? 'warn' : 'good')}
    ${kpi('Average moisture', pct(ps.reduce((a, x) => a + x.m, 0) / ps.length))}
  </dl>
  <div class="grid-plan">
    <section class="card">
      <div class="card-h"><h2>${s.name}</h2><span class="sub">Floor ${state.floor}</span>
        <div class="right legend-row"><span><i style="background:#4fe08a"></i>Healthy</span><span><i style="background:#7cc4ff"></i>Within 24 h</span><span><i style="background:#f2b33d"></i>Needs water</span><span><i style="background:#eef2ef;border-radius:2px"></i>Hub</span></div></div>
      ${floorSvg(s.id, state.floor)}
    </section>
    ${plantPanel(p)}
  </div>`;
}

function viewRoute() {
  const stops = route();
  const plantsTotal = state.data.plants.length;
  const toTouch = stops.reduce((a, x) => a + x.care.length + x.soon.length, 0);
  const visited = new Set(stops.map((x) => x.s.id));
  const skipped = SITES.filter((s) => !visited.has(s.id));
  const list = stops.map((st) => `<li class="stop">
      <div class="stop-h"><div><h3>${st.s.name}</h3><span class="sub">${st.s.area}</span></div>
        <div class="right">${st.care.length} need water${st.soon.length ? `, ${st.soon.length} due tomorrow` : ''}<br>about ${Math.max(10, (st.care.length + st.soon.length) * 4)} min on site</div></div>
      <ul>${[...st.care, ...st.soon].sort((a, b) => a.floor - b.floor).map((p) => `<li><span class="pill ${status(p)}">${pct(p.m)}</span><b>${p.sp.name}</b><span class="where">Floor ${p.floor}, ${p.room}</span><span class="act">${status(p) === 'care' ? 'Water now' : 'Water while here'}</span></li>`).join('')}</ul></li>`).join('');
  return `
  <dl class="kpis">
    ${kpi('Stops today', stops.length, '', `of ${SITES.length} sites`)}
    ${kpi('Plants to touch', toTouch, toTouch ? 'warn' : 'good', `of ${plantsTotal}`)}
    ${kpi('Plants you can skip', plantsTotal - toTouch, 'good')}
    ${kpi('Sites with no visit needed', skipped.length, 'good')}
  </dl>
  <div class="route-sum"><button class="btn leaf" id="complete" ${stops.length ? '' : 'disabled'}>Mark route complete</button><span class="muted">Waters every plant on the route in the simulation and logs it for the client reports.</span></div>
  ${stops.length ? `<ol class="stops">${list}</ol>` : `<section class="card"><div class="empty"><b>No visits needed today</b>Every plant in every building has enough water. Press play to let time pass.</div></section>`}
  ${skipped.length ? `<section class="card skipped"><div class="card-h"><h2>No visit needed</h2><span class="sub">On a fixed weekly schedule, someone would still check these</span></div><div class="card-b">${skipped.map((s) => `<span class="pill ok" style="margin:0 6px 6px 0">${s.name}</span>`).join('')}</div></section>` : ''}`;
}

function viewReports() {
  const s = siteOf(state.reportSite);
  const ps = plantsAt(s.id);
  const t0 = state.t - HISTORY_DAYS * DAY;
  let inRange = 0, samples = 0;
  for (const p of ps) for (const [t, v] of p.hist) if (t >= t0) { samples++; if (v >= p.sp.thr) inRange++; }
  const ev = state.care.filter((c) => c.siteId === s.id && c.t >= t0).sort((a, b) => b.t - a.t);
  const visitDays = new Set(ev.map((c) => new Date(c.t).toDateString())).size;
  const readings = ps.length * 3 * 96 * HISTORY_DAYS;
  const opts = SITES.map((x) => `<option value="${x.id}"${x.id === s.id ? ' selected' : ''}>${x.name}</option>`).join('');
  const rows = ev.slice(0, 14).map((c) => {
    const p = state.data.plants.find((x) => x.id === c.plantId);
    return `<tr><td>${fmtDate(c.t, { month: 'short', day: 'numeric' })}</td><td>${p.sp.name}</td><td>Floor ${p.floor}, ${p.room}</td><td>Watered</td><td>${c.who}</td></tr>`;
  }).join('');
  const worst = [...ps].sort((a, b) => a.m - b.m).slice(0, 3);
  return `<div class="report">
  <div class="rep-head"><select class="sel" id="rep-sel" aria-label="Client site">${opts}</select><button class="btn" id="print">Print or save as PDF</button><span class="muted">Proof of care for the last 30 days</span></div>
  <article class="rep-doc">
    <div class="brand-r"><svg viewBox="0 0 32 32" width="20" height="20" aria-hidden="true"><path d="M16 29V15" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M16 18c-6 0-9-4-9-10 6 0 9 4 9 10z" fill="currentColor"/></svg>Monitored plant care report</div>
    <h2>${s.name}</h2>
    <p class="meta">${s.area} &middot; ${fmtDate(t0, { month: 'short', day: 'numeric' })} to ${fmtDate(state.t, { month: 'short', day: 'numeric', year: 'numeric' })} &middot; ${ps.length} plants on ${s.floors} floor${s.floors > 1 ? 's' : ''}</p>
    <dl class="rep-kpis">
      <div><dt>Time in healthy range</dt><dd>${samples ? pct(inRange / samples) : '--'}</dd></div>
      <div><dt>Plants watered</dt><dd>${ev.length}</dd></div>
      <div><dt>Days with care on site</dt><dd>${visitDays}</dd></div>
      <div><dt>Soil readings taken</dt><dd>${readings.toLocaleString('en-US')}</dd></div>
    </dl>
    <h3>Care log</h3>
    ${rows ? `<table class="tbl"><thead><tr><th>Date</th><th>Plant</th><th>Where</th><th>Action</th><th>Source</th></tr></thead><tbody>${rows}</tbody></table>` : '<p>No care was needed in this period.</p>'}
    <h3>To watch next</h3>
    <table class="tbl"><thead><tr><th>Plant</th><th>Where</th><th>Moisture</th><th>Dry by</th></tr></thead><tbody>${worst.map((p) => `<tr><td>${p.sp.name}</td><td>Floor ${p.floor}, ${p.room}</td><td>${pct(p.m)}</td><td>${status(p) === 'care' ? 'Now' : fmtDate(state.t + daysLeft(p) * DAY, { month: 'short', day: 'numeric' })}</td></tr>`).join('')}</tbody></table>
    <p class="foot-n">Every plant in this building carries a battery-free Buddie IQ probe read by plug-in hubs on each floor. Demo report: all figures are simulated.</p>
  </article></div>`;
}

function viewDevices() {
  const rows = state.data.devices.map((d) => {
    const s = siteOf(d.siteId);
    const heard = state.data.plants.filter((p) => p.hubId === d.id).length;
    return `<tr><td><b>${d.id}</b></td><td>${d.kind}</td><td>${s.name}</td><td class="r">${d.floor}</td><td class="r">${heard}</td><td class="hide-s">${d.conn}</td><td class="hide-s">${d.lastMin} min ago</td><td><span class="pill ok">Online</span></td></tr>`;
  }).join('');
  const probes = state.data.plants.length;
  const weak = state.data.plants.filter((p) => p.weak).length;
  return `<dl class="kpis">
    ${kpi('Probes', probes, '', 'no batteries to change')}
    ${kpi('Hubs and extenders', state.data.devices.length, '', 'all plugged in')}
    ${kpi('Online', pct((probes - weak) / probes), 'good')}
    ${kpi('Battery swaps due', 0, 'good', 'ever')}
  </dl>
  <section class="card"><div class="card-h"><h2>Hubs and extenders</h2><span class="sub">One hub per floor, extenders where the floor is large</span></div>
  <table class="tbl"><thead><tr><th>Device</th><th>Type</th><th>Site</th><th class="r">Floor</th><th class="r">Probes heard</th><th class="hide-s">Connection</th><th class="hide-s">Last check-in</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table></section>`;
}

const VIEWS = { portfolio: viewPortfolio, building: viewBuilding, route: viewRoute, reports: viewReports, devices: viewDevices };

function render() {
  document.getElementById('now').textContent = nowLabel();
  document.getElementById('view-title').textContent = titles[state.view];
  const n = route().reduce((a, x) => a + x.care.length, 0);
  const c = document.getElementById('nav-count');
  c.textContent = n; c.classList.toggle('zero', n === 0);
  for (const a of document.querySelectorAll('.nav a')) {
    if (a.dataset.view === state.view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  $view.innerHTML = VIEWS[state.view]();
}

// ------------------------------------------------------------------ events
function go(view) {
  state.view = VIEWS[view] ? view : 'portfolio';
  render();
}
window.addEventListener('hashchange', () => { go(location.hash.slice(1)); closeNav(); $view.focus({ preventScroll: true }); window.scrollTo(0, 0); });

$view.addEventListener('click', (e) => {
  const site = e.target.closest('[data-site]');
  if (site) { state.site = site.dataset.site; state.floor = 1; state.plant = null; location.hash = 'building'; return; }
  const fb = e.target.closest('[data-floor]');
  if (fb) { state.floor = +fb.dataset.floor; state.plant = null; render(); return; }
  const pl = e.target.closest('[data-plant]');
  if (pl) { state.plant = pl.dataset.plant; render(); return; }
  if (e.target.closest('#complete')) {
    const stops = route();
    let n = 0;
    for (const st of stops) for (const p of [...st.care, ...st.soon]) { water(p, state.t, 'Buddie IQ route'); n++; }
    toast(`Route complete: ${n} plants watered at ${stops.length} site${stops.length === 1 ? '' : 's'}`);
    render();
    return;
  }
  if (e.target.closest('#print')) window.print();
});
$view.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-plant], [data-site]')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
});
$view.addEventListener('change', (e) => {
  if (e.target.id === 'site-sel') { state.site = e.target.value; state.floor = 1; state.plant = null; render(); }
  if (e.target.id === 'rep-sel') { state.reportSite = e.target.value; render(); }
});

let timer = null;
const playBtn = document.getElementById('play');
const playIcon = document.getElementById('play-icon');
function setPlaying(on) {
  state.playing = on;
  playBtn.setAttribute('aria-pressed', String(on));
  playBtn.setAttribute('aria-label', on ? 'Pause time' : 'Play time');
  playIcon.setAttribute('d', on ? 'M7 5h4v14H7zM13 5h4v14h-4z' : 'M8 5v14l11-7z');
  clearInterval(timer);
  if (on) {
    timer = setInterval(() => {
      const hours = +document.getElementById('speed').value;
      for (let i = 0; i < hours; i++) stepHour(false);
      render();
    }, 250);
  }
}
playBtn.addEventListener('click', () => setPlaying(!state.playing));
document.getElementById('reset').addEventListener('click', () => { setPlaying(false); init(); render(); toast('Demo reset to the start'); });

const side = document.getElementById('side');
const navToggle = document.getElementById('nav-toggle');
function closeNav() { side.classList.remove('open'); navToggle.setAttribute('aria-expanded', 'false'); }
navToggle.addEventListener('click', () => { const o = side.classList.toggle('open'); navToggle.setAttribute('aria-expanded', String(o)); });

let toastT = null;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2600);
}

// ------------------------------------------------------------------ start
init();
// open a plant that needs care on the first visit to the building view
const first = state.data.plants.find((p) => p.siteId === state.site && p.floor === 1 && status(p) === 'care') || plantsAt(state.site, 1)[0];
state.plant = first.id;
go(location.hash.slice(1) || 'portfolio');
