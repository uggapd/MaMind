/* MaMind v0.8.1 — Smart Voice v2 (Natural Parser, Smart Future Guard, 4s Auto-Pause Card & Time Pills) */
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
  for (const g of visible(catalog)) {
    if (new RegExp('\\b' + wordsFor(g.name) + '\\b', 'i').test(low)) return g.id;
  }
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

function mmPad2(n) {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function mmFormatIsoDate(d) {
  return d.getFullYear() + '-' + mmPad2(d.getMonth() + 1) + '-' + mmPad2(d.getDate());
}

function mmFormatIsoTime(d) {
  return mmPad2(d.getHours()) + ':' + mmPad2(d.getMinutes());
}

function mmIndonesianWordsToDigits(raw) {
  let s = String(raw || '');
  const mapTens = {
    'tiga puluh': '30', 'dua puluh lima': '25', 'dua puluh': '20',
    'lima belas': '15', 'empat belas': '14', 'tiga belas': '13', 'dua belas': '12',
    'sebelas': '11', 'sepuluh': '10', 'sembilan': '9', 'delapan': '8',
    'tujuh': '7', 'enam': '6', 'lima': '5', 'empat': '4', 'tiga': '3', 'dua': '2', 'satu': '1'
  };
  for (const [word, num] of Object.entries(mapTens)) {
    s = s.replace(new RegExp('\\b' + word + '\\b(?=\\s*(?:hari|minggu|bulan|jam|menit|kurang|lewat|lebih|pagi|siang|sore|malam|subuh))', 'gi'), num);
    s = s.replace(new RegExp('(?<=\\b(?:jam|pukul|setengah)\\s+)' + word + '\\b', 'gi'), num);
  }
  return s;
}

function mmNormalizeCasualIndonesian(raw) {
  let s = mmIndonesianWordsToDigits(String(raw || '').trim().replace(/\s+/g, ' '));
  s = s.replace(/\bseminggu\s+lagi\b/gi, '1 minggu lagi');
  s = s.replace(/\bsebulan\s+lagi\b/gi, '1 bulan lagi');
  s = s.replace(/\bsehari\s+lagi\b/gi, '1 hari lagi');
  s = s.replace(/\bsejam\s+lagi\b/gi, '1 jam lagi');
  s = s.replace(/\bsetengah\s+jam\b/gi, '30 menit');
  s = s.replace(/\bseperempat\s+jam\b/gi, '15 menit');
  s = s.replace(/\bmalem\b/gi, 'malam');
  s = s.replace(/\bmalam minggu\b/gi, 'hari sabtu jam 20.00');
  s = s.replace(/\bmalam jum'?at\b/gi, 'hari kamis jam 20.00');
  s = s.replace(/\bsubuh\b/gi, m => /habis|ba'?da|sebelum|sholat/i.test(s) ? m : 'pagi');
  return s;
}

function mmResolvePrayerOffset(text) {
  const m = /\b(habis|ba'?da|setelah|sebelum)\s+(?:sholat\s+)?(subuh|dzuhur|zuhur|ashar|asar|maghrib|magrib|isya)\b/i.exec(text);
  if (!m) return null;
  const rel = m[1].toLowerCase();
  const rawName = m[2].toLowerCase();
  const mapName = { subuh: 'Subuh', dzuhur: 'Dzuhur', zuhur: 'Dzuhur', ashar: 'Ashar', asar: 'Ashar', maghrib: 'Maghrib', magrib: 'Maghrib', isya: 'Isya' };
  const pname = mapName[rawName];
  const times = typeof mmTodaySholatTimes === 'function' ? mmTodaySholatTimes() : {};
  if (!times[pname]) return null;
  const [h, min] = times[pname].split(':').map(Number);
  const delta = rel === 'sebelum' ? -10 : 10;
  const total = ((h * 60 + min + delta) + 1440) % 1440;
  const hhmm = mmPad2(Math.floor(total / 60)) + ':' + mmPad2(total % 60);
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
    if (h < lastHour24 && h + 12 >= lastHour24 && h + 12 <= 23) h += 12;
  }
  return { h: Math.max(0, Math.min(23, h)), m: Math.max(0, Math.min(59, m)) };
}

/* Smart Voice v2: Relative Date/Time & Natural Indonesian Clock Extractor */
function mmExtractRelativeAndNatural(text) {
  const now = new Date(typeof wallClock === 'function' ? wallClock() : Date.now());
  let work = text;
  let relDate = null;
  let relTime = null;
  let guardNote = '';

  // 1. Relative short countdowns: "15 menit lagi", "2 jam lagi", "30 menit lagi"
  const mMin = /\b(\d{1,3})\s*menit\s+lagi\b/i.exec(work);
  if (mMin) {
    const dt = new Date(now.getTime() + Number(mMin[1]) * 60000);
    relDate = mmFormatIsoDate(dt);
    relTime = mmFormatIsoTime(dt);
    work = work.replace(mMin[0], ' ');
  } else {
    const mHr = /\b(\d{1,2})\s*jam\s+lagi\b/i.exec(work);
    if (mHr) {
      const dt = new Date(now.getTime() + Number(mHr[1]) * 3600000);
      relDate = mmFormatIsoDate(dt);
      relTime = mmFormatIsoTime(dt);
      work = work.replace(mHr[0], ' ');
    }
  }

  // 2. Relative days / weeks / months: "30 hari lagi", "2 minggu lagi", "1 bulan lagi"
  const mDay = /\b(\d{1,3})\s*hari\s+lagi\b/i.exec(work);
  if (mDay) {
    const dt = new Date(now);
    dt.setDate(dt.getDate() + Number(mDay[1]));
    relDate = mmFormatIsoDate(dt);
    work = work.replace(mDay[0], ' ');
  } else {
    const mWk = /\b(\d{1,2})\s*minggu\s+lagi\b/i.exec(work);
    if (mWk) {
      const dt = new Date(now);
      dt.setDate(dt.getDate() + Number(mWk[1]) * 7);
      relDate = mmFormatIsoDate(dt);
      work = work.replace(mWk[0], ' ');
    } else {
      const mMo = /\b(\d{1,2})\s*bulan\s+lagi\b/i.exec(work);
      if (mMo) {
        const dt = new Date(now);
        dt.setMonth(dt.getMonth() + Number(mMo[1]));
        relDate = mmFormatIsoDate(dt);
        work = work.replace(mMo[0], ' ');
      }
    }
  }

  // 3. Natural Indonesian clock: "jam setengah 8", "jam 7 kurang seperempat", "jam 7 lewat 15"
  if (!relTime) {
    const mSet = /\b(?:jam|pukul)?\s*setengah\s+(\d{1,2})\s*(pagi|siang|sore|malam|subuh)?\b/i.exec(work);
    if (mSet) {
      const t = mmParseClockToken(mSet[1], 0, true, mSet[2], null);
      relTime = mmPad2(t.h) + ':' + mmPad2(t.m);
      work = work.replace(mSet[0], ' ');
    }
  }
  if (!relTime) {
    const mKurang = /\b(?:jam|pukul)\s+(\d{1,2})\s*(kurang|lewat|lebih)\s*(seperempat|setengah|\d{1,2})\s*(?:menit)?\s*(pagi|siang|sore|malam|subuh)?\b/i.exec(work);
    if (mKurang) {
      let base = mmParseClockToken(mKurang[1], 0, false, mKurang[4], null);
      let mins = /seperempat/i.test(mKurang[3]) ? 15 : (/setengah/i.test(mKurang[3]) ? 30 : Number(mKurang[3]));
      let total = base.h * 60 + (/kurang/i.test(mKurang[2]) ? -mins : mins);
      total = ((total % 1440) + 1440) % 1440;
      relTime = mmPad2(Math.floor(total / 60)) + ':' + mmPad2(total % 60);
      work = work.replace(mKurang[0], ' ');
    }
  }

  // 4. Explicit Indonesian date with year (to catch speech-to-text year typos like 2007 -> 2027)
  const monthMap = {
    januari: 1, jan: 1, februari: 2, feb: 2, maret: 3, mar: 3, april: 4, apr: 4,
    mei: 5, juni: 6, jun: 6, juli: 7, jul: 7, agustus: 8, agu: 8, agt: 8,
    september: 9, sep: 9, oktober: 10, okt: 10, november: 11, nov: 11, desember: 12, des: 12
  };
  const monthRe = new RegExp('\\b(?:tanggal\\s+)?(\\d{1,2})\\s+(' + Object.keys(monthMap).join('|') + ')(?:\\s+(\\d{4}))?\\b', 'i');
  const mExp = monthRe.exec(work);
  if (mExp && !relDate) {
    const dNum = Math.max(1, Math.min(31, Number(mExp[1])));
    const mNum = monthMap[mExp[2].toLowerCase()];
    const curY = now.getFullYear();
    let yNum = mExp[3] ? Number(mExp[3]) : curY;
    if (mExp[3] && yNum < curY) {
      const origY = yNum;
      // Correct decade speech-to-text typos like 2007 -> 2027 or 2017 -> 2027
      const candidate = Math.floor(curY / 10) * 10 + (yNum % 10);
      yNum = candidate >= curY ? candidate : curY + 1;
      guardNote = 'Tahun dikoreksi otomatis (' + origY + ' → ' + yNum + ')';
    }
    const dt = new Date(yNum, mNum - 1, dNum);
    const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (dt < todayMid) {
      dt.setFullYear(dt.getFullYear() + 1);
      if (!guardNote) guardNote = 'Tanggal sudah lewat, digeser ke ' + dt.getFullYear();
    }
    relDate = mmFormatIsoDate(dt);
    work = work.replace(mExp[0], ' ');
  }

  return { work: work.replace(/\s+/g, ' ').trim(), relDate, relTime, guardNote };
}

/* Smart Future Guard for any ISO date string returned by base parser */
function mmApplyFutureGuard(isoDate, existingNote = '') {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return { date: isoDate, guardNote: existingNote };
  const now = new Date(typeof wallClock === 'function' ? wallClock() : Date.now());
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = isoDate.split('-').map(Number);
  let targetY = y;
  let note = existingNote;
  const curY = now.getFullYear();

  if (targetY < curY) {
    const candidate = Math.floor(curY / 10) * 10 + (targetY % 10);
    targetY = candidate >= curY ? candidate : curY;
    note = note || ('Tahun dikoreksi otomatis (' + y + ' → ' + targetY + ')');
  }
  const dt = new Date(targetY, m - 1, d);
  if (dt < todayMid) {
    dt.setFullYear(dt.getFullYear() + 1);
    note = note || ('Tanggal sudah lewat, digeser ke ' + dt.getFullYear());
  }
  return { date: mmFormatIsoDate(dt), guardNote: note };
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
      start = mmPad2(s.h) + ':' + mmPad2(s.m);
      end = mmPad2(e.h) + ':' + mmPad2(e.m);
      clause = clause.replace(rm[0], ' ');
    } else {
      const sm = singleRe.exec(clause);
      if (sm) {
        const s = mmParseClockToken(sm[2], sm[3], !!sm[1], sm[4], lastH);
        lastH = s.h;
        start = mmPad2(s.h) + ':' + mmPad2(s.m);
        clause = clause.replace(sm[0], ' ');
      }
    }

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

  const hasRange = /(?:jam|pukul)\s+(?:setengah\s+)?\d{1,2}[^\n]{0,18}(?:sampai|s\.?d\.?|-|–|hingga)\s*(?:jam|pukul)?\s*(?:setengah\s+)?\d{1,2}/i.test(norm);
  const hasMultiClause = /\b(?:lalu|terus|habis itu|kemudian|setelah itu)\b/i.test(norm);
  const explicitTodo = /\b(?:to[\s-]?do|todo)\b/i.test(low);

  if (forcedMode === 'todo' || explicitTodo || (forcedMode === 'auto' && hasRange && (hasMultiClause || !/\b(?:rapat|kuliah|ujian|deadline|tenggat|ketemu|janji)\b/i.test(low)))) {
    const batch = mmParseBatchTodos(original);
    if (batch.length) return { intent: 'todo', items: batch, complete: true, raw: original };
  }

  let workText = norm;
  const prayerTime = mmResolvePrayerOffset(workText);
  if (prayerTime) workText = workText.replace(prayerTime.matched, ' ');

  const nat = mmExtractRelativeAndNatural(workText);
  workText = nat.work;

  let place = '';
  const locM = /\bdi\s+([A-Za-z0-9\s.'-]{2,36}?)(?=\s*(?:,|jam\b|pukul\b|besok\b|lusa\b|hari\b|bawa\b|catatan\b|$))/i.exec(workText);
  if (locM && !/^(?:rumah|sini|sana|atas|bawah|dalam)$/i.test(locM[1].trim())) {
    place = locM[1].trim();
  }

  let notes = '';
  const noteM = /\b(?:catatan[:\s]+|jangan lupa bawa\s+|bawa\s+)([^,.]+)$/i.exec(workText);
  if (noteM) notes = noteM[0].trim();

  const isDeadline = /\b(?:deadline(?:nya)?|tenggat(?:nya)?|dl)\b/i.test(low);
  const priority = /\b(?:wajib|penting|urgent|jangan sampai lupa|deadline|tenggat)\b/i.test(low) ? 'high' : 'normal';

  const isRoutine = /\b(?:tiap|setiap|rutin)\b/i.test(low);
  const isShortCountdown = /\b(?:\d+|se|setengah|seperempat)\s*(?:menit|jam)\s+lagi\b/i.test(norm);
  const isWakeOrNap = /\b(?:bangun(?:in|kan)?|power\s*nap|alarm|setel\s+alarm|pasang\s+alarm)\b/i.test(low);

  let intent = forcedMode !== 'auto' ? forcedMode : 'agenda';
  if (forcedMode === 'auto') {
    if (isWakeOrNap || (isShortCountdown && !isDeadline) || (isRoutine && !/\b(?:kuliah|rapat|tugas|deadline|ujian|kuis)\b/i.test(low))) {
      intent = 'alarm';
    }
  }

  const parsed = mmSafeParseLine(workText);
  const rawDate = nat.relDate || parsed.date || TODAY;
  const guarded = mmApplyFutureGuard(rawDate, nat.guardNote);
  let date = guarded.date || TODAY;
  let time = prayerTime ? prayerTime.hhmm : (nat.relTime || parsed.time || '');

  if (intent === 'agenda' && isDeadline && !time) {
    time = '23:59';
  }

  let title = (parsed.title || workText || original)
    .replace(/^(?:tolong\s+)?(?:ingetin|ingatkan|bangunin|bangunkan|catat(?:kan)?|jadwalkan|pasang(?:kan)?\s+alarm|setel\s+alarm|buat(?:kan)?\s+(?:agenda|alarm)|aku\s+mau)\s*(?:aku|saya|dong)?\s*(?:buat|untuk)?\s*/i, '')
    .replace(/\b(?:tiap hari|setiap hari|rutin|wajib|urgent|nanti\s+(?:pagi|siang|sore|malam)|malam\s+ini|hari\s+ini|besok|lusa)\b/gi, ' ')
    .replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!title) title = intent === 'alarm' ? (/\bbangun/i.test(original) ? 'Bangun tidur' : 'Alarm MaMind') : 'Agenda Baru';
  title = title.charAt(0).toLocaleUpperCase('id') + title.slice(1);

  const groupId = intent === 'agenda' ? (parsed.group || mmGuessGroupId(original)) : '';

  if (forcedMode === 'auto' && intent === 'agenda' && !time && !isDeadline && !nat.relDate && !parsed.date) {
    return { intent: 'todo', items: [{ name: title, start: '', end: '', zone: 'WIB' }], complete: true, raw: original };
  }

  const dayMap = { minggu: 0, senin: 1, selasa: 2, rabu: 3, kamis: 4, jumat: 5, sabtu: 6 };
  const days = [];
  for (const [dn, idx] of Object.entries(dayMap)) {
    if (new RegExp('\\b' + dn + '\\b', 'i').test(low)) days.push(idx);
  }

  const isAllDay = intent === 'agenda' && !time;

  return {
    intent,
    title,
    date,
    time: time || '',
    allDay: isAllDay,
    guardNote: guarded.guardNote || '',
    groupId,
    priority,
    place,
    notes,
    routine: isRoutine,
    days: days.length ? days : [0, 1, 2, 3, 4, 5, 6],
    complete: intent === 'alarm' ? !!(title && time) : !!title,
    raw: original
  };
}

function mmCommitVoiceResult(res, { isPopup = false } = {}) {
  if (navigator.vibrate) try { navigator.vibrate(14); } catch {}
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
    const isAllDay = !res.time || !!res.allDay;
    const dueTime = isAllDay ? '07:00' : res.time;
    const due = (res.date || TODAY) + 'T' + dueTime;
    const prof = chooseProfile({ group: res.groupId, type: '' });
    const t = {
      id: createId(),
      title: res.title,
      group: res.groupId || '',
      type: '',
      due,
      allDay: isAllDay,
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
      history: [{ text: 'Dibuat via Smart Voice' + (isAllDay ? ' (Sepanjang hari)' : ''), when: new Date(wallClock()).toISOString().slice(0, 16) }],
      done: false,
      cancel: false,
      scheduledAt: Date.now()
    };
    tasks.push(t);
    if (persist()) {
      render();
      if (hosted) scheduleSync(0);
      const dueLabel = isAllDay ? (sdate(res.date || TODAY) + ' · Sepanjang hari') : shortDue(t);
      undoNotice('Agenda "' + t.title + '" disimpan · ' + dueLabel, () => {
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
  let autoTimer = null;
  let autoPaused = false;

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
      '<textarea class="mm-voice-input" id="mmVoiceText" placeholder="Contoh: Bangunin aku jam setengah 6 besok / 2 minggu lagi kumpul proyek / Jam 7 kurang seperempat kuliah"></textarea>' +
      '<div class="mm-voice-preview" id="mmVoicePreview" hidden></div>' +
      '<div class="row mm-sv-footer-row" id="mmVoiceFooterRow" style="justify-content:flex-end">' +
        '<button type="button" class="secondary" id="mmVoiceAnalyze">Pratinjau</button>' +
        '<button type="button" class="primary" id="mmVoiceSave">Simpan</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(overlay);

  const orb = $('mmVoiceOrb');
  const txtEl = $('mmVoiceText');
  const previewEl = $('mmVoicePreview');
  const hintEl = $('mmVoiceHint');

  function stopAutoSave(markPaused = true) {
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    if (markPaused) {
      autoPaused = true;
      const bar = previewEl.querySelector('.mm-sv-progress-fill');
      if (bar) bar.classList.add('paused');
    }
  }

  function startAutoSave4s() {
    stopAutoSave(false);
    autoPaused = false;
    const bar = previewEl.querySelector('.mm-sv-progress-fill');
    if (bar) {
      bar.classList.remove('paused', 'running');
      void bar.offsetWidth;
      bar.classList.add('running');
    }
    autoTimer = setTimeout(() => {
      if (autoPaused || !lastParsed) return;
      if (lastParsed.intent === 'alarm' && !lastParsed.time) return;
      commitNow();
    }, 4000);
  }

  function openManualEditor(res) {
    stopAutoSave(true);
    overlay.remove();
    if (res.intent === 'alarm') {
      mmOpenAlarmEditor('', { time: res.time || '06:00', date: res.date || '', label: res.title, routine: res.routine, days: res.days });
      return;
    }
    if (res.intent === 'agenda') {
      edit();
      draft.title = res.title;
      draft.date = res.date || TODAY;
      if (res.time) draft.time = res.time;
      draft.group = res.groupId || '';
      draft.place = res.place || '';
      draft.notes = res.notes || '';
      draft.priority = res.priority || 'normal';
      formMsg = res.time ? 'Sesuaikan detail agenda lalu simpan.' : 'Jam belum dipilih — pilih jam atau biarkan Sepanjang hari.';
      form();
    }
  }

  function commitNow() {
    stopAutoSave(true);
    if (!txtEl.value.trim()) return notify('Isi atau ucapkan perintah terlebih dahulu.');
    const res = lastParsed || mmAnalyzeSmartVoice(txtEl.value.trim(), currentMode);
    if (res.intent === 'alarm' && !res.time) {
      openManualEditor(res);
      return;
    }
    overlay.remove();
    mmCommitVoiceResult(res, { isPopup });
  }

  function renderPreview(startCountdown = false, keepParsed = null) {
    try {
      const raw = txtEl.value.trim();
      if (!raw) { stopAutoSave(true); previewEl.hidden = true; lastParsed = null; return; }
      const res = keepParsed || mmAnalyzeSmartVoice(raw, currentMode);
      lastParsed = res;

      previewEl.hidden = false;
      const canAutoSave = startCountdown && (res.intent !== 'alarm' || !!res.time);
      const barHtml = canAutoSave
        ? '<div class="mm-sv-progress-track"><div class="mm-sv-progress-fill"></div></div>'
        : '';
      const guardHtml = res.guardNote
        ? '<div class="mm-sv-guard-badge">' + safe(res.guardNote) + '</div>'
        : '';

      let bodyHtml = '';
      if (res.intent === 'todo') {
        bodyHtml =
          '<strong>Terdeteksi: Batch To-Do (' + res.items.length + ' item)</strong>' +
          res.items.map((it, i) => '<div>' + (i + 1) + '. <b>' + safe(it.name) + '</b>' + (it.start ? ' · ' + it.start.replace(':', '.') + (it.end ? '–' + it.end.replace(':', '.') : '') + ' WIB' : '') + '</div>').join('') +
          '<div class="mm-voice-switchers">' +
            '<button type="button" class="mm-pill-btn" data-sw="agenda">Ubah jadi Agenda</button>' +
            '<button type="button" class="mm-pill-btn" data-sw="alarm">Ubah jadi Alarm</button>' +
          '</div>';
      } else if (res.intent === 'alarm') {
        bodyHtml =
          '<strong>Terdeteksi: ' + (res.routine ? 'Alarm Rutin' : 'Alarm Sekali Pakai') + '</strong>' +
          guardHtml +
          '<div>Label: <b>' + safe(res.title) + '</b> · Jam: <b>' + (res.time ? res.time.replace(':', '.') : 'Belum disebut') + '</b>' + (!res.routine && res.date ? ' · Tanggal: <b>' + safe(sdate(res.date)) + '</b>' : '') + '</div>' +
          '<div class="mm-voice-switchers">' +
            '<button type="button" class="mm-pill-btn" data-sw="agenda">Ubah jadi Agenda</button>' +
            '<button type="button" class="mm-pill-btn" data-sw="todo">Ubah jadi To-Do</button>' +
          '</div>';
      } else {
        const gname = groupBy(res.groupId)?.name || 'Umum';
        const timeText = res.time ? res.time.replace(':', '.') : 'Sepanjang hari';
        const needsTimePills = !res.time || !!res._showTimePills;
        const pillsHtml = needsTimePills
          ? '<div class="mm-sv-time-pills">' +
              '<button type="button" class="mm-sv-pill' + (res.time === '07:00' && !res.allDay ? ' active' : '') + '" data-pick-time="07:00">Pagi (07.00)</button>' +
              '<button type="button" class="mm-sv-pill' + (res.time === '13:00' ? ' active' : '') + '" data-pick-time="13:00">Siang (13.00)</button>' +
              '<button type="button" class="mm-sv-pill' + (res.time === '19:00' ? ' active' : '') + '" data-pick-time="19:00">Malam (19.00)</button>' +
              '<button type="button" class="mm-sv-pill" data-pick-manual="1">Pilih jam sendiri</button>' +
            '</div>' +
            '<div class="mm-sv-manual-wrap" id="mmSvManualWrap" hidden>' +
              '<input type="time" class="mm-sv-manual-time" id="mmSvManualTime" value="' + safe(res.time || '09:00') + '">' +
            '</div>'
          : '';
        bodyHtml =
          '<strong>Terdeteksi: Agenda (' + safe(gname) + (res.priority === 'high' ? ' · Penting' : '') + ')</strong>' +
          guardHtml +
          '<div>Judul: <b>' + safe(res.title) + '</b></div>' +
          '<div>Waktu: <b>' + safe(sdate(res.date)) + ' · ' + safe(timeText) + '</b>' + (res.place ? ' · Lokasi: ' + safe(res.place) : '') + '</div>' +
          pillsHtml +
          '<div class="mm-voice-switchers">' +
            '<button type="button" class="mm-pill-btn" data-sw="alarm">Ubah jadi Alarm</button>' +
            '<button type="button" class="mm-pill-btn" data-sw="todo">Ubah jadi To-Do</button>' +
          '</div>';
      }

      const actionsHtml =
        '<div class="mm-sv-actions">' +
          '<button type="button" class="mm-pill-btn" id="mmSvRetry" title="Rekam ulang">' + ic('Mic') + ' Ulangi</button>' +
          (res.intent !== 'todo' ? '<button type="button" class="mm-pill-btn" id="mmSvEdit">Edit</button>' : '') +
          '<button type="button" class="mm-pill-btn active" id="mmSvConfirm">Simpan</button>' +
        '</div>';

      previewEl.innerHTML = barHtml + bodyHtml + actionsHtml;

      // Auto-pause countdown the moment user touches or interacts with preview card
      previewEl.onpointerdown = () => stopAutoSave(true);

      previewEl.querySelectorAll('[data-sw]').forEach(b => {
        b.onclick = () => {
          stopAutoSave(true);
          currentMode = b.dataset.sw;
          $('mmVoiceTitle').textContent = modeLabels[currentMode];
          renderPreview(false);
        };
      });

      previewEl.querySelectorAll('[data-pick-time]').forEach(b => {
        b.onclick = () => {
          stopAutoSave(true);
          if (navigator.vibrate) try { navigator.vibrate(10); } catch {}
          res.time = b.dataset.pickTime;
          res.allDay = false;
          res._showTimePills = true;
          renderPreview(false, res);
        };
      });

      const manualBtn = previewEl.querySelector('[data-pick-manual]');
      const manualWrap = $('mmSvManualWrap');
      const manualInp = $('mmSvManualTime');
      if (manualBtn && manualWrap && manualInp) {
        manualBtn.onclick = () => {
          stopAutoSave(true);
          manualWrap.hidden = false;
          manualInp.focus();
        };
        manualInp.onchange = () => {
          stopAutoSave(true);
          if (manualInp.value) {
            res.time = manualInp.value;
            res.allDay = false;
            res._showTimePills = true;
            renderPreview(false, res);
          }
        };
      }

      const retryBtn = $('mmSvRetry');
      if (retryBtn) retryBtn.onclick = () => { stopAutoSave(true); txtEl.value = ''; previewEl.hidden = true; lastParsed = null; startSpeech(); };
      const editBtn = $('mmSvEdit');
      if (editBtn) editBtn.onclick = () => openManualEditor(res);
      const confirmBtn = $('mmSvConfirm');
      if (confirmBtn) confirmBtn.onclick = () => commitNow();

      if (canAutoSave) startAutoSave4s();
    } catch (err) { /* renderPreview_err_guard */
      console.error('Smart Voice error:', err);
      hintEl.textContent = 'Terjadi kendala membaca kalimat: ' + (err?.message || err);
    }
  }

  function startSpeech() {
    stopAutoSave(true);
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
          hintEl.textContent = 'Ucapan diterima — otomatis tersimpan dalam 4 detik (ketuk kartu untuk jeda).';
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
    stopAutoSave(true);
    if (listening && recog) { try { recog.stop(); } catch {} return; }
    startSpeech();
  };
  txtEl.oninput = () => { stopAutoSave(true); renderPreview(false); };
  $('mmVoiceAnalyze').onclick = () => { stopAutoSave(true); renderPreview(false); };
  $('mmVoiceSave').onclick = () => commitNow();
  $('mmVoiceClose').onclick = () => {
    stopAutoSave(true);
    if (recog) try { recog.stop(); } catch {}
    overlay.remove();
    if (isPopup) try { window.close(); } catch {}
  };

  if (autoStart) startSpeech();
}

window.addEventListener('DOMContentLoaded', () => {
  const sp = new URLSearchParams(location.search);
  if (sp.get('action') === 'voice') {
    const isPopup = sp.get('popup') === '1';
    if (isPopup) document.body.classList.add('mm-popup-voice-mode');
    setTimeout(() => mmOpenSmartVoice({ mode: sp.get('modeVoice') || 'auto', autoStart: true, isPopup }), 280);
  }
});
