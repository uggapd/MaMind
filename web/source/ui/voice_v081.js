/* MaMind v1.0.1 — Smart Voice v2.1 (Dropdown Kategori, Native Speech Fallback, Clean UI) */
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
  s = s.replace(/\bsemenit\s+lagi\b/gi, '1 menit lagi');
  s = s.replace(/\bsebentar\s+lagi\b/gi, '5 menit lagi');
  s = s.replace(/\b(\d{1,2})\s+setengah\s+jam\s+lagi\b/gi, (_, h) => h + ' jam 30 menit lagi');
  s = s.replace(/\bsatu\s+setengah\s+jam\s+lagi\b/gi, '1 jam 30 menit lagi');
  s = s.replace(/\bsetengah\s+jam\b/gi, '30 menit');
  s = s.replace(/\bseperempat\s+jam\b/gi, '15 menit');
  s = s.replace(/\b(\d{1,3})\s*mnt\b/gi, '$1 menit');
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

function mmExtractRelativeAndNatural(text) {
  // IMPORTANT: Use real local Date() — wallClock() in core.js is already UTC-shifted (+7h in WIB)!
  const now = new Date();
  let work = text;
  let relDate = null;
  let relTime = null;
  let guardNote = '';

  const mHrMin = /\b(?:dalam\s+)?(\d{1,2})\s*jam\s+(\d{1,2})\s*menit(?:\s+lagi)?\b/i.exec(work);
  if (mHrMin && (/\blagi\b/i.test(mHrMin[0]) || /\bdalam\b/i.test(mHrMin[0]))) {
    const dt = new Date(now.getTime() + (Number(mHrMin[1]) * 60 + Number(mHrMin[2])) * 60000);
    relDate = mmFormatIsoDate(dt);
    relTime = mmFormatIsoTime(dt);
    work = work.replace(mHrMin[0], ' ');
  } else {
    const mMin = /\b(?:dalam\s+)?(\d{1,3})\s*menit\s+lagi\b|\bdalam\s+(\d{1,3})\s*menit\b/i.exec(work);
    if (mMin) {
      const mins = Number(mMin[1] || mMin[2]);
      const dt = new Date(now.getTime() + mins * 60000);
      relDate = mmFormatIsoDate(dt);
      relTime = mmFormatIsoTime(dt);
      work = work.replace(mMin[0], ' ');
    } else {
      const mHr = /\b(?:dalam\s+)?(\d{1,2})\s*jam\s+lagi\b|\bdalam\s+(\d{1,2})\s*jam\b/i.exec(work);
      if (mHr) {
        const hrs = Number(mHr[1] || mHr[2]);
        const dt = new Date(now.getTime() + hrs * 3600000);
        relDate = mmFormatIsoDate(dt);
        relTime = mmFormatIsoTime(dt);
        work = work.replace(mHr[0], ' ');
      }
    }
  }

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
      const candidate = Math.floor(curY / 10) * 10 + (yNum % 10);
      yNum = candidate >= curY ? candidate : curY + 1;
      guardNote = 'Tahun: ' + origY + ' → ' + yNum;
    }
    const dt = new Date(yNum, mNum - 1, dNum);
    const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (dt < todayMid) {
      dt.setFullYear(dt.getFullYear() + 1);
      if (!guardNote) guardNote = 'Digeser ke ' + dt.getFullYear();
    }
    relDate = mmFormatIsoDate(dt);
    work = work.replace(mExp[0], ' ');
  }

  return { work: work.replace(/\s+/g, ' ').trim(), relDate, relTime, guardNote };
}

function mmApplyFutureGuard(isoDate, existingNote = '') {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return { date: isoDate, guardNote: existingNote };
  const now = new Date();
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = isoDate.split('-').map(Number);
  let targetY = y;
  let note = existingNote;
  const curY = now.getFullYear();

  if (targetY < curY) {
    const candidate = Math.floor(curY / 10) * 10 + (targetY % 10);
    targetY = candidate >= curY ? candidate : curY;
    note = note || ('Tahun: ' + y + ' → ' + targetY);
  }
  const dt = new Date(targetY, m - 1, d);
  if (dt < todayMid) {
    dt.setFullYear(dt.getFullYear() + 1);
    note = note || ('Digeser ke ' + dt.getFullYear());
  }
  return { date: mmFormatIsoDate(dt), guardNote: note };
}

function mmCleanSpokenTitle(rawTitle, intent, original) {
  let title = String(rawTitle || '').trim();
  const leadRe = /^(?:(?:tolong|coba|nanti|entar|ntar|sebentar)\s+|(?:ingetin|ingatkan|bangunin|bangunkan|catat(?:kan)?|jadwalkan|pasang(?:kan)?\s+alarm|setel\s+alarm|buat(?:kan)?\s+(?:agenda|alarm|jadwal)|tambah(?:kan)?\s+(?:agenda|alarm|jadwal))\s+|(?:aku|saya|gw|gue|kita)\s+|(?:mau|ingin|pengen|pingin|bakal|akan|punya|harus|perlu|ada)\s+|(?:buat|untuk|kalau|kalo|dong|ya|nih|deh)\s+)+/i;
  let prev = '';
  while (title !== prev) {
    prev = title;
    title = title.replace(leadRe, '').trim();
  }
  title = title
    .replace(/\b(?:tiap hari|setiap hari|rutin|wajib|urgent|nanti\s+(?:pagi|siang|sore|malam)|malam\s+ini|hari\s+ini|besok|lusa)\b/gi, ' ')
    .replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!title) title = intent === 'alarm' ? (/\bbangun/i.test(original) ? 'Bangun tidur' : 'Alarm') : 'Agenda Baru';
  return title.charAt(0).toLocaleUpperCase('id') + title.slice(1);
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
  const isWakeOrNap = /\b(?:bangun(?:in|kan)?|power\s*nap|tidur\s+siang|alarm|setel\s+alarm|pasang\s+alarm)\b/i.test(low);
  const hasAgendaCue = isDeadline || /\b(?:ujian|uts|uas|kuis|kuliah|kelas|rapat|kumpul|praktikum|presentasi|tugas|tubes|lomba|sekolah|kampus|berangkat|keluar|main|ketemu|janji|meeting|acara|seminar|bimbingan|pesan|beli|bayar|kirim|daftar|belajar|nugas|kerpok|kerkom|agenda|jadwal|ada|mau)\b/i.test(low);

  let intent = forcedMode !== 'auto' ? forcedMode : 'agenda';
  if (forcedMode === 'auto') {
    if (isWakeOrNap || (isRoutine && !hasAgendaCue)) {
      intent = 'alarm';
    }
  }

  const parsed = mmSafeParseLine(workText);
  const localToday = mmFormatIsoDate(new Date());
  const rawDate = nat.relDate || parsed.date || localToday;
  const guarded = mmApplyFutureGuard(rawDate, nat.guardNote);
  let date = guarded.date || localToday;
  let time = prayerTime ? prayerTime.hhmm : (nat.relTime || parsed.time || '');

  if (intent === 'agenda' && isDeadline && !time) {
    time = '23:59';
  }

  const title = mmCleanSpokenTitle(parsed.title || workText || original, intent, original);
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
  if (typeof mmHaptic === 'function') mmHaptic('tick');
  else if (navigator.vibrate) try { navigator.vibrate(14); } catch {}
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
      undoNotice(res.items.length + ' To-Do disimpan.', () => {
        db.todos = db.todos.filter(t => !addedIds.includes(t.id));
        persist(); render();
      });
    }
  } else if (res.intent === 'alarm') {
    const a = mmAddAlarm({ time: res.time || '06:00', date: res.routine ? '' : (res.date || ''), label: res.title, routine: res.routine, days: res.days, enabled: true });
    render();
    undoNotice('Alarm ' + a.time.replace(':', '.') + ' dipasang.', () => {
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
      alarm: !isAllDay || prof.a.length > 0,
      priority: res.priority || 'normal',
      place: res.place || '',
      notes: res.notes || '',
      checks: [],
      extra: {},
      files: [],
      urls: [],
      history: [{ text: 'Smart Voice', when: new Date(wallClock()).toISOString().slice(0, 16) }],
      done: false,
      cancel: false,
      scheduledAt: Date.now()
    };
    tasks.push(t);
    if (persist()) {
      render();
      if (hosted) scheduleSync(0);
      undoNotice('Agenda "' + t.title + '" disimpan.', () => {
        db.tasks = tasks = tasks.filter(x => x.id !== t.id);
        persist(); render();
      });
    }
  }

  if (isPopup) {
    let titleNode = null;
    let subNode = null;
    const label = res.intent === 'todo'
      ? (res.items.length + ' To-Do tersimpan')
      : (res.intent === 'alarm'
          ? ('Alarm ' + (res.time || '06:00').replace(':', '.') + ' dipasang')
          : ('Agenda "' + res.title + '" tersimpan'));
    try {
      const prevDone = $('mm-popup-done');
      if (prevDone) prevDone.remove();
      const doneEl = document.createElement('div');
      doneEl.id = 'mm-popup-done';
      doneEl.innerHTML =
        '<div class="mm-popup-done-dot">' + ic(res.intent === 'alarm' ? 'AlarmClock' : (res.intent === 'todo' ? 'ListLines' : 'CalendarMinimal')) + '</div>' +
        '<h3 id="mmPopupDoneTitle">Menyinkronkan…</h3>' +
        '<p id="mmPopupDoneSub">' + safe(label) + '</p>';
      document.body.appendChild(doneEl);
      titleNode = $('mmPopupDoneTitle');
      subNode = $('mmPopupDoneSub');
    } catch {}

    const wantsCloud = location.search.includes('mode=google') || (typeof hosted !== 'undefined' && hosted);
    const finishClose = (okCloud) => {
      if (titleNode) titleNode.textContent = okCloud ? 'Tersimpan & tersinkron' : 'Tersimpan';
      if (subNode && !okCloud && wantsCloud) subNode.textContent = label + ' (akan sinkron saat online)';
      setTimeout(() => { try { window.close(); } catch {} }, 750);
    };

    if (!wantsCloud || !navigator.onLine) {
      setTimeout(() => finishClose(false), 650);
    } else {
      let syncTriggered = false;
      const startedAt = Date.now();
      const triggerSyncOnce = () => {
        if (syncTriggered) return;
        syncTriggered = true;
        try { if (typeof scheduleSync === 'function') scheduleSync(0); } catch {}
        let p = null;
        try { if (typeof syncNow === 'function') p = syncNow(); } catch {}
        if (p && typeof p.then === 'function') {
          p.then(() => setTimeout(() => finishClose(true), 350))
           .catch(() => setTimeout(() => finishClose(false), 350));
        } else {
          // Give Firestore transaction enough time to complete before closing the window
          setTimeout(() => finishClose(true), 2400);
        }
      };

      if (typeof hosted !== 'undefined' && hosted) {
        triggerSyncOnce();
      } else {
        const waitAuth = setInterval(() => {
          if (typeof hosted !== 'undefined' && hosted) {
            clearInterval(waitAuth);
            triggerSyncOnce();
          } else if (Date.now() - startedAt > 4200) {
            clearInterval(waitAuth);
            finishClose(false);
          }
        }, 200);
      }
    }
  }
}

function mmOpenSmartVoice({ mode = 'auto', autoStart = true, isPopup = false } = {}) {
  if (typeof window._mmVoiceCleanup === 'function') {
    try { window._mmVoiceCleanup(); } catch {}
  }
  const prev = $('mm-voice-overlay');
  if (prev) prev.remove();

  let currentMode = mode;
  let lastParsed = null;
  let recog = null;
  let listening = false;

  const modeLabels = { auto: 'Smart Voice', alarm: 'Voice Alarm', agenda: 'Voice Agenda', todo: 'Voice To-Do' };
  const overlay = document.createElement('div');
  overlay.id = 'mm-voice-overlay';
  overlay.innerHTML =
    '<div class="mm-voice-card mm-sv-clean">' +
      '<div class="between">' +
        '<div>' +
          '<h3 id="mmVoiceTitle">' + safe(modeLabels[currentMode] || 'Smart Voice') + '</h3>' +
          '<p class="hint" id="mmVoiceHint" style="margin:2px 0 0">Ketuk mikrofon atau ketik.</p>' +
        '</div>' +
        '<button type="button" class="close" id="mmVoiceClose" aria-label="Tutup">' + ic('X') + '</button>' +
      '</div>' +
      '<div class="mm-voice-orb-wrap mm-sv-orb-compact">' +
        '<button type="button" class="mm-voice-orb" id="mmVoiceOrb" aria-label="Mulai bicara">' + ic('Mic') + '</button>' +
      '</div>' +
      '<textarea class="mm-voice-input mm-sv-quote-input" id="mmVoiceText" rows="2" placeholder="Mis. Rapat besok jam 9 / Bangun jam 5"></textarea>' +
      '<div class="mm-voice-preview mm-sv-preview-clean" id="mmVoicePreview" hidden></div>' +
      '<div class="mm-sv-footer-clean" id="mmVoiceFooterRow">' +
        '<button type="button" class="mm-sv-ghost-btn" id="mmVoiceRetry" hidden>' + ic('Mic') + ' Ulangi</button>' +
        '<button type="button" class="mm-sv-ghost-btn" id="mmVoiceEdit" hidden>Edit</button>' +
        '<button type="button" class="primary mm-sv-save-btn" id="mmVoiceSave" disabled>Simpan</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(overlay);

  const orb = $('mmVoiceOrb');
  const txtEl = $('mmVoiceText');
  const previewEl = $('mmVoicePreview');
  const hintEl = $('mmVoiceHint');
  const retryBtn = $('mmVoiceRetry');
  const editBtn = $('mmVoiceEdit');
  const saveBtn = $('mmVoiceSave');

  // Bridge for Android native speech recognizer (Device.speak)
  window._mmVoiceReceive = (words, msg) => {
    listening = false;
    orb.classList.remove('listening');
    if (words) {
      txtEl.value = String(words).trim();
      hintEl.textContent = '';
      renderPreview();
    } else if (msg) {
      hintEl.textContent = msg;
    }
  };

  function cleanupOverlay() {
    if (recog) { try { recog.stop(); } catch {} recog = null; }
    listening = false;
    document.removeEventListener('keydown', onVoiceKeyDown, true);
    if (window._mmVoiceCleanup === cleanupOverlay) window._mmVoiceCleanup = null;
    overlay.remove();
  }
  window._mmVoiceCleanup = cleanupOverlay;

  function openManualEditor(res) {
    cleanupOverlay();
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
      formMsg = '';
      form();
    }
  }

  function commitNow() {
    if (!txtEl.value.trim()) return notify('Ucapkan atau ketik perintah.');
    const res = lastParsed || mmAnalyzeSmartVoice(txtEl.value.trim(), currentMode);
    if (res.intent === 'alarm' && !res.time) {
      openManualEditor(res);
      return;
    }
    cleanupOverlay();
    mmCommitVoiceResult(res, { isPopup });
  }

  function onVoiceKeyDown(e) {
    if (!overlay.isConnected) {
      cleanupOverlay();
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cleanupOverlay();
      if (isPopup) try { window.close(); } catch {}
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && !e.isComposing) {
      const ae = document.activeElement;
      if (ae && (ae.tagName === 'SELECT' || (ae.tagName === 'INPUT' && ae.type === 'time'))) return;
      if (ae && ae.tagName === 'BUTTON' && ae !== saveBtn) return;
      if (!saveBtn.disabled && txtEl.value.trim()) {
        e.preventDefault();
        e.stopPropagation();
        commitNow();
      }
    }
  }
  document.addEventListener('keydown', onVoiceKeyDown, true);

  function renderPreview(keepParsed = null) {
    try {
      const raw = txtEl.value.trim();
      if (!raw) {
        previewEl.hidden = true;
        txtEl.classList.remove('is-compact');
        retryBtn.hidden = true;
        editBtn.hidden = true;
        saveBtn.disabled = true;
        lastParsed = null;
        return;
      }

      const res = keepParsed || mmAnalyzeSmartVoice(raw, currentMode);
      lastParsed = res;

      previewEl.hidden = false;
      txtEl.classList.add('is-compact');
      retryBtn.hidden = false;
      editBtn.hidden = res.intent === 'todo';
      saveBtn.disabled = false;

      const typeSelectHtml =
        '<select class="mm-sv-type-select" id="mmSvTypeSelect" aria-label="Jenis">' +
          '<option value="agenda"' + (res.intent === 'agenda' ? ' selected' : '') + '>Agenda</option>' +
          '<option value="alarm"' + (res.intent === 'alarm' ? ' selected' : '') + '>Alarm</option>' +
          '<option value="todo"' + (res.intent === 'todo' ? ' selected' : '') + '>To-Do</option>' +
        '</select>';

      const guardHtml = res.guardNote
        ? '<div class="mm-sv-guard-badge">' + safe(res.guardNote) + '</div>'
        : '';

      if (res.intent === 'todo') {
        previewEl.innerHTML =
          '<div class="mm-sv-meta-row">' + typeSelectHtml + '<span class="mm-sv-meta-sub">' + res.items.length + ' item</span></div>' +
          '<div class="mm-sv-todo-list">' +
            res.items.map((it, i) =>
              '<div class="mm-sv-todo-item">' + (i + 1) + '. <b>' + safe(it.name) + '</b>' +
              (it.start ? ' <span>· ' + it.start.replace(':', '.') + (it.end ? '–' + it.end.replace(':', '.') : '') + '</span>' : '') +
              '</div>'
            ).join('') +
          '</div>';
      } else if (res.intent === 'alarm') {
        const subMeta = res.routine ? 'Rutin' : 'Sekali';
        const timeStr = res.time ? res.time.replace(':', '.') : 'Pilih jam';
        const dateStr = !res.routine && res.date ? ' · ' + sdate(res.date) : '';
        previewEl.innerHTML =
          '<div class="mm-sv-meta-row">' + typeSelectHtml + '<span class="mm-sv-meta-sub">· ' + safe(subMeta) + '</span></div>' +
          guardHtml +
          '<div class="mm-sv-main-title">' + safe(res.title) + '</div>' +
          '<div class="mm-sv-main-time">' + safe(timeStr + dateStr) + '</div>';
      } else {
        const groupsList = typeof visible === 'function' ? visible(catalog) : [];
        const groupSelectHtml =
          '<select class="mm-sv-group-select" id="mmSvGroupSelect" aria-label="Kategori agenda">' +
            '<option value=""' + (!res.groupId ? ' selected' : '') + '>Umum</option>' +
            groupsList.map(g =>
              '<option value="' + safe(g.id) + '"' + (res.groupId === g.id ? ' selected' : '') + '>' + safe(g.name) + '</option>'
            ).join('') +
          '</select>';
        const prioTag = res.priority === 'high' ? '<span class="mm-sv-meta-sub">· Penting</span>' : '';
        const timeText = res.time ? res.time.replace(':', '.') : 'Sepanjang hari';
        const locText = res.place ? ' · ' + res.place : '';
        const needsTimePills = !res.time || !!res._showTimePills;
        const pillsHtml = needsTimePills
          ? '<div class="mm-sv-time-pills mm-sv-pills-1row">' +
              '<button type="button" class="mm-sv-pill' + (res.time === '07:00' && !res.allDay ? ' active' : '') + '" data-pick-time="07:00">Pagi</button>' +
              '<button type="button" class="mm-sv-pill' + (res.time === '13:00' ? ' active' : '') + '" data-pick-time="13:00">Siang</button>' +
              '<button type="button" class="mm-sv-pill' + (res.time === '19:00' ? ' active' : '') + '" data-pick-time="19:00">Malam</button>' +
              '<button type="button" class="mm-sv-pill" data-pick-manual="1">Atur jam</button>' +
            '</div>' +
            '<div class="mm-sv-manual-wrap" id="mmSvManualWrap" hidden>' +
              '<input type="time" class="mm-sv-manual-time" id="mmSvManualTime" value="' + safe(res.time || '09:00') + '">' +
            '</div>'
          : '';

        previewEl.innerHTML =
          '<div class="mm-sv-meta-row">' + typeSelectHtml + '<span class="mm-sv-meta-sub">·</span>' + groupSelectHtml + prioTag + '</div>' +
          guardHtml +
          '<div class="mm-sv-main-title">' + safe(res.title) + '</div>' +
          '<div class="mm-sv-main-time">' + safe(sdate(res.date) + ' · ' + timeText + locText) + '</div>' +
          pillsHtml;
      }

      const typeSel = $('mmSvTypeSelect');
      if (typeSel) {
        typeSel.onchange = () => {
          currentMode = typeSel.value;
          $('mmVoiceTitle').textContent = modeLabels[currentMode] || 'Smart Voice';
          renderPreview();
        };
      }

      const groupSel = $('mmSvGroupSelect');
      if (groupSel) {
        groupSel.onchange = () => {
          if (typeof mmHaptic === 'function') mmHaptic('tick');
          res.groupId = groupSel.value;
          lastParsed = res;
        };
      }

      previewEl.querySelectorAll('[data-pick-time]').forEach(b => {
        b.onclick = () => {
          if (typeof mmHaptic === 'function') mmHaptic('tick');
          res.time = b.dataset.pickTime;
          res.allDay = false;
          res._showTimePills = true;
          renderPreview(res);
        };
      });

      const manualBtn = previewEl.querySelector('[data-pick-manual]');
      const manualWrap = $('mmSvManualWrap');
      const manualInp = $('mmSvManualTime');
      if (manualBtn && manualWrap && manualInp) {
        manualBtn.onclick = () => {
          manualWrap.hidden = false;
          manualInp.focus();
        };
        manualInp.onchange = () => {
          if (manualInp.value) {
            res.time = manualInp.value;
            res.allDay = false;
            res._showTimePills = true;
            renderPreview(res);
          }
        };
      }
    } catch (err) {
      console.error('Smart Voice error:', err);
      hintEl.textContent = 'Kendala membaca kalimat.';
    }
  }

  function startSpeech() {
    const canNativeSpeak = typeof nativeMode !== 'undefined' && nativeMode && typeof Device !== 'undefined' && typeof Device.speak === 'function';
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      if (canNativeSpeak) {
        hintEl.textContent = 'Mendengarkan…';
        Device.speak();
        return;
      }
      hintEl.textContent = 'Ketik langsung di bawah.';
      return;
    }
    try {
      recog = new SR();
      recog.lang = 'id-ID';
      recog.interimResults = true;
      recog.continuous = false;
      listening = true;
      orb.classList.add('listening');
      hintEl.textContent = 'Mendengarkan…';
      recog.onresult = ev => {
        let transcript = '';
        for (let i = 0; i < ev.results.length; i++) transcript += ev.results[i][0].transcript;
        txtEl.value = transcript.trim();
        if (ev.results[ev.results.length - 1].isFinal) {
          listening = false;
          orb.classList.remove('listening');
          hintEl.textContent = '';
          renderPreview();
          if (!saveBtn.disabled) { try { saveBtn.focus({ preventScroll: true }); } catch {} }
        }
      };
      recog.onerror = () => {
        listening = false;
        orb.classList.remove('listening');
        if (canNativeSpeak) {
          Device.speak();
          return;
        }
        hintEl.textContent = 'Klik mikrofon untuk bicara, atau ketik lalu Enter.';
        try { txtEl.focus({ preventScroll: true }); } catch {}
      };
      recog.onend = () => { listening = false; orb.classList.remove('listening'); };
      recog.start();
    } catch {
      if (canNativeSpeak) {
        Device.speak();
        return;
      }
      hintEl.textContent = 'Ketuk mikrofon atau ketik.';
    }
  }

  orb.onclick = () => {
    if (listening && recog) { try { recog.stop(); } catch {} return; }
    startSpeech();
  };
  txtEl.oninput = () => renderPreview();
  retryBtn.onclick = () => {
    txtEl.value = '';
    renderPreview();
    startSpeech();
  };
  editBtn.onclick = () => {
    if (lastParsed) openManualEditor(lastParsed);
  };
  saveBtn.onclick = () => commitNow();
  $('mmVoiceClose').onclick = () => {
    cleanupOverlay();
    if (isPopup) try { window.close(); } catch {}
  };

  if (autoStart) startSpeech();
}

// Robust Smart Voice URL launcher (immune to late DOMContentLoaded & history.replaceState)
(function mmInitVoiceAutoLaunch() {
  function readVoiceParams() {
    const candidates = [location.href];
    try {
      const navEntry = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
      if (navEntry && navEntry.name && navEntry.name !== location.href) candidates.push(navEntry.name);
    } catch {}
    for (const rawUrl of candidates) {
      try {
        const u = new URL(rawUrl, location.origin);
        const sp = u.searchParams;
        const hashRaw = (u.hash || '').replace(/^#/, '');
        const hp = new URLSearchParams(hashRaw.includes('=') ? hashRaw : '');
        if (sp.get('action') === 'voice' || hp.get('action') === 'voice' || hashRaw === 'voice') {
          return {
            action: 'voice',
            isPopup: sp.get('popup') === '1' || hp.get('popup') === '1',
            modeVoice: sp.get('modeVoice') || hp.get('modeVoice') || 'auto'
          };
        }
      } catch {}
    }
    return null;
  }

  const initialParams = readVoiceParams();
  if (initialParams && initialParams.isPopup) {
    try { document.documentElement.classList.add('mm-popup-voice-mode'); } catch {}
    try { document.body && document.body.classList.add('mm-popup-voice-mode'); } catch {}
    try { document.title = 'MaMind Suara'; } catch {}
  }
  let launched = false;

  function tryLaunch() {
    if (launched) return;
    const p = initialParams || readVoiceParams();
    if (!p || p.action !== 'voice') return;
    launched = true;
    if (p.isPopup) {
      try { document.documentElement.classList.add('mm-popup-voice-mode'); } catch {}
      try { document.body && document.body.classList.add('mm-popup-voice-mode'); } catch {}
      try { document.title = 'MaMind Suara'; } catch {}
      try { window.resizeTo(408, 392); } catch {}
      try { window.focus(); } catch {}
    }
    const openNow = () => {
      if ($('mm-voice-overlay')) return;
      try {
        if (p.isPopup && document.body) document.body.classList.add('mm-popup-voice-mode');
        mmOpenSmartVoice({ mode: p.modeVoice, autoStart: true, isPopup: p.isPopup });
      } catch (err) {
        console.warn('Auto-launch Smart Voice retry:', err);
        setTimeout(() => {
          if (!$('mm-voice-overlay')) {
            try { mmOpenSmartVoice({ mode: p.modeVoice, autoStart: true, isPopup: p.isPopup }); } catch {}
          }
        }, 450);
      }
    };
    setTimeout(openNow, 180);
    setTimeout(() => { if (!$('mm-voice-overlay')) openNow(); }, 750);
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', tryLaunch, { once: true });
  } else {
    tryLaunch();
  }
  window.addEventListener('load', tryLaunch, { once: true });
  window.addEventListener('hashchange', () => {
    const p = readVoiceParams();
    if (p && p.action === 'voice' && !$('mm-voice-overlay')) {
      mmOpenSmartVoice({ mode: p.modeVoice, autoStart: true, isPopup: p.isPopup });
    }
  });
})();

// Track Google login state so root landing page (index.html + autologin.js) skips straight to app.html?mode=google
(function mmTrackAutoGoogleLogin() {
  let seenHosted = false;
  function updateFlag() {
    try {
      if (typeof hosted !== 'undefined' && hosted) {
        seenHosted = true;
        localStorage.setItem('mm_auto_google', '1');
      } else if (seenHosted && typeof hosted !== 'undefined' && !hosted) {
        seenHosted = false;
        localStorage.removeItem('mm_auto_google');
      }
    } catch {}
  }
  updateFlag();
  setInterval(updateFlag, 1500);
  document.addEventListener('click', ev => {
    try {
      const btn = ev.target && ev.target.closest ? ev.target.closest('button,a') : null;
      if (!btn) return;
      const act = (btn.dataset && btn.dataset.act) || '';
      const txt = (btn.textContent || '').trim().toLowerCase();
      if (/logout|signout|leave/i.test(act) || txt === 'keluar' || txt === 'keluar dari akun') {
        localStorage.removeItem('mm_auto_google');
      }
    } catch {}
  }, true);
})();
