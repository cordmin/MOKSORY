// The progress window: a scale over a milled groove, a slider that travels in it, and a drum counter. 1 unit = 1 page pixel, y up, z towards the viewer.
import * as T from 'three'
let W = 1280, A1 = 1034      // these two follow the width of the page: the scale gets longer, the counter stays at the right end
const H = 72, A0 = 40, GY = 46, Z0 = 10
const X = (x) => x - 640, Y = (y) => H / 2 - y, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (t) => t * t * (3 - 2 * t), at = (v) => A0 + v * (A1 - A0)
const paper = (w, h, f, k = 2) => { const c = document.createElement('canvas'); c.width = w * k; c.height = h * k; const g = c.getContext('2d'); g.scale(k, k); f(g, w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t }

export function strip(canvas, font) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); gl.toneMapping = T.ACESFilmicToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap
  const s = new T.Scene(), cam = new T.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 1, 1000); cam.position.z = 400; s.background = new T.Color('#080808')
  const room = new T.Scene(), box = (c, w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: c, side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m) }
  room.background = new T.Color('#141312'); box('#fff3e2', 9, 2.2, 0, 7, 5); box('#6d655a', 3, 6, -8, 1, 4); box('#4c4944', 3, 6, 8, 0, 4); box('#2a2826', 12, 3, 0, -7, 4)
  s.environment = new T.PMREMGenerator(gl).fromScene(room, .04).texture; s.environmentIntensity = 1.9
  const sun = new T.DirectionalLight('#fff2e2', 2.3); sun.position.set(-60, 260, 330); sun.castShadow = true; sun.shadow.mapSize.set(4096, 512); Object.assign(sun.shadow.camera, { left: -W / 2, right: W / 2, top: 120, bottom: -120, near: 10, far: 900 }); sun.shadow.radius = 4; sun.shadow.bias = -.0006; s.add(sun)
  let into = s; const metal = (color, roughness = .5, metalness = .6, o = {}) => new T.MeshStandardMaterial({ color, roughness, metalness, ...o }), add = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; into.add(o); return o }, flat = (w, h, map, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, transparent: true, toneMapped: false })); m.position.set(x, y, z); into.add(m); return m }
  const rr = (q, w, h, r) => { const [a, b] = [w / 2, h / 2]; q.moveTo(-a + r, -b); q.lineTo(a - r, -b); q.quadraticCurveTo(a, -b, a, -b + r); q.lineTo(a, b - r); q.quadraticCurveTo(a, b, a - r, b); q.lineTo(-a + r, b); q.quadraticCurveTo(-a, b, -a, b - r); q.lineTo(-a, -b + r); q.quadraticCurveTo(-a, -b, -a + r, -b) }
  const block = (w, h, r, d, b, hole) => { const p = new T.Shape(); rr(p, w, h, r); if (hole) { const q = new T.Path(); rr(q, ...hole); p.holes.push(q) } return new T.ExtrudeGeometry(p, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 4, curveSegments: 12 }).translate(0, 0, b) }
  const grain = paper(1280, 72, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},${Math.random() * .13})`; g.fillRect(Math.random() * w - 100, Math.random() * h, 60 + Math.random() * 340, .5) } }); grain.colorSpace = T.NoColorSpace

  // sheet, groove, printed scale
  const sheet = add(new T.PlaneGeometry(W, H), metal('#454649', .66, .6, { roughnessMap: grain, bumpMap: grain, bumpScale: .4 }), 0, 0, Z0), len = () => A1 - A0 + 24, len0 = len()
  const slit = () => paper(len(), 16, (g, w) => { const slot = (y, c, h = 7) => { g.fillStyle = c; g.beginPath(); g.roundRect(5, y, w - 10, h, h / 2); g.fill() }; slot(5.2, '#ffffff30'); slot(4, '#000000'); const b = g.createLinearGradient(0, 4, 0, 11); b.addColorStop(0, '#020202'); b.addColorStop(.6, '#0b0b0b'); b.addColorStop(1, '#1d1c1b'); slot(4.4, b, 6.4) }, 4), groove = flat(len0, 16, slit(), X((A0 + A1) / 2), Y(GY) - .5, Z0 + .4)
  const scale = flat(W, H, null, 0, 0, Z0 + .6), print = (marks) => {
    scale.material.map?.dispose(); scale.material.map = paper(W, H, (g) => {
      g.fillStyle = '#b9b1a1'; for (let i = 0; i <= 100; i++) { const l = (i % 10 ? i % 5 ? 4 : 6 : 9) * .9; g.fillRect(at(i / 100) - .5, 36 - l, 1, l) } for (const [v] of marks) g.fillRect(at(v) - .8, 24, 1.6, 12)
      g.fillStyle = '#d5cebf'; g.font = `600 13px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; let edge = -99; const end = marks.at(-1); for (const m of marks) { const [v, t] = m, w = g.measureText(t).width / 2 + 5; if (!t || at(v) - w < edge || m !== end && at(v) + w > at(end[0]) - g.measureText(end[1]).width / 2 - 5) continue; g.fillText(t, at(v), 14); edge = at(v) + w }      // crowded names are left out, the last one always stays
    }, 3); scale.material.needsUpdate = true
  }
  // slider
  const cap = new T.Group(), part = (g, m, x, y, z) => cap.add(add(g, m, x, y, z)); s.add(cap); part(block(17, 34, 3, 9, 1.8), metal('#77787b', .5, .75), 0, 0, Z0); part(new T.BoxGeometry(2, 30, 1), metal('#ffb14a', .5, 0, { emissive: '#ff9a2c', emissiveIntensity: .35 }), 0, 0, Z0 + 9); for (const k of [-5, 5]) part(new T.BoxGeometry(1, 27, .8), metal('#26272a', .6, .5), k, 0, Z0 + 8.8); cap.position.y = Y(GY)
  // drum counter
  const counter = into = new T.Group(); s.add(counter)
  const R = { x: 1140, y: 36, w: 23, gap: 26, r: 47, h: 38 }, DX = [0, 1, 2, 3].map(k => R.x + k * R.gap + (k > 1 ? 11 : 0)), cx = (DX[0] + DX[3]) / 2, full = DX[3] - DX[0] + R.w + 1, cm = metal('#3a3b3e', .52, .55)
  const digits = metal('#fff', .55, 0, { map: paper(64, 640, (g) => { g.fillStyle = '#121211'; g.fillRect(0, 0, 64, 640); g.fillStyle = '#efe7d6'; g.font = `600 54px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i < 10; i++) g.fillText(i, 32, 640 - (i * 64 + 32) + 3) }) })
  const drums = DX.map(x => { const g = new T.CylinderGeometry(R.r, R.r, R.w, 120, 1, true), o = add(g, digits, X(x), Y(R.y), -R.r + 6 + Z0); g.rotateZ(Math.PI / 2); const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) > 0 ? 1 : 0, (i % 121) / 120); o.receiveShadow = o.castShadow = false; return { o, v: 0 } })
  add(block(full + 14, R.h + 14, 5, 9, 1.6, [full, R.h, 3]), cm, X(cx), Y(R.y), Z0); for (const k of [0, 1, 2]) add(new T.BoxGeometry(DX[k + 1] - DX[k] - R.w - 1, R.h + 2, 7), cm, X((DX[k] + DX[k + 1]) / 2), Y(R.y), 4.5 + Z0)
  const shade = paper(8, 64, (g) => { const b = g.createLinearGradient(0, 0, 0, 64); b.addColorStop(0, '#000000ee'); b.addColorStop(.3, '#00000030'); b.addColorStop(.5, '#00000000'); b.addColorStop(.72, '#00000038'); b.addColorStop(1, '#000000e0'); g.fillStyle = b; g.fillRect(0, 0, 8, 64) }); for (const x of DX) flat(R.w + 1, R.h, shade, X(x), Y(R.y), 8 + Z0)
  for (const y of [-6, 6]) add(new T.SphereGeometry(1.7, 16, 10), metal('#d8cfbd', .6, 0), X((DX[1] + DX[2]) / 2), Y(R.y + y), 8.2 + Z0).castShadow = false

  const st = { p: 0, n: 0 }, now = { p: 0, n: 0 }; let key = '', stale = true
  const widen = (w) => {
    W = w; A1 = w - 246; key = ''; for (const c of [cam, sun.shadow.camera]) { c.right = w - 640; c.updateProjectionMatrix() } for (const m of [sheet, scale]) { m.scale.x = w / 1280; m.position.x = X(w / 2) }
    groove.material.map.dispose(); groove.material.map = slit(); groove.scale.x = len() / len0; groove.position.x = X((A0 + A1) / 2); counter.position.x = w - 1280
  }
  return {
    set(p, n, marks) { const k = JSON.stringify(marks); if (k !== key) { key = k; print(marks); stale = true } st.p = clamp(p); st.n = Math.max(0, n) },
    step(dt) {                                                      // draws only when something moved, so the graphics card stays free for making the voice
      const far = Math.abs(st.p - now.p) > 1e-5 || Math.abs(st.n - now.n) > 1e-4; if (!far && !stale) return false
      stale = false; now.p += (st.p - now.p) * (1 - Math.exp(-dt * 10)); if (Math.abs(st.p - now.p) < 1e-4) now.p = st.p; now.n += (st.n - now.n) * (Math.abs(st.n - now.n) > 1.5 ? 1 - Math.exp(-dt * 7) : 1); cap.position.x = X(at(now.p))
      let m = Math.floor(now.n / 60) * 100 + now.n % 60, carry = ease(clamp((m % 1 - .72) / .28)), q = Math.floor(m)      // each wheel moves only while the one to its right passes nine
      for (let k = 3; k >= 0; k--) { const lim = k === 2 ? 6 : 10, d = q % 10; drums[k].v = d + (d === lim - 1 && lim === 6 ? carry * 5 : carry); carry = d === lim - 1 ? carry : 0; q = Math.floor(q / 10) }
      drums.forEach(d => d.o.rotation.x = (d.v + .5) / 5 * Math.PI); gl.render(s, cam); return true
    },
    at: (x) => clamp((x - A0) / (A1 - A0)), get span() { return [A0 - 20, A1 + 20] }, size(k, w) { if (w !== W) widen(w); gl.setPixelRatio(k); gl.setSize(W, H, false); stale = true },
  }
}
