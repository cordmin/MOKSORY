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


def plain(s, md=False):
    if md: s = re.sub(r'```.*?```', '', s, flags=re.S); s = re.sub(r'!?\[([^\]]*)\]\([^)]*\)', r'\1', s); s = re.sub(r'^\s*([-*+]|>)\s+', '', s, flags=re.M); s = re.sub(r'[*_`]{1,3}', '', s)
    s = re.sub(r'\*\*(.+?)\*\*', r'\1', s)
    L = s.splitlines(); wrapped = len(L) > 20 and sum(35 < len(x) < 90 and not re.search(r'[.!?"”]\s*$', x) for x in L) > len(L) * .4  # old text files break every line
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


FORM = """MOKSORY 대본 양식


[ 쓰는 법 ]

1. 맨 아래 '본문' 줄 밑에 대본이나 책의 글을 붙여넣습니다.
2. 저장합니다. (Ctrl + S)
3. 프로그램으로 돌아가면 이 대본을 추가할지 묻습니다.


[ AI에게 맡길 때 ]

이 양식을 모두 복사해 AI에게 주고 "이 양식대로 대본을 써 줘"라고 시킵니다.
받은 글을 '본문' 줄 밑에 그대로 붙여넣습니다.


[ 더 쓸 수 있는 것 - 안 써도 됩니다 ]

# 1장 첫 만남         줄 앞에 # 을 붙이면 장 제목이 됩니다. 목록에서 눌러 바로 찾아갈 수 있습니다.
[흥분] 해냈습니다!    그 줄만 말투가 바뀝니다. 말투는 담백, 대화, 흥분, 진지, 온화 다섯 가지입니다.
[온화]                말투만 혼자 적으면 그 아래 줄부터 모두 바뀝니다.


제목:
말투: 담백

==================== 본문 (이 줄 아래에 붙여넣기) ====================

"""
MANNERS = {'담백': '담백하게', '대화': '이야기하듯', '흥분': '신나게', '진지': '진지하게', '온화': '따뜻하게'}; CALLS = '|'.join(MANNERS); MOST = 20000
CHAPTER = r'(제\s?\d+\s?[장부편절화막]|\d+\s?[장부편화막](?=[\s.:]|$)|(프롤로그|에필로그|머리말|서문|들어가며|들어가는 글|나가며|맺음말|작가의 말|chapter\s+\d+)(?=[\s.:]|$))'


def script(name, data):
    """A file -> a title and lines of one breath each. h: a chapter head, end: the last line of a paragraph, after which the voice rests longer."""
    title = way = ''; name = re.sub(r'^새 대본 \d.*(?=\.txt$)', '', name)
    if re.search(r'\.(txt|md)$', name.lower()) and (cut := [*re.finditer(r'^[ \t]*={3,}[ \t]*본문.*$', s := decode(data), re.M)]):   # the form, perhaps with the whole form filled in by an AI pasted into it: the last one counts
        head, data = s[:cut[-1].start()], s[cut[-1].end():].encode(); title = ([''] + re.findall(r'^[ \t]*제목[ \t]*[:：][ \t]*(\S.*)$', head, re.M))[-1]; way = MANNERS.get((['']+ re.findall(rf'^[ \t]*말투[ \t]*[:：][ \t]*({CALLS})', head, re.M))[-1], '')
        if not re.search(r'[가-힣A-Za-z0-9]', data.decode()): raise ValueError('본문이 비어 있음. 본문 줄 아래에 글을 붙여넣고 저장')
    P = paragraphs(name, data); rows = []
    while P and (m := re.match(r'(제목|말투)\s*[:：]\s*(.*)', P[0])):
        if m[1] == '제목': title = m[2]
        else: way = MANNERS.get(m[2][:2], way)
        P = P[1:]
    for p in P:
        h = re.match(r'#+\s*', p); p = p[h.end():] if h else p; w = way
        if m := re.match(rf'\[\s*({CALLS})\s*\]\s*', p):
            w = MANNERS[m[1]]; p = p[m.end():]
            if not p: way = w; continue
        h = h or len(p) <= 40 and not re.search(r'[.!?…,]$', p) and re.match(CHAPTER, p, re.I); L = pieces(p)
        rows += [dict(text=t, way=w, **({'h': 1} if h else {}), **({'end': 1} if i + 1 == len(L) and (h or i) else {})) for i, t in enumerate(L)]
    if not rows: raise ValueError('읽을 글 없음')
    if len(rows) > MOST: raise ValueError(f'글이 너무 긺 ({len(rows):,}줄). {MOST:,}줄까지 가능. 파일을 나눠서 추가')
    return {'title': (title or re.sub(r'\.\w+$', '', name)).strip()[:40], 'rows': rows}
