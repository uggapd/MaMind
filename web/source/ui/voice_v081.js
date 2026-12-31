/* MaMind v0.8.1 — Smart Voice Engine, Kamus Pribadi, Batch Voice To-Do & Pop-up Auto-Tutup */
const MM_GROUP_KEYWORDS = {
  akademik: [
    'kerpok', 'kerkom', 'tubes', 'praktikum', 'kuis', 'ujian', 'uts', 'uas', 'nugas', 'kuliah',
    'belajar', 'drilling', 'soal', 'nyoal', 'materi', 'baca', 'nulis', 'ngetik', 'laporan',
    'makalah', 'project', 'proyek mini', 'proyek', 'perpus', 'wfc', 'ngandang', 'matkul',
    'mata kuliah', 'kuliah online', 'asinkron', 'sinkron', 'offline', 'hybrid', 'tugas'
  ],
  organisasi: [
    'gawe', 'rab', 'kumpul', 'rapat', 'koordinasi', 'mou', 'tor', 'sop', 'lo', 'radiv',
    'radep', 'progrep', 'eval', 'evaluasi', 'dokumen', 'kontak', 'technical meeting',
    'request design', 'req design', 'request', 'bendahara'
  ],
  lomba: [
    'pitching', 'guidebook', 'case study', 'case', 'paper', 'inovasi', 'full paper',
    'abstrak', 'abstract', 'poster', 'product', 'garap lomba', 'preliminary', 'semifinal', 'final', 'lomba'
  ]
};

function mmGuessGroupId(text) {
  const low = text.toLowerCase();
  // 1. Direct catalog group name match
  for (const g of visible(catalog)) {
    if (new RegExp('\\b' + wordsFor(g.name) + '\\b', 'i').test(low)) return g.id;
  }
  // 2. Personal dictionary keyword match (longest phrases first)
  for (const [key, kws] of Object.entries(MM_GROUP_KEYWORDS)) {
    const sorted = [...kws].sort((a, b) => b.length - a.length);
    for (const kw of sorted) {
      if (new RegExp('\\b' + wordsFor(kw) + '\\b', 'i').test(low)) {
        const match = visible(catalog).find(g => g.id === key || g.name.toLowerCase() === key);
        if (match) return match.id;
      }
    }
  }
  return '';
}

function mmNormalizeCasualIndonesian(raw) {
  let s = String(raw || '').trim().replace(/\s+/g, ' ');
  // Normalize casual time phrases
  s = s.replace(/\bsetengah jam\b/gi, '30 menit');
  s = s.replace(/\bseperempat jam\b/gi, '15 menit');
  s = s.replace(/\bmalem\b/gi, 'malam');
  s = s.replace(/\bmalam minggu\b/gi, 'hari sabtu jam 20.00');
  s = s.replace(/\bmalam jum'?at\b/gi, 'hari kamis jam 20.00');
  s = s.replace(/\bsubuh\b/gi, m => s.match(/habis|ba'?da|sebelum|sholat/i) ? m : 'pagi');
  return s;
}

function mmResolvePrayerOffset(text) {
  const m = /\b(habis|ba'?da|setelah|sebelum)\s+(?:sholat\s+)?(subuh|dzuhur|zuhur|ashar|asar|maghrib|magrib|isya)\b/i.exec(text);
  if (!m) return null;
  const rel = m[1].toLowerCase();
  const rawName = m[2].toLowerCase();
  const mapName = { subuh: 'Subuh', dzuhur: 'Dzuhur', zuhur: 'Dzuhur', ashar: 'Ashar', asar: 'Ashar', maghrib: 'Maghrib', magrib: 'Maghrib', isya: 'Isya' };
  const pname = mapName[rawName];
  const times = mmTodaySholatTimes();
  if (!times[pname]) return null;
  const [h, min] = times[pname].split(':').map(Number);
  const delta = rel === 'sebelum' ? -10 : 10;
  const total = ((h * 60 + min + delta) + 1440) % 1440;
  const hhmm = String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
  return { hhmm, matched: m[0], sholat: pname };
}

function mmParseClockToken(hRaw, mRaw, setengah, period, lastHour24) {
  let h = Number(hRaw);
  let m = mRaw ? Number(mRaw) : 0;
  if (setengah) { h = (h + 23) % 24; m = 30; }
  const p = (period || '').toLowerCase();
  if (p === 'malam' || p === 'sore') { if (h < 12) h += 12; }
  else if (p === 'siang') { if (h >= 1 && h <= 5) h += 12; }
  else if (p === 'pagi' || p === 'subuh') { if (h === 12) h = 0; }
  else if (lastHour24 !== null && h <= 12) {
    // Rolling 12h -> 24h tracker for sequential batch To-Do utterances
    if (h < lastHour24 && h + 12 >= lastHour24 && h + 12 <= 23) h += 12;
  }
  return { h: Math.max(0, Math.min(23, h)), m: Math.max(0, Math.min(59, m)) };
}

function mmParseBatchTodos(raw) {
  const cleaned = mmNormalizeCasualIndonesian(raw)
    .replace(/^(?:tambah(?:kan)?|buat(?:kan)?|catat)\s+(?:to[\s-]?do(?:\s+list)?\s*)/i, '')
    .replace(/^hari ini\s+/i, '');

  const parts = cleaned
    .split(/\s*(?:,\s*(?=(?:jam|pukul|terus|lalu|habis itu|kemudian|setelah itu))|\b(?:lalu|terus|habis itu|kemudian|setelah itu)\b)\s*/i)
    .map(x => x.trim())
    .filter(Boolean);

  const items = [];
  let lastH = null;

  for (let clause of parts) {
    let start = '', end = '';
    const rangeRe = /(?:jam|pukul)\s+(setengah\s+)?(\d{1,2})(?:[.:](\d{2}))?\s*(pagi|siang|sore|malam)?\s*(?:sampai|s\.?d\.?|-|–|hingga)\s*(?:jam|pukul)?\s*(setengah\s+)?(\d{1,2})(?:[.:](\d{2}))?\s*(pagi|siang|sore|malam)?/i;
    const singleRe = /(?:jam|pukul)\s+(setengah\s+)?(\d{1,2})(?:[.:](\d{2}))?\s*(pagi|siang|sore|malam|subuh)?/i;

    const rm = rangeRe.exec(clause);
    if (rm) {
      const s = mmParseClockToken(rm[2], rm[3], !!rm[1], rm[4], lastH);
      lastH = s.h;
      const e = mmParseClockToken(rm[6], rm[7], !!rm[5], rm[8] || rm[4], lastH);
      lastH = e.h;
      start = String(s.h).padStart(2, '0') + ':' + String(s.m).padStart(2, '0');
      end = String(e.h).padStart(2, '0') + ':' + String(e.m).padStart(2, '0');
      clause = clause.replace(rm[0], ' ');
    } else {
      const sm = singleRe.exec(clause);
      if (sm) {
        const s = mmParseClockToken(sm[2], sm[3], !!sm[1], sm[4], lastH);
        lastH = s.h;
        start = String(s.h).padStart(2, '0') + ':' + String(s.m).padStart(2, '0');
        clause = clause.replace(sm[0], ' ');
      }
    }

    // Clean conversational fillers
    let title = clause
      .replace(/\b(?:hari ini|aku|saya|mau|akan|ingin|buat|untuk|nanti|terus|lalu)\b/gi, ' ')
      .replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!title) continue;
    title = title.charAt(0).toLocaleUpperCase('id') + title.slice(1);
    items.push({ name: title, start, end, zone: 'WIB', wakeAlarm: /\bbangun\b/i.test(title) && !!start });
  }
  return items;
}

function mmSafeParseLine(raw) {
  tick();
  try {
    let text = String(raw || '')
      .replace(/\bmalem\b/gi, 'malam')
      .replace(/\bnanti\s+(pagi|siang|sore|malam)\b/gi, 'hari ini $1')
      .replace(/\b(?:sebentar|ntar)\s+malam\b/gi, 'malam ini')
      .replace(/\b(jam|pukul)\s*(\d+)\s*(?:malam|malem)\s+ini\b/gi, 'hari ini $1 $2 malam')
      .replace(/\b(jam|pukul)\s*(\d+)\s*(?:am|pm)\b/gi, (m, h, n) => h + ' ' + n + (/pm/i.test(m) ? ' malam' : ' pagi'))
      .replace(/\b(besok|lusa|hari ini)\s+(\d{1,2})\s+(pagi|siang|sore|malam)\b/gi, '$1 jam $2 $3');
    if (typeof parseSpokenAgenda === 'function') {
      return parseSpokenAgenda(text, visible(catalog), draft?.group || '', NOW);
    }
  } catch (err) {
    console.warn('mmSafeParseLine fallback:', err);
  }
  return { group: null, type: null, date: null, time: null, title: String(raw || '').trim() };
}

function mmAnalyzeSmartVoice(raw, forcedMode = 'auto') {
  tick();
  const original = String(raw || '').trim();
  const norm = mmNormalizeCasualIndonesian(original);
  const low = norm.toLowerCase();

  // Check if batch To-Do (forced todo OR contains range + multiple clauses OR explicit todo command)
  const hasRange = /(?:jam|pukul)\s+(?:setengah\s+)?\d{1,2}[^\n]{0,18}(?:sampai|s\.?d\.?|-|–|hingga)\s*(?:jam|pukul)?\s*(?:setengah\s+)?\d{1,2}/i.test(norm);
  const hasMultiClause = /\b(?:lalu|terus|habis itu|kemudian|setelah itu)\b/i.test(norm);
  const explicitTodo = /\b(?:to[\s-]?do|todo)\b/i.test(low);

  if (forcedMode === 'todo' || explicitTodo || (forcedMode === 'auto' && hasRange && (hasMultiClause || !/\b(?:rapat|kuliah|ujian|deadline|tenggat|ketemu|janji)\b/i.test(low)))) {
    const batch = mmParseBatchTodos(original);
    if (batch.length) return { intent: 'todo', items: batch, complete: true, raw: original };
  }

  // Extract prayer-relative time before standard parser
  let workText = norm;
  const prayerTime = mmResolvePrayerOffset(workText);
  if (prayerTime) workText = workText.replace(prayerTime.matched, ' ');

  // Extract location ("di ITB", "di Ruang 301")
  let place = '';
  const locM = /\bdi\s+([A-Za-z0-9\s.'-]{2,36}?)(?=\s*(?:,|jam\b|pukul\b|besok\b|lusa\b|hari\b|bawa\b|catatan\b|$))/i.exec(workText);
  if (locM && !/^(?:rumah|sini|sana|atas|bawah|dalam)$/i.test(locM[1].trim())) {
    place = locM[1].trim();
  }

  // Extract notes ("bawa laptop", "catatan: ...")
  let notes = '';
  const noteM = /\b(?:catatan[:\s]+|jangan lupa bawa\s+|bawa\s+)([^,.]+)$/i.exec(workText);
  if (noteM) notes = noteM[0].trim();

  // Detect priority ("wajib", "penting", "urgent", "jangan sampai lupa", "deadline")
  const isDeadline = /\b(?:deadline(?:nya)?|tenggat(?:nya)?|dl)\b/i.test(low);
  const priority = /\b(?:wajib|penting|urgent|jangan sampai lupa|deadline|tenggat)\b/i.test(low) ? 'high' : 'normal';

  // Detect Alarm intent
  const isRoutine = /\b(?:tiap|setiap|rutin)\b/i.test(low);
  const isShortCountdown = /\b(?:\d+|se|setengah|seperempat)\s*(?:menit|jam)\s+lagi\b/i.test(norm);
  const isWakeOrNap = /\b(?:bangun(?:in|kan)?|power\s*nap|alarm|setel\s+alarm|pasang\s+alarm)\b/i.test(low);

  let intent = forcedMode !== 'auto' ? forcedMode : 'agenda';
  if (forcedMode === 'auto') {
    if (isWakeOrNap || (isShortCountdown && !isDeadline) || (isRoutine && !/\b(?:kuliah|rapat|tugas|deadline|ujian|kuis)\b/i.test(low))) {
      intent = 'alarm';
    }
  }

  // Use native parseLine for date/time/title extraction
  const parsed = mmSafeParseLine(workText);
  let date = parsed.date || TODAY;
  let time = prayerTime ? prayerTime.hhmm : parsed.time;

  // Rule: if user says "deadline" with a date but no clock -> default 23:59
  if (intent === 'agenda' && isDeadline && !time) {
    time = '23:59';
  }

  // Clean title
  let title = (parsed.title || original)
    .replace(/^(?:tolong\s+)?(?:ingetin|ingatkan|bangunin|bangunkan|pasang(?:kan)?\s+alarm|setel\s+alarm|aku\s+mau)\s*(?:aku|saya)?\s*(?:buat|untuk)?\s*/i, '')
    .replace(/\b(?:tiap hari|setiap hari|rutin|wajib|urgent)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!title) title = intent === 'alarm' ? (/\bbangun/i.test(original) ? 'Bangun tidur' : 'Alarm MaMind') : 'Agenda Baru';
  title = title.charAt(0).toLocaleUpperCase('id') + title.slice(1);

  const groupId = intent === 'agenda' ? (parsed.group || mmGuessGroupId(original)) : '';

  // If no time and no deadline in auto mode -> classify as untimed To-Do
  if (forcedMode === 'auto' && intent === 'agenda' && !time && !isDeadline && !parsed.date) {
    return { intent: 'todo', items: [{ name: title, start: '', end: '', zone: 'WIB' }], complete: true, raw: original };
  }

  // Routine days extraction
  const dayMap = { minggu: 0, senin: 1, selasa: 2, rabu: 3, kamis: 4, jumat: 5, sabtu: 6 };
  const days = [];
  for (const [dn, idx] of Object.entries(dayMap)) {
    if (new RegExp('\\b' + dn + '\\b', 'i').test(low)) days.push(idx);
  }

  return {
    intent,
    title,
    date,
    time: time || '',
    groupId,
    priority,
    place,
    notes,
    routine: isRoutine,
    days: days.length ? days : [0, 1, 2, 3, 4, 5, 6],
    complete: !!(title && time),
    raw: original
  };
}

function mmCommitVoiceResult(res, { isPopup = false } = {}) {
  if (res.intent === 'todo') {
    const addedIds = [];
    for (const item of res.items) {
      const id = createId();
      db.todos.unshift({ id, name: item.name, start: item.start || '', end: item.end || '', zone: item.zone || 'WIB', done: false });
      addedIds.push(id);
      if (item.wakeAlarm && item.start) {
        mmAddAlarm({ time: item.start, label: item.name, routine: false, enabled: true });
      }
    }
    visibility('todo', true);
    if (persist()) {
      render();
      if (hosted) scheduleSync(0);
      undoNotice(res.items.length + ' item To-Do disimpan.', () => {
        db.todos = db.todos.filter(t => !addedIds.includes(t.id));
        persist(); render();
      });
    }
  } else if (res.intent === 'alarm') {
    const a = mmAddAlarm({ time: res.time || '06:00', date: res.routine ? '' : (res.date || ''), label: res.title, routine: res.routine, days: res.days, enabled: true });
    render();
    undoNotice('Alarm ' + a.time.replace(':', '.') + ' (' + a.label + ') dipasang.', () => {
      mmRemoveAlarm(a.id); render();
    });
  } else {
    const due = (res.date || TODAY) + 'T' + (res.time || '09:00');
    const prof = chooseProfile({ group: res.groupId, type: '' });
    const t = {
      id: createId(),
      title: res.title,
      group: res.groupId || '',
      type: '',
      due,
      profile: prof.id,
      rules: rules(prof),
      alarm: prof.a.length > 0,
      priority: res.priority || 'normal',
      place: res.place || '',
      notes: res.notes || '',
      checks: [],
      extra: {},
      files: [],
      urls: [],
      history: [{ text: 'Dibuat via Smart Voice', when: new Date(wallClock()).toISOString().slice(0, 16) }],
      done: false,
      cancel: false,
      scheduledAt: Date.now()
    };
    tasks.push(t);
    if (persist()) {
      render();
      if (hosted) scheduleSync(0);
      undoNotice('Agenda "' + t.title + '" disimpan · ' + shortDue(t), () => {
        db.tasks = tasks = tasks.filter(x => x.id !== t.id);
        persist(); render();
      });
    }
  }

  if (isPopup) {
    setTimeout(() => {
      try { window.close(); } catch {}
    }, 1500);
  }
}

function mmOpenSmartVoice({ mode = 'auto', autoStart = true, isPopup = false } = {}) {
  const prev = $('mm-voice-overlay');
  if (prev) prev.remove();

  let currentMode = mode;
  let lastParsed = null;
  let recog = null;
  let listening = false;

  const modeLabels = { auto: 'Smart Voice Otomatis', alarm: 'Voice Alarm', agenda: 'Voice Agenda', todo: 'Batch Voice To-Do' };
  const overlay = document.createElement('div');
  overlay.id = 'mm-voice-overlay';
  overlay.innerHTML =
    '<div class="mm-voice-card">' +
      '<div class="between">' +
        '<div><h3 id="mmVoiceTitle">' + safe(modeLabels[currentMode] || 'Smart Voice') + '</h3>' +
        '<p class="hint" id="mmVoiceHint" style="margin:2px 0 0">Ucapkan jadwal, alarm, atau daftar to-do berurutan…</p></div>' +
        '<button type="button" class="close" id="mmVoiceClose" aria-label="Tutup">' + ic('X') + '</button>' +
      '</div>' +
      '<div class="mm-voice-orb-wrap">' +
        '<button type="button" class="mm-voice-orb" id="mmVoiceOrb" aria-label="Mulai bicara">' + ic('Mic') + '</button>' +
      '</div>' +
      '<textarea class="mm-voice-input" id="mmVoiceText" placeholder="Contoh: Bangunin aku jam 5 pagi / Ingetin tugas matkul deadlinenya besok / Jam 8 sampai jam 9 sarapan lalu jam 9 sampai jam 10 mandi"></textarea>' +
      '<div class="mm-voice-preview" id="mmVoicePreview" hidden></div>' +
      '<div class="row" style="justify-content:flex-end">' +
        '<button type="button" class="secondary" id="mmVoiceAnalyze">Pratinjau</button>' +
        '<button type="button" class="primary" id="mmVoiceSave">Simpan</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(overlay);

  const orb = $('mmVoiceOrb');
  const txtEl = $('mmVoiceText');
  const previewEl = $('mmVoicePreview');
  const hintEl = $('mmVoiceHint');

  function renderPreview(autoCommitIfComplete = false) {
    try {
    const raw = txtEl.value.trim();
    if (!raw) { previewEl.hidden = true; lastParsed = null; return; }
    const res = mmAnalyzeSmartVoice(raw, currentMode);
    lastParsed = res;

    if (autoCommitIfComplete && res.complete) {
      overlay.remove();
      mmCommitVoiceResult(res, { isPopup });
      return;
    }

    previewEl.hidden = false;
    if (res.intent === 'todo') {
      previewEl.innerHTML =
        '<strong>Terdeteksi: Batch To-Do (' + res.items.length + ' item)</strong>' +
        res.items.map((it, i) => '<div>' + (i + 1) + '. <b>' + safe(it.name) + '</b>' + (it.start ? ' · ' + it.start.replace(':', '.') + (it.end ? '–' + it.end.replace(':', '.') : '') + ' WIB' : '') + '</div>').join('') +
        '<div class="mm-voice-switchers">' +
          '<button type="button" class="mm-pill-btn" data-sw="agenda">Ubah jadi Agenda</button>' +
          '<button type="button" class="mm-pill-btn" data-sw="alarm">Ubah jadi Alarm</button>' +
        '</div>';
    } else if (res.intent === 'alarm') {
      previewEl.innerHTML =
        '<strong>Terdeteksi: ' + (res.routine ? 'Alarm Rutin' : 'Alarm Sekali Pakai') + '</strong>' +
        '<div>Label: <b>' + safe(res.title) + '</b> · Jam: <b>' + (res.time ? res.time.replace(':', '.') : 'Belum disebut — lengkapi jam') + '</b>' + (!res.routine && res.date ? ' · Tanggal: <b>' + safe(res.date) + '</b>' : '') + '</div>' +
        '<div class="mm-voice-switchers">' +
          '<button type="button" class="mm-pill-btn" data-sw="agenda">Ubah jadi Agenda</button>' +
          '<button type="button" class="mm-pill-btn" data-sw="todo">Ubah jadi To-Do</button>' +
        '</div>';
    } else {
      const gname = groupBy(res.groupId)?.name || 'Umum';
      previewEl.innerHTML =
        '<strong>Terdeteksi: Agenda (' + safe(gname) + (res.priority === 'high' ? ' · Penting' : '') + ')</strong>' +
        '<div>Judul: <b>' + safe(res.title) + '</b></div>' +
        '<div>Waktu: <b>' + safe(res.date) + ' · ' + (res.time ? res.time.replace(':', '.') : 'Jam belum disebut') + '</b>' + (res.place ? ' · Lokasi: ' + safe(res.place) : '') + '</div>' +
        '<div class="mm-voice-switchers">' +
          '<button type="button" class="mm-pill-btn" data-sw="alarm">Ubah jadi Alarm</button>' +
          '<button type="button" class="mm-pill-btn" data-sw="todo">Ubah jadi To-Do</button>' +
        '</div>';
    }
    previewEl.querySelectorAll('[data-sw]').forEach(b => {
      b.onclick = () => {
        currentMode = b.dataset.sw;
        $('mmVoiceTitle').textContent = modeLabels[currentMode];
        renderPreview(false);
      };
    });
    } catch (err) { /* renderPreview_err_guard */
      console.error('Smart Voice error:', err);
      hintEl.textContent = 'Terjadi kendala membaca kalimat: ' + (err?.message || err);
    }
  }

  function startSpeech() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      hintEl.textContent = 'Browser belum mendukung Speech API. Ketik perintah langsung di kotak bawah.';
      return;
    }
    try {
      recog = new SR();
      recog.lang = 'id-ID';
      recog.interimResults = true;
      recog.continuous = false;
      listening = true;
      orb.classList.add('listening');
      hintEl.textContent = 'Mendengarkan… silakan bicara sekarang.';
      recog.onresult = ev => {
        let transcript = '';
        for (let i = 0; i < ev.results.length; i++) transcript += ev.results[i][0].transcript;
        txtEl.value = transcript.trim();
        if (ev.results[ev.results.length - 1].isFinal) {
          listening = false;
          orb.classList.remove('listening');
          hintEl.textContent = 'Ucapan diterima!';
          renderPreview(true);
        }
      };
      recog.onerror = () => {
        listening = false;
        orb.classList.remove('listening');
        hintEl.textContent = 'Suara belum tertangkap. Ketuk mikrofon atau ketik manual.';
      };
      recog.onend = () => { listening = false; orb.classList.remove('listening'); };
      recog.start();
    } catch {
      hintEl.textContent = 'Ketuk mikrofon untuk mulai bicara atau ketik manual.';
    }
  }

  orb.onclick = () => {
    if (listening && recog) { try { recog.stop(); } catch {} return; }
    startSpeech();
  };
  txtEl.oninput = () => renderPreview(false);
  $('mmVoiceAnalyze').onclick = () => renderPreview(false);
  $('mmVoiceSave').onclick = () => {
    if (!txtEl.value.trim()) return notify('Isi atau ucapkan perintah terlebih dahulu.');
    const res = lastParsed || mmAnalyzeSmartVoice(txtEl.value.trim(), currentMode);
    if (!res.complete && res.intent === 'agenda' && !res.time) {
      // Open native Agenda editor prefilled so user can pick the clock
      overlay.remove();
      edit();
      draft.title = res.title;
      draft.date = res.date || TODAY;
      draft.group = res.groupId || '';
      draft.place = res.place || '';
      draft.notes = res.notes || '';
      draft.priority = res.priority || 'normal';
      formMsg = 'Jam belum disebut — pilih jam lalu simpan.';
      form();
      return;
    }
    if (!res.complete && res.intent === 'alarm' && !res.time) {
      overlay.remove();
      mmOpenAlarmEditor('', { time: '06:00', label: res.title, routine: res.routine, days: res.days });
      return;
    }
    overlay.remove();
    mmCommitVoiceResult(res, { isPopup });
  };
  $('mmVoiceClose').onclick = () => {
    if (recog) try { recog.stop(); } catch {}
    overlay.remove();
    if (isPopup) try { window.close(); } catch {}
  };

  if (autoStart) startSpeech();
}

// Auto-launch Pop-up Voice Mode when opened via Laptop Shortcut (?action=voice&popup=1)
window.addEventListener('DOMContentLoaded', () => {
  const sp = new URLSearchParams(location.search);
  if (sp.get('action') === 'voice') {
    const isPopup = sp.get('popup') === '1';
    if (isPopup) document.body.classList.add('mm-popup-voice-mode');
    setTimeout(() => mmOpenSmartVoice({ mode: sp.get('modeVoice') || 'auto', autoStart: true, isPopup }), 280);
  }
});
