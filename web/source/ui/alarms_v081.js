/* MaMind v0.8.1 — Alarm Terpisah (Sekali Pakai vs Rutin) & Layar Penuh Beranimasi */
function mmLoadAlarms() {
  return fetchLocal('mm_alarms_v1', []) || [];
}
function mmSaveAlarms(list) {
  writeLocal('mm_alarms_v1', list);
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

function alarmCard() {
  const list = mmLoadAlarms();
  const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const rowsHtml = list.length
    ? '<div class="mm-alarm-list">' + list.map(a => {
        const sub = a.routine
          ? (a.days.length === 7 ? 'Rutin · Setiap hari' : 'Rutin · ' + a.days.map(d => dayNames[d]).join(', '))
          : ((a.date && a.date !== TODAY ? sdate(a.date) + ' · ' : '') + 'Sekali pakai (otomatis terhapus)');
        return '<div class="mm-alarm-row' + (a.enabled ? '' : ' is-off') + '">' +
          '<button type="button" class="grow" style="text-align:left" data-act="mmEditAlarm" data-val="' + safe(a.id) + '">' +
            '<div class="mm-alarm-time">' + safe(a.time.replace(':', '.')) +
              '<span class="mm-alarm-tag">' + (a.routine ? 'Rutin' : 'Sekali') + '</span>' +
            '</div>' +
            '<div class="mm-alarm-sub">' + safe(a.label) + ' · ' + safe(sub) + '</div>' +
          '</button>' +
          '<div class="row">' +
            btn('Uji', 'mmTestAlarmItem', 'mm-pill-btn', 'data-val="' + safe(a.id) + '"') +
            '<input class="switch" type="checkbox" role="switch" aria-label="Aktifkan alarm ' + safe(a.label) + '" data-mm-alarm-toggle="' + safe(a.id) + '" ' + (a.enabled ? 'checked' : '') + '>' +
          '</div>' +
        '</div>';
      }).join('') + '</div>'
    : hint('Belum ada alarm aktif. Ketuk + Alarm, atau tahan tombol + bawah lalu geser ke kiri untuk pasang lewat suara.');

  return '<section class="card">' +
    '<div class="sectionhead"><h2>Alarm</h2>' +
      '<div class="mm-head-actions">' +
        btn(ic('Mic') + ' Suara', 'mmVoiceAlarm', 'mm-pill-btn') +
        btn(ic('Plus') + ' Alarm', 'mmNewAlarm', 'mm-pill-btn active') +
      '</div>' +
    '</div>' +
    rowsHtml +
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
      input('mmAlarmLabel', 'Label alarm', src.label || '', 'text', 'maxlength="80" placeholder="Mis. Bangun subuh / Power nap"') +
      toggle('mmAlarmRoutine', 'Ulangi rutin (jika mati, otomatis terhapus setelah berbunyi)', !!src.routine) +
      '<div id="mmAlarmDaysWrap" ' + (src.routine ? '' : 'hidden') + '>' +
        '<span class="labels">Hari pengulangan</span>' +
        '<div class="chips">' + dayNames.map((d, idx) =>
          '<label class="chip" style="cursor:pointer"><input type="checkbox" name="mmAlarmDay" value="' + idx + '" ' + ((src.days || []).includes(idx) ? 'checked' : '') + ' style="margin-right:5px">' + d + '</label>'
        ).join('') + '</div>' +
      '</div>' +
      select('mmAlarmTone', 'Nada dering alarm', toneOpts, src.tone || mmTonePrefs().alarm) +
      submit(existing ? 'Simpan perubahan' : 'Pasang alarm') +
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
      mmAddAlarm({ time: tVal, label: lbl, routine, days: days.length ? days : [0,1,2,3,4,5,6], tone, enabled: true });
    }
    closeSheet();
    render();
    notify('Alarm ' + tVal.replace(':', '.') + ' dipasang (' + (routine ? 'Rutin' : 'Sekali pakai') + ').');
  };
}

// Celebration burst particles on swipe complete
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

// Fullscreen Animated Ring Screen (Alarm / Agenda / Sholat) — NO arrows, NO checkmarks
function mmOpenRingScreen(opts = {}) {
  const existing = $('mm-ring-screen');
  if (existing) existing.remove();

  const kind = opts.kind || 'alarm'; // 'alarm' | 'agenda' | 'sholat'
  const sholatName = opts.sholatName || 'Maghrib';
  const now = new Date();
  const clockStr = (opts.clock || (String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0'))).replace(':', '.');
  const title = opts.title || (kind === 'sholat' ? 'Waktu Sholat ' + sholatName : 'Pengingat MaMind');
  const subtitle = opts.subtitle || (kind === 'sholat' ? (opts.city || 'Bandung') + ' · Standar Kemenag RI' : 'MaMind · Manage & Remind');
  const phrase = mmPickPhrase(kind, { title, sholatName });

  // Play matching audio tone
  if (kind === 'sholat') {
    if (mmSholatCfg().adzanSound) mmPlayTone(mmTonePrefs().sholat, { loop: false, category: 'sholat' });
  } else if (kind === 'alarm') {
    mmPlayTone(opts.tone || mmTonePrefs().alarm, { loop: true, category: 'alarm' });
  } else {
    mmPlayTone(opts.tone || mmTonePrefs().agenda, { loop: true, category: 'agenda' });
  }

  const bgClass = kind === 'sholat' ? ('mm-sky-' + sholatName) : (kind === 'agenda' ? 'mm-ring-bg-agenda' : 'mm-ring-bg-alarm');
  const chipLabel = kind === 'sholat' ? ('Sholat ' + sholatName) : (kind === 'agenda' ? (opts.group || 'Pengingat Agenda') : (opts.routine ? 'Alarm Rutin' : 'Alarm Sekali Pakai'));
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
    '<div class="mm-ring-bottom">' +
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

  let dragging = false, startX = 0, currentX = 0, happyShown = false;

  function finishDismiss(cx, cy) {
    mmStopTone();
    if (navigator.vibrate) try { navigator.vibrate([25, 30, 50]); } catch {}
    mmSpawnBurst(cx, cy);
    if (kind === 'alarm' && opts.alarmId && !opts.routine) {
      mmRemoveAlarm(opts.alarmId);
      render();
      notify('Alarm sekali pakai dimatikan & otomatis dihapus.');
    } else if (kind === 'agenda' && opts.taskId && find(opts.taskId)) {
      closeTask(find(opts.taskId), 'done');
    } else {
      notify(kind === 'sholat' ? 'Alhamdulillah, semoga sholatmu diterima!' : 'Pengingat dimatikan.');
    }
    setTimeout(() => el.remove(), 340);
  }

  knob.addEventListener('pointerdown', e => {
    dragging = true;
    startX = e.clientX - currentX;
    knob.setPointerCapture(e.pointerId);
  });
  knob.addEventListener('pointermove', e => {
    if (!dragging) return;
    const maxSlide = track.clientWidth - knob.clientWidth - 10;
    currentX = Math.max(0, Math.min(maxSlide, e.clientX - startX));
    const ratio = maxSlide > 0 ? currentX / maxSlide : 0;
    knob.style.transform = 'translateX(' + currentX + 'px) scale(' + (1 + ratio * 0.08) + ')';
    fill.style.width = (currentX + knob.clientWidth + 10) + 'px';
    label.style.opacity = String(Math.max(0, 1 - ratio * 1.35));
    if (ratio > 0.45 && !happyShown) {
      happyShown = true;
      mascot.innerHTML = mmFullCatSVG(kind, true);
    } else if (ratio <= 0.45 && happyShown) {
      happyShown = false;
      mascot.innerHTML = mmFullCatSVG(kind, false);
    }
  });
  function releaseDrag(e) {
    if (!dragging) return;
    dragging = false;
    const maxSlide = track.clientWidth - knob.clientWidth - 10;
    if (maxSlide > 0 && currentX / maxSlide >= 0.78) {
      knob.style.transform = 'translateX(' + maxSlide + 'px) scale(1.06)';
      fill.style.width = '100%';
      const rect = knob.getBoundingClientRect();
      finishDismiss(rect.left + rect.width / 2, rect.top + rect.height / 2);
    } else {
      currentX = 0;
      knob.style.transform = 'translateX(0)';
      fill.style.width = '66px';
      label.style.opacity = '1';
      if (happyShown) { happyShown = false; mascot.innerHTML = mmFullCatSVG(kind, false); }
    }
  }
  knob.addEventListener('pointerup', releaseDrag);
  knob.addEventListener('pointercancel', releaseDrag);

  $('mmRingSnooze').onclick = () => {
    mmStopTone();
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
    bubble.textContent = mmPickPhrase('snooze');
    setTimeout(() => {
      el.remove();
      notify('Ditunda 10 menit.');
    }, 1100);
  };
  if ($('mmRingCancel')) {
    $('mmRingCancel').onclick = () => {
      mmStopTone();
      if (opts.taskId && find(opts.taskId)) closeTask(find(opts.taskId), 'cancel');
      el.remove();
    };
  }
  $('mmRingClose').onclick = () => { mmStopTone(); el.remove(); };
}

// Standalone alarm minute ticker (checks every 15s)
setInterval(() => {
  const now = new Date();
  const hm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  const dow = now.getDay();
  const fired = fetchLocal('mm_alarm_fired', {}) || {};
  const stampKey = TODAY + '_' + hm;

  for (const a of mmLoadAlarms()) {
    if (!a.enabled || a.time !== hm) continue;
    if (a.routine && !a.days.includes(dow)) continue;
    if (!a.routine && a.date && a.date !== TODAY) continue;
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
      subtitle: a.routine ? 'Alarm Rutin MaMind' : 'Alarm Sekali Pakai · Otomatis terhapus saat dimatikan'
    });
  }
}, 15000);

// Listen for alarm switch toggles
document.addEventListener('change', e => {
  const id = e.target?.dataset?.mmAlarmToggle;
  if (id) {
    mmToggleAlarm(id);
    render();
    notify(e.target.checked ? 'Alarm diaktifkan.' : 'Alarm dimatikan.');
  }
});

Object.assign(deskActions, {
  mmNewAlarm: () => mmOpenAlarmEditor(),
  mmEditAlarm: id => mmOpenAlarmEditor(id),
  mmDeleteAlarm: id => { mmRemoveAlarm(id); closeSheet(); render(); notify('Alarm dihapus.'); },
  mmVoiceAlarm: () => { if (typeof mmOpenSmartVoice === 'function') mmOpenSmartVoice({ mode: 'alarm', autoStart: true }); },
  mmTestAlarmItem: id => {
    const a = mmLoadAlarms().find(x => x.id === id);
    if (a) mmOpenRingScreen({ kind: 'alarm', alarmId: '', routine: true, tone: a.tone, clock: a.time, title: a.label, subtitle: 'Pratinjau Alarm MaMind' });
  }
});
