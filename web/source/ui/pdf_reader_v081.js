/* ==========================================================================
   MaMind v0.8.1 — PDF Reader Pro (Fullscreen Offline PDF.js) & Global Ctrl+Z / Ctrl+Y
   Fitur PDF Reader Pro (Opsi 1):
   - Layar penuh + Continuous Scroll (lazy render IntersectionObserver)
   - Mode 1 Halaman vs 2 Halaman (Spread)
   - Panel Samping (Sidebar): Daftar Isi (Outline/TOC), Thumbnail, Bookmark, Catatan per Halaman
   - Zoom presisi (- / % / +, Pas Lebar, Pas Halaman, Ctrl + Scroll), Rotasi 90°, Lompat Halaman
   - Text Layer (seleksi & salin teks) + Pencarian Kata (Ctrl + F) dengan jumlah hasil & navigasi
   - 3 Mode Baca: Terang, Sepia, Gelap (Night Invert)
   - Alat Belajar: Stabilo (4 warna), Pena Bebas, Penghapus, Undo (Ctrl+Z) & Redo (Ctrl+Y)
   - Integrasi MaMind: Mini Timer Belajar (Pomodoro), Tautkan/Buat Agenda, Buka di Tab Browser, Unduh
   - Global Undo/Redo (Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z) untuk Library, Agenda, To-Do, dan Alarm
   ========================================================================== */

Object.assign(icons, {
  Undo2: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  Redo2: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  Sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  RotateCw: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>',
  Highlighter: '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
  Eraser: '<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/>',
  ExternalLink: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  BookOpen2: '<path d="M2 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H2V5Z"/><path d="M22 5h-7a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h8V5Z"/>',
  SunMoon: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  ZoomIn: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M11 8v6M8 11h6"/>',
  ZoomOut: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3M8 11h6"/>',
  FitWidth: '<path d="M4 12h16M4 12l3-3M4 12l3 3M20 12l-3-3M20 12l-3 3M2 5v14M22 5v14"/>',
  NotesPad: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>'
});

// ==========================================================================
// 1. GLOBAL UNDO / REDO MANAGER (Ctrl + Z & Ctrl + Y / Ctrl + Shift + Z)
// ==========================================================================
const MM_HIST_KEYS = ['tasks', 'todos', 'catalog', 'profiles', 'series', 'docs', 'folders'];
const mmGlobalHist = {
  undo: [],
  redo: [],
  lastSnap: null,
  applying: false,
  max: 40
};

function mmCaptureAppSnapshot() {
  if (typeof db === 'undefined' || !db) return null;
  const snapDb = {};
  for (const k of MM_HIST_KEYS) {
    if (Array.isArray(db[k])) {
      if (k === 'docs') {
        // Strip volatile reading metadata so scrolling PDF doesn't pollute global Undo
        snapDb[k] = db[k].map(d => {
          const copy = { ...d };
          delete copy.last;
          delete copy.page;
          delete copy.total;
          return copy;
        });
      } else {
        snapDb[k] = db[k];
      }
    }
  }
  const alarms = typeof mmLoadAlarms === 'function' ? mmLoadAlarms() : [];
  return JSON.stringify({ db: snapDb, alarms });
}

function mmSyncGlobalUndoBaseline() {
  const s = mmCaptureAppSnapshot();
  if (s) mmGlobalHist.lastSnap = s;
}

function mmRecordGlobalChange() {
  if (mmGlobalHist.applying) return;
  const next = mmCaptureAppSnapshot();
  if (!next) return;
  // Don't record global snapshots while PDF Reader Pro is open (it has its own Undo/Redo stack)
  if ($('mm-pdf-pro')) {
    mmGlobalHist.lastSnap = next;
    return;
  }
  if (!mmGlobalHist.lastSnap) {
    mmGlobalHist.lastSnap = next;
    return;
  }
  if (next !== mmGlobalHist.lastSnap) {
    mmGlobalHist.undo.push(mmGlobalHist.lastSnap);
    if (mmGlobalHist.undo.length > mmGlobalHist.max) mmGlobalHist.undo.shift();
    mmGlobalHist.redo = [];
    mmGlobalHist.lastSnap = next;
    mmUpdateLibUndoButtons();
  }
}

function mmApplyGlobalSnapshot(snapStr) {
  const parsed = JSON.parse(snapStr);
  mmGlobalHist.applying = true;
  try {
    for (const k of MM_HIST_KEYS) {
      if (!Array.isArray(parsed.db[k])) continue;
      if (k === 'docs' && Array.isArray(db.docs)) {
        // Preserve volatile reading progress for surviving docs
        const metaMap = new Map(db.docs.map(d => [d.id, { last: d.last, page: d.page, total: d.total }]));
        const restored = parsed.db[k].map(d => ({ ...d, ...(metaMap.get(d.id) || {}) }));
        db.docs.splice(0, db.docs.length, ...restored);
      } else if (Array.isArray(db[k])) {
        db[k].splice(0, db[k].length, ...parsed.db[k]);
      } else {
        db[k] = parsed.db[k];
      }
    }
    try { if (typeof tasks !== 'undefined' && Array.isArray(db.tasks)) tasks = db.tasks; } catch {}
    try { if (typeof catalog !== 'undefined' && Array.isArray(db.catalog)) catalog = db.catalog; } catch {}
    if (typeof _mmOrigSaveAlarms === 'function' && Array.isArray(parsed.alarms)) {
      _mmOrigSaveAlarms(parsed.alarms);
    }
    mmGlobalHist.lastSnap = mmCaptureAppSnapshot();
    if (typeof _mmOrigPersist === 'function') _mmOrigPersist();
    if (typeof render === 'function') render();
    if (typeof hosted !== 'undefined' && hosted && typeof scheduleSync === 'function') scheduleSync(0);
  } finally {
    mmGlobalHist.applying = false;
    mmUpdateLibUndoButtons();
  }
}

function mmGlobalUndo() {
  if (!mmGlobalHist.undo.length) {
    notify('Tidak ada tindakan lagi untuk diurungkan.');
    return false;
  }
  const prev = mmGlobalHist.undo.pop();
  const cur = mmCaptureAppSnapshot();
  if (cur) mmGlobalHist.redo.push(cur);
  mmApplyGlobalSnapshot(prev);
  notify('Diurungkan (Ctrl+Y untuk ulangi).');
  return true;
}

function mmGlobalRedo() {
  if (!mmGlobalHist.redo.length) {
    notify('Tidak ada tindakan untuk diulangi.');
    return false;
  }
  const next = mmGlobalHist.redo.pop();
  const cur = mmCaptureAppSnapshot();
  if (cur) mmGlobalHist.undo.push(cur);
  mmApplyGlobalSnapshot(next);
  notify('Tindakan diulangi (Redo).');
  return true;
}

function mmUpdateLibUndoButtons() {
  const uBtn = $('mmLibUndoBtn');
  const rBtn = $('mmLibRedoBtn');
  if (uBtn) uBtn.disabled = !mmGlobalHist.undo.length;
  if (rBtn) rBtn.disabled = !mmGlobalHist.redo.length;
}

// Hook persist() and mmSaveAlarms() non-destructively to record global undo snapshots
const _mmOrigPersist = typeof persist === 'function' ? persist : null;
if (_mmOrigPersist) {
  persist = function(...args) {
    const res = _mmOrigPersist.apply(this, args);
    if (res !== false) mmRecordGlobalChange();
    return res;
  };
}
const _mmOrigSaveAlarms = typeof mmSaveAlarms === 'function' ? mmSaveAlarms : null;
if (_mmOrigSaveAlarms) {
  mmSaveAlarms = function(...args) {
    const res = _mmOrigSaveAlarms.apply(this, args);
    mmRecordGlobalChange();
    return res;
  };
}

// Initialize baseline once DOM & data are loaded
setTimeout(mmSyncGlobalUndoBaseline, 350);

// Inject subtle Undo / Redo buttons into Library toolbar if library_pro_v081 is present
if (typeof mmLibToolbarHtml === 'function') {
  const _origToolbar = mmLibToolbarHtml;
  mmLibToolbarHtml = function() {
    const html = _origToolbar();
    const pair =
      '<div class="mm-view-toggle" role="group" aria-label="Urungkan & Ulangi">' +
        '<button type="button" id="mmLibUndoBtn" class="mm-vt-btn" data-act="mmUndo" title="Urungkan (Ctrl+Z)"' + (mmGlobalHist.undo.length ? '' : ' disabled') + '>' + ic('Undo2') + '</button>' +
        '<button type="button" id="mmLibRedoBtn" class="mm-vt-btn" data-act="mmRedo" title="Ulangi (Ctrl+Y)"' + (mmGlobalHist.redo.length ? '' : ' disabled') + '>' + ic('Redo2') + '</button>' +
      '</div>';
    return html.replace('<div class="mm-lib-controls">', '<div class="mm-lib-controls">' + pair);
  };
}

// ==========================================================================
// 2. MAMIND PDF READER PRO (FULLSCREEN OFFLINE VIEWER + ANNOTATIONS + UNDO/REDO)
// ==========================================================================
const MM_HL_COLORS = [
  { id: 'yellow', name: 'Kuning', rgba: 'rgba(255, 232, 74, 0.44)', hex: '#f5d428' },
  { id: 'green',  name: 'Hijau',  rgba: 'rgba(110, 236, 152, 0.42)', hex: '#4fd680' },
  { id: 'blue',   name: 'Biru',   rgba: 'rgba(110, 198, 255, 0.42)', hex: '#4caef5' },
  { id: 'pink',   name: 'Merah Muda', rgba: 'rgba(255, 145, 190, 0.42)', hex: '#f272a8' }
];
const MM_PEN_COLORS = [
  { id: 'ink',   name: 'Tinta Gelap', rgba: '#1e2b24', hex: '#1e2b24' },
  { id: 'red',   name: 'Merah',       rgba: '#d9383a', hex: '#d9383a' },
  { id: 'blue',  name: 'Biru',        rgba: '#2563eb', hex: '#2563eb' },
  { id: 'green', name: 'Hijau',       rgba: '#1f8a5b', hex: '#1f8a5b' }
];

const mmPdf = {
  open: false,
  docId: '',
  file: null,
  blobUrl: '',
  source: null,
  job: 0,
  total: 0,
  page: 1,
  zoom: 1.0,
  fitMode: 'width', // 'width' | 'page' | 'custom'
  rotation: 0,
  spread: 1, // 1 | 2
  theme: fetchLocal('mm_pdf_theme', 'light') || 'light', // 'light' | 'sepia' | 'dark'
  sidebarOpen: false,
  sidebarTab: 'toc', // 'toc' | 'thumbs' | 'bookmarks' | 'notes'
  toolBarOpen: false,
  tool: 'select', // 'select' | 'highlight' | 'pen' | 'eraser'
  hlColor: MM_HL_COLORS[0].rgba,
  penColor: MM_PEN_COLORS[1].rgba,
  penWidth: 2.5,
  annots: {}, // { [pageNum]: [ { type, color, width, points: [[nx,ny],...] } ] }
  meta: { bookmarks: [], notes: {} },
  undoStack: [],
  redoStack: [],
  searchOpen: false,
  searchQuery: '',
  searchMatches: [], // [{ page, count }]
  searchIdx: -1,
  textCache: new Map(),
  rendered: new Set(),
  rendering: new Set(),
  observer: null,
  thumbObserver: null,
  savePageTimer: 0,
  timerInterval: 0
};

function mmPdfLoadStorage(docId) {
  const allAnnots = fetchLocal('mm_pdf_annots_v1', {}) || {};
  const allMeta = fetchLocal('mm_pdf_meta_v1', {}) || {};
  mmPdf.annots = JSON.parse(JSON.stringify(allAnnots[docId] || {}));
  const m = allMeta[docId] || {};
  mmPdf.meta = {
    bookmarks: Array.isArray(m.bookmarks) ? [...m.bookmarks] : [],
    notes: m.notes && typeof m.notes === 'object' ? { ...m.notes } : {}
  };
}

function mmPdfSaveAnnots() {
  if (!mmPdf.docId) return;
  const allAnnots = fetchLocal('mm_pdf_annots_v1', {}) || {};
  allAnnots[mmPdf.docId] = mmPdf.annots;
  writeLocal('mm_pdf_annots_v1', allAnnots);
}

function mmPdfSaveMeta() {
  if (!mmPdf.docId) return;
  const allMeta = fetchLocal('mm_pdf_meta_v1', {}) || {};
  allMeta[mmPdf.docId] = mmPdf.meta;
  writeLocal('mm_pdf_meta_v1', allMeta);
}

function mmPdfPushUndo(pageNum) {
  mmPdf.undoStack.push({
    page: pageNum,
    snapshot: JSON.stringify(mmPdf.annots[pageNum] || [])
  });
  if (mmPdf.undoStack.length > 60) mmPdf.undoStack.shift();
  mmPdf.redoStack = [];
  mmPdfUpdateUndoUI();
}

function mmPdfUpdateUndoUI() {
  const u = $('mmPdfUndoBtn');
  const r = $('mmPdfRedoBtn');
  if (u) u.disabled = !mmPdf.undoStack.length;
  if (r) r.disabled = !mmPdf.redoStack.length;
}

function mmPdfUndo() {
  if (!mmPdf.open) return false;
  if (!mmPdf.undoStack.length) {
    mmPdfToast('Tidak ada coretan/stabilo untuk diurungkan.');
    return false;
  }
  const entry = mmPdf.undoStack.pop();
  const curSnap = JSON.stringify(mmPdf.annots[entry.page] || []);
  mmPdf.redoStack.push({ page: entry.page, snapshot: curSnap });
  mmPdf.annots[entry.page] = JSON.parse(entry.snapshot);
  mmPdfSaveAnnots();
  mmPdfRedrawAnnotCanvas(entry.page);
  mmPdfUpdateUndoUI();
  mmPdfToast('Diurungkan di Hal. ' + entry.page + ' (Ctrl+Y untuk ulangi)');
  return true;
}

function mmPdfRedo() {
  if (!mmPdf.open) return false;
  if (!mmPdf.redoStack.length) {
    mmPdfToast('Tidak ada coretan/stabilo untuk diulangi.');
    return false;
  }
  const entry = mmPdf.redoStack.pop();
  const curSnap = JSON.stringify(mmPdf.annots[entry.page] || []);
  mmPdf.undoStack.push({ page: entry.page, snapshot: curSnap });
  mmPdf.annots[entry.page] = JSON.parse(entry.snapshot);
  mmPdfSaveAnnots();
  mmPdfRedrawAnnotCanvas(entry.page);
  mmPdfUpdateUndoUI();
  mmPdfToast('Diulangi di Hal. ' + entry.page);
  return true;
}

function mmPdfToast(msg) {
  const el = $('mmPdfToast');
  if (!el) { notify(msg); return; }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), 2200);
}

function mmClosePdfPro() {
  mmPdf.job++;
  mmPdf.open = false;
  clearTimeout(mmPdf.savePageTimer);
  clearInterval(mmPdf.timerInterval);
  if (mmPdf.observer) { mmPdf.observer.disconnect(); mmPdf.observer = null; }
  if (mmPdf.thumbObserver) { mmPdf.thumbObserver.disconnect(); mmPdf.thumbObserver = null; }
  if (mmPdf.source) { mmPdf.source.destroy().catch(() => {}); mmPdf.source = null; }
  if (mmPdf.blobUrl) { URL.revokeObjectURL(mmPdf.blobUrl); mmPdf.blobUrl = ''; }
  mmPdf.rendered.clear();
  mmPdf.rendering.clear();
  mmPdf.textCache.clear();
  mmPdf.undoStack = [];
  mmPdf.redoStack = [];
  const el = $('mm-pdf-pro');
  if (el) el.remove();
  document.body.classList.remove('mm-pdf-lock');
  mmSyncGlobalUndoBaseline();
}

// Keep leavePDF() clean for external callers
const _mmOrigLeavePDF = typeof leavePDF === 'function' ? leavePDF : null;
leavePDF = function() {
  if (_mmOrigLeavePDF) _mmOrigLeavePDF();
  mmClosePdfPro();
};

function mmPdfRedrawAnnotCanvas(pageNum) {
  const slot = document.querySelector('#mm-pdf-pro .mm-pdf-page-slot[data-page="' + pageNum + '"]');
  if (!slot) return;
  const c = slot.querySelector('.mm-pdf-annot');
  if (!c) return;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  const strokes = mmPdf.annots[pageNum] || [];
  const w = c.width, h = c.height;
  for (const st of strokes) {
    if (!st.points || st.points.length < 1) continue;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = st.color;
    ctx.lineWidth = (st.width || 2.5) * (w / 780);
    if (st.type === 'highlight') {
      ctx.globalCompositeOperation = 'multiply';
      ctx.lineWidth = (st.width || 18) * (w / 780);
    }
    ctx.beginPath();
    ctx.moveTo(st.points[0][0] * w, st.points[0][1] * h);
    if (st.points.length === 1) {
      ctx.lineTo(st.points[0][0] * w + 0.5, st.points[0][1] * h + 0.5);
    } else {
      for (let i = 1; i < st.points.length; i++) {
        ctx.lineTo(st.points[i][0] * w, st.points[i][1] * h);
      }
    }
    ctx.stroke();
    ctx.restore();
  }
}

function mmPdfBindAnnotCanvas(canvas, pageNum) {
  let drawing = false;
  let activeStroke = null;
  let erasedAny = false;

  function normPt(e) {
    const r = canvas.getBoundingClientRect();
    return [
      Math.max(0, Math.min(1, (e.clientX - r.left) / (r.width || 1))),
      Math.max(0, Math.min(1, (e.clientY - r.top) / (r.height || 1)))
    ];
  }

  function eraseNear(nx, ny) {
    const list = mmPdf.annots[pageNum];
    if (!list || !list.length) return;
    const thresh = 0.025;
    const kept = list.filter(st => {
      for (const [px, py] of (st.points || [])) {
        if (Math.hypot(px - nx, py - ny) <= thresh) return false;
      }
      return true;
    });
    if (kept.length !== list.length) {
      if (!erasedAny) {
        mmPdfPushUndo(pageNum);
        erasedAny = true;
      }
      mmPdf.annots[pageNum] = kept;
      mmPdfRedrawAnnotCanvas(pageNum);
    }
  }

  canvas.addEventListener('pointerdown', e => {
    if (mmPdf.tool === 'select' || e.button !== 0) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    drawing = true;
    erasedAny = false;
    const pt = normPt(e);

    if (mmPdf.tool === 'eraser') {
      eraseNear(pt[0], pt[1]);
      return;
    }

    mmPdfPushUndo(pageNum);
    activeStroke = {
      type: mmPdf.tool === 'highlight' ? 'highlight' : 'pen',
      color: mmPdf.tool === 'highlight' ? mmPdf.hlColor : mmPdf.penColor,
      width: mmPdf.tool === 'highlight' ? 18 : mmPdf.penWidth,
      points: [pt]
    };
    (mmPdf.annots[pageNum] ??= []).push(activeStroke);
    mmPdfRedrawAnnotCanvas(pageNum);
  });

  canvas.addEventListener('pointermove', e => {
    if (!drawing) return;
    const pt = normPt(e);
    if (mmPdf.tool === 'eraser') {
      eraseNear(pt[0], pt[1]);
      return;
    }
    if (!activeStroke) return;
    const last = activeStroke.points[activeStroke.points.length - 1];
    if (!last || Math.hypot(pt[0] - last[0], pt[1] - last[1]) > 0.0025) {
      activeStroke.points.push(pt);
      mmPdfRedrawAnnotCanvas(pageNum);
    }
  });

  function endDraw() {
    if (!drawing) return;
    drawing = false;
    activeStroke = null;
    mmPdfSaveAnnots();
  }
  canvas.addEventListener('pointerup', endDraw);
  canvas.addEventListener('pointercancel', endDraw);
}

function mmPdfBuildTextLayer(textLayerEl, textContent, viewport) {
  textLayerEl.innerHTML = '';
  const q = mmPdf.searchQuery.trim().toLowerCase();
  const items = textContent?.items || [];
  const pdfjs = pdfAPI;

  for (const item of items) {
    if (!item.str) continue;
    const span = document.createElement('span');
    let tx = null;
    if (pdfjs?.Util?.transform) {
      tx = pdfjs.Util.transform(viewport.transform, item.transform);
    } else {
      const m1 = viewport.transform, m2 = item.transform;
      tx = [
        m1[0] * m2[0] + m1[2] * m2[1],
        m1[1] * m2[0] + m1[3] * m2[1],
        m1[0] * m2[2] + m1[2] * m2[3],
        m1[1] * m2[2] + m1[3] * m2[3],
        m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
        m1[1] * m2[4] + m1[3] * m2[5] + m1[5]
      ];
    }
    const fontHeight = Math.hypot(tx[2], tx[3]) || (item.height * viewport.scale) || 12;
    const angle = Math.atan2(tx[1], tx[0]);
    span.style.left = tx[4] + 'px';
    span.style.top = (tx[5] - fontHeight * 0.85) + 'px';
    span.style.fontSize = fontHeight + 'px';
    if (Math.abs(angle) > 0.01) span.style.transform = 'rotate(' + angle + 'rad)';

    if (q && item.str.toLowerCase().includes(q)) {
      const escQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      span.innerHTML = safe(item.str).replace(new RegExp(escQ, 'gi'), m => '<mark class="mm-pdf-hit">' + m + '</mark>');
    } else {
      span.textContent = item.str;
    }
    textLayerEl.appendChild(span);
  }
}

async function mmPdfComputeScale(page) {
  const vpEl = $('mmPdfViewport');
  const base = page.getViewport({ scale: 1, rotation: mmPdf.rotation });
  const padX = mmPdf.spread === 2 ? 72 : 48;
  const availW = Math.max(260, (vpEl?.clientWidth || window.innerWidth) - padX);
  const availH = Math.max(300, (vpEl?.clientHeight || window.innerHeight) - 48);
  const slotW = mmPdf.spread === 2 ? (availW - 18) / 2 : availW;

  if (mmPdf.fitMode === 'width') {
    mmPdf.zoom = Math.max(0.45, Math.min(2.8, slotW / base.width));
  } else if (mmPdf.fitMode === 'page') {
    mmPdf.zoom = Math.max(0.4, Math.min(2.8, Math.min(slotW / base.width, availH / base.height)));
  }
  const pctEl = $('mmPdfZoomPct');
  if (pctEl) pctEl.textContent = Math.round(mmPdf.zoom * 100) + '%';
  return mmPdf.zoom;
}

async function mmPdfRenderPage(pageNum) {
  if (!mmPdf.open || !mmPdf.source || mmPdf.rendered.has(pageNum) || mmPdf.rendering.has(pageNum)) return;
  const token = mmPdf.job;
  const slot = document.querySelector('#mm-pdf-pro .mm-pdf-page-slot[data-page="' + pageNum + '"]');
  if (!slot) return;
  mmPdf.rendering.add(pageNum);
  try {
    const page = await mmPdf.source.getPage(pageNum);
    if (token !== mmPdf.job || !mmPdf.open) return;

    const scale = mmPdf.zoom;
    const viewport = page.getViewport({ scale, rotation: mmPdf.rotation });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    slot.style.width = Math.round(viewport.width) + 'px';
    slot.style.height = Math.round(viewport.height) + 'px';

    const canvas = document.createElement('canvas');
    canvas.className = 'mm-pdf-canvas';
    canvas.width = Math.round(viewport.width * dpr);
    canvas.height = Math.round(viewport.height * dpr);
    canvas.style.width = Math.round(viewport.width) + 'px';
    canvas.style.height = Math.round(viewport.height) + 'px';

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    await page.render({ canvasContext: ctx, viewport }).promise;
    if (token !== mmPdf.job || !mmPdf.open) return;

    // Text Layer for selection, copy & search highlights
    const textLayer = document.createElement('div');
    textLayer.className = 'mm-pdf-textlayer';
    try {
      const tc = await page.getTextContent();
      if (token !== mmPdf.job) return;
      mmPdf.textCache.set(pageNum, tc.items.map(i => i.str).join(' '));
      mmPdfBuildTextLayer(textLayer, tc, viewport);
    } catch {}

    // Annotation overlay canvas
    const annotCanvas = document.createElement('canvas');
    annotCanvas.className = 'mm-pdf-annot';
    annotCanvas.width = Math.round(viewport.width * dpr);
    annotCanvas.height = Math.round(viewport.height * dpr);
    annotCanvas.style.width = Math.round(viewport.width) + 'px';
    annotCanvas.style.height = Math.round(viewport.height) + 'px';
    mmPdfBindAnnotCanvas(annotCanvas, pageNum);

    const badge = document.createElement('span');
    badge.className = 'mm-pdf-page-num';
    badge.textContent = String(pageNum);

    slot.replaceChildren(canvas, textLayer, annotCanvas, badge);
    mmPdfRedrawAnnotCanvas(pageNum);
    mmPdf.rendered.add(pageNum);
  } catch (e) {
    console.warn('PDF render page', pageNum, e);
  } finally {
    mmPdf.rendering.delete(pageNum);
  }
}

async function mmPdfRebuildPages(keepPage) {
  if (!mmPdf.open || !mmPdf.source) return;
  const targetPage = Math.max(1, Math.min(mmPdf.total, keepPage || mmPdf.page || 1));
  const pagesEl = $('mmPdfPages');
  const vpEl = $('mmPdfViewport');
  if (!pagesEl || !vpEl) return;

  if (mmPdf.observer) { mmPdf.observer.disconnect(); mmPdf.observer = null; }
  mmPdf.rendered.clear();
  mmPdf.rendering.clear();

  const firstPage = await mmPdf.source.getPage(targetPage);
  await mmPdfComputeScale(firstPage);
  const estVp = firstPage.getViewport({ scale: mmPdf.zoom, rotation: mmPdf.rotation });
  const estW = Math.round(estVp.width);
  const estH = Math.round(estVp.height);

  pagesEl.innerHTML = '';
  pagesEl.classList.toggle('is-spread', mmPdf.spread === 2);

  const frag = document.createDocumentFragment();
  for (let i = 1; i <= mmPdf.total; i++) {
    const slot = document.createElement('div');
    slot.className = 'mm-pdf-page-slot';
    slot.dataset.page = String(i);
    slot.style.width = estW + 'px';
    slot.style.height = estH + 'px';
    slot.innerHTML = '<span class="mm-pdf-loading">Halaman ' + i + '…</span>';
    frag.appendChild(slot);
  }
  pagesEl.appendChild(frag);

  mmPdf.observer = new IntersectionObserver(entries => {
    for (const en of entries) {
      if (en.isIntersecting) {
        const pn = Number(en.target.dataset.page);
        if (pn) mmPdfRenderPage(pn);
      }
    }
  }, { root: vpEl, rootMargin: '520px 0px', threshold: 0.01 });

  pagesEl.querySelectorAll('.mm-pdf-page-slot').forEach(s => mmPdf.observer.observe(s));
  mmPdfJumpTo(targetPage, true);
}

function mmPdfSetCurrentPage(n, persistNow = false) {
  n = Math.max(1, Math.min(mmPdf.total || 1, Math.floor(n || 1)));
  mmPdf.page = n;
  const inp = $('mmPdfPageInput');
  if (inp && document.activeElement !== inp) inp.value = String(n);
  const prevBtn = $('mmPdfPrev');
  const nextBtn = $('mmPdfNext');
  if (prevBtn) prevBtn.disabled = n <= 1;
  if (nextBtn) nextBtn.disabled = n >= mmPdf.total;

  // Update bookmark icon highlight
  const bmBtn = $('mmPdfBmBtn');
  if (bmBtn) bmBtn.classList.toggle('active', mmPdf.meta.bookmarks.includes(n));

  // Update active thumbnail & notes sidebar if visible
  document.querySelectorAll('#mm-pdf-pro .mm-thumb-card').forEach(el => {
    el.classList.toggle('active', Number(el.dataset.thumbPage) === n);
  });
  if (mmPdf.sidebarOpen && mmPdf.sidebarTab === 'notes') mmPdfRenderSidebarBody();

  // Persist reading position (debounced)
  clearTimeout(mmPdf.savePageTimer);
  const commit = () => {
    const f = doc(mmPdf.docId);
    if (f && (f.page !== n || f.total !== mmPdf.total)) {
      f.page = n;
      f.total = mmPdf.total;
      if (typeof _mmOrigPersist === 'function') _mmOrigPersist();
      if (typeof updatePinnedPage === 'function') updatePinnedPage(f);
    }
  };
  if (persistNow) commit();
  else mmPdf.savePageTimer = setTimeout(commit, 450);
}

function mmPdfJumpTo(n, instant = false) {
  n = Math.max(1, Math.min(mmPdf.total || 1, Math.floor(n || 1)));
  const slot = document.querySelector('#mm-pdf-pro .mm-pdf-page-slot[data-page="' + n + '"]');
  if (slot) {
    slot.scrollIntoView({ behavior: instant ? 'auto' : 'smooth', block: 'start' });
    mmPdfRenderPage(n);
    if (n + 1 <= mmPdf.total) mmPdfRenderPage(n + 1);
  }
  mmPdfSetCurrentPage(n, true);
}

async function mmPdfRunSearch(query) {
  mmPdf.searchQuery = String(query || '').trim();
  mmPdf.searchMatches = [];
  mmPdf.searchIdx = -1;
  const countEl = $('mmPdfSearchCount');
  if (!mmPdf.searchQuery || !mmPdf.source) {
    if (countEl) countEl.textContent = '';
    mmPdfRebuildPages(mmPdf.page);
    return;
  }
  const qLow = mmPdf.searchQuery.toLowerCase();
  if (countEl) countEl.textContent = 'Mencari…';
  const token = mmPdf.job;
  for (let i = 1; i <= mmPdf.total; i++) {
    if (token !== mmPdf.job) return;
    let txt = mmPdf.textCache.get(i);
    if (txt === undefined) {
      try {
        const p = await mmPdf.source.getPage(i);
        const tc = await p.getTextContent();
        txt = tc.items.map(it => it.str).join(' ');
        mmPdf.textCache.set(i, txt);
      } catch { txt = ''; }
    }
    const low = txt.toLowerCase();
    let idx = 0, hits = 0;
    while ((idx = low.indexOf(qLow, idx)) !== -1) { hits++; idx += qLow.length; }
    if (hits > 0) mmPdf.searchMatches.push({ page: i, count: hits });
  }
  if (token !== mmPdf.job) return;
  if (!mmPdf.searchMatches.length) {
    if (countEl) countEl.textContent = '0 hasil';
    return;
  }
  mmPdf.searchIdx = 0;
  mmPdfGoSearchMatch(0);
}

function mmPdfGoSearchMatch(idx) {
  if (!mmPdf.searchMatches.length) return;
  mmPdf.searchIdx = ((idx % mmPdf.searchMatches.length) + mmPdf.searchMatches.length) % mmPdf.searchMatches.length;
  const m = mmPdf.searchMatches[mmPdf.searchIdx];
  const totalHits = mmPdf.searchMatches.reduce((s, x) => s + x.count, 0);
  const countEl = $('mmPdfSearchCount');
  if (countEl) countEl.textContent = 'Hal. ' + m.page + ' (' + (mmPdf.searchIdx + 1) + '/' + mmPdf.searchMatches.length + ' hal · ' + totalHits + ' cocok)';
  // Re-render target page so highlight spans update
  mmPdf.rendered.delete(m.page);
  mmPdfJumpTo(m.page);
}

async function mmPdfRenderSidebarBody() {
  const body = $('mmPdfSideBody');
  if (!body || !mmPdf.source) return;
  if (mmPdf.thumbObserver) { mmPdf.thumbObserver.disconnect(); mmPdf.thumbObserver = null; }

  if (mmPdf.sidebarTab === 'toc') {
    body.innerHTML = '<p class="hint">Memuat daftar isi…</p>';
    try {
      const outline = await mmPdf.source.getOutline();
      if (!outline || !outline.length) {
        body.innerHTML = '<p class="hint">PDF ini tidak memiliki daftar isi (outline) bawaan. Gunakan tab Thumbnail atau Bookmark.</p>';
        return;
      }
      const rows = [];
      async function walk(items, depth) {
        for (const it of items) {
          let pNum = null;
          try {
            let dest = it.dest;
            if (typeof dest === 'string') dest = await mmPdf.source.getDestination(dest);
            if (Array.isArray(dest) && dest[0]) {
              pNum = (await mmPdf.source.getPageIndex(dest[0])) + 1;
            }
          } catch {}
          rows.push({ title: it.title || 'Bagian', page: pNum, depth });
          if (it.items?.length) await walk(it.items, depth + 1);
        }
      }
      await walk(outline, 0);
      body.innerHTML = '<div class="mm-toc-list">' + rows.map(r =>
        '<button type="button" class="mm-toc-item" style="padding-left:' + (10 + Math.min(r.depth, 3) * 14) + 'px" data-pdf-jump="' + (r.page || 1) + '">' +
          '<span class="grow">' + safe(r.title) + '</span>' +
          (r.page ? '<small>' + r.page + '</small>' : '') +
        '</button>'
      ).join('') + '</div>';
    } catch {
      body.innerHTML = '<p class="hint">Daftar isi tidak tersedia.</p>';
    }
    return;
  }

  if (mmPdf.sidebarTab === 'thumbs') {
    body.innerHTML = '<div class="mm-thumb-grid">' +
      Array.from({ length: mmPdf.total }, (_, idx) => {
        const pn = idx + 1;
        return '<button type="button" class="mm-thumb-card' + (pn === mmPdf.page ? ' active' : '') + '" data-thumb-page="' + pn + '" data-pdf-jump="' + pn + '">' +
          '<div class="mm-thumb-box"><canvas class="mm-thumb-canvas" width="110" height="148"></canvas></div>' +
          '<span>Hal. ' + pn + '</span>' +
        '</button>';
      }).join('') + '</div>';

    mmPdf.thumbObserver = new IntersectionObserver(entries => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        const card = en.target;
        if (card.dataset.done) continue;
        card.dataset.done = '1';
        const pn = Number(card.dataset.thumbPage);
        mmPdf.source.getPage(pn).then(p => {
          const base = p.getViewport({ scale: 1, rotation: mmPdf.rotation });
          const sc = 110 / base.width;
          const vp = p.getViewport({ scale: sc, rotation: mmPdf.rotation });
          const c = card.querySelector('canvas');
          if (!c) return;
          c.width = Math.round(vp.width);
          c.height = Math.round(vp.height);
          p.render({ canvasContext: c.getContext('2d'), viewport: vp });
        }).catch(() => {});
      }
    }, { root: body, rootMargin: '200px 0px' });
    body.querySelectorAll('.mm-thumb-card').forEach(el => mmPdf.thumbObserver.observe(el));
    return;
  }

  if (mmPdf.sidebarTab === 'bookmarks') {
    const bms = [...mmPdf.meta.bookmarks].sort((a, b) => a - b);
    body.innerHTML =
      '<div class="stack tight">' +
        '<button type="button" class="mm-pill-btn active" id="mmPdfBmToggleNow" style="justify-content:center">' +
          ic('Bookmark') + ' ' + (bms.includes(mmPdf.page) ? 'Hapus bookmark Hal. ' + mmPdf.page : 'Tandai bookmark Hal. ' + mmPdf.page) +
        '</button>' +
        (bms.length
          ? '<div class="mm-toc-list">' + bms.map(pn =>
              '<div class="mm-bm-row">' +
                '<button type="button" class="mm-toc-item grow" data-pdf-jump="' + pn + '"><span>Halaman ' + pn + '</span></button>' +
                '<button type="button" class="mm-star-btn" data-bm-del="' + pn + '" aria-label="Hapus bookmark">' + ic('X') + '</button>' +
              '</div>'
            ).join('') + '</div>'
          : '<p class="hint">Belum ada halaman yang di-bookmark. Tandai halaman penting seperti rumus atau kisi-kisi UAS.</p>') +
      '</div>';
    $('mmPdfBmToggleNow').onclick = () => mmPdfToggleBookmark(mmPdf.page);
    body.querySelectorAll('[data-bm-del]').forEach(b => {
      b.onclick = () => mmPdfToggleBookmark(Number(b.dataset.bmDel));
    });
    return;
  }

  if (mmPdf.sidebarTab === 'notes') {
    const curNote = mmPdf.meta.notes[mmPdf.page] || '';
    const notedPages = Object.entries(mmPdf.meta.notes)
      .filter(([, v]) => String(v || '').trim())
      .sort((a, b) => Number(a[0]) - Number(b[0]));

    body.innerHTML =
      '<div class="stack tight">' +
        '<label class="labels" for="mmPdfNoteBox">Catatan Halaman ' + mmPdf.page + '</label>' +
        '<textarea id="mmPdfNoteBox" class="mm-pdf-note-ta" placeholder="Tulis ringkasan, rumus, atau pertanyaan untuk halaman ' + mmPdf.page + '…">' + safe(curNote) + '</textarea>' +
        '<span class="hint" style="font-size:0.74rem">Tersimpan otomatis di MaMind.</span>' +
        (notedPages.length
          ? '<hr class="divider"><span class="labels">Semua halaman bercatatan (' + notedPages.length + ')</span>' +
            '<div class="mm-toc-list">' + notedPages.map(([pn, txt]) =>
              '<button type="button" class="mm-toc-item" data-pdf-jump="' + pn + '">' +
                '<span class="grow"><b>Hal. ' + pn + '</b> · ' + safe(txt.slice(0, 46)) + '</span>' +
              '</button>'
            ).join('') + '</div>'
          : '') +
      '</div>';

    const ta = $('mmPdfNoteBox');
    ta.oninput = () => {
      mmPdf.meta.notes[mmPdf.page] = ta.value;
      mmPdfSaveMeta();
    };
  }
}

function mmPdfToggleBookmark(pageNum) {
  const idx = mmPdf.meta.bookmarks.indexOf(pageNum);
  if (idx >= 0) {
    mmPdf.meta.bookmarks.splice(idx, 1);
    mmPdfToast('Bookmark Hal. ' + pageNum + ' dihapus.');
  } else {
    mmPdf.meta.bookmarks.push(pageNum);
    mmPdfToast('Halaman ' + pageNum + ' ditambahkan ke Bookmark.');
  }
  mmPdfSaveMeta();
  mmPdfSetCurrentPage(mmPdf.page, false);
  if (mmPdf.sidebarOpen && mmPdf.sidebarTab === 'bookmarks') mmPdfRenderSidebarBody();
}

function mmPdfSetTool(tool) {
  mmPdf.tool = tool;
  const root = $('mm-pdf-pro');
  if (root) root.dataset.tool = tool;
  document.querySelectorAll('#mm-pdf-pro [data-pdf-tool]').forEach(b => {
    b.classList.toggle('active', b.dataset.pdfTool === tool);
  });
  const swWrap = $('mmPdfColorSwatches');
  if (swWrap) {
    if (tool === 'highlight') {
      swWrap.hidden = false;
      swWrap.innerHTML = MM_HL_COLORS.map(c =>
        '<button type="button" class="mm-pdf-dot' + (mmPdf.hlColor === c.rgba ? ' on' : '') + '" style="background:' + c.hex + '" data-hl-c="' + c.rgba + '" title="Stabilo ' + c.name + '"></button>'
      ).join('');
    } else if (tool === 'pen') {
      swWrap.hidden = false;
      swWrap.innerHTML = MM_PEN_COLORS.map(c =>
        '<button type="button" class="mm-pdf-dot' + (mmPdf.penColor === c.rgba ? ' on' : '') + '" style="background:' + c.hex + '" data-pen-c="' + c.rgba + '" title="Pena ' + c.name + '"></button>'
      ).join('');
    } else {
      swWrap.hidden = true;
    }
  }
}

function mmPdfUpdateMiniTimer() {
  const pill = $('mmPdfTimerBadge');
  if (!pill) return;
  try {
    if (typeof clock !== 'undefined' && clock && clock.running) {
      const rem = Math.max(0, Math.round((clock.end - Date.now()) / 1000));
      const m = String(Math.floor(rem / 60)).padStart(2, '0');
      const s = String(rem % 60).padStart(2, '0');
      pill.textContent = m + ':' + s;
      pill.classList.add('active');
    } else {
      pill.textContent = 'Timer';
      pill.classList.remove('active');
    }
  } catch {
    pill.textContent = 'Timer';
  }
}

async function mmOpenPdfPro(id, origin = '') {
  if (isDisconnected() && !isPinned(id)) return notify('Berkas ini belum disimpan offline di ' + deviceName + '.');
  const f = doc(id), blob = await fileBytes(id);
  if (!f || !blob) return;

  const isPdf = extension(f) === 'PDF' || blob.type === 'application/pdf';
  if (!isPdf) {
    // Non-PDF files (images / fallback) continue using the standard sheet
    if (typeof _mmOrigReadDoc === 'function') return _mmOrigReadDoc(id, origin);
    return;
  }

  mmClosePdfPro();
  openedFrom = origin;
  f.last = Math.max(0, ...allDocs().map(x => x.last || 0)) + 1;
  if (typeof _mmOrigPersist === 'function') _mmOrigPersist();

  mmPdf.open = true;
  mmPdf.docId = id;
  mmPdf.file = f;
  mmPdf.blobUrl = URL.createObjectURL(blob);
  mmPdf.page = f.page || 1;
  mmPdf.rotation = 0;
  mmPdf.fitMode = 'width';
  mmPdf.searchOpen = false;
  mmPdf.searchQuery = '';
  mmPdf.tool = 'select';
  mmPdfLoadStorage(id);

  const token = ++mmPdf.job;
  const el = document.createElement('div');
  el.id = 'mm-pdf-pro';
  el.dataset.themeMode = mmPdf.theme;
  el.dataset.tool = 'select';
  el.innerHTML =
    '<header class="mm-pdf-bar">' +
      '<div class="mm-pdf-bar-grp">' +
        '<button type="button" class="mm-pdf-ibtn" id="mmPdfClose" title="Tutup Reader (Esc)">' + ic('ChevronLeft') + '</button>' +
        '<button type="button" class="mm-pdf-ibtn" id="mmPdfSideToggle" title="Panel Samping (Daftar Isi, Thumbnail, Bookmark, Catatan)">' + ic('Sidebar') + '</button>' +
        '<span class="mm-pdf-title" title="' + safe(f.name) + '">' + safe(f.name) + '</span>' +
      '</div>' +
      '<div class="mm-pdf-bar-grp mm-pdf-center-grp">' +
        '<button type="button" class="mm-pdf-ibtn" id="mmPdfPrev" title="Halaman sebelumnya">' + ic('ChevronLeft') + '</button>' +
        '<div class="mm-pdf-page-box"><input id="mmPdfPageInput" type="number" min="1" value="' + mmPdf.page + '" aria-label="Nomor halaman"><span>/ <b id="mmPdfTotal">…</b></span></div>' +
        '<button type="button" class="mm-pdf-ibtn" id="mmPdfNext" title="Halaman selanjutnya">' + ic('ChevronRight') + '</button>' +
        '<span class="mm-pdf-vsep"></span>' +
        '<button type="button" class="mm-pdf-ibtn" id="mmPdfZoomOut" title="Perkecil">' + ic('ZoomOut') + '</button>' +
        '<button type="button" class="mm-pdf-tbtn" id="mmPdfZoomPct" title="Ganti Pas Lebar / Pas Halaman">100%</button>' +
        '<button type="button" class="mm-pdf-ibtn" id="mmPdfZoomIn" title="Perbesar">' + ic('ZoomIn') + '</button>' +
        '<button type="button" class="mm-pdf-ibtn" id="mmPdfRotate" title="Putar 90°">' + ic('RotateCw') + '</button>' +
        '<button type="button" class="mm-pdf-ibtn" id="mmPdfSpread" title="Mode 1 / 2 Halaman">' + ic('BookOpen2') + '</button>' +
      '</div>' +
      '<div class="mm-pdf-bar-grp">' +
        '<button type="button" class="mm-pdf-ibtn" id="mmPdfSearchToggle" title="Cari teks (Ctrl+F)">' + ic('Search') + '</button>' +
        '<button type="button" class="mm-pdf-ibtn" id="mmPdfAnnotToggle" title="Stabilo, Pena & Undo/Redo">' + ic('Highlighter') + '</button>' +
        '<button type="button" class="mm-pdf-ibtn" id="mmPdfBmBtn" title="Bookmark halaman ini">' + ic('Bookmark') + '</button>' +
        '<button type="button" class="mm-pdf-tbtn" id="mmPdfThemeBtn" title="Mode Baca: Terang / Sepia / Gelap">' + (mmPdf.theme === 'dark' ? 'Gelap' : mmPdf.theme === 'sepia' ? 'Sepia' : 'Terang') + '</button>' +
        '<button type="button" class="mm-pdf-tbtn" id="mmPdfTimerBadge" title="Buka Timer Belajar (Pomodoro)">Timer</button>' +
        '<button type="button" class="mm-pdf-ibtn" id="mmPdfAgendaBtn" title="Buat agenda belajar dari berkas ini">' + ic('CalendarDays') + '</button>' +
        '<button type="button" class="mm-pdf-ibtn" id="mmPdfNewTab" title="Buka di tab browser">' + ic('ExternalLink') + '</button>' +
        '<button type="button" class="mm-pdf-ibtn" id="mmPdfDownload" title="Unduh PDF">' + ic('Download') + '</button>' +
      '</div>' +
    '</header>' +

    '<div class="mm-pdf-subbar" id="mmPdfSearchBar" hidden>' +
      '<input id="mmPdfSearchInput" class="mm-pdf-search-inp" type="search" placeholder="Cari kata kunci di seluruh halaman PDF…">' +
      '<span id="mmPdfSearchCount" class="mm-pdf-search-cnt"></span>' +
      '<button type="button" class="mm-pdf-ibtn" id="mmPdfSearchPrev" title="Hasil sebelumnya">' + ic('ChevronLeft') + '</button>' +
      '<button type="button" class="mm-pdf-ibtn" id="mmPdfSearchNext" title="Hasil berikutnya">' + ic('ChevronRight') + '</button>' +
      '<button type="button" class="mm-pdf-ibtn" id="mmPdfSearchClose" title="Tutup pencarian">' + ic('X') + '</button>' +
    '</div>' +

    '<div class="mm-pdf-subbar" id="mmPdfAnnotBar" hidden>' +
      '<button type="button" class="mm-pdf-tbtn active" data-pdf-tool="select">Pilih Teks</button>' +
      '<button type="button" class="mm-pdf-tbtn" data-pdf-tool="highlight">' + ic('Highlighter') + ' Stabilo</button>' +
      '<button type="button" class="mm-pdf-tbtn" data-pdf-tool="pen">' + ic('Pencil') + ' Pena</button>' +
      '<button type="button" class="mm-pdf-tbtn" data-pdf-tool="eraser">' + ic('Eraser') + ' Hapus</button>' +
      '<div id="mmPdfColorSwatches" class="mm-pdf-swatches" hidden></div>' +
      '<span class="mm-pdf-vsep"></span>' +
      '<button type="button" class="mm-pdf-tbtn" id="mmPdfUndoBtn" title="Urungkan coretan (Ctrl+Z)" disabled>' + ic('Undo2') + ' Undo</button>' +
      '<button type="button" class="mm-pdf-tbtn" id="mmPdfRedoBtn" title="Ulangi coretan (Ctrl+Y)" disabled>' + ic('Redo2') + ' Redo</button>' +
      '<button type="button" class="mm-pdf-tbtn danger" id="mmPdfClearPage" title="Bersihkan semua coretan di halaman ini">Bersihkan Hal.</button>' +
    '</div>' +

    '<div class="mm-pdf-body">' +
      '<aside class="mm-pdf-side" id="mmPdfSide" hidden>' +
        '<div class="mm-pdf-side-tabs">' +
          '<button type="button" class="mm-pdf-stab active" data-stab="toc">Daftar Isi</button>' +
          '<button type="button" class="mm-pdf-stab" data-stab="thumbs">Halaman</button>' +
          '<button type="button" class="mm-pdf-stab" data-stab="bookmarks">Bookmark</button>' +
          '<button type="button" class="mm-pdf-stab" data-stab="notes">Catatan</button>' +
        '</div>' +
        '<div class="mm-pdf-side-body" id="mmPdfSideBody"></div>' +
      '</aside>' +
      '<main class="mm-pdf-viewport" id="mmPdfViewport">' +
        '<div class="mm-pdf-pages" id="mmPdfPages"><p class="mm-pdf-loading">Membuka PDF…</p></div>' +
      '</main>' +
    '</div>' +
    '<div id="mmPdfToast" class="mm-pdf-toast" role="status" aria-live="polite"></div>';

  document.body.appendChild(el);
  document.body.classList.add('mm-pdf-lock');

  // Bind toolbar events
  $('mmPdfClose').onclick = () => {
    mmClosePdfPro();
    if (openedFrom && typeof detail === 'function') detail(openedFrom);
  };
  $('mmPdfSideToggle').onclick = () => {
    mmPdf.sidebarOpen = !mmPdf.sidebarOpen;
    $('mmPdfSide').hidden = !mmPdf.sidebarOpen;
    $('mmPdfSideToggle').classList.toggle('active', mmPdf.sidebarOpen);
    if (mmPdf.sidebarOpen) mmPdfRenderSidebarBody();
    if (mmPdf.fitMode !== 'custom') setTimeout(() => mmPdfRebuildPages(mmPdf.page), 120);
  };
  el.querySelectorAll('[data-stab]').forEach(b => {
    b.onclick = () => {
      mmPdf.sidebarTab = b.dataset.stab;
      el.querySelectorAll('[data-stab]').forEach(x => x.classList.toggle('active', x === b));
      mmPdfRenderSidebarBody();
    };
  });
  $('mmPdfSideBody').onclick = ev => {
    const j = ev.target.closest('[data-pdf-jump]');
    if (j) mmPdfJumpTo(Number(j.dataset.pdfJump));
  };

  $('mmPdfPrev').onclick = () => mmPdfJumpTo(mmPdf.page - mmPdf.spread);
  $('mmPdfNext').onclick = () => mmPdfJumpTo(mmPdf.page + mmPdf.spread);
  $('mmPdfPageInput').onchange = e => mmPdfJumpTo(Number(e.target.value));
  $('mmPdfPageInput').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };

  $('mmPdfZoomIn').onclick = () => { mmPdf.fitMode = 'custom'; mmPdf.zoom = Math.min(3.0, +(mmPdf.zoom + 0.15).toFixed(2)); mmPdfRebuildPages(mmPdf.page); };
  $('mmPdfZoomOut').onclick = () => { mmPdf.fitMode = 'custom'; mmPdf.zoom = Math.max(0.45, +(mmPdf.zoom - 0.15).toFixed(2)); mmPdfRebuildPages(mmPdf.page); };
  $('mmPdfZoomPct').onclick = () => {
    mmPdf.fitMode = mmPdf.fitMode === 'width' ? 'page' : 'width';
    mmPdfToast(mmPdf.fitMode === 'width' ? 'Pas Lebar Layar' : 'Pas Satu Halaman');
    mmPdfRebuildPages(mmPdf.page);
  };
  $('mmPdfRotate').onclick = () => { mmPdf.rotation = (mmPdf.rotation + 90) % 360; mmPdfRebuildPages(mmPdf.page); };
  $('mmPdfSpread').onclick = () => {
    mmPdf.spread = mmPdf.spread === 1 ? 2 : 1;
    $('mmPdfSpread').classList.toggle('active', mmPdf.spread === 2);
    mmPdfToast(mmPdf.spread === 2 ? 'Mode 2 Halaman (Buku)' : 'Mode 1 Halaman');
    mmPdfRebuildPages(mmPdf.page);
  };

  // Search bar bindings
  $('mmPdfSearchToggle').onclick = () => {
    mmPdf.searchOpen = !mmPdf.searchOpen;
    $('mmPdfSearchBar').hidden = !mmPdf.searchOpen;
    $('mmPdfSearchToggle').classList.toggle('active', mmPdf.searchOpen);
    if (mmPdf.searchOpen) $('mmPdfSearchInput').focus();
    else { $('mmPdfSearchInput').value = ''; mmPdfRunSearch(''); }
  };
  $('mmPdfSearchClose').onclick = () => $('mmPdfSearchToggle').click();
  let searchDeb = 0;
  $('mmPdfSearchInput').oninput = e => {
    clearTimeout(searchDeb);
    searchDeb = setTimeout(() => mmPdfRunSearch(e.target.value), 260);
  };
  $('mmPdfSearchInput').onkeydown = e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!mmPdf.searchMatches.length) mmPdfRunSearch(e.target.value);
      else mmPdfGoSearchMatch(mmPdf.searchIdx + (e.shiftKey ? -1 : 1));
    }
  };
  $('mmPdfSearchPrev').onclick = () => mmPdfGoSearchMatch(mmPdf.searchIdx - 1);
  $('mmPdfSearchNext').onclick = () => mmPdfGoSearchMatch(mmPdf.searchIdx + 1);

  // Annotation bar bindings
  $('mmPdfAnnotToggle').onclick = () => {
    mmPdf.toolBarOpen = !mmPdf.toolBarOpen;
    $('mmPdfAnnotBar').hidden = !mmPdf.toolBarOpen;
    $('mmPdfAnnotToggle').classList.toggle('active', mmPdf.toolBarOpen);
    if (!mmPdf.toolBarOpen) mmPdfSetTool('select');
    else if (mmPdf.tool === 'select') mmPdfSetTool('highlight');
  };
  el.querySelectorAll('[data-pdf-tool]').forEach(b => {
    b.onclick = () => mmPdfSetTool(b.dataset.pdfTool);
  });
  $('mmPdfColorSwatches').onclick = ev => {
    const h = ev.target.closest('[data-hl-c]');
    const p = ev.target.closest('[data-pen-c]');
    if (h) { mmPdf.hlColor = h.dataset.hlC; mmPdfSetTool('highlight'); }
    if (p) { mmPdf.penColor = p.dataset.penC; mmPdfSetTool('pen'); }
  };
  $('mmPdfUndoBtn').onclick = () => mmPdfUndo();
  $('mmPdfRedoBtn').onclick = () => mmPdfRedo();
  $('mmPdfClearPage').onclick = () => {
    const list = mmPdf.annots[mmPdf.page];
    if (!list || !list.length) return mmPdfToast('Halaman ' + mmPdf.page + ' belum memiliki coretan.');
    mmPdfPushUndo(mmPdf.page);
    mmPdf.annots[mmPdf.page] = [];
    mmPdfSaveAnnots();
    mmPdfRedrawAnnotCanvas(mmPdf.page);
    mmPdfToast('Coretan Hal. ' + mmPdf.page + ' dibersihkan (Ctrl+Z untuk urungkan).');
  };

  $('mmPdfBmBtn').onclick = () => mmPdfToggleBookmark(mmPdf.page);
  $('mmPdfThemeBtn').onclick = () => {
    const order = ['light', 'sepia', 'dark'];
    mmPdf.theme = order[(order.indexOf(mmPdf.theme) + 1) % order.length];
    writeLocal('mm_pdf_theme', mmPdf.theme);
    el.dataset.themeMode = mmPdf.theme;
    $('mmPdfThemeBtn').textContent = mmPdf.theme === 'dark' ? 'Gelap' : mmPdf.theme === 'sepia' ? 'Sepia' : 'Terang';
  };
  $('mmPdfTimerBadge').onclick = () => {
    if (typeof openClock === 'function') openClock();
    else if (typeof deskActions?.openClock === 'function') deskActions.openClock();
  };
  $('mmPdfAgendaBtn').onclick = () => {
    mmClosePdfPro();
    if (typeof scheduleStudy === 'function') scheduleStudy(id);
    else if (typeof linkTask === 'function') linkTask(id);
  };
  $('mmPdfNewTab').onclick = () => {
    if (mmPdf.blobUrl) window.open(mmPdf.blobUrl, '_blank', 'noopener');
  };
  $('mmPdfDownload').onclick = () => {
    if (typeof downloadDoc === 'function') downloadDoc(id);
  };

  // Track visible page on scroll + Ctrl+Wheel zoom
  const vpEl = $('mmPdfViewport');
  let scrollTick = 0;
  vpEl.addEventListener('scroll', () => {
    if (scrollTick) return;
    scrollTick = requestAnimationFrame(() => {
      scrollTick = 0;
      const midY = vpEl.getBoundingClientRect().top + vpEl.clientHeight * 0.35;
      let best = mmPdf.page, bestDist = 1e9;
      vpEl.querySelectorAll('.mm-pdf-page-slot').forEach(slot => {
        const r = slot.getBoundingClientRect();
        const d = Math.abs(r.top - midY);
        if (d < bestDist) { bestDist = d; best = Number(slot.dataset.page); }
      });
      if (best !== mmPdf.page) mmPdfSetCurrentPage(best, false);
    });
  }, { passive: true });

  vpEl.addEventListener('wheel', e => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      mmPdf.fitMode = 'custom';
      const delta = e.deltaY < 0 ? 0.12 : -0.12;
      mmPdf.zoom = Math.max(0.45, Math.min(3.0, +(mmPdf.zoom + delta).toFixed(2)));
      mmPdfRebuildPages(mmPdf.page);
    }
  }, { passive: false });

  mmPdfUpdateMiniTimer();
  mmPdf.timerInterval = setInterval(mmPdfUpdateMiniTimer, 1000);

  // Load PDF document via built-in offline PDF.js
  try {
    const api = await pdfLibrary();
    if (token !== mmPdf.job) return;
    const data = new Uint8Array(await blob.arrayBuffer());
    if (token !== mmPdf.job) return;
    const source = await api.getDocument({
      data,
      isEvalSupported: false,
      useSystemFonts: true,
      disableFontFace: false,
      stopAtErrors: false,
      disableAutoFetch: true,
      disableStream: true
    }).promise;
    if (token !== mmPdf.job) { source.destroy(); return; }

    mmPdf.source = source;
    mmPdf.total = source.numPages;
    $('mmPdfTotal').textContent = String(source.numPages);
    $('mmPdfPageInput').max = String(source.numPages);
    await mmPdfRebuildPages(mmPdf.page);
  } catch (err) {
    if (token !== mmPdf.job) return;
    console.warn('PDF Pro load error:', err);
    $('mmPdfPages').innerHTML = '<div class="mm-empty-drop" style="max-width:420px;margin:40px auto"><p>PDF tidak bisa ditampilkan di sini. Gunakan tombol <b>Buka di Tab Browser</b> atau <b>Unduh</b> di pojok kanan atas.</p></div>';
  }
}

// Override readDoc cleanly to launch MaMind Reader Pro for PDFs
const _mmOrigReadDoc = typeof readDoc === 'function' ? readDoc : null;
readDoc = function(id, origin = '') {
  return mmOpenPdfPro(id, origin);
};

// ==========================================================================
// 3. UNIFIED KEYBOARD HANDLER: Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z, Ctrl+F, Esc
// ==========================================================================
document.addEventListener('keydown', e => {
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  const inEditable = !!e.target.closest('input,textarea,select,[contenteditable]');

  // PDF Reader Pro specific shortcuts
  if (mmPdf.open) {
    if (mod && k === 'f') {
      e.preventDefault();
      if (!mmPdf.searchOpen) $('mmPdfSearchToggle')?.click();
      else $('mmPdfSearchInput')?.focus();
      return;
    }
    if (e.key === 'Escape') {
      if (mmPdf.searchOpen) { $('mmPdfSearchToggle')?.click(); return; }
      if (!dlg.open) { $('mmPdfClose')?.click(); return; }
    }
    if (mod && !inEditable) {
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); mmPdfUndo(); return; }
      if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); mmPdfRedo(); return; }
    }
    if (!inEditable && !mod) {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); mmPdfJumpTo(mmPdf.page + mmPdf.spread); return; }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); mmPdfJumpTo(mmPdf.page - mmPdf.spread); return; }
    }
    return;
  }

  // Global App Undo / Redo (Library, Agenda, To-Do, Alarm)
  if (mod && !inEditable && !dlg.open) {
    if (k === 'z' && !e.shiftKey) {
      e.preventDefault();
      mmGlobalUndo();
    } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
      e.preventDefault();
      mmGlobalRedo();
    }
  }
});

// Wire actions
Object.assign(deskActions, {
  mmUndo: () => (mmPdf.open ? mmPdfUndo() : mmGlobalUndo()),
  mmRedo: () => (mmPdf.open ? mmPdfRedo() : mmGlobalRedo())
});
