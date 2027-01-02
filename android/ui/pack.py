from pathlib import Path
import re, base64, hashlib, shutil

ui = Path(__file__).resolve().parent
web = ui.parent.parent / 'web'
shared = web / 'source/ui'
assets = ui.parent / 'app/src/main/assets'
res_raw = ui.parent / 'app/src/main/res/raw'

def read(name):
    path = ui / name
    return (path if path.exists() else shared / name).read_text(encoding='utf8')

def payload(name):
    return base64.b64encode((web / 'source/vendor' / name).read_bytes()).decode()

html = read('layout.html')
files = (
    'session platform core catalog today pickers edit preferences library '
    'materials reader access desk clock carry personal identity trash sync '
    'legacy transfer folders cloud sharing batch '
    'tones_v081 sholat_v081 mascot_v081 alarms_v081 notifs_v081 voice_v081 '
    'ui_v081 library_pro_v081 pdf_reader_v081 polish_stats_v081 '
    'actions start mobile'
).split()

code = "'use strict';\n" + (web / 'public/brand.js').read_text(encoding='utf8') + '\nconst pdfCode="' + payload('pdf.min.mjs') + '",workerCode="' + payload('pdf.worker.min.mjs') + '";\n'
code += '\n'.join(read(f + '.js') for f in files if (ui / (f + '.js')).exists() or (shared / (f + '.js')).exists())
css_names = 'layout fresh classic variants desk production personal cloud mamind_v081'.split()
css = '\n'.join(read(n + '.css') for n in css_names if (ui / (n + '.css')).exists() or (shared / (n + '.css')).exists())

html = re.sub(r'<img src="data:image/.*?" alt="">', '<button id="logo" data-act="about" aria-label="Tentang MaMind"></button>', html)
html = html.replace('<div class="tools">', '<div class="tools"><button class="iconbtn" data-act="account" aria-label="Akun dan perangkat"></button>')
html = html.replace('<html lang="id">', '<html lang="id" data-look="B">')

digest = base64.b64encode(hashlib.sha256(('\n' + code + '\n').encode()).digest()).decode()
meta = (
    f"""<meta http-equiv="Content-Security-Policy" content="default-src 'none'; """
    f"""script-src 'sha256-{digest}' blob:; style-src 'unsafe-inline'; """
    f"""font-src 'self' blob: data:; connect-src 'self' https://www.googleapis.com https://*.googleapis.com https://*.firebaseapp.com blob:; """
    f"""worker-src blob:; img-src 'self' data: blob:; media-src 'self' data: blob:; """
    f"""base-uri 'none'; form-action 'none'">"""
)
html = html.replace('<title>', meta + '<title>').replace('/*APP*/', code).replace('/*STYLE*/', css)
lic = web / 'source/vendor/LICENSE.pdfjs'
if lic.exists():
    html += '\n<!-- PDF.js, Mozilla | Apache 2.0\n' + lic.read_text().replace('--', '—') + '-->'

assets.mkdir(parents=True, exist_ok=True)
(assets / 'index.html').write_bytes(html.encode('utf8'))

# ------------------------------------------------------------------------------
# Build lightweight assets/ring.html for native RingActivity (exact Cat Mascot,
# 5 Mosque Scenes, Arrowless Shimmer Swipe, Micro-Shake & Confetti Burst)
# ------------------------------------------------------------------------------
mascot_js = read('mascot_v081.js') if (shared / 'mascot_v081.js').exists() else ''
mamind_css = read('mamind_v081.css') if (shared / 'mamind_v081.css').exists() else ''

ring_template = """<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src 'self' data: blob:; img-src 'self' data: blob:;">
<title>MaMind Ring</title>
<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#0f281e;color:#fff}
button{font:inherit;border:0;background:none;color:inherit;cursor:pointer}
.ico{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.1;stroke-linecap:round;stroke-linejoin:round;display:inline-block;vertical-align:middle}
""" + mamind_css + """
#mm-ring-screen{position:fixed!important;inset:0!important;padding:max(46px,env(safe-area-inset-top)) 22px max(66px,calc(env(safe-area-inset-bottom) + 46px))!important}
.mm-swipe-knob{touch-action:none!important;will-change:transform}
.mm-swipe-knob .ico{width:24px;height:24px}
.mm-ring-chip .ico{width:15px;height:15px}
</style>
</head>
<body>
<div id="mount"></div>
<script>
'use strict';
let __ringUserName = '';
function $(id){ return document.getElementById(id); }
function safe(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function shownName(){ return __ringUserName || ''; }
const __ICONS = {
  Bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  AlarmClock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/><path d="M6.38 18.7 4 21"/><path d="M17.64 18.67 20 21"/>',
  MoonStar: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/><path d="M19 3v4"/><path d="M21 5h-4"/>',
  X: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'
};
function ic(name){ return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">' + (__ICONS[name] || __ICONS.Bell) + '</svg>'; }

""" + mascot_js + """

function __fallbackCat(happy){
  return '<svg viewBox="0 0 160 140" width="180" height="158"><circle cx="80" cy="76" r="46" fill="#f59b42"/><polygon points="46,48 56,18 72,42" fill="#f59b42"/><polygon points="114,48 104,18 88,42" fill="#f59b42"/><circle cx="64" cy="70" r="6" fill="#1e2420"/><circle cx="96" cy="70" r="6" fill="#1e2420"/>' +
    (happy ? '<path d="M68 88 Q80 98 92 88" stroke="#1e2420" stroke-width="4" fill="none" stroke-linecap="round"/>' : '<path d="M72 90 Q80 84 88 90" stroke="#1e2420" stroke-width="4" fill="none" stroke-linecap="round"/>') + '</svg>';
}
function __catSvg(kind, happy){
  try { if (typeof mmFullCatSVG === 'function') return mmFullCatSVG(kind, !!happy); } catch {}
  return __fallbackCat(happy);
}
function __mosqueSvg(sholatName){
  try { if (typeof mmMosqueSceneSVG === 'function') return mmMosqueSceneSVG(sholatName); } catch {}
  return '';
}
function __phrase(kind, opts){
  try { if (typeof mmPickPhrase === 'function') return mmPickPhrase(kind, opts); } catch {}
  if (kind === 'sholat') return 'Saatnya menunaikan sholat ' + (opts.sholatName || '') + '.';
  if (kind === 'agenda') return 'Waktunya selesaikan agenda ini!';
  return 'Bangun & semangat jalani harimu!';
}

function __spawnBurst(cx, cy){
  const palette = ['#ffffff','#ffe082','#ff9e44','#7ce3b4','#ffd1dc'];
  for (let i = 0; i < 22; i++){
    const dot = document.createElement('span');
    dot.className = 'mm-burst-dot';
    const angle = (Math.PI * 2 * i) / 22 + (Math.random() - 0.5) * 0.25;
    const dist = 56 + Math.random() * 84;
    dot.style.left = cx + 'px';
    dot.style.top = cy + 'px';
    dot.style.background = palette[i % palette.length];
    dot.style.setProperty('--dx', Math.round(Math.cos(angle) * dist) + 'px');
    dot.style.setProperty('--dy', Math.round(Math.sin(angle) * dist) + 'px');
    document.body.appendChild(dot);
    setTimeout(() => dot.remove(), 760);
  }
}

window.initRing = function(opts){
  opts = opts || {};
  __ringUserName = opts.userName || '';
  if (opts.themeColor) {
    document.documentElement.style.setProperty('--mm-theme', opts.themeColor);
    document.documentElement.style.setProperty('--bar', opts.themeColor);
  }

  const rawKind = opts.kind || 'alarm';
  const kind = rawKind === 'test' ? 'alarm' : rawKind;
  const sholatName = opts.sholatName || 'Maghrib';
  const clockStr = String(opts.clock || '').replace(':', '.');
  const title = opts.title || (kind === 'sholat' ? 'Waktu Sholat ' + sholatName : 'Pengingat MaMind');
  const subtitle = opts.subtitle || (kind === 'sholat' ? (opts.city || 'Bandung') + ' · Kemenag RI' : 'MaMind');
  const snoozeMin = Number(opts.snoozeMin) || 10;
  const phrase = __phrase(kind, { title, sholatName });

  const bgClass = kind === 'sholat' ? ('mm-sky-' + sholatName) : (kind === 'agenda' ? 'mm-ring-bg-agenda' : 'mm-ring-bg-alarm');
  const chipLabel = kind === 'sholat'
    ? ('Sholat ' + sholatName)
    : (rawKind === 'test' ? 'Uji Alarm' : (kind === 'agenda' ? (opts.group || 'Pengingat Agenda') : (opts.routine ? 'Alarm Rutin' : 'Alarm')));
  const swipeText = kind === 'sholat' ? 'Geser · Sudah Sholat' : (kind === 'agenda' ? 'Geser · Selesai' : 'Geser · Matikan Alarm');
  const knobIcon = kind === 'sholat' ? ic('MoonStar') : (kind === 'agenda' ? ic('Bell') : ic('AlarmClock'));

  const mount = $('mount');
  mount.innerHTML =
    '<div id="mm-ring-screen" class="' + bgClass + '">' +
      (kind === 'sholat' ? __mosqueSvg(sholatName) : '') +
      '<div class="mm-ring-top">' +
        '<span class="mm-ring-chip">' + knobIcon + ' ' + safe(chipLabel) + '</span>' +
        '<div class="mm-ring-clock">' + safe(clockStr) + '</div>' +
        '<h2 class="mm-ring-title">' + safe(title) + '</h2>' +
        '<div class="mm-ring-sub">' + safe(subtitle) + '</div>' +
      '</div>' +
      '<div class="mm-ring-mid mm-mascot-stage">' +
        '<div class="mm-mascot-bubble" id="mmRingBubble">' + safe(phrase) + '</div>' +
        '<div class="mm-mascot-svg pose-' + kind + '" id="mmRingMascot">' + __catSvg(kind, false) + '</div>' +
      '</div>' +
      '<div class="mm-ring-bottom" id="mmRingBottom">' +
        '<div class="mm-swipe-track" id="mmSwipeTrack">' +
          '<div class="mm-swipe-fill" id="mmSwipeFill"></div>' +
          '<div class="mm-swipe-label" id="mmSwipeLabel">' + safe(swipeText) + '</div>' +
          '<div class="mm-swipe-knob" id="mmSwipeKnob" role="slider" aria-label="' + safe(swipeText) + '">' + knobIcon + '</div>' +
        '</div>' +
        '<div class="mm-ring-secondary-row">' +
          '<button type="button" class="mm-ring-sec-btn" id="mmRingSnooze">Tunda ' + snoozeMin + ' mnt</button>' +
          (kind === 'agenda' ? '<button type="button" class="mm-ring-sec-btn danger" id="mmRingCancel">Batal</button>' : '') +
        '</div>' +
      '</div>' +
    '</div>';

  const el = $('mm-ring-screen');
  const track = $('mmSwipeTrack');
  const knob = $('mmSwipeKnob');
  const fill = $('mmSwipeFill');
  const label = $('mmSwipeLabel');
  const mascot = $('mmRingMascot');
  const bubble = $('mmRingBubble');
  const bottomWrap = $('mmRingBottom');
  const N = window.RingNative || {};

  let dragging = false, startX = 0, currentX = 0, happyShown = false;
  let lastStep = -1, hitMax = false, closing = false, closeTimer = null;

  function dismissDelayed(replyText, happy){
    if (closing) return;
    closing = true;
    if (replyText) bubble.textContent = replyText;
    if (happy) mascot.innerHTML = __catSvg(kind, true);
    if (bottomWrap) bottomWrap.classList.add('is-fading');
    const doneNow = () => {
      if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
      el.classList.add('is-closing');
      setTimeout(() => { try { N.finishNow && N.finishNow(); } catch {} }, 180);
    };
    setTimeout(() => { el.addEventListener('pointerdown', doneNow, { once: true }); }, 160);
    closeTimer = setTimeout(doneNow, 1750);
  }

  function onStart(clientX, pointerId){
    if (closing) return;
    dragging = true;
    hitMax = false;
    lastStep = 0;
    startX = clientX - currentX;
    if (pointerId != null) { try { knob.setPointerCapture(pointerId); } catch {} }
    try { N.duck && N.duck(0.04); } catch {}
    try { N.dragStep && N.dragStep(0); } catch {}
  }

  function onMove(clientX){
    if (!dragging || closing) return;
    const maxSlide = Math.max(1, track.clientWidth - knob.clientWidth - 10);
    currentX = Math.max(0, Math.min(maxSlide, clientX - startX));
    const ratio = currentX / maxSlide;
    knob.style.transform = 'translate3d(' + currentX.toFixed(1) + 'px,0,0) scale(' + (1 + ratio * 0.08).toFixed(3) + ')';
    fill.style.width = (currentX + knob.clientWidth + 10) + 'px';
    label.style.opacity = String(Math.max(0, 1 - ratio * 1.35));

    const step = Math.min(6, Math.floor(ratio * 7));
    if (step > lastStep){
      lastStep = step;
      try { N.dragStep && N.dragStep(step); } catch {}
    }
    if (ratio >= 0.84 && !hitMax){
      hitMax = true;
      try { N.haptic && N.haptic('hit'); } catch {}
      track.classList.remove('mm-shake-hit');
      void track.offsetWidth;
      track.classList.add('mm-shake-hit');
    } else if (ratio < 0.70 && hitMax){
      hitMax = false;
    }
    if (ratio > 0.45 && !happyShown){
      happyShown = true;
      mascot.innerHTML = __catSvg(kind, true);
    } else if (ratio <= 0.45 && happyShown){
      happyShown = false;
      mascot.innerHTML = __catSvg(kind, false);
    }
  }

  function onEnd(){
    if (!dragging || closing) return;
    dragging = false;
    const maxSlide = Math.max(1, track.clientWidth - knob.clientWidth - 10);
    if (currentX / maxSlide >= 0.74){
      knob.style.transform = 'translate3d(' + maxSlide + 'px,0,0) scale(1.06)';
      fill.style.width = '100%';
      const rect = knob.getBoundingClientRect();
      __spawnBurst(rect.left + rect.width / 2, rect.top + rect.height / 2);
      try { N.complete && N.complete(); } catch {}
      const reply = kind === 'sholat'
        ? ('Alhamdulillah, semoga sholat ' + sholatName + ' membawa ketenangan.')
        : (kind === 'agenda' ? ('Keren! Agenda "' + title + '" sudah beres!') : 'Selamat beraktivitas! Semangat menjalani harimu!');
      dismissDelayed(reply, true);
    } else {
      currentX = 0; lastStep = -1; hitMax = false;
      knob.style.transform = 'translate3d(0,0,0)';
      fill.style.width = '66px';
      label.style.opacity = '1';
      try { N.duck && N.duck(1.0); } catch {}
      if (happyShown){ happyShown = false; mascot.innerHTML = __catSvg(kind, false); }
    }
  }

  knob.addEventListener('pointerdown', e => onStart(e.clientX, e.pointerId));
  knob.addEventListener('pointermove', e => onMove(e.clientX));
  knob.addEventListener('pointerup', onEnd);
  knob.addEventListener('pointercancel', onEnd);

  $('mmRingSnooze').onclick = () => {
    try { N.haptic && N.haptic('tick'); } catch {}
    try { N.snooze && N.snooze(); } catch {}
    dismissDelayed(__phrase('snooze', { title, sholatName }), false);
  };
  if ($('mmRingCancel')){
    $('mmRingCancel').onclick = () => {
      try { N.haptic && N.haptic('tick'); } catch {}
      try { N.cancel && N.cancel(); } catch {}
      dismissDelayed('Oke, agenda dibatalkan ya.', false);
    };
  }
};
</script>
</body>
</html>
"""
(assets / 'ring.html').write_bytes(ring_template.encode('utf8'))

# Copy offline fonts & audio assets into Android assets/ (and 3 Hybrid SFX MP3s + notif into res/raw/)
for sub in ('fonts', 'audio'):
    src_dir = web / 'public' / sub
    dst_dir = assets / sub
    if src_dir.exists():
        dst_dir.mkdir(parents=True, exist_ok=True)
        for f in src_dir.iterdir():
            if f.is_file():
                shutil.copy2(f, dst_dir / f.name)

audio_pub = web / 'public' / 'audio'
if audio_pub.exists():
    res_raw.mkdir(parents=True, exist_ok=True)
    for sfx in ('sfx_agenda_done.mp3', 'sfx_alarm_done.mp3', 'sfx_sholat_done.mp3', 'notif_mamind.wav'):
        fp = audio_pub / sfx
        if fp.exists():
            shutil.copy2(fp, res_raw / sfx)

print('Built MaMind v1.0.3 Android assets/index.html + assets/ring.html + offline fonts & audio successfully.')
