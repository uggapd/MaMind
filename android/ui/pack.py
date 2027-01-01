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

print('Built MaMind v1.0 Android assets/index.html + offline fonts & audio successfully.')
