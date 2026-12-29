"""Quick self-check, no graphics card needed:  venv/Scripts/python.exe 점검.py"""
import io, re, subprocess, tempfile, zipfile
from pathlib import Path
import numpy as np, app, books

# cutting long writing: nothing lost, nothing too long
long = '첫 문장입니다. ' * 30; p = books.pieces(long); assert len(p) > 1 and all(len(x) <= 110 for x in p) and ''.join(p).replace(' ', '') == long.replace(' ', '')
run_on = '쉼표 없이 ' * 40; assert books.pieces('짧은 글.') == ['짧은 글.'] and ''.join(books.pieces(run_on)).replace(' ', '') == run_on.replace(' ', '') and not books.pieces(' … ')
# printed pages -> paragraphs
page = ['할아버지의 라디오는 늘 부엌 선반 위에 있었다. 네모난 나무 상', '자에 동그란 단추가 두 개 달려 있었고, 소리를 키우면 천으로 덮', '인 앞면이 살짝 떨렸다.', '나무 상자가 좋았다.']; assert books.join_lines(page) == [page[0] + page[1] + page[2], page[3]], books.join_lines(page)
b = io.BytesIO(); z = zipfile.ZipFile(b, 'w'); z.writestr('word/document.xml', '<w:document xmlns:w="x"><w:p><w:r><w:t>첫 문단</w:t></w:r><w:r><w:t>이에요.</w:t></w:r></w:p><w:p><w:r><w:t>둘째 문단이에요.</w:t></w:r></w:p></w:document>'); z.close()
assert books.paragraphs('가.docx', b.getvalue()) == ['첫 문단이에요.', '둘째 문단이에요.'] and books.paragraphs('가.TXT', '옛날 글자로 적은 글이에요.'.encode('cp949')) == ['옛날 글자로 적은 글이에요.']
for name, data in (('a.doc', b'x'), ('a.wav', b'RIFF'), ('a.mp3', b'ID3'), ('a.pdf', b'%PDF-1.4 no'), ('a.txt', b' ')):
    try: books.paragraphs(name, data); raise SystemExit('opened ' + name)
    except ValueError: pass
# a file -> a script: the form, its title, manners, chapter heads and the ends of paragraphs
def same(s, n='.txt'): j = books.script(n, s.encode()); return j['title'], [(r['way'], r.get('h'), r['text']) for r in j['rows']]
ex = books.ORDER.split('[보기]\n')[1].split('\n\n')[0]; good = same(ex); assert good[0] == '봄맞이 찻잔 소개' and [r[0] for r in good[1]] == ['이야기하듯', '신나게', '놀란듯', '화내듯', '진지하게', '따뜻하게'] and good[1][0][2] == '아침마다 쓰는 찻잔, 언제 바꾸셨습니까?', good      # what the AI is shown is read as it is meant
cells = [re.match(r'(\d+)\. \[(.+?)\] (.+)', x).groups() for x in ex.split('\n')[1:]]; table = lambda a, b: '제목: 봄맞이 찻잔 소개\n' + '\n'.join(a + b.join(c) + a for c in [('번호', '말투', '문장'), *[('---',) * 3] * bool(a), *cells])
for s in (f'네, 대본입니다.\n\n```text\n{ex}\n```\n\n더 고칠 곳이 있을까요?', ex.replace('\n', '\r\n\r\n'), ex.replace('[', '**[').replace(']', ']**').replace('제목:', '**제목:**'), ex.replace('. [', ') (').replace(']', ')'), ex.replace('[', '[말투: ').replace(']', ' / 호흡: 0.5초]'), ex.replace(']', ', 아주 길게]'), '\n'.join(x.split('. ', 1)[-1] for x in ex.split('\n')), table('|', '|') + '\n\n어떠십니까?', table('', '\t')): assert same(s) == good, (s, same(s))      # and so is every other dress it may come in
assert [r[2] for r in same('(진지한 표정으로) 말했다.\n[보통 사람들] 이야기.\n1. 물을 끓인다.\n2. 컵에 붓는다.\n가격 | 이름')[1]] == ['(진지한 표정으로) 말했다.', '[보통 사람들] 이야기.', '1. 물을 끓인다.', '2. 컵에 붓는다.', '가격 | 이름']      # ordinary texts keep every word
assert set(re.findall(r'^(\S+): ', books.ORDER.split('[말투]\n')[1].split('[모양]')[0], re.M)) == set(re.findall(r'\[(.+?)\]', ex)) and [w for w in re.findall(r'\[(.+?)\]', ex) if books.manner(w) != w] == ['보통'] and [same(f'[{w}] 네.')[1][0][::2] for w in ('놀란 듯', '화난 듯이', '담백', '대화하듯', '보통', '신나게, 보통')] == [(w, '네.') for w in ('놀란듯', '화내듯', '담백하게', '이야기하듯', '이야기하듯', '신나게')] and same('| 빠르기 | 말투 | 문장 |\n|---|---|---|\n| 보통 | 진지하게 | 하나입니다. |\n| 보통 | 보통 | 둘입니다. |')[1][0][0] == '진지하게' and books.ORDER.endswith(': ') and set(app.TOLD) < set(books.MANNERS.values())
OLD = '제목:\n말투: 담백\n\n==================== 본문 (이 줄 아래에 붙여넣기) ====================\n\n'; new = lambda s, n='새 대본 12월29일 17시20분10초.txt': books.script(n, s.encode()); text = '# 1장 시작\n**굵은** 첫 줄이다.\n[흥분] 해냈다!\n[온화]\n이제 쉬자.\n제2장 끝\n' + '긴 문단이다. ' * 30
j = new(OLD + text); assert j['title'] == '' and [r['way'] for r in j['rows'][:5]] == ['담백하게', '담백하게', '신나게', '따뜻하게', '따뜻하게'] and [r['text'] for r in j['rows'][:5]] == ['1장 시작', '굵은 첫 줄이다.', '해냈다!', '이제 쉬자.', '제2장 끝'], j
assert [i for i, r in enumerate(j['rows']) if r.get('h')] == [0, 4] and [i for i, r in enumerate(j['rows']) if r.get('end')] == [0, 4, len(j['rows']) - 1] and new(OLD + OLD.replace('제목:', '제목: 새 책') + text) == {'title': '새 책', 'rows': j['rows']} and new(text, '소설.txt')['title'] == '소설'
for bad in (OLD, ' \n '):
    try: new(bad); raise SystemExit('nothing to read, yet opened')
    except ValueError: pass
# trimming, joining, retrying a take that ran away
hum = np.sin(np.arange(48000) / 20).astype(np.float32) * .3; w = app.trim(np.concatenate([np.zeros(48000, np.float32), hum, np.zeros(96000, np.float32)])); assert .95 < len(w) / 48000 < 1.3, len(w)
assert len(app.trim(np.zeros(48000, np.float32))) == 0 and len(app.join([hum, hum], .5)) == 120000
class Bad:
    n = 0
    def __call__(self, name, *a): Bad.n += 1; return np.tile(hum, 20) if Bad.n == 1 else hum
app.talker = Bad(); app.now = dict(id='0' * 8, ways={'담백하게': '글'}); w = app.speak('안녕하세요.', '담백하게'); assert Bad.n == 2 and len(w) / 48000 < 1.3 and abs(w).max() <= .951
# the light model: never without the notice unless the user agreed; when the graphics card fails the processor takes over
class Lit(app.Light):
    def start(self): self.log = [*getattr(self, 'log', []), self.kind]
    def ask(self, path, q=None, wait=0):
        self.q = q; assert (app.TMP / (q['voice'] + '.wav')).exists()
        if self.kind == 'vulkan' and len(self.log) < 2: raise ConnectionResetError
        b = io.BytesIO(); app_sf.write(b, np.tile(hum, 5), 48000, format='WAV'); return 200, b.getvalue()
import soundfile as app_sf
with tempfile.TemporaryDirectory() as t:
    app.TMP = Path(t); (Path(t) / 'a.flac').write_bytes(b'x'); L = Lit(); L('load'); assert len(L('sing', '글', Path(t) / 'a.flac', '글')) == 240000 and L.log == ['vulkan', 'cpu'] and not list(Path(t).glob('*.wav')); assert 'spoken_disclaimer' not in L.q and L.q['consent_attestation']
    app.state['notice'] = False; L('sing', '글', Path(t) / 'a.flac', '글'); assert L.q['spoken_disclaimer'] is False and L.q['marking_attestation']; assert app.kin() == ''; app.state['model'] = '가벼움'; assert app.kin() == '-가벼움'; app.state['notice'] = True; assert app.kin() == '-가벼움-안내말'
    app.SET = Path(t) / 's.json'; app.settings(model='가벼움'); assert app.choose() == '가벼움'; app.state.update({'model': None, 'is': 'waking'})
    for q in ({'model': '고품질'}, {'model': 'x'}):
        try: app.change(q); raise SystemExit('changed while busy')
        except ValueError: pass
# pace and pitch: each changes only what it is called
top = lambda x: np.abs(np.fft.rfft(x * np.hanning(len(x)))).argmax() * 48000 / len(x); a440 = np.sin(2 * np.pi * 440 * np.arange(96000) / 48000).astype(np.float32) * .1
for v, p in ((1, 4), (1, -4), (.7, 0), (1.3, 2)): x = app.bend(a440, v, p); assert abs(len(x) / (96000 / v) - 1) < .01 and abs(np.log2(top(x) / 440) * 12 - p) < .3, (v, p, len(x), top(x))
assert app.bend(hum, 1, 0) is hum
# numbers and marks, as a person says them
for a, b in {'12,500원': '만 이천오백원', '오후 3시 30분': '오후 세 시 삼십분', '2026년 12월 29일': '이천이십육년 십이월 이십구일', '1997년': '천구백구십칠년', '20개': '스무 개', '29번': '스물아홉 번', '3개월': '삼개월', '24시간': '이십사시간', '3시간': '세 시간', '12시': '열두 시', '100명': '백명', '3.5배': '삼 점 오배', '50%': '오십 퍼센트',
             '010-1234-5678': '공일공 일이삼사 오육칠팔', '1억 2000만 원': '일억 이천만 원', '15000': '만 오천', '110000': '십일만', '0점': '영점', '숫자 없음': '숫자 없음'}.items(): assert app.numbers(a) == b, (a, app.numbers(a), b)
assert app.clean('그는 말했다.[12] “가자!”').split() == ['그는', '말했다.', '가자!'] and 'http' not in app.clean('여기 https://a.b/c 보세요')
for a, b in {'5km': '오 킬로미터', '시속 60km/h': '시속 육십 킬로미터', '60km/h': '시속 육십 킬로미터', '-5℃': '영하 오 도', '-3.5%': '마이너스 삼 점 오 퍼센트', '$3만': '삼만 달러', '1.5L': '일 점 오 리터', '6월 10일': '유월 십일', '10월': '시월', '16월': '십육월', '6개월': '육개월', '2번 출구': '이번 출구', '2번 말했다': '두 번 말했다', '1/3': '삼분의 일', '2026/12/29': '이천이십육, 십이, 이십구', '3:30': '세 시 삼십분', '3:1': '삼 대 일',
             '2~3명': '두세 명', '3~5개': '세 개에서 다섯 개', '3~5%': '삼에서 오 퍼센트', '10~20명': '열 명에서 스무 명', '105명': '백다섯 명', '3·1절': '삼일절', '3·4분기': '삼사분기', '6·25 전쟁': '육이오 전쟁', '12·12': '십이십이', '9·11': '구일일', '차 3대': '차 세 대', '30대 직장인': '삼십대 직장인', '3대 요소': '삼대 요소', '2배': '두 배', '택배 2개': '택배 두 개', '자유(自由)를': '자유를', 'Ⅱ. 연구': '이. 연구', '5G': '파이브지', '5g': '오 그램', '24시간': '이십사시간', '사과 - 배': '사과, 배'}.items(): assert app.clean(a) == b, (a, app.clean(a), b)
# who may record: right words, right voice, in time
assert app.differs('버튼을 누르면', '버튼을 누르면.') == 0 and app.differs('재료는 두 개입니다', '재료는 2개입니다') == 0 and app.differs('버튼을 누르면', '전혀 다른 말') > .5
with tempfile.TemporaryDirectory() as t:
    app.VOICES = Path(t); me, other = np.eye(192)[:2]; (app.VOICES / ('a' * 8)).mkdir(); app.put(app.VOICES / ('a' * 8) / '정보.json', dict(name='주인', made=1, ways={'담백하게': '글'}, lines=[], print=list(me), taught=0)); loud = (np.tile(hum, 5)).astype('<f4').tobytes()
    def attempt(voice, words=None, late=0): app.new({'name': '새 목소리'}); app.talker = lambda name, *x: voice if name == 'who' else None if name == 'forget' else '나는 이 목소리의 주인이고 이 프로그램이 내 목소리를 배우는 것에 동의합니다 확인 낱말은 ' + ' '.join(words or app.draft['words']) + '입니다'; app.draft['since'] -= late; return app.consent(loud, {})
    assert attempt(me)['ok']; app.quit_draft(); assert '본인' in attempt(other)['why']; app.quit_draft(); assert not attempt(me, ['없는', '낱말', '셋'])['ok']; app.quit_draft(); assert '초과' in attempt(me, late=300)['why']
    try: app.line(loud, {'way': '담백하게', 'n': '0'}); raise SystemExit('recorded without the check')
    except ValueError: pass
    app.quit_draft(); assert [v['name'] for v in app.voices(True)] == ['주인']
for bad in ('../x', 'a' * 31, 'A' * 32, '../../ab.cd', 'aaaaaaaa.bbbbbbbb.담백하게.1'):
    try: app.take(bad); raise SystemExit('took ' + bad)
    except ValueError: pass
# scripts come back as they were saved, and nothing outside their folder can be named
with tempfile.TemporaryDirectory() as t:
    app.PADS = app.TMP = Path(t); app.OUT = Path(t) / '소리'; app_sf.write(Path(t) / f"{'f' * 32}.flac", hum, 48000); row = dict(text='한 줄', way='담백하게', at=0, takes=[dict(id='f' * 32, text='한 줄', way='담백하게', voice='a' * 8, secs=1.5)]); gone = dict(row, takes=[dict(row['takes'][0], id='e' * 32), row['takes'][0]], at=1, h=1); j = app.pad(dict(title='제목', rows=[row])); app.pad(dict(j, title='새 제목', rows=[row, gone])); k, = app.pads(); assert k['title'] == '새 제목' and k['rows'][0] == row and k['rows'][1] == dict(row, h=1) and k['made'] == j['made']; app.pad(dict(j, rows=[dict(row, pitch=-4, pace=.85), dict(row, pitch=50, pace=9), row])); assert [[r.get(k) for k in ('pitch', 'pace')] for r in app.pads()[0]['rows']] == [[-4, .85], [6, 1.6], [None] * 2]      # a sound that is no longer there is forgotten; what was chosen for a line is kept
    one = ['f' * 32, .5, 1, 0]; size_ = lambda f: float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(f)], capture_output=True, text=True).stdout)
    f = app.save(dict(parts=[dict(name='', rows=[one, one])], name='가', each=False))['path']; assert f.endswith('.wav') and abs(size_(f) - 2.5) < .02; f = app.save(dict(parts=[dict(name='', rows=[[one[0], 3.0, 1, 0]] * 158 + [[one[0], 3, 1.3, 2], [one[0], 3, .7, 0]])], name='긴 것', each=False))['path']; assert f.endswith('.mp3') and abs(size_(f) - (158 + 1 / 1.3 + 1 / .7 + 159 * 3)) < 2, size_(f)      # every line at its own pace and pitch
    d = Path(app.save(dict(parts=[dict(name='1장', rows=[one]), dict(name='2장?', rows=[one])], name='나', each=True))['path']); assert sorted(x.name for x in d.iterdir()) == ['01 1장.wav', '02 2장.wav']
    for bad in ('../x', 'zz', 'A' * 8):
        try: app.pad(dict(id=bad, rows=[])); raise SystemExit('saved ' + bad)
        except ValueError: pass
# the window opens in its shape; pulling an edge moves that edge only
box = (100, 100, 1700, 1100)
for work in ((0, 0, 2560, 1392), (0, 0, 1080, 1880)): n = app.Pane.fit(type('P', (), {'work': lambda _: work})()); assert abs((n[2] - n[0]) / (n[3] - n[1]) - 1.6) < .01 and n[0] >= 0 and n[1] >= 0 and n[2] <= work[2] and n[3] <= work[3], n  # full size keeps the shape
for edge, new in (('e', (100, 100, 1740, 1100)), ('w', (140, 100, 1700, 1100)), ('n', (100, 130, 1700, 1100)), ('s', (100, 100, 1700, 1130)), ('nw', (140, 130, 1700, 1100)), ('se', (100, 100, 1740, 1130))): assert app.pull(box, edge, 40, 30) == new, (edge, app.pull(box, edge, 40, 30))
assert app.pull(box, 'move', 7, -3) == (107, 97, 1707, 1097) and app.pull(box, 'nw', 9999, 9999) == (800, 538, 1700, 1100) and app.pull(box, 'se', 9999, 9999, most=(2560, 1392)) == (100, 100, 2660, 1492)  # never too small to use, never bigger than the screen
# it opens where it was closed, on whatever screen there is
work = (0, 0, 2560, 1392); assert app.inside(box, work) == box and app.inside((2600, -200, 3700, 1600), work) == (1460, 0, 2560, 1392) and app.inside((-50, 900, 1150, 1700), work) == (0, 592, 1200, 1392)
# a new version: numbers are compared as numbers; only the program's own files get in; a change that fails half-way is undone
import update
assert update.number('3.10') > update.number('3.9') > update.number('3.4') and update.number('v3') == update.number('3.x') == ()
with tempfile.TemporaryDirectory() as t:
    t = Path(t); f = update.pack(t / '꾸러미'); assert f.name == f'MOKSORY-{app.VERSION}.zip'; update.unpack(f, t / '풀기'); assert {x.name for x in (t / '풀기').iterdir()} == set(update.PARTS); was = update.HERE, update.NEW, update.OLD; update.HERE, update.NEW, update.OLD = t, t / '새 버전', t / '지난 버전'
    def pack(names, text='새것'):
        b = io.BytesIO(); z = zipfile.ZipFile(b, 'w'); [z.writestr(n, text) for n in names]; z.close(); update.NEW.mkdir(exist_ok=True); b.seek(0); return b
    good = [p if '.' in p else p + '/가.txt' for p in update.PARTS]
    for bad in ('../app.py', '목소리/a.wav', '설정.json', 'C:/a.py', '/app.py', '화면/../../a', '화면\\..\\a'):
        try: update.unpack(pack(good + [bad]), update.NEW); raise SystemExit('let in ' + bad)
        except ValueError: pass
    try: update.unpack(pack(good[1:]), t / '빈'); raise SystemExit('a part was missing')
    except ValueError: pass
    for p in good: (t / p).parent.mkdir(exist_ok=True); (t / p).write_text('옛것', 'utf-8')
    (t / '설정.json').write_text('내 것', 'utf-8'); read = lambda: {(t / p).read_text('utf-8') for p in good}; update.unpack(pack(good), update.NEW); update.swap(); assert read() == {'새것'}; update.back(); assert read() == {'옛것'}
    update.unpack(pack(good), update.NEW); (update.NEW / 'app.py').unlink()
    try: update.swap(); raise SystemExit('swapped without a part')
    except FileNotFoundError: assert read() == {'옛것'}
    assert (t / '설정.json').read_text('utf-8') == '내 것'; update.HERE, update.NEW, update.OLD = was
# every licence that is listed is there; the program never chats, only its question window asks
import json
for l in json.loads((app.LAWS / '목록.json').read_text('utf-8')): assert (app.LAWS / l['file']).stat().st_size > 99, l
for f in ('app.py', 'books.py', 'update.py', '녹음글.json', '화면/page.js', '화면/index.html'): bad = re.findall(r'[가-힣]+(?:요|죠)(?=[\s.,!?\'"”)<·]|$)', (app.HERE / f).read_text('utf-8')); bad = [b for b in bad if not b.endswith('드릴까요') and b not in ('필요', '소요', '중요', '주요', '요')]; assert not bad, (f, bad)
print('이상 없음')
