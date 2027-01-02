/* MaMind v1.0.5 — Sholat 5 Waktu Opsi A + Kota Lengkap Pulau Jawa Per Provinsi */
const MM_PROVINCES = [
  {
    name: 'Jawa Timur',
    cities: [
      { name: 'Madiun', lat: -7.6298, lon: 111.5239, tz: 7 },
      { name: 'Surabaya', lat: -7.2575, lon: 112.7521, tz: 7 },
      { name: 'Malang', lat: -7.9666, lon: 112.6326, tz: 7 },
      { name: 'Batu', lat: -7.8700, lon: 112.5250, tz: 7 },
      { name: 'Kediri', lat: -7.8169, lon: 112.0114, tz: 7 },
      { name: 'Blitar', lat: -8.0955, lon: 112.1609, tz: 7 },
      { name: 'Ponorogo', lat: -7.8686, lon: 111.4620, tz: 7 },
      { name: 'Ngawi', lat: -7.4038, lon: 111.4461, tz: 7 },
      { name: 'Magetan', lat: -7.6494, lon: 111.3396, tz: 7 },
      { name: 'Pacitan', lat: -8.1948, lon: 111.1045, tz: 7 },
      { name: 'Tulungagung', lat: -8.0657, lon: 111.9025, tz: 7 },
      { name: 'Trenggalek', lat: -8.0500, lon: 111.7167, tz: 7 },
      { name: 'Nganjuk', lat: -7.6051, lon: 111.9035, tz: 7 },
      { name: 'Jombang', lat: -7.5460, lon: 112.2331, tz: 7 },
      { name: 'Mojokerto', lat: -7.4722, lon: 112.4336, tz: 7 },
      { name: 'Sidoarjo', lat: -7.4478, lon: 112.7183, tz: 7 },
      { name: 'Gresik', lat: -7.1567, lon: 112.6555, tz: 7 },
      { name: 'Lamongan', lat: -7.1167, lon: 112.4167, tz: 7 },
      { name: 'Bojonegoro', lat: -7.1502, lon: 111.8817, tz: 7 },
      { name: 'Tuban', lat: -6.8976, lon: 112.0649, tz: 7 },
      { name: 'Pasuruan', lat: -7.6453, lon: 112.9075, tz: 7 },
      { name: 'Probolinggo', lat: -7.7543, lon: 113.2159, tz: 7 },
      { name: 'Lumajang', lat: -8.1335, lon: 113.2248, tz: 7 },
      { name: 'Jember', lat: -8.1724, lon: 113.7007, tz: 7 },
      { name: 'Bondowoso', lat: -7.9135, lon: 113.8214, tz: 7 },
      { name: 'Situbondo', lat: -7.7062, lon: 114.0098, tz: 7 },
      { name: 'Banyuwangi', lat: -8.2192, lon: 114.3691, tz: 7 },
      { name: 'Bangkalan', lat: -7.0455, lon: 112.7351, tz: 7 },
      { name: 'Pamekasan', lat: -7.1604, lon: 113.4824, tz: 7 },
      { name: 'Sumenep', lat: -7.0083, lon: 113.8597, tz: 7 }
    ]
  },
  {
    name: 'Jawa Tengah',
    cities: [
      { name: 'Semarang', lat: -6.9667, lon: 110.4167, tz: 7 },
      { name: 'Solo', lat: -7.5755, lon: 110.8243, tz: 7 },
      { name: 'Salatiga', lat: -7.3305, lon: 110.5084, tz: 7 },
      { name: 'Magelang', lat: -7.4797, lon: 110.2177, tz: 7 },
      { name: 'Purwokerto', lat: -7.4243, lon: 109.2396, tz: 7 },
      { name: 'Tegal', lat: -6.8694, lon: 109.1402, tz: 7 },
      { name: 'Pekalongan', lat: -6.8898, lon: 109.6746, tz: 7 },
      { name: 'Cilacap', lat: -7.7279, lon: 109.0059, tz: 7 },
      { name: 'Klaten', lat: -7.7058, lon: 110.6064, tz: 7 },
      { name: 'Boyolali', lat: -7.5320, lon: 110.5956, tz: 7 },
      { name: 'Sukoharjo', lat: -7.6816, lon: 110.8369, tz: 7 },
      { name: 'Karanganyar', lat: -7.5955, lon: 110.9508, tz: 7 },
      { name: 'Sragen', lat: -7.4263, lon: 111.0222, tz: 7 },
      { name: 'Wonogiri', lat: -7.8144, lon: 110.9247, tz: 7 },
      { name: 'Kudus', lat: -6.8048, lon: 110.8405, tz: 7 },
      { name: 'Pati', lat: -6.7559, lon: 111.0380, tz: 7 },
      { name: 'Jepara', lat: -6.5888, lon: 110.6684, tz: 7 },
      { name: 'Demak', lat: -6.8948, lon: 110.6385, tz: 7 },
      { name: 'Purwodadi', lat: -7.0868, lon: 110.9158, tz: 7 },
      { name: 'Rembang', lat: -6.7086, lon: 111.3416, tz: 7 },
      { name: 'Blora', lat: -6.9698, lon: 111.4184, tz: 7 },
      { name: 'Kebumen', lat: -7.6695, lon: 109.6522, tz: 7 },
      { name: 'Purworejo', lat: -7.7130, lon: 110.0083, tz: 7 },
      { name: 'Wonosobo', lat: -7.3632, lon: 109.9002, tz: 7 },
      { name: 'Temanggung', lat: -7.3161, lon: 110.1753, tz: 7 },
      { name: 'Kendal', lat: -6.9255, lon: 110.2036, tz: 7 },
      { name: 'Brebes', lat: -6.8731, lon: 109.0422, tz: 7 },
      { name: 'Pemalang', lat: -6.8906, lon: 109.3808, tz: 7 },
      { name: 'Batang', lat: -6.9080, lon: 109.7294, tz: 7 },
      { name: 'Purbalingga', lat: -7.3908, lon: 109.3636, tz: 7 },
      { name: 'Banjarnegara', lat: -7.3976, lon: 109.6968, tz: 7 }
    ]
  },
  {
    name: 'DI Yogyakarta',
    cities: [
      { name: 'Yogyakarta', lat: -7.7956, lon: 110.3695, tz: 7 },
      { name: 'Sleman', lat: -7.7160, lon: 110.3550, tz: 7 },
      { name: 'Bantul', lat: -7.8897, lon: 110.3289, tz: 7 },
      { name: 'Kulon Progo', lat: -7.8569, lon: 110.1604, tz: 7 },
      { name: 'Gunungkidul', lat: -7.9669, lon: 110.6025, tz: 7 }
    ]
  },
  {
    name: 'Jawa Barat',
    cities: [
      { name: 'Bandung', lat: -6.9175, lon: 107.6191, tz: 7 },
      { name: 'Cimahi', lat: -6.8722, lon: 107.5425, tz: 7 },
      { name: 'Bogor', lat: -6.5971, lon: 106.8060, tz: 7 },
      { name: 'Depok', lat: -6.4025, lon: 106.7942, tz: 7 },
      { name: 'Bekasi', lat: -6.2383, lon: 106.9756, tz: 7 },
      { name: 'Cirebon', lat: -6.7063, lon: 108.5570, tz: 7 },
      { name: 'Tasikmalaya', lat: -7.3274, lon: 108.2207, tz: 7 },
      { name: 'Garut', lat: -7.2278, lon: 107.9087, tz: 7 },
      { name: 'Sukabumi', lat: -6.9277, lon: 106.9300, tz: 7 },
      { name: 'Karawang', lat: -6.3227, lon: 107.3376, tz: 7 },
      { name: 'Purwakarta', lat: -6.5569, lon: 107.4433, tz: 7 },
      { name: 'Subang', lat: -6.5715, lon: 107.7587, tz: 7 },
      { name: 'Sumedang', lat: -6.8586, lon: 107.9197, tz: 7 },
      { name: 'Cianjur', lat: -6.8168, lon: 107.1425, tz: 7 },
      { name: 'Indramayu', lat: -6.3275, lon: 108.3249, tz: 7 },
      { name: 'Majalengka', lat: -6.8364, lon: 108.2278, tz: 7 },
      { name: 'Kuningan', lat: -6.9759, lon: 108.4831, tz: 7 },
      { name: 'Ciamis', lat: -7.3258, lon: 108.3536, tz: 7 },
      { name: 'Banjar', lat: -7.3746, lon: 108.5413, tz: 7 },
      { name: 'Pangandaran', lat: -7.6848, lon: 108.6500, tz: 7 }
    ]
  },
  {
    name: 'DKI Jakarta',
    cities: [
      { name: 'Jakarta', lat: -6.2088, lon: 106.8456, tz: 7 },
      { name: 'Jakarta Pusat', lat: -6.1862, lon: 106.8341, tz: 7 },
      { name: 'Jakarta Selatan', lat: -6.2615, lon: 106.8106, tz: 7 },
      { name: 'Jakarta Barat', lat: -6.1683, lon: 106.7588, tz: 7 },
      { name: 'Jakarta Timur', lat: -6.2250, lon: 106.9004, tz: 7 },
      { name: 'Jakarta Utara', lat: -6.1384, lon: 106.8639, tz: 7 }
    ]
  },
  {
    name: 'Banten',
    cities: [
      { name: 'Tangerang', lat: -6.1783, lon: 106.6319, tz: 7 },
      { name: 'Tangerang Selatan', lat: -6.2886, lon: 106.7179, tz: 7 },
      { name: 'Serang', lat: -6.1104, lon: 106.1640, tz: 7 },
      { name: 'Cilegon', lat: -6.0025, lon: 106.0111, tz: 7 },
      { name: 'Pandeglang', lat: -6.3084, lon: 106.1067, tz: 7 },
      { name: 'Rangkasbitung', lat: -6.3596, lon: 106.2496, tz: 7 }
    ]
  },
  {
    name: 'Sumatera',
    cities: [
      { name: 'Medan', lat: 3.5952, lon: 98.6722, tz: 7 },
      { name: 'Banda Aceh', lat: 5.5483, lon: 95.3238, tz: 7 },
      { name: 'Padang', lat: -0.9471, lon: 100.4172, tz: 7 },
      { name: 'Pekanbaru', lat: 0.5071, lon: 101.4478, tz: 7 },
      { name: 'Batam', lat: 1.0456, lon: 104.0305, tz: 7 },
      { name: 'Jambi', lat: -1.6101, lon: 103.6131, tz: 7 },
      { name: 'Palembang', lat: -2.9761, lon: 104.7754, tz: 7 },
      { name: 'Bengkulu', lat: -3.7928, lon: 102.2608, tz: 7 },
      { name: 'Bandar Lampung', lat: -5.4292, lon: 105.2610, tz: 7 }
    ]
  },
  {
    name: 'Kalimantan',
    cities: [
      { name: 'Pontianak', lat: -0.0263, lon: 109.3425, tz: 7 },
      { name: 'Palangkaraya', lat: -2.2136, lon: 113.9108, tz: 7 },
      { name: 'Banjarmasin', lat: -3.3194, lon: 114.5908, tz: 8 },
      { name: 'Balikpapan', lat: -1.2379, lon: 116.8529, tz: 8 },
      { name: 'Samarinda', lat: -0.5022, lon: 117.1536, tz: 8 },
      { name: 'Tarakan', lat: 3.3274, lon: 117.5785, tz: 8 }
    ]
  },
  {
    name: 'Sulawesi',
    cities: [
      { name: 'Makassar', lat: -5.1477, lon: 119.4327, tz: 8 },
      { name: 'Manado', lat: 1.4748, lon: 124.8421, tz: 8 },
      { name: 'Palu', lat: -0.8917, lon: 119.8707, tz: 8 },
      { name: 'Kendari', lat: -3.9985, lon: 122.5129, tz: 8 },
      { name: 'Gorontalo', lat: 0.5435, lon: 123.0568, tz: 8 }
    ]
  },
  {
    name: 'Bali & Nusa Tenggara',
    cities: [
      { name: 'Denpasar', lat: -8.6705, lon: 115.2126, tz: 8 },
      { name: 'Mataram', lat: -8.5833, lon: 116.1167, tz: 8 },
      { name: 'Kupang', lat: -10.1772, lon: 123.6070, tz: 8 }
    ]
  },
  {
    name: 'Maluku & Papua',
    cities: [
      { name: 'Ambon', lat: -3.6954, lon: 128.1814, tz: 9 },
      { name: 'Ternate', lat: 0.7893, lon: 127.3872, tz: 9 },
      { name: 'Jayapura', lat: -2.5916, lon: 140.6690, tz: 9 },
      { name: 'Sorong', lat: -0.8762, lon: 131.2558, tz: 9 }
    ]
  }
];

const MM_CITIES = MM_PROVINCES.flatMap(p => p.cities.map(c => ({ ...c, province: p.name })));

function mmCleanCityName(name) {
  return String(name || 'Bandung').replace(/\s*\(GPS\)\s*$/i, '').trim() || 'Bandung';
}

function mmSyncNativeSchedules() {
  try {
    if (!window.MaMindNative || typeof window.MaMindNative.syncExtraSchedules !== 'function') return;
    const sc = typeof mmSholatCfg === 'function' ? mmSholatCfg() : {};
    const payload = {
      alarms: typeof mmLoadAlarms === 'function' ? mmLoadAlarms() : [],
      sholat: { ...sc, city: mmCleanCityName(sc.city) },
      tones: typeof mmTonePrefs === 'function' ? mmTonePrefs() : {},
      userName: typeof shownName === 'function' ? shownName() : '',
      themeColor: typeof readAccent === 'function' ? readAccent() : '#246348',
      vibrateStrength: typeof mmVibrateStrength === 'function' ? mmVibrateStrength() : 'medium'
    };
    window.MaMindNative.syncExtraSchedules(JSON.stringify(payload));
  } catch {}
}

function mmSholatCfg() {
  const def = { enabled: true, city: 'Bandung', lat: -6.9175, lon: 107.6191, tz: 7, preMinutes: 5, adzanSound: true };
  const merged = { ...def, ...(fetchLocal('mm_sholat_cfg', {}) || {}) };
  merged.city = mmCleanCityName(merged.city);
  return merged;
}
function mmSaveSholatCfg(next) {
  const merged = { ...mmSholatCfg(), ...next };
  merged.city = mmCleanCityName(merged.city);
  writeLocal('mm_sholat_cfg', merged);
  mmSyncNativeSchedules();
}

// Astronomical prayer time calculation — Kemenag RI standard (Fajr 20°, Isha 18°, +2 min ihtiyati)
function mmComputeSholat(dateObj, lat, lon, tz) {
  const d2r = Math.PI / 180, r2d = 180 / Math.PI;
  const sin = x => Math.sin(x * d2r), cos = x => Math.cos(x * d2r), tan = x => Math.tan(x * d2r);
  const asin = x => Math.asin(Math.max(-1, Math.min(1, x))) * r2d;
  const acos = x => Math.acos(Math.max(-1, Math.min(1, x))) * r2d;
  const atan2 = (y, x) => Math.atan2(y, x) * r2d;
  const acot = x => Math.atan(1 / x) * r2d;

  const y = dateObj.getFullYear(), m = dateObj.getMonth() + 1, dayNum = dateObj.getDate();
  const jd = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m <= 2 ? m + 13 : m + 1)) + dayNum - 1524.5 - (m <= 2 ? 365 : 0);
  const D = jd - 2451545.0;
  const g = (357.529 + 0.98560028 * D) % 360;
  const q = (280.459 + 0.98564736 * D) % 360;
  const L = (q + 1.915 * sin(g) + 0.020 * sin(2 * g)) % 360;
  const e = 23.439 - 0.00000036 * D;
  const ra = atan2(cos(e) * sin(L), cos(L)) / 15;
  const decl = asin(sin(e) * sin(L));
  const eqt = q / 15 - ((ra % 24) + 24) % 24;
  const fixedEqt = eqt > 12 ? eqt - 24 : eqt < -12 ? eqt + 24 : eqt;
  const noon = 12 + tz - lon / 15 - fixedEqt;

  function hourAngle(angle) {
    const val = (-sin(angle) - sin(lat) * sin(decl)) / (cos(lat) * cos(decl));
    return acos(val) / 15;
  }
  const asrAngle = -acot(1 + tan(Math.abs(lat - decl)));

  const raw = {
    Subuh: noon - hourAngle(20) + 2 / 60,
    Dzuhur: noon + 2 / 60,
    Ashar: noon + hourAngle(asrAngle) + 2 / 60,
    Maghrib: noon + hourAngle(0.833) + 2 / 60,
    Isya: noon + hourAngle(18) + 2 / 60
  };
  const fmtHM = hrs => {
    const total = Math.round((((hrs % 24) + 24) % 24) * 60);
    const hh = String(Math.floor(total / 60) % 24).padStart(2, '0');
    const mm = String(total % 60).padStart(2, '0');
    return hh + ':' + mm;
  };
  const out = {};
  for (const [k, v] of Object.entries(raw)) out[k] = fmtHM(v);
  return out;
}

function mmTodaySholatTimes() {
  const sc = mmSholatCfg();
  return mmComputeSholat(new Date(), sc.lat, sc.lon, sc.tz);
}

function mmNextSholat(times) {
  const now = new Date();
  const cur = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  const order = ['Subuh', 'Dzuhur', 'Ashar', 'Maghrib', 'Isya'];
  for (const name of order) {
    if (times[name] > cur) return { name, time: times[name] };
  }
  return { name: 'Subuh', time: times.Subuh, tomorrow: true };
}

/* Opsi A — Super Clean 1-Row Header (Sholat 5 Waktu + clickable Location Pill) */
function sholatCard() {
  const sc = mmSholatCfg();
  if (!sc.enabled) return '';
  const times = mmTodaySholatTimes();
  const next = mmNextSholat(times);
  const order = ['Subuh', 'Dzuhur', 'Ashar', 'Maghrib', 'Isya'];
  const pinSvg = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-8 12-8 12s-8-7-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';
  const cells = order.map(name => {
    const t = times[name];
    const isNext = next.name === name;
    return '<div class="mm-sholat-cell is-static' + (isNext ? ' is-next' : '') + '">' +
      '<span>' + name + '</span><b>' + t.replace(':', '.') + '</b></div>';
  }).join('');
  return '<section class="card">' +
    '<div class="sectionhead" style="margin-bottom:12px">' +
      '<h2>Sholat 5 Waktu</h2>' +
      btn(pinSvg + '<span>' + safe(sc.city) + '</span>', 'mmSholatSettings', 'mm-sholat-loc-btn') +
    '</div>' +
    '<div class="mm-sholat-grid">' + cells + '</div>' +
  '</section>';
}

function openSholatSettings() {
  const sc = mmSholatCfg();
  const match = MM_CITIES.find(c => c.name === sc.city);
  const provLabel = match ? match.province : 'Lokasi aktif';
  openSheet(
    managerHeading('Sholat 5 Waktu', 'settings') +
    '<form id="mmSholatForm" class="stack">' +
      toggle('mmSholatOn', 'Aktifkan pengingat Sholat', sc.enabled) +
      '<div class="mm-loc-box">' +
        '<div><small class="hint">' + safe(provLabel) + '</small><strong>' + safe(sc.city) + '</strong></div>' +
        '<div class="mm-head-actions">' +
          btn('Ganti kota', 'mmOpenCityProvinces', 'mm-pill-btn active') +
          btn('GPS', 'mmSholatGPS', 'mm-pill-btn') +
        '</div>' +
      '</div>' +
      select('mmSholatPre', 'Notifikasi pra-adzan', { '0': 'Nonaktif', '5': '5 menit sebelum', '10': '10 menit sebelum', '15': '15 menit sebelum' }, String(sc.preMinutes)) +
      toggle('mmSholatAdzan', 'Putar suara adzan', sc.adzanSound) +
      submit('Simpan') +
    '</form>'
  );
  $('mmSholatForm').onsubmit = e => {
    e.preventDefault();
    mmSaveSholatCfg({
      enabled: $('mmSholatOn').checked,
      preMinutes: Number(val('mmSholatPre')),
      adzanSound: $('mmSholatAdzan').checked
    });
    closeSheet();
    render();
    notify('Pengaturan Sholat disimpan.');
  };
}

function mmOpenCityProvinces() {
  const sc = mmSholatCfg();
  const curProv = MM_CITIES.find(c => c.name === sc.city)?.province || '';
  const rows = MM_PROVINCES.map(p =>
    '<button type="button" class="mm-prov-row' + (p.name === curProv ? ' is-active' : '') + '" data-act="mmPickProvince" data-val="' + safe(p.name) + '">' +
      '<span class="grow"><strong>' + safe(p.name) + '</strong><small>' + p.cities.length + ' kota/kab</small></span>' +
      ic('ChevronRight') +
    '</button>'
  ).join('');
  openSheet(
    managerHeading('Pilih Provinsi', 'mmSholatSettings') +
    btn('Deteksi lokasi GPS', 'mmSholatGPS', 'secondary') +
    '<div class="mm-prov-list">' + rows + '</div>'
  );
}

function mmOpenProvinceCities(provName) {
  const prov = MM_PROVINCES.find(p => p.name === provName);
  if (!prov) return mmOpenCityProvinces();
  const sc = mmSholatCfg();
  const items = prov.cities.map(c =>
    '<button type="button" class="mm-city-chip' + (c.name === sc.city ? ' on' : '') + '" data-act="mmPickCity" data-val="' + safe(c.name) + '">' +
      safe(c.name) +
    '</button>'
  ).join('');
  openSheet(
    managerHeading(prov.name, 'mmOpenCityProvinces') +
    '<div class="mm-city-grid">' + items + '</div>'
  );
}

function mmSelectCityByName(cityName) {
  const found = MM_CITIES.find(c => c.name === cityName);
  if (!found) return;
  mmSaveSholatCfg({ city: found.name, lat: found.lat, lon: found.lon, tz: found.tz });
  openSholatSettings();
  render();
  notify('Lokasi: ' + found.name);
}

function mmDetectGPS() {
  if (!navigator.geolocation) return notify('Perangkat tidak mendukung GPS.');
  notify('Mendeteksi lokasi GPS…');
  navigator.geolocation.getCurrentPosition(pos => {
    const lat = pos.coords.latitude, lon = pos.coords.longitude;
    const tz = Math.max(7, Math.min(9, Math.round(lon / 15)));
    let nearest = MM_CITIES[0], best = 1e9;
    for (const c of MM_CITIES) {
      const d = (c.lat - lat) ** 2 + (c.lon - lon) ** 2;
      if (d < best) { best = d; nearest = c; }
    }
    mmSaveSholatCfg({ city: nearest.name, lat, lon, tz });
    if (dlg.open) openSholatSettings();
    render();
    notify('Lokasi: ' + nearest.name);
  }, () => notify('Izin lokasi belum aktif. Pilih kota secara manual.'));
}

// Sync native schedules shortly after load
setTimeout(mmSyncNativeSchedules, 900);

// Prayer reminder ticker (Web only; Android Native handles exact AlarmManager scheduling)
setInterval(() => {
  if (window.MaMindNative && typeof window.MaMindNative.syncExtraSchedules === 'function') return;
  const sc = mmSholatCfg();
  if (!sc.enabled) return;
  const now = new Date();
  const times = mmTodaySholatTimes();
  const todayKey = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
  const fired = fetchLocal('mm_sholat_fired', {}) || {};
  const curMin = now.getHours() * 60 + now.getMinutes();

  for (const [name, t] of Object.entries(times)) {
    const [th, tm] = t.split(':').map(Number);
    const targetMin = th * 60 + tm;

    if (sc.preMinutes > 0 && curMin >= targetMin - sc.preMinutes && curMin < targetMin) {
      const pk = todayKey + '_pre_' + name;
      if (!fired[pk]) {
        fired[pk] = 1; writeLocal('mm_sholat_fired', fired);
        if (typeof mmShowHeadsUp === 'function') {
          mmShowHeadsUp({
            kind: 'sholat',
            sholatName: name,
            urgency: 'urgent',
            badge: sc.preMinutes + 'm',
            title: sc.preMinutes + ' menit lagi Adzan ' + name,
            body: 'Jadwal ' + sc.city + ' pukul ' + t.replace(':', '.')
          });
        }
      }
    }
    if (curMin >= targetMin && curMin <= targetMin + 1) {
      const ak = todayKey + '_adzan_' + name;
      if (!fired[ak]) {
        fired[ak] = 1; writeLocal('mm_sholat_fired', fired);
        if (typeof mmOpenRingScreen === 'function') {
          mmOpenRingScreen({
            kind: 'sholat',
            sholatName: name,
            clock: t,
            city: sc.city,
            title: 'Waktu Sholat ' + name,
            subtitle: sc.city
          });
        }
      }
    }
  }
}, 15000);

Object.assign(deskActions, {
  mmSholatSettings: openSholatSettings,
  mmOpenCityProvinces,
  mmPickProvince: mmOpenProvinceCities,
  mmPickCity: mmSelectCityByName,
  mmSholatGPS: mmDetectGPS,
  mmPreviewSholat: v => {
    const [name, clock] = String(v || 'Ashar|15:15').split('|');
    const sc = mmSholatCfg();
    if (typeof mmOpenRingScreen === 'function') {
      mmOpenRingScreen({
        kind: 'sholat',
        sholatName: name,
        clock,
        city: sc.city,
        title: 'Waktu Sholat ' + name,
        subtitle: sc.city
      });
    }
  }
});
