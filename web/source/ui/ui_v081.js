/* MaMind v1.0.1 — Menu Cepat Opsi 2, Gestur Tahan & Geser Tombol + (Android-Smooth), Panel Izin */
let mmSuppressPlusTap = false;

function openPlusQuickMenu() {
  if (mmSuppressPlusTap) { mmSuppressPlusTap = false; return; }
  const prev = $('mm-plus-backdrop');
  if (prev) prev.remove();

  const bd = document.createElement('div');
  bd.id = 'mm-plus-backdrop';
  bd.innerHTML =
    '<div class="mm-plus-sheet" role="dialog" aria-label="Buat baru">' +
      '<h3>Buat baru</h3>' +
      '<div class="mm-plus-options">' +
        '<button type="button" class="mm-plus-opt" data-opt="agenda">' +
          '<span class="mm-soft-badge" style="--badge-c:#246348">' + ic('CalendarMinimal') + '</span>' +
          '<span><strong>Agenda</strong><small>Jadwal & tenggat</small></span>' +
        '</button>' +
        '<button type="button" class="mm-plus-opt" data-opt="alarm">' +
          '<span class="mm-soft-badge" style="--badge-c:#d96b27">' + ic('AlarmClock') + '</span>' +
          '<span><strong>Alarm</strong><small>Sekali atau rutin</small></span>' +
        '</button>' +
        '<button type="button" class="mm-plus-opt" data-opt="todo">' +
          '<span class="mm-soft-badge" style="--badge-c:#3b66b0">' + ic('ListLines') + '</span>' +
          '<span><strong>To-Do List</strong><small>Daftar harian</small></span>' +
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

// Smooth Hold-and-Drag Gesture on Nav '+' Button (Android WebView + Desktop)
// Left: Voice Alarm, Right: Voice Agenda
(function setupPlusHoldDrag() {
  let pressing = false, armed = false, holdTimer = null;
  let activeBtn = null, activePointerId = null;
  let startX = 0, lastX = 0, dir = '';
  let hud = null;

  function haptic(type) {
    if (typeof mmHaptic === 'function') mmHaptic(type);
    else if (navigator.vibrate) {
      try { navigator.vibrate(type === 'success' ? [26, 22, 42] : type === 'hit' ? 18 : 12); } catch {}
    }
  }

  function showHud() {
    if (hud) hud.remove();
    hud = document.createElement('div');
    hud.id = 'mm-gesture-hud';
    hud.innerHTML =
      '<span class="mm-gest-side" id="mmGestLeft">' + ic('AlarmClock') + ' Alarm</span>' +
      '<span class="mm-gest-track"><i class="mm-gest-dot" id="mmGestDot"></i></span>' +
      '<span class="mm-gest-side" id="mmGestRight">Agenda ' + ic('CalendarMinimal') + '</span>';
    document.body.appendChild(hud);
  }

  function armGesture() {
    if (armed || !pressing) return;
    armed = true;
    mmSuppressPlusTap = true;
    clearTimeout(holdTimer);
    holdTimer = null;
    document.body.classList.add('mm-gest-lock');
    if (activeBtn) activeBtn.classList.add('mm-plus-dragging');
    haptic('tick');
    showHud();
    updateVisual(lastX);
  }

  function updateVisual(clientX) {
    if (!armed) return;
    const dx = clientX - startX;
    const clampedBtn = Math.max(-30, Math.min(30, dx * 0.36));
    if (activeBtn) {
      activeBtn.style.transform = 'translate3d(' + clampedBtn.toFixed(1) + 'px, -5px, 0) scale(1.08)';
    }
    const dot = $('mmGestDot');
    if (dot) {
      const clampedDot = Math.max(-14, Math.min(14, dx * 0.28));
      dot.style.transform = 'translate3d(' + clampedDot.toFixed(1) + 'px, 0, 0)';
    }
    const nextDir = dx <= -34 ? 'left' : dx >= 34 ? 'right' : '';
    if (nextDir !== dir) {
      dir = nextDir;
      if (dir) haptic('hit');
      $('mmGestLeft')?.classList.toggle('armed', dir === 'left');
      $('mmGestRight')?.classList.toggle('armed', dir === 'right');
      if (hud) {
        hud.classList.toggle('is-left', dir === 'left');
        hud.classList.toggle('is-right', dir === 'right');
      }
    }
  }

  function resetState() {
    clearTimeout(holdTimer);
    holdTimer = null;
    if (activeBtn) {
      if (activePointerId !== null) {
        try { activeBtn.releasePointerCapture(activePointerId); } catch {}
      }
      activeBtn.classList.remove('mm-plus-dragging');
      activeBtn.style.transform = '';
    }
    document.body.classList.remove('mm-gest-lock');
    if (hud) { hud.remove(); hud = null; }
    pressing = false;
    armed = false;
    activeBtn = null;
    activePointerId = null;
    dir = '';
  }

  function finishGesture(cancelled = false) {
    if (!pressing) return;
    const wasArmed = armed;
    const chosen = cancelled ? '' : dir;
    resetState();
    if (!wasArmed) return;
    if (chosen === 'left') {
      haptic('success');
      mmOpenSmartVoice({ mode: 'alarm', autoStart: true });
    } else if (chosen === 'right') {
      haptic('success');
      mmOpenSmartVoice({ mode: 'agenda', autoStart: true });
    }
    setTimeout(() => { mmSuppressPlusTap = false; }, 260);
  }

  document.addEventListener('contextmenu', e => {
    if (e.target.closest('.nav .nbtn.plus')) e.preventDefault();
  });

  document.addEventListener('pointerdown', e => {
    const plusBtn = e.target.closest('.nav .nbtn.plus');
    if (!plusBtn || (e.pointerType === 'mouse' && e.button !== 0)) return;
    resetState();
    pressing = true;
    activeBtn = plusBtn;
    activePointerId = e.pointerId;
    startX = e.clientX;
    lastX = e.clientX;
    try { plusBtn.setPointerCapture(e.pointerId); } catch {}
    holdTimer = setTimeout(armGesture, 200);
  });

  window.addEventListener('pointermove', e => {
    if (!pressing || e.pointerId !== activePointerId) return;
    lastX = e.clientX;
    if (!armed && Math.abs(lastX - startX) >= 18) {
      armGesture();
      return;
    }
    if (armed) updateVisual(lastX);
  }, { passive: true });

  // Prevent Android WebView from hijacking horizontal drag on '+' into scroll/cancel
  window.addEventListener('touchmove', e => {
    if (!pressing) return;
    if (e.touches && e.touches[0]) {
      lastX = e.touches[0].clientX;
      if (!armed && Math.abs(lastX - startX) >= 16) armGesture();
      if (armed) updateVisual(lastX);
    }
    if (e.cancelable) e.preventDefault();
  }, { passive: false });

  window.addEventListener('pointerup', e => {
    if (!pressing || e.pointerId !== activePointerId) return;
    finishGesture(false);
  });

  window.addEventListener('touchend', () => {
    if (pressing) finishGesture(false);
  });

  window.addEventListener('pointercancel', e => {
    if (!pressing || e.pointerId !== activePointerId) return;
    finishGesture(true);
  });
})();

// Enhanced Web Permissions & Live Test Center
function openWebPermissionsHub() {
  const notifPerm = window.Notification?.permission || 'unsupported';
  openSheet(
    managerHeading('Izin & uji layar', 'settings') +
    '<div class="stack">' +
      '<div class="settingsRow"><b>Notifikasi</b>' + btn(notifPerm === 'granted' ? 'Aktif' : 'Izinkan', 'mmReqNotif', 'chip') + '</div>' +
      '<div class="settingsRow"><b>Mikrofon</b>' + btn('Izinkan', 'mmReqMic', 'chip') + '</div>' +
      '<div class="settingsRow"><b>Audio</b>' + btn(mmAudioUnlocked ? 'Aktif' : 'Aktifkan', 'mmReqAudio', 'chip') + '</div>' +
      '<div class="settingsRow"><b>Lokasi GPS</b>' + btn('Deteksi', 'mmSholatGPS', 'chip') + '</div>' +
    '</div>' +
    '<hr class="divider">' +
    '<span class="labels">Uji tampilan</span>' +
    '<div class="chips">' +
      btn('Notif', 'mmTestNotif40', 'mm-pill-btn active') +
      btn('Alarm', 'mmTestScreenAlarm', 'mm-pill-btn') +
      btn('Agenda', 'mmTestScreenAgenda', 'mm-pill-btn') +
      btn('Sholat', 'mmTestScreenSholat', 'mm-pill-btn') +
      btn('Suara', 'mmTestSmartVoice', 'mm-pill-btn') +
    '</div>'
  );
}


// To-Do List: default notifications ALWAYS ON + clean header (no Notif: On, no Pin, no filler text)
try {
  mmTodoNotifEnabled = () => true;
} catch {}
if (typeof toDoCard === 'function') {
  const _origToDoCardV103 = toDoCard;
  toDoCard = function() {
    let html = _origToDoCardV103();
    if (!html) return html;
    // Remove Notif: On button & Pin button from To-Do header
    html = html.replace(/<button[^>]*data-act="mmTodoNotifToggle"[^>]*>[\s\S]*?<\/button>/gi, '');
    html = html.replace(/<button[^>]*data-act="[^"]*pin[^"]*"[^>]*>[\s\S]*?<\/button>/gi, '');
    // Remove filler description text in To-Do card
    html = html.replace(/<p[^>]*class="[^"]*(?:hint|empty)[^"]*"[^>]*>[^<]*(?:Catat hal|Notif|notifikasi)[^<]*<\/p>/gi, '');
    return html;
  };
}

// Wire v1.0.3 deskActions
Object.assign(deskActions, {
  mmTodoVoice: () => mmOpenSmartVoice({ mode: 'todo', autoStart: true }),
  mmTodoNotifToggle: () => {
    const next = !mmTodoNotifEnabled();
    mmSetTodoNotifEnabled(next);
    render();
    notify(next ? 'Notifikasi To-Do aktif.' : 'Notifikasi To-Do nonaktif.');
  },
  mmTodoClearAll: () => {
    if (!db.todos.length) return notify('To-Do sudah kosong.');
    const backup = clone(db.todos);
    db.todos = [];
    if (persist()) {
      render();
      undoNotice(backup.length + ' To-Do dihapus.', () => {
        db.todos = backup; persist(); render();
      });
    }
  },
  mmReqNotif: async () => {
    try { await Notification.requestPermission(); openWebPermissionsHub(); }
    catch { notify('Notifikasi tidak didukung.'); }
  },
  mmReqMic: async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      s.getTracks().forEach(t => t.stop());
      notify('Mikrofon aktif.');
    } catch { notify('Izin mikrofon ditolak.'); }
  },
  mmReqAudio: () => { mmUnlockAudio(); mmPlayTone(mmTonePrefs().notif, { category: 'notif' }); notify('Audio aktif.'); },
  mmSetVib: level => {
    if (typeof mmSaveVibrateStrength === 'function') mmSaveVibrateStrength(level);
    if (typeof permissions === 'function' && $('permissions')) permissions();
    else notify('Getaran: ' + ({ off: 'Mati', soft: 'Lembut', medium: 'Sedang', strong: 'Kuat' }[level] || level));
  },
  mmTestNotif40: () => {
    closeSheet();
    if (window.MaMindNative && typeof window.MaMindNative.testNotif === 'function') {
      window.MaMindNative.testNotif();
      return;
    }
    mmShowHeadsUp({
      kind: 'agenda',
      group: 'Akademik',
      urgency: 'urgent',
      badge: '5m',
      title: 'Presentasi Tugas Besar',
      body: '5 menit lagi'
    });
  },
  mmTestScreenAlarm: () => {
    closeSheet();
    if (window.MaMindNative && typeof window.MaMindNative.testRing === 'function') {
      window.MaMindNative.testRing('alarm');
      return;
    }
    mmOpenRingScreen({ kind: 'alarm', routine: true, clock: '06:00', title: 'Bangun Pagi', subtitle: 'Alarm Rutin' });
  },
  mmTestScreenAgenda: () => {
    closeSheet();
    if (window.MaMindNative && typeof window.MaMindNative.testRing === 'function') {
      window.MaMindNative.testRing('agenda');
      return;
    }
    mmOpenRingScreen({ kind: 'agenda', group: 'Akademik', clock: '13:30', title: 'Presentasi Tugas Besar', subtitle: 'Akademik · Tenggat sekarang' });
  },
  mmTestScreenSholat: () => {
    closeSheet();
    if (window.MaMindNative && typeof window.MaMindNative.testRing === 'function') {
      window.MaMindNative.testRing('sholat');
      return;
    }
    mmOpenRingScreen({ kind: 'sholat', sholatName: 'Maghrib', clock: '18:05', city: mmSholatCfg().city, title: 'Waktu Sholat Maghrib', subtitle: mmSholatCfg().city + ' · Kemenag RI' });
  },
  mmTestSmartVoice: () => { closeSheet(); mmOpenSmartVoice({ mode: 'auto', autoStart: false }); }
});

// Expose public diagnostic handle
window.MaMindV081 = {
  version: '1.0.1-clean',
  tones: MM_TONES,
  openPlusQuickMenu,
  openSmartVoice: mmOpenSmartVoice,
  openRingScreen: mmOpenRingScreen,
  showHeadsUp: mmShowHeadsUp,
  computeSholat: mmTodaySholatTimes
};
