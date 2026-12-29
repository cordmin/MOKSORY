"""New versions from the program's own page on GitHub: look, fetch, try, change over.
Only the program's own files are ever touched. Voices, scripts, books, sounds, models and settings are not in the list below, and a package that holds anything else is refused."""
import hashlib, json, os, re, shutil, subprocess, sys, time, urllib.error, urllib.request, zipfile
from pathlib import Path, PurePosixPath

HERE = Path(__file__).resolve().parent; REPO = 'cordmin/MOKSORY'; API = 'https://api.github.com'; WEB = 'https://github.com'
PARTS = '화면', '배우기', '라이선스', '녹음글.json', '글꼴.ttf', 'MOKSORY.ico', 'books.py', 'update.py', '점검.py', 'app.py'   # ponytail: a version that needs new python packages or a new model has to bring its own way of getting them
NEW = HERE / '새 버전'; OLD = HERE / '지난 버전'; PY = HERE / 'venv' / 'Scripts'; QUIET = 0x08000000


def number(v): return tuple(map(int, v.split('.'))) if re.fullmatch(r'\d{1,4}(\.\d{1,4}){1,3}', v) else ()
def ask(url, kind): return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'updater', 'Accept': kind}), timeout=15)


def look(mine):
    """The newest version on GitHub if it is newer than this one, else None. Nothing is sent but the question itself."""
    try:
        with ask(f'{API}/repos/{REPO}/releases/latest', 'application/vnd.github+json') as r: r = json.loads(r.read(1 << 20))
    except urllib.error.HTTPError as e:
        if e.code == 404: return None      # nothing has been put there yet
        raise
    v = str(r['tag_name']).removeprefix('v'); a = next((a for a in r['assets'] if a['name'] == f'MOKSORY-{v}.zip'), None)
    if number(v) <= number(mine) or not a: return None
    good = re.fullmatch('sha256:([0-9a-f]{64})', a.get('digest') or '')
    if not good or not a['browser_download_url'].startswith(f'{WEB}/{REPO}/releases/download/') or a['size'] > 500 << 20: raise ValueError('믿을 수 없는 배포 파일')
    return dict(version=v, what=next((l.strip(' -*#') for l in (r.get('body') or '').splitlines() if l.strip(' -*#')), '')[:80], size=a['size'], url=a['browser_download_url'], sum=good[1])


def get(n, tell):
    """Fetch it, compare it with the fingerprint GitHub gives, unpack it aside, and see that it at least starts to run."""
    shutil.rmtree(NEW, ignore_errors=True); NEW.mkdir(); f = NEW / 'zip'; h = hashlib.sha256(); done = 0
    with ask(n['url'], 'application/octet-stream') as r, open(f, 'wb') as o:
        while b := r.read(1 << 18):
            o.write(b); h.update(b); done += len(b); tell(min(1, done / n['size']))
            if done > n['size']: break
    if h.hexdigest() != n['sum']: raise ValueError('받은 파일이 원본과 다름')
    tell(None); unpack(f, NEW); f.unlink()
    t = subprocess.run([str(PY / 'python.exe'), '-c', 'import sys; sys.path.insert(0, sys.argv[1]); import app; print(app.VERSION)', str(NEW)], capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=90, cwd=NEW, creationflags=QUIET, env={**os.environ, 'PYTHONUTF8': '1', 'PYTHONDONTWRITEBYTECODE': '1'})
    if t.returncode or t.stdout.split()[-1:] != [n['version']]: print('trial', t.returncode, t.stdout[-300:], t.stderr[-900:]); raise ValueError('받은 버전이 실행되지 않음')


def unpack(f, to):
    with zipfile.ZipFile(f) as z:
        for i in z.infolist():
            p = PurePosixPath(i.filename)
            if i.is_dir(): continue
            if p.is_absolute() or '..' in p.parts or re.search(r'[\\:]', i.filename) or p.parts[0] not in PARTS: raise ValueError('배포 파일에 엉뚱한 파일이 들어 있음')
            (to / p).parent.mkdir(parents=True, exist_ok=True); (to / p).write_bytes(z.read(i))
    if any(not (to / p).exists() for p in PARTS): raise ValueError('배포 파일에 빠진 파일이 있음')


def move(a, b):
    for k in range(20):                    # a virus checker may hold a file for a moment
        try: return os.replace(a, b)
        except PermissionError:
            if k == 19: raise
            time.sleep(.25)


def swap():
    shutil.rmtree(OLD, ignore_errors=True); OLD.mkdir()
    try:
        for p in PARTS:
            if (HERE / p).exists(): move(HERE / p, OLD / p)
            move(NEW / p, HERE / p)
    except OSError: back(); raise
    shutil.rmtree(NEW, ignore_errors=True)


def back():
    for p in PARTS:
        if (OLD / p).exists(): (shutil.rmtree if (HERE / p).is_dir() else Path.unlink)(HERE / p) if (HERE / p).exists() else None; move(OLD / p, HERE / p)


def start(*more): return subprocess.Popen([str(PY / 'pythonw.exe'), str(HERE / 'app.py'), *[a for a in sys.argv[1:] if a != '--back'], *more], cwd=HERE, creationflags=QUIET, close_fds=True)


def change(version, url):
    """The last thing the old program does: swap the files and start the new one. If that does not answer, everything goes back."""
    try:
        swap(); p = start()
        for _ in range(80):
            time.sleep(.5)
            try:
                with urllib.request.urlopen(url + 'state', timeout=3) as r:
                    if json.loads(r.read())['version'] == version: return print('update', version)
            except (OSError, ValueError, KeyError): pass
            if p.poll() is not None: break
        subprocess.run(['taskkill', '/T', '/F', '/PID', str(p.pid)], capture_output=True, creationflags=QUIET); time.sleep(1); back(); print('update failed, put back')
    except OSError as e: print('update', repr(e))
    start('--back')


def pack(to):
    """The package for a release on GitHub: python update.py, then put the file on the page as v3.x. Only the parts above go in, never a voice."""
    v = re.search(r"^VERSION, MADE = '([\d.]+)'", (HERE / 'app.py').read_text('utf-8'), re.M)[1]; to.mkdir(exist_ok=True); f = to / f'MOKSORY-{v}.zip'
    with zipfile.ZipFile(f, 'w', zipfile.ZIP_DEFLATED) as z:
        for p in PARTS: [z.write(q, q.relative_to(HERE).as_posix()) for q in ([HERE / p] if (HERE / p).is_file() else sorted((HERE / p).rglob('*'))) if q.is_file() and '__pycache__' not in q.parts]
    return f


if __name__ == '__main__': print(pack(HERE / '임시'))
