/* MaMind v1.0 — Alarm Terpisah, Native Alarm Stream + Ducking, Hybrid SFX, Micro-Shake & Haptik */
function mmLoadAlarms() {
  const local = fetchLocal('mm_alarms_v1', []) || [];
  try {
    if (typeof db === 'object' && db && Array.isArray(db.alarms)) {
      if (JSON.stringify(local) !== JSON.stringify(db.alarms)) {
        writeLocal('mm_alarms_v1', db.alarms);
      }
      return db.alarms;
    }
  } catch {}
  return local;
}
function mmSaveAlarms(list) {
  const clean = Array.isArray(list) ? list : [];
  writeLocal('mm_alarms_v1', clean);
  try {
    if (typeof db === 'object' && db) {
      db.alarms = clean;
      if (typeof persist === 'function') persist();
      if (typeof hosted !== 'undefined' && hosted && typeof scheduleSync === 'function') {
        scheduleSync(0);
      }
    }
  } catch {}
  if (typeof mmSyncNativeSchedules === 'function') mmSyncNativeSchedules();
}
function mmAddAlarm({ time, date = '', label = 'Alarm', routine = false, days = [0, 1, 2, 3, 4, 5, 6], tone = '', enabled = true }) {
  const list = mmLoadAlarms();
  const item = {
    id: createId(),
    time: String(time || '06:00').slice(0, 5),
    date: String(date || '').slice(0, 10),
    label: String(label || 'Alarm').trim().slice(0, 80),
    routine: !!routine,
    days: Array.isArray(days) && days.length ? days : [0, 1, 2, 3, 4, 5, 6],
    tone: tone || mmTonePrefs().alarm,
    enabled: !!enabled,
    createdAt: Date.now()
  };
  list.unshift(item);
  mmSaveAlarms(list);
  return item;
}
function mmRemoveAlarm(id) {
  mmSaveAlarms(mmLoadAlarms().filter(a => a.id !== id));
}
function mmToggleAlarm(id) {
  const list = mmLoadAlarms();
  const a = list.find(x => x.id === id);
  if (a) { a.enabled = !a.enabled; mmSaveAlarms(list); }
}


function mmVibrateStrength() {
  return fetchLocal('mm_vib_strength', 'medium') || 'medium';
}
function mmSaveVibrateStrength(level) {
  const valid = ['off', 'soft', 'medium', 'strong'].includes(level) ? level : 'medium';
  writeLocal('mm_vib_strength', valid);
  try {
    if (window.MaMindNative && typeof window.MaMindNative.setVibrateStrength === 'function') {
      window.MaMindNative.setVibrateStrength(valid);
    }
  } catch {}
  if (typeof mmSyncNativeSchedules === 'function') mmSyncNativeSchedules();
}

/* Reconcile one-time alarms dismissed natively while APK was closed */
setTimeout(() => {
  try {
    if (window.MaMindNative && typeof window.MaMindNative.consumeRemovedAlarms === 'function') {
      const removed = JSON.parse(window.MaMindNative.consumeRemovedAlarms() || '[]');
      if (Array.isArray(removed) && removed.length) {
        const remSet = new Set(removed);
        const filtered = mmLoadAlarms().filter(a => !remSet.has(a.id));
        mmSaveAlarms(filtered);
        if (typeof render === 'function') render();
      }
    }
    if (typeof mmSyncNativeSchedules === 'function') mmSyncNativeSchedules();
  } catch {}
}, 700);

/* Unified Haptics Helper (Web Vibrate + Android Native Bridge) */
function mmHaptic(type = 'tick') {
  try {
    if (window.MaMindNative && typeof window.MaMindNative.haptic === 'function') {
      window.MaMindNative.haptic(type);
      return;
    }
    const vs = mmVibrateStrength();
    if (vs === 'off') return;
    const mul = vs === 'soft' ? 0.65 : (vs === 'strong' ? 1.45 : 1);
    if (navigator.vibrate) {
      if (type === 'success') navigator.vibrate([Math.round(30*mul), 24, Math.round(48*mul)]);
      else if (type === 'hit') navigator.vibrate(Math.round(18*mul));
      else navigator.vibrate(Math.round(10*mul));
    }
  } catch {}
}

/* Native Alarm-Stream Audio Helpers (uses USAGE_ALARM on Android, falls back to Web mmPlayTone) */
function mmStartRingAudio(kind, toneId, loop) {
  try {
    if (window.MaMindNative && typeof window.MaMindNative.playAlarmTone === 'function') {
      window.MaMindNative.playAlarmTone(kind, toneId || '', !!loop);
      return;
    }
  } catch {}
  if (typeof mmPlayTone === 'function') mmPlayTone(toneId, { loop: !!loop, category: kind });
}

function mmStopRingAudio() {
  try {
    if (window.MaMindNative && typeof window.MaMindNative.stopAlarmTone === 'function') {
      window.MaMindNative.stopAlarmTone();
    }
  } catch {}
  try {
    if (typeof mmStopTone === 'function') mmStopTone();
  } catch {}
}

/* Hybrid Ring Screen SFX Engine: Morning Dew Drag + 3 Real MP3 Completion Files */
const mmRingSfx = (() => {
  let actx = null;
  const MP3_MAP = {
    agenda: './audio/sfx_agenda_done.mp3',
    alarm: './audio/sfx_alarm_done.mp3',
    sholat: './audio/sfx_sholat_done.mp3'
  };
  const DEW_NOTES = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
  const SHOLAT_NOTES = [392.0, 440.0, 493.88, 587.33, 659.25, 783.99];
  const audioPool = {};

  function getCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!actx) actx = new AC();
    if (actx.state === 'suspended') actx.resume().catch(() => {});
    return actx;
  }

  function preload(kind) {
    const src = MP3_MAP[kind];
    if (!src || audioPool[kind]) return;
    try {
      const a = new Audio(src);
      a.preload = 'auto';
      audioPool[kind] = a;
    } catch {}
  }

  function playDragStep(kind, stepIndex) {
    try {
      if (window.MaMindNative && typeof window.MaMindNative.playDragSfx === 'function') {
        window.MaMindNative.playDragSfx(kind, stepIndex);
        return;
      }
    } catch {}
    const ctx = getCtx();
    if (!ctx) return;
    const scale = kind === 'sholat' ? SHOLAT_NOTES : DEW_NOTES;
    const freq = scale[Math.max(0, Math.min(scale.length - 1, stepIndex))];
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.015, now + 0.08);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(kind === 'sholat' ? 0.16 : 0.22, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  function playFallbackDone(kind) {
    const ctx = getCtx();
    if (!ctx) return;
    const notes = kind === 'sholat'
      ? [392.0, 493.88, 587.33]
      : (kind === 'alarm' ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 783.99, 1174.66]);
    notes.forEach((freq, i) => {
      const now = ctx.currentTime + i * (kind === 'sholat' ? 0.085 : 0.055);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.22, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.38);
    });
  }

  function playDone(kind) {
    try {
      if (window.MaMindNative && typeof window.MaMindNative.playDoneSfx === 'function') {
        window.MaMindNative.playDoneSfx(kind);
        return;
      }
    } catch {}
    const src = MP3_MAP[kind] || MP3_MAP.agenda;
    try {
      const a = audioPool[kind] ? audioPool[kind].cloneNode(true) : new Audio(src);
      a.volume = 1.0;
      const p = a.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => playFallbackDone(kind));
      }
    } catch {
      playFallbackDone(kind);
    }
  }

  function duckActiveTone(level) {
    const vol = Math.max(0.03, Math.min(1, level));
    try {
      if (window.MaMindNative && typeof window.MaMindNative.duckAlarmTone === 'function') {
        window.MaMindNative.duckAlarmTone(vol);
      }
    } catch {}
    try {
      if (typeof mmActiveAudio !== 'undefined' && mmActiveAudio) mmActiveAudio.volume = vol;
    } catch {}
    try {
      if (window._mmToneAudio) window._mmToneAudio.volume = vol;
    } catch {}
    try {
      document.querySelectorAll('audio').forEach(el => {
        if (!el.paused) el.volume = vol;
      });
    } catch {}
  }

  return { preload, playDragStep, playDone, duckActiveTone };
})();

function alarmCard() {
  const list = mmLoadAlarms();
  const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const rowsHtml = list.length
    ? '<div class="mm-alarm-list">' + list.map(a => {
        const sub = a.routine
          ? (a.days.length === 7 ? 'Setiap hari' : a.days.map(d => dayNames[d]).join(', '))
          : (a.date && a.date !== TODAY ? sdate(a.date) : '');
        const metaLine = sub ? (safe(a.label) + ' · ' + safe(sub)) : safe(a.label);
        return '<div class="mm-alarm-row' + (a.enabled ? '' : ' is-off') + '">' +
          '<button type="button" class="grow" style="text-align:left" data-act="mmEditAlarm" data-val="' + safe(a.id) + '">' +
            '<div class="mm-alarm-time">' + safe(a.time.replace(':', '.')) +
              '<span class="mm-alarm-tag">' + (a.routine ? 'Rutin' : 'Sekali') + '</span>' +
            '</div>' +
            '<div class="mm-alarm-sub">' + metaLine + '</div>' +
          '</button>' +
          '<div class="row">' +
            '<input class="switch" type="checkbox" role="switch" aria-label="Aktifkan alarm ' + safe(a.label) + '" data-mm-alarm-toggle="' + safe(a.id) + '" ' + (a.enabled ? 'checked' : '') + '>' +
          '</div>' +
        '</div>';
      }).join('') + '</div>'
    : '';

  return '<section class="card">' +
    '<div class="sectionhead"><h2>Alarm</h2>' +
      '<div class="mm-head-actions">' +
        btn(ic('Mic') + ' Suara', 'mmVoiceAlarm', 'mm-pill-btn') +
      '</div>' +
    '</div>' +
    rowsHtml +
    btn(ic('Plus') + ' Buat alarm', 'mmNewAlarm', 'mm-alarm-add-btn') +
  '</section>';
}

function mmOpenAlarmEditor(id = '', prefill = null) {
  const existing = id ? mmLoadAlarms().find(a => a.id === id) : null;
  const src = existing || prefill || { time: '06:00', label: 'Bangun pagi', routine: false, days: [1, 2, 3, 4, 5], tone: mmTonePrefs().alarm };
  const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const toneOpts = Object.fromEntries(MM_TONES.alarm.map(x => [x.id, x.name]));

  openSheet(
    sheetTitle(existing ? 'Ubah Alarm' : 'Buat Alarm') +
    '<form id="mmAlarmForm" class="stack" data-alarm-id="' + safe(existing?.id || '') + '">' +
      input('mmAlarmTime', 'Jam alarm', src.time || '06:00', 'time', 'required') +
      input('mmAlarmLabel', 'Label', src.label || '', 'text', 'maxlength="80" placeholder="Mis. Bangun subuh"') +
      toggle('mmAlarmRoutine', 'Ulangi rutin', !!src.routine) +
      '<div id="mmAlarmDaysWrap" ' + (src.routine ? '' : 'hidden') + '>' +
        '<span class="labels">Hari</span>' +
        '<div class="chips">' + dayNames.map((d, idx) =>
          '<label class="chip" style="cursor:pointer"><input type="checkbox" name="mmAlarmDay" value="' + idx + '" ' + ((src.days || []).includes(idx) ? 'checked' : '') + ' style="margin-right:5px">' + d + '</label>'
        ).join('') + '</div>' +
      '</div>' +
      select('mmAlarmTone', 'Nada dering', toneOpts, src.tone || mmTonePrefs().alarm) +
      submit(existing ? 'Simpan' : 'Pasang alarm') +
      (existing ? btn('Hapus alarm', 'mmDeleteAlarm', 'link danger', 'data-val="' + safe(existing.id) + '"') : '') +
    '</form>'
  );
  $('mmAlarmRoutine').onchange = () => { $('mmAlarmDaysWrap').hidden = !$('mmAlarmRoutine').checked; };
  $('mmAlarmForm').onsubmit = e => {
    e.preventDefault();
    const tVal = val('mmAlarmTime');
    const lbl = val('mmAlarmLabel').trim() || 'Alarm';
    const routine = $('mmAlarmRoutine').checked;
    const days = Array.from(sheet.querySelectorAll('[name="mmAlarmDay"]:checked')).map(el => Number(el.value));
    const tone = val('mmAlarmTone');
    if (existing) {
      const list = mmLoadAlarms();
      const target = list.find(x => x.id === existing.id);
      if (target) Object.assign(target, { time: tVal, label: lbl, routine, days: days.length ? days : [0,1,2,3,4,5,6], tone, enabled: true });
      mmSaveAlarms(list);
    } else {
      mmAddAlarm({ time: tVal, date: prefill?.date || '', label: lbl, routine, days: days.length ? days : [0,1,2,3,4,5,6], tone, enabled: true });
    }
    closeSheet();
    render();
    notify('Alarm ' + tVal.replace(':', '.') + ' dipasang.');
  };
}

function mmSpawnBurst(cx, cy) {
  const palette = ['#ffffff', '#ffe082', '#ff9e44', '#7ce3b4', '#ffd1dc'];
  for (let i = 0; i < 20; i++) {
    const dot = document.createElement('span');
    dot.className = 'mm-burst-dot';
    const angle = (Math.PI * 2 * i) / 20 + (Math.random() - 0.5) * 0.25;
    const dist = 54 + Math.random() * 78;
    dot.style.left = cx + 'px';
    dot.style.top = cy + 'px';
    dot.style.background = palette[i % palette.length];
    dot.style.setProperty('--dx', Math.round(Math.cos(angle) * dist) + 'px');
    dot.style.setProperty('--dy', Math.round(Math.sin(angle) * dist) + 'px');
    document.body.appendChild(dot);
    setTimeout(() => dot.remove(), 760);
  }
}

/* Fullscreen Animated Ring Screen — Native Alarm Stream, Hybrid SFX, Ducking, Micro-Shake & Haptics */
function mmOpenRingScreen(opts = {}) {
  const existing = $('mm-ring-screen');
  if (existing) existing.remove();

  const kind = opts.kind || 'alarm';
  const sholatName = opts.sholatName || 'Maghrib';
  const now = new Date();
  const clockStr = (opts.clock || (String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0'))).replace(':', '.');
  const title = opts.title || (kind === 'sholat' ? 'Waktu Sholat ' + sholatName : 'Pengingat MaMind');
  const subtitle = opts.subtitle || (kind === 'sholat' ? (opts.city || 'Bandung') + ' · Kemenag RI' : 'MaMind');
  const phrase = mmPickPhrase(kind, { title, sholatName });

  mmRingSfx.preload(kind);

  if (kind === 'sholat') {
    if (mmSholatCfg().adzanSound) mmStartRingAudio('sholat', mmTonePrefs().sholat, false);
  } else if (kind === 'alarm') {
    mmStartRingAudio('alarm', opts.tone || mmTonePrefs().alarm, true);
  } else {
    mmStartRingAudio('agenda', opts.tone || mmTonePrefs().agenda, true);
  }

  const bgClass = kind === 'sholat' ? ('mm-sky-' + sholatName) : (kind === 'agenda' ? 'mm-ring-bg-agenda' : 'mm-ring-bg-alarm');
  const chipLabel = kind === 'sholat' ? ('Sholat ' + sholatName) : (kind === 'agenda' ? (opts.group || 'Pengingat Agenda') : (opts.routine ? 'Alarm Rutin' : 'Alarm'));
  const swipeText = kind === 'sholat' ? 'Geser · Sudah Sholat' : (kind === 'agenda' ? 'Geser · Selesai' : 'Geser · Matikan Alarm');
  const knobIcon = kind === 'sholat' ? ic('MoonStar') : (kind === 'agenda' ? ic('Bell') : ic('AlarmClock'));

  const el = document.createElement('div');
  el.id = 'mm-ring-screen';
  el.className = bgClass;
  el.innerHTML =
    (kind === 'sholat' ? mmMosqueSceneSVG(sholatName) : '') +
    '<div class="mm-ring-top">' +
      '<span class="mm-ring-chip">' + knobIcon + ' ' + safe(chipLabel) + '</span>' +
      '<div class="mm-ring-clock">' + safe(clockStr) + '</div>' +
      '<h2 class="mm-ring-title">' + safe(title) + '</h2>' +
      '<div class="mm-ring-sub">' + safe(subtitle) + '</div>' +
    '</div>' +
    '<div class="mm-ring-mid mm-mascot-stage">' +
      '<div class="mm-mascot-bubble" id="mmRingBubble">' + safe(phrase) + '</div>' +
      '<div class="mm-mascot-svg pose-' + kind + '" id="mmRingMascot">' + mmFullCatSVG(kind, false) + '</div>' +
    '</div>' +
    '<div class="mm-ring-bottom" id="mmRingBottom">' +
      '<div class="mm-swipe-track" id="mmSwipeTrack">' +
        '<div class="mm-swipe-fill" id="mmSwipeFill"></div>' +
        '<div class="mm-swipe-label" id="mmSwipeLabel">' + safe(swipeText) + '</div>' +
        '<div class="mm-swipe-knob" id="mmSwipeKnob" role="slider" aria-label="' + safe(swipeText) + '" tabindex="0">' + knobIcon + '</div>' +
      '</div>' +
      '<div class="mm-ring-secondary-row">' +
        '<button type="button" class="mm-ring-sec-btn" id="mmRingSnooze">Tunda 10 mnt</button>' +
        (kind === 'agenda' ? '<button type="button" class="mm-ring-sec-btn danger" id="mmRingCancel">Batal</button>' : '') +
        '<button type="button" class="mm-ring-sec-btn" id="mmRingClose">Tutup</button>' +
      '</div>' +
    '</div>';

  document.body.appendChild(el);

  const track = $('mmSwipeTrack');
  const knob = $('mmSwipeKnob');
  const fill = $('mmSwipeFill');
  const label = $('mmSwipeLabel');
  const mascot = $('mmRingMascot');
  const bubble = $('mmRingBubble');
  const bottomWrap = $('mmRingBottom');

  let dragging = false, startX = 0, currentX = 0, happyShown = false;
  let lastStep = -1, hitMax = false, closing = false, closeTimer = null;

  function dismissWithMascotDelay(replyText, { happy = false, toastMsg = '' } = {}) {
    if (closing) return;
    closing = true;
    mmStopRingAudio();
    if (replyText) bubble.textContent = replyText;
    if (happy) mascot.innerHTML = mmFullCatSVG(kind, true);
    if (bottomWrap) bottomWrap.classList.add('is-fading');

    const closeNow = () => {
      if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
      el.classList.add('is-closing');
      setTimeout(() => {
        el.remove();
        if (toastMsg) notify(toastMsg);
      }, 200);
    };

    setTimeout(() => {
      el.addEventListener('pointerdown', closeNow, { once: true });
    }, 140);

    closeTimer = setTimeout(closeNow, 1800);
  }

  function finishDismiss(cx, cy) {
    mmStopRingAudio();
    mmHaptic('success');
    mmRingSfx.playDone(kind);
    mmSpawnBurst(cx, cy);

    let reply = 'Mantap! Satu langkah lebih produktif hari ini.';
    let toastMsg = '';
    if (kind === 'alarm') {
      reply = 'Selamat beraktivitas! Semangat menjalani harimu!';
      if (opts.alarmId && !opts.routine) {
        mmRemoveAlarm(opts.alarmId);
        render();
        toastMsg = 'Alarm dimatikan.';
      } else {
        toastMsg = 'Alarm dimatikan.';
      }
    } else if (kind === 'agenda') {
      reply = 'Keren! Agenda "' + title + '" sudah beres!';
      if (opts.taskId && find(opts.taskId)) {
        closeTask(find(opts.taskId), 'done');
      }
    } else {
      reply = 'Alhamdulillah, semoga sholat ' + sholatName + ' membawa ketenangan.';
      toastMsg = 'Alhamdulillah, semoga sholatmu diterima!';
    }
    dismissWithMascotDelay(reply, { happy: true, toastMsg });
  }

  knob.addEventListener('pointerdown', e => {
    if (closing) return;
    dragging = true;
    hitMax = false;
    lastStep = 0;
    startX = e.clientX - currentX;
    knob.setPointerCapture(e.pointerId);
    mmRingSfx.duckActiveTone(0.04);
    mmRingSfx.playDragStep(kind, 0);
  });

  knob.addEventListener('pointermove', e => {
    if (!dragging || closing) return;
    const maxSlide = track.clientWidth - knob.clientWidth - 10;
    currentX = Math.max(0, Math.min(maxSlide, e.clientX - startX));
    const ratio = maxSlide > 0 ? currentX / maxSlide : 0;
    knob.style.transform = 'translateX(' + currentX + 'px) scale(' + (1 + ratio * 0.08) + ')';
    fill.style.width = (currentX + knob.clientWidth + 10) + 'px';
    label.style.opacity = String(Math.max(0, 1 - ratio * 1.35));

    const step = Math.min(6, Math.floor(ratio * 7));
    if (step > lastStep) {
      lastStep = step;
      mmRingSfx.playDragStep(kind, step);
    }

    if (ratio >= 0.85 && !hitMax) {
      hitMax = true;
      mmHaptic('hit');
      track.classList.remove('mm-shake-hit');
      void track.offsetWidth;
      track.classList.add('mm-shake-hit');
    } else if (ratio < 0.72 && hitMax) {
      hitMax = false;
    }

    if (ratio > 0.45 && !happyShown) {
      happyShown = true;
      mascot.innerHTML = mmFullCatSVG(kind, true);
    } else if (ratio <= 0.45 && happyShown) {
      happyShown = false;
      mascot.innerHTML = mmFullCatSVG(kind, false);
    }
  });

  function releaseDrag() {
    if (!dragging || closing) return;
    dragging = false;
    const maxSlide = track.clientWidth - knob.clientWidth - 10;
    if (maxSlide > 0 && currentX / maxSlide >= 0.78) {
      knob.style.transform = 'translateX(' + maxSlide + 'px) scale(1.06)';
      fill.style.width = '100%';
      const rect = knob.getBoundingClientRect();
      finishDismiss(rect.left + rect.width / 2, rect.top + rect.height / 2);
    } else {
      currentX = 0;
      lastStep = -1;
      hitMax = false;
      knob.style.transform = 'translateX(0)';
      fill.style.width = '74px';
      label.style.opacity = '1';
      mmRingSfx.duckActiveTone(1);
      if (happyShown) { happyShown = false; mascot.innerHTML = mmFullCatSVG(kind, false); }
    }
  }
  knob.addEventListener('pointerup', releaseDrag);
  knob.addEventListener('pointercancel', releaseDrag);

  $('mmRingSnooze').onclick = () => {
    mmHaptic('tick');
    if (kind === 'agenda' && opts.taskId && typeof find === 'function' && find(opts.taskId)) {
      const taskObj = find(opts.taskId);
      taskObj.snooze = Date.now() + 10 * 60000;
      taskObj.laterSound = true;
      (taskObj.history ??= []).push({ text: 'Ditunda 10 menit', when: new Date(wallClock()).toISOString().slice(0, 16) });
      persist();
      render();
    } else if (kind === 'alarm') {
      setTimeout(() => mmOpenRingScreen({ ...opts, clock: '' }), 10 * 60000);
    }
    dismissWithMascotDelay(mmPickPhrase('snooze'), { happy: false, toastMsg: 'Ditunda 10 menit.' });
  };

  if ($('mmRingCancel')) {
    $('mmRingCancel').onclick = () => {
      mmHaptic('tick');
      if (opts.taskId && find(opts.taskId)) closeTask(find(opts.taskId), 'cancel');
      dismissWithMascotDelay('Oke, agenda dibatalkan ya.', { happy: false });
    };
  }

  $('mmRingClose').onclick = () => {
    mmStopRingAudio();
    el.remove();
  };
}

// Standalone alarm minute ticker (Web only; Android Native uses AlarmManager)
setInterval(() => {
  if (window.MaMindNative && typeof window.MaMindNative.syncExtraSchedules === 'function') return;
  const now = new Date();
  const hm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  const todayStr = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
  const dow = now.getDay();
  const fired = fetchLocal('mm_alarm_fired', {}) || {};
  const stampKey = todayStr + '_' + hm;

  for (const a of mmLoadAlarms()) {
    if (!a.enabled || a.time !== hm) continue;
    if (a.routine && !a.days.includes(dow)) continue;
    if (!a.routine && a.date && a.date !== todayStr) continue;
    const fk = a.id + '_' + stampKey;
    if (fired[fk]) continue;
    fired[fk] = 1;
    writeLocal('mm_alarm_fired', fired);
    mmOpenRingScreen({
      kind: 'alarm',
      alarmId: a.id,
      routine: a.routine,
      tone: a.tone,
      clock: a.time,
      title: a.label,
      subtitle: a.routine ? 'Alarm Rutin' : 'Alarm'
    });
  }
}, 15000);

// Silent Elegant Haptics for global alarm switches & To-Do toggles
document.addEventListener('change', e => {
  const id = e.target?.dataset?.mmAlarmToggle;
  if (id) {
    mmHaptic('tick');
    mmToggleAlarm(id);
    render();
    notify(e.target.checked ? 'Alarm diaktifkan.' : 'Alarm dimatikan.');
  }
});
document.addEventListener('click', e => {
  if (e.target?.closest?.('.todoLine .markDone')) mmHaptic('tick');
});

Object.assign(deskActions, {
  mmNewAlarm: () => mmOpenAlarmEditor(),
  mmEditAlarm: id => mmOpenAlarmEditor(id),
  mmDeleteAlarm: id => { mmRemoveAlarm(id); closeSheet(); render(); notify('Alarm dihapus.'); },
  mmVoiceAlarm: () => { if (typeof mmOpenSmartVoice === 'function') mmOpenSmartVoice({ mode: 'alarm', autoStart: true }); },
  mmTestAlarmItem: id => {
    const a = mmLoadAlarms().find(x => x.id === id);
    if (a) mmOpenRingScreen({ kind: 'alarm', alarmId: '', routine: true, tone: a.tone, clock: a.time, title: a.label, subtitle: 'Pratinjau Alarm' });
  }
});
