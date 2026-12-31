/* ==========================================================================
   MaMind v0.8.1 — Polish Pack:
   1. Library Opsi 1: 1-Row Google Drive Compact Dropdowns (Tampilan + Tipe)
      + Auto-Hide batchBar saat tidak ada item dipilih
   2. Riwayat Agenda: Mode Pilih (blok gelap tanpa centang) -> Hapus Terpilih
      + Hapus Semua (konfirmasi inline + Urungkan / Ctrl+Z)
   3. Statistik Evaluasi Lengkap (Opsi A — 7 Hari / 30 Hari):
      - 4 KPI (Selesai %, Tepat Waktu, Jam Fokus Timer Belajar, To-Do)
      - Grafik Batang Harian (7 Hari / 4 Minggu)
      - Porsi Beban per Kelompok (Soft Tinted + bar warna)
      - Insight Evaluasi Otomatis
   ========================================================================== */

let mmHistSelecting = false;
let mmHistPicked = new Set();
let mmHistConfirmAll = false;
let mmStatsRange = 7; // 7 | 30

// --------------------------------------------------------------------------
// 1. LIBRARY OPSI 1 — COMPACT 1-ROW DROPDOWN TOOLBAR + AUTO-HIDE BATCHBAR
// --------------------------------------------------------------------------
function mmCompactLibToolbarHtml() {
  const viewVal = ['starred', 'recent', 'offline'].includes(libMode) ? libMode : 'home';
  const viewOpts = [
    ['home', 'Tampilan: Semua'],
    ['starred', 'Tampilan: Berbintang'],
    ['recent', 'Tampilan: Terbaru'],
    ['offline', 'Tampilan: Offline'],
    ['trash', 'Buka Sampah…']
  ];
  const typeOpts = [
    ['all', 'Tipe: Semua'],
    ['pdf', 'Tipe: PDF'],
    ['doc', 'Tipe: Dokumen'],
    ['img', 'Tipe: Gambar'],
    ['ppt', 'Tipe: Presentasi']
  ];
  const sortOpts = [
    ['newest', 'Urut: Terbaru'],
    ['name', 'Urut: Nama A–Z'],
    ['size', 'Urut: Ukuran']
  ];
  const hasFilter = viewVal !== 'home' || mmLibTypeFilter !== 'all';
  const undoDis = typeof mmGlobalHist !== 'undefined' && mmGlobalHist.undo.length ? '' : ' disabled';
  const redoDis = typeof mmGlobalHist !== 'undefined' && mmGlobalHist.redo.length ? '' : ' disabled';

  return '<div class="mm-lib-toolbar mm-lib-compact">' +
    '<div class="mm-lib-dd-group">' +
      (!isDisconnected()
        ? '<select id="mmLibViewSel" class="mm-sort-select' + (viewVal !== 'home' ? ' is-active' : '') + '" aria-label="Filter tampilan berkas">' +
            viewOpts.map(([k, v]) => '<option value="' + k + '"' + (viewVal === k ? ' selected' : '') + '>' + v + '</option>').join('') +
          '</select>'
        : '') +
      '<select id="mmLibTypeSel" class="mm-sort-select' + (mmLibTypeFilter !== 'all' ? ' is-active' : '') + '" aria-label="Filter tipe berkas">' +
        typeOpts.map(([k, v]) => '<option value="' + k + '"' + (mmLibTypeFilter === k ? ' selected' : '') + '>' + v + '</option>').join('') +
      '</select>' +
      (hasFilter ? btn('Reset', 'mmLibResetFilter', 'mm-pill-btn') : '') +
    '</div>' +
    '<div class="mm-lib-controls">' +
      '<div class="mm-view-toggle" role="group" aria-label="Urungkan & Ulangi">' +
        '<button type="button" id="mmLibUndoBtn" class="mm-vt-btn" data-act="mmUndo" title="Urungkan (Ctrl+Z)"' + undoDis + '>' + ic('Undo2') + '</button>' +
        '<button type="button" id="mmLibRedoBtn" class="mm-vt-btn" data-act="mmRedo" title="Ulangi (Ctrl+Y)"' + redoDis + '>' + ic('Redo2') + '</button>' +
      '</div>' +
      '<select id="mmLibSortSel" class="mm-sort-select" aria-label="Urutkan berkas">' +
        sortOpts.map(([k, v]) => '<option value="' + k + '"' + (mmLibSortMode === k ? ' selected' : '') + '>' + v + '</option>').join('') +
      '</select>' +
      '<div class="mm-view-toggle" role="group" aria-label="Mode tampilan">' +
        btn(ic('ListView'), 'mmLibView', 'mm-vt-btn' + (mmLibViewMode === 'list' ? ' on' : ''), 'data-val="list" title="Tampilan Daftar"') +
        btn(ic('GridView'), 'mmLibView', 'mm-vt-btn' + (mmLibViewMode === 'grid' ? ' on' : ''), 'data-val="grid" title="Tampilan Grid"') +
      '</div>' +
    '</div>' +
  '</div>';
}

// Override libraryView to use Opsi 1 (no stacked bubble rows)
libraryView = function() {
  if (driveView) return cloudView();
  return '<div class="intro"><div><h1>Library</h1>' +
    btn(ic(isDisconnected() ? 'Phone' : 'Cloud') + (nativeMode && cloudKey && !hosted ? ' Akun lama · ' : ' Lokal · ') + deviceName, 'account', 'cloudLink') +
    '</div>' +
    (isDisconnected() ? btn('Hubungkan', 'net', 'primary uploadBtn') : btn(ic('Upload') + ' Unggah', 'upload', 'primary uploadBtn')) +
    '</div>' +
    storageTabs() +
    '<label class="searchDoc">' + ic('Search') + '<input id="libSearch" autocomplete="off" type="search" placeholder="Cari berkas, folder, atau kelompok" value="' + safe(libSearch) + '"></label>' +
    mmCompactLibToolbarHtml() +
    '<div id="libContent">' + libraryContent() + '</div>';
};

// Auto-hide batchBar when nothing is selected or in clipboard
const _mmPolishOrigPaintBatch = typeof paintBatch === 'function' ? paintBatch : null;
if (_mmPolishOrigPaintBatch) {
  paintBatch = function() {
    _mmPolishOrigPaintBatch();
    const bar = $('batchBar');
    if (bar) {
      const show = pickedKeys.size > 0 || batchSelecting || !!batchClip;
      bar.hidden = !show;
      bar.classList.toggle('mm-batch-hidden', !show);
    }
  };
}

// Handle the 2 compact dropdowns in Library
document.addEventListener('change', e => {
  if (e.target?.id === 'mmLibViewSel') {
    const v = e.target.value;
    if (v === 'trash') {
      e.target.value = ['starred', 'recent', 'offline'].includes(libMode) ? libMode : 'home';
      if (typeof trashSheet === 'function') trashSheet();
      else if (typeof deskActions?.openTrash === 'function') deskActions.openTrash();
      else {
        const b = document.createElement('button');
        b.dataset.act = 'openTrash';
        document.body.appendChild(b);
        b.click();
        b.remove();
      }
      return;
    }
    libMode = ['offline', 'starred', 'recent'].includes(v) ? v : 'home';
    render();
  } else if (e.target?.id === 'mmLibTypeSel') {
    mmLibTypeFilter = e.target.value || 'all';
    render();
  }
});

// --------------------------------------------------------------------------
// 2. RIWAYAT AGENDA — HAPUS BEBERAPA (BLOK GELAP) & HAPUS SEMUA
// --------------------------------------------------------------------------
function mmGetFilteredHistoryTasks() {
  const q = mmHistQuery.trim().toLowerCase();
  return tasks.filter(t => {
    if (mmHistGroup && t.group !== mmHistGroup) return false;
    if (q && ![t.title, groupText(t), kind(t)?.name, t.notes, t.place].join(' ').toLowerCase().includes(q)) return false;
    if (mmHistMode === 'done') return !!t.done;
    if (mmHistMode === 'cancel') return !!t.cancel;
    if (mmHistMode === 'late') return !t.done && !t.cancel && overdue(t);
    if (mmHistMode === 'active') return !t.done && !t.cancel;
    return true;
  }).sort((a, b) => (mmHistMode === 'done' || mmHistMode === 'cancel' ? -1 : 1) * (a.due || '').localeCompare(b.due || ''));
}

function mmRenderSelectableHistoryList() {
  const list = mmGetFilteredHistoryTasks();
  if (!mmHistSelecting) return listByDay(list);
  if (!list.length) return hint('Tidak ada riwayat di tampilan ini.');

  return '<div class="mm-hist-pick-list">' + list.map(t => {
    const picked = mmHistPicked.has(t.id);
    const statusTxt = t.done ? 'Selesai' : t.cancel ? 'Batal' : overdue(t) ? 'Terlambat' : 'Aktif';
    return '<button type="button" class="mm-hist-pick-row' + (picked ? ' is-picked' : '') + '" data-hist-pick="' + safe(t.id) + '" aria-pressed="' + picked + '">' +
      badge(groupBy(t.group), true) +
      '<span class="grow" style="text-align:left;min-width:0">' +
        '<strong class="mm-hist-pick-title">' + safe(t.title) + '</strong>' +
        '<small class="mm-hist-pick-sub">' + safe(groupText(t)) + ' · ' + safe(shortDue(t)) + ' · ' + statusTxt + '</small>' +
      '</span>' +
    '</button>';
  }).join('') + '</div>';
}

function mmRefreshHistoryBody() {
  const list = mmGetFilteredHistoryTasks();
  const bar = $('mmHistActionBar');
  const body = $('mmHistBody');
  const conf = $('mmHistConfirmBox');
  if (conf) {
    conf.hidden = !mmHistConfirmAll;
    const cnt = $('mmHistConfirmCount');
    if (cnt) cnt.textContent = String(list.length);
  }
  if (bar) {
    if (mmHistSelecting) {
      const n = mmHistPicked.size;
      bar.innerHTML =
        '<div class="mm-head-actions">' +
          btn(n === list.length && list.length ? 'Lepas semua' : 'Pilih semua (' + list.length + ')', 'mmHistToggleAll', 'mm-pill-btn') +
          btn('Selesai pilih', 'mmHistExitSelect', 'mm-pill-btn') +
        '</div>' +
        btn('Hapus terpilih' + (n ? ' (' + n + ')' : ''), 'mmHistDelPicked', 'mm-pill-btn mm-danger-fill', n ? '' : 'disabled');
    } else {
      bar.innerHTML =
        '<span class="hint" style="margin:0;font-size:0.78rem">' + list.length + ' item ditampilkan</span>' +
        '<div class="mm-head-actions">' +
          (list.length ? btn('Pilih', 'mmHistStartSelect', 'mm-pill-btn') : '') +
          (list.length ? btn('Hapus semua', 'mmHistAskDelAll', 'mm-pill-btn danger-soft') : '') +
        '</div>';
    }
  }
  if (body) body.innerHTML = mmRenderSelectableHistoryList();
}

function mmDeleteHistoryIds(ids, label) {
  const set = new Set(ids);
  if (!set.size) return;
  const backup = clone(tasks);
  db.tasks = tasks = tasks.filter(t => !set.has(t.id));
  mmHistPicked.clear();
  mmHistSelecting = false;
  mmHistConfirmAll = false;
  if (persist()) {
    render();
    if ($('mmHistBody')) mmRefreshHistoryBody();
    if (hosted) scheduleSync(0);
    undoNotice(label + ' (' + set.size + ' agenda).', () => {
      db.tasks = tasks = backup;
      if (persist()) {
        render();
        if ($('mmHistBody')) mmRefreshHistoryBody();
      }
    });
  }
}

openAgendaHistorySheet = function(initialMode = 'done') {
  mmHistMode = ['done', 'cancel', 'late', 'active', 'every'].includes(initialMode) ? initialMode : 'done';
  mmHistSelecting = false;
  mmHistPicked.clear();
  mmHistConfirmAll = false;

  const tabs = [
    ['done', 'Selesai'],
    ['cancel', 'Batal'],
    ['late', 'Terlambat'],
    ['active', 'Aktif'],
    ['every', 'Semua']
  ];
  openSheet(
    managerHeading('Riwayat & arsip agenda', 'close') +
    '<div class="stack tight">' +
      '<input id="mmHistSearch" class="field" type="search" placeholder="Cari judul, catatan, lokasi…" value="' + safe(mmHistQuery) + '">' +
      '<div class="chips">' + tabs.map(([k, l]) => chip(l, 'mmHistTab', k, k === mmHistMode)).join('') + '</div>' +
      '<div class="between">' +
        '<select id="mmHistGroupSel" class="field" style="flex:1">' +
          choices({ '': 'Semua kelompok', ...Object.fromEntries(catalog.map(g => [g.id, g.name])) }, mmHistGroup) +
        '</select>' +
        btn('Statistik', 'stats', 'mm-pill-btn') +
      '</div>' +
      '<div id="mmHistActionBar" class="between mm-hist-actbar"></div>' +
      '<div id="mmHistConfirmBox" class="mm-hist-confirm" hidden>' +
        '<span>Hapus semua <b id="mmHistConfirmCount">0</b> riwayat di tampilan ini?</span>' +
        '<div class="mm-head-actions">' +
          btn('Batal', 'mmHistCancelDelAll', 'mm-pill-btn') +
          btn('Ya, hapus semua', 'mmHistConfirmDelAll', 'mm-pill-btn mm-danger-fill') +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div id="mmHistBody" class="stack" style="margin-top:10px"></div>'
  );
  mmRefreshHistoryBody();

  $('mmHistSearch').oninput = e => { mmHistQuery = e.target.value; mmHistConfirmAll = false; mmRefreshHistoryBody(); };
  $('mmHistGroupSel').onchange = e => { mmHistGroup = e.target.value; mmHistConfirmAll = false; mmRefreshHistoryBody(); };
  $('mmHistBody').onclick = e => {
    if (!mmHistSelecting) return;
    const row = e.target.closest('[data-hist-pick]');
    if (!row) return;
    e.preventDefault();
    e.stopPropagation();
    const id = row.dataset.histPick;
    if (mmHistPicked.has(id)) mmHistPicked.delete(id);
    else mmHistPicked.add(id);
    mmRefreshHistoryBody();
  };
};

// --------------------------------------------------------------------------
// 3. FOCUS TIMER SESSION LOGGER (FOR REAL STATS FOCUS HOURS)
// --------------------------------------------------------------------------
function mmLoadFocusLog() {
  return fetchLocal('mm_focus_log_v1', []) || [];
}
function mmLogFocusSeconds(secs) {
  if (!secs || secs < 30) return;
  const log = mmLoadFocusLog();
  log.push({ date: TODAY, seconds: Math.round(secs), ts: Date.now() });
  // Retain last 90 days
  const cutoff = Date.now() - 90 * 86400000;
  writeLocal('mm_focus_log_v1', log.filter(x => (x.ts || 0) >= cutoff));
}

if (typeof finishStudy === 'function') {
  const _mmOrigFinishStudy = finishStudy;
  finishStudy = function(skip = false) {
    if (!skip && typeof studyClock !== 'undefined' && studyClock) {
      const wasWork = !hasPomo() || studyClock.stage === 'work';
      if (wasWork) {
        const secs = hasPomo() ? (studyClock.work * 60) : (studyClock.length || 0);
        mmLogFocusSeconds(secs);
      }
    }
    return _mmOrigFinishStudy.apply(this, arguments);
  };
}

// --------------------------------------------------------------------------
// 4. STATISTIK EVALUASI LENGKAP (OPSI A — 7 HARI / 30 HARI)
// --------------------------------------------------------------------------
function mmDateKeyOffset(daysAgo) {
  const d = new Date(NOW - daysAgo * 86400000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

function mmFormatFocusDur(totalSec) {
  const mins = Math.round((totalSec || 0) / 60);
  if (mins < 60) return mins + ' mnt';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h + 'j' + (m ? ' ' + m + 'm' : '');
}

function mmTaskSnoozeCount(t) {
  return (t.history || []).filter(h => /tunda|ditunda|snooze/i.test(h.text || '')).length;
}

function mmTaskWasLate(t) {
  if (t.cancel) return false;
  if (!t.done) return overdue(t);
  const doneLog = [...(t.history || [])].reverse().find(h => /selesai/i.test(h.text || ''));
  if (doneLog?.when && t.due) {
    return instant(doneLog.when) > instant(t.due) + 60000;
  }
  return false;
}

function mmBuildStatsEvaluationHtml(days = 7) {
  tick();
  const startKey = mmDateKeyOffset(days - 1);
  const endKey = TODAY;

  const periodTasks = tasks.filter(t => {
    if (t.cancel || !t.due) return false;
    const dk = t.due.slice(0, 10);
    return dk >= startKey && dk <= endKey;
  });

  const total = periodTasks.length;
  const doneList = periodTasks.filter(t => t.done);
  const doneCount = doneList.length;
  const lateCount = periodTasks.filter(mmTaskWasLate).length;
  const snoozeTotal = periodTasks.reduce((s, t) => s + mmTaskSnoozeCount(t), 0);
  const onTimeCount = doneList.filter(t => !mmTaskWasLate(t)).length;
  const ratePct = total ? Math.round((doneCount / total) * 100) : 0;
  const onTimePct = doneCount ? Math.round((onTimeCount / doneCount) * 100) : 100;

  // Focus Timer total
  const focusEntries = mmLoadFocusLog().filter(x => x.date >= startKey && x.date <= endKey);
  const focusSec = focusEntries.reduce((s, x) => s + (x.seconds || 0), 0);

  // To-Do summary
  const allTodos = db?.todos || [];
  const doneTodos = allTodos.filter(x => x.done).length;

  // Daily / Weekly bar chart buckets
  const dayShort = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const buckets = [];
  if (days === 7) {
    for (let i = 6; i >= 0; i--) {
      const dk = mmDateKeyOffset(i);
      const dt = new Date(dk + 'T12:00:00');
      const items = periodTasks.filter(t => t.due.startsWith(dk));
      const dDone = items.filter(t => t.done).length;
      const dOpen = items.length - dDone;
      buckets.push({
        key: dk,
        label: dayShort[dt.getDay()],
        sub: String(dt.getDate()),
        done: dDone,
        open: dOpen,
        total: items.length,
        isToday: dk === TODAY
      });
    }
  } else {
    // 5 buckets of 6 days each covering last 30 days
    for (let b = 4; b >= 0; b--) {
      const fromOff = b * 6 + 5;
      const toOff = b * 6;
      const kFrom = mmDateKeyOffset(Math.min(29, fromOff));
      const kTo = mmDateKeyOffset(toOff);
      const items = periodTasks.filter(t => {
        const dk = t.due.slice(0, 10);
        return dk >= kFrom && dk <= kTo;
      });
      const dDone = items.filter(t => t.done).length;
      buckets.push({
        key: kTo,
        label: Number(kFrom.slice(8, 10)) + '–' + Number(kTo.slice(8, 10)),
        sub: '',
        done: dDone,
        open: items.length - dDone,
        total: items.length,
        isToday: b === 0
      });
    }
  }
  const maxBar = Math.max(1, ...buckets.map(b => b.total));

  const barsHtml = '<div class="mm-bar-chart">' + buckets.map(b => {
    const doneH = Math.round((b.done / maxBar) * 86);
    const openH = Math.round((b.open / maxBar) * 86);
    return '<div class="mm-bar-col' + (b.isToday ? ' is-today' : '') + '">' +
      '<span class="mm-bar-num">' + (b.total || '') + '</span>' +
      '<div class="mm-bar-rail">' +
        (b.open ? '<div class="mm-bar-seg is-open" style="height:' + Math.max(4, openH) + 'px" title="Aktif/Terlambat: ' + b.open + '"></div>' : '') +
        (b.done ? '<div class="mm-bar-seg is-done" style="height:' + Math.max(4, doneH) + 'px" title="Selesai: ' + b.done + '"></div>' : '') +
      '</div>' +
      '<b class="mm-bar-lbl">' + safe(b.label) + '</b>' +
      (b.sub ? '<small class="mm-bar-sub">' + safe(b.sub) + '</small>' : '') +
    '</div>';
  }).join('') + '</div>';

  // Group breakdown + snooze tracking per group
  const groupStats = new Map();
  for (const t of periodTasks) {
    const gid = t.group || '__umum__';
    const gObj = t.group ? groupBy(t.group) : null;
    const rec = groupStats.get(gid) || {
      id: gid,
      group: gObj,
      name: gObj?.name || 'Umum',
      color: gObj ? (/^#[\da-f]{6}$/i.test(gObj.custom) ? gObj.custom : (autumn[gObj.color]?.[0] || 'var(--mm-theme)')) : 'var(--mm-theme)',
      total: 0,
      done: 0,
      snoozes: 0,
      late: 0
    };
    rec.total++;
    if (t.done) rec.done++;
    rec.snoozes += mmTaskSnoozeCount(t);
    if (mmTaskWasLate(t)) rec.late++;
    groupStats.set(gid, rec);
  }
  const groupArr = [...groupStats.values()].sort((a, b) => b.total - a.total);

  const groupsHtml = groupArr.length
    ? '<div class="mm-stat-groups">' + groupArr.map(g => {
        const share = total ? Math.round((g.total / total) * 100) : 0;
        const donePct = g.total ? Math.round((g.done / g.total) * 100) : 0;
        return '<div class="mm-stat-grow">' +
          '<div class="mm-stat-ghead">' +
            '<span class="mm-stat-gname">' +
              (g.group ? badge(g.group, true) : '<span class="mm-soft-badge sm" style="--badge-c:var(--mm-theme)">' + ic('CalendarMinimal') + '</span>') +
              '<b>' + safe(g.name) + '</b><small>(' + share + '% beban)</small>' +
            '</span>' +
            '<span class="mm-stat-gval">' + g.done + '/' + g.total + ' selesai</span>' +
          '</div>' +
          '<div class="mm-stat-gbar"><i style="width:' + donePct + '%;background:' + g.color + '"></i></div>' +
        '</div>';
      }).join('') + '</div>'
    : hint('Belum ada agenda dalam ' + days + ' hari terakhir.');

  // Automatic Evaluation Insight
  const insights = [];
  if (!total) {
    insights.push('Belum ada agenda tercatat dalam ' + days + ' hari terakhir. Mulai jadwalkan kegiatanmu agar pola beban mingguan otomatis terbaca.');
  } else {
    const busiest = [...buckets].sort((a, b) => b.total - a.total)[0];
    if (busiest && busiest.total > 0) {
      insights.push((days === 7 ? 'Hari paling padat: ' : 'Periode terpadat: ') + busiest.label + (busiest.sub ? ' (' + busiest.sub + ')' : '') + ' dengan ' + busiest.total + ' agenda.');
    }
    const topGroup = groupArr[0];
    if (topGroup) {
      const share = Math.round((topGroup.total / total) * 100);
      insights.push('Porsi beban terbesar ada di ' + topGroup.name + ' (' + share + '%).');
    }
    const mostDelayed = [...groupArr].filter(g => g.snoozes > 0 || g.late > 0).sort((a, b) => (b.snoozes + b.late * 2) - (a.snoozes + a.late * 2))[0];
    if (mostDelayed) {
      insights.push(mostDelayed.name + ' paling sering ditunda/terlambat (' + mostDelayed.snoozes + ' tunda, ' + mostDelayed.late + ' terlambat) — coba pecah jadi sub-tugas lebih awal.');
    } else if (ratePct >= 85) {
      insights.push('Ritme mantap! ' + ratePct + '% agenda tuntas tanpa keterlambatan berarti.');
    }
  }

  return '<div class="mm-stats-wrap">' +
    '<div class="between">' +
      '<span class="hint" style="margin:0">' + (days === 7 ? '7 hari terakhir termasuk hari ini' : '30 hari terakhir termasuk hari ini') + '</span>' +
      '<div class="mm-view-toggle">' +
        btn('7 Hari', 'mmStatsPeriod', 'mm-vt-btn mm-period-btn' + (days === 7 ? ' on' : ''), 'data-val="7"') +
        btn('30 Hari', 'mmStatsPeriod', 'mm-vt-btn mm-period-btn' + (days === 30 ? ' on' : ''), 'data-val="30"') +
      '</div>' +
    '</div>' +

    '<div class="mm-kpi-grid">' +
      '<div class="mm-kpi-card"><span>Tuntas</span><b>' + doneCount + '<small>/' + total + '</small></b><em>' + ratePct + '% selesai</em></div>' +
      '<div class="mm-kpi-card"><span>Tepat Waktu</span><b>' + (doneCount ? onTimePct + '%' : '—') + '</b><em>' + lateCount + ' terlambat · ' + snoozeTotal + ' tunda</em></div>' +
      '<div class="mm-kpi-card"><span>Fokus Belajar</span><b>' + mmFormatFocusDur(focusSec) + '</b><em>' + focusEntries.length + ' sesi Timer</em></div>' +
      '<div class="mm-kpi-card"><span>To-Do List</span><b>' + doneTodos + '<small>/' + allTodos.length + '</small></b><em>' + (allTodos.length ? Math.round(doneTodos / allTodos.length * 100) + '% beres' : 'Belum ada') + '</em></div>' +
    '</div>' +

    '<div class="mm-stat-panel">' +
      '<div class="between"><h3>Aktivitas ' + (days === 7 ? 'Harian' : '30 Hari') + '</h3>' +
        '<span class="mm-chart-legend"><i class="leg-done"></i>Selesai <i class="leg-open"></i>Aktif</span>' +
      '</div>' +
      barsHtml +
    '</div>' +

    '<div class="mm-stat-panel">' +
      '<h3>Porsi Beban per Kelompok</h3>' +
      groupsHtml +
    '</div>' +

    '<div class="mm-insight-box">' +
      '<strong>Insight Evaluasi</strong>' +
      '<p>' + safe(insights.join(' ')) + '</p>' +
    '</div>' +
  '</div>';
}

function mmOpenStatsDashboard(back = 'close') {
  const head = back === 'data'
    ? backTitle('Statistik & Evaluasi', 'prefMenu', 'data')
    : sheetTitle('Statistik & Evaluasi');
  openSheet(head + mmBuildStatsEvaluationHtml(mmStatsRange));
}

// Override native stats() cleanly
stats = function(back = 'close') {
  mmOpenStatsDashboard(back);
};

// Register new actions
Object.assign(deskActions, {
  mmLibResetFilter: () => {
    libMode = 'home';
    mmLibTypeFilter = 'all';
    render();
  },
  mmStatsPeriod: v => {
    mmStatsRange = Number(v) === 30 ? 30 : 7;
    mmOpenStatsDashboard('close');
  },
  mmHistStartSelect: () => {
    mmHistSelecting = true;
    mmHistConfirmAll = false;
    mmHistPicked.clear();
    mmRefreshHistoryBody();
  },
  mmHistExitSelect: () => {
    mmHistSelecting = false;
    mmHistPicked.clear();
    mmRefreshHistoryBody();
  },
  mmHistToggleAll: () => {
    const list = mmGetFilteredHistoryTasks();
    if (mmHistPicked.size === list.length) mmHistPicked.clear();
    else list.forEach(t => mmHistPicked.add(t.id));
    mmRefreshHistoryBody();
  },
  mmHistDelPicked: () => {
    if (!mmHistPicked.size) return;
    mmDeleteHistoryIds([...mmHistPicked], 'Riwayat terpilih dihapus');
  },
  mmHistAskDelAll: () => {
    const list = mmGetFilteredHistoryTasks();
    if (!list.length) return notify('Tidak ada riwayat untuk dihapus.');
    mmHistConfirmAll = true;
    mmRefreshHistoryBody();
  },
  mmHistCancelDelAll: () => {
    mmHistConfirmAll = false;
    mmRefreshHistoryBody();
  },
  mmHistConfirmDelAll: () => {
    const ids = mmGetFilteredHistoryTasks().map(t => t.id);
    mmDeleteHistoryIds(ids, 'Semua riwayat dihapus');
  }
});
