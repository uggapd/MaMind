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
  version: '1.0.5',
  tones: MM_TONES,
  openPlusQuickMenu,
  openSmartVoice: mmOpenSmartVoice,
  openRingScreen: mmOpenRingScreen,
  showHeadsUp: mmShowHeadsUp,
  computeSholat: mmTodaySholatTimes
};

// =============================================================================
// MaMind v1.0.5 — Splash Screen 2D (Silk-to-Hero Morph · 1,4 dtk),
//                 First-Launch Permissions Onboarding & Pull-to-Refresh Sync
// =============================================================================

window.mmDismissSplashNow = function() {
  const el = $('mm-splash-2d');
  if (el) el.remove();
};

(function mmInitSplash2D() {
  try {
    if (window._mmSkipSplash) return;
    if (location.search.includes('action=voice') || location.search.includes('popup=1')) return;
    const isNative = typeof nativeMode !== 'undefined' && nativeMode;
    // Web: play once per tab session; Android APK: play on every fresh app launch
    if (!isNative && sessionStorage.getItem('mm_splash_shown') === '1') return;
    sessionStorage.setItem('mm_splash_shown', '1');

    const splash = document.createElement('div');
    splash.id = 'mm-splash-2d';
    splash.setAttribute('aria-hidden', 'true');
    splash.innerHTML =
      '<div class="mm-splash-card" id="mmSplashCard">' +
        '<svg class="mm-splash-silk" viewBox="0 0 600 900" preserveAspectRatio="none">' +
          '<g fill="none" stroke="#ffffff" stroke-linecap="round">' +
            '<path d="M-40,680 C120,600 240,740 400,620 C510,540 570,580 650,490" stroke-width="2" stroke-opacity="0.22"/>' +
            '<path d="M-40,630 C140,545 260,695 420,570 C530,490 580,530 650,440" stroke-width="1.6" stroke-opacity="0.17"/>' +
            '<path d="M-40,580 C160,490 280,650 440,520 C545,440 595,480 650,390" stroke-width="1.3" stroke-opacity="0.12"/>' +
            '<path d="M-40,260 C150,190 290,310 470,210 C555,165 600,190 650,130" stroke-width="1.4" stroke-opacity="0.14"/>' +
          '</g>' +
        '</svg>' +
        '<div class="mm-splash-center">' +
          '<div class="mm-splash-mark">' +
            '<svg viewBox="0 0 48 48" fill="none">' +
              '<rect x="7" y="10" width="34" height="31" rx="9" stroke="#ffffff" stroke-width="3.2"/>' +
              '<path d="M16 7v6M32 7v6" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"/>' +
              '<path d="M24 18a5.5 5.5 0 0 0-5.5 5.5v4.3l-1.7 2.2h14.4l-1.7-2.2v-4.3A5.5 5.5 0 0 0 24 18Z" fill="#ffffff"/>' +
              '<circle cx="24" cy="33.2" r="2.1" fill="#ffffff"/>' +
            '</svg>' +
          '</div>' +
          '<div class="mm-splash-brand">MaMind</div>' +
          '<div class="mm-splash-sub">Manage &amp; Remind</div>' +
        '</div>' +
        '<div class="mm-splash-credit">Developed by Ugga TM&#39;25053</div>' +
      '</div>';

    const attach = () => {
      if (window._mmSkipSplash || $('mm-splash-2d')) return;
      document.body.appendChild(splash);
      // Total duration = 1,400ms (920ms showcase + 480ms Silk-to-Hero morph)
      setTimeout(() => {
        const card = $('mmSplashCard');
        if (!card || !splash.isConnected) return;
        const heroEl = document.querySelector('.feature.mm-hero-dynamic');
        if (heroEl) {
          const rect = heroEl.getBoundingClientRect();
          if (rect.width > 120 && rect.height > 80 && rect.top >= 0 && rect.top < window.innerHeight) {
            card.style.position = 'fixed';
            card.style.left = rect.left + 'px';
            card.style.top = rect.top + 'px';
            card.style.width = rect.width + 'px';
            card.style.height = rect.height + 'px';
            card.style.borderRadius = getComputedStyle(heroEl).borderRadius || '23px';
          }
        }
        splash.classList.add('is-morphing');
        setTimeout(() => {
          splash.remove();
          if (typeof mmCheckStartupPermissions === 'function') mmCheckStartupPermissions();
        }, 480);
      }, 920);
    };

    if (document.body) attach();
    else document.addEventListener('DOMContentLoaded', attach, { once: true });
  } catch {}
})();

// First-Launch Mandatory Permissions Prompt (APK + Web)
let mmPermModalDismissed = false;
function mmCheckStartupPermissions() {
  try {
    if (mmPermModalDismissed || dlg.open || $('mm-voice-overlay') || location.search.includes('popup=1')) return;
    if (typeof nativeMode !== 'undefined' && nativeMode && typeof Device !== 'undefined') {
      const p = JSON.parse(Device.accessStatus() || '{}');
      const missingCore = !p.notifications || !p.microphone || !p.location;
      const missingSys = !p.exact || !p.full;
      if (!missingCore && !missingSys) return;
      if (sessionStorage.getItem('mm_perm_prompted') === '1') return;
      sessionStorage.setItem('mm_perm_prompted', '1');
      mmOpenStartupPermSheet(p);
      return;
    }
    // Web onboarding (only once if notifications not yet granted)
    if (typeof Notification !== 'undefined' && Notification.permission === 'default' && !fetchLocal('mm_web_perm_seen', false)) {
      writeLocal('mm_web_perm_seen', true);
      openSheet(
        sheetTitle('Aktifkan izin MaMind') +
        '<div class="mm-perm-onboard stack">' +
          '<div class="settingsRow"><b>Notifikasi</b>' + btn('Izinkan', 'mmReqNotif', 'chip') + '</div>' +
          '<div class="settingsRow"><b>Mikrofon</b>' + btn('Izinkan', 'mmReqMic', 'chip') + '</div>' +
          '<div class="settingsRow"><b>Lokasi GPS</b>' + btn('Deteksi', 'mmSholatGPS', 'chip') + '</div>' +
        '</div>' +
        btn('Nanti saja', 'mmSkipPerms', 'secondary')
      );
    }
  } catch {}
}

function mmOpenStartupPermSheet(p) {
  const needsRuntime = !p.notifications || !p.microphone || !p.location;
  const row = (lbl, ok, key) =>
    '<div class="settingsRow"><b>' + lbl + '</b>' +
      btn(ok ? 'Aktif' : 'Aktifkan', 'permission', 'chip', 'data-val="' + key + '" ' + (ok ? 'disabled' : '')) +
    '</div>';
  openSheet(
    sheetTitle('Siapkan izin MaMind') +
    (needsRuntime ? btn('Izinkan Semua', 'mmReqAllPerms', 'primary') : '') +
    '<div id="mmStartupPerms" class="mm-perm-onboard">' +
      row('Notifikasi', p.notifications, 'notifications') +
      row('Mikrofon', p.microphone, 'microphone') +
      row('Lokasi GPS', p.location, 'location') +
      row('Alarm tepat waktu', p.exact, 'exact') +
      row('Layar penuh', p.full, 'full') +
    '</div>' +
    btn('Selesai', 'mmSkipPerms', 'secondary')
  );
}

window.mmPermsUpdated = function() {
  try {
    if ($('permissions') && typeof permissions === 'function') {
      permissions();
      return;
    }
    if ($('mmStartupPerms') && typeof Device !== 'undefined') {
      const p = JSON.parse(Device.accessStatus() || '{}');
      if (p.notifications && p.microphone && p.location && p.exact && p.full) {
        closeSheet();
        notify('Semua izin aktif.');
      } else {
        mmOpenStartupPermSheet(p);
      }
    }
  } catch {}
};

// Trigger permissions check on Web even if splash was already shown in this session
setTimeout(() => {
  if (!$('mm-splash-2d')) mmCheckStartupPermissions();
}, 1700);

// Pull-to-Refresh Sync on Home (Opsi 2 — zero top-right icons)
(function mmSetupPullToRefresh() {
  let startY = 0, pulling = false, armed = false, pill = null;

  function ensurePill() {
    if (pill && pill.isConnected) return pill;
    pill = document.createElement('div');
    pill.id = 'mm-ptr-pill';
    pill.innerHTML = ic('Cloud') + ' <span id="mmPtrTxt">Tarik untuk sinkron</span>';
    document.body.appendChild(pill);
    return pill;
  }

  document.addEventListener('touchstart', e => {
    if (tab !== 'home' || dlg.open || $('mm-voice-overlay') || window.scrollY > 2) return;
    if (e.touches && e.touches.length === 1) {
      startY = e.touches[0].clientY;
      pulling = true;
      armed = false;
    }
  }, { passive: true });

  document.addEventListener('touchmove', e => {
    if (!pulling || !e.touches || !e.touches.length) return;
    const dy = e.touches[0].clientY - startY;
    if (dy <= 14 || window.scrollY > 2) {
      if (pill) pill.classList.remove('show', 'armed');
      armed = false;
      return;
    }
    const p = ensurePill();
    const clamped = Math.min(72, dy * 0.45);
    p.style.transform = 'translate(-50%, ' + clamped.toFixed(0) + 'px)';
    p.classList.add('show');
    const nowArmed = dy >= 78;
    if (nowArmed !== armed) {
      armed = nowArmed;
      if (armed && typeof mmHaptic === 'function') mmHaptic('tick');
      p.classList.toggle('armed', armed);
      const t = $('mmPtrTxt');
      if (t) t.textContent = armed ? 'Lepas untuk sinkron' : 'Tarik untuk sinkron';
    }
  }, { passive: true });

  document.addEventListener('touchend', () => {
    if (!pulling) return;
    pulling = false;
    if (armed && pill) {
      const t = $('mmPtrTxt');
      if (t) t.textContent = 'Menyinkronkan…';
      pill.style.transform = 'translate(-50%, 44px)';
      mmRunManualSync();
      setTimeout(() => {
        if (pill) { pill.classList.remove('show', 'armed'); pill.style.transform = ''; }
      }, 950);
    } else if (pill) {
      pill.classList.remove('show', 'armed');
      pill.style.transform = '';
    }
    armed = false;
  }, { passive: true });
})();

function mmRunManualSync() {
  if (typeof mmHaptic === 'function') mmHaptic('tick');
  if (typeof mmSyncNativeSchedules === 'function') mmSyncNativeSchedules();
  if (typeof hosted !== 'undefined' && hosted) {
    try {
      if (typeof syncNow === 'function') syncNow();
      else if (typeof scheduleSync === 'function') scheduleSync(0);
    } catch {}
    notify('Menyinkronkan data…');
  } else {
    render();
    notify('Tampilan diperbarui.');
  }
}

Object.assign(deskActions, {
  mmManualSync: mmRunManualSync,
  mmReqAllPerms: () => {
    if (window.MaMindNative && typeof window.MaMindNative.requestAllPermissions === 'function') {
      window.MaMindNative.requestAllPermissions();
    } else if (typeof permissions === 'function') {
      permissions();
    }
  },
  mmSkipPerms: () => {
    mmPermModalDismissed = true;
    closeSheet();
  },
  mmOpenAssistant: () => {
    if (window.MaMindNative && typeof window.MaMindNative.openAssistantSettings === 'function') {
      window.MaMindNative.openAssistantSettings();
    } else {
      notify('Buka Setelan HP -> Aplikasi Default -> Asisten Digital -> pilih MaMind.');
    }
  }
});
