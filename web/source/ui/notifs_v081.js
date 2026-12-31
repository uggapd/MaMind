/* MaMind v0.8.1 — Notifikasi Dinamis (Ikon Kompak 40dp + Cincin Urgensi + Tombol Ergonomis) */
function mmTodoNotifEnabled() {
  const v = fetchLocal('mm_todo_notif_on', true);
  return v !== false;
}
function mmSetTodoNotifEnabled(on) {
  writeLocal('mm_todo_notif_on', !!on);
}

function mmEnsureNotifStack() {
  let stack = $('mm-notif-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'mm-notif-stack';
    document.body.appendChild(stack);
  }
  return stack;
}

function mmUrgencyColor(urgency) {
  if (urgency === 'overdue') return '#b82538';
  if (urgency === 'urgent') return '#e66a2c';
  if (urgency === 'approaching') return 'var(--mm-theme)';
  return 'color-mix(in srgb, var(--mm-theme) 58%, #8ea89b)';
}

function mmShowHeadsUp(opts = {}) {
  const kind = opts.kind || 'agenda'; // 'agenda' | 'todo' | 'alarm' | 'sholat'
  const urgency = opts.urgency || 'approaching'; // 'relaxed' | 'approaching' | 'urgent' | 'overdue'
  const groupName = opts.group || (kind === 'sholat' ? 'Sholat 5 Waktu' : kind === 'todo' ? 'To-Do List' : kind === 'alarm' ? 'Alarm' : 'Umum');
  const badgeTxt = opts.badge || (urgency === 'overdue' ? '!' : urgency === 'urgent' ? '5 mnt' : 'H-1');
  const ringColor = mmUrgencyColor(urgency);

  // Pick compact 40dp activity icon (NO cat in notifications!)
  let iconKey = 'CalendarMinimal';
  if (kind === 'sholat') iconKey = 'MoonStar';
  else if (kind === 'todo') iconKey = 'ListLines';
  else if (kind === 'alarm') iconKey = 'AlarmClock';
  else {
    const g = catalog.find(x => x.name.toLowerCase() === groupName.toLowerCase() || x.id === opts.groupId);
    iconKey = g ? mmResolveGroupIcon(g) : 'CalendarMinimal';
  }

  // Play "MaMind!" notification chime
  mmPlayTone(mmTonePrefs().notif, { loop: false, category: 'notif' });

  // Also send Browser Notification API if granted
  if (window.Notification?.permission === 'granted') {
    try {
      const n = new Notification('MaMind · ' + groupName, {
        body: (opts.title || '') + (opts.body ? ' — ' + opts.body : ''),
        icon: './logo192.png',
        tag: opts.tag || ('mm_' + Date.now())
      });
      n.onclick = () => { window.focus(); n.close(); };
    } catch {}
  }

  const headerText = urgency === 'overdue' && opts.overdueText
    ? 'MaMind · ' + groupName + ' · ' + opts.overdueText
    : 'MaMind · ' + groupName;

  // Ergonomic Left-to-Right Action Row (Zero Checkmarks!)
  let actionsHtml = '';
  if (kind === 'agenda') {
    actionsHtml =
      '<button type="button" class="mm-na-batal" data-na="batal">Batal</button>' +
      '<button type="button" class="mm-na-tunda" data-na="tunda">Tunda</button>' +
      '<button type="button" class="mm-na-selesai" data-na="selesai">Selesai</button>';
  } else if (kind === 'todo') {
    actionsHtml =
      '<button type="button" class="mm-na-batal" data-na="batal">Batal</button>' +
      '<button type="button" class="mm-na-selesai" data-na="selesai">Selesai</button>';
  } else if (kind === 'alarm') {
    actionsHtml =
      '<button type="button" class="mm-na-tunda" data-na="tunda">Tunda</button>' +
      '<button type="button" class="mm-na-selesai" data-na="selesai">Matikan</button>';
  } else {
    actionsHtml =
      '<button type="button" class="mm-na-selesai" data-na="selesai">Siap, OTW Wudhu</button>';
  }

  const cardEl = document.createElement('div');
  cardEl.className = 'mm-notif-card urg-' + urgency;
  cardEl.innerHTML =
    '<div class="mm-notif-head' + (urgency === 'overdue' ? ' is-overdue' : '') + '">' +
      '<span>' + safe(headerText) + '</span>' +
      '<span>Baru saja</span>' +
    '</div>' +
    '<div class="mm-notif-body-row">' +
      '<div class="mm-notif-copy">' +
        '<strong>' + safe(opts.title || 'Pengingat MaMind') + '</strong>' +
        (opts.body ? '<p>' + safe(opts.body) + '</p>' : '') +
      '</div>' +
      '<div class="mm-notif-icon-wrap" style="--ring-c:' + ringColor + '">' +
        '<span class="mm-notif-ring"></span>' +
        ic(iconKey) +
        '<span class="mm-notif-badge">' + safe(badgeTxt) + '</span>' +
      '</div>' +
    '</div>' +
    '<div class="mm-notif-actions">' + actionsHtml + '</div>';

  cardEl.onclick = e => {
    const btnEl = e.target.closest('[data-na]');
    if (!btnEl) return;
    const act = btnEl.dataset.na;
    cardEl.remove();
    if (act === 'selesai') {
      if (kind === 'agenda' && opts.taskId && find(opts.taskId)) closeTask(find(opts.taskId), 'done');
      else if (kind === 'todo' && opts.todoId) toggleDone(opts.todoId);
      else notify(kind === 'sholat' ? 'Siap, semoga sholatnya khusyuk!' : 'Ditandai selesai.');
    } else if (act === 'tunda') {
      if (kind === 'agenda' && opts.taskId && typeof find === 'function' && find(opts.taskId)) {
        const taskObj = find(opts.taskId);
        taskObj.snooze = Date.now() + 10 * 60000;
        taskObj.laterSound = !!taskObj.alarm;
        (taskObj.history ??= []).push({ text: 'Ditunda 10 menit', when: new Date(wallClock()).toISOString().slice(0, 16) });
        persist();
        render();
      }
      notify('Pengingat ditunda 10 menit.');
    } else if (act === 'batal') {
      if (kind === 'agenda' && opts.taskId && find(opts.taskId)) closeTask(find(opts.taskId), 'cancel');
      else if (kind === 'todo' && opts.todoId) deleteTodo(opts.todoId);
      else notify('Pengingat dibatalkan.');
    }
  };

  mmEnsureNotifStack().prepend(cardEl);
}

// Timed To-Do Notification Ticker (only fires for timed To-Dos when toggle is ON; untimed stay silent)
setInterval(() => {
  if (!mmTodoNotifEnabled()) return;
  const now = new Date();
  const hm = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  const fired = fetchLocal('mm_todo_fired', {}) || {};
  for (const item of (db?.todos || [])) {
    if (item.done || !item.start) continue;
    if (item.start === hm) {
      const k = TODAY + '_' + item.id + '_' + hm;
      if (fired[k]) continue;
      fired[k] = 1;
      writeLocal('mm_todo_fired', fired);
      mmShowHeadsUp({
        kind: 'todo',
        todoId: item.id,
        urgency: 'urgent',
        badge: hm.replace(':', '.'),
        title: item.name,
        body: item.end ? ('Jadwal To-Do ' + item.start.replace(':', '.') + '–' + item.end.replace(':', '.') + ' ' + (item.zone || 'WIB')) : ('Waktunya mulai pukul ' + hm.replace(':', '.') + ' ' + (item.zone || 'WIB'))
      });
    }
  }
}, 20000);
