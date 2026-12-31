/* ==========================================================================
   MaMind v0.8.1 — Library Drive-Pro Engine & Profil/Pengaturan + Riwayat
   Mencakup:
   - Marquee / Drag-Select blok banyak file dengan kursor (bebas centang)
   - Klik kanan (Context Menu) 1 file/folder & blok massal
   - Shortcut Keyboard: Ctrl+C, Ctrl+X, Ctrl+V (indikator Cut redup),
     Ctrl+A, F2 (rename), Delete (Sampah), Space (Quick Preview), Esc
   - Fitur Google Drive A-F:
     A. Drag & Drop upload dari laptop ke folder aktif + seret ke folder
     B. Toggle Tampilan Grid / Daftar (List Table) + Urutkan (Terbaru/Nama/Ukuran)
     C. Breadcrumb interaktif + Pratinjau Cepat (Spasi)
     D. Filter Berbintang (Starred) & Terbaru (Recent)
     E. Menu "Tautkan ke Agenda" & "Buat Agenda dari Berkas Ini"
     F. Filter cepat tipe file (PDF, Dokumen, Gambar, Presentasi)
   - Halaman penuh "Profil & Pengaturan" (menggantikan tab "Semua agenda")
     + Riwayat & Arsip Agenda dipindahkan ke dalam Pengaturan.
   ========================================================================== */

let mmLibViewMode = fetchLocal('mm_lib_view', 'list') || 'list'; // 'list' | 'grid'
let mmLibSortMode = fetchLocal('mm_lib_sort', 'newest') || 'newest'; // 'newest' | 'name' | 'size'
let mmLibTypeFilter = 'all'; // 'all' | 'pdf' | 'doc' | 'img' | 'ppt'
let mmHistQuery = '';
let mmHistMode = 'done';
let mmHistGroup = '';

// Extra icons for Library Drive-Pro & Profile/Settings
Object.assign(icons, {
  Person: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a8 7 0 0 1 16 0v1"/>',
  GridView: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  ListView: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1.3" fill="currentColor" stroke="none"/><circle cx="4" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="4" cy="18" r="1.3" fill="currentColor" stroke="none"/>',
  StarFilled: '<polygon points="12,2 15.1,8.3 22,9.3 17,14.1 18.2,21 12,17.7 5.8,21 7,14.1 2,9.3 8.9,8.3" fill="currentColor"/>',
  StarOutline: '<polygon points="12,2 15.1,8.3 22,9.3 17,14.1 18.2,21 12,17.7 5.8,21 7,14.1 2,9.3 8.9,8.3"/>',
  Copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  Scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12"/>',
  Clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
  Eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  HistoryClock: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>'
});

// --------------------------------------------------------------------------
// 1. FILE TYPE CLASSIFICATION & SORTING HELPERS (Features B, D, F)
// --------------------------------------------------------------------------
function mmFileCategory(f) {
  const ext = (f.name && f.name.includes('.') ? f.name.split('.').pop() : '').toLowerCase();
  const mime = (f.type || '').toLowerCase();
  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'svg', 'bmp'].includes(ext) || mime.startsWith('image/')) return 'img';
  if (['ppt', 'pptx', 'odp', 'key'].includes(ext) || mime.includes('presentation')) return 'ppt';
  if (['doc', 'docx', 'txt', 'md', 'rtf', 'odt', 'xls', 'xlsx', 'csv'].includes(ext) || mime.includes('word') || mime.includes('document') || mime.startsWith('text/')) return 'doc';
  return 'other';
}

function mmSortFiles(list) {
  const arr = list.slice();
  if (mmLibSortMode === 'name') {
    arr.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'id', { sensitivity: 'base' }));
  } else if (mmLibSortMode === 'size') {
    arr.sort((a, b) => (+b.size || 0) - (+a.size || 0));
  } else {
    arr.sort((a, b) => (b.addedAt || b.last || 0) - (a.addedAt || a.last || 0));
  }
  return arr;
}

function mmFilterByType(list) {
  if (mmLibTypeFilter === 'all') return list;
  return list.filter(f => mmFileCategory(f) === mmLibTypeFilter);
}

function mmToggleStarDoc(id) {
  const f = doc(id);
  if (!f) return;
  f.starred = !f.starred;
  if (persist()) {
    render();
    notify(f.starred ? '"' + f.name + '" ditandai Berbintang.' : 'Bintang dihapus dari "' + f.name + '".');
  }
}

function mmFormatModified(f) {
  if (f.page) return 'Hal. ' + f.page + (f.total ? '/' + f.total : '');
  const ts = f.addedAt || f.updatedAt;
  if (ts) {
    try {
      return new Date(ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
    } catch {}
  }
  return f.device || deviceName;
}

// --------------------------------------------------------------------------
// 2. ENHANCED LIBRARY VIEW, TOOLBAR, BREADCRUMB, LIST/GRID RENDERING
// --------------------------------------------------------------------------
function mmLibRowEnhanced(f) {
  const able = !isDisconnected();
  const isStar = !!f.starred;
  const folderName = folder(f.folder)?.name || 'Library';
  if (mmLibViewMode === 'grid') {
    return '<div class="mm-file-card movable" ' + (able ? 'data-file-key="' + safe(f.id) + '"' : '') + '>' +
      '<div class="mm-file-card-top">' +
        '<span class="mm-file-card-ico">' + fileIcon(f) + '</span>' +
        '<div class="mm-file-card-acts">' +
          '<button type="button" class="mm-star-btn' + (isStar ? ' is-star' : '') + '" data-act="mmToggleStar" data-val="' + safe(f.id) + '" aria-label="Bintangi ' + safe(f.name) + '" title="Beri / hapus bintang">' + ic(isStar ? 'StarFilled' : 'StarOutline') + '</button>' +
          btn(ic('More'), 'fileOptions', 'iconbtn dots', valAttr(f.id) + ' aria-label="Opsi ' + safe(f.name) + '"') +
        '</div>' +
      '</div>' +
      btn('<strong class="mm-file-card-name">' + safe(f.name) + '</strong><small class="mm-file-card-meta">' + safe(folderName) + ' · ' + safe(formatSize(f.size || 0)) + '</small>', 'readDoc', 'docButton mm-file-card-btn', valAttr(f.id)) +
    '</div>';
  }
  // Drive-style List View Row
  return '<div class="docRow movable mm-list-row" ' + (able ? 'data-file-key="' + safe(f.id) + '"' : '') + '>' +
    (able ? miniIcon('Grip', 'Seret ' + f.name, 'moveDoc', f.id, 'docGrip') : '') +
    btn(
      fileIcon(f) +
      '<span class="grow mm-list-name"><strong>' + safe(f.name) + '</strong><small class="mm-list-mob-meta">' + safe(fileInfo(f)) + '</small></span>' +
      '<span class="mm-col-folder">' + safe(folderName) + '</span>' +
      '<span class="mm-col-size">' + safe(formatSize(f.size || 0)) + '</span>' +
      '<span class="mm-col-mod">' + safe(mmFormatModified(f)) + '</span>',
      'readDoc', 'docButton mm-list-btn', valAttr(f.id)
    ) +
    '<button type="button" class="mm-star-btn' + (isStar ? ' is-star' : '') + '" data-act="mmToggleStar" data-val="' + safe(f.id) + '" aria-label="Bintangi ' + safe(f.name) + '" title="Beri / hapus bintang">' + ic(isStar ? 'StarFilled' : 'StarOutline') + '</button>' +
    btn(ic('More'), 'fileOptions', 'iconbtn dots', valAttr(f.id) + ' aria-label="Opsi ' + safe(f.name) + '"') +
  '</div>';
}

function mmRenderFileCollection(files, emptyMsg = 'Belum ada berkas di sini. Tarik & jatuhkan berkas dari laptop ke sini atau klik Unggah.') {
  const sorted = mmSortFiles(mmFilterByType(files));
  if (!sorted.length) {
    return '<div class="mm-empty-drop">' + ic('Upload') + '<p>' + safe(emptyMsg) + '</p></div>';
  }
  if (mmLibViewMode === 'grid') {
    return '<div class="mm-file-grid">' + sorted.map(mmLibRowEnhanced).join('') + '</div>';
  }
  return '<div class="mm-list-header"><span>Nama</span><span class="mm-col-folder">Folder</span><span class="mm-col-size">Ukuran</span><span class="mm-col-mod">Info</span></div>' +
    '<div class="mm-list-body">' + sorted.map(mmLibRowEnhanced).join('') + '</div>';
}

function mmLibToolbarHtml() {
  const types = [
    ['all', 'Semua tipe'],
    ['pdf', 'PDF'],
    ['doc', 'Dokumen'],
    ['img', 'Gambar'],
    ['ppt', 'Presentasi']
  ];
  const sortLabels = { newest: 'Terbaru', name: 'Nama A–Z', size: 'Ukuran' };
  return '<div class="mm-lib-toolbar">' +
    '<div class="mm-type-chips">' +
      types.map(([k, lbl]) => btn(lbl, 'mmLibType', 'mm-type-chip' + (mmLibTypeFilter === k ? ' on' : ''), valAttr(k))).join('') +
    '</div>' +
    '<div class="mm-lib-controls">' +
      '<select id="mmLibSortSel" class="mm-sort-select" aria-label="Urutkan berkas">' +
        Object.entries(sortLabels).map(([k, v]) => '<option value="' + k + '"' + (mmLibSortMode === k ? ' selected' : '') + '>Urut: ' + v + '</option>').join('') +
      '</select>' +
      '<div class="mm-view-toggle" role="group" aria-label="Mode tampilan">' +
        btn(ic('ListView'), 'mmLibView', 'mm-vt-btn' + (mmLibViewMode === 'list' ? ' on' : ''), 'data-val="list" title="Tampilan Daftar"') +
        btn(ic('GridView'), 'mmLibView', 'mm-vt-btn' + (mmLibViewMode === 'grid' ? ' on' : ''), 'data-val="grid" title="Tampilan Grid"') +
      '</div>' +
    '</div>' +
  '</div>';
}

// Override libraryView & libraryContent cleanly for Drive-Pro features
const _origLibraryView = typeof libraryView === 'function' ? libraryView : null;
libraryView = function() {
  if (driveView) return cloudView();
  return '<div class="intro"><div><h1>Library</h1>' +
    btn(ic(isDisconnected() ? 'Phone' : 'Cloud') + (nativeMode && cloudKey && !hosted ? ' Akun lama · ' : ' Lokal · ') + deviceName, 'account', 'cloudLink') +
    '</div>' +
    (isDisconnected() ? btn('Hubungkan', 'net', 'primary uploadBtn') : btn(ic('Upload') + ' Unggah', 'upload', 'primary uploadBtn')) +
    '</div>' +
    storageTabs() +
    '<label class="searchDoc">' + ic('Search') + '<input id="libSearch" autocomplete="off" type="search" placeholder="Cari berkas, folder, atau kelompok" value="' + safe(libSearch) + '"></label>' +
    (!isDisconnected() ? '<div class="shelfFilters">' +
      chip('Semua', 'shelf', 'home', libMode === 'home' || libMode === 'all') +
      chip('Berbintang', 'shelf', 'starred', libMode === 'starred') +
      chip('Terbaru', 'shelf', 'recent', libMode === 'recent') +
      chip('Offline', 'shelf', 'offline', libMode === 'offline') +
      btn('Sampah', 'openTrash', 'chip') +
    '</div>' : '') +
    mmLibToolbarHtml() +
    '<div id="libContent">' + libraryContent() + '</div>';
};

libraryContent = function() {
  const q = libSearch.trim().toLocaleLowerCase('id');
  const match = s => s.toLocaleLowerCase('id').includes(q);
  const allLib = libraryFiles();

  if (libMode === 'offline' || isDisconnected()) {
    const local = allLib.filter(f => isPinned(f.id) && (!q || match(f.name + ' ' + pathOf(f.folder))));
    return caption('Offline di ' + deviceName, '<small>' + local.length + ' berkas</small>') +
      mmRenderFileCollection(local, q ? 'Berkas tidak ditemukan.' : 'Belum ada salinan offline.');
  }
  if (libMode === 'starred') {
    const stars = allLib.filter(f => f.starred && (!q || match(f.name + ' ' + pathOf(f.folder))));
    return caption('Berbintang', '<small>' + stars.length + ' berkas</small>') +
      mmRenderFileCollection(stars, 'Belum ada berkas berbintang. Klik ikon bintang atau klik kanan berkas untuk menandai.');
  }
  if (libMode === 'recent') {
    const rec = recentFiles().filter(f => !q || match(f.name + ' ' + pathOf(f.folder)));
    return caption('Terbaru dibuka', '<small>' + rec.length + ' berkas</small>') +
      mmRenderFileCollection(rec, 'Belum ada berkas yang baru dibuka.');
  }
  if (q) {
    const found = allLib.filter(f => match(f.name + ' ' + pathOf(f.folder)));
    const fMatched = folders().filter(f => match(f.name));
    return caption('Hasil pencarian', subButton('Bersihkan', 'folder', '')) +
      (fMatched.length ? '<div class="folderGrid">' + fMatched.map(folderCard).join('') + '</div>' : '') +
      mmRenderFileCollection(found, 'Tidak ada berkas yang cocok.');
  }

  const crumb = libFolder ? crumbPath() : '<div class="path"><span class="mm-crumb-root">' + ic('Library') + ' Library</span></div>';
  const nested = folders().filter(x => x.parent === libFolder);
  const folderSection = caption(libFolder ? 'Subfolder' : 'Folder', subButton(ic('Plus') + ' Folder', 'newFolder', '')) +
    (nested.length ? '<div class="folderGrid">' + nested.map(folderCard).join('') + '</div>' : hint('Belum ada subfolder di sini.'));

  const docs = libFolder ? allLib.filter(f => f.folder === libFolder) : allLib;
  const filesSection = caption(libFolder ? 'Berkas di ' + (folder(libFolder)?.name || 'folder') : 'Semua berkas (' + docs.length + ')', '') +
    mmRenderFileCollection(docs);

  return crumb +
    '<div class="mm-lib-stack">' +
      '<section class="mm-folder-sec">' + folderSection + '</section>' +
      '<section class="mm-files-sec">' + filesSection + '</section>' +
    '</div>';
};

// Patch paintBatch so Cut items appear visually dimmed & batchBar shows crisp Desktop hints
const _origPaintBatch = typeof paintBatch === 'function' ? paintBatch : null;
if (_origPaintBatch) {
  paintBatch = function() {
    _origPaintBatch();
    const cutSet = new Set(batchClip?.cut ? batchClip.keys : []);
    for (const n of batchNodes()) {
      n.classList.toggle('mm-cut-dim', cutSet.has(n.dataset.batch));
    }
    const bar = $('batchBar');
    if (bar && !pickedKeys.size && !batchSelecting && !batchClip) {
      const hintEl = bar.querySelector('small');
      if (hintEl) hintEl.textContent = 'Seret kursor untuk blok banyak berkas, klik kanan untuk opsi, atau jatuhkan berkas dari laptop.';
    }
  };
}

// --------------------------------------------------------------------------
// 3. MARQUEE / DRAG-SELECT MULTI-FILE WITH CURSOR (Feature #1)
// --------------------------------------------------------------------------
let mmMarqueeJustFinished = false;
(function setupMarqueeSelect() {
  let active = false, started = false, sx = 0, sy = 0, additive = false, basePicked = new Set();
  let boxEl = null;

  function rectsIntersect(a, b) {
    return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
  }

  document.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !batchActive() || moving) return;
    if (e.target.closest('button,a,input,select,textarea,label,.dots,.docGrip,.mm-star-btn,#mm-ctx-menu,#batchBar,.gdTabs,.shelfFilters,.mm-lib-toolbar,.searchDoc,.top,.nav')) return;
    if (!e.target.closest('#libContent,#gdRows,.main')) return;

    // If user clicked directly on a [data-batch] item, let drag-to-folder or click handle it
    if (e.target.closest('[data-batch]')) return;

    active = true;
    started = false;
    sx = e.clientX;
    sy = e.clientY;
    additive = !!(e.ctrlKey || e.metaKey || e.shiftKey);
    basePicked = additive ? new Set(pickedKeys) : new Set();
  });

  document.addEventListener('pointermove', e => {
    if (!active) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!started && Math.hypot(dx, dy) < 6) return;

    if (!started) {
      started = true;
      boxEl = document.createElement('div');
      boxEl.id = 'mm-marquee-box';
      document.body.appendChild(boxEl);
      document.body.classList.add('mm-selecting-now');
    }
    const left = Math.min(sx, e.clientX);
    const top = Math.min(sy, e.clientY);
    const width = Math.abs(dx);
    const height = Math.abs(dy);
    boxEl.style.left = left + 'px';
    boxEl.style.top = top + 'px';
    boxEl.style.width = width + 'px';
    boxEl.style.height = height + 'px';

    const selRect = { left, top, right: left + width, bottom: top + height };
    const next = new Set(basePicked);
    for (const node of batchNodes()) {
      const r = node.getBoundingClientRect();
      if (rectsIntersect(selRect, r)) next.add(node.dataset.batch);
    }
    pickedKeys = next;
    batchSelecting = pickedKeys.size > 0;
    paintBatch();
  });

  function finishMarquee() {
    if (!active) return;
    active = false;
    if (boxEl) { boxEl.remove(); boxEl = null; }
    document.body.classList.remove('mm-selecting-now');
    if (started) {
      mmMarqueeJustFinished = true;
      setTimeout(() => { mmMarqueeJustFinished = false; }, 120);
    } else if (!additive && pickedKeys.size) {
      clearPicked();
    }
    started = false;
  }

  document.addEventListener('pointerup', finishMarquee);
  document.addEventListener('pointercancel', finishMarquee);
})();

// --------------------------------------------------------------------------
// 4. FLOATING RIGHT-CLICK CONTEXT MENU (Single & Multi-Block) (Feature #2 & E)
// --------------------------------------------------------------------------
function mmCloseCtxMenu() {
  const m = $('mm-ctx-menu');
  if (m) m.remove();
}
document.addEventListener('pointerdown', e => {
  if (!e.target.closest('#mm-ctx-menu')) mmCloseCtxMenu();
});
window.addEventListener('scroll', mmCloseCtxMenu, true);

function mmSafeRenameFile(id) {
  if (typeof deskActions !== 'undefined' && typeof deskActions.renameFile === 'function') return deskActions.renameFile(id);
  if (typeof libActions !== 'undefined' && typeof libActions.renameFile === 'function') return libActions.renameFile(id);
  const f = doc(id);
  if (!f) return;
  openSheet(
    sheetTitle('Ubah nama berkas') +
    '<form id="mmRenForm" class="stack">' +
      input('mmRenInput', 'Nama berkas', f.name, 'text', 'required maxlength="140"') +
      submit('Simpan nama') +
    '</form>'
  );
  $('mmRenForm').onsubmit = e => {
    e.preventDefault();
    const next = val('mmRenInput').trim();
    if (!next) return notify('Isi nama berkas.');
    f.name = next;
    if (persist()) { closeSheet(); render(); notify('Nama berkas diperbarui.'); }
  };
}

function mmOpenBulkMoveSheet(keys) {
  const targets = { '': 'Library (Utama)', ...Object.fromEntries(folders().map(f => [f.id, pathOf(f.id)])) };
  openSheet(
    sheetTitle('Pindahkan ' + keys.length + ' item') +
    select('mmBulkMoveDest', 'Folder tujuan', targets, libFolder) +
    btn('Pindahkan sekarang', 'mmConfirmBulkMove', 'primary')
  );
  sheet.dataset.bulkKeys = JSON.stringify(keys);
}

function mmDeleteBatchItems(keys) {
  if (driveView) {
    return notify('Untuk menghapus item di Drive, buka menu titik tiga pada item tersebut.');
  }
  const fileIds = keys.filter(k => k[0] === 'f').map(k => k.slice(1));
  const dirIds = keys.filter(k => k[0] === 'd').map(k => k.slice(1));
  if (!fileIds.length && !dirIds.length) return;

  if (fileIds.length === 1 && !dirIds.length) {
    askDeleteFile(fileIds[0]);
    return;
  }
  openSheet(
    sheetTitle('Hapus ' + keys.length + ' item?') +
    hint('Berkas lokal akan dipindahkan ke Sampah (dapat dipulihkan 30 hari). Folder yang dihapus akan memindahkan isinya ke folder induk.') +
    btn('Pindahkan ke Sampah', 'mmConfirmBulkDelete', 'primary') +
    btn('Batal', 'close', 'link')
  );
  sheet.dataset.bulkKeys = JSON.stringify(keys);
}

document.addEventListener('contextmenu', e => {
  if (tab !== 'library' || dlg.open || isDisconnected()) return;
  if (e.target.closest('input,textarea,select,.top,.nav')) return;

  const itemEl = e.target.closest('[data-batch]');
  const inLibArea = itemEl || e.target.closest('#libContent,#gdRows,.main');
  if (!inLibArea) return;

  e.preventDefault();
  mmCloseCtxMenu();

  let items = [];
  if (itemEl && batchActive()) {
    const k = itemEl.dataset.batch;
    if (!pickedKeys.has(k)) {
      pickedKeys = new Set([k]);
      batchAnchor = k;
      batchSelecting = true;
      paintBatch();
    }
    const sel = [...pickedKeys];
    const isMulti = sel.length > 1;

    if (isMulti) {
      const localFiles = !driveView ? sel.filter(x => x[0] === 'f').map(x => x.slice(1)) : [];
      items = [
        { header: sel.length + ' item dipilih' },
        { icon: 'Copy', label: 'Salin ' + sel.length + ' item', kbd: 'Ctrl+C', fn: () => batchTake(false) },
        { icon: 'Scissors', label: 'Potong ' + sel.length + ' item', kbd: 'Ctrl+X', fn: () => batchTake(true) },
        ...(!driveView ? [{ icon: 'Folder', label: 'Pindahkan ke folder…', fn: () => mmOpenBulkMoveSheet(sel) }] : []),
        ...(localFiles.length ? [
          { sep: true },
          { icon: 'StarOutline', label: 'Beri bintang (' + localFiles.length + ' berkas)', fn: () => {
            localFiles.forEach(id => { const f = doc(id); if (f) f.starred = true; });
            if (persist()) { clearPicked(); render(); notify(localFiles.length + ' berkas ditandai Berbintang.'); }
          }},
          { icon: 'Download', label: 'Unduh ' + localFiles.length + ' berkas', fn: async () => {
            for (const id of localFiles) await downloadDoc(id);
          }}
        ] : []),
        { sep: true },
        { icon: 'BoxBin', label: 'Hapus ' + sel.length + ' item', kbd: 'Del', danger: true, fn: () => mmDeleteBatchItems(sel) }
      ];
    } else {
      const k0 = sel[0];
      const isDir = k0[0] === 'd';
      const id = k0.slice(1);
      if (isDir) {
        const f = driveView ? gdBy(id) : folder(id);
        items = [
          { header: f?.name || 'Folder' },
          { icon: 'Folder', label: 'Buka folder', fn: () => driveView ? gdGo(id) : goFolder(id) },
          { sep: true },
          { icon: 'Copy', label: 'Salin', kbd: 'Ctrl+C', fn: () => batchTake(false) },
          { icon: 'Scissors', label: 'Potong', kbd: 'Ctrl+X', fn: () => batchTake(true) },
          ...(!driveView ? [
            { icon: 'Pencil', label: 'Ganti nama & warna', kbd: 'F2', fn: () => deskActions.localEdit(id) },
            { icon: 'Folder', label: 'Pindahkan folder', fn: () => deskActions.localMove(id) },
            { icon: 'Cloud', label: 'Salin ke Drive', fn: () => (deskActions.sendFolder ? deskActions.sendFolder(id) : libActions.sendFolder?.(id)) },
            { sep: true },
            { icon: 'BoxBin', label: f?.isGroup ? 'Sembunyikan folder' : 'Hapus folder', kbd: 'Del', danger: true, fn: () => (deskActions.localDrop ? deskActions.localDrop(id) : removeFolder(id)) }
          ] : [])
        ];
      } else {
        const f = driveView ? gdBy(id) : doc(id);
        items = [
          { header: f?.name || 'Berkas' },
          ...(!driveView ? [
            { icon: 'Eye', label: 'Buka / Pratinjau', kbd: 'Spasi', fn: () => readDoc(id) },
            { icon: f?.starred ? 'StarFilled' : 'StarOutline', label: f?.starred ? 'Hapus bintang' : 'Beri bintang', fn: () => mmToggleStarDoc(id) },
            { sep: true },
            { icon: 'Paperclip', label: 'Tautkan ke agenda', fn: () => linkTask(id) },
            { icon: 'CalendarDays', label: 'Buat agenda dari berkas ini', fn: () => (typeof scheduleStudy === 'function' ? scheduleStudy(id) : libActions.study?.(id)) },
            { sep: true },
            { icon: 'Copy', label: 'Salin', kbd: 'Ctrl+C', fn: () => batchTake(false) },
            { icon: 'Scissors', label: 'Potong', kbd: 'Ctrl+X', fn: () => batchTake(true) },
            { icon: 'Folder', label: 'Pindahkan ke folder…', fn: () => moveDoc(id) },
            { icon: 'Pencil', label: 'Ganti nama', kbd: 'F2', fn: () => mmSafeRenameFile(id) },
            { sep: true },
            { icon: 'Cloud', label: 'Salin ke Drive', fn: () => (deskActions.sendFile ? deskActions.sendFile(id) : libActions.sendFile?.(id)) },
            { icon: 'Download', label: 'Unduh ke perangkat', fn: () => downloadDoc(id) },
            { icon: 'BoxBin', label: 'Hapus ke Sampah', kbd: 'Del', danger: true, fn: () => askDeleteFile(id) }
          ] : [
            { icon: 'Copy', label: 'Salin', kbd: 'Ctrl+C', fn: () => batchTake(false) },
            { icon: 'Scissors', label: 'Potong', kbd: 'Ctrl+X', fn: () => batchTake(true) }
          ])
        ];
      }
    }
  } else {
    // Empty area right-click menu
    items = [
      ...(batchClip ? [{ icon: 'Clipboard', label: 'Tempel ' + batchClip.keys.length + ' item', kbd: 'Ctrl+V', fn: () => deskActions.batchPaste() }, { sep: true }] : []),
      { icon: 'Upload', label: 'Unggah berkas ke sini', fn: () => uploadPanel(false) },
      { icon: 'Folder', label: 'Buat folder baru', fn: () => newFolder() },
      { sep: true },
      { icon: 'ListView', label: 'Pilih semua', kbd: 'Ctrl+A', fn: () => deskActions.batchAll() },
      { icon: mmLibViewMode === 'grid' ? 'ListView' : 'GridView', label: mmLibViewMode === 'grid' ? 'Ganti ke tampilan Daftar' : 'Ganti ke tampilan Grid', fn: () => deskActions.mmLibView(mmLibViewMode === 'grid' ? 'list' : 'grid') }
    ];
  }

  const menu = document.createElement('div');
  menu.id = 'mm-ctx-menu';
  menu.setAttribute('role', 'menu');
  menu.innerHTML = items.map((it, idx) => {
    if (it.sep) return '<hr class="mm-ctx-sep">';
    if (it.header) return '<div class="mm-ctx-head">' + safe(it.header) + '</div>';
    return '<button type="button" class="mm-ctx-item' + (it.danger ? ' danger' : '') + '" data-ctx-idx="' + idx + '">' +
      '<span class="mm-ctx-ico">' + ic(it.icon) + '</span>' +
      '<span class="mm-ctx-lbl">' + safe(it.label) + '</span>' +
      (it.kbd ? '<kbd class="mm-ctx-kbd">' + safe(it.kbd) + '</kbd>' : '') +
    '</button>';
  }).join('');

  document.body.appendChild(menu);
  const mw = menu.offsetWidth || 240, mh = menu.offsetHeight || 260;
  const x = Math.min(window.innerWidth - mw - 10, Math.max(10, e.clientX));
  const y = Math.min(window.innerHeight - mh - 10, Math.max(10, e.clientY));
  menu.style.left = x + 'px';
  menu.style.top = y + 'px';

  menu.onclick = ev => {
    const btnEl = ev.target.closest('[data-ctx-idx]');
    if (!btnEl) return;
    const item = items[Number(btnEl.dataset.ctxIdx)];
    mmCloseCtxMenu();
    if (item?.fn) item.fn();
  };
});

// --------------------------------------------------------------------------
// 5. EXTRA KEYBOARD SHORTCUTS: F2, Delete, Space (Quick Preview), Esc (Feature #3 & C)
// --------------------------------------------------------------------------
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('mm-ctx-menu')) {
    mmCloseCtxMenu();
    return;
  }
  // Space to close quick preview if already open
  if (e.key === ' ' && dlg.open && $('pdfSheet') && !e.target.closest('input,textarea,select,button')) {
    e.preventDefault();
    closeSheet();
    return;
  }
  if (!batchActive() || moving || e.target.closest('input,textarea,select,[contenteditable]')) return;

  if (e.key === 'F2' && pickedKeys.size === 1 && !driveView) {
    e.preventDefault();
    const k = [...pickedKeys][0];
    if (k[0] === 'f') mmSafeRenameFile(k.slice(1));
    else deskActions.localEdit(k.slice(1));
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && pickedKeys.size && !driveView) {
    e.preventDefault();
    mmDeleteBatchItems([...pickedKeys]);
  } else if (e.key === ' ' && pickedKeys.size === 1 && !driveView) {
    const k = [...pickedKeys][0];
    if (k[0] === 'f') {
      e.preventDefault();
      readDoc(k.slice(1));
    }
  }
});

// --------------------------------------------------------------------------
// 6. DRAG & DROP UPLOAD DIRECTLY FROM LAPTOP INTO CURRENT FOLDER (Feature A)
// --------------------------------------------------------------------------
(function setupDesktopFileDrop() {
  let depth = 0, overlay = null;

  function isExternalFiles(e) {
    return e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
  }
  function hideOverlay() {
    depth = 0;
    if (overlay) { overlay.remove(); overlay = null; }
  }

  document.addEventListener('dragenter', e => {
    if (tab !== 'library' || dlg.open || isDisconnected() || !isExternalFiles(e)) return;
    e.preventDefault();
    depth++;
    if (!overlay) {
      const destName = driveView ? (driveView === 'space' ? 'Drive Akademik Ugga' : 'Drive Saya') : (folder(libFolder)?.name || 'Library');
      overlay = document.createElement('div');
      overlay.id = 'mm-drop-zone';
      overlay.innerHTML = '<div class="mm-drop-box">' + ic('Upload') +
        '<h3>Jatuhkan berkas untuk mengunggah</h3>' +
        '<p>Akan disimpan langsung ke <b>' + safe(destName) + '</b> (maks. 64 MB/berkas)</p></div>';
      document.body.appendChild(overlay);
    }
  });
  document.addEventListener('dragover', e => {
    if (tab === 'library' && !dlg.open && isExternalFiles(e)) e.preventDefault();
  });
  document.addEventListener('dragleave', e => {
    if (!overlay) return;
    depth--;
    if (depth <= 0) hideOverlay();
  });
  document.addEventListener('drop', async e => {
    if (!overlay) return;
    e.preventDefault();
    hideOverlay();
    const dropped = [...(e.dataTransfer?.files || [])];
    if (!dropped.length) return;
    if (driveView) {
      uploadPanel(false);
      chooseFiles(dropped);
      notify('Klik "Unggah ke Drive Saya" untuk mengirim berkas.');
      return;
    }
    if (dropped.some(f => !f.size || f.size > 64 * 1024 * 1024)) {
      return notify('Pilih berkas berisi data, maksimal 64 MB per berkas.');
    }
    try {
      const nowTs = Date.now();
      const list = dropped.map(f => ({
        id: createId(),
        name: f.name,
        library: true,
        size: f.size,
        type: f.type || 'application/octet-stream',
        device: deviceName,
        folder: libFolder || '',
        addedAt: nowTs,
        starred: false,
        bytes: f.slice(0, f.size, f.type)
      }));
      await storeFiles(list);
      for (const { bytes, ...meta } of list) {
        (db.docs ??= []).unshift(meta);
      }
      if (persist()) {
        render();
        notify(list.length + ' berkas berhasil diunggah ke ' + (folder(libFolder)?.name || 'Library') + '.');
      } else {
        await discardBytes(list.map(x => x.id));
      }
    } catch {
      notify('Gagal mengunggah berkas. Periksa ruang penyimpanan browser.');
    }
  });
})();

// --------------------------------------------------------------------------
// 7. PROFIL & PENGATURAN PAGE + RIWAYAT AGENDA DI DALAM PENGATURAN (Revisi #5)
// --------------------------------------------------------------------------
function mmRenderHistoryList() {
  const q = mmHistQuery.trim().toLowerCase();
  const list = tasks.filter(t => {
    if (mmHistGroup && t.group !== mmHistGroup) return false;
    if (q && ![t.title, groupText(t), kind(t)?.name, t.notes, t.place].join(' ').toLowerCase().includes(q)) return false;
    if (mmHistMode === 'done') return !!t.done;
    if (mmHistMode === 'cancel') return !!t.cancel;
    if (mmHistMode === 'late') return !t.done && !t.cancel && overdue(t);
    if (mmHistMode === 'active') return !t.done && !t.cancel;
    return true;
  }).sort((a, b) => (mmHistMode === 'done' || mmHistMode === 'cancel' ? -1 : 1) * (a.due || '').localeCompare(b.due || ''));
  return listByDay(list);
}

function openAgendaHistorySheet(initialMode = 'done') {
  mmHistMode = ['done', 'cancel', 'late', 'active', 'every'].includes(initialMode) ? initialMode : 'done';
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
        btn('Statistik 7 hari', 'stats', 'mm-pill-btn') +
      '</div>' +
    '</div>' +
    '<div id="mmHistBody" class="stack" style="margin-top:12px">' + mmRenderHistoryList() + '</div>'
  );
  $('mmHistSearch').oninput = e => { mmHistQuery = e.target.value; $('mmHistBody').innerHTML = mmRenderHistoryList(); };
  $('mmHistGroupSel').onchange = e => { mmHistGroup = e.target.value; $('mmHistBody').innerHTML = mmRenderHistoryList(); };
}

function profileSettingsPage() {
  setAccent(readAccent());
  const name = shownName() || 'Pengguna MaMind';
  const initials = name.split(/\s+/).map(w => w[0] || '').join('').toUpperCase().slice(0, 2) || 'MM';
  const activeCount = tasks.filter(t => !t.done && !t.cancel).length;
  const doneCount = tasks.filter(t => t.done).length;
  const alarmCount = typeof mmLoadAlarms === 'function' ? mmLoadAlarms().filter(a => a.enabled).length : 0;
  const accentLabel = Object.keys(accents).find(k => accents[k] === readAccent()) || readAccent().toUpperCase();

  return '<div class="mm-profile-page">' +
    '<section class="card mm-profile-hero">' +
      '<div class="mm-profile-id">' +
        '<span class="mm-avatar-lg">' + safe(initials) + '</span>' +
        '<div class="grow">' +
          '<h2>' + safe(name) + '</h2>' +
          '<p class="hint" style="margin:2px 0 0">' + (hosted ? 'Akun Google · Sinkronisasi aktif' : 'Profil Lokal · ' + deviceName) + '</p>' +
        '</div>' +
      '</div>' +
      '<div class="mm-head-actions">' +
        btn(ic('Pencil') + ' Ubah nama', 'renameMe', 'mm-pill-btn') +
        btn(ic('Cloud') + ' Akun & perangkat', 'account', 'mm-pill-btn active') +
      '</div>' +
    '</section>' +

    '<div class="mm-stat-strip">' +
      btn('<b>' + activeCount + '</b><span>Agenda aktif</span>', 'mmOpenHistory', 'mm-stat-tile', 'data-val="active"') +
      btn('<b>' + doneCount + '</b><span>Riwayat selesai</span>', 'mmOpenHistory', 'mm-stat-tile', 'data-val="done"') +
      btn('<b>' + alarmCount + '</b><span>Alarm aktif</span>', 'home', 'mm-stat-tile') +
    '</div>' +

    '<section class="card">' +
      '<div class="sectionhead"><h2>Riwayat & Statistik</h2></div>' +
      '<div class="menu">' +
        menuRow('HistoryClock', 'Riwayat & arsip agenda', 'Agenda selesai (' + doneCount + '), batal, dan pencarian riwayat', 'mmOpenHistory', 'done') +
        menuRow('ListLines', 'Statistik 7 hari terakhir', 'Ringkasan progres penyelesaian per kelompok', 'stats') +
      '</div>' +
    '</section>' +

    '<section class="card">' +
      '<div class="sectionhead"><h2>Pengaturan MaMind</h2></div>' +
      '<div class="menu settingsMenu">' +
        menuRow('Palette', 'Warna & tampilan', accentLabel + ' · Tema terang/gelap & ukuran teks', 'palettePanel') +
        menuRow('Adjust', 'Atur beranda', 'Susun urutan atau sembunyikan kartu beranda', 'arrange') +
        menuRow('MoonStar', 'Sholat 5 Waktu', 'Kota Kemenag RI, GPS, pra-adzan & suara adzan', 'mmSholatSettings') +
        menuRow('Music', 'Nada dering & suara', '20 nada bawaan MaMind & unggah audio perangkat', 'mmToneStudio') +
        menuRow('AlarmClock', 'Alarm & pengingat', 'Profil pengingat, tunda alarm, fokus & jam tenang', 'prefMenu', 'alarms') +
        menuRow('Layers', 'Kelompok & agenda', 'Kelola kelompok, ikon Soft Tinted & pintasan waktu', 'prefMenu', 'agenda') +
        menuRow('Stopwatch', 'Timer belajar', 'Hitung mundur dan sesi Pomodoro', 'openClock') +
        menuRow('Bell', 'Izin browser & uji layar', 'Notifikasi, mikrofon, audio, uji notif 40dp & layar alarm', 'permissions') +
        menuRow('BriefcaseBusiness', 'Data & cadangan', 'Ekspor/impor cadangan & sinkronisasi perangkat', 'prefMenu', 'data') +
      '</div>' +
      '<p class="version" style="margin-top:14px">' + btn('Tentang MaMind v0.8.1', 'about', 'link') + '</p>' +
    '</section>' +
  '</div>';
}

// Listen for sort dropdown change inside Library
document.addEventListener('change', e => {
  if (e.target?.id === 'mmLibSortSel') {
    mmLibSortMode = e.target.value;
    writeLocal('mm_lib_sort', mmLibSortMode);
    if ($('libContent')) { $('libContent').innerHTML = libraryContent(); paintBatch(); }
  }
});

// Register all new actions in deskActions
Object.assign(deskActions, {
  mmToggleStar: mmToggleStarDoc,
  mmLibView: mode => {
    mmLibViewMode = mode === 'grid' ? 'grid' : 'list';
    writeLocal('mm_lib_view', mmLibViewMode);
    render();
  },
  mmLibType: t => {
    mmLibTypeFilter = t || 'all';
    render();
  },
  mmOpenHistory: mode => openAgendaHistorySheet(mode || 'done'),
  mmHistTab: mode => openAgendaHistorySheet(mode || 'done'),
  mmConfirmBulkMove: () => {
    const keys = JSON.parse(sheet.dataset.bulkKeys || '[]');
    const target = val('mmBulkMoveDest');
    closeSheet();
    if (!keys.length) return;
    batchStart({ cut: true, keys, cloud: false }, target);
  },
  mmConfirmBulkDelete: () => {
    const keys = JSON.parse(sheet.dataset.bulkKeys || '[]');
    closeSheet();
    const fileIds = keys.filter(k => k[0] === 'f').map(k => k.slice(1));
    const dirIds = keys.filter(k => k[0] === 'd').map(k => k.slice(1));
    for (const id of fileIds) {
      const f = doc(id);
      if (f) { f.library = false; if (!fileInUse(id)) f.deletedAt = Date.now(); }
    }
    for (const id of dirIds) {
      if (folder(id)) removeFolder(id);
    }
    if (persist()) {
      clearPicked();
      render();
      notify(keys.length + ' item dipindahkan ke Sampah.');
    }
  }
});
