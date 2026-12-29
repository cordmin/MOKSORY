"""내 목소리: type words or open a book, hear it in your own recorded voice. Voices and writing never leave this computer; the only thing asked of the internet is whether there is a new version."""
import ctypes, gc, http.client, http.server, io, json, multiprocessing, os, random, re, shutil, socket, struct, subprocess, sys, threading, time, urllib.request, uuid, webbrowser
from ctypes import wintypes
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse
import books, update

VERSION, MADE = '3.9', '2026년 12월 29일'
HERE = Path(__file__).resolve().parent; ROOT = HERE.parent; VOICES = ROOT / '목소리'; OUT = ROOT / '만든 소리'; FORMS = ROOT / '대본 양식'; PADS = ROOT / '대본'; FACE = HERE / '화면'; LAWS = HERE / '라이선스'; TMP = HERE / '임시'; SET = HERE / '설정.json'
PORT = int(os.environ.get('PORT', 8777)); URL = f'http://127.0.0.1:{PORT}/'; SR = 48000; QUIET = 0x08000000  # no black window
if sys.stdout is None or 'pythonw' in sys.executable.lower(): sys.stdout = sys.stderr = open(HERE / '기록.txt', 'a' if multiprocessing.parent_process() else 'w', encoding='utf-8', buffering=1)
os.environ.update(HF_HUB_OFFLINE='1', TOKENIZERS_PARALLELISM='false')
state = {'is': 'waking', 'why': '', 'voice': None, 'learn': None, 'job': False, 'wake': None, 'model': None, 'notice': True, 'version': VERSION, 'made': MADE, 'update': {'is': ''}, 'back': '--back' in sys.argv}; lock = threading.RLock(); talker = None; pane = None; asked = threading.Condition(); now = None; draft = None; child = None; leaving = False; seen = {'open': 0, 'last': 0.0}
ID = r'[0-9a-f]{8}'


# ---- the heavy half: a process of its own, because ending it is the only way to get all of its memory back
model = ears = nose = None


class Recorded:
    """One step of the model whose sizes never change: noted down on the graphics card once, then replayed without Python in between (more than twice as fast)."""
    def __init__(self, step, one=False): self.step = step; self.one = one; self.graph = None
    def __call__(self, *a):
        import torch
        if self.one and a[0].shape[1] != 1: return self.step(*a)  # the example recording, read in one go
        if self.graph is None:
            self.a = [x.clone() for x in a]; self.step(*self.a); self.step(*self.a); self.graph = torch.cuda.CUDAGraph()
            with torch.cuda.graph(self.graph): self.out = self.step(*self.a)
        for x, y in zip(self.a, a): x.copy_(y)
        self.graph.replay(); return self.out


def engine():
    from voxcpm import VoxCPM
    from voxcpm.model.voxcpm2 import LoRAConfig
    v = VoxCPM.from_pretrained(str(HERE / '모델' / 'VoxCPM2'), load_denoiser=False, optimize=False, local_files_only=True, lora_config=LoRAConfig(enable_lm=True, enable_dit=True, enable_proj=False, r=32, alpha=32)); m = v.tts_model
    m.base_lm.forward_step = Recorded(m.base_lm.forward_step); m.residual_lm.forward_step = Recorded(m.residual_lm.forward_step); m.feat_encoder.forward = Recorded(m.feat_encoder.forward, True); m.feat_decoder.estimator.forward = Recorded(m.feat_decoder.estimator.forward)
    return v


def warm():
    import torch, voxcpm  # the slow part of starting, counted by itself


def load():
    global model
    model = engine()


def voice(taught):
    if taught: model.tts_model.load_lora_weights(taught)
    model.tts_model.set_lora_enabled(bool(taught))


def sing(text, ref, words):
    import numpy as np, torch
    torch.manual_seed(random.randrange(2 ** 31)); return np.asarray(model.generate(text=text, reference_wav_path=ref, prompt_wav_path=ref, prompt_text=words, inference_timesteps=7), np.float32)


def hear(x):
    """Writes down what was said, on this computer (Whisper)."""
    global ears
    import torch
    from transformers import WhisperForConditionalGeneration, WhisperProcessor
    if ears is None: d = str(HERE / '모델' / '받아쓰기'); fast = torch.cuda.is_available() and torch.cuda.mem_get_info()[0] > 2.2 * 2 ** 30; ears = (WhisperProcessor.from_pretrained(d), WhisperForConditionalGeneration.from_pretrained(d, dtype=torch.float16 if fast else torch.float32).to('cuda' if fast else 'cpu').eval())
    p, m = ears
    with torch.no_grad(): return p.batch_decode(m.generate(p(x, sampling_rate=16000, return_tensors='pt').input_features.to(m.device, m.dtype), language='ko', task='transcribe', max_new_tokens=160), skip_special_tokens=True)[0].strip()


def who(x):
    """A voice as 192 numbers; the closer two of them, the more alike the speakers (CAM++)."""
    global nose
    import numpy as np
    if nose is None:
        from funasr import AutoModel
        nose = AutoModel(model=str(HERE / '모델' / '목소리구별'), device='cpu', disable_update=True, disable_pbar=True, log_level='ERROR')
    v = nose.generate(input=x, disable_pbar=True)[0]['spk_embedding'].squeeze().float().cpu().numpy(); return v / np.linalg.norm(v)


def forget():
    """The listener is only needed while recording; give its room on the graphics card back."""
    global ears
    ears = None; gc.collect(); import torch; torch.cuda.empty_cache()


def room(pipe):
    while True:
        try: name, a = pipe.recv()
        except EOFError: os._exit(0)  # the program is gone
        try: pipe.send((True, globals()[name](*a)))
        except Exception as e: print(name, repr(e)); pipe.send((False, f'{type(e).__name__}: {e}'))


class Room:
    """Ask the heavy half to do something:  talker('sing', text, ref, words)"""
    def __init__(self): x = multiprocessing.get_context('spawn'); self.pipe, other = x.Pipe(); self.p = x.Process(target=room, args=(other,), daemon=True); self.p.start(); other.close()
    def __call__(self, name, *a):
        with lock:
            try: self.pipe.send((name, a)); ok, r = self.pipe.recv()
            except (EOFError, OSError): raise RuntimeError('녹음 시스템 중단. 프로그램 재시작 필요')
        if not ok: print(r); raise RuntimeError('처리 실패. 다시 시도')
        return r
    def end(self): self.p.kill(); self.p.join(9)


# ---- the light half: the same model made small, run by CrispASR, which needs no NVIDIA card and no learning
MODELS = '고품질', '가벼움'; SMALL = HERE / '모델' / '가벼움'; LEAD = 3.5  # seconds its spoken notice takes


def small(): return state['model'] == MODELS[1]


def kin(): return small() * ('-가벼움' + state['notice'] * '-안내말')  # sounds of the two models are kept apart


def choose():
    """The model picked last time; the first time, the big one only where the graphics card has room for it."""
    m = settings().get('model')
    if m in MODELS: return m
    try: return MODELS[max(map(int, subprocess.run(['nvidia-smi', '--query-gpu=memory.total', '--format=csv,noheader,nounits'], capture_output=True, text=True, timeout=9, creationflags=QUIET).stdout.split())) < 11000]
    except (OSError, ValueError, subprocess.TimeoutExpired): return MODELS[1]


def tied(p):
    """Windows ends this child together with us, even when we crash."""
    K = ctypes.WinDLL('kernel32'); K.CreateJobObjectW.restype = wintypes.HANDLE; K.CreateJobObjectW.argtypes = [ctypes.c_void_p, ctypes.c_void_p]; K.SetInformationJobObject.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]; K.AssignProcessToJobObject.argtypes = [wintypes.HANDLE, wintypes.HANDLE]
    job = K.CreateJobObjectW(None, None); b = ctypes.create_string_buffer(144); struct.pack_into('<I', b, 16, 0x2000)  # end everything in the job when its last handle closes
    if not (K.SetInformationJobObject(job, 9, b, 144) and K.AssignProcessToJobObject(job, int(p._handle))): print('job', ctypes.GetLastError())
    return p


class Light:
    """Answers what Room answers. Only listening to recordings still needs the heavy half, so that is started for recording and ended after it."""
    def __init__(self): self.p = self.room = None; self.kind = 'vulkan'  # any graphics card; the processor alone when that does not work
    def __call__(self, name, *a):
        with lock:
            if name in ('hear', 'who'): self.room = self.room or Room(); return self.room(name, *a)
            if name == 'forget' and self.room: self.room.end(); self.room = None
            if name == 'load': self.start()
            if name == 'sing':
                try: return self.sing(*a)
                except OSError as e:
                    print('light', self.kind, repr(e))
                    if self.kind == 'cpu': raise RuntimeError('녹음 시스템 중단. 프로그램 재시작 필요')
                    self.kind = 'cpu'; self.start(); return self.sing(*a)
    def ask(self, path, q=None, wait=900):
        c = http.client.HTTPConnection('127.0.0.1', self.port, timeout=wait)
        try: c.request('POST' if q else 'GET', path, q and json.dumps(q).encode(), {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + self.key}); r = c.getresponse(); return r.status, r.read()
        finally: c.close()
    def start(self):
        for self.kind in dict.fromkeys((self.kind, 'cpu')):
            if self.p: self.p.kill(); self.p.wait(9)
            with socket.socket() as s: s.bind(('127.0.0.1', 0)); self.port = s.getsockname()[1]
            self.key = uuid.uuid4().hex; t = time.time()
            with open(TMP / '가벼움.txt', 'w') as log: self.p = tied(subprocess.Popen([str(SMALL / self.kind / 'crispasr.exe'), '--server', '--host', '127.0.0.1', '--port', str(self.port), '--backend', 'voxcpm2-tts', '-m', 'voxcpm2-q4_k.gguf', '--voice-dir', str(TMP), '-t', str(min(8, max(2, os.cpu_count() // 2)))], cwd=SMALL, env={**os.environ, 'CRISPASR_API_KEYS': self.key}, stdout=log, stderr=subprocess.STDOUT, creationflags=QUIET))
            while self.p.poll() is None and time.time() - t < 240:
                try:
                    if self.ask('/health', wait=5)[0] == 200: return
                except OSError: pass
                time.sleep(.2)
            print('light', self.kind, 'did not start', self.p.poll())
        raise RuntimeError('가벼움 모델 시작 실패')
    def sing(self, text, ref, words):
        import soundfile as sf
        f = TMP / f'{uuid.uuid4().hex}.wav'; shutil.copy(ref, f); own = {} if state['notice'] else dict(spoken_disclaimer=False, marking_attestation='The user of this program agreed in its settings to disclose that the sound is AI-generated')
        try: s, b = self.ask('/v1/audio/speech', dict(input=text, voice=f.stem, ref_text=words, seed=random.randrange(1, 2 ** 31), response_format='wav', consent_attestation='The voice belongs to the user of this program, who recorded it for this use', **own))
        finally:
            try: f.unlink()
            except OSError: pass  # swept at the next start
        if s >= 500: raise OSError(s, b[:300])
        if s != 200: print(s, b[:300]); raise RuntimeError('처리 실패. 다시 시도')
        return sf.read(io.BytesIO(b), dtype='float32')[0]
    def end(self):
        for x in (self.p, self.room): x and (x.kill() if x is self.p else x.end())


# ---- voices: one folder each, with the recordings, their exact words and what was learned from them
def folder(v):
    if not re.fullmatch(ID, str(v)) or not (VOICES / v / '정보.json').exists(): raise ValueError('목소리 없음')
    return VOICES / v


def info(v): return json.loads((folder(v) / '정보.json').read_text('utf-8'))


pen = threading.Lock()  # the window writes here too, maybe while the model is being loaded
def settings(**new):
    with pen:
        s = json.loads(SET.read_text('utf-8')) if SET.exists() else {}
        if new: s.update(new); put(SET, s)
        return s


def put(path, what): t = path.with_suffix('.new'); t.write_text(json.dumps(what, ensure_ascii=False, indent=0), 'utf-8'); os.replace(t, path)


def voices(drafts=False):
    out = [(i['made'], d.name, i) for d in VOICES.glob('*') if (d / '정보.json').exists() for i in [json.loads((d / '정보.json').read_text('utf-8'))]]
    return [dict(i, id=v) for _, v, i in sorted(out, key=lambda x: x[:2]) if drafts or not i.get('draft')]


def brief(): return [dict(id=v['id'], name=v['name'], ways=list(v['ways']), secs=round(sum(l['secs'] for l in v['lines'])), lines=len(v['lines']), taught=v.get('taught') or 0) for v in voices()]


def use(v):
    """Speak with this voice from now on; what it learned is swapped in, or switched off if it has not learned yet."""
    global now
    with lock:
        i = dict(info(v), id=v); f = folder(v) / '학습'
        if i.get('draft'): raise ValueError('녹음이 끝나지 않은 목소리')
        if talker: talker('voice', str(f) if i.get('taught') and f.exists() else None)
        now = i; state['voice'] = v; settings(voice=v)


def wake():
    """Three steps, each timed, so that the next start can show how far it really is."""
    global talker
    state['model'] = state['model'] or choose(); state['notice'] = not settings().get('agreed'); key = 'secs' + small() * '2'; old = settings().get(key) or ([.5, 4, 3] if small() else [9, 8, 4]); T = []
    def step(k): T.append(time.time()); state['wake'] = dict(step=k, since=T[-1], secs=old)
    try:
        with lock:
            step(0); talker = Light() if small() else Room(); talker('warm'); step(1); talker('load'); have = [v['id'] for v in voices()]; want = state['voice'] or settings().get('voice')
            if have: use(want if want in have else have[0]); step(2); speak('안녕하십니까.', next(iter(now['ways'])))
            else: state['voice'] = None; step(2)
        T.append(time.time()); settings(**{key: [round(max(.5, y - x), 1) for x, y in zip(T, T[1:])]}); state.update({'is': 'ready', 'why': '', 'wake': None})
    except Exception as e: state.update({'is': 'broken', 'why': f'{type(e).__name__}: {e}', 'wake': None}); raise


def sleep():
    global talker
    with lock: talker and talker.end(); talker = None


def change(q):
    """The other model. The one at work stops first: the two never share the memory."""
    if q['model'] not in MODELS: raise ValueError('없는 모델')
    if state['is'] == 'waking' or state['learn'] or draft or state['job']: raise ValueError('다른 작업 진행 중')
    state.update({'is': 'waking', 'why': ''}); settings(model=q['model'])

    def go():
        with lock: sleep(); state['model'] = q['model']; wake()
    threading.Thread(target=go, daemon=True).start(); return {}


def notice(q): settings(agreed=0 if q['on'] else int(time.time())); state['notice'] = bool(q['on']); return {}  # off only after the user has agreed, on the page, to tell others themselves


# ---- speaking
def sino(n):
    if n == 0: return '영'
    out = ''
    for k, unit in enumerate(('', '만', '억', '조')):
        part = ''.join(('' if d == 1 and u else '일이삼사오육칠팔구'[d - 1]) + u for d, u in zip((n // 10000 ** k % 10000 // p % 10 for p in (1000, 100, 10, 1)), ('천', '백', '십', '')) if d)
        if part: out = ('' if part == '일' and unit == '만' and n < 20000 else part) + unit + (' ' if out else '') + out
    return out


def native(n): return ('', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔')[n // 10] + ('', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉')[n % 10] if n != 20 else '스무'


COUNT = r'개(?!월|국|년)|명|살|마리|잔|병|권|가지|달(?!러)|벌|줄|판|곳|번|그릇|켤레|송이|군데'


def numbers(s):
    """Digits to words, so that amounts are never misread: 12,500원 -> 만 이천오백원, 3시 30분 -> 세 시 삼십분."""
    s = re.sub(r'(?<=\d),(?=\d{3}(?!\d))', '', s); s = re.sub(r'(?<=\d)\s*%', ' 퍼센트', s)
    s = re.sub(r'(?<![\d.])0\d+(?:-\d+)*', lambda m: ' '.join(''.join('공일이삼사오육칠팔구'[int(c)] for c in p) for p in m[0].split('-')), s)
    s = re.sub(r'(\d+)\.(\d+)', lambda m: sino(int(m[1])) + ' 점 ' + ''.join('영일이삼사오육칠팔구'[int(c)] for c in m[2]), s)
    s = re.sub(rf'(?<!\d)(1[0-2]|[1-9])(?=\s?시(?!즌|리즈))|(?<!\d)([1-9]\d?)(?=\s?(?:{COUNT}))', lambda m: native(int(m[0])) + ' ', s)
    return re.sub(r'\s+', ' ', re.sub(r'\d{1,16}', lambda m: sino(int(m[0])), s)).strip()


UNITS = {'km/h': '킬로미터', 'km': '킬로미터', 'cm': '센티미터', 'mm': '밀리미터', 'm': '미터', 'kg': '킬로그램', 'mg': '밀리그램', 'g': '그램', 'ml': '밀리리터', 'mL': '밀리리터', 'L': '리터', '℃': '도', '°C': '도', '㎞': '킬로미터', '㎝': '센티미터', '㎜': '밀리미터', '㎏': '킬로그램', '㎡': '제곱미터', 'kW': '킬로와트', 'TB': '테라바이트', 'GB': '기가바이트', 'MB': '메가바이트', '%p': '퍼센트포인트'}
FEW = ('', '한두', '두세', '서너', '네다섯', '대여섯', '예닐곱', '일고여덟', '여덟아홉')


def marks(s):
    """Signs and short forms around numbers, while they still stand together: 5km -> 5 킬로미터, 2~3명 -> 두세 명, 1/3 -> 3분의 1."""
    N = r'\d[\d,]*(?:\.\d+)?'; one = lambda m: ''.join(sino(int(x)) for x in m.groups()); s = re.sub(r'[~∼～]', '~', s)
    for a, b in ((r'(?<=[가-힣])\s?[(（\[][\u4e00-\u9fff][\u4e00-\u9fff\s,·]*[)）\]]', ''), (r'[Ⅰ-Ⅻ]', lambda m: str(ord(m[0]) - 0x215f)),  # 자유(自由) is said once
                 (r'(?<![\d·ㆍ])(\d{1,2})[·ㆍ](\d{1,2})(?![\d·ㆍ])', lambda m: sino(int(m[1])) + (sino(int(m[2])) if m[1] == m[2] else ''.join('영일이삼사오육칠팔구'[int(c)] for c in m[2]))),  # 3·1절, 4·19, 3·4분기
                 (r'(?<![\d:])([01]?\d|2[0-4]):([0-5]\d)(?![\d:])', lambda m: f'{int(m[1])}시' + (f' {int(m[2])}분' if int(m[2]) else '')), (r'(?<![\d:])(\d{1,3}):(\d{1,3})(?![\d:])', r'\1 대 \2'),
                 (r'(?<![\d/.])(\d)/(10|[2-9])(?![\d/])', lambda m: f'{m[2]}분의 {m[1]}' if int(m[1]) < int(m[2]) else m[0]), (rf'\$\s?({N}\s?[천백]?[만억조]?)', r'\1 달러'), (rf'₩\s?({N}\s?[천백]?[만억조]?)', r'\1원'),
                 (rf'(?<![\w)])[-−]({N})(?=\s?(?:℃|°C))', r'영하 \1'), (rf'(?<![\w)])[-−]({N})(?=\s?%)', r'마이너스 \1'), (rf'(?:시속\s?)?({N})(?=\s?km/h)', r'시속 \1'),
                 (rf'(?<=\d)\s?({"|".join(sorted(map(re.escape, UNITS), key=len, reverse=True))})(?![A-Za-z/])', lambda m: ' ' + UNITS[m[1]]), (r'(?<![\dA-Za-z.])5G(?![A-Za-z])', '파이브지'), (r'(?<![\dA-Za-z.])3D(?![A-Za-z])', '스리디'),
                 (r'(?<!\d)(6|10)(?=\s?월)', lambda m: {'6': '유', '10': '시'}[m[1]]), (r'(?<!\d)(\d{1,3})번(?=\s?(?:출구|버스|국도|문제|문항|선수|타자|창구|게이트|좌석))', lambda m: one(m) + '번'),
                 (rf'(?<![\d.,~])([1-8])\s?~\s?([2-9])(?=\s?(?:{COUNT}))', lambda m: FEW[int(m[1])] + ' ' if int(m[2]) == int(m[1]) + 1 else m[0]), (rf'(?<![\d.,~])(\d+)\s?~\s?(\d+)(\s?(?:{COUNT}))', r'\1\3에서 \2\3'),
                 (r'(?<![\d.,])([1-9]|10)(?=배(?![가-힣]*(?:송|우|경|터)))', lambda m: native(int(m[1])) + ' '), (r'((?:차|버스|트럭|택시|컴퓨터|노트북|비행기|자전거|오토바이|카메라|전화기)\s?)([1-9]\d?)(?=대(?![가-힣]*[로형]))', lambda m: m[1] + native(int(m[2])) + ' '),
                 (rf'(?<![\d.,])([1-9]\d?)0([1-9])(?=\s?(?:{COUNT}))', lambda m: sino(int(m[1]) * 100) + native(int(m[2])) + ' ')): s = re.sub(a, b, s)
    return s


letters = lambda s: len(re.findall(r'[가-힣]', s)) + .5 * len(re.findall(r'[A-Za-z]', s))


def clean(s):
    """What is on the page -> what a person would say."""
    s = marks(re.sub(r'https?://\S+|www\.\S+', ' ', s)); s = re.sub(r'(?<=[가-힣.!?])\s?\[?\d{1,3}[)\]]', ' ', s); s = re.sub(r'[·ㆍ/]', ', ', s); s = re.sub(r'[~∼]\s*(?=\d)', '에서 ', s); s = re.sub(r'…+|\.{3,}', '... ', s); s = re.sub(r'\s+[-–—]+\s+', ', ', s)
    return numbers(re.sub(r"[()\[\]{}<>〈〉《》「」『』“”\"‘’'*#_|~^=■□●○◆◇▶▷※★☆♥\u200b-\u200f\ufeff]", ' ', s))


def trim(w):
    import numpy as np
    n = 480; e = np.convolve(np.sqrt((w[:len(w) // n * n].reshape(-1, n) ** 2).mean(1)), np.ones(3) / 3, 'same'); on = np.where(e > max(.002, np.percentile(e, 97) * .03))[0]
    if not len(on): return w[:0]
    w = w[max(0, on[0] * n - 2400):(on[-1] + 1) * n + 4800].copy(); w[:240] *= np.linspace(0, 1, 240); w[-1200:] *= np.linspace(1, 0, 1200); return w


def speak(text, way):
    """One breath. A take that is far too slow or fast for its letters has gone wrong: try again, keep the best."""
    import numpy as np
    ref = str(VOICES / now['id'] / f'{way}.wav'); best = None; want = LEAD * (small() and state['notice']) + .35 + letters(text) / 5.6 + .25 * len(re.findall(r'[,.!?…]+\s', text))  # seconds this should take
    for _ in range(3):
        w = trim(talker('sing', text, ref, now['ways'][way])); off = abs(np.log(max(.05, len(w) / SR) / want))
        if len(w) and (best is None or off < best[0]): best = (off, w)
        if len(w) and off < .65: break
    if best is None: raise RuntimeError('소리 생성 실패')
    return level(best[1])


def level(w, to=.13):
    import numpy as np
    on = w[np.abs(w) > .01]; return w * min(to / np.sqrt((on ** 2).mean()), .95 / np.abs(w).max()) if len(on) else w


def join(ws, gap):
    import numpy as np
    return np.concatenate([x for w in ws for x in (w, np.zeros(int(gap * SR), np.float32))][:-1])


BANDS = ((220, 'low'), (4500, 'high'))


def tone(w, gains):
    """The two tone knobs. Same sums as the browser's own filters, so the saved file sounds like what was heard."""
    import numpy as np
    from scipy.signal import sosfilt
    sos = []
    for (f, kind), g in zip(BANDS, gains):
        g = max(-12., min(12., float(g)))
        if abs(g) < .05: continue
        A = 10 ** (g / 40); c = np.cos(2 * np.pi * f / SR); s = np.sin(2 * np.pi * f / SR)
        k = 1 if kind == 'low' else -1; q = s * np.sqrt(2 * A); b = (A * (A + 1 - k * (A - 1) * c + q), k * 2 * A * (A - 1 - k * (A + 1) * c), A * (A + 1 - k * (A - 1) * c - q)); a = (A + 1 + k * (A - 1) * c + q, -k * 2 * (A - 1 + k * (A + 1) * c), A + 1 + k * (A - 1) * c - q)
        sos.append([x / a[0] for x in (*b, *a)])
    return w if not sos else (lambda y: y * min(1, .97 / max(1e-6, np.abs(y).max())))(sosfilt(np.array(sos), w).astype(np.float32))


def need(way):
    if not now or not talker: raise ValueError('선택한 목소리 없음')
    return way if way in now['ways'] else next(iter(now['ways']))


def say(q):
    import soundfile as sf
    T = [t for p in str(q['text'])[:6000].split('\n') for t in books.pieces(clean(p))]
    if not T: raise ValueError('읽을 글 없음')
    with lock: w = join([speak(t, need(q['way'])) for t in T], .32)
    id = uuid.uuid4().hex; sf.write(TMP / f'{id}.flac', w, SR); return {'id': id, 'secs': round(len(w) / SR, 2)}


def take(id, speed=1.0):
    """A made piece as a file, quicker or slower without changing the pitch."""
    if not re.fullmatch(r'[0-9a-f]{32}', id): raise ValueError('id')
    f = next((f for f in (TMP / f'{id}.flac', TMP / f'{id}.wav') if f.exists()), None)
    if not f: raise ValueError('만든 소리 없음')
    if abs(speed - 1) < .01: return f
    speed = min(1.6, max(.6, speed)); g = TMP / f'{id}_{speed:.2f}.wav'
    if not g.exists(): subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(f), '-af', f'rubberband=tempo={speed:.2f}:pitchq=quality:formant=preserved', str(g)], check=True, creationflags=QUIET)
    return g


neat = lambda s, n=24: re.sub(r'[^가-힣A-Za-z0-9 ]', '', s)[:n].strip()


def save(q):
    """One sound file, or a folder with one for each part. Written bit by bit, so a whole book fits too; from ten minutes on it is an MP3."""
    import soundfile as sf
    parts = [p for p in q['parts'] if p['rows']]; name = f"{time.strftime('%m월%d일 %H시%M분%S초')} {neat(q['name'], 18)}".strip(); d = OUT / name if q.get('each') else OUT; d.mkdir(parents=True, exist_ok=True)
    kind = 'mp3' if sum(sf.info(take(i)).duration + g for p in parts for i, g in p['rows']) > 600 else 'wav'; f = d
    for n, p in enumerate(parts, 1): f = d / ((f"{n:0{max(2, len(str(len(parts))))}d} {neat(p['name'], 18)}".strip() if q.get('each') else name) + '.' + kind); write(f, p['rows'], min(1.6, max(.6, float(q['speed']))), q['eq'])
    return {'path': str(d if q.get('each') else f)}


def write(f, rows, speed, gains):
    import numpy as np, soundfile as sf
    with subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', *([] if abs(speed - 1) < .01 else ['-af', f'rubberband=tempo={speed:.2f}:pitchq=quality:formant=preserved']), *(['-b:a', '160k'] if f.suffix == '.mp3' else []), str(f)], stdin=subprocess.PIPE, creationflags=QUIET) as ff:
        for n, (id, rest) in enumerate(rows, 1): ff.stdin.write(tone(sf.read(take(id), dtype='float32')[0], gains).tobytes() + (np.zeros(int(min(3, float(rest)) * speed * SR), np.float32).tobytes() if n < len(rows) else b''))
    if ff.returncode: raise RuntimeError('소리 파일 저장 실패')


def places(): return {'sounds': str(OUT), 'home': str(ROOT)}


def show(q):
    if q.get('place') in places(): p = Path(places()[q['place']]); p.mkdir(exist_ok=True); subprocess.Popen(f'explorer "{p}"'); return {}
    p = Path(q['path']).resolve()
    if OUT.resolve() in p.parents and p.exists(): subprocess.Popen(f'explorer "{p}"' if p.is_dir() else f'explorer /select,"{p}"')
    return {}


# ---- scripts: one small file each; the sounds they point to stay in 임시
def pads():
    have = {f.stem for f in TMP.glob('*')}; L = sorted((json.loads(f.read_text('utf-8')) for f in PADS.glob('*.json')), key=lambda p: -p['made'])
    for r in (r for p in L for r in p['rows']):
        if any(t['id'] not in have for t in r['takes']): r['takes'] = [t for t in r['takes'] if t['id'] in have]; r['at'] = len(r['takes']) - 1
    return L


def pad(q):
    id = q.get('id') or uuid.uuid4().hex[:8]
    if not re.fullmatch(ID, str(id)): raise ValueError('대본 없음')
    take = lambda t: dict(id=str(t['id'])[:32], text=str(t['text'])[:6000], way=str(t['way'])[:8], voice=str(t['voice'])[:24], secs=float(t['secs'])); p = dict(id=id, title=str(q.get('title') or '')[:40], made=float(q.get('made') or time.time()), rows=[dict(text=str(r['text'])[:6000], way=str(r['way'])[:8], at=int(r['at']), takes=[take(t) for t in r['takes']], **{k: 1 for k in ('h', 'end') if r.get(k)}) for r in q['rows']])
    with writing: put(PADS / f'{id}.json', p)
    return dict(id=id, made=p['made'])


writing = threading.Lock()


# ---- the form: a text file to paste into, opened in the computer's own editor. When it is saved the page asks whether to add it
given = {}


def form(q=None):
    new = books.FORM.replace('\n', '\r\n').encode('utf-8-sig'); FORMS.mkdir(exist_ok=True); f = next((f for f in FORMS.glob('*.txt') if f.read_bytes() == new), None)   # one that was never filled in is used again
    if not f:
        f = FORMS / time.strftime('새 대본 %m월%d일 %H시%M분%S초.txt')
        with open(f, 'xb') as o: o.write(new)
    given[f.name] = f.stat().st_mtime_ns; os.startfile(f); return {}


def saved():
    for n, t in list(given.items()):
        if (f := FORMS / n).exists() and (now_ := f.stat().st_mtime_ns) != t: given[n] = now_; return n


def filled(name):
    if name not in given: raise ValueError('대본 양식 없음')
    return books.script(name, (FORMS / name).read_bytes())


# ---- recording and learning: only live, only the owner's own voice
SCRIPT = json.loads((HERE / '녹음글.json').read_text('utf-8')); WORDS = '바다 사과 기차 나무 우산 호랑이 자전거 무지개 고구마 비행기 토마토 강아지 도서관 지하철 선풍기 바나나 눈사람 고양이 해바라기 냉장고 운동장 라디오 거북이 소나기 할머니 김치찌개 수영장 피아노 우체국 다람쥐'.split()
SAME, SAME_LINE = .55, .42  # measured: this owner .81 and up (6 s), .46 and up (one short line); twenty strangers .39 at most


def differs(a, b):
    """Share of letters that are not the same, however numbers and spaces are written."""
    a, b = (re.sub(r'[^가-힣a-z0-9]', '', numbers(s).lower()) for s in (a, b)); d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        p, d[0] = d[0], i
        for j, y in enumerate(b, 1): p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (x != y))
    return d[-1] / max(1, len(a))


def promise(): draft['words'] = random.sample(WORDS, 3); draft['since'] = time.time(); return f"나는 이 목소리의 주인이고, 이 프로그램이 내 목소리를 배우는 것에 동의합니다. 확인 낱말은 {', '.join(draft['words'])}입니다."


def new(q):
    """Start recording: a new voice, or more lines for one that exists."""
    global draft
    if state['learn']: raise ValueError('목소리 학습 중')
    if small(): import numpy as np; threading.Thread(target=lambda: talker('hear', np.zeros(16000, np.float32)), daemon=True).start()  # the listener takes a while to start: do it while the first line is being read
    if q.get('id'): i = info(q['id']); draft = dict(id=q['id'], print=i['print'], ok=True, more=True); return dict(id=q['id'], promise=None, have=[[l['way'], l['text']] for l in i['lines']])
    v = uuid.uuid4().hex[:8]; name = str(q.get('name') or '').strip()[:20] or f'목소리 {len(voices()) + 1}'; (VOICES / v / '한 줄씩').mkdir(parents=True); put(VOICES / v / '정보.json', dict(name=name, made=time.time(), draft=True, ways={}, lines=[], print=None, taught=0)); draft = dict(id=v, print=None, ok=False, more=False)
    return dict(id=v, promise=promise(), have=[])


def sound(raw):
    """A fresh recording: loud enough, not torn, cut to where the speech is. Gives it at 48000 to keep and at 16000 to judge."""
    import numpy as np
    from scipy.signal import resample_poly
    w = np.frombuffer(raw, '<f4').copy()
    if not draft: raise ValueError('녹음 다시 시작 필요')
    if len(w) < SR * .5 or not np.isfinite(w).all(): raise ValueError('녹음이 너무 짧음. 끝까지 읽은 뒤 녹음 완료 누르기')
    if np.abs(w).max() < .02: raise ValueError('소리가 너무 작음. 마이크를 더 가까이')
    if (np.abs(w) > .985).mean() > .0005: raise ValueError('소리가 너무 큼. 마이크에서 조금 떨어져 읽기')
    w = level(trim(w - w.mean()), .09).astype(np.float32); return w, resample_poly(w, 1, 3).astype(np.float32)


def consent(raw, q):
    """Read back a sentence that did not exist a moment ago: an old recording cannot do that. And the speaker must be the owner."""
    late = time.time() - draft['since'] > 120 if draft and not draft['ok'] else False; w, x = sound(raw)
    if draft['ok']: return {'ok': True}
    words, said = draft['words'], re.sub(r'\s', '', talker('hear', x)); again = lambda why: dict(ok=False, why=why, promise=promise())
    if late: return again('2분 초과. 새 글로 다시 읽기')
    if len(x) < 16000 * 3.5 or any(k not in said for k in words) or differs('나는 이 목소리의 주인이고 이 프로그램이 내 목소리를 배우는 것에 동의합니다 확인 낱말은 ' + ' '.join(words) + '입니다', said) > .3: return again('화면의 글과 다름. 새 글을 또박또박 끝까지 읽기')
    v = talker('who', x); owner = next((i['print'] for i in voices() if i['id'] != draft['id'] and i.get('print')), None); like = float(v @ owner) if owner else 1.; print('consent', round(like, 2))
    if like < SAME: return again('등록된 본인 목소리와 다름. 본인 목소리만 녹음 가능')
    draft.update(ok=True, print=[round(float(a), 5) for a in v]); i = info(draft['id']); i['print'] = draft['print']; put(folder(draft['id']) / '정보.json', i); return {'ok': True}


def line(raw, q):
    import numpy as np, soundfile as sf
    w, x = sound(raw)
    if not draft['ok']: raise ValueError('본인 확인이 먼저')
    way, text = q['way'], SCRIPT[q['way']][int(q['n'])]; like = float(talker('who', x) @ np.array(draft['print'])); said = talker('hear', x); off = differs(text, said); print('line', way, q['n'], round(like, 2), round(off, 2), said)
    if off > .2: return dict(ok=False, why='글과 다르게 들림: “' + said[:40] + '”')
    if like < SAME_LINE: return dict(ok=False, why='본인 확인한 목소리와 다름. 같은 사람이 읽기')
    d = folder(draft['id']); i = info(draft['id']); f = f'한 줄씩/{way}_{int(q["n"])}_{uuid.uuid4().hex[:4]}.wav'; (d / '한 줄씩').mkdir(exist_ok=True); sf.write(d / f, w, SR)
    for old in [l for l in i['lines'] if l['text'] == text]: i['lines'].remove(old); (d / old['audio']).unlink(missing_ok=True)
    i['lines'].append(dict(audio=f, text=text, way=way, secs=round(len(w) / SR, 2))); put(d / '정보.json', i); return dict(ok=True, secs=round(sum(l['secs'] for l in i['lines'])))


def done(q):
    """Enough recorded: one sample per tone, and the voice can be used."""
    global draft
    import soundfile as sf
    if not draft: raise ValueError('녹음 다시 시작 필요')
    d = folder(draft['id']); i = info(draft['id']); ways = {}
    for way in SCRIPT:
        if draft['more'] and way in i['ways']: ways[way] = i['ways'][way]; continue  # a tone that already has its sample keeps it
        L = []
        for l in [l for l in i['lines'] if l['way'] == way]:
            if sum(k['secs'] for k in L) < 9: L.append(l)
        if sum(l['secs'] for l in L) >= 4.5: sf.write(d / f'{way}.wav', join([sf.read(d / l['audio'], dtype='float32')[0] for l in L], .22), SR); ways[way] = ' '.join(l['text'] for l in L)
    if not ways: raise ValueError('한 말투에 두 줄 이상 녹음 필요')
    i.update(ways=ways); i.pop('draft', None); put(d / '정보.json', i); v = draft['id']; draft = None; talker and talker('forget')
    if talker: use(v)
    return {'id': v}


def quit_draft(q=None):
    global draft
    if draft and not draft['more'] and info(draft['id']).get('draft'): shutil.rmtree(folder(draft['id']))
    draft = None; talker and talker('forget'); return {}


def tidy(v):
    """The window was closed in the middle of recording: keep the voice if there is enough of it."""
    global draft
    draft = dict(id=v, more=False)
    try: done({})
    except ValueError: quit_draft()


def learn(q):
    v = q['id']; i = info(v)
    if state['learn'] or state['job']: raise ValueError('다른 작업 진행 중')
    if small(): raise ValueError('학습은 고품질 모델에서만 가능')
    if sum(l['secs'] for l in i['lines']) < 30: raise ValueError('학습에는 녹음 30초 이상 필요')
    job = state['learn'] = dict(id=v, name=i['name'], step=0, all=75, left=None, since=time.time()); state['is'] = 'learning'

    def go():
        global child
        try:
            sleep(); t = None; last = []
            child = subprocess.Popen([str(HERE / 'venv' / 'Scripts' / 'python.exe'), str(HERE / '배우기' / 'teach.py'), str(folder(v))], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8', errors='replace', env={**os.environ, 'PYTHONUTF8': '1', 'PYTHONUNBUFFERED': '1'}, creationflags=QUIET)
            for l in child.stdout:
                last = (last + [l.strip()])[-12:] if l.strip() else last; m = re.search(r'\[train\] step (\d+)', l)
                if m: n = int(m[1]); t = t or (time.time(), n); job['step'] = n; job['left'] = round((time.time() - t[0]) / (n - t[1]) * (75 - n)) if n > t[1] else None
            if child.wait() or '[taught]' not in last: print('teach', child.returncode, *last, sep='\n'); raise RuntimeError('메모리 부족. 다른 프로그램을 닫은 뒤 다시 학습' if child.returncode > 1 or 'memory' in ' '.join(last).lower() else '학습 중단')
            k = info(v); k['taught'] = int(time.time()); put(folder(v) / '정보.json', k); state['voice'] = v
        except Exception as e: job['why'] = str(e); print('learn', repr(e))
        child = None; state['is'] = 'waking'
        try: wake()
        finally: state['why'] = job.get('why') or state['why']; state['learn'] = None  # last: the page tells how it went as soon as this is gone
    threading.Thread(target=go, daemon=True).start(); return {}


def rename(q): d = folder(q['id']); i = info(q['id']); i['name'] = str(q['name']).strip()[:20] or i['name']; put(d / '정보.json', i); return {}


def recycle(p):
    class Op(ctypes.Structure): _fields_ = [('hwnd', wintypes.HWND), ('what', wintypes.UINT), ('src', wintypes.LPCWSTR), ('dst', wintypes.LPCWSTR), ('flags', wintypes.WORD), ('any', wintypes.BOOL), ('map', wintypes.LPVOID), ('title', wintypes.LPCWSTR)]
    if ctypes.windll.shell32.SHFileOperationW(ctypes.byref(Op(None, 3, str(p) + '\0', None, 0x454, False, None, None))) or p.exists(): raise RuntimeError('삭제 실패')


def remove(q):
    global now
    if state['learn']: raise ValueError('목소리 학습 중')
    if 'pad' in q:
        if re.fullmatch(ID, str(q['pad'])) and (f := PADS / f"{q['pad']}.json").exists(): recycle(f)
        return {}
    with lock:
        recycle(folder(q['id'])); left = voices()
        if state['voice'] == q['id']:
            if left: use(left[0]['id'])
            else: now = None; state['voice'] = None
    return {}


def renew(q):
    """look: is there a new version?  get: fetch and try it.  go: close the window and change over. The page asks the user before the last two."""
    global leaving
    u = state['update']
    if q['do'] == 'look' and u['is'] in ('', 'latest', 'new', 'fail'): state['update'] = {'is': 'look'}; threading.Thread(target=seek, daemon=True).start()
    if q['do'] in ('get', 'go') and (state['learn'] or draft or state['job']): raise ValueError('하던 작업이 끝난 뒤 업데이트 가능')
    if q['do'] == 'get' and u['is'] == 'new': state['update'] = {**u, 'is': 'get', 'p': 0, 'why': ''}; threading.Thread(target=fetch, daemon=True).start()
    if q['do'] == 'go' and u['is'] == 'ready': leaving = True; pane and pane.do('quit')
    return {}


def seek():
    try: n = update.look(VERSION); state['update'] = {**n, 'is': 'new'} if n else {'is': 'latest'}
    except Exception as e: print('look', repr(e)); state['update'] = {'is': 'fail'}


def fetch():
    u = state['update']
    try: update.get(u, lambda p: u.update({'p': p} if p is not None else {'is': 'test'})); u['is'] = 'ready'
    except Exception as e: print('fetch', repr(e)); u.update({'is': 'new', 'why': str(e) if isinstance(e, ValueError) else '인터넷 연결 확인 후 다시 시도'})


JOBS = {'/update': renew, '/say': say, '/save': save, '/show': show, '/use': lambda q: use(q['id']) or {}, '/new': new, '/done': done, '/quit': quit_draft, '/learn': learn, '/model': change, '/notice': notice, '/rename': rename, '/remove': remove, '/pad': pad, '/form': form, '/job': lambda q: state.update(job=bool(q['on'])) or {}, '/window': lambda q: pane.do(q['do']) if pane else {}}
RAW = {'/consent': consent, '/line': line, '/open': lambda raw, q: books.script(q['name'], raw)}


class Page(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def out(self, body, kind='application/json', code=200, keep=False):
        body = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code); self.send_header('Content-Type', kind); self.send_header('Content-Length', str(len(body))); self.send_header('Cache-Control', 'max-age=3600' if keep else 'no-store'); self.end_headers(); self.wfile.write(body)
    def mine(self): return self.headers.get('Host') in (f'127.0.0.1:{PORT}', f'localhost:{PORT}')
    def do_GET(self):
        u = urlparse(self.path); q = {k: v[0] for k, v in parse_qs(u.query).items()}; part = re.fullmatch(r'/f/([a-z0-9.]+\.(webp|js|css|ttf))', u.path)
        try:
            if not self.mine(): return self.out({}, code=403)
            if u.path == '/': return self.out((FACE / 'index.html').read_bytes(), 'text/html; charset=utf-8')
            if u.path == '/font': return self.out((HERE / '글꼴.ttf').read_bytes(), 'font/ttf', keep=True)
            if u.path == '/icon': return self.out((HERE / 'MOKSORY.ico').read_bytes(), 'image/x-icon', keep=True)
            if part and (FACE / part[1]).exists(): return self.out((FACE / part[1]).read_bytes(), {'webp': 'image/webp', 'js': 'text/javascript', 'css': 'text/css', 'ttf': 'font/ttf'}[part[2]] + ('; charset=utf-8' if part[2] in ('js', 'css') else ''), keep=part[2] in ('webp', 'ttf'))
            if u.path == '/state': return self.out({**state, 'voices': brief(), 'frame': bool(pane), 'places': places()})
            if u.path == '/script': return self.out(SCRIPT)
            if u.path == '/pads': return self.out(pads())
            if u.path == '/laws': return self.out([dict(l, text=(LAWS / l['file']).read_text('utf-8')) for l in json.loads((LAWS / '목록.json').read_text('utf-8'))])
            if u.path == '/form': return self.out(filled(q['name']))
            if u.path == '/wav': f = take(q['id'], float(q.get('speed', 1))); return self.out(f.read_bytes(), 'audio/flac' if f.suffix == '.flac' else 'audio/wav')
            if u.path == '/alive': return self.alive()
            self.out({}, code=404)
        except (ConnectionError, TimeoutError): pass
        except Exception as e: print('GET', self.path, repr(e)); self.out({'why': str(e)}, code=500)
    def do_POST(self):
        u = urlparse(self.path); q = {k: v[0] for k, v in parse_qs(u.query).items()}
        try:
            size = int(self.headers.get('Content-Length') or 0)
            if size > 300 << 20: self.close_connection = True; return self.out({'why': '파일이 너무 큼 (300MB까지)'}, code=413)
            body = self.rfile.read(size)
            if not self.mine() or urlparse(self.headers.get('Origin') or '').netloc != self.headers.get('Host') or u.path not in JOBS and u.path not in RAW: return self.out({}, code=403)
            self.out(RAW[u.path](body, q) if u.path in RAW else JOBS[u.path](json.loads(body)))
        except (ConnectionError, TimeoutError): pass
        except Exception as e: print('POST', u.path, repr(e)); self.out({'why': str(e) if isinstance(e, (ValueError, RuntimeError)) else '처리 실패. 다시 시도'}, code=500)
    def alive(self):
        """The window keeps this open; when it is gone the program stops and gives the graphics card back."""
        self.send_response(200); self.send_header('Content-Type', 'text/event-stream'); self.send_header('Connection', 'close'); self.end_headers(); seen['open'] += 1
        try:
            while True:
                with asked: go = asked.wait(1.5)  # somebody wants to close the window while work is going on: the page asks first
                n = not go and saved(); self.wfile.write(b'data: close\n\n' if go else f'data: form {n}\n\n'.encode() if n else b': \n\n'); self.wfile.flush()
        except OSError: pass
        finally: seen['open'] -= 1; seen['last'] = time.time(); state['job'] = False; self.close_connection = True


class Server(http.server.ThreadingHTTPServer): allow_reuse_address = False; daemon_threads = True  # one program at a time


U = ctypes.WinDLL('user32'); BOX = wintypes.RECT; SHAPE = 1.6  # how the window opens the first time; after that it may have any shape, and the page fills it


class Monitor(ctypes.Structure): _fields_ = [('size', wintypes.DWORD), ('all', BOX), ('work', BOX), ('flags', wintypes.DWORD)]


U.GetWindowRect.argtypes = [wintypes.HWND, ctypes.POINTER(BOX)]; U.SetWindowPos.argtypes = [wintypes.HWND, wintypes.HWND, *[ctypes.c_int] * 4, wintypes.UINT]; U.MonitorFromWindow.argtypes = [wintypes.HWND, wintypes.DWORD]; U.MonitorFromWindow.restype = wintypes.HMONITOR; U.GetMonitorInfoW.argtypes = [wintypes.HMONITOR, ctypes.POINTER(Monitor)]
U.IsIconic.argtypes = U.SetForegroundWindow.argtypes = [wintypes.HWND]; U.ShowWindow.argtypes = [wintypes.HWND, ctypes.c_int]; U.GetAsyncKeyState.restype = ctypes.c_short


def pull(box, edge, dx, dy, least=(900, 562), most=(9999, 9999)):
    """The window after one of its edges was pulled this far; the opposite side stays where it is."""
    x0, y0, x1, y1 = box
    if edge == 'move': return x0 + dx, y0 + dy, x1 + dx, y1 + dy
    w, h = (min(m, max(l, n)) for l, n, m in zip(least, (x1 - x0 + dx * (('e' in edge) - ('w' in edge)), y1 - y0 + dy * (('s' in edge) - ('n' in edge))), most))
    return (x1 - w if 'w' in edge else x0), (y1 - h if 'n' in edge else y0), (x1 if 'w' in edge else x0 + w), (y1 if 'n' in edge else y0 + h)


def inside(box, work):
    """The remembered window on the screen there is now: a smaller screen, or one that was taken away, must not hide it."""
    (x0, y0, x1, y1), (a, b, c, d) = box, work; w = min(x1 - x0, c - a); h = min(y1 - y0, d - b); x = min(max(x0, a), c - w); y = min(max(y0, b), d - h); return x, y, x + w, y + h


def label(h):
    """What the taskbar calls this window, also in its right-click menu and when it is pinned there; without this it says Python."""
    class Guid(ctypes.Structure): _fields_ = [('b', ctypes.c_char * 16)]
    class Key(ctypes.Structure): _fields_ = [('f', Guid), ('id', wintypes.DWORD)]
    class Value(ctypes.Structure): _fields_ = [('vt', ctypes.c_ushort), ('r', ctypes.c_ushort * 3), ('s', ctypes.c_wchar_p), ('more', ctypes.c_void_p)]
    guid = lambda s: Guid.from_buffer_copy(uuid.UUID(s).bytes_le); p = ctypes.c_void_p(); get = ctypes.windll.shell32.SHGetPropertyStoreForWindow; get.argtypes = [wintypes.HWND, ctypes.c_void_p, ctypes.c_void_p]; hr = get(h, ctypes.byref(guid('886d8eeb-8cf2-4446-8d02-cdba1dbdcf99')), ctypes.byref(p))
    if hr or not p: return print('label', hr)
    does = lambda n, *t: ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p, *t)(ctypes.cast(p, ctypes.POINTER(ctypes.POINTER(ctypes.c_void_p)))[0][n]); put_ = does(6, ctypes.c_void_p, ctypes.c_void_p)
    for id, s in ((2, f'"{HERE / "venv" / "Scripts" / "pythonw.exe"}" "{HERE / "app.py"}"'), (3, f'{HERE / "MOKSORY.ico"},0'), (4, 'MOKSORY'), (5, 'NaeMoksori')):  # how to start it, its picture, its name, its identity
        hr = put_(p, ctypes.byref(Key(guid('9f4c2855-9f79-4b39-a8d0-e1d42de1d5f3'), id)), ctypes.byref(Value(31, (0, 0, 0), s, None)))
        if hr: print('label', id, hr)
    does(7)(p); does(2)(p)


class Pane:
    """The program's own window. Windows' plain title bar is left out: the page draws that strip, and asks here to be moved, sized or closed."""
    def __init__(self):
        import webview
        U.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4)); ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID('NaeMoksori'); self.was = None; self.sure = False; self.web = webview
        self.w = webview.create_window('MOKSORY', URL, width=1200, height=750, frameless=True, easy_drag=False, hidden=True, background_color='#141414'); self.w.events.closing += self.closing; self.w.events.loaded += self.ready
    def run(self): self.web.start(gui='edgechromium', private_mode=False, storage_path=str(HERE / '창'), icon=str(HERE / 'MOKSORY.ico'))
    def box(self): r = BOX(); U.GetWindowRect(self.h, ctypes.byref(r)); return r.left, r.top, r.right, r.bottom
    def put(self, x0, y0, x1, y1): U.SetWindowPos(self.h, None, x0, y0, x1 - x0, y1 - y0, 0x14)
    def work(self): m = Monitor(ctypes.sizeof(Monitor)); U.GetMonitorInfoW(U.MonitorFromWindow(self.h, 2), ctypes.byref(m)); return m.work.left, m.work.top, m.work.right, m.work.bottom
    def fit(self, part=1.):  # the biggest box of the same shape that this screen has room for, in the middle
        x0, y0, x1, y1 = self.work(); w = round(min((x1 - x0) * part, (y1 - y0) * part * SHAPE)); h = round(w / SHAPE); x = (x0 + x1 - w) // 2; y = (y0 + y1 - h) // 2; return x, y, x + w, y + h
    def round(self, on): v = ctypes.c_int(2 if on else 1); ctypes.windll.dwmapi.DwmSetWindowAttribute(wintypes.HWND(self.h), 33, ctypes.byref(v), 4)
    def ready(self):
        from System import Action
        from Microsoft.Web.WebView2.Core import CoreWebView2PermissionKind as Kind, CoreWebView2PermissionState as State
        self.w.events.loaded -= self.ready; self.h = self.w.native.Handle.ToInt64()
        def allow(_, e):  # the microphone, for this program's own page and nothing else
            if e.PermissionKind == Kind.Microphone and str(e.Uri).startswith(URL): e.State = State.Allow
        def go(): self.w.native.browser.webview.CoreWebView2.PermissionRequested += allow; label(self.h)
        self.w.native.Invoke(Action(go)); self.put(*self.fit(.86)); *box, full = settings().get('window') or [False]
        if box: self.put(*box); self.put(*inside(box, self.work()))  # first onto its screen, then to fit there
        if full: self.was = self.box(); self.put(*self.work())
        self.round(not self.was); self.w.show()
    def note(self): settings(window=[*(self.was or self.box()), bool(self.was)])  # where it opens next time
    def closing(self):
        if self.sure or not (state['learn'] or draft or state['job']): return True
        with asked: asked.notify_all()
        return False
    def do(self, what):
        if what == 'min': U.ShowWindow(self.h, 6)
        if what == 'max':
            if self.was: self.put(*self.was); self.was = None
            else: self.was = self.box(); self.put(*self.work())
            self.round(not self.was); self.note()
        if what == 'front': U.IsIconic(self.h) and U.ShowWindow(self.h, 9); U.SetForegroundWindow(self.h)
        if what in ('close', 'quit'): self.sure = what == 'quit'; threading.Timer(.05, self.w.destroy).start()
        if re.fullmatch('move|[ns]?[ew]?', what) and what and not self.was: threading.Thread(target=self.grab, args=(what,), daemon=True).start()
        return {'max': bool(self.was)}
    def grab(self, edge):
        key = 2 if U.GetSystemMetrics(23) else 1; p = wintypes.POINT(); U.GetCursorPos(ctypes.byref(p)); x, y = p.x, p.y; box = self.box(); a, b, c, d = self.work(); last = None
        while U.GetAsyncKeyState(key) < 0:
            U.GetCursorPos(ctypes.byref(p)); new = pull(box, edge, p.x - x, p.y - y, most=(c - a, d - b))
            if new != last: self.put(*new); last = new
            time.sleep(.006)
        if last: self.note()


def again():
    """The program is already running: bring its window to the front."""
    U.AllowSetForegroundWindow(-1)
    try: urllib.request.urlopen(urllib.request.Request(URL + 'window', b'{"do": "front"}', {'Origin': URL[:-1]}), timeout=5).read()
    except OSError as e: print('again', repr(e))


if __name__ == '__main__':
    try: server = Server(('127.0.0.1', PORT), Page)
    except OSError: again(); sys.exit()
    [d.mkdir(exist_ok=True) for d in (TMP, PADS)]; kept = {t['id'] for p in pads() for r in p['rows'] for t in r['takes']}; [f.unlink() for f in TMP.glob('*') if f.suffix in ('.wav', '.flac') and f.stem not in kept]
    [shutil.rmtree(f, ignore_errors=True) for f in TMP.glob('teach_*')]; VOICES.mkdir(exist_ok=True); [tidy(v['id']) for v in voices(True) if v.get('draft')]
    threading.Thread(target=server.serve_forever, daemon=True).start(); threading.Thread(target=wake, daemon=True).start(); renew({'do': 'look'})
    if '--no-window' not in sys.argv:
        try: pane = Pane(); pane.run(); seen['last'] = 1
        except Exception as e: print('window', repr(e)); pane = None; webbrowser.open(URL)  # an ordinary browser tab still works
    while not (leaving or seen['last'] and (pane or not seen['open'] and time.time() - seen['last'] > 6)): time.sleep(1)
    if child: child.kill()
    if talker: talker.end()
    if leaving: server.shutdown(); server.server_close(); update.change(state['update']['version'], URL)
    os._exit(0)
