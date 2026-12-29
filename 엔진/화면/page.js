const $ = (s) => document.querySelector(s), stage = $('#stage'), body = document.body, el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e }, esc = (s) => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), wait = (ms) => new Promise(r => setTimeout(r, ms)), clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const keep = JSON.parse(localStorage.getItem('기억') || '{}'), remember = (o) => localStorage.setItem('기억', JSON.stringify(Object.assign(keep, o)))
const answer = async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.why || '처리 실패'); return j }, get = async (u) => answer(await fetch(u)), post = async (u, d) => answer(await fetch(u, { method: 'POST', body: d instanceof Blob || ArrayBuffer.isView(d) ? d : JSON.stringify(d) }))
const WAYS = ['신나게', '진지하게', '따뜻하게', '이야기하듯', '화내듯', '놀란듯'], HOW = { 담백하게: '차분하게, 설명하는 느낌', 이야기하듯: '친한 친구에게 이야기하는 느낌', 신나게: '크고 들뜬 느낌', 진지하게: '낮고 느린 느낌', 따뜻하게: '다정하게 말을 거는 느낌' }, call = (w) => w === '이야기하듯' ? '보통' : w      // it keeps its old name in every saved voice and script
const KINDS = {      // the columns behind a line, and what can be chosen in each. Pitch in half tones, pace in times as fast
  way: ['말투', WAYS.map(w => [w, call(w)])], pitch: ['높낮이', [[-4, '아주 낮게'], [-2, '낮게'], [0, '보통'], [2, '높게'], [4, '아주 높게']]], pace: ['빠르기', [[.7, '아주 느리게'], [.85, '느리게'], [1, '보통'], [1.15, '빠르게'], [1.3, '아주 빠르게']]]
}, PLAIN = { pitch: 0, pace: 1 }      // left as recorded: said quietly
const MODELS = { 고품질: ['녹음을 학습해 발음과 말버릇까지 재현', [['준비', '녹음 후 학습 약 5분'], ['속도', '1분 분량에 약 30초'], ['컴퓨터', '엔비디아 그래픽카드 12GB<br>메모리 16GB 이상']]], 가벼움: ['학습 없이 녹음을 본떠 바로 읽기', [['준비', '녹음 후 바로 사용'], ['속도', '컴퓨터 성능에 따라 1분 분량에 25초~3분'], ['컴퓨터', '메모리 8GB 이상인 보통 컴퓨터']]] }
const TERMS = { '녹음 모델 선택': null, '목소리 녹음': null, '사용 약관': [['비용', '이 프로그램은 무료이며, 사용료를 받지 않습니다.'], ['책임', '만든 소리의 사용에 대한 책임은 사용자에게 있습니다.'], ['만든 소리의 표시', '만든 소리를 널리 공개할 때에는 컴퓨터로 만든 목소리임을 함께 밝힙니다.'], ['금지하는 사용', '다른 사람인 것처럼 속이거나, 사기·명예훼손 등 남에게 피해를 주는 일에 사용할 수 없습니다.'], ['책과 문서의 저작권', '다른 사람이 쓴 글로 만든 소리는 혼자 들을 때만 사용하며, 공개하려면 저작권자의 허락을 받습니다.'], ['본인 목소리만 사용', '사용자 본인의 목소리만 녹음하고 사용합니다. 다른 사람의 목소리와 녹음 파일은 사용할 수 없습니다.']], '라이선스': null, '목소리 보관 안내': [['보관 장소', '녹음과 학습한 목소리는 이 컴퓨터 안에만 저장됩니다. 인터넷으로 보내지 않습니다.'], ['삭제', '설정의 목소리 녹음에서 목소리를 삭제하면 녹음과 학습 내용이 함께 휴지통으로 이동합니다.'], ['인터넷 사용', '새 버전이 있는지 확인하고 받을 때에만 인터넷을 사용합니다. 목소리와 글은 보내지 않습니다.']], '프로그램 정보': [['이름', 'MOKSORY (목소리 생성 장치)'], ['버전', ''], ['업데이트', ''], ['소리 저장 위치', '', 'sounds'], ['대본·목소리 위치', '', 'home']] }, PAGES = Object.keys(TERMS), ROOM = 1
const least = (s) => `약 ${s > 90 ? Math.round(s / 60) + '분' : Math.max(1, Math.round(s / 10)) * 10 + '초'} 남음`, clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, long = (s) => { const m = Math.round(s / 60); return s < 90 ? `${Math.round(s)}초` : m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}` }

// ---- what the page knows
let S = { is: 'waking', voices: [], voice: null }, mode = 'warm', page = 0, law = null, laws = [], pads = [], order = '', P = null, run = null, chore = null, booth = null, mic = null, lines = null, naming = false
let query = null, note_ = null, watching = false, gone = false, cue = [0, 0]
const mine = () => S.voices.find(v => v.id === S.voice), light = () => S.model === '가벼움', tag = () => `${S.voice}.${light() ? '가벼움' + (S.notice ? '+' : '') : mine()?.taught || 0}`,      // the voice, and the model or when it last learned: other sounds are made anew
  ways = () => mine()?.ways || [], asks = (w) => [w, '이야기하듯'].find(x => ways().includes(x)) || ways()[0] || w, ready = () => S.is === 'ready' && !!mine()
const ask = (b, i, answers, secs = 0) => { query = { b, i, answers, end: secs ? performance.now() + secs * 1000 : Infinity }; if (secs) setTimeout(render, secs * 1000 + 50); render() }, note = (b, i, secs = 9) => { note_ = [b, i, performance.now() + secs * 1000]; setTimeout(render, secs * 1000 + 50); render() }, oops = (e) => note('안내', e.message)

// ---- sound
const ctx = new AudioContext(), ana = new AnalyserNode(ctx, { fftSize: 2048 }), held = []; ana.connect(ctx.destination)
async function load(t, pace = 1, pitch = 0) { const k = `&speed=${pace}&pitch=${pitch}`; if (t.buf && t.k === k) return t.buf; const r = await fetch(`/wav?id=${encodeURIComponent(t.id)}${k}`); if (!r.ok) throw new Error((await r.json()).why); const b = await ctx.decodeAudioData(await r.arrayBuffer()); t.buf = b; t.k = k; if (!held.includes(t)) held.push(t); if (held.length > 24) delete held.shift().buf; return b }
const guess = (s) => .35 + ((s.match(/[가-힣]/g)?.length || 0) + .5 * (s.match(/[A-Za-z0-9]/g)?.length || 0)) / 5.6 + .25 * (s.match(/[,.!?…]+\s/g)?.length || 0)      // seconds, before it is made

// ---- scripts: every text is one, from a single line to a whole book
const blank = (like = {}) => ({ text: '', way: like.way || '이야기하듯', pitch: like.pitch, pace: like.pace, at: -1, takes: [] }), cur = (r) => r.takes[r.at], mute = (r) => !/[가-힣A-Za-z0-9]/.test(r.text), gap = (r) => r.end ? .8 : .4, val = (r, k) => k === 'way' ? asks(r.way) : r[k] ?? PLAIN[k], word = (r, k) => k === 'way' ? call(val(r, k)) : KINDS[k][1].find(x => x[0] === val(r, k))?.[1] || '', big = () => P.rows.length > 40, here = () => run?.n ?? cue[0], heads = () => P.rows.flatMap((r, i) => r.h && !mute(r) ? [i] : [])
const name = (p) => p.title || p.rows.find(r => r.text.trim())?.text.trim().split('\n')[0].match(/^.{1,22}(?=\s|$)|^.{22}/)[0].replace(/[\s.,!?…]+$/, '') || '새 대본'
const fits = (t, r) => t && t.text === r.text.trim() && t.way === asks(r.way) && t.voice === tag(), fresh = (r) => { if (!fits(cur(r), r)) { const i = r.takes.findLastIndex(t => fits(t, r)); if (i < 0) return false; r.at = i } return true }
const save = (p = P) => { clearTimeout(p.timer); p.timer = setTimeout(() => flush(p), 300) }, plain = (p) => ({ id: p.id, made: p.made, title: p.title, rows: p.rows.map(r => ({ text: r.text, way: r.way || '', h: r.h, end: r.end, pitch: r.pitch, pace: r.pace, at: r.at, takes: r.takes.map(({ id, text, way, voice, secs }) => ({ id, text, way, voice, secs })) })) })
const flush = (p) => { clearTimeout(p.timer); return p.going = (p.going || Promise.resolve()).then(() => p.gone ? null : post('/pad', plain(p))).then(j => { if (j) { p.id = j.id; p.made = j.made; if (p === P) remember({ pad: p.id }) } }).catch(oops) }
function make(r, p = P) {                // one new take; a line that is being made is not asked for twice
  if (r.making) return r.making; const text = r.text.trim(), way = asks(r.way), voice = tag()
  r.making = post('/say', { text, way }).then(t => { r.takes.push({ ...t, text, way, voice }); r.at = r.takes.length - 1; save(p) }).finally(() => { r.making = null; render() }); render(); return r.making
}
async function lineBuf(r, again = true) { for (let i = 0; i < 4 && !fresh(r); i++) await make(r); try { return await load(cur(r), val(r, 'pace'), val(r, 'pitch')) } catch (e) { if (!again) throw e; r.takes.splice(r.at, 1); r.at = r.takes.length - 1; return lineBuf(r, false) } }
function lineNode(r) {
  if (r.li) return r.li; const x = r.x = el('div', { className: 'tx', contentEditable: 'plaintext-only', spellcheck: false, textContent: r.text, role: 'textbox', ariaLabel: '읽을 글' }), n = () => P.rows.indexOf(r); x.dataset.hint = '읽을 글 쓰기'
  x.oninput = () => { r.text = x.textContent; if (r.text === '' || r.text === '\n') { x.replaceChildren(); r.text = '' } if (cue[0] === n()) cue[1] = 0; save(); render() }; x.onfocus = () => { if (r.sung !== undefined) { r.sung = undefined; x.textContent = r.text } if (!run && cue[0] !== n()) { cue = [n(), 0]; render() } }
  x.onpaste = (e) => { const t = e.clipboardData.getData('text/plain'); if (t.trim().includes('\n') || t.length > 160) { e.preventDefault(); pour(t, r) } }
  x.onbeforeinput = (e) => { if (/^insert(Paragraph|LineBreak)$/.test(e.inputType)) { e.preventDefault(); part(r, ...ends(x)) } }
  x.onkeydown = (e) => {
    if (e.isComposing || e.shiftKey) return; const [a, b] = ends(x), i = n(), d = { ArrowUp: -1, ArrowDown: 1 }[e.key]
    if (a === b && (e.key === 'Backspace' && !a && i || e.key === 'Delete' && a === x.textContent.length && P.rows[i + 1])) { e.preventDefault(); fuse(e.key === 'Delete' ? i + 1 : i) }
    else if (d && P.rows[i + d]) { const g = getSelection().getRangeAt(0).getClientRects()[0], q = x.getBoundingClientRect(); if (!g || (d < 0 ? g.top - q.top : q.bottom - g.bottom) < 24 * zoom) { e.preventDefault(); caret(P.rows[i + d], a) } }
  }
  const cell = ([k, [t]]) => el('button', { className: 'c', title: t + ' 바꾸기', onclick: (e) => { e.stopPropagation(); choose(r, k, e.currentTarget) } }), tk = el('button', { className: 'tk', title: '만든 소리 고르기', onclick: (e) => { e.stopPropagation(); r.at = (r.at + 1) % r.takes.length; const t = cur(r); r.text = x.textContent = t.text; r.way = t.way; save(); play(n(), 0, true) } })
  return r.li = el('div', { className: r.h ? 'row head' : 'row', onclick: (e) => { if (!run) { cue = [n(), 0]; render() } else if (e.target !== x) play(n()) } }, el('b'), x, tk, el('div', { className: 'cs' }, ...Object.entries(KINDS).map(cell)))
}
const ends = (x) => { const g = getSelection().getRangeAt(0); return ['start', 'end'].map(k => { const a = document.createRange(); a.selectNodeContents(x); a.setEnd(g[k + 'Container'], g[k + 'Offset']); return a.toString().length }) }
function caret(r, k) { r.x.focus({ preventScroll: true }); const t = r.x.firstChild; getSelection().collapse(t || r.x, t ? Math.min(k, t.length) : 0); r.li.scrollIntoView({ block: 'nearest' }) }
const retext = (r, t) => { r.text = t; r.sung = undefined; if (r.x) r.x.textContent = t }
function part(r, a, b) {      // Enter: what stands behind the cursor becomes the next line
  const n = P.rows.indexOf(r), t = r.x.textContent, top = !b && !!t.trim(), q = blank(r); if (!top) { q.text = t.slice(b).trim(); if (q.text) { q.tight = /\S$/.test(t.slice(0, a)) && /^\S/.test(t.slice(b)); q.end = r.end; delete r.end } retext(r, t.slice(0, a).trim()) }
  P.rows.splice(n + !top, 0, q); if (run?.n >= n + !top) run.n++; save(); render(); caret(top ? r : q, 0)
}
function fuse(n) {      // Backspace at the beginning: the line goes on behind the one before it
  const a = P.rows[n - 1], r = P.rows[n], t = r.text.trim(), k = a.text.trim().length, gum = r.tight ? '' : ' '; if (!k) P.rows.splice(n - 1, 1); else { if (t) { retext(a, a.text.trim() + gum + t); a.end = r.end } P.rows.splice(n, 1) }
  if (run?.n >= n) run.n--; save(); render(); caret(k ? a : r, k && k + (t && gum.length))
}
function sing(r, f) {                    // words already spoken are brighter; f undefined puts the plain text back
  if (!r.x || document.activeElement === r.x) return; const w = r.text.split(/(?<=\s)/), k = f === undefined ? undefined : Math.round(w.length * f); if (k === r.sung) return; r.sung = k
  if (k === undefined) r.x.textContent = r.text; else r.x.replaceChildren(el('em', { textContent: w.slice(0, k).join('') }), w.slice(k).join(''))
}
function openPad(p) { halt(); P = p; cue = [clamp(keep.pos?.[p.id] ?? 0, 0, p.rows.length - 1), 0]; remember({ pad: p.id }); go('script'); follow(cue[0], true) }
function newPad() { const p = { title: '', made: Date.now() / 1000, rows: [blank()] }; pads.unshift(p); openPad(p) }
function dropPad(p) { ask('대본 삭제', `“${name(p)}”\n삭제해드릴까요?\n\n지운 대본은 휴지통에 보관`, [['삭제', () => { halt(); shred(p); if (P === p) pads.length ? openPad(pads[0]) : newPad(); render() }], ['취소']]) }
function shred(p) { p.gone = true; clearTimeout(p.timer); pads = pads.filter(x => x !== p); if (p.id) { if (keep.pos) delete keep.pos[p.id]; post('/remove', { pad: p.id }).catch(oops) } }
function addLine() { const r = blank(P.rows.at(-1)), i = P.rows.push(r) - 1; if (!run) cue = [i, 0]; if (mode === 'warm') go('script'); save(); render(); r.x.focus(); r.li.scrollIntoView({ block: 'nearest' }) }
function dropLine() { halt(); const p = P, i = cue[0], r = p.rows[i], lone = p.rows.length === 1; p.rows.splice(i, 1, ...(lone ? [blank(r)] : [])); cue = [Math.min(i, p.rows.length - 1), 0]; save(); if (r.text.trim()) ask('줄 삭제 완료', r.text.trim().slice(0, 40), [['되돌리기', () => { p.rows.splice(i, lone ? 1 : 0, r); if (p === P) cue = [i, 0]; save(p); render() }], ['닫기']], 9); render() }

// ---- texts from outside: a file, something pasted, or the form after it was saved
const laid = (j) => j.rows.map(r => ({ ...blank(r), text: r.text, h: r.h, end: r.end })), read = (t) => post('/open?name=.txt', new Blob([t]))
function addPad(j) { for (const p of pads.filter(p => !p.title && p.rows.every(mute))) shred(p); const p = { title: j.title, made: Date.now() / 1000, rows: laid(j) }; pads.unshift(p); openPad(p); save(p); list.querySelector('.scroll').scrollTop = 0; note('대본 추가 완료', `${p.rows.length.toLocaleString()}줄 · 약 ${long(P.T.all)} 분량`) }
async function addFile(f) { if (!f) return; if (/^(audio|video)/.test(f.type)) return note('추가 불가', '소리 파일은 사용 불가. 직접 녹음만 가능'); chore = ['파일 여는 중', f.name]; render(); try { const j = await post('/open?name=' + encodeURIComponent(f.name), f); addPad(j) } catch (e) { note('추가 실패', e.message) } chore = null; render() }
async function pour(t, r) { try { const p = P, j = await read(t), i = p.rows.indexOf(r), L = laid(j); if (i < 0) return; if (j.title && !p.rows.every(mute)) return addPad(j); const over = mute(r); L.forEach((x, k) => { if (over && !j.rows[k].way) x.way = r.way; for (const q in PLAIN) x[q] = r[q] }); p.rows.splice(i + !over, +over, ...L); p.title ||= j.title; if (!run && p === P) cue = [i + !over, 0]; document.activeElement?.blur(); save(p); render(); follow(cue[0], true) } catch (e) { oops(e) } }
const extent = (j) => `${j.rows.length.toLocaleString()}줄 · 약 ${long(j.rows.reduce((t, r) => t + guess(r.text) + gap(r), 0))}`
// an AI writes the script: what it has to know is copied here, and what it gave back is taken from there
const copyOrder = () => navigator.clipboard.writeText(order).then(() => note('복사 완료', 'AI 대화창에 붙여넣고, 맨 끝에 부탁 적기\n받은 대본은 복사한 뒤 대본 추가 누르기', 900), () => note('복사 실패', '다시 누르기'))
async function bring() {
  const file = () => $('#file').click(), t = (await navigator.clipboard.readText().catch(() => '')).replace(/\r/g, '').trim(), j = t && t !== order.trim() && await read(t).catch(() => null); if (!j) return file()
  ask('대본 추가', `복사한 글을 넣어드릴까요?\n파일을 열어드릴까요?\n\n“${name(j)}” · ${extent(j)}`, [['복사한 글', () => addPad(j)], ['파일 열기', file], ['취소']])
}

// ---- the player: it reads on from one line to the next, and has the next ones made meanwhile
async function play(n, off = 0, one = false) {
  halt(); if (!ready()) return; const R = P.rows; while (R[n] && mute(R[n])) { n++; off = 0 } if (!R[n]) return note('안내', '읽을 글 없음', 4); ctx.resume(); const me = run = { n, off, one, src: null, t0: 0, d: 0 }
  try {
    while (run === me && me.n < R.length) {
      if (mute(R[me.n])) { me.n++; continue } render(); follow(me.n); const b = await lineBuf(R[me.n]); if (run !== me) return
      const s = me.src = new AudioBufferSourceNode(ctx, { buffer: b }), o = clamp(me.off, 0, b.duration - .05), end = new Promise(r => s.onended = r); s.connect(ana); s.start(0, o); me.t0 = ctx.currentTime - o; me.d = b.duration; me.off = 0; render()
      if (!one) (async () => { for (let i = me.n + 1, c = 0; run === me && i < R.length && c < 3; i++) if (!mute(R[i])) { c++; await lineBuf(R[i]).catch(() => { }) } })()
      await end; if (run !== me) return; if (!one && me.n + 1 < R.length) await wait(gap(R[me.n]) * 1000); if (run !== me) return; sing(R[me.n]); me.src = null; if (one) break; me.n++
    }
    if (run === me) { run = null; cue = [one ? n : 0, 0] }
  } catch (e) { if (run === me) { run = null; cue = [me.n, 0]; oops(e) } }
  render()
}
function halt() { const r = run; run = null; if (!r) return; let o = r.off; if (r.src) { o = ctx.currentTime - r.t0; try { r.src.stop() } catch { } } if (P.rows[r.n]) sing(P.rows[r.n]); cue = r.src && o > r.d - .1 && r.n + 1 < P.rows.length ? [r.n + 1, 0] : [r.n, o]; render() }
const resume = () => { if (mode === 'script') play(...cue) }, jump = (n) => { if (run) play(n); else { cue = [n, 0]; render() } hands = 0; follow(n, true) }
function hop(d) {                        // the line before or after
  const R = P.rows; let n = here(); if (!(d < 0 && run?.src && ctx.currentTime - run.t0 > 1.2)) n += d; while (R[n] && mute(R[n]) && R[n + d]) n += d; n = clamp(n, 0, R.length - 1); if (run) play(n); else { cue = [n, 0]; render(); follow(n) }
}
let hands = 0; function follow(n, now) {  // the line that is read stays in sight, but never pulls the page from under somebody who writes or looks elsewhere
  const e = P.rows[n]?.li, s = sheet.parentNode; if (!e?.isConnected || !now && (document.activeElement?.matches('.tx') || performance.now() < hands)) return; const leap = now || Math.abs(e.offsetTop - s.scrollTop) > 1200, o = { block: big() ? 'center' : 'nearest', behavior: leap ? 'instant' : 'smooth' }; e.scrollIntoView(o); if (leap) requestAnimationFrame(() => e.scrollIntoView(o))
}
const secs = (r) => fresh(r) ? cur(r).secs : (r.g?.[0] === r.text ? r.g : r.g = [r.text, guess(r.text.trim())])[1]
function track() { let t = 0, rest = 0; P.n = 0; const a = P.rows.map(r => { const s = t; if (mute(r)) return [s, 0]; P.n++; const d = secs(r) / val(r, 'pace'); rest = gap(r); t += d + rest; return [s, d] }); return { a, all: Math.max(0, t - rest) } }
function place() { const n = here(), [s, d] = P.T.a[n] || [0, 0], f = run ? run.src ? clamp((ctx.currentTime - run.t0) / run.d, 0, 1) : 0 : clamp(cue[1] / Math.max(.1, d), 0, 1); return { t: s + d * f, all: P.T.all, f, n } }

// ---- saving: the missing lines are made first, while other things go on; stopped or not, what was made stays
let job = null
async function store(how) {
  const p = P, me = job = { p, done: 0, all: p.rows.filter(r => !mute(r) && !fresh(r)).length, t0: performance.now() }, voice = tag(); render()
  try {
    await post('/job', { on: true }); for (let r; r = p.rows.find(r => !mute(r) && !fresh(r));) { if (tag() !== voice) throw new Error('목소리 변경으로 저장 중단'); await make(r, p); me.done++; if (job !== me) return }
    me.write = true; render(); const parts = []; for (const r of p.rows) if (!mute(r)) { if (how === 'line' || !parts.length || how === 'part' && r.h) parts.push({ name: r.text.trim(), rows: [] }); parts.at(-1).rows.push([cur(r).id, gap(r), val(r, 'pace'), val(r, 'pitch')]) }
    const j = await post('/save', { parts, name: name(p), each: how !== 'all' }); ask('저장 완료', '저장한 폴더를 열어드릴까요?\n\n' + j.path.split('\\').at(-1), [['폴더 열기', () => post('/show', j).catch(oops)], ['닫기']])
  } catch (e) { note('저장 실패', e.message) } finally { if (job === me) job = null; if (!job) post('/job', { on: false }).catch(() => { }); render() }
}
function saving() {
  if (job) return job.write || ask('저장 중단', `“${name(job.p)}”\n저장을 중단해드릴까요?\n\n만들어 둔 소리는 남아 있어 다음에 이어서 저장 가능`, [['중단', () => { job = null; render() }], ['계속 저장']]); if (!P.n) return note('안내', '읽을 글 없음', 4)
  const part = heads().length > 1, left = P.rows.reduce((t, r) => t + (mute(r) || fresh(r) ? 0 : secs(r)), 0), much = P.T.all > 600 ? `\n\n전체 ${long(P.T.all)} 분량${left > 120 && !light() ? ` · 만드는 데 약 ${long(left * .5)}` : ''}` : ''
  ask('저장 방법 선택', `전체를 한 파일로 저장해드릴까요?\n${part ? '장마다' : '문장마다'} 나눠서 저장해드릴까요?${much}`, [['전체 저장', () => store('all')], ['나눠 저장', () => store(part ? 'part' : 'line')], ['취소']])
}

// ---- voices: record on the spot, learn, use
async function pick(id) { if (id === S.voice || booth) return; if (job) return note('저장 중', '저장이 끝난 뒤 목소리 변경 가능'); halt(); chore = ['목소리 바꾸는 중', S.voices.find(v => v.id === id)?.name || '']; render(); try { await post('/use', { id }) } catch (e) { oops(e) } chore = null; await look() }
const teach = (v) => ask('학습 시작', '목소리 학습을 시작해드릴까요?\n\n약 5분 소요. 학습 중에는 재생 불가', [['학습 시작', async () => { halt(); opts(ROOM); try { await post('/learn', { id: v.id }) } catch (e) { oops(e) } look() }], ['취소']])
const dropVoice = (v) => ask('목소리 삭제', `“${v.name}”\n삭제해드릴까요?\n\n녹음과 학습 내용도 함께 휴지통으로 이동`, [['삭제', async () => { halt(); try { await post('/remove', { id: v.id }) } catch (e) { oops(e) } look() }], ['취소']])
async function openMic() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } }); if (/stereo ?mix|스테레오 ?믹스|voicemeeter|virtual (audio|cable)|cable output|what u hear/i.test(stream.getAudioTracks()[0].label)) { stream.getTracks().forEach(t => t.stop()); throw new Error('컴퓨터 안의 소리를 녹음하는 장치. 실제 마이크 선택 필요') }
  const c = new AudioContext({ sampleRate: 48000 }); await c.audioWorklet.addModule(URL.createObjectURL(new Blob([`registerProcessor('tap',class extends AudioWorkletProcessor{process(i){if(i[0][0])this.port.postMessage(i[0][0].slice());return true}})`], { type: 'text/javascript' })))
  const s = c.createMediaStreamSource(stream), w = new AudioWorkletNode(c, 'tap', { numberOfOutputs: 0 }), a = new AnalyserNode(c, { fftSize: 2048 }); s.connect(w); s.connect(a); const m = { ana: a, c, buf: null, close() { stream.getTracks().forEach(t => t.stop()); c.close() } }; w.port.onmessage = (e) => m.buf?.push(e.data); return m
}
async function enter(id) {
  if (!S.voices.length ? S.is !== 'ready' : !ready()) return; halt(); chore = ['마이크 켜는 중', '']; render()
  try { mic = await openMic(); lines ??= await get('/script'); const j = await post('/new', id ? { id } : {}), all = Object.entries(lines).flatMap(([way, L]) => L.map((text, n) => ({ way, text, n }))); all.forEach(l => l.ok = j.have.some(([, t]) => t === l.text)); booth = { id: j.id, promise: j.promise, all, i: Math.max(0, all.findIndex(l => !l.ok)), more: !!id, secs: Math.round(id ? S.voices.find(v => v.id === id).secs : 0), told: '' } }
  catch (e) { mic?.close(); mic = null; note('녹음 불가', e.name === 'NotAllowedError' ? '마이크 사용이 꺼져 있음. 윈도 설정 › 개인 정보 › 마이크 확인' : e.name === 'NotFoundError' ? '연결된 마이크 없음' : e.message, 14) } chore = null; render()
}
const line = () => booth.all[booth.i], tell = (t, k = '') => { booth.told = t; booth.kind = k; render() }, enough = () => Object.keys(lines).some(w => booth.all.filter(l => l.way === w && l.ok).length > 1)
async function record() {
  if (booth.wait) return; if (!mic.buf) { booth.heard?.stop(); await mic.c.resume(); mic.buf = []; booth.t0 = performance.now(); return tell('') }
  await wait(220); const b = mic.buf, w = new Float32Array(b.reduce((n, x) => n + x.length, 0)); mic.buf = null; b.reduce((n, x) => (w.set(x, n), n + x.length), 0); booth.last = w; booth.wait = true; tell('읽은 글 확인 중')
  try {
    if (booth.promise) { const j = await post('/consent', w); booth.promise = j.ok ? null : j.promise; tell(j.ok ? '본인 확인 완료. 이제 한 줄씩 녹음' : j.why, j.ok ? 'good' : 'bad') }
    else { const l = line(), j = await post(`/line?way=${encodeURIComponent(l.way)}&n=${l.n}`, w); if (j.ok) { l.ok = true; booth.secs = j.secs; const n = booth.all.findIndex((x, i) => i > booth.i && !x.ok), k = n < 0 ? booth.all.findIndex(x => !x.ok) : n; if (k >= 0) booth.i = k; tell(k < 0 ? '모두 완료. 녹음 마침 누르기' : '', 'good') } else tell(j.why, 'bad') }
  } catch (e) { tell(e.message, 'bad') } booth.wait = false; render()
}
const again = () => { const b = ctx.createBuffer(1, booth.last.length, 48000); b.copyToChannel(booth.last, 0); ctx.resume(); booth.heard?.stop(); booth.heard = new AudioBufferSourceNode(ctx, { buffer: b }); booth.heard.connect(ana); booth.heard.start() }, skipLine = () => { const n = booth.all.length; for (let k = 1; k <= n; k++) if (!booth.all[(booth.i + k) % n].ok) { booth.i = (booth.i + k) % n; break } tell('') }
async function leave() {
  const was = booth; booth = null; mic?.close(); mic = null
  try { if (was.more || was.all.some(l => l.ok)) { const j = await post('/done', {}); await look(); const v = S.voices.find(v => v.id === j.id); if (v?.secs >= 30 && !light()) ask('녹음 저장 완료', '이어서 학습을 시작해드릴까요?\n\n바로 사용 가능. 학습하면 발음이 더 또렷해짐', [['학습 시작', () => teach(v)], ['닫기']]); else note('녹음 저장 완료', '바로 사용 가능') } else await post('/quit', {}) }
  catch (e) { note('저장 안 됨', e.message); await post('/quit', {}).catch(() => { }) } await look()
}

// ---- what each mode puts in the fixed windows
const row = (n, x, s = '', c = '') => `<div class="row ${c}"><b>${n}</b><div>${x}</div><span></span><i>${s}</i></div>`, lead = (h, p) => `<div class=lead><h1>${h}</h1><p>${p}</p></div>`
const tracks = () => ({ head: '음원 목록', items: pads.flatMap(p => { const k = { a: name(p), b: p.n ? `${p.n.toLocaleString()}줄 · ${p.secs > 3600 ? long(p.secs) : clock(p.secs)}` : '빈 대본', on: p === P, f: () => p === P && heads().length > 1 ? (p.fold = !p.fold, render()) : openPad(p), x: () => dropPad(p) }, H = p === P ? heads() : []; return H.length < 2 || p.fold ? [k] : [k, ...H.map((n, i) => ({ a: P.rows[n].text.trim(), sub: 1, on: here() >= n && !(here() >= H[i + 1]), f: () => jump(n) }))] }), add: [['AI 요청 복사', copyOrder], ['대본 추가', bring]] })
// ---- the settings window: six pages on the left, everything there is to do on the right. A key says in data-do what it does
const btn = (to, t, off = false, c = '') => `<button class="k ${c}" data-do="${to}" ${off ? 'disabled' : ''}>${t}</button>`
function sheets() {
  const t = PAGES[page]; if (page === ROOM) return booth ? taking() : room(); if (law) return { head: [law.name, law.law], body: `<pre>${esc(law.text)}</pre>`, left: btn('laws', '목록') }
  return { head: [t, page ? '' : '둘 중 하나 선택'], body: !page ? models() : page === PAGES.length - 1 ? about() : TERMS[t] ? TERMS[t].map(([a, x], i) => row(i + 1, `<strong>${a}</strong><br>${x}`)).join('') : laws.map((l, i) => `<div class=row data-do="law:${i}" tabindex=0 role=button><b>${i + 1}</b><div><strong>${esc(l.name)}</strong><br>${esc(l.use)} · ${esc(l.by)}</div><i>${esc(l.law)}</i></div>`).join('') }
}
function taking() {      // a voice is being recorded
  const l = line(), A = booth.all, on = !!mic.buf, off = booth.wait || on, ok = A.filter(l => l.ok).length, small = booth.told ? `<small class=${booth.kind}>${esc(booth.told)}</small>` : `<small>${booth.promise ? '글 그대로, 2분 안에 읽기' : HOW[l.way]}</small>`, say = booth.wait ? '확인 중' : on ? '녹음 중' : '차례'
  const near = booth.promise ? row('', esc(booth.promise) + small, say, 'on now') : [-1, 0, 1].map(d => { const x = A[booth.i + d]; return !x ? '' : d ? row(booth.i + d + 1, esc(x.text), x.ok ? '완료' : '대기', 'wait') : row(booth.i + 1, esc(x.text) + small, x.ok ? '완료' : say, 'on now') }).join('')
  return { head: booth.promise ? ['본인 확인'] : [`${booth.more ? '추가' : '새 목소리'} 녹음 · ${call(l.way)}`, `${ok} / ${A.length}줄 완료 · ${long(booth.secs)}`], cls: 'mid', body: near, p: booth.promise ? 0 : ok / A.length, left: btn('leave', !booth.more && !enough() ? '녹음 취소' : '녹음 마침', off), hint: on ? '다 읽은 뒤 녹음 완료 누르기' : booth.wait ? '' : '녹음 시작을 누르고 읽기', right: btn('skip', '건너뛰기', !!booth.promise || off) + btn('again', '다시 듣기', !booth.last || on) + btn('record', on ? '녹음 완료' : '녹음 시작', booth.wait, 'go') }
}
function room() {      // all voices, one under the other; the one in use carries the keys
  const L = S.learn, free = S.is === 'ready' && !L && !chore, k = !L ? 0 : S.is === 'waking' || L.step >= L.all ? 2 : L.step ? 1 : 0; if (!S.voices.length) return { head: ['목소리 녹음'], cls: 'mid none', body: `<h1>등록된 목소리 없음</h1><p>화면에 나오는 글을 소리 내어 읽으면 등록 완료<br>본인 목소리만 등록 가능</p>${btn('fresh', '새 목소리 녹음', !free, 'go')}` }
  const one = (v) => {
    const on = v.id === S.voice, busy = L?.id === v.id; return `<div class="vo ${on ? 'on' : ''}"><div><s></s>${on && naming ? '<input maxlength=40 aria-label="목소리 이름">' : `<h3>${esc(v.name)}</h3>`}<i>${busy ? `학습 중${L.left ? ' · ' + least(L.left) : ''}` : `${v.taught ? '학습 완료' : '학습 전'} · ${v.lines}줄 · ${long(v.secs)}`}</i>${on ? '<em>사용 중</em>' : L ? '' : btn('pick:' + v.id, '이 목소리 선택', !free)}</div>`
      + (busy ? `<u><b></b></u><p>${['녹음 정리', '학습', '적용'].map((x, i) => `<span class=${i === k ? 'on' : i > k ? 'wait' : ''}>${i + 1} ${x} ${i < k ? '완료' : i === k ? '진행 중' : '대기'}</span>`).join('')}</p>` : on && !L ? `<div class=acts>${btn('hear', '들어 보기', !free)}${btn('name', naming ? '이름 저장' : '이름 편집', !free)}${btn('more', '추가 녹음', !free)}${light() ? '' : btn('teach', v.taught ? '다시 학습' : '학습 시작', !free || v.secs < 30)}${btn('drop', '삭제', !free, 'bad')}</div>` : '') + '</div>'
  }
  return { head: ['목소리 녹음', S.voices.length > 1 ? `${S.voices.length}개 중 하나 선택` : ''], cls: 'vos', body: S.voices.map(one).join(''), hint: L ? '학습이 끝나면 새 목소리 녹음 가능' : light() ? '가벼움 모델은 학습 없이 바로 사용' : mine()?.secs < 30 ? '30초 넘게 녹음하면 학습 가능' : '본인 목소리만 등록 가능', right: L ? '' : btn('fresh', '새 목소리 녹음', !free, 'go') }
}
function named(keep = true) {      // the name is typed right in the list
  const v = mine(), t = set.querySelector('.vo input')?.value.trim(); if (!naming) return; naming = false; if (keep && v && t && t !== v.name) { v.name = t; post('/rename', { id: v.id, name: t }).then(look, oops) } render()
}
const DO = {
  page: (i) => { page = +i; law = null; render() }, laws: () => { law = null; render() }, law: (i) => { law = laws[i]; render() }, pick: (id) => pick(id), hear: () => sample(), name: () => { naming = true; render(); const n = set.querySelector('.vo input'); n.value = mine().name; n.focus(); n.select() }, more: () => enter(S.voice), fresh: () => enter(), teach: () => teach(mine()), drop: () => dropVoice(mine()),
  leave: () => leave(), skip: () => skipLine(), again: () => again(), record: () => record(), model: (m) => model(m), quiet: () => quiet(), show: (place) => post('/show', { place }).catch(oops), renew: () => ({ new: () => renew('get'), ready: restart })[S.update.is]?.() ?? renew('look')
}
const V = {
  warm() {
    if (S.is === 'broken') return { ...V.script(), body: lead('녹음 시스템 시작 실패', `${esc(S.why)}<br>프로그램을 다시 시작한 뒤에도 같으면 설정에서 다른 모델 선택`), title: ['시작', ''] }
    return V.script()
  },
  script() { const n = here(); return { list: tracks(), label: '제목', title: [P.title, big() ? `${(n + 1).toLocaleString()} / ${P.rows.length.toLocaleString()}줄` : P.n ? `${P.n}줄` : '', (t) => { P.title = t.trim(); save(); render() }, '여기에 쓰기'], rows: true } },
}
// ---- settings: which model speaks
const busy = () => S.is === 'waking' || !!S.learn || !!booth || !!job
const models = () => `<div class=pick role=radiogroup aria-label="녹음 모델 선택">${Object.entries(MODELS).map(([m, [say, L]]) => { const on = m === S.model; return `<button class="card ${on ? 'on' : ''}" role=radio aria-checked=${on} data-do="model:${m}" ${busy() && !on ? 'disabled' : ''}><b><s></s>${m}</b><em>${say}</em>${L.map(([a, x]) => `<u>${a}</u><i>${x}</i>`).join('')}<span>${on ? S.is === 'waking' ? '준비 중' : '사용 중' : '이 모델 선택'}</span></button>` }).join('')}</div>` + (light() ? `<div class="row said"><b></b><div><strong>영어 안내말</strong><p>${S.notice ? '소리마다 맨 앞에 “컴퓨터로 만든 소리”라는 영어 안내말 약 4초' : '꺼짐. 공개할 때 컴퓨터로 만든 소리임을 직접 알리기로 동의함'}</p></div><span></span>${btn('quiet', S.notice ? '끄기' : '켜기')}</div>` : '')
async function model(m) { if (m === S.model || busy()) return; halt(); try { await post('/model', { model: m }); boot_ = true; far = 0 } catch (e) { oops(e) } await look() }
const quiet = () => { const set = async (on) => { halt(); try { await post('/notice', { on }) } catch (e) { oops(e) } await look() }; S.notice ? ask('안내말 끄기', '만든 소리를 공개할 때 컴퓨터로 만든 소리임을 직접 알리는 책임에 동의하시겠습니까?', [['동의', () => set(false)], ['취소']]) : set(true) }
// ---- new versions: the program looks once when it starts; nothing is fetched or changed before the user says so
const fetching = () => ['look', 'get', 'test'].includes(S.update?.is), UP = { '': ['확인 전', '업데이트 확인'], look: ['확인 중'], latest: ['최신 버전 사용 중', '업데이트 확인'], fail: ['확인 실패. 인터넷 연결 확인', '업데이트 확인'], new: ['', '업데이트'], get: [''], test: ['받은 버전 확인 중'], ready: ['설치 준비 완료', '다시 시작'] }
const about = () => { const u = S.update || { is: '' }, [say, key] = UP[u.is], x = { 업데이트: u.is === 'new' ? u.why || `새 버전 ${u.version}${u.what ? ' · ' + u.what : ''}` : u.is === 'get' ? `새 버전 받는 중 ${Math.round(u.p * 100)}%` : say, 버전: `${S.version} · ${S.made}` }; return TERMS[PAGES.at(-1)].map(([a, t, at_], i) => `<div class="row up"><b>${i + 1}</b><strong>${a}</strong><div>${esc(at_ ? S.places?.[at_] : x[a] ?? t)}</div>${at_ ? btn('show:' + at_, '폴더 열기') : a === '업데이트' && key ? btn('renew', key) : ''}</div>`).join('') }
const renew = async (go_) => { try { await post('/update', { do: go_ }) } catch (e) { oops(e) } await look() }
const offer = () => ask('업데이트', `새 버전(${S.update.version})으로 업데이트해드릴까요?\n\n${S.update.what || '목소리와 대본은 그대로 유지'}`, [['업데이트', () => { opts(PAGES.length - 1); renew('get') }], ['나중에']]), restart = () => ask('업데이트', '프로그램을 다시 시작해드릴까요?\n\n다시 시작하면 설치 완료. 목소리와 대본은 그대로 유지', [['다시 시작', async () => { halt(); if (P?.timer) await flush(P); renew('go') }], ['나중에']])
const set = el('dialog', { className: 'set', ariaLabel: '설정', tabIndex: -1 }); body.append(set); const opts = (p = page) => { if (!booth) { page = p; law = null } query = null; menu.hidden = true; if (!set.open) { set.show(); set.focus() } shade(); render() }, shut = () => { if (booth) return note('녹음 중', '녹음 마침을 먼저 누르기', 4); named(); set.close(); shade(); render(); aim() }
const first = () => { if (S.is === 'ready' && !S.voices.length && !rules.open) opts(ROOM) }      // nothing can be read before a voice is there
const rules = el('dialog', { className: 'pop wide' }); body.append(rules); function welcome() {      // it opens with the program until the small key is lit
  const x = cap(841, 7, 873, 39, dots[3].firstChild.innerHTML, () => rules.close()), tick = cap(36, 451, 66, 481, '<svg width=18 height=18 viewBox="0 0 18 18"><path d="M3 9.5l4 4L15 4.5" fill=none stroke=currentColor stroke-width=2.6 /></svg>', () => { wear(tick, { on: !tick.matches('.on') }); tick.ariaChecked = tick.matches('.on') }), ok = cap(674, 442, 864, 490, '확인', () => rules.close()), say = el('label', { textContent: '다시 보지 않기' })
  x.title = x.ariaLabel = '닫기'; x.classList.add('dot', 'sq'); Object.assign(tick, { role: 'checkbox', ariaLabel: '다시 보지 않기', ariaChecked: 'false' }); say.onclick = () => tick.click(); for (const [e, a, b] of [[tick, 36, 451], [ok, 674, 442]]) { e.classList.add('wk'); e.style.backgroundPosition = ''; e.style.setProperty('--x', a); e.style.setProperty('--y', b) } wear(ok, { on: 1 })
  rules.replaceChildren(el('h2', { textContent: '사용 약관' }), el('ol', { innerHTML: TERMS['사용 약관'].map(([a, t], i) => `<li><b>${i + 1}</b><strong>${a}</strong><p>${t}</p></li>`).join('') }), tick, say, ok, x); rules.onclose = () => { if (tick.matches('.on')) remember({ read: 1 }); shade(); first(); nudge() }; rules.showModal(); ok.focus()
}
let told = '', later_; const nudge = () => { const u = S.update; clearTimeout(later_); if (!['new', 'ready'].includes(u?.is) || u.why || told === u.is + u.version) return; if (query || rules.open || run || booth || S.learn || job || S.is === 'waking' || document.activeElement?.matches('input,.tx:not(:empty)')) return later_ = setTimeout(nudge, 4000); told = u.is + u.version; u.is === 'new' ? offer() : restart() }      // never in the middle of something
// getting ready: a small machine in front of the shaded page warms its five tubes while a ring turns. The strip on top still moves, folds and closes the window
let boot_ = true, far = 0; const boot = el('div', { className: 'boot', innerHTML: '<div role=progressbar aria-label="프로그램 사용 준비 중">' + '<s></s>'.repeat(5) + '<h1>프로그램 사용 준비 중<i></i></h1></div>' }); body.append(boot)
const glass = [...boot.querySelectorAll('s')]; glass.forEach((e, i) => { const x = 114 + 98 * i; e.style.setProperty('--l', (i ? x - 49 : -20) + 'px'); e.style.setProperty('--r', (i < 4 ? x + 49 : 640) + 'px') })      // five of them, warm one after the other
const warmth = () => { if (S.is === 'ready') return 1; const w = S.wake || { step: 0, since: Date.now() / 1000, secs: [9, 8, 4] }, sum = (L) => L.reduce((a, b) => a + b, 0); return (sum(w.secs.slice(0, w.step)) + Math.min(Math.max(0, Date.now() / 1000 - w.since), w.secs[w.step] * .97)) / sum(w.secs) }
function count(dt, now) { far = Math.max(far, far + (warmth() - far) * (1 - Math.exp(-dt * 14))); const n = String(Math.round(far * 100)), e = boot.firstChild; if (e.ariaValueNow !== n) e.ariaValueNow = n; glass.forEach((e, i) => { const x = clamp((far - i * .19) / .235, 0, 1), q = x * x * (3 - 2 * x); e.style.opacity = (q * (1 - .035 * (1 + Math.sin(now * .0053 + i * 2.1)) * (q > .9 ? 1 : 1.8))).toFixed(3) }) }
function shade() { const on = boot_ && !rules.open; wear(boot, { on }); set.inert = on; for (const e of stage.children) e.inert = (on || set.open) && !e.matches(on ? '.lift,.dot:not([title=설정])' : '.lift,.dot') }
function status() {
  if (note_ && performance.now() < note_[2]) return note_; if (chore) return chore; if (gone) return ['중단', '프로그램 다시 시작 필요']; if (S.is === 'broken') return ['중단', '시작 실패']
  if (booth) return booth.wait ? ['확인 중', '잠시 대기'] : mic.buf ? ['녹음 중', '다 읽은 뒤 녹음 완료 누르기'] : ['대기', '녹음 시작을 누르고 읽기']; if (S.learn) return ['목소리 학습 중', S.learn.left ? least(S.learn.left) : S.learn.step ? '배운 내용 적용' : '녹음 정리']
  if (run) return [run.src ? '재생 중' : '소리 만드는 중', `${(run.n + 1).toLocaleString()}번째 줄 · ${call(asks(P.rows[run.n]?.way))}`]
  if (job) { const { done, all, t0 } = job, left = done > 2 ? (performance.now() - t0) / 1000 / done * (all - done) : 0; return job.write ? ['저장 중', name(job.p)] : ['저장 준비 중', `${done.toLocaleString()} / ${all.toLocaleString()}줄${left > 20 ? ' · ' + least(left) : ''}`] }
  const m = P?.rows.findIndex(r => r.making); if (m >= 0) return ['소리 만드는 중', `${(m + 1).toLocaleString()}번째 줄 · ${call(asks(P.rows[m].way))}`];
  if (S.is === 'waking') return ['준비 중', '대본 작성은 지금도 가능']; return P.T.all ? [cue[1] ? '일시정지' : '대기', `${(cue[0] + 1).toLocaleString()}번째 줄 · ${call(asks(P.rows[cue[0]]?.way))}`] : ['대기', '대본 추가 또는 붙여넣기로 시작']
}

// ---- fixed parts, in the places of the picture behind them. Whatever is right of x 842 or below y 440 moves along when the page gets wider or higher, and what lies across grows
const wide = (n, x) => x > 842 ? `calc(${n}px + var(--w))` : n + 'px', tall = (n, y) => y > 440 ? `calc(${n}px + var(--h))` : n + 'px'
const put = (cls, x0, y0, x1, y1, h = '', on) => { const e = el(on ? 'button' : 'div', { className: cls, innerHTML: h }); e.style.cssText = `left:${wide(x0, x0)};top:${tall(y0, y0)};width:${wide(x1 - x0, x0 > 842 ? 0 : x1)};height:${tall(y1 - y0, y0 > 440 ? 0 : y1)}`; if (on) e.onclick = on; stage.append(e); return e }
const cap = (x0, y0, x1, y1, h, f) => { const e = put('cap', x0, y0, x1, y1, `<span class=lb>${h}</span>`, () => e.classList.contains('dim') || e.act?.()); e.act = f; e.style.backgroundPosition = `-${x0}px -${y0}px`; let t0; const up = () => { removeEventListener('pointerup', up); setTimeout(() => e.classList.remove('dn'), Math.max(0, 130 - performance.now() + t0)) }; e.onpointerdown = () => { if (e.classList.contains('dim')) return; t0 = performance.now(); e.classList.add('dn'); addEventListener('pointerup', up) }; e.onkeydown = (k) => { if ((k.key === ' ' || k.key === 'Enter') && !k.repeat && !e.classList.contains('dim')) { e.classList.add('dn'); setTimeout(() => e.classList.remove('dn'), 130) } }; return e }
const frame = (what) => post('/window', { do: what }).catch(() => { }), lift = put('lift', 0, 0, 1440, 70); lift.onpointerdown = (e) => { if (!e.button) frame('move') }; lift.ondblclick = () => frame('max')
stage.append(el('img', { className: 'logo', src: '/f/logo3.webp', alt: 'MOKSORY' }))
const slot = put('slot', 990, 21, 1212, 51, '<span>목소리</span><b></b><svg width=10 height=6><path d="M1 .5l4 4 4-4" fill=none stroke=currentColor stroke-width=1.5 /></svg>', () => { menu.hidden = !menu.hidden }), line1 = 'fill=none stroke=currentColor stroke-width='
const dots = [['<path d="M9.5 4.8L9.8 0.6A11.6 11.6 0 0 1 14.2 0.6L14.5 4.8A7.6 7.6 0 0 1 17.0 6.3L20.8 4.4A11.6 11.6 0 0 1 23.0 8.2L19.5 10.5A7.6 7.6 0 0 1 19.5 13.5L23.0 15.8A11.6 11.6 0 0 1 20.8 19.6L17.0 17.7A7.6 7.6 0 0 1 14.5 19.2L14.2 23.4A11.6 11.6 0 0 1 9.8 23.4L9.5 19.2A7.6 7.6 0 0 1 7.0 17.7L3.2 19.6A11.6 11.6 0 0 1 1.0 15.8L4.5 13.5A7.6 7.6 0 0 1 4.5 10.5L1.0 8.2A11.6 11.6 0 0 1 3.2 4.4L7.0 6.3A7.6 7.6 0 0 1 9.5 4.8zM12 8.4a3.6 3.6 0 1 0 0 7.2a3.6 3.6 0 1 0 0-7.2z" fill=currentColor fill-rule=evenodd />', '설정', () => set.open ? shut() : opts()], [`<path d="M1.5 6h9" ${line1}1.9 />`, '최소화', () => frame('min')], [`<path d="M2 2h8v8H2z" ${line1}1.9 />`, '최대화', () => frame('max')], [`<path d="M2 2l8 8M10 2l-8 8" ${line1}1.9 />`, '닫기', async () => { if (P?.timer) await flush(P); frame('close') }]].map(([h, n, f], i) => { const x = 1234 + 38 * i, e = cap(x, 21, x + 30, 51, `<svg width=${i ? 12 : 16} height=${i ? 12 : 16} ${i ? '' : 'viewBox="0 0 24 24"'}>${h}</svg>`, f); e.title = n; e.ariaLabel = n; e.classList.add('dot', 'sq'); return e })
const list = put('win list', 80, 90, 356, 798, '<header><span></span></header><div class=scroll></div>'), main = put('win main', 372, 90, 1360, 798, '<header><small></small><input maxlength=40><i></i><div class=cs></div></header><div class=scroll><div class=body></div></div>'), msg = put('win msg', 372, 814, 850, 858, '<b></b><i></i><time aria-hidden=true></time><span></span><input type=range class=seek min=0 step=any aria-label="재생 위치">'), [say, more, time, answers, seek] = msg.children
const adds = [[80, 213], [223, 356]].map(([a, b]) => { const e = cap(a, 814, b, 858, ''); e.classList.add('half'); return e }), title = main.querySelector('input'), side = main.querySelector('header i'), cols = main.querySelector('header .cs'), sheet = main.querySelector('.body'); let items = [], shownPad = null
for (const [k, [t]] of Object.entries(KINDS)) cols.append(el('button', { className: 'h', title: `모든 줄의 ${t} 한 번에 바꾸기`, textContent: t, onclick: (e) => choose(null, k, e.currentTarget) }))
msg.role = 'status'; title.onchange = () => title.done?.(title.value); title.onkeydown = (e) => { if (e.key === 'Enter') title.blur() }; list.onclick = (e) => { const i = e.target.closest('.item')?.dataset.i; if (i === undefined) return; const k = items[i]; e.target.closest('u') ? k.x() : k.f() }
// the settings: list, heading, contents, and a foot with a word in the middle and keys on both sides
const nav = el('nav', { className: 'win' }), head = el('header'), bar = el('div', { className: 'bar' }), leaf = el('div', { className: 'scroll' }), mike = el('div', { className: 'mike', innerHTML: '<b>마이크 소리</b><u></u>' }), feet = ['left', 'hint', 'right'].map(className => el('div', { className })), foot = el('footer', {}, ...feet), cross = (n, f) => { const e = cap(1178, 12, 1214, 48, dots[3].firstChild.innerHTML, f); e.title = e.ariaLabel = n; e.classList.add('dot', 'sq'); return e }; let leafOf = null
nav.ariaLabel = '설정 목록'; feet[1].role = 'status'; set.append(el('h2', { textContent: '설정' }), nav, el('section', { className: 'win' }, head, bar, leaf, mike, foot), cross('설정 닫기', () => shut()))
set.addEventListener('click', (e) => { const d = e.target.closest('[data-do]')?.dataset.do; if (!d) return; const [k, x] = d.split(':'), was = naming; named(); if (!was || k !== 'name') DO[k](x) })
function drawSet() {
  const w = sheets(), had = document.activeElement?.dataset?.do, say = note_ && performance.now() < note_[2] ? note_ : chore, of = `${page} ${law?.name} ${!!booth}`
  html(nav, PAGES.map((t, i) => `<button data-do="page:${i}" class="${i === page ? 'on' : ''}" ${booth && i !== page ? 'disabled' : ''}>${t}</button>`).join('')); html(head, `<b>${esc(w.head[0])}</b><i>${esc(w.head[1] || '')}</i>`); leaf.className = 'scroll ' + (w.cls || 'doc')
  html(leaf, w.body); [w.left, say ? `<b>${esc(say[0])}</b> ${esc(say[1])}` : w.hint, w.right].forEach((h, i) => html(feet[i], h || '')); foot.hidden = !(w.left || w.hint || w.right || say); mike.hidden = !booth
  if (leafOf !== of) { leafOf = of; leaf.scrollTop = 0; leaf.querySelector('.vo.on')?.scrollIntoView({ block: 'nearest' }) } bar.style.width = `${(w.p || 0) * 100}%`; const go = leaf.querySelector('.vo u b'); if (go) go.style.width = `${S.learn.step / S.learn.all * 100}%`
  if (had && !document.activeElement?.dataset?.do) (set.querySelector(`[data-do="${had}"]:not(:disabled)`) || set).focus({ preventScroll: true })      // a key that was drawn anew keeps the cursor
}
// the level meter lies across the title bar: a lit scale, and a pointer that travels along it. SC: decibels, and where they stand from 0 to 100
const SC = [[-40, 0], [-20, 5], [-10, 19], [-7, 28], [-5, 37], [-3, 48], [-2, 56], [-1, 65], [0, 74], [1, 83], [2, 91], [3, 98]], lean = (d) => { const i = SC.findIndex(s => s[0] > d); if (i < 1) return i ? 100 : 0; const [a, b] = [SC[i - 1], SC[i]]; return a[1] + (b[1] - a[1]) * (d - a[0]) / (b[0] - a[0]) }, X = (d) => 46 + 3.36 * lean(d)
const vu = el('div', { className: 'vu', role: 'img', ariaLabel: '소리 크기', innerHTML: `<svg width=394 height=26><path class=hot d="M${X(0)} 22.5H${X(3)}"/><path d="M${X(-20)} 22.5H${X(0)}"/>${[[-20, -10, 2], [-10, -5, 1], [-5, 3, .5]].flatMap(([a, b, s]) => Array.from({ length: (b - a) / s + 1 }, (_, i) => a + i * s)).map(d => { const big = SC.some(s => s[0] === d); return `<path class="${d > 0 ? 'hot' : ''}" d="M${X(d)} 23V${big ? 14.5 : 18.5}"/>${big ? `<text class="${d > 0 ? 'hot' : ''}" x=${X(d)} y=11>${Math.abs(d)}</text>` : ''}` }).join('')}<text class=vn x=22 y=17.5>VU</text></svg><u></u><s></s>` }), needle_ = vu.children[1], veil = vu.lastChild; stage.append(vu)
const has = (w) => !ways().length || ways().includes(w); let later
function alter(r, k, v) {      // one line, or all of them when r is null
  const p = P, R = r ? [r] : [...p.rows], old = R.map(x => x[k]), lay = (f) => {
    const c = P.rows[here()], was = val(c, 'pace'); R.forEach((x, i) => x[k] = f(i)); save(p); if (p !== P) return; const q = was / val(c, 'pace')
    if (k === 'way') { if (!run && R.includes(c)) cue[1] = 0 } else if (run) R.includes(c) && play(run.n, (run.src ? ctx.currentTime - run.t0 : run.off) * q, run.one); else cue[1] *= q
    render(); settle()
  }
  if (R.every(x => val(x, k) === v)) return; query = null; lay(() => v); if (R.length > 1) ask('모든 줄 변경 완료', `${KINDS[k][0]} · ${word(R[0], k)}`, [['되돌리기', () => lay(i => old[i])], ['닫기']], 9)
}
function choose(r, k, cell) {      // the small list that opens under a cell, or under the name of a column for all lines
  if (!picker.hidden && picker.at === cell) return picker.hidden = true; const now = r || P.rows.every(x => val(x, k) === val(P.rows[0], k)) ? val(r || P.rows[0], k) : null
  if (r && !run && P.rows[cue[0]] !== r) cue = [P.rows.indexOf(r), 0]; menu.hidden = true; render(); picker.at = cell; picker.replaceChildren(...KINDS[k][1].filter(x => k !== 'way' || has(x[0])).map(([v, t]) => el('p', { className: v === now ? 'on' : '', tabIndex: 0, role: 'button', onclick: () => { picker.hidden = true; alter(r, k, v) } }, t))); picker.hidden = false
  const q = cell.getBoundingClientRect(), s = stage.getBoundingClientRect(), h = picker.offsetHeight, y = (q.bottom - s.top) / zoom + 6; picker.style.left = ((q.left + q.right) / 2 - s.left) / zoom - picker.offsetWidth / 2 + 'px'; picker.style.top = (y + h < innerHeight / zoom - 12 ? y : (q.top - s.top) / zoom - h - 6) + 'px'; picker.querySelector('.on')?.focus({ preventScroll: true })
}
const settle = () => { clearTimeout(later); later = setTimeout(() => { if (run && !fresh(P.rows[run.n])) play(run.n, 0, run.one) }, 450) }
// the eight keys beside the display: moving about, lines, sound
const press = {
  prev: () => hop(-1), play: () => { if (!run) resume() }, pause: () => halt(), next: () => hop(1), add: addLine, drop: dropLine, save: saving,
  make: async () => { halt(); const i = cue[0]; try { await make(P.rows[i]); play(i, 0, true) } catch (e) { oops(e) } }
}, keys = Object.fromEntries([['prev', '이전', 'M3 3h3v14H3zM20 3v14L7.5 10z'], ['play', '재생', 'M6 2.5v15L20 10z'], ['pause', '일시정지', 'M5.5 3h4.5v14H5.5zM14 3h4.5v14H14z'], ['next', '다음', 'M21 3h-3v14h3zM4 3v14l12.5-7z'], ['add', '줄 추가', 'M10.5 3h3v5.5H19v3h-5.5V17h-3v-5.5H5v-3h5.5z'], ['drop', '줄 삭제', 'M5 8.5h14v3H5z'], ['make', '만들기', 'M9.5 2l2.3 6.2 6.2 2.3-6.2 2.3L9.5 19l-2.3-6.2L1 10.5l6.2-2.3zM19 0l1.3 3.7L24 5l-3.7 1.3L19 10l-1.3-3.7L14 5l3.7-1.3z'], ['save', '저장', 'M10.3 1h3.4v7.5h4.6L12 14.6 5.7 8.5h4.6zM3 16.4h18v2.8H3z']].map(([k, n, d], i) => { const x = 868 + 59 * i + 12 * (i > 3) + 12 * (i > 5), e = cap(x, 814, x + 55, 858, `<svg viewBox="0 0 24 20"><path d="${d}"/></svg>`, press[k]); e.title = e.ariaLabel = n; return [k, e] }))
async function sample() { chore = ['소리 만드는 중', mine().name]; render(); try { const t = await post('/say', { text: `안녕하십니까. ${mine().name}입니다.`, way: ways()[0] }), b = await load(t), s = new AudioBufferSourceNode(ctx, { buffer: b }); ctx.resume(); s.connect(ana); s.start() } catch (e) { oops(e) } chore = null; render() }
const menu = put('menu', 926, 58, 1212, 250); menu.hidden = true; menu.style.height = 'auto'; const picker = put('menu', 0, 0, 196, 0); picker.hidden = true; picker.style.height = 'auto'; picker.style.width = 'max-content'; addEventListener('pointerdown', (e) => { if (!picker.contains(e.target) && !e.target.closest?.('.c,.h')) picker.hidden = true; if (!menu.hidden && !menu.contains(e.target) && !slot.contains(e.target)) menu.hidden = true })
for (const [e, s, c] of [['n', 'left:18px;right:18px;top:0;height:5px', 'ns'], ['s', 'left:18px;right:18px;bottom:0;height:6px', 'ns'], ['w', 'top:18px;bottom:18px;left:0;width:6px', 'ew'], ['e', 'top:18px;bottom:18px;right:0;width:6px', 'ew'], ['nw', 'left:0;top:0;width:18px;height:18px', 'nwse'], ['se', 'right:0;bottom:0;width:18px;height:18px', 'nwse'], ['ne', 'right:0;top:0;width:18px;height:18px', 'nesw'], ['sw', 'left:0;bottom:0;width:18px;height:18px', 'nesw']]) { const d = el('div', { className: 'pull' }); d.style.cssText = `${s};cursor:${c}-resize`; d.onpointerdown = () => frame(e); body.append(d) }

function go(m) { mode = m; query = null; menu.hidden = true; render() }
// ---- a question: a small machine of its own over the page. The lit key is the safe one, and Enter and Esc press what they should
const pop = el('dialog', { className: 'pop' }); body.append(pop); pop.onclose = () => { if (!pop.q || pop.open) return; const f = pop.q.answers.at(-1)[1]; pop.q = query = null; f?.(); render() }
function popup(q) {
  if (!q) { if (pop.q) { pop.q = null; pop.close() } return } if (pop.q === q) return; const n = q.answers.length, X = n === 3 ? [[36, 192], [202, 358], [368, 524]] : [[36, 275], [285, 524]], safe = /삭제|종료|중단|끄기/.test(q.b) ? n - 1 : 0, [big, small = ''] = q.i.split('\n\n'); pop.q = q; pop.style.setProperty('--n', n - 2); const x = cap(501, 7, 533, 39, dots[3].firstChild.innerHTML, () => pop.close()); x.title = x.ariaLabel = '닫기'; x.classList.add('dot', 'sq')
  const keys = q.answers.map(([t, f], k) => { const e = cap(X[k][0], 222, X[k][1], 270, t, () => { query = null; render(); f?.() }); e.style.backgroundPosition = ''; e.style.setProperty('--x', X[k][0]); wear(e, { pk: 1, on: k === safe }); return e })
  pop.replaceChildren(el('h2', { textContent: q.b }), el('div', {}, ...big.split('\n').map(t => el('p', { textContent: t })), el('small', { textContent: small })), ...keys, x); if (!pop.open) pop.showModal(); keys[safe].focus()
}
// ---- drawing
const seen = new Map(), html = (e, h) => { if (seen.get(e) !== h) { seen.set(e, h); e.innerHTML = h; return true } }, label = (e, h) => { if (e.firstChild.textContent !== h) e.firstChild.textContent = h }, wear = (e, o) => { for (const k in o) e.classList.toggle(k, !!o[k]) }; let shownRows = []
function draw(v, q) {
  items = v.list.items; html(list.querySelector('span'), v.list.head); if (html(list.querySelector('.scroll'), items.map((k, i) => `<div class="item ${k.on ? 'on' : ''} ${k.sub ? 'sub' : ''}" data-i=${i} tabindex=0 role=button><div>${esc(k.a)}</div>${k.b ? `<i>${esc(k.b)}</i>` : ''}${k.x ? '<u title="삭제">✕</u>' : ''}</div>`).join(''))) list.querySelector('.sub.on')?.scrollIntoView({ block: 'nearest' })
  const edit = v.title[2]; html(title.previousSibling, v.label || ''); title.ariaLabel = v.label || '제목'; title.placeholder = v.title[3] || ''; title.readOnly = !edit; title.done = edit; title.tabIndex = edit ? 0 : -1; if (document.activeElement !== title && title.value !== v.title[0]) title.value = v.title[0]; if (side.textContent !== v.title[1]) side.textContent = v.title[1]; cols.hidden = !v.rows
  sheet.className = 'body ' + (v.rows ? big() ? 'much' : '' : v.cls || ''); if (!v.rows && html(sheet, v.body)) { sheet.parentNode.scrollTop = 0; shownPad = null; shownRows = [] }
  const [m, i] = q ? [q.b, q.i] : status(); html(say, esc(m)); if (html(more, esc(i))) more.className = i.length > 30 ? 'two' : ''; html(answers, q ? q.answers.map(([t], k) => `<button data-k=${k}>${t}</button>`).join('') : ''); wear(msg, { words: q || note_ && performance.now() < note_[2] || chore || job && !run || !P.T.all })
  adds.forEach((e, k) => { [, e.act] = v.list.add[k]; label(e, v.list.add[k][0]) })
}
function render() {
  if (!P) return; if (query && performance.now() > query.end) query = null; P.T = track(); P.secs = P.T.all; for (const p of pads) if (p.n === undefined) { const L = p.rows.filter(r => !mute(r)); p.n = L.length; p.secs = L.reduce((t, r) => t + (cur(r)?.secs ?? guess(r.text)) / val(r, 'pace') + gap(r), 0) }
  if (P.id && big() && keep.pos?.[P.id] !== here()) remember({ pos: { ...keep.pos, [P.id]: here() } })
  const v = V[mode](), live = ready() && mode !== 'warm' && !booth && !S.learn
  popup(query?.end === Infinity ? query : null); draw(v, query?.end < Infinity ? query : null)
  if (v.rows) {
    const L = P.rows.map(lineNode), H = here(), lots = big(); if (shownPad !== P || L.length !== shownRows.length || L.some((e, i) => shownRows[i] !== e)) { sheet.replaceChildren(...L); seen.delete(sheet); if (shownPad !== P) sheet.parentNode.scrollTop = 0; shownPad = P; shownRows = L }
    P.rows.forEach((r, i) => { const on = i === H, busy = !!r.making, sing = !!(on && run?.src), u = lots && P.rows[i - 1], w = Object.keys(KINDS).map(k => [word(r, k), u && val(u, k) === val(r, k) || word(r, k) === '보통']), k = `${i} ${w} ${on} ${busy} ${sing} ${r.at} ${r.takes.length}`; if (r.k === k) return; r.k = k; const [n, , tk, K] = r.li.children; n.textContent = i + 1; w.forEach(([t, same], j) => { const e = K.children[j]; e.textContent = t; wear(e, { same }) }); tk.hidden = r.takes.length < 2; tk.textContent = `${r.at + 1}/${r.takes.length}`; wear(r.li, { on, busy, sing }) })      // only the lines that changed are touched
  }
  if (set.open) drawSet()
  wear(dots[0], { on: set.open, latch: set.open }); dots.slice(1).forEach(e => wear(e, { dim: S.frame === false }))
  const r = P.rows[here()], off = { add: false, drop: P.rows.length < 2 && !r?.text, make: !live || !r || mute(r) || !!r.making }, lit = { play: run, save: job }; for (const k in keys) wear(keys[k], { dim: off[k] ?? !live, on: lit[k], latch: lit[k] })
  label(slot, '목소리'); slot.children[1].textContent = (mine() || S.is !== 'ready' && S.voices[0])?.name || '없음'; html(menu, S.voices.map(k => `<p data-v=${k.id} class=${k.id === S.voice ? 'on' : ''} tabindex=0 role=button><span>${esc(k.name)}</span><i>${k.id === S.voice ? '사용 중' : k.taught ? '학습 완료' : '학습 전'}</i></p>`).join('') || '<p class=none>목소리는 설정에서 녹음</p>')      // here a voice is only chosen
}
menu.onclick = (e) => { const p = e.target.closest('p'); if (!p) return; menu.hidden = true; if (p.dataset.v && ready()) pick(p.dataset.v) }
for (const e of [list, set, menu, picker]) e.addEventListener('keydown', (k) => { if ((k.key === 'Enter' || k.key === ' ') && k.target.matches('[role=button]')) { k.preventDefault(); k.target.click() } })
for (const t of ['wheel', 'pointerdown']) main.addEventListener(t, (e) => { if (e.target.closest('.scroll')) hands = performance.now() + 5000; if (t === 'wheel') picker.hidden = true }, { passive: true })
function aim() { const r = P?.rows[here()]; if (mode === 'script' && !run && r && !r.text && r.x?.isConnected && !body.matches('.keys') && !document.activeElement?.matches('input,.tx') && !document.querySelector('dialog[open],.boot.on')) r.x.focus({ preventScroll: true }) }      // an empty line always has the cursor
addEventListener('click', () => setTimeout(aim)); addEventListener('focus', aim)

// ---- every frame: time, meter
let last = 0, needle = 0, dragging = 0; const wave = new Float32Array(2048)
function gauge() { const q = place(), t = `${clock(q.t)} / ${clock(q.all)}`, p = (q.t / (q.all || 1) * 100).toFixed(2) + '%'; if (seek.p !== p + t) { seek.p = p + t; time.textContent = seek.ariaValueText = t; seek.style.setProperty('--p', p); if (!dragging) { seek.max = q.all; seek.value = q.t } } if (run?.src) sing(P.rows[run.n], q.f) }
function tick(now) {
  requestAnimationFrame(tick); const dt = Math.min(.05, (now - last) / 1000 || 0), a = mic?.ana || ana; last = now; if (P) gauge(); if (boot_) count(dt, now); a.getFloatTimeDomainData(wave); let s = 0; for (const x of wave) s += x * x; needle += (lean(20 * Math.log10(Math.max(1e-6, Math.sqrt(s / 2048)) / .14)) - needle) * (1 - Math.exp(-dt * 13)); needle_.style.transform = `translateX(${(needle * 3.36).toFixed(2)}px)`; if (booth) mike.style.setProperty('--p', needle.toFixed(1) + '%')
}
seek.oninput = () => { if (mode !== 'script' || !P.T.all) return; const was = run ? 2 : 1, t = Math.min(+seek.value, P.T.all), n = Math.max(0, P.T.a.findLastIndex(([s, d]) => d && s <= t)); halt(); dragging ||= was; cue = [n, clamp(t - P.T.a[n][0], 0, P.T.a[n][1] * .98)]; render() }
seek.onchange = () => { const d = dragging; dragging = 0; hands = 0; follow(cue[0], true); if (d === 2) resume() }
msg.onclick = (e) => { const f = query?.answers[e.target.dataset.k]?.[1]; if (e.target.dataset.k) { query = null; render(); f?.() } }
let zoom = 1; const fit = () => {      // up to 1368 x 900 everything shrinks and grows together; the window is as round as the frame sunk into it, 10, and never less than the 8 that Windows cuts off; in a bigger window keys and letters grow only a little, and the script gets the room
  const b = Math.min(innerWidth / 1368, innerHeight / 900); zoom = b > 1 ? 1 + (b - 1) * .27 : b; const w = Math.max(0, Math.ceil(innerWidth / zoom - 1368)), full = innerWidth >= screen.availWidth && innerHeight >= screen.availHeight, h = Math.max(0, Math.ceil(innerHeight / zoom - 900))
  stage.style.transform = `scale(${zoom}) translateX(-36px)`; stage.style.setProperty('--w', w + 'px'); stage.style.setProperty('--h', h + 'px'); for (const [k, v] of [['--k', zoom], ['--r', (full ? 0 : Math.max(8, 10 * zoom)) + 'px']]) document.documentElement.style.setProperty(k, v)
}; onresize = fit

// ---- keyboard, files
addEventListener('keydown', (e) => { if (e.key === 'Tab') body.classList.add('keys') }, true)      // the ring around a key is for people who walk with Tab
addEventListener('pointerdown', () => { body.classList.remove('keys'); if (note_) { note_ = null; render() } }, true)   // a notice has been read once the hand moves on
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !(menu.hidden && picker.hidden)) { menu.hidden = picker.hidden = true; return } if (set.open && !document.querySelector('.pop[open],.boot.on') && !e.repeat) { if (e.key === 'Escape') { e.preventDefault(); naming ? named(false) : shut() } else if (e.key === 'Enter' && e.target.matches('.vo input')) { e.preventDefault(); named() } else if (e.code === 'Space' && booth) { e.preventDefault(); record() } } if (document.querySelector('dialog[open],.boot.on') || e.target.matches('input:not(.seek),.tx') || e.repeat) return; if (e.code === 'Space') { e.preventDefault(); run ? halt() : keys.play.classList.contains('dim') || press.play() } else if (e.key === 'Escape') { if (query) { const f = query.answers.at(-1)[1]; query = null; f?.(); render() } else halt() } }, true)
$('#file').onchange = (e) => { addFile(e.target.files[0]); e.target.value = '' }; addEventListener('dragover', (e) => { e.preventDefault(); body.classList.add('over') }); addEventListener('dragleave', (e) => { if (!e.relatedTarget) body.classList.remove('over') }); addEventListener('drop', (e) => { e.preventDefault(); body.classList.remove('over'); if (!set.open) addFile(e.dataTransfer.files[0]) }); addEventListener('paste', async (e) => { const t = e.clipboardData?.getData('text/plain'); if (!t?.trim() || mode !== 'script' || e.target.closest?.('input,.tx') || document.querySelector('dialog[open],.boot.on')) return; try { addPad(await read(t)) } catch (e) { oops(e) } }); addEventListener('contextmenu', (e) => { if (!e.target.matches('input,.tx,pre')) e.preventDefault() })

// ---- what the program is doing
async function look() {
  const was = S; S = await get('/state'); if (was.learn && !S.learn) S.why ? note('학습 실패', S.why) : note('학습 완료', '배운 목소리로 바로 사용 가능');
  if (boot_ && S.is !== 'waking') { const end = () => { boot_ = false; shade(); if (S.is === 'ready' && mode === 'warm') { go('script'); first() } aim() }; S.is === 'ready' && far ? setTimeout(end, 700) : end() } shade()
  veil.style.opacity = S.is === 'ready' ? 0 : S.is === 'waking' ? .6 : .75; nudge(); render(); if (!watching && (S.is === 'waking' || S.learn || fetching())) { watching = true; setTimeout(() => { watching = false; look().catch(() => { }) }, 700) }
}
const es = new EventSource('/alive'); es.onmessage = (e) => { if (e.data === 'close') ask('종료 확인', '프로그램을 종료해드릴까요?\n\n' + (S.learn ? '학습 중. 종료하면 학습 내용이 사라짐' : booth ? '녹음 중. 지금까지 녹음한 줄은 저장됨' : '저장 중. 종료하면 중단되며, 만들어 둔 소리는 남음'), [['종료', () => frame('quit')], ['계속 사용']]) }; es.onerror = () => { gone = true; S.is = 'broken'; halt(); render() }; es.onopen = () => { if (gone) location.reload() }
await Promise.all(['500 20px F1', '600 20px F1', '600 40px N'].map(f => document.fonts.load(f, '가0').catch(() => { }))); fit(); [pads, laws, { text: order }] = await Promise.all([get('/pads'), get('/laws'), get('/order')]); P = pads.find(p => p.id === keep.pad) || pads[0]; if (!P) { P = { title: '', made: Date.now() / 1000, rows: [blank()] }; pads.push(P) } for (const p of pads) if (!p.rows.length) p.rows.push(blank())
if (keep.speed) { const v = KINDS.pace[1].reduce((a, [b]) => Math.abs(b - keep.speed) < Math.abs(a - keep.speed) ? b : a, 1); if (v !== 1) for (const p of pads) { for (const r of p.rows) r.pace ??= v; if (p.id) save(p) } } delete keep.eq; delete keep.speed; remember({})      // up to 3.9 one lever set the pace of everything
cue = [clamp(keep.pos?.[P.id] ?? 0, 0, P.rows.length - 1), 0]
if (!keep.read) welcome(); await look(); follow(cue[0], true); if (S.back) note('업데이트 실패', '이전 버전으로 되돌림', 15); else if (keep.version && keep.version !== S.version) note('업데이트 완료', `버전 ${S.version}`, 15); remember({ version: S.version }); requestAnimationFrame(tick); document.documentElement.dataset.on = 1
