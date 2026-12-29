"""PDF, Word, 한글, e-book or plain text -> a script: clean lines that can be read aloud. Only free parts: pypdfium2, olefile and Python itself."""
import html, io, re, struct, zipfile, zlib
from collections import Counter
from html.parser import HTMLParser
from xml.etree import ElementTree as ET

KINDS = '.pdf .docx .hwp .hwpx .epub .pptx .txt .md'.split()
tail = lambda t: t.rsplit('}', 1)[-1]


ALONE = set('그이저것수등더또안못잘큰한두세네몇새첫온및때곳말일집물밤낮속위앞뒤옆밖중후전내제왜꼭좀다늘참딱막곧갓줄번개명년월시분초원점권장쪽채듯뿐만나너눈손발몸힘꿈길문방밥책차비해달별산강땅불빛색맛된할될본간든볼갈올난건게걸땐')


def cut_word(a, b, seen):
    """Printed pages break words at the end of a line without a sign. ponytail: guesses from the words elsewhere in the same text; a word list would catch the rest."""
    a, b = re.search(r'(?:^|[^가-힣])([가-힣]+)$', a), re.match(r'[가-힣]+', b)
    if not a or not b: return False
    a, b = a[1], b[0]; core = re.sub(r'(?<=.)(은|는|이|가|을|를|에|의|도|만|로|과|와|으로|에서|이면|까지|부터)$', '', b)
    return len(a) == 1 and a not in ALONE or a + core in seen and (len(a) == 1 or a not in seen or core not in seen)


def join_lines(lines, width=None):
    """Lines as printed on a page -> paragraphs. A short line that ends a sentence ends the paragraph."""
    lines = [re.sub(r'[ \t\u00a0\u3000]+', ' ', x).strip() for x in lines]; w = width or sorted(len(x) for x in lines if x)[int(len([x for x in lines if x]) * .8)] if any(lines) else 0; out = ['']; seen = {t[:n] for x in lines for t in re.findall(r'[가-힣]+', x) for n in range(2, 9) if len(t) >= n}
    for i, x in enumerate(lines):
        if not x:
            if out[-1]: out.append('')
            continue
        glue = '' if not out[-1] or cut_word(out[-1], x, seen) or re.match(r'(은|는|을|를|의|에|에서|에게|으로|로|와|과|도|만|다|요|며|고|면|지|서|습니다|니다|했다|였다|이다)(?=[\s.,!?"”’]|$)', x) else ' '
        out[-1] = out[-1][:-1] + x if re.search(r'[A-Za-z]-$', out[-1]) else out[-1] + glue + x
        if len(x) < w * .85 and (re.search(r'[.!?…。"”’)]$', x) or len(x) < w * .45 or i + 1 < len(lines) and re.match(r'(제\s?\d+\s?[장절]|\d+[.)]\s|[■●○▶※•-]\s)', lines[i + 1])): out.append('')
    return [p for p in out if p]


def pdf(data):
    import pypdfium2 as P
    doc = P.PdfDocument(data); pages = []
    for i in range(len(doc)):
        t = doc[i].get_textpage(); pages.append([x.replace('\ufffe', '').replace('\x02', '') for x in t.get_text_range().replace('\r\n', '\n').replace('\r', '\n').split('\n')]); t.close()
    same = lambda x: re.sub(r'\d+', '#', x).strip(); edge = Counter(e for p in pages for e in {same(x) for x in [q for q in p if q.strip()][:2] + [q for q in p if q.strip()][-2:]}); often = {e for e, n in edge.items() if n >= max(3, len(pages) * .3)}  # running titles
    lines = []
    for p in pages:
        full = [q for q in p if q.strip()]; ends = {id(x) for x in full[:2] + full[-2:]}
        lines += [x for x in p if not (id(x) in ends and (same(x) in often or re.fullmatch(r'\W*\d{1,4}\W*(/\W*\d{1,4}\W*)?', x.strip())))]
    return join_lines(lines)


def xml_paragraphs(data, p='p', t='t'):
    out = []
    for e in ET.fromstring(data).iter():
        if tail(e.tag) == p: out.append(''.join((x.text or '') if tail(x.tag) == t else '\n' if tail(x.tag) in ('br', 'lineBreak') else ' ' if tail(x.tag) == 'tab' else '' for x in e.iter()))
    return [q for x in out for q in x.split('\n')]


def zipped(data, pattern):
    z = zipfile.ZipFile(io.BytesIO(data)); num = lambda n: [int(x) for x in re.findall(r'\d+', n)]
    return [q for n in sorted((n for n in z.namelist() if re.fullmatch(pattern, n)), key=num) for q in xml_paragraphs(z.read(n))]


def hwp(data):
    import olefile
    o = olefile.OleFileIO(io.BytesIO(data)); flag = struct.unpack('<I', o.openstream('FileHeader').read()[36:40])[0]; out = []
    if flag & 2: raise ValueError('비밀번호가 걸린 한글 파일')
    for name in sorted((d for d in o.listdir() if d[0] == 'BodyText'), key=lambda d: int(re.sub(r'\D', '', d[1]) or 0)):
        b = o.openstream(name).read(); b = zlib.decompress(b, -15) if flag & 1 else b; i = 0
        while i + 4 <= len(b):
            h = struct.unpack_from('<I', b, i)[0]; i += 4; tag, size = h & 0x3ff, h >> 20
            if size == 0xfff: size = struct.unpack_from('<I', b, i)[0]; i += 4
            if tag == 67:  # the words of one paragraph; codes under 32 are layout marks, most of them 8 letters long
                u = struct.unpack_from(f'<{size // 2}H', b, i); k = 0; s = []
                while k < len(u):
                    if u[k] > 31: s.append(u[k]); k += 1
                    elif u[k] in (0, 10, 13, 24, 25, 26, 27, 28, 29, 30, 31): s.append(32); k += 1
                    else: s += [32] if u[k] == 9 else []; k += 8
                out.append(struct.pack(f'<{len(s)}H', *s).decode('utf-16-le', 'ignore'))
            i += size
    return out


class Html(HTMLParser):
    BLOCK = {'p', 'div', 'br', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'tr', 'blockquote', 'section'}
    def __init__(self): super().__init__(); self.out = ['']; self.skip = 0
    def handle_starttag(self, t, a): self.skip += t in ('style', 'script', 'head'); self.out += [''] if t in self.BLOCK else []
    def handle_endtag(self, t): self.skip -= t in ('style', 'script', 'head'); self.out += [''] if t in self.BLOCK else []
    def handle_data(self, d): self.out[-1] += '' if self.skip > 0 else re.sub(r'\s+', ' ', d)


def epub(data):
    z = zipfile.ZipFile(io.BytesIO(data)); opf = next(e.attrib['full-path'] for e in ET.fromstring(z.read('META-INF/container.xml')).iter() if tail(e.tag) == 'rootfile'); root = ET.fromstring(z.read(opf)); base = opf.rsplit('/', 1)[0] + '/' if '/' in opf else ''
    from urllib.parse import unquote
    item = {e.attrib['id']: unquote(e.attrib['href']) for e in root.iter() if tail(e.tag) == 'item'}; out = []
    for e in root.iter():
        if tail(e.tag) == 'itemref' and e.attrib['idref'] in item: h = Html(); h.feed(z.read(base + item[e.attrib['idref']]).decode('utf-8', 'ignore')); out += h.out
    return out


def decode(data):
    for enc in ('utf-8-sig', 'utf-16' if data[:2] in (b'\xff\xfe', b'\xfe\xff') else 'cp949', 'cp949'):
        try: return data.decode(enc)
        except UnicodeError: pass
    return data.decode('utf-8', 'replace')


MANNERS = {'신나': '신나게', '진지': '진지하게', '따뜻': '따뜻하게', '대화': '이야기하듯', '화내': '화내듯', '화난': '화내듯', '놀란': '놀란듯', '담백': '담백하게', '흥분': '신나게', '온화': '따뜻하게', '보통': '이야기하듯'}; MOST = 20000      # what may be written -> the name it is kept under
ORDER = """소리 내어 읽을 대본이 필요합니다.
대본은 제 목소리로 읽어 주는 프로그램에 그대로 붙여넣습니다. 소리는 그 프로그램이 만드니, 읽을 글만 써 주십시오.

[쓰기 전에]
- 맨 아래에 적은 부탁대로 씁니다. 비어 있으면 지금까지 나눈 대화에서 찾습니다.
- 함께 만들던 영상이나 글이 있으면 그 내용, 장면 순서, 길이에 맞춥니다.
- 무엇을, 누구에게, 몇 분 동안 말하는지 알 수 없으면 한 번에 모아서 묻고, 답을 들은 뒤에 씁니다.
- 이미 쓴 글을 받으면 뜻은 그대로 두고 아래 모양으로 바꿉니다.

[듣기 좋게]
- 눈으로 읽는 글이 아니라, 귀로 듣는 말로 씁니다.
- 첫 문장에서 관심을 끌고, 마지막은 짧게 맺습니다.
- 한 문장에는 한 가지만, 40자 안팎으로 씁니다. 숨 쉴 곳에는 쉼표를 찍습니다.
- 숫자, 영어, 기호는 읽는 소리대로 한글로 씁니다. (3개 → 세 개, AI → 에이아이, 50% → 오십 퍼센트)
- 1분은 띄어쓰기를 빼고 약 300자입니다.

[말투]
문장마다 하나를 고릅니다. 바탕은 보통이고, 느낌이 바뀌는 곳에서만 다른 말투를 씁니다.
보통: 편하게 이야기하듯
신나게: 기쁜 소식, 들뜬 마음
진지하게: 중요한 말, 조심할 점
따뜻하게: 인사, 고마움, 위로
화내듯: 화가 나서 따지는 말
놀란듯: 깜짝 놀라서 하는 말

[모양]
제목: 대본 제목
번호. [말투] 문장

[보기]
제목: 봄맞이 찻잔 소개
1. [보통] 아침마다 쓰는 찻잔, 언제 바꾸셨습니까?
2. [신나게] 오늘은, 새로 나온 봄꽃 찻잔을 소개합니다!
3. [놀란듯] 이렇게 예쁜 잔이, 단돈 만 원이라니!
4. [화내듯] 왜 이제야 알려 줬어!
5. [진지하게] 다만, 뜨거운 물을 부을 때는 조심해야 합니다.
6. [따뜻하게] 오늘도 따뜻한 하루 보내시기 바랍니다.

[지킬 것]
- 번호 하나에 한 문장만 씁니다.
- 말투는 위에 있는 여섯 가지만, 적힌 그대로 씁니다.
- 장이 나뉘면 번호 없이 "# 장 제목" 줄을 넣습니다.
- 적힌 글자는 모두 소리로 나옵니다. 장면 설명, 배경 음악, 그림 글자, 굵은 글씨는 넣지 않습니다.
- 대본은 한 번에 복사할 수 있게 코드 블록 하나에 담습니다.
- 고칠 때도 고친 곳만이 아니라, 대본 전체를 다시 씁니다.

부탁할 내용: """
RESTS = '아주 길게|길게|보통|짧게'; KNOWN = '|'.join([*MANNERS.values(), *(k + r'(?:하게|하듯이?|\s?듯이?)?' for k in MANNERS), RESTS]); SECS = r'\d+(?:\.\d+)?\s*초'; LABEL = '말투|감정|느낌|호흡|쉼'
TAG = re.compile(r'(\(?\d{1,5}\s*[.):번]*\s*)?[\[(【]([^\[\]()【】]{1,40})[\])】]\s*[:：]?\s*')


def manner(t, other=''): return next((w for k, w in MANNERS.items() if k in t or w in t), other)


def mark(t):
    """대화하듯 -> how a line is said. None: ordinary words, which are read aloud. A word about resting is known too, and left out"""
    way = manner(t); return way if (way or re.search(f'{SECS}|{RESTS}', t)) and (re.search(LABEL, t) or not re.search(r'[가-힣A-Za-z0-9]', re.sub(f'{SECS}|{KNOWN}', '', t))) else None


def tagged(p):
    m = TAG.match(p); k = mark(m[2]) if m else None
    return None if k is None else (k, p[m.end():], bool(m[1]))


def answer(L):
    """What an AI gave back: tables become lines, and in a numbered script the talk before and after it goes. Every other text stays as it is."""
    out = []
    for x in L:
        x = x.strip(); c = [q.strip() for q in re.split(r'[|\t]', x.strip('|'))]
        K = [mark(q) for q in c]
        if len(c) > 2 and any(k is not None for k in K):
            t = max((q for q, k in zip(c, K) if k is None and not q.isdigit()), key=len, default=''); x = f"1. [말투 {next(iter(sorted(filter(None, K), key='이야기하듯'.__eq__)), '')} 0초] {t}"
        elif len(c) > 2 and all(re.fullmatch(rf'번호|순서|문장|대사|내용|{LABEL}|\W*', q) for q in c): continue
        if not x.startswith('```'): out.append(x)
    hit = [i for i, x in enumerate(out) if (k := tagged(x)) and k[2]]
    if len(hit) < 2: return out
    top = next((i for i, x in enumerate(out[:hit[0]]) if re.match(r'\W*제목\s*[:：]|#', x)), hit[0]); return [re.sub(r'^\d{1,5}[.)]\s+(?!\[)', '', x) for x in out[top:hit[-1] + 1]]


def plain(s, md=False):
    if md: s = re.sub(r'```.*?```', '', s, flags=re.S); s = re.sub(r'!?\[([^\]]*)\]\([^)]*\)', r'\1', s); s = re.sub(r'^\s*([-*+]|>)\s+', '', s, flags=re.M); s = re.sub(r'[*_`]{1,3}', '', s)
    s = re.sub(r'\*\*(.+?)\*\*', r'\1', s)
    L = answer(s.splitlines()); wrapped = len(L) > 20 and sum(bool(tagged(x)) for x in L) < 2 and sum(35 < len(x) < 90 and not re.search(r'[.!?"”]\s*$', x) for x in L) > len(L) * .4  # old text files break every line
    return join_lines(L) if wrapped else L


def paragraphs(name, data):
    kind = '.' + name.lower().rsplit('.', 1)[-1]
    if kind == '.doc': raise ValueError('옛 워드 파일(.doc). 워드에서 .docx로 저장 후 추가')
    if kind not in KINDS: raise ValueError('지원하지 않는 파일. PDF·워드·한글·전자책·글 파일만 가능')
    try: P = pdf(data) if kind == '.pdf' else hwp(data) if kind == '.hwp' else epub(data) if kind == '.epub' else plain(decode(data), kind == '.md') if kind in ('.txt', '.md') else zipped(data, {'.docx': r'word/document\.xml', '.hwpx': r'Contents/section\d+\.xml', '.pptx': r'ppt/slides/slide\d+\.xml'}[kind])
    except ValueError: raise
    except Exception as e: print('book', name, repr(e)); raise ValueError('파일 열기 실패. 손상되었거나 비밀번호가 걸린 파일')
    P = [x for x in (re.sub(r'\s+', ' ', html.unescape(p)).strip() for p in P) if re.search(r'[가-힣A-Za-z0-9]', x)]
    if sum(len(p) for p in P) < (1 if kind in ('.txt', '.md') else 10): raise ValueError('글자 없음. 사진으로 찍은 문서는 읽기 불가')
    return P


def pieces(text, most=110):
    """One breath at a time: whole sentences, joined while they stay short; a very long one is cut at a comma or a space."""
    out = ['']
    for s in re.findall(r'.+?(?:[.!?…。]+["”’\')\]]*(?=\s|$)|$)\s*', text):
        while len(s) > most * 1.6:
            c = max(s.rfind(', ', 30, most), 0) or max(s.rfind(' ', 30, most), 0) or most; out.append(s[:c + 1]); s = s[c + 1:]; out.append('')
        if out[-1] and len(out[-1]) + len(s) > most: out.append('')
        out[-1] += s
    return [s.strip() for s in out if re.search(r'[가-힣A-Za-z0-9]', s)]


CHAPTER = r'(제\s?\d+\s?[장부편절화막]|\d+\s?[장부편화막](?=[\s.:]|$)|(프롤로그|에필로그|머리말|서문|들어가며|들어가는 글|나가며|맺음말|작가의 말|chapter\s+\d+)(?=[\s.:]|$))'


def script(name, data):
    """A file -> a title and lines of one breath each. h: a chapter head, end: the last line of a paragraph, after which the voice rests longer."""
    title = way = ''; name = re.sub(r'^새 대본 \d.*(?=\.txt$)', '', name)
    if re.search(r'\.(txt|md)$', name.lower()) and (cut := [*re.finditer(r'^[ \t]*={3,}[ \t]*본문.*$', s := decode(data), re.M)]):   # the text file that was the form up to 3.9, perhaps with the whole form filled in by an AI pasted into it: the last one counts
        head, data = s[:cut[-1].start()], s[cut[-1].end():].encode(); title = ([''] + re.findall(r'^[ \t]*제목[ \t]*[:：][ \t]*(\S.*)$', head, re.M))[-1]; way = manner((['']+ re.findall(r'^[ \t]*말투[ \t]*[:：](.*)$', head, re.M))[-1])
        if not re.search(r'[가-힣A-Za-z0-9]', data.decode()): raise ValueError('본문이 비어 있음. 본문 줄 아래에 글을 붙여넣고 저장')
    P = paragraphs(name, data); rows = []
    while P and (m := re.match(r'[#\s]*(제목|말투)\s*[:：]\s*(.*)', P[0])):
        if m[1] == '제목': title = m[2]
        else: way = manner(m[2], way)
        P = P[1:]
    for p in P:
        h = re.match(r'#+\s*', p); p = p[h.end():] if h else p; w = way
        if k := tagged(p):
            w = k[0] or way; p = k[1]
            if not p: way = w; continue
        h = h or len(p) <= 40 and not re.search(r'[.!?…,]$', p) and re.match(CHAPTER, p, re.I); L = pieces(p)
        rows += [dict(text=t, way=w, **({'h': 1} if h else {}), **({'end': 1} if i + 1 == len(L) and (h or i) else {})) for i, t in enumerate(L)]
    if not rows: raise ValueError('읽을 글 없음')
    if len(rows) > MOST: raise ValueError(f'글이 너무 긺 ({len(rows):,}줄). {MOST:,}줄까지 가능. 파일을 나눠서 추가')
    return {'title': (title or re.sub(r'\.\w+$', '', name)).strip()[:40], 'rows': rows}
