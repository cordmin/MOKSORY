import { strip } from './strip.js'
const $ = (s) => document.querySelector(s), stage = $('#stage'), body = document.body, el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e }, esc = (s) => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), wait = (ms) => new Promise(r => setTimeout(r, ms)), clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const keep = JSON.parse(localStorage.getItem('기억') || '{}'), remember = (o) => localStorage.setItem('기억', JSON.stringify(Object.assign(keep, o)))
const answer = async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.why || '처리 실패'); return j }, get = async (u) => answer(await fetch(u)), post = async (u, d) => answer(await fetch(u, { method: 'POST', body: d instanceof Blob || ArrayBuffer.isView(d) ? d : JSON.stringify(d) }))
const WAYS = ['담백하게', '이야기하듯', '신나게', '진지하게', '따뜻하게'], HOW = { 담백하게: '차분하게, 설명하는 느낌', 이야기하듯: '친한 친구에게 이야기하는 느낌', 신나게: '크고 들뜬 느낌', 진지하게: '낮고 느린 느낌', 따뜻하게: '다정하게 말을 거는 느낌' }, CALL = { 담백하게: '담백', 이야기하듯: '대화', 신나게: '흥분', 진지하게: '진지', 따뜻하게: '온화' }      // kept under the old names in every saved voice and script
const MODELS = { 고품질: ['녹음을 학습해 발음과 말버릇까지 재현', [['준비', '녹음 후 학습 약 5분'], ['속도', '1분 분량에 약 30초'], ['컴퓨터', '엔비디아 그래픽카드 12GB, 메모리 16GB 이상']]], 가벼움: ['학습 없이 녹음을 본떠 바로 읽기', [['준비', '녹음 후 바로 사용'], ['속도', '컴퓨터 성능에 따라 1분 분량에 25초~3분'], ['컴퓨터', '메모리 8GB 이상인 보통 컴퓨터']]] }
const TERMS = { '녹음 모델 선택': null, '목소리 녹음': null, '사용 약관': [['비용', '이 프로그램은 무료이며, 사용료를 받지 않습니다.'], ['책임', '만든 소리의 사용에 대한 책임은 사용자에게 있습니다.'], ['만든 소리의 표시', '만든 소리를 널리 공개할 때에는 컴퓨터로 만든 목소리임을 함께 밝힙니다.'], ['금지하는 사용', '다른 사람인 것처럼 속이거나, 사기·명예훼손 등 남에게 피해를 주는 일에 사용할 수 없습니다.'], ['책과 문서의 저작권', '다른 사람이 쓴 글로 만든 소리는 혼자 들을 때만 사용하며, 공개하려면 저작권자의 허락을 받습니다.'], ['본인 목소리만 사용', '사용자 본인의 목소리만 녹음하고 사용합니다. 다른 사람의 목소리와 녹음 파일은 사용할 수 없습니다.']], '라이선스': null, '목소리 보관 안내': [['보관 장소', '녹음과 학습한 목소리는 이 컴퓨터 안에만 저장됩니다. 인터넷으로 보내지 않습니다.'], ['삭제', '설정의 목소리 녹음에서 목소리를 삭제하면 녹음과 학습 내용이 함께 휴지통으로 이동합니다.'], ['인터넷 사용', '새 버전이 있는지 확인하고 받을 때에만 인터넷을 사용합니다. 목소리와 글은 보내지 않습니다.']], '프로그램 정보': [['이름', 'MOKSORY (목소리 생성 장치)'], ['버전', ''], ['업데이트', ''], ['소리 저장 위치', '', 'sounds'], ['대본·목소리 위치', '', 'home']] }, PAGES = Object.keys(TERMS), ROOM = 1
const least = (s) => `약 ${s > 90 ? Math.round(s / 60) + '분' : Math.max(1, Math.round(s / 10)) * 10 + '초'} 남음`, clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, long = (s) => { const m = Math.round(s / 60); return s < 90 ? `${Math.round(s)}초` : m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}` }

// ---- what the page knows
let S = { is: 'waking', voices: [], voice: null }, mode = 'warm', page = 0, law = null, laws = [], pads = [], P = null, run = null, chore = null, booth = null, mic = null, lines = null
let query = null, note_ = null, show = null, watching = false, gone = false, cue = [0, 0]
const mine = () => S.voices.find(v => v.id === S.voice), light = () => S.model === '가벼움', tag = () => `${S.voice}.${light() ? '가벼움' + (S.notice ? '+' : '') : mine()?.taught || 0}`,      // the voice, and the model or when it last learned: other sounds are made anew
  ways = () => mine()?.ways || [], asks = (w) => ways().includes(w) ? w : ways()[0] || w, ready = () => S.is === 'ready' && !!mine()
const ask = (b, i, answers, secs = 0) => { query = { b, i, answers, end: secs ? performance.now() + secs * 1000 : Infinity }; if (secs) setTimeout(render, secs * 1000 + 50); render() }, note = (b, i, secs = 9) => { note_ = [b, i, performance.now() + secs * 1000]; setTimeout(render, secs * 1000 + 50); render() }, oops = (e) => note('안내', e.message)

// ---- sound: two tone knobs, then the level meter
const ctx = new AudioContext(), eq = [['lowshelf', 220], ['highshelf', 4500]].map(([type, frequency], i) => new BiquadFilterNode(ctx, { type, frequency, gain: keep.eq?.[i] ?? 0 })), ana = new AnalyserNode(ctx, { fftSize: 2048 }), amp = new GainNode(ctx); [amp, ...eq, ana].reduce((a, b) => a.connect(b)).connect(ctx.destination)
let speed = keep.speed ?? 1; const held = [], gains = () => eq.map(e => Math.round(e.gain.value))
async function load(t) { const k = speed; if (t.buf && t.k === k) return t.buf; const r = await fetch(`/wav?id=${encodeURIComponent(t.id)}&speed=${k}`); if (!r.ok) throw new Error((await r.json()).why); const b = await ctx.decodeAudioData(await r.arrayBuffer()); t.buf = b; t.k = k; if (!held.includes(t)) held.push(t); if (held.length > 24) delete held.shift().buf; return b }
const guess = (s) => .35 + ((s.match(/[가-힣]/g)?.length || 0) + .5 * (s.match(/[A-Za-z0-9]/g)?.length || 0)) / 5.6 + .25 * (s.match(/[,.!?…]+\s/g)?.length || 0)      // seconds, before it is made

// ---- scripts: every text is one, from a single line to a whole book
const blank = (way = ways()[0] || WAYS[0]) => ({ text: '', way, at: -1, takes: [] }), cur = (r) => r.takes[r.at], mute = (r) => !/[가-힣A-Za-z0-9]/.test(r.text), gap = (r) => r.end ? .75 : .4, big = () => P.rows.length > 40, here = () => run?.n ?? cue[0], heads = () => P.rows.flatMap((r, i) => r.h && !mute(r) ? [i] : [])
const name = (p) => p.title || p.rows.find(r => r.text.trim())?.text.trim().split('\n')[0].match(/^.{1,22}(?=\s|$)|^.{22}/)[0].replace(/[\s.,!?…]+$/, '') || '새 대본'
const fits = (t, r) => t && t.text === r.text.trim() && t.way === asks(r.way) && t.voice === tag(), fresh = (r) => { if (!fits(cur(r), r)) { const i = r.takes.findLastIndex(t => fits(t, r)); if (i < 0) return false; r.at = i } return true }
const save = (p = P) => { clearTimeout(p.timer); p.timer = setTimeout(() => flush(p), 300) }, plain = (p) => ({ id: p.id, made: p.made, title: p.title, rows: p.rows.map(r => ({ text: r.text, way: r.way || '', h: r.h, end: r.end, at: r.at, takes: r.takes.map(({ id, text, way, voice, secs }) => ({ id, text, way, voice, secs })) })) })
const flush = (p) => { clearTimeout(p.timer); return p.going = (p.going || Promise.resolve()).then(() => p.gone ? null : post('/pad', plain(p))).then(j => { if (j) { p.id = j.id; p.made = j.made; if (p === P) remember({ pad: p.id }) } }).catch(oops) }
function make(r, p = P) {                // one new take; a line that is being made is not asked for twice
  if (r.making) return r.making; const text = r.text.trim(), way = asks(r.way), voice = tag()
  r.making = post('/say', { text, way }).then(t => { r.takes.push({ ...t, text, way, voice }); r.at = r.takes.length - 1; save(p) }).finally(() => { r.making = null; render() }); render(); return r.making
}
async function lineBuf(r, again = true) { for (let i = 0; i < 4 && !fresh(r); i++) await make(r); try { return await load(cur(r)) } catch (e) { if (!again) throw e; r.takes.splice(r.at, 1); r.at = r.takes.length - 1; return lineBuf(r, false) } }
function lineNode(r) {
  if (r.li) return r.li; const x = r.x = el('div', { className: 'tx', contentEditable: 'plaintext-only', spellcheck: false, textContent: r.text, role: 'textbox', ariaLabel: '읽을 글' }), n = () => P.rows.indexOf(r); x.dataset.hint = '읽을 글 쓰기'
  x.oninput = () => { r.text = x.textContent; if (r.text === '' || r.text === '\n') { x.replaceChildren(); r.text = '' } if (cue[0] === n()) cue[1] = 0; save(); render() }; x.onfocus = () => { if (r.sung !== undefined) { r.sung = undefined; x.textContent = r.text } if (!run && cue[0] !== n()) { cue = [n(), 0]; render() } }
  x.onpaste = (e) => { const t = e.clipboardData.getData('text/plain'); if (t.trim().includes('\n') || t.length > 160) { e.preventDefault(); pour(t, r) } }
  const tk = el('button', { className: 'tk', title: '만든 소리 고르기', onclick: (e) => { e.stopPropagation(); r.at = (r.at + 1) % r.takes.length; const t = cur(r); r.text = x.textContent = t.text; r.way = t.way; save(); play(n(), 0, true) } })
  return r.li = el('div', { className: r.h ? 'row head' : 'row', onclick: (e) => { if (!run) { cue = [n(), 0]; render() } else if (e.target !== x) play(n()) } }, el('b'), x, tk, el('i'))
}
function sing(r, f) {                    // words already spoken are brighter; f undefined puts the plain text back
  if (!r.x || document.activeElement === r.x) return; const w = r.text.split(/(?<=\s)/), k = f === undefined ? undefined : Math.round(w.length * f); if (k === r.sung) return; r.sung = k
  if (k === undefined) r.x.textContent = r.text; else r.x.replaceChildren(el('em', { textContent: w.slice(0, k).join('') }), w.slice(k).join(''))
}
function openPad(p) { halt(); P = p; cue = [clamp(keep.pos?.[p.id] ?? 0, 0, p.rows.length - 1), 0]; remember({ pad: p.id }); go('script'); follow(cue[0], true) }
function newPad() { const p = { title: '', made: Date.now() / 1000, rows: [blank()] }; pads.unshift(p); openPad(p) }
function dropPad(p) { ask('대본 삭제', `“${name(p)}”\n삭제해드릴까요?\n\n지운 대본은 휴지통에 보관`, [['삭제', () => { halt(); shred(p); if (P === p) pads.length ? openPad(pads[0]) : newPad(); render() }], ['취소']]) }
function shred(p) { p.gone = true; clearTimeout(p.timer); pads = pads.filter(x => x !== p); if (p.id) { if (keep.pos) delete keep.pos[p.id]; post('/remove', { pad: p.id }).catch(oops) } }
function addLine() { const i = P.rows.length ? here() : -1, r = blank(P.rows[i]?.way); P.rows.splice(i + 1, 0, r); if (!run) cue = [i + 1, 0]; if (mode === 'warm') go('script'); save(); render(); r.x.focus(); r.li.scrollIntoView({ block: 'nearest' }) }
function dropLine() { halt(); const p = P, i = cue[0], r = p.rows[i], lone = p.rows.length === 1; p.rows.splice(i, 1, ...(lone ? [blank(r.way)] : [])); cue = [Math.min(i, p.rows.length - 1), 0]; save(); if (r.text.trim()) ask('줄 삭제 완료', r.text.trim().slice(0, 40), [['되돌리기', () => { p.rows.splice(i, lone ? 1 : 0, r); if (p === P) cue = [i, 0]; save(p); render() }], ['닫기']], 9); render() }

// ---- texts from outside: a file, something pasted, or the form after it was saved
const laid = (j) => j.rows.map(r => ({ ...blank(r.way || undefined), text: r.text, h: r.h, end: r.end })), read = (t) => post('/open?name=.txt', new Blob([t]))
function addPad(j) { for (const p of pads.filter(p => !p.title && p.rows.every(mute))) shred(p); const p = { title: j.title, made: Date.now() / 1000, rows: laid(j) }; pads.unshift(p); openPad(p); save(p); list.querySelector('.scroll').scrollTop = 0; note('대본 추가 완료', `${p.rows.length.toLocaleString()}줄 · 약 ${long(P.T.all)} 분량`) }
async function addFile(f) { if (!f) return; if (/^(audio|video)/.test(f.type)) return note('추가 불가', '소리 파일은 사용 불가. 직접 녹음만 가능'); chore = ['파일 여는 중', f.name]; render(); try { const j = await post('/open?name=' + encodeURIComponent(f.name), f); addPad(j) } catch (e) { note('추가 실패', e.message) } chore = null; render() }
async function pour(t, r) { try { const p = P, j = await read(t), i = p.rows.indexOf(r), L = laid(j); if (i < 0) return; const over = mute(r); if (over) for (const x of L) if (x.way === blank().way) x.way = r.way; p.rows.splice(i + !over, +over, ...L); p.title ||= j.title; if (!run && p === P) cue = [i + !over, 0]; document.activeElement?.blur(); save(p); render(); follow(cue[0], true) } catch (e) { oops(e) } }
async function giveForm() { try { await post('/form', {}); note('대본 양식 열림', '본문에 글을 붙여넣고 저장한 뒤 이 화면으로 돌아오기', 20) } catch (e) { oops(e) } }
async function filled(n) { if (booth || document.querySelector('dialog[open],.boot.on')) return setTimeout(filled, 2000, n); try { const j = await get('/form?name=' + encodeURIComponent(n)); ask('대본 추가', `“${name(j)}”\n추가해드릴까요?\n\n${j.rows.length.toLocaleString()}줄 · 약 ${long(j.rows.reduce((t, r) => t + guess(r.text) + gap(r), 0))} 분량`, [['추가', () => addPad(j)], ['나중에']]) } catch (e) { oops(e) } }

// ---- the player: it reads on from one line to the next, and has the next ones made meanwhile
async function play(n, off = 0, one = false) {
  halt(); if (!ready()) return; const R = P.rows; while (R[n] && mute(R[n])) { n++; off = 0 } if (!R[n]) return note('안내', '읽을 글 없음', 4); ctx.resume(); const me = run = { n, off, one, src: null, t0: 0, d: 0 }
  try {
    while (run === me && me.n < R.length) {
      if (mute(R[me.n])) { me.n++; continue } render(); follow(me.n); const b = await lineBuf(R[me.n]); if (run !== me) return
      const s = me.src = new AudioBufferSourceNode(ctx, { buffer: b }), o = clamp(me.off, 0, b.duration - .05), end = new Promise(r => s.onended = r); s.connect(amp); s.start(0, o); me.t0 = ctx.currentTime - o; me.d = b.duration; me.off = 0; render()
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
function track() { let t = 0, rest = 0; P.n = 0; const a = P.rows.map(r => { const s = t; if (mute(r)) return [s, 0]; P.n++; const d = secs(r) / speed; rest = gap(r); t += d + rest; return [s, d] }); return { a, all: Math.max(0, t - rest) } }
function place() { const n = here(), [s, d] = P.T.a[n] || [0, 0], f = run ? run.src ? clamp((ctx.currentTime - run.t0) / run.d, 0, 1) : 0 : clamp(cue[1] / Math.max(.1, d), 0, 1); return { t: s + d * f, all: P.T.all, f, n } }

// ---- saving: the missing lines are made first, while other things go on; stopped or not, what was made stays
let job = null
async function store(how) {
  const p = P, me = job = { p, done: 0, all: p.rows.filter(r => !mute(r) && !fresh(r)).length, t0: performance.now() }, voice = tag(); render()
  try {
    await post('/job', { on: true }); for (let r; r = p.rows.find(r => !mute(r) && !fresh(r));) { if (tag() !== voice) throw new Error('목소리 변경으로 저장 중단'); await make(r, p); me.done++; if (job !== me) return }
    me.write = true; render(); const parts = []; for (const r of p.rows) if (!mute(r)) { if (how === 'line' || !parts.length || how === 'part' && r.h) parts.push({ name: r.text.trim(), rows: [] }); parts.at(-1).rows.push([cur(r).id, gap(r)]) }
    const j = await post('/save', { parts, name: name(p), speed, eq: gains(), each: how !== 'all' }); ask('저장 완료', '저장한 폴더를 열어드릴까요?\n\n' + j.path.split('\\').at(-1), [['폴더 열기', () => post('/show', j).catch(oops)], ['닫기']])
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
const again = () => { const b = ctx.createBuffer(1, booth.last.length, 48000); b.copyToChannel(booth.last, 0); ctx.resume(); booth.heard?.stop(); booth.heard = new AudioBufferSourceNode(ctx, { buffer: b }); booth.heard.connect(amp); booth.heard.start() }, skipLine = () => { const n = booth.all.length; for (let k = 1; k <= n; k++) if (!booth.all[(booth.i + k) % n].ok) { booth.i = (booth.i + k) % n; break } tell('') }
async function leave() {
  const was = booth; booth = null; mic?.close(); mic = null
  try { if (was.more || was.all.some(l => l.ok)) { const j = await post('/done', {}); await look(); const v = S.voices.find(v => v.id === j.id); if (v?.secs >= 30 && !light()) ask('녹음 저장 완료', '이어서 학습을 시작해드릴까요?\n\n바로 사용 가능. 학습하면 발음이 더 또렷해짐', [['학습 시작', () => teach(v)], ['닫기']]); else note('녹음 저장 완료', '바로 사용 가능') } else await post('/quit', {}) }
  catch (e) { note('저장 안 됨', e.message); await post('/quit', {}).catch(() => { }) } await look()
}

// ---- what each mode puts in the fixed windows
const row = (n, x, s = '', c = '') => `<div class="row ${c}"><b>${n}</b><div>${x}</div><span></span><i>${s}</i></div>`, lead = (h, p) => `<div class=lead><h1>${h}</h1><p>${p}</p></div>`
const tracks = () => ({ head: '음원 목록', items: pads.flatMap(p => { const k = { a: name(p), b: p.n ? `${p.n.toLocaleString()}줄 · ${p.secs > 3600 ? long(p.secs) : clock(p.secs)}` : '빈 대본', on: p === P, f: () => p === P && heads().length > 1 ? (p.fold = !p.fold, render()) : openPad(p), x: () => dropPad(p) }, H = p === P ? heads() : []; return H.length < 2 || p.fold ? [k] : [k, ...H.map((n, i) => ({ a: P.rows[n].text.trim(), sub: 1, on: here() >= n && !(here() >= H[i + 1]), f: () => jump(n) }))] }), add: [['대본 양식', giveForm], ['대본 추가', () => $('#file').click()]] })
// ---- the settings window: a list of pages, and under 목소리 녹음 the voices
const tabs = () => PAGES.flatMap((a, i) => { const on = i === page, k = { a, on, f: () => { if (booth) return shut(); page = i; law = null; render() } }; return !on || i !== ROOM ? [k] : [k, ...S.voices.map(v => ({ a: v.name, b: S.learn?.id === v.id ? '학습 중' : booth?.id === v.id ? '녹음 중' : `${v.taught ? '학습 완료' : '학습 전'} · ${v.lines}줄`, sub: 1, on: booth ? booth.id === v.id : v.id === S.voice, f: () => pick(v.id) })), ...booth && !booth.more ? [{ a: '새 목소리', b: '녹음 중', sub: 1, on: true, f() { } }] : []] })
function sheets() {
  const t = PAGES[page], r = page === ROOM ? room() : { title: [law ? law.name : t, law ? law.law : page ? '' : '둘 중 하나 선택'], cls: 'doc', caps: [[''], [''], law ? ['목록', () => { law = null; render() }] : ['']], body: !page ? models() : law ? `<pre>${esc(law.text)}</pre>` : page === PAGES.length - 1 ? about() : TERMS[t] ? TERMS[t].map(([a, x], i) => row(i + 1, `<strong>${a}</strong><br>${x}`)).join('') : laws.map((l, i) => `<div class=row data-n=${i}><b>${i + 1}</b><div><strong>${esc(l.name)}</strong><br>${esc(l.use)} · ${esc(l.by)}</div><i>${esc(l.law)}</i></div>`).join('') }
  return { ...r, list: { head: '설정 목록', items: tabs(), add: [['닫기', shut, !!booth], r.key || ['']] } }
}
function room() {
  const v = mine(), L = S.learn, off = [['추가 녹음'], ['학습 시작'], ['목소리 삭제']]
  if (booth) {
    const l = line(), A = booth.all, on = !!mic.buf, hint = booth.told ? `<small class=${booth.kind}>${esc(booth.told)}</small>` : `<small>${booth.promise ? '글 그대로, 2분 안에 읽기' : HOW[l.way]}</small>`, say = booth.wait ? '확인 중' : on ? '녹음 중' : '차례'
    const near = booth.promise ? row('', esc(booth.promise) + hint, say, 'on now') : [-1, 0, 1, 2].map(d => { const x = A[booth.i + d]; return !x ? '' : d ? row(booth.i + d + 1, esc(x.text), x.ok ? '완료' : '대기', x.ok ? '' : 'wait') : row(booth.i + 1, esc(x.text) + hint, x.ok ? '완료' : say, 'on now') }).join('')
    return { key: [!booth.more && !enough() ? '녹음 취소' : '녹음 마침', leave, booth.wait || on], title: [booth.promise ? '본인 확인' : `목소리 녹음 · ${CALL[l.way]}`, booth.promise ? '' : `${A.filter(l => l.ok).length} / ${A.length}줄 완료 · ${long(booth.secs)}`], body: near, caps: [[on ? '녹음 완료' : '녹음 시작', record, booth.wait, true], ['다시 듣기', again, !booth.last || on], ['건너뛰기', skipLine, !!booth.promise || booth.wait || on]], p: A.filter(l => l.ok).length / A.length }
  }
  const key = ['새 목소리', () => enter(), S.is !== 'ready' || !!L]
  if (L) { const k = S.is === 'waking' || L.step >= L.all ? 2 : L.step ? 1 : 0; return { key, title: [L.name, L.left ? least(L.left) : ''], body: lead('목소리 학습 중', '녹음한 목소리의 발음과 말버릇을 익히는 중. 끝나면 바로 사용 가능') + ['녹음 정리', '학습', '적용'].map((x, i) => row(i + 1, x, i < k ? '완료' : i === k ? '진행 중' : '대기', i === k ? 'on' : i < k ? '' : 'wait')).join(''), caps: off, p: L.step / L.all } }
  if (!v) return { key: key, title: ['목소리 녹음', ''], body: lead('등록된 목소리 없음', '새 목소리를 누른 뒤 화면의 글을 소리 내어 읽기. 본인 목소리만 등록 가능'), caps: off }
  return { key, label: '이름', title: [v.name, '사용 중', (t) => { if (t.trim()) { v.name = t.trim(); post('/rename', { id: v.id, name: t }).then(look, oops) } }], cls: 'doc', body: row(1, '<strong>말투</strong><br>' + v.ways.map(w => CALL[w]).join(', '), ready() ? '<button class=tk data-s>들어 보기</button>' : '') + row(2, `<strong>녹음</strong><br>${v.lines}줄 · ${long(v.secs)}`) + row(3, `<strong>학습</strong><br>${light() ? '가벼움 모델은 학습 없이 사용. 학습은 고품질 모델에서 가능' : v.taught ? '완료. 추가로 녹음한 뒤 다시 학습 가능' : '아직 안 함. 학습하면 발음이 더 또렷해짐'}`) + row(4, '<strong>보관</strong><br>이 컴퓨터에만 저장. 인터넷으로 보내지 않음'), caps: [['추가 녹음', () => enter(v.id), !ready()], [v.taught ? '다시 학습' : '학습 시작', () => teach(v), !ready() || v.secs < 30 || light()], ['목소리 삭제', () => dropVoice(v), !ready()]] }
}
const V = {
  warm() {
    if (S.is === 'broken') return { ...V.script(), body: lead('녹음 시스템 시작 실패', `${esc(S.why)}<br>프로그램을 다시 시작한 뒤에도 같으면 설정에서 다른 모델 선택`), title: ['시작', ''] }
    return V.script()
  },
  script() { const n = here(), r = P.rows[n]; return { list: tracks(), label: '제목', title: [P.title, big() ? `${(n + 1).toLocaleString()} / ${P.rows.length.toLocaleString()}줄` : P.n ? `${P.n}줄` : '', (t) => { P.title = t.trim(); save(); render() }, '여기에 쓰기'], rows: true, caps: [['줄 추가', addLine], ['다시 만들기', async () => { halt(); const i = cue[0]; try { await make(P.rows[i]); play(i, 0, true) } catch (e) { oops(e) } }, !ready() || !r || mute(r) || !!r.making], ['줄 삭제', dropLine, P.rows.length < 2 && !r?.text]], tone: asks(r?.way) } },
}
// ---- settings: which model speaks
const busy = () => S.is === 'waking' || !!S.learn || !!booth || !!job
const models = () => `<div class=pick role=radiogroup aria-label="녹음 모델 선택">${Object.entries(MODELS).map(([m, [say, L]]) => { const on = m === S.model; return `<button class="card ${on ? 'on' : ''}" role=radio aria-checked=${on} data-m=${m} ${busy() && !on ? 'disabled' : ''}><b><s></s>${m}</b><em>${say}</em>${L.map(([a, x]) => `<u>${a}</u><i>${x}</i>`).join('')}<span>${on ? S.is === 'waking' ? '준비 중' : '사용 중' : '이 모델 선택'}</span></button>` }).join('')}</div>` + (light() ? `<div class="row said"><b></b><div><strong>영어 안내말</strong><p>${S.notice ? '소리마다 맨 앞에 “컴퓨터로 만든 소리”라는 영어 안내말 약 4초' : '꺼짐. 공개할 때 컴퓨터로 만든 소리임을 직접 알리기로 동의함'}</p></div><span></span><button class=tk data-q>${S.notice ? '끄기' : '켜기'}</button></div>` : '')
async function model(m) { if (m === S.model || busy()) return; halt(); try { await post('/model', { model: m }); boot_ = true; far = 0 } catch (e) { oops(e) } await look() }
const quiet = () => { const set = async (on) => { halt(); try { await post('/notice', { on }) } catch (e) { oops(e) } await look() }; S.notice ? ask('안내말 끄기', '만든 소리를 공개할 때 컴퓨터로 만든 소리임을 직접 알리는 책임에 동의하시겠습니까?', [['동의', () => set(false)], ['취소']]) : set(true) }
// ---- new versions: the program looks once when it starts; nothing is fetched or changed before the user says so
const fetching = () => ['look', 'get', 'test'].includes(S.update?.is), UP = { '': ['확인 전', '업데이트 확인'], look: ['확인 중'], latest: ['최신 버전 사용 중', '업데이트 확인'], fail: ['확인 실패. 인터넷 연결 확인', '업데이트 확인'], new: ['', '업데이트'], get: [''], test: ['받은 버전 확인 중'], ready: ['설치 준비 완료', '다시 시작'] }
const about = () => { const u = S.update || { is: '' }, [say, key] = UP[u.is], x = { 업데이트: u.is === 'new' ? u.why || `새 버전 ${u.version}${u.what ? ' · ' + u.what : ''}` : u.is === 'get' ? `새 버전 받는 중 ${Math.round(u.p * 100)}%` : say, 버전: `${S.version} · ${S.made}` }; return TERMS[PAGES.at(-1)].map(([a, t, at_], i) => `<div class="row up"><b>${i + 1}</b><strong>${a}</strong><div>${esc(at_ ? S.places?.[at_] : x[a] ?? t)}</div>${at_ ? `<button class=tk data-at=${at_}>폴더 열기</button>` : a === '업데이트' && key ? `<button class=tk data-u>${key}</button>` : ''}</div>`).join('') }
const renew = async (go_) => { try { await post('/update', { do: go_ }) } catch (e) { oops(e) } await look() }
const offer = () => ask('업데이트', `새 버전(${S.update.version})으로 업데이트해드릴까요?\n\n${S.update.what || '목소리와 대본은 그대로 유지'}`, [['업데이트', () => { opts(PAGES.length - 1); renew('get') }], ['나중에']]), restart = () => ask('업데이트', '프로그램을 다시 시작해드릴까요?\n\n다시 시작하면 설치 완료. 목소리와 대본은 그대로 유지', [['다시 시작', async () => { halt(); if (P?.timer) await flush(P); renew('go') }], ['나중에']])
const set = el('dialog', { className: 'set', ariaLabel: '설정', tabIndex: -1 }); body.append(set); const opts = (p = page) => { if (!booth) { page = p; law = null } query = null; menu.hidden = true; if (!set.open) { set.show(); set.focus() } shade(); render() }, shut = () => { if (booth) return note('녹음 중', '녹음 마침을 먼저 누르기', 4); set.close(); shade(); render(); aim() }
const first = () => { if (S.is === 'ready' && !S.voices.length && !rules.open) opts(ROOM) }      // nothing can be read before a voice is there
const rules = el('dialog', { className: 'pop wide' }); body.append(rules); function welcome() {      // it opens with the program until the small key is lit
  const x = cap(845, 10, 871, 36, dots[3].firstChild.innerHTML, () => rules.close()), tick = cap(36, 451, 66, 481, '<svg width=18 height=18 viewBox="0 0 18 18"><path d="M3 9.5l4 4L15 4.5" fill=none stroke=currentColor stroke-width=2.6 /></svg>', () => { wear(tick, { on: !tick.matches('.on') }); tick.ariaChecked = tick.matches('.on') }), ok = cap(674, 442, 864, 490, '확인', () => rules.close()), say = el('label', { textContent: '다시 보지 않기' })
  x.title = x.ariaLabel = '닫기'; x.classList.add('dot', 'px'); Object.assign(tick, { role: 'checkbox', ariaLabel: '다시 보지 않기', ariaChecked: 'false' }); say.onclick = () => tick.click(); for (const [e, a, b] of [[tick, 36, 451], [ok, 674, 442]]) { e.classList.add('wk'); e.style.backgroundPosition = ''; e.style.setProperty('--x', a); e.style.setProperty('--y', b) } wear(ok, { on: 1 })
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
  if (run) return [run.src ? '재생 중' : '소리 만드는 중', `${(run.n + 1).toLocaleString()}번째 줄 · ${CALL[asks(P.rows[run.n]?.way)]}`]
  if (job) { const { done, all, t0 } = job, left = done > 2 ? (performance.now() - t0) / 1000 / done * (all - done) : 0; return job.write ? ['저장 중', name(job.p)] : ['저장 준비 중', `${done.toLocaleString()} / ${all.toLocaleString()}줄${left > 20 ? ' · ' + least(left) : ''}`] }
  const m = P?.rows.findIndex(r => r.making); if (m >= 0) return ['소리 만드는 중', `${m + 1}번째 줄 · ${CALL[asks(P.rows[m].way)]}`];
  if (S.is === 'waking') return ['준비 중', set.open ? '' : '대본 작성은 지금도 가능']; if (set.open) return ['대기', page === ROOM && !mine() ? '새 목소리로 시작' : '']; return ['대기', P.T.all ? '재생 단추로 시작' : '대본 추가 또는 붙여넣기로 시작']
}

// ---- fixed parts, in the places of the picture behind them. Whatever is right of x 842 or below y 440 moves along when the page gets wider or higher, and what lies across grows
const wide = (n, x) => x > 842 ? `calc(${n}px + var(--w))` : n + 'px', tall = (n, y) => y > 440 ? `calc(${n}px + var(--h))` : n + 'px'
const put = (cls, x0, y0, x1, y1, h = '', on) => { const e = el(on ? 'button' : 'div', { className: cls, innerHTML: h }); e.style.cssText = `left:${wide(x0, x0)};top:${tall(y0, y0)};width:${wide(x1 - x0, x0 > 842 ? 0 : x1)};height:${tall(y1 - y0, y0 > 440 ? 0 : y1)}`; if (on) e.onclick = on; stage.append(e); return e }, at = (t, x, y, al = 'c', cls = '') => { const e = el('span', { className: `ink ${al} ${cls}`, textContent: t }); e.style.cssText = `left:${wide(x, x)};top:${tall(y, y)}`; stage.append(e); return e }
const cap = (x0, y0, x1, y1, h, f) => { const e = put('cap', x0, y0, x1, y1, `<span class=lb>${h}</span>`, () => e.classList.contains('dim') || e.act?.()); e.act = f; e.style.backgroundPosition = `-${x0}px -${y0}px`; let t0; const up = () => { removeEventListener('pointerup', up); setTimeout(() => e.classList.remove('dn'), Math.max(0, 130 - performance.now() + t0)) }; e.onpointerdown = () => { if (e.classList.contains('dim')) return; t0 = performance.now(); e.classList.add('dn'); addEventListener('pointerup', up) }; e.onkeydown = (k) => { if ((k.key === ' ' || k.key === 'Enter') && !k.repeat && !e.classList.contains('dim')) { e.classList.add('dn'); setTimeout(() => e.classList.remove('dn'), 130) } }; return e }
const frame = (what) => post('/window', { do: what }).catch(() => { }), lift = put('lift', 0, 0, 1440, 58); lift.onpointerdown = (e) => { if (!e.button) frame('move') }; lift.ondblclick = () => frame('max')
stage.append(el('img', { className: 'logo', src: '/f/logo3.webp', alt: 'MOKSORY' }))
const slot = put('slot', 990, 15, 1212, 45, '<span>목소리</span><b></b><svg width=10 height=6><path d="M1 .5l4 4 4-4" fill=none stroke=currentColor stroke-width=1.5 /></svg>', () => { menu.hidden = !menu.hidden }), line1 = 'fill=none stroke=currentColor stroke-width='
const dots = [['<path d="M9.5 4.8L9.8 0.6A11.6 11.6 0 0 1 14.2 0.6L14.5 4.8A7.6 7.6 0 0 1 17.0 6.3L20.8 4.4A11.6 11.6 0 0 1 23.0 8.2L19.5 10.5A7.6 7.6 0 0 1 19.5 13.5L23.0 15.8A11.6 11.6 0 0 1 20.8 19.6L17.0 17.7A7.6 7.6 0 0 1 14.5 19.2L14.2 23.4A11.6 11.6 0 0 1 9.8 23.4L9.5 19.2A7.6 7.6 0 0 1 7.0 17.7L3.2 19.6A11.6 11.6 0 0 1 1.0 15.8L4.5 13.5A7.6 7.6 0 0 1 4.5 10.5L1.0 8.2A11.6 11.6 0 0 1 3.2 4.4L7.0 6.3A7.6 7.6 0 0 1 9.5 4.8zM12 8.4a3.6 3.6 0 1 0 0 7.2a3.6 3.6 0 1 0 0-7.2z" fill=currentColor fill-rule=evenodd />', '설정', () => set.open ? shut() : opts()], [`<path d="M1.5 6h9" ${line1}1.9 />`, '최소화', () => frame('min')], [`<path d="M2 2h8v8H2z" ${line1}1.9 />`, '최대화', () => frame('max')], [`<path d="M2 2l8 8M10 2l-8 8" ${line1}1.9 />`, '닫기', async () => { if (P?.timer) await flush(P); frame('close') }]].map(([h, n, f], i) => { const e = cap(1235 + 38 * i, 17, 1261 + 38 * i, 43, `<svg width=${i ? 12 : 16} height=${i ? 12 : 16} ${i ? '' : 'viewBox="0 0 24 24"'}>${h}</svg>`, f); e.title = n; e.ariaLabel = n; e.classList.add('dot'); return e })
const panel = (l = 0, r = 0, d = 0) => {      // l, r: how far the left and the right half stand from their places on the plate; d: how much higher the two windows are
  const list = put('win list', 80 - l, 90, 356 - l, 478 + d, '<header><span></span></header><div class=scroll></div>'), main = put('win main', 372 - l, 90, 1360 - r, 478 + d, '<header><small></small><input maxlength=40><i></i></header><div class=scroll><div class=body></div></div>'), msg = put('win msg', 372 - l, 494 + d, 850 - r, 538 + d, '<b></b><i></i>')
  const key = (a, b, s) => { const e = cap(a - s, 494 + d, b - s, 538 + d, ''); if (d) { e.classList.add('sk'); e.style.backgroundPosition = ''; e.style.setProperty('--x', a) } return e }, adds = [[80, 213], [223, 356]].map(([a, b]) => { const e = key(a, b, l); e.classList.add('half'); return e }), caps = [868, 1035, 1202].map(x => key(x, x + 158, r)), title = main.querySelector('input'), o = { list, main, msg, adds, caps, title, side: main.querySelector('header i'), sheet: main.querySelector('.body'), items: [], shown: null }
  msg.role = 'status'; title.onchange = () => title.done?.(title.value); title.onkeydown = (e) => { if (e.key === 'Enter') title.blur() }; list.onclick = (e) => { const i = e.target.closest('.item')?.dataset.i; if (i === undefined) return; const k = o.items[i]; e.target.closest('u') ? k.x() : k.f() }; return o
}
const desk = panel(), { list, main, msg, sheet } = desk, card = panel(36, 164, 60), bar = el('div', { className: 'bar' }), mike = el('div', { className: 'mike', innerHTML: '<b>마이크 소리</b><u></u>' }), exit = cap(1185, 17, 1211, 43, dots[3].firstChild.innerHTML, () => shut()); exit.title = exit.ariaLabel = '설정 닫기'; exit.classList.add('dot', 'px')
card.main.append(bar, mike); set.append(el('h2', { textContent: '설정' }), card.list, card.main, card.msg, ...card.adds, ...card.caps, exit)
const inst = put('win inst', 80, 556, 1360, 628, '<canvas></canvas>'), cv = inst.firstChild, vu = put('vu', 74, 704, 276, 814, '<u></u>'), veil = put('veil', 74, 704, 276, 828), needle_ = vu.firstChild
// voice-manner dial
const AN = [-104, -52, 0, 52, 104], sel = put('sel', 954, 711, 1052, 809); Object.assign(sel, { tabIndex: 0, role: 'slider', ariaLabel: '말투' }); const names = WAYS.map((w, i) => { const a = (90 - AN[i]) * Math.PI / 180, e = at(CALL[w], 1003 + 63 * Math.cos(a), 760 - 63 * Math.sin(a) - (i === 2 ? 4 : 0), i < 2 ? 'r' : i > 2 ? 'l' : 'c', 'way'); e.onclick = () => setWay(i); return e })
const has = (i) => !ways().length || ways().includes(WAYS[i]), near = (a) => AN.reduce((m, d, i) => has(i) && (m < 0 || Math.abs(d - a) < Math.abs(AN[m] - a)) ? i : m, -1), dial = { a: AN[0], v: 0, raw: null, i: 0 }, fixed = () => mode !== 'script'; let later      // a: shown angle, raw: where the hand is
function setWay(i) { if (fixed() || !WAYS[i] || !has(i)) return; const w = WAYS[i], n = here(), r = P.rows[n]; if (r.way === w) return; r.way = w; if (!run) cue[1] = 0; save(); if (big()) ask('말투 변경', `${(n + 1).toLocaleString()}번째 줄 · ${CALL[w]}`, [['전체 적용', () => { for (const x of P.rows) x.way = w; save(); render(); settle() }], ['닫기']], 7); else render(); settle() }
const settle = () => { clearTimeout(later); later = setTimeout(() => { if (grab) return settle(); if (run && !fresh(P.rows[run.n])) play(run.n, 0, run.one) }, 450) }, step = (d) => { let i = dial.i + d; while (WAYS[i] && !has(i)) i += d; setWay(i) }
const angle = (e) => { const r = sel.getBoundingClientRect(); return Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY) * 180 / Math.PI }; let grab = null, wheelAt = 0
sel.onpointerdown = (e) => { if (fixed()) return; sel.setPointerCapture(e.pointerId); grab = { last: angle(e), moved: 0 }; dial.raw = dial.a; sel.classList.add('held') }; sel.onpointermove = (e) => { if (!grab) return; const a = angle(e); let d = a - grab.last; d -= Math.round(d / 360) * 360; grab.last = a; grab.moved += Math.abs(d); dial.raw = clamp(dial.raw + d, -116, 116); const i = near(dial.raw); if (i !== dial.i && Math.abs(dial.raw - AN[dial.i]) > .6 * Math.abs(AN[i] - AN[dial.i])) setWay(i) }
sel.onpointerup = sel.onpointercancel = () => { if (!grab) return; const tap = grab.moved < 4; grab = dial.raw = null; sel.classList.remove('held'); if (tap) { let i = dial.i; do i = (i + 1) % 5; while (!has(i)); setWay(i) } }; sel.onwheel = (e) => { e.preventDefault(); if (e.timeStamp - wheelAt < 90) return; wheelAt = e.timeStamp; step(Math.sign(e.deltaY)) }; const arrow = (e) => ({ ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 })[e.key]; sel.onkeydown = (e) => { const d = arrow(e); if (d) { e.preventDefault(); step(d) } }
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches; let shown = -1
function turn(dt) {                      // the knob rests in a stop, whatever the hand does, and goes straight to the next and stays there: 253 = 2√16000, no swing past it
  const goal = AN[dial.i]; if (calm) dial.a = goal; else for (let i = 0; i < 12; i++) { dial.v += ((goal - dial.a) * 16000 - dial.v * 253) * dt / 12; dial.a += dial.v * dt / 12 } const f = clamp(Math.round((dial.a + 110) / 2), 0, 110); if (f !== shown) { shown = f; sel.style.backgroundPosition = `-${f % 15 * 100 + 1}px -${Math.floor(f / 15) * 100 + 1}px` }
}
at('말투', 1003, 824, 'c', 'nm')
// transport
const I = { prev: 'M1 1h2.6v13H1zM16 1v13L5 7.5z', play: 'M3 .5v14l12-7z', stop: 'M2.5 1.5h12v12h-12z', next: 'M13.4 1H16v13h-2.6zM1 1v13l11-6.5z', save: 'M7.2 0h2.6v6.2h3.6L8.5 11 3.6 6.2h3.6zM1.5 12.4h14V15h-14z' }
const press = { prev: () => hop(-1), play: () => { if (!run) resume() }, stop: () => halt(), next: () => hop(1), save: saving }, TK = [['prev', '이전', 318, 400], ['play', '재생', 410, 546], ['stop', '멈춤', 556, 638], ['next', '다음', 648, 730], ['save', '저장', 752, 834]].map(([k, n, a, b]) => { const e = cap(a, 727, b, 799, `<svg viewBox="0 0 17 15"><path d="${I[k]}"/></svg>`, press[k]); e.ariaLabel = n; e.tag = at(n, (a + b) / 2, 824, 'c', 'nm'); return e }), leds = [478, 793].map(x => put('led', x - 4, 704, x + 4, 712))
TK.forEach(e => e.classList.add('key'))
async function sample() { chore = ['소리 만드는 중', mine().name]; render(); try { const t = await post('/say', { text: `안녕하십니까. ${mine().name}입니다.`, way: ways()[0] }), b = await load(t), s = new AudioBufferSourceNode(ctx, { buffer: b }); ctx.resume(); s.connect(amp); s.start() } catch (e) { oops(e) } chore = null; render() }
// tone and pace: three levers; the cap stays under the hand, and catches a little in the middle
const db = (v) => (Math.round(v * 9) > 0 ? '+' : '') + Math.round(v * 9)
const lamps = put('win lamps', 372, 494, 850, 538, '<b></b><canvas></canvas>'), lamp = lamps.lastChild, SEG = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111], EDGE = [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 1, 2], [0, 2, 1, 2], [0, 1, 0, 2], [0, 0, 0, 1], [0, 1, 1, 1]], LAMPS = 40; let level = 0
function glow(now, dt) {      // 340 x 44 page pixels: 40 lamps, then the figures
  const on = !!show && now < show.until; if (on !== lamps.matches('.on')) { wear(lamps, { on }); wear(msg, { off: on }); if (on) level = 0 } if (!show || now > show.until + 400) return; lamps.firstChild.textContent = show.n; level += (Math.max(show.p, 1 / LAMPS) - level) * (1 - Math.exp(-dt * 11))
  const k = clamp(devicePixelRatio * zoom, 1, 3), w = Math.round(340 * k), h = Math.round(44 * k), g = lamp.getContext('2d'); if (lamp.width !== w || lamp.height !== h) { lamp.width = w; lamp.height = h } g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, 340, 44)
  const lit = (a, r = 5) => { g.shadowColor = `rgba(255,140,30,${a * .75})`; g.shadowBlur = r * k; g.fillStyle = `rgba(255,${165 + 40 * a | 0},${60 + 62 * a | 0},${a})` }, unlit = (a) => { g.shadowBlur = 0; g.fillStyle = `rgba(255,190,120,${a})` }
  for (let i = 0; i < LAMPS; i++) { const x = 4 + i * 6.4, b = clamp(level * LAMPS - i, 0, 1), a = b * (.42 + .58 * Math.exp((i + 1 - level * LAMPS) / 8)); g.beginPath(); g.roundRect(x, 15, 4.2, 14, 1); unlit(.09); g.fill(); if (a > .01) { lit(a); g.fill() } }
  unlit(.42); g.fillRect(4 + LAMPS * 3.2 - 1.7, 9.5, 1.2, 3); const T = [...show.t].filter(c => c !== '.'), dot = show.t.indexOf('.')
  T.forEach((c, n) => { const x = 336 - (T.length - n) * 17.5, W = 10.5, H = 9.6, y = 12.4, bits = c === '-' || c === '+' ? 64 : SEG[c] ?? 0, bar = (x0, y0, x1, y1) => { const s = x1 - x0 ? [1, 0] : [0, 1], t = 1.25, q = .7, P = [[x0 + s[0] * q, y0 + s[1] * q], [x0 + s[0] * (q + t) + s[1] * t, y0 + s[1] * (q + t) + s[0] * t], [x1 - s[0] * (q + t) + s[1] * t, y1 - s[1] * (q + t) + s[0] * t], [x1 - s[0] * q, y1 - s[1] * q], [x1 - s[0] * (q + t) - s[1] * t, y1 - s[1] * (q + t) - s[0] * t], [x0 + s[0] * (q + t) - s[1] * t, y0 + s[1] * (q + t) - s[0] * t]]; g.beginPath(); P.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](a + (22 - b) * .09, b)); g.closePath() }
    EDGE.forEach(([a, b, c_, d], i) => { if (/[+-]/.test(c) && i !== 6) return; bar(x + a * W, y + b * H, x + c_ * W, y + d * H); if (bits >> i & 1) lit(.95, 4); else unlit(.07); g.fill() }); if (/[+-]/.test(c)) { bar(x + W / 2, y + H * .5, x + W / 2, y + H * 1.5); if (c === '+') lit(.95, 4); else unlit(.07); g.fill() }
    if (n + 1 === dot) { g.beginPath(); g.arc(x + W + 3.2, y + 2 * H, 1.45, 0, 7); lit(.95, 4); g.fill() } })
}
for (const [i, x, n, v0, txt, f] of [[0, 1202, '저음', (keep.eq?.[0] ?? 0) / 9, db], [1, 1276, '고음', (keep.eq?.[1] ?? 0) / 9, db], [2, 1350, '빠르기', (speed - 1) / .3, (v) => (1 + v * .3).toFixed(2)]]) {
  at(n, x, 824, 'c', 'nm'); const k = put('lever', x - 32, 685, x + 32, 805, '<u></u>'), u = k.firstChild; Object.assign(k, { tabIndex: 0, role: 'slider', ariaLabel: n, ariaOrientation: 'vertical', title: '두 번 누르면 가운데로' }); let raw = v0, from = null, wait_
  const set = (r, say = 1) => { raw = clamp(r, -1, 1); const v = Math.abs(raw) < .06 ? 0 : raw; u.style.transform = `translateY(${-44 * v}px)`; k.ariaValueText = txt(v) + (i < 2 ? '' : '배'); if (!say) return; show = { n, p: (v + 1) / 2, t: txt(v), until: performance.now() + 1600 }; if (i < 2) { eq[i].gain.value = Math.round(v * 9); remember({ eq: gains() }) } else { clearTimeout(wait_); wait_ = setTimeout(() => pace(Math.round((1 + v * .3) * 100) / 100), 350) } }
  const hand = (e) => { const r = k.getBoundingClientRect(); return (.5 - (e.clientY - r.top) / r.height) * 120 / 44 }      // where the hand is, in the lever's own measure
  k.onpointerdown = (e) => { const h = hand(e); if (Math.abs(h - raw) > .3) set(h); from = h - raw; k.setPointerCapture(e.pointerId) }; k.onpointermove = (e) => { if (from === null) return; k.classList.add('held'); set(hand(e) - from) }; k.onpointerup = k.onpointercancel = () => { from = null; k.classList.remove('held') }; k.ondblclick = () => set(0); k.onwheel = (e) => { e.preventDefault(); set(raw - Math.sign(e.deltaY) / 9) }; k.onkeydown = (e) => { const d = arrow(e); if (d) { e.preventDefault(); set(raw + d / 9) } }; set(v0, 0)
}
function pace(v) { if (v === speed) return; const k = speed / v; speed = v; remember({ speed }); if (run) { const { n, one } = run, o = run.src ? ctx.currentTime - run.t0 : 0; play(n, o * k, one) } else cue[1] *= k; render() }
const menu = put('menu', 926, 52, 1212, 250); menu.hidden = true; menu.style.height = 'auto'; addEventListener('pointerdown', (e) => { if (!menu.hidden && !menu.contains(e.target) && !slot.contains(e.target)) menu.hidden = true })
for (const [e, s, c] of [['n', 'left:12px;right:12px;top:0;height:5px', 'ns'], ['s', 'left:12px;right:12px;bottom:0;height:6px', 'ns'], ['w', 'top:12px;bottom:12px;left:0;width:6px', 'ew'], ['e', 'top:12px;bottom:12px;right:0;width:6px', 'ew'], ['nw', 'left:0;top:0;width:12px;height:12px', 'nwse'], ['se', 'right:0;bottom:0;width:14px;height:14px', 'nwse'], ['ne', 'right:0;top:0;width:12px;height:12px', 'nesw'], ['sw', 'left:0;bottom:0;width:12px;height:12px', 'nesw']]) { const d = el('div', { className: 'pull' }); d.style.cssText = `${s};cursor:${c}-resize`; d.onpointerdown = () => frame(e); body.append(d) }

function go(m) { mode = m; query = null; menu.hidden = true; render() }
// ---- a question: a small machine of its own over the page. The lit key is the safe one, and Enter and Esc press what they should
const pop = el('dialog', { className: 'pop' }); body.append(pop); pop.onclose = () => { if (!pop.q || pop.open) return; const f = pop.q.answers.at(-1)[1]; pop.q = query = null; f?.(); render() }
function popup(q) {
  if (!q) { if (pop.q) { pop.q = null; pop.close() } return } if (pop.q === q) return; const n = q.answers.length, X = n === 3 ? [[36, 192], [202, 358], [368, 524]] : [[36, 275], [285, 524]], safe = /삭제|종료|중단|끄기/.test(q.b) ? n - 1 : 0, [big, small = ''] = q.i.split('\n\n'); pop.q = q; pop.style.setProperty('--n', n - 2); const x = cap(505, 10, 531, 36, dots[3].firstChild.innerHTML, () => pop.close()); x.title = x.ariaLabel = '닫기'; x.classList.add('dot', 'px')
  const keys = q.answers.map(([t, f], k) => { const e = cap(X[k][0], 222, X[k][1], 270, t, () => { query = null; render(); f?.() }); e.style.backgroundPosition = ''; e.style.setProperty('--x', X[k][0]); wear(e, { pk: 1, on: k === safe }); return e })
  pop.replaceChildren(el('h2', { textContent: q.b }), el('div', {}, ...big.split('\n').map(t => el('p', { textContent: t })), el('small', { textContent: small })), ...keys, x); if (!pop.open) pop.showModal(); keys[safe].focus()
}
// ---- drawing
const seen = new Map(), html = (e, h) => { if (seen.get(e) !== h) { seen.set(e, h); e.innerHTML = h; return true } }, label = (e, h) => { if (e.firstChild.textContent !== h) e.firstChild.textContent = h }, wear = (e, o) => { for (const k in o) e.classList.toggle(k, !!o[k]) }; let shownRows = []
function draw(o, v, C, [m, i]) {
  const { list, title, side, sheet, msg } = o; o.items = v.list.items
  html(list.querySelector('span'), v.list.head); if (html(list.querySelector('.scroll'), o.items.map((k, i) => `<div class="item ${k.on ? 'on' : ''} ${k.sub ? 'sub' : k.b ? '' : 'solo'}" data-i=${i} tabindex=0 role=button><div>${esc(k.a)}</div>${k.b ? `<i>${esc(k.b)}</i>` : ''}${k.x ? '<u title="삭제">✕</u>' : ''}</div>`).join(''))) list.querySelector('.sub.on')?.scrollIntoView({ block: 'nearest' })
  const edit = v.title[2]; html(title.previousSibling, v.label || ''); title.ariaLabel = v.label || '제목'; title.placeholder = v.title[3] || ''; title.readOnly = !edit; title.done = edit; title.tabIndex = edit ? 0 : -1; if (document.activeElement !== title && title.value !== v.title[0]) title.value = v.title[0]; if (side.textContent !== v.title[1]) side.textContent = v.title[1]
  sheet.className = 'body ' + (v.rows ? big() ? 'much' : '' : v.cls || ''); if (!v.rows && html(sheet, v.body)) { if (o.shown !== v.title[0]) sheet.parentNode.scrollTop = 0; o.shown = v.title[0]; if (o === desk) shownRows = [] }
  html(msg.firstChild, esc(m)); if (html(msg.lastChild, esc(i))) msg.lastChild.className = i.length > (o === desk ? 30 : 18) ? 'two' : ''
  for (const [L, K] of [[o.adds, v.list.add], [o.caps, C]]) L.forEach((e, k) => { const [t, f, off, hot] = K[k] || ['']; label(e, t); e.act = f; wear(e, { dim: off || !f, on: hot && !off }); e.tabIndex = t ? 0 : -1; if (o !== desk) e.hidden = !t })
}
function render() {
  if (!P) return; if (query && performance.now() > query.end) query = null; P.T = track(); P.secs = P.T.all; for (const p of pads) if (p.n === undefined) { const L = p.rows.filter(r => !mute(r)); p.n = L.length; p.secs = L.reduce((t, r) => t + (cur(r)?.secs ?? guess(r.text)) + gap(r), 0) }
  if (P.id && big() && keep.pos?.[P.id] !== here()) remember({ pos: { ...keep.pos, [P.id]: here() } })
  const v = V[mode](), live = ready() && mode !== 'warm' && !booth && !S.learn
  popup(query?.end === Infinity ? query : null); const q = query?.end < Infinity ? query : null
  draw(desk, v, q ? [...Array(3 - q.answers.length).fill(['', null, true]), ...q.answers.map(([t, f], k) => [t, () => { query = null; render(); f?.() }, false, !k])] : v.caps, q ? [q.b, q.i] : status())
  if (v.rows) {
    const L = P.rows.map(lineNode), H = here(), lots = big(); if (desk.shown !== P || L.length !== shownRows.length || L.some((e, i) => shownRows[i] !== e)) { sheet.replaceChildren(...L); seen.delete(sheet); if (desk.shown !== P) sheet.parentNode.scrollTop = 0; desk.shown = P; shownRows = L }
    P.rows.forEach((r, i) => { const on = i === H, busy = !!r.making, sing = !!(on && run?.src), w = r.text.trim() || r.way ? CALL[asks(r.way)] : '', say = lots && !on && i && r.way === P.rows[i - 1].way ? '' : w, k = `${i} ${say} ${on} ${busy} ${sing} ${r.at} ${r.takes.length}`; if (r.k === k) return; r.k = k; const [n, , tk, e] = r.li.children; n.textContent = i + 1; e.textContent = say; tk.hidden = r.takes.length < 2; tk.textContent = `${r.at + 1}/${r.takes.length}`; wear(r.li, { on, busy, sing }) })      // only the lines that changed are touched
  }
  if (set.open) { const w = sheets(); draw(card, w, w.caps, status()); bar.style.width = `${(w.p || 0) * 100}%`; mike.hidden = !booth }
  wear(dots[0], { on: set.open, latch: set.open }); dots.slice(1).forEach(e => wear(e, { dim: S.frame === false }))
  TK.forEach((e, k) => wear(e, { dim: !live, on: k === 1 && run || k === 4 && job, latch: k === 1 && run || k === 4 && job })); TK.forEach(e => wear(e.tag, { off: e.classList.contains('dim') })); leds[0].hidden = !run; wear(leds[0], { soft: run && !run.src }); leds[1].hidden = !job
  dial.i = Math.max(0, WAYS.indexOf(v.tone)); names.forEach((e, k) => wear(e, { on: k === dial.i, no: !has(k) })); sel.ariaValueText = CALL[WAYS[dial.i]]
  label(slot, '목소리'); slot.children[1].textContent = (mine() || S.is !== 'ready' && S.voices[0])?.name || '없음'; html(menu, S.voices.map(k => `<p data-v=${k.id} class=${k.id === S.voice ? 'on' : ''} tabindex=0 role=button><span>${esc(k.name)}</span><i>${k.id === S.voice ? '사용 중' : k.taught ? '학습 완료' : '학습 전'}</i></p>`).join('') + (S.voices.length ? '<hr>' : '') + '<p data-go tabindex=0 role=button><span>목소리 녹음</span><i>녹음 · 학습 · 관리</i></p>')
}
menu.onclick = (e) => { const p = e.target.closest('p'); if (!p) return; menu.hidden = true; if ('go' in p.dataset) opts(ROOM); else if (ready()) pick(p.dataset.v) }
card.main.onclick = (e) => { const n = e.target.closest('[data-n]')?.dataset.n; if (n !== undefined) { law = laws[n]; render(); card.sheet.parentNode.scrollTop = 0 } else if (e.target.closest('[data-s]')) sample(); else if (e.target.closest('[data-q]')) quiet(); else if (e.target.closest('[data-at]')) post('/show', { place: e.target.closest('[data-at]').dataset.at }).catch(oops); else if (e.target.closest('[data-u]')) ({ new: () => renew('get'), ready: restart })[S.update.is]?.() ?? renew('look'); else { const m = e.target.closest('[data-m]')?.dataset.m; if (m) model(m) } }; for (const e of [list, card.list, menu]) e.onkeydown = (k) => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); k.target.click() } }
for (const t of ['wheel', 'pointerdown']) main.addEventListener(t, (e) => { if (e.target.closest('.scroll')) hands = performance.now() + 5000 }, { passive: true })
function aim() { const r = P?.rows[here()]; if (mode === 'script' && !run && r && !r.text && r.x?.isConnected && !body.matches('.keys') && !document.activeElement?.matches('input,.tx') && !document.querySelector('dialog[open],.boot.on')) r.x.focus({ preventScroll: true }) }      // an empty line always has the cursor
addEventListener('click', () => setTimeout(aim)); addEventListener('focus', aim)

// ---- every frame: slider, counter, needle, dial
const D = strip(cv, 'N'); let last = 0, needle = -51; const wave = new Float32Array(2048), SC = [[-40, -51], [-20, -46], [-10, -32], [-7, -23], [-5, -14], [-3, -3], [-2, 5], [-1, 14], [0, 23], [1, 32], [2, 40], [3, 47]], deflect = (rms) => { const d = 20 * Math.log10(Math.max(1e-6, rms) / .14); if (d <= -40) return -51; const i = SC.findIndex(s => s[0] > d); if (i < 0) return 49; const [a, b] = [SC[i - 1], SC[i]]; return a[1] + (b[1] - a[1]) * (d - a[0]) / (b[0] - a[0]) }
let printed = null, marks = []
function gauge() {
  const q = place(), T = P.T; if (printed !== T) { printed = T; marks = !q.all ? [[0, ''], [1, '']] : big() ? [[0, '처음'], [.25, '25%'], [.5, '50%'], [.75, '75%'], [1, long(q.all)]] : [...T.a.map(([s, d], i) => [s / T.all, d ? `${i + 1}` : '']).filter(m => m[1]), [1, clock(q.all)]] } D.set(q.all ? q.t / q.all : 0, q.all > 5990 ? q.t / 60 : q.t, marks); if (run?.src) sing(P.rows[run.n], q.f)
}
function tick(now) {
  requestAnimationFrame(tick); const dt = Math.min(.05, (now - last) / 1000 || 0), a = mic?.ana || ana; last = now; if (P) gauge(); if (boot_) count(dt, now); D.step(dt); glow(now, dt); turn(dt); a.getFloatTimeDomainData(wave); let s = 0; for (const x of wave) s += x * x; needle += (deflect(Math.sqrt(s / 2048)) - needle) * (1 - Math.exp(-dt * 13)); needle_.style.transform = `rotate(${needle.toFixed(2)}deg)`; if (booth) mike.style.setProperty('--p', (needle + 51).toFixed(1) + '%')
}
let dragging = false; cv.onpointerdown = cv.onpointermove = (e) => { const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * cv.offsetWidth; if (e.type === 'pointerdown') { if (x < D.span[0] || x > D.span[1] || mode !== 'script' || !P.T.all) return; dragging = !!run ? 2 : 1; halt(); cv.setPointerCapture(e.pointerId) } if (!dragging) return; const t = D.at(x) * P.T.all, n = Math.max(0, P.T.a.findLastIndex(([s, d]) => d && s <= t)); cue = [n, clamp(t - P.T.a[n][0], 0, P.T.a[n][1] * .98)]; render() }
cv.onpointerup = cv.onpointercancel = () => { const d = dragging; dragging = false; if (!d) return; hands = 0; follow(cue[0], true); if (d === 2) resume() }
let zoom = 1; const fit = () => {      // up to 1440 x 900 everything shrinks and grows together; in a bigger window keys and letters grow only a little, and the script gets the room
  const b = Math.min(innerWidth / 1440, innerHeight / 900); zoom = b > 1 ? 1 + (b - 1) * .27 : b; const w = Math.max(0, Math.ceil(innerWidth / zoom - 1440)), h = Math.max(0, Math.ceil(innerHeight / zoom - 900))
  stage.style.transform = `scale(${zoom})`; stage.style.setProperty('--w', w + 'px'); stage.style.setProperty('--h', h + 'px'); document.documentElement.style.setProperty('--k', zoom); D.size(clamp(devicePixelRatio * zoom, 1, 3), 1280 + w)
}; onresize = fit

// ---- keyboard, files
addEventListener('keydown', (e) => { if (e.key === 'Tab') body.classList.add('keys') }, true)      // the ring around a key is for people who walk with Tab
addEventListener('pointerdown', () => { body.classList.remove('keys'); if (note_) { note_ = null; render() } }, true)   // a notice has been read once the hand moves on
addEventListener('keydown', (e) => { if (set.open && !document.querySelector('.pop[open],.boot.on') && !e.repeat) { if (e.key === 'Escape') { e.preventDefault(); shut() } else if (e.code === 'Space' && booth) { e.preventDefault(); record() } } if (document.querySelector('dialog[open],.boot.on') || e.target.matches('input,.tx') || e.repeat) return; if (e.code === 'Space') { e.preventDefault(); run ? halt() : TK[1].classList.contains('dim') || press.play() } else if (e.key === 'Escape') { if (query) { const f = query.answers.at(-1)[1]; query = null; f?.(); render() } else halt() } }, true)
$('#file').onchange = (e) => { addFile(e.target.files[0]); e.target.value = '' }; addEventListener('dragover', (e) => { e.preventDefault(); body.classList.add('over') }); addEventListener('dragleave', (e) => { if (!e.relatedTarget) body.classList.remove('over') }); addEventListener('drop', (e) => { e.preventDefault(); body.classList.remove('over'); if (!set.open) addFile(e.dataTransfer.files[0]) }); addEventListener('paste', async (e) => { const t = e.clipboardData?.getData('text/plain'); if (!t?.trim() || mode !== 'script' || e.target.closest?.('input,.tx') || document.querySelector('dialog[open],.boot.on')) return; try { addPad(await read(t)) } catch (e) { oops(e) } }); addEventListener('contextmenu', (e) => { if (!e.target.matches('input,.tx,pre')) e.preventDefault() })

// ---- what the program is doing
async function look() {
  const was = S; S = await get('/state'); if (was.learn && !S.learn) S.why ? note('학습 실패', S.why) : note('학습 완료', '배운 목소리로 바로 사용 가능');
  if (boot_ && S.is !== 'waking') { const end = () => { boot_ = false; shade(); if (S.is === 'ready' && mode === 'warm') { go('script'); first() } aim() }; S.is === 'ready' && far ? setTimeout(end, 700) : end() } shade()
  veil.style.opacity = S.is === 'ready' ? 0 : S.is === 'waking' ? .6 : .75; nudge(); render(); if (!watching && (S.is === 'waking' || S.learn || fetching())) { watching = true; setTimeout(() => { watching = false; look().catch(() => { }) }, 700) }
}
const es = new EventSource('/alive'); es.onmessage = (e) => { if (e.data.startsWith('form ')) return filled(e.data.slice(5)); if (e.data === 'close') ask('종료 확인', '프로그램을 종료해드릴까요?\n\n' + (S.learn ? '학습 중. 종료하면 학습 내용이 사라짐' : booth ? '녹음 중. 지금까지 녹음한 줄은 저장됨' : '저장 중. 종료하면 중단되며, 만들어 둔 소리는 남음'), [['종료', () => frame('quit')], ['계속 사용']]) }; es.onerror = () => { gone = true; S.is = 'broken'; halt(); render() }; es.onopen = () => { if (gone) location.reload() }
await Promise.all(['500 20px F1', '600 20px F1', '600 40px N'].map(f => document.fonts.load(f, '가0'))); fit(); [pads, laws] = await Promise.all([get('/pads'), get('/laws')]); P = pads.find(p => p.id === keep.pad) || pads[0]; if (!P) { P = { title: '', made: Date.now() / 1000, rows: [blank()] }; pads.push(P) } for (const p of pads) if (!p.rows.length) p.rows.push(blank()); cue = [clamp(keep.pos?.[P.id] ?? 0, 0, P.rows.length - 1), 0]
if (!keep.read) welcome(); await look(); follow(cue[0], true); if (S.back) note('업데이트 실패', '이전 버전으로 되돌림', 15); else if (keep.version && keep.version !== S.version) note('업데이트 완료', `버전 ${S.version}`, 15); remember({ version: S.version }); dial.a = AN[dial.i]; requestAnimationFrame(tick); document.documentElement.dataset.on = 1
