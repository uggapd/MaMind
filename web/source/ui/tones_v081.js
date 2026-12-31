/* MaMind v0.8.1 — Audio & Ringtone Engine (20 Built-in + Custom Device Upload) */
const MM_TONES = {
  notif: [
    { id: 'notif_mamind', name: 'MaMind! (Bawaan)', file: './audio/notif_mamind.wav' }
  ],
  sholat: [
    { id: 'sholat_adzan_utama', name: 'Adzan Utama', file: './audio/sholat_adzan_utama.mp3' }
  ],
  agenda: [
    { id: 'agenda_xylophone', name: 'Xylophone', file: './audio/agenda_xylophone.mp3' },
    { id: 'agenda_chime_020', name: 'Chime Halus', file: './audio/agenda_chime_020.mp3' },
    { id: 'agenda_chime_025', name: 'Dering Cerah', file: './audio/agenda_chime_025.mp3' },
    { id: 'agenda_chime_067', name: 'Melodi Tenang', file: './audio/agenda_chime_067.mp3' },
    { id: 'agenda_chime_071', name: 'Nada Fokus', file: './audio/agenda_chime_071.mp3' },
    { id: 'agenda_chime_126', name: 'Harmoni', file: './audio/agenda_chime_126.mp3' },
    { id: 'tone_gta6', name: 'GTA 6 Ringtone', file: './audio/tone_gta6.mp3' }
  ],
  alarm: [
    { id: 'alarm_morning_flower', name: 'Morning Flower', file: './audio/alarm_morning_flower.mp3' },
    { id: 'alarm_win11', name: 'Windows 11 Alarm', file: './audio/alarm_win11.mp3' },
    { id: 'alarm_radial', name: 'Radial', file: './audio/alarm_radial.mp3' },
    { id: 'alarm_jingle_bells', name: 'Jingle Bells Clock', file: './audio/alarm_jingle_bells.mp3' },
    { id: 'alarm_miku_teto', name: 'Miku & Teto', file: './audio/alarm_miku_teto.mp3' },
    { id: 'alarm_family_frost', name: 'Family Frost Remix', file: './audio/alarm_family_frost.mp3' },
    { id: 'alarm_duck_phonk', name: 'Duck Phonk', file: './audio/alarm_duck_phonk.mp3' },
    { id: 'alarm_patapim', name: 'Patapim Clock', file: './audio/alarm_patapim.mp3' },
    { id: 'alarm_levantense', name: 'Levantense', file: './audio/alarm_levantense.mp3' },
    { id: 'alarm_danger_meme', name: 'Danger Alert', file: './audio/alarm_danger_meme.mp3' },
    { id: 'alarm_samsung_meme', name: 'Samsung Meme', file: './audio/alarm_samsung_meme.mp3' },
    { id: 'tone_gta6', name: 'GTA 6 Ringtone', file: './audio/tone_gta6.mp3' }
  ]
};

let mmCurrentAudio = null;
let mmAudioUnlocked = false;

function mmTonePrefs() {
  const def = { notif: 'notif_mamind', sholat: 'sholat_adzan_utama', agenda: 'agenda_chime_020', alarm: 'alarm_morning_flower' };
  return { ...def, ...(fetchLocal('mm_tones', {}) || {}) };
}
function mmSaveTonePrefs(next) {
  writeLocal('mm_tones', { ...mmTonePrefs(), ...next });
}
function mmFindTone(id) {
  for (const cat of Object.values(MM_TONES)) {
    const f = cat.find(x => x.id === id);
    if (f) return f;
  }
  const custom = fetchLocal('mm_custom_tones', []) || [];
  return custom.find(x => x.id === id) || null;
}

// IndexedDB store for custom uploaded device ringtones
function mmToneDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('mamind_custom_tones_v1', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('blobs');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function mmSaveCustomToneFile(category, file) {
  if (!file) return null;
  if (file.size > 15 * 1024 * 1024) { notify('Ukuran audio maksimal 15 MB.'); return null; }
  const id = 'custom_' + Date.now().toString(36);
  const dbConn = await mmToneDB();
  await new Promise((res, rej) => {
    const tx = dbConn.transaction('blobs', 'readwrite');
    tx.objectStore('blobs').put(file, id);
    tx.oncomplete = res;
    tx.onerror = () => rej(tx.error);
  });
  const list = fetchLocal('mm_custom_tones', []) || [];
  const rec = { id, category, name: file.name.replace(/\.[^.]+$/, '').slice(0, 40), custom: true };
  list.push(rec);
  writeLocal('mm_custom_tones', list);
  mmSaveTonePrefs({ [category]: id });
  return rec;
}
async function mmGetCustomToneUrl(id) {
  try {
    const dbConn = await mmToneDB();
    const blob = await new Promise((res, rej) => {
      const tx = dbConn.transaction('blobs', 'readonly');
      const r = tx.objectStore('blobs').get(id);
      r.onsuccess = () => res(r.result || null);
      r.onerror = () => rej(r.error);
    });
    return blob ? URL.createObjectURL(blob) : '';
  } catch { return ''; }
}

function mmStopTone() {
  if (mmCurrentAudio) {
    try { mmCurrentAudio.pause(); mmCurrentAudio.currentTime = 0; } catch {}
    mmCurrentAudio = null;
  }
}

function mmBeepFallback(kind = 'notif') {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const notes = kind === 'alarm' ? [660, 880, 660, 880] : kind === 'sholat' ? [440, 523, 659] : [587, 880];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + i * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.14 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.14);
      osc.stop(ctx.currentTime + i * 0.14 + 0.26);
    });
  } catch {}
}

async function mmPlayTone(toneId, { loop = false, category = 'notif' } = {}) {
  mmStopTone();
  const prefs = mmTonePrefs();
  const chosenId = toneId || prefs[category] || prefs.notif;
  const info = mmFindTone(chosenId) || MM_TONES[category]?.[0] || MM_TONES.notif[0];
  let src = info?.file || '';
  if (info?.custom) src = await mmGetCustomToneUrl(info.id);
  if (!src) { mmBeepFallback(category); return; }
  try {
    const audio = new Audio(src);
    audio.loop = !!loop;
    mmCurrentAudio = audio;
    await audio.play();
    mmAudioUnlocked = true;
  } catch {
    mmBeepFallback(category);
  }
}

function mmUnlockAudio() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) { const c = new Ctx(); if (c.state === 'suspended') c.resume(); }
    mmAudioUnlocked = true;
  } catch {}
}
document.addEventListener('pointerdown', mmUnlockAudio, { once: true });

function openToneStudio() {
  const prefs = mmTonePrefs();
  const custom = fetchLocal('mm_custom_tones', []) || [];
  function sectionHtml(cat, label) {
    const list = [...MM_TONES[cat], ...custom.filter(x => x.category === cat)];
    const options = Object.fromEntries(list.map(x => [x.id, x.name + (x.custom ? ' (Perangkat)' : '')]));
    return '<div class="quietbox stack tight">' +
      '<div class="between"><b>' + safe(label) + '</b>' +
      '<div class="row">' +
        btn('Uji', 'mmTestTone', 'mm-pill-btn', 'data-val="' + cat + '"') +
        (cat !== 'notif' ? '<label class="mm-pill-btn" style="cursor:pointer">+ File<input type="file" accept="audio/*" hidden data-mm-upload-tone="' + cat + '"></label>' : '') +
      '</div></div>' +
      '<select class="field" data-mm-tone-cat="' + cat + '">' + choices(options, prefs[cat]) + '</select>' +
    '</div>';
  }
  openSheet(
    managerHeading('Nada dering & suara', 'settings') +
    hint('Pilih nada bawaan MaMind (20 file offline) atau unggah file audio dari perangkatmu.') +
    '<div class="stack">' +
      sectionHtml('notif', 'Suara Notifikasi ("MaMind!")') +
      sectionHtml('alarm', 'Nada Dering Alarm') +
      sectionHtml('agenda', 'Nada Dering Agenda') +
      sectionHtml('sholat', 'Suara Pengingat Sholat') +
    '</div>' +
    btn('Hentikan suara', 'mmStopTone', 'secondary')
  );
  sheet.querySelectorAll('[data-mm-tone-cat]').forEach(sel => {
    sel.onchange = () => {
      const cat = sel.dataset.mmToneCat;
      mmSaveTonePrefs({ [cat]: sel.value });
      mmPlayTone(sel.value, { category: cat });
      notify('Nada ' + cat + ' disimpan.');
    };
  });
  sheet.querySelectorAll('[data-mm-upload-tone]').forEach(inp => {
    inp.onchange = async () => {
      const cat = inp.dataset.mmUploadTone;
      const rec = await mmSaveCustomToneFile(cat, inp.files?.[0]);
      if (rec) { openToneStudio(); notify('Nada "' + rec.name + '" ditambahkan.'); }
    };
  });
}

Object.assign(deskActions, {
  mmToneStudio: openToneStudio,
  mmTestTone: cat => mmPlayTone(mmTonePrefs()[cat], { category: cat }),
  mmStopTone: () => { mmStopTone(); notify('Suara dihentikan.'); }
});
