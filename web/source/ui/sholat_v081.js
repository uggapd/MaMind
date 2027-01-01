/* MaMind v1.0 — Jadwal Sholat 5 Waktu Offline (Kemenag RI) + Native Android Bridge */
const MM_CITIES = [
  { name: 'Bandung', lat: -6.9175, lon: 107.6191, tz: 7 },
  { name: 'Jakarta', lat: -6.2088, lon: 106.8456, tz: 7 },
  { name: 'Surabaya', lat: -7.2575, lon: 112.7521, tz: 7 },
  { name: 'Yogyakarta', lat: -7.7956, lon: 110.3695, tz: 7 },
  { name: 'Malang', lat: -7.9666, lon: 112.6326, tz: 7 },
  { name: 'Semarang', lat: -6.9667, lon: 110.4167, tz: 7 },
  { name: 'Bogor', lat: -6.5971, lon: 106.8060, tz: 7 },
  { name: 'Depok', lat: -6.4025, lon: 106.7942, tz: 7 },
  { name: 'Tangerang', lat: -6.1783, lon: 106.6319, tz: 7 },
  { name: 'Bekasi', lat: -6.2383, lon: 106.9756, tz: 7 },
  { name: 'Solo', lat: -7.5755, lon: 110.8243, tz: 7 },
  { name: 'Medan', lat: 3.5952, lon: 98.6722, tz: 7 },
  { name: 'Palembang', lat: -2.9761, lon: 104.7754, tz: 7 },
  { name: 'Padang', lat: -0.9471, lon: 100.4172, tz: 7 },
  { name: 'Pekanbaru', lat: 0.5071, lon: 101.4478, tz: 7 },
  { name: 'Lampung', lat: -5.4292, lon: 105.2610, tz: 7 },
  { name: 'Pontianak', lat: -0.0263, lon: 109.3425, tz: 7 },
  { name: 'Banjarmasin', lat: -3.3194, lon: 114.5908, tz: 8 },
  { name: 'Balikpapan', lat: -1.2379, lon: 116.8529, tz: 8 },
  { name: 'Makassar', lat: -5.1477, lon: 119.4327, tz: 8 },
  { name: 'Denpasar', lat: -8.6705, lon: 115.2126, tz: 8 },
  { name: 'Mataram', lat: -8.5833, lon: 116.1167, tz: 8 },
  { name: 'Manado', lat: 1.4748, lon: 124.8421, tz: 8 },
  { name: 'Ambon', lat: -3.6954, lon: 128.1814, tz: 9 },
  { name: 'Jayapura', lat: -2.5916, lon: 140.6690, tz: 9 }
];

function mmSyncNativeSchedules() {
  try {
    if (!window.MaMindNative || typeof window.MaMindNative.syncExtraSchedules !== 'function') return;
    const payload = {
      alarms: typeof mmLoadAlarms === 'function' ? mmLoadAlarms() : [],
      sholat: typeof mmSholatCfg === 'function' ? mmSholatCfg() : {},
      tones: typeof mmTonePrefs === 'function' ? mmTonePrefs() : {},
      userName: typeof shownName === 'function' ? shownName() : '',
      themeColor: typeof readAccent === 'function' ? readAccent() : '#246348'
    };
    window.MaMindNative.syncExtraSchedules(JSON.stringify(payload));
  } catch {}
}

function mmSholatCfg() {
  const def = { enabled: true, city: 'Bandung', lat: -6.9175, lon: 107.6191, tz: 7, preMinutes: 5, adzanSound: true };
  return { ...def, ...(fetchLocal('mm_sholat_cfg', {}) || {}) };
}
function mmSaveSholatCfg(next) {
  writeLocal('mm_sholat_cfg', { ...mmSholatCfg(), ...next });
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

function sholatCard() {
  const sc = mmSholatCfg();
  if (!sc.enabled) return '';
  const times = mmTodaySholatTimes();
  const next = mmNextSholat(times);
  const tzName = sc.tz === 9 ? 'WIT' : sc.tz === 8 ? 'WITA' : 'WIB';
  const order = ['Subuh', 'Dzuhur', 'Ashar', 'Maghrib', 'Isya'];
  const cells = order.map(name => {
    const t = times[name];
    const isNext = next.name === name;
    return '<button type="button" class="mm-sholat-cell' + (isNext ? ' is-next' : '') + '" data-act="mmPreviewSholat" data-val="' + name + '|' + t + '" title="Pratinjau ' + name + '">' +
      '<span>' + name + '</span><b>' + t.replace(':', '.') + '</b></button>';
  }).join('');
  return '<section class="card">' +
    '<div class="sectionhead"><h2>Sholat 5 Waktu</h2>' +
    btn(ic('Settings2') + ' Atur', 'mmSholatSettings', 'link') + '</div>' +
    '<div class="mm-sholat-meta"><span>' + safe(sc.city) + ' · Kemenag RI · ' + tzName + '</span>' +
    '<span class="mm-sholat-next-tag">' + next.name + ' ' + next.time.replace(':', '.') + '</span></div>' +
    '<div class="mm-sholat-grid">' + cells + '</div>' +
  '</section>';
}

function openSholatSettings() {
  const sc = mmSholatCfg();
  const cityOpts = Object.fromEntries(MM_CITIES.map(c => [c.name, c.name + ' (' + (c.tz === 9 ? 'WIT' : c.tz === 8 ? 'WITA' : 'WIB') + ')']));
  if (!cityOpts[sc.city]) cityOpts[sc.city] = sc.city + ' (GPS)';
  openSheet(
    managerHeading('Pengaturan Sholat 5 Waktu', 'settings') +
    '<form id="mmSholatForm" class="stack">' +
      toggle('mmSholatOn', 'Aktifkan kartu & pengingat Sholat', sc.enabled) +
      select('mmSholatCity', 'Kota (Kemenag RI)', cityOpts, sc.city) +
      btn('Deteksi lokasi GPS', 'mmSholatGPS', 'secondary') +
      select('mmSholatPre', 'Notifikasi pra-adzan', { '0': 'Nonaktif', '5': '5 menit sebelum adzan', '10': '10 menit sebelum adzan', '15': '15 menit sebelum adzan' }, String(sc.preMinutes)) +
      toggle('mmSholatAdzan', 'Putar suara adzan', sc.adzanSound) +
      submit('Simpan') +
    '</form>'
  );
  $('mmSholatForm').onsubmit = e => {
    e.preventDefault();
    const cname = val('mmSholatCity');
    const found = MM_CITIES.find(c => c.name === cname);
    mmSaveSholatCfg({
      enabled: $('mmSholatOn').checked,
      city: cname,
      ...(found ? { lat: found.lat, lon: found.lon, tz: found.tz } : {}),
      preMinutes: Number(val('mmSholatPre')),
      adzanSound: $('mmSholatAdzan').checked
    });
    closeSheet();
    render();
    notify('Pengaturan Sholat disimpan.');
  };
}

function mmDetectGPS() {
  if (!navigator.geolocation) return notify('Browser tidak mendukung GPS.');
  notify('Mendeteksi lokasi GPS…');
  navigator.geolocation.getCurrentPosition(pos => {
    const lat = pos.coords.latitude, lon = pos.coords.longitude;
    const tz = Math.max(7, Math.min(9, Math.round(lon / 15)));
    let nearest = MM_CITIES[0], best = 1e9;
    for (const c of MM_CITIES) {
      const d = (c.lat - lat) ** 2 + (c.lon - lon) ** 2;
      if (d < best) { best = d; nearest = c; }
    }
    mmSaveSholatCfg({ city: nearest.name + ' (GPS)', lat, lon, tz });
    openSholatSettings();
    render();
    notify('Lokasi: ' + nearest.name + '.');
  }, () => notify('Izin lokasi ditolak. Pilih kota secara manual.'));
}

// Sync native schedules shortly after load (ensures tones & alarms are loaded)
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
            badge: sc.preMinutes + ' mnt',
            title: sc.preMinutes + ' menit lagi Adzan ' + name,
            body: 'Jadwal ' + sc.city + ' pukul ' + t.replace(':', '.') + ' · Siap-siap wudhu yuk!'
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
            subtitle: sc.city + ' · Kemenag RI'
          });
        }
      }
    }
  }
}, 15000);

Object.assign(deskActions, {
  mmSholatSettings: openSholatSettings,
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
        subtitle: sc.city + ' · Kemenag RI'
      });
    }
  }
});
