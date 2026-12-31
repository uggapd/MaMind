/* MaMind v0.8.1 — Menu Cepat Opsi 2, Gestur Tahan & Geser Tombol +, Panel Izin Web */
let mmSuppressPlusTap = false;

function openPlusQuickMenu() {
  if (mmSuppressPlusTap) { mmSuppressPlusTap = false; return; }
  const prev = $('mm-plus-backdrop');
  if (prev) prev.remove();

  const bd = document.createElement('div');
  bd.id = 'mm-plus-backdrop';
  bd.innerHTML =
    '<div class="mm-plus-sheet" role="dialog" aria-label="Buat baru">' +
      '<h3>Mau buat apa?</h3>' +
      '<p class="mm-sub">Tips: Tahan tombol + lalu geser kiri (Suara Alarm) atau kanan (Suara Agenda).</p>' +
      '<div class="mm-plus-options">' +
        '<button type="button" class="mm-plus-opt" data-opt="agenda">' +
          '<span class="mm-soft-badge" style="--badge-c:#246348">' + ic('CalendarMinimal') + '</span>' +
          '<span><strong>Buat Agenda</strong><small>Jadwal kegiatan, tugas, tenggat & lampiran</small></span>' +
        '</button>' +
        '<button type="button" class="mm-plus-opt" data-opt="alarm">' +
          '<span class="mm-soft-badge" style="--badge-c:#d96b27">' + ic('AlarmClock') + '</span>' +
          '<span><strong>Buat Alarm</strong><small>Sekali pakai (auto-hapus) atau alarm rutin</small></span>' +
        '</button>' +
        '<button type="button" class="mm-plus-opt" data-opt="todo">' +
          '<span class="mm-soft-badge" style="--badge-c:#3b66b0">' + ic('ListLines') + '</span>' +
          '<span><strong>Buat To-Do List</strong><small>Catatan harian, rentang jam, atau batch suara</small></span>' +
        '</button>' +
      '</div>' +
    '</div>';

  bd.onclick = e => {
    if (e.target === bd) { bd.remove(); return; }
    const opt = e.target.closest('[data-opt]')?.dataset?.opt;
    if (!opt) return;
    bd.remove();
    if (opt === 'agenda') edit();
    else if (opt === 'alarm') mmOpenAlarmEditor();
    else if (opt === 'todo') todoEditor();
  };
  document.body.appendChild(bd);
}

// Hold-and-Drag Gesture on Nav '+' Button (touch & mouse) — Left: Voice Alarm, Right: Voice Agenda
(function setupPlusHoldDrag() {
  let holdTimer = null, armed = false, startX = 0, dir = '';
  let hud = null;

  function showHud() {
    if (hud) hud.remove();
    hud = document.createElement('div');
    hud.id = 'mm-gesture-hud';
    hud.innerHTML =
      '<span class="mm-gest-side" id="mmGestLeft">' + ic('AlarmClock') + ' Suara Alarm</span>' +
      '<span class="mm-gest-center"></span>' +
      '<span class="mm-gest-side" id="mmGestRight">Suara Agenda ' + ic('CalendarMinimal') + '</span>';
    document.body.appendChild(hud);
  }
  function clearGesture() {
    clearTimeout(holdTimer); holdTimer = null;
    if (hud) { hud.remove(); hud = null; }
    armed = false; dir = '';
  }

  document.addEventListener('pointerdown', e => {
    const plusBtn = e.target.closest('.nav .nbtn.plus');
    if (!plusBtn) return;
    startX = e.clientX;
    dir = '';
    holdTimer = setTimeout(() => {
      armed = true;
      mmSuppressPlusTap = true;
      if (navigator.vibrate) try { navigator.vibrate(18); } catch {}
      showHud();
    }, 240);
  });

  document.addEventListener('pointermove', e => {
    if (!armed) return;
    const dx = e.clientX - startX;
    dir = dx <= -38 ? 'left' : dx >= 38 ? 'right' : '';
    $('mmGestLeft')?.classList.toggle('armed', dir === 'left');
    $('mmGestRight')?.classList.toggle('armed', dir === 'right');
  });

  function onRelease() {
    if (!armed) { clearTimeout(holdTimer); holdTimer = null; return; }
    const chosen = dir;
    clearGesture();
    if (chosen === 'left') {
      mmOpenSmartVoice({ mode: 'alarm', autoStart: true });
    } else if (chosen === 'right') {
      mmOpenSmartVoice({ mode: 'agenda', autoStart: true });
    } else {
      notify('Gestur dibatalkan.');
    }
    setTimeout(() => { mmSuppressPlusTap = false; }, 120);
  }
  document.addEventListener('pointerup', onRelease);
  document.addEventListener('pointercancel', clearGesture);
})();

// Enhanced Web Permissions & Live Test Center
function openWebPermissionsHub() {
  const notifPerm = window.Notification?.permission || 'unsupported';
  openSheet(
    managerHeading('Izin browser & uji layar', 'settings') +
    hint('Aktifkan izin berikut agar notifikasi, suara, mikrofon Smart Voice, dan lokasi sholat berjalan optimal di Web.') +
    '<div class="stack">' +
      '<div class="settingsRow"><b>Notifikasi browser</b>' + btn(notifPerm === 'granted' ? 'Diizinkan' : 'Aktifkan', 'mmReqNotif', 'chip') + '</div>' +
      '<div class="settingsRow"><b>Izin mikrofon (Smart Voice)</b>' + btn('Uji & izinkan', 'mmReqMic', 'chip') + '</div>' +
      '<div class="settingsRow"><b>Aktivasi audio (Nada & "MaMind!")</b>' + btn(mmAudioUnlocked ? 'Aktif' : 'Aktifkan', 'mmReqAudio', 'chip') + '</div>' +
      '<div class="settingsRow"><b>Lokasi GPS (Jadwal Sholat)</b>' + btn('Deteksi GPS', 'mmSholatGPS', 'chip') + '</div>' +
    '</div>' +
    '<hr class="divider">' +
    '<span class="labels">Uji tampilan & notifikasi v0.8.1</span>' +
    '<div class="chips">' +
      btn('Uji Notif 40dp', 'mmTestNotif40', 'mm-pill-btn active') +
      btn('Uji Layar Alarm', 'mmTestScreenAlarm', 'mm-pill-btn') +
      btn('Uji Layar Agenda', 'mmTestScreenAgenda', 'mm-pill-btn') +
      btn('Uji Layar Sholat', 'mmTestScreenSholat', 'mm-pill-btn') +
      btn('Uji Smart Voice', 'mmTestSmartVoice', 'mm-pill-btn') +
    '</div>'
  );
}

// Wire v0.8.1 deskActions
Object.assign(deskActions, {
  mmTodoVoice: () => mmOpenSmartVoice({ mode: 'todo', autoStart: true }),
  mmTodoNotifToggle: () => {
    const next = !mmTodoNotifEnabled();
    mmSetTodoNotifEnabled(next);
    render();
    notify(next ? 'Notifikasi To-Do berwaktu diaktifkan.' : 'Notifikasi To-Do dimatikan.');
  },
  mmTodoClearAll: () => {
    if (!db.todos.length) return notify('Daftar To-Do sudah kosong.');
    const backup = clone(db.todos);
    db.todos = [];
    if (persist()) {
      render();
      undoNotice('Semua To-Do dihapus (' + backup.length + ' item).', () => {
        db.todos = backup; persist(); render();
      });
    }
  },
  mmReqNotif: async () => {
    try { await Notification.requestPermission(); openWebPermissionsHub(); }
    catch { notify('Browser tidak mendukung Notification API.'); }
  },
  mmReqMic: async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      s.getTracks().forEach(t => t.stop());
      notify('Izin mikrofon aktif!');
    } catch { notify('Izin mikrofon ditolak oleh browser.'); }
  },
  mmReqAudio: () => { mmUnlockAudio(); mmPlayTone(mmTonePrefs().notif, { category: 'notif' }); notify('Audio diaktifkan!'); },
  mmTestNotif40: () => {
    closeSheet();
    mmShowHeadsUp({
      kind: 'agenda',
      group: 'Kepanitiaan',
      urgency: 'urgent',
      badge: '5 mnt',
      title: '5 menit lagi: Rapat Koordinasi',
      body: 'Segera merapat ke ruang diskusi, 5 menit lagi dimulai.'
    });
  },
  mmTestScreenAlarm: () => {
    closeSheet();
    mmOpenRingScreen({ kind: 'alarm', routine: true, clock: '05:00', title: 'Bangun Subuh', subtitle: 'Alarm Rutin · Setiap hari' });
  },
  mmTestScreenAgenda: () => {
    closeSheet();
    mmOpenRingScreen({ kind: 'agenda', group: 'Akademik', clock: '13:30', title: 'Presentasi Tugas Besar', subtitle: 'Akademik · 5 menit lagi' });
  },
  mmTestScreenSholat: () => {
    closeSheet();
    mmOpenRingScreen({ kind: 'sholat', sholatName: 'Maghrib', clock: '18:05', city: mmSholatCfg().city, title: 'Waktu Sholat Maghrib', subtitle: mmSholatCfg().city + ' · Standar Kemenag RI' });
  },
  mmTestSmartVoice: () => { closeSheet(); mmOpenSmartVoice({ mode: 'auto', autoStart: false }); }
});

// Expose public diagnostic handle
window.MaMindV081 = {
  version: '0.8.1-clean',
  tones: MM_TONES,
  openPlusQuickMenu,
  openSmartVoice: mmOpenSmartVoice,
  openRingScreen: mmOpenRingScreen,
  showHeadsUp: mmShowHeadsUp,
  computeSholat: mmTodaySholatTimes
};
