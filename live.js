/* What moves: monsters, people, characters, cards, the two dragons, the air over the places.
   One clock for everything; only what is in sight is drawn; nothing is loaded before it is seen. */
'use strict';
(() => {
const FR = document.documentElement.lang === 'fr', ROOT = document.body.dataset.root, LIVE = ROOT + 'live/';
const T = (fr, en) => FR ? fr : en;
const WORDS = { idle: T('Debout', 'Standing'), walk: T('Marche', 'Walking'), run: T('Course', 'Running'), attack: T('Attaque', 'Attack'), cast: T('Incantation', 'Casting'), slam: T('Coup au sol', 'Slam'), summon: T('Invocation', 'Summoning'),
  ultimate: T('Coup ultime', 'Ultimate'), breath: T('Souffle', 'Breath'), tail: T('Queue', 'Tail'), wing: T('Ailes', 'Wings'), fly: T('Vol', 'Flying'), hurt: T('Touché', 'Hurt'), die: T('Vaincu', 'Defeated'), fall: T('À terre', 'Struck down'), sit: T('Assis', 'Sitting'), ride: T('En selle', 'Riding') };
const TURNS = [T('de face', 'front'), T('de face, à gauche', 'front left'), T('à gauche', 'left'), T('de dos, à gauche', 'back left'), T('de dos', 'back'), T('de dos, à droite', 'back right'), T('à droite', 'right'), T('de face, à droite', 'front right')];

// ------------------------------------------------ the clock
const things = new Set(); let running = false, last = 0;
const eye = new IntersectionObserver(all => { for (const e of all) { const t = e.target._live; if (!t) continue; t.seen = e.isIntersecting; if (t.seen) { t.wake?.(); start(); } } }, { rootMargin: '120px' });
function start() { if (!running && !document.hidden) { running = true; requestAnimationFrame(step); } }
function step(ms) {
  const now = ms / 1000, dt = Math.min(.1, now - last); last = now; let any = false;
  for (const t of things) { if (!t.el.isConnected) { things.delete(t); continue; } if (t.seen) { any = true; t.tick(now, dt); } }
  drawCards(now, dt);
  running = any && !document.hidden; if (running) requestAnimationFrame(step);
}
document.addEventListener('visibilitychange', start);
function add(el, thing) { thing.el = el; el._live = thing; things.add(thing); eye.observe(el); return thing; }
const still = () => document.documentElement.classList.contains('calm');     // site.js decides: the switch, else the wish of the system
document.addEventListener('calm', () => { for (const t of things) { eye.unobserve(t.el); eye.observe(t.el); } for (const c of cards) c.last = 0; start(); });
const pictures = new Map();
function picture(name, from = LIVE) { let p = pictures.get(from + name); if (!p) { const i = new Image(); i.src = from + name; p = i.decode().then(() => i); p.catch(() => pictures.delete(from + name)); pictures.set(from + name, p); if (pictures.size > 40) pictures.delete(pictures.keys().next().value); } return p; }
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const dots = () => Math.min(2.5, Math.max(1, devicePixelRatio || 1));
const real = () => Math.max(.5, devicePixelRatio || 1);

// ------------------------------------------------ small ones in lists
function strip(box) {
  const d = JSON.parse(box.dataset.strip), [file, , , w, h] = d.s; let sheet, canvas, shown = '', asked = false, over = false, since = 0;
  const host = box.closest('a, .hover') || box;
  host.addEventListener('pointerenter', () => { over = true; since = 0; start(); }); host.addEventListener('pointerleave', () => over = false); host.addEventListener('focusin', () => over = true); host.addEventListener('focusout', () => over = false);
  add(box, {
    wake() { if (asked) return; asked = true; picture(file).then(i => { sheet = i; canvas = el('canvas'); canvas.width = w; canvas.height = h; canvas.setAttribute('aria-hidden', 'true'); const img = box.querySelector('img'); paint(0, 0); if (img) { canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', img.alt); canvas.removeAttribute('aria-hidden'); img.remove(); } box.append(canvas); }, () => { }); },
    tick(now, dt) { if (!sheet || still() && shown) return; const row = over && d.n[1] ? 1 : 0; since += dt; paint(row, Math.floor((row ? since : now + d.s[3] * .37) * d.fps[row]) % d.n[row]); }
  });
  function paint(r, c) { if (shown === r + ':' + c) return; shown = r + ':' + c; const g = canvas.getContext('2d'); g.clearRect(0, 0, w, h); g.drawImage(sheet, c * w, r * h, w, h, 0, 0, w, h); }
}

// ------------------------------------------------ a stage with somebody on it
class Actor {
  constructor() { this.clip = 'idle'; this.at = 0; this.row = 1; this.once = null; }
  play(clip) { this.once = null; this.at = 0; if (this.loops(clip)) this.clip = clip; else { this.clip = this.clip === 'sit' ? 'idle' : this.clip; this.once = clip; } this.need(clip); }
  get now() { return this.once || this.clip; }
}
class Beast extends Actor {
  constructor(d) { super(); this.d = d; this.form = 0; this.sheets = {}; this.need('idle'); }
  get clips() { return this.d.forms[this.form].clips; }
  loops(c) { return !!this.clips[c][9]; }
  need(c) { const s = this.clips[c]; if (!s || this.sheets[s[0]] !== undefined) return; this.sheets[s[0]] = null; picture(s[0]).then(i => { this.sheets[s[0]] = i; this.at = c === this.once ? 0 : this.at; this.fresh = true; start(); }, () => { }); }
  list() { const order = ['idle', 'walk', 'run', 'fly', 'attack', 'cast', 'slam', 'breath', 'tail', 'wing', 'summon', 'ultimate', 'hurt', 'die']; return Object.keys(this.clips).sort((a, b) => order.indexOf(a) - order.indexOf(b)); }
  get soft() { return this.clips.idle[7] < 1; }
  size() { const s = this.clips.idle; return [s[3] / s[7], s[4] / s[7], s[6] / s[7]]; }
  forward(dt) {
    let s = this.clips[this.now]; if (!this.sheets[s[0]]) { s = this.clips[this.clip]; if (!this.sheets[s[0]]) return ''; this.at += dt; return this.key = this.clip + (Math.floor(this.at * s[8]) % s[1]); }
    this.at += dt; let c = Math.floor(this.at * s[8]);
    if (this.once) { if (c >= s[1]) { const wait = this.once === 'die' ? 1.5 : .05; if (this.at > s[1] / s[8] + wait) { this.once = null; this.at = 0; return this.forward(0); } c = s[1] - 1; } } else c %= s[1];
    return this.key = this.now + c;
  }
  draw(g, x, y, k) {
    let name = this.now, s = this.clips[name]; if (!this.sheets[s[0]]) { name = this.clip; s = this.clips[name]; } const i = this.sheets[s[0]]; if (!i) return false;
    const [, n, rows, w, h, fx, fy, q, fps] = s; let c = Math.floor(this.at * fps); c = this.once === name ? Math.min(c, n - 1) : c % n;
    let r = this.row, m = false; if (this.d.forms[this.form].rows === 5 && r > 4) { m = true; r = 8 - r; } if (r >= rows) r = rows - 1;
    const z = k / q; g.save(); g.translate(x, y); if (m) g.scale(-1, 1); g.imageSmoothingEnabled = z !== Math.round(z) || z < 1; g.imageSmoothingQuality = 'high'; g.drawImage(i, c * w, r * h, w, h, -fx * z, -fy * z, w * z, h * z); g.restore(); return true;
  }
  label(c) { return WORDS[c] || c; }
}

// ---- characters, put together from their layers
let BOOK; const book = () => BOOK ??= fetch(LIVE + document.body.dataset.book).then(r => r.json());
const loaded = new Map();
async function bytes(name) { const r = await fetch(LIVE + name); if (!r.ok) throw Error(name); return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); }
function fetched(name, how) { let p = loaded.get(name); if (!p) { p = how(name); p.catch(() => loaded.delete(name)); loaded.set(name, p); } return p; }
async function unpack(name) {
  const b = await bytes(name), v = new DataView(b.buffer), n = v.getUint16(0, true), list = []; let at = 2, total = 0;
  for (let i = 0; i < n; i++, at += 8) { const q = { x: v.getInt16(at, true), y: v.getInt16(at + 2, true), w: v.getUint16(at + 4, true), h: v.getUint16(at + 6, true) }; list.push(q); total += q.w * q.h; }
  let z = at + total;
  for (const q of list) {
    const s = q.w * q.h, c = q.c = b.subarray(at, at + s), d = q.d = new Uint8Array(s); at += s;
    for (let i = 0, w = q.w; i < s; i++) if (c[i]) { const up = i >= w ? d[i - w] : 0; d[i] = b[z++] + (up || (i % w ? d[i - 1] : 0)); }
  }
  return list;
}
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function ramp(colour, metal) { // five tones of a dye, as the game mixes them
  const b = hex(colour).map(v => v / 255), top = Math.max(...b), mean = (b[0] + b[1] + b[2]) / 3, shade = .6 + .22 * mean * mean, dark = .38 + .26 * mean * mean, cool = [.2, .12, .34].map(v => v * top), q = [1, .97, .88], l = metal ? .64 : .42;
  return [i => b[i] + (q[i] - b[i]) * l, i => b[i], i => b[i] * shade + cool[i] * .11, i => b[i] * dark + cool[i] * .15, i => b[i] * .176 + cool[i] * .18].map(f => [0, 1, 2].map(i => Math.round(Math.min(1, Math.max(0, f(i))) * 255)));
}
class Hero extends Actor {
  /* look: { outfit, female, hair, hairColor, skin, eyes, eyeColor, worn: { armor: [layer, {part: colour}], ... }, hit: clip of the plain blow, ghost: [r, g, b], ride } */
  constructor(look, clips) { super(); this.list_ = clips; this.cell = new ImageData(192, 192); this.near = new Int16Array(192 * 192); this.paper = new OffscreenCanvasOr(192, 192); this.dress(look); }
  loops(c) { return !!this.K?.clips[this.real(c)]?.loop; }
  real(c) { return c === 'attack' ? this.look.hit || 'attack' : c === 'idle' && this.look.mount ? 'ride' : c === 'walk' && this.look.mount ? 'ride' : c === 'run' && this.look.mount ? 'ride_run' : c; }
  list() { return this.list_; }
  size() { return [84, 134, 132]; }
  get room() { return [160, 172, 12]; } // to each side, above the feet and below them: also for tall hats, wings and a staff held high
  label(c) { return WORDS[c]; }
  async dress(look) {
    this.look = look; const turn = this.turn = (this.turn || 0) + 1, K = this.K = await book(), g = look.female ? '_f' : '_m', styles = look.female ? K.hers : K.his, has = n => K.layers[n];
    const worn = look.worn || {}, hat = worn.head && has(worn.head[0]) ? worn.head[0] : null; let hair = 'hair_' + styles[look.hair || 0] + g; if (!has(hair)) hair = 'hair_' + styles[0] + g;
    if (hat && hat !== 'head_halo' && hat !== 'head_mask' && has(hair + '_under')) hair += '_under';
    let eyes = 'eyes_' + K.shapes[look.eyes || 0] + g; if (!has(eyes)) eyes = 'eyes_round' + g;
    const names = [['body_' + look.outfit + g, null], [hair, null], [eyes, null]]; let shaped = false;
    for (const p of ['armor', 'back', 'shield', 'weapon', 'head']) { if (!worn[p]?.[0]) continue; const n = worn[p][0] + (p === 'armor' ? (K.cuts[look.outfit] || '') + g : ''); if (has(n)) { names.push([n, worn[p][1]]); if (p === 'armor') shaped = true; } }
    const metas = await Promise.all(names.map(([n]) => fetched(has(n).m, x => fetch(LIVE + x).then(r => r.json())))); if (turn !== this.turn) return;
    let parts = names.map(([n, dye], i) => ({ n, dye, meta: metas[i], files: has(n).c, head: !!has(n).c.head }));
    if (metas[0].dye?.some(x => x[1] === 4)) parts = parts.filter(p => !p.n.startsWith('back_'));
    const armor = shaped ? null : worn.armor?.[1], cape = worn.back?.[1], shoes = worn.shoes?.[1]; let d = null;
    if (armor || cape || shoes) { d = {}; if (armor) for (const p of [1, 2, 3]) if (armor[p]) d[p] = armor[p]; if (armor && !cape && K.coats.includes(look.outfit)) { d[4] = armor[1]; d[5] = armor[2]; } else if (cape) { d[4] = cape[4]; d[5] = cape[5]; } if (shoes) d[6] = shoes[6]; }
    parts[0].dye = d; for (const p of parts) p.pal = this.paint(p, look, K);
    this.parts = parts; this.frames = {}; this.cacheKey = ''; this.ready = null; await this.need(this.now); this.need('idle');
  }
  paint(p, look, K) {
    const s = p.meta.pal, c = new Uint8Array(1024), R = new Set(p.meta.ramps), put = (at, list) => list.forEach((h, i) => c.set([...hex(h), 255], (at + i) * 4)); for (let i = 0; i < s.length; i += 2) c[i / 2] = parseInt(s.substr(i, 2).padEnd(2, '0'), 16);
    const hair = K.hair[look.hairColor || 0], skin = K.skin[look.skin || 0];
    if (R.has('skin')) put(1, skin); if (R.has('face')) put(24, K.face[look.skin || 0]); if (R.has('hair')) put(7, hair); if (R.has('brow')) put(18, [K.brow ? K.brow[look.hairColor || 0] : hair[3]]); if (R.has('iris')) put(13, K.eyes[look.eyeColor || 0]);
    if (R.has('mix')) [.5, .55, .5].forEach((m, i) => { const a = hex(skin[i + 1]), b = hex(hair[i + 2]); c.set([0, 1, 2].map(k => Math.floor(a[k] + (b[k] - a[k]) * m)).concat(255), (33 + i) * 4); });
    if (p.dye && p.meta.dye) { const r = {}; for (const k in p.dye) if (p.dye[k]) r[k] = ramp(p.dye[k], k == 1 || k == 3); for (const [i, part, tone] of p.meta.dye) { const q = r[part]; if (!q) continue; const t = tone / 60, a = Math.min(Math.floor(t), 3), f = Math.min(1, t - a); for (let k = 0; k < 3; k++) c[i * 4 + k] = Math.floor(q[a][k] + (q[a + 1][k] - q[a][k]) * f); } }
    return c;
  }
  async need(clip) {
    if (!this.parts) return; clip = this.real(clip); if (this.frames[clip] !== undefined) return; const g = this.look.female ? '_f' : '_m', parts = this.parts, frames = this.frames; frames[clip] = null; const seat = p => `sit@${p.meta.seats[this.look.outfit + g] ?? p.meta.seats[this.look.outfit] ?? 0}`;
    try { const got = await Promise.all(parts.map(async p => { const c = p.head ? 'head' : clip === 'sit' && p.meta.seats && p.files[seat(p)] ? seat(p) : p.files[clip] ? clip : p.files[clip + g] ? clip + g : null; return c ? { c, n: p.files[c][1], list: await fetched(p.files[c][0], unpack) } : null; })); frames[clip] = got; if (this.frames === frames) { if (this.real(this.now) === clip) this.at = 0; this.fresh = true; start(); } } catch (e) { delete frames[clip]; }
  }
  frame(clip, dt) {
    const k = this.K.clips[clip]; let c = Math.floor(this.at * k.fps); const once = !k.loop;
    if (once) { if (c >= k.n) { if (this.at > k.n / k.fps + (clip === 'fall' ? 1.5 : .05)) { this.once = null; this.at = 0; return null; } c = k.n - 1; } } else c = c < k.n ? c : k.start + (c - k.start) % (k.n - k.start);
    return c;
  }
  forward(dt) {
    if (!this.parts) return ''; let clip = this.real(this.now); if (!this.frames[clip]) { clip = this.real('idle'); if (!this.frames[clip]) return ''; } this.at += dt; let c = this.frame(clip); if (c === null) { clip = this.real(this.now); if (!this.frames[clip]) clip = this.real('idle'); c = this.frame(clip) ?? 0; }
    if (this.follow != null) c = this.follow % this.K.clips[clip].n; this.shown = [clip, c]; return this.key = clip + c;
  }
  compose() {
    const [clip, c] = this.shown, row = this.row, key = clip + c + ':' + row; if (this.cacheKey === key) return; this.cacheKey = key;
    const out = this.cell.data, near = this.near, parts = this.parts, got = this.frames[clip], body = parts[0], use = []; out.fill(0); near.fill(32000); let armour = -1, cape = -1, hair = -1;
    parts.forEach((p, i) => {
      const f = got[i]; if (!f) return; let q, sx = 0, sy = 0, sz = 0;
      if (p.head) { const a = body.meta.anchors[clip][row][c], tilt = a[3] + (p.meta.closed && body.meta.blink[clip]?.includes(c) ? p.meta.closed : 0); q = f.list[row * f.n + tilt]; [sx, sy, sz] = a; if (p.n.startsWith('hair_')) hair = use.length; }
      else { if (c >= f.n) return; q = f.list[row * f.n + c]; if (p.n.startsWith('armor_')) armour = use.length; if (p.n.startsWith('back_')) cape = use.length; }
      if (q?.w) use.push({ q, x: q.x + sx, y: q.y + sy, z: sz * 2, pal: p.pal, first: i === 0 }); else if (p.n.startsWith('hair_')) hair = -1;
    });
    use.forEach((u, n) => {
      const { q, x, y, z, pal } = u, over = n === armour && row >= 3 && row <= 5 ? [hair, cape].filter(i => i >= 0).map(i => use[i]) : null;
      for (let j = 0; j < q.h; j++) { const Y = y + j; if (Y < 0 || Y > 191) continue; for (let i = 0; i < q.w; i++) {
        const v = q.c[j * q.w + i]; if (!v) continue; const X = x + i; if (X < 0 || X > 191) continue; const o = Y * 192 + X, d = q.d[j * q.w + i] * 4 + z - (n ? 1 : 0); if (d > near[o]) continue;
        if (over && over.some(h => { const a = X - h.x, b = Y - h.y; return a >= 0 && b >= 0 && a < h.q.w && b < h.q.h && h.q.c[b * h.q.w + a]; })) continue;
        near[o] = d; const a = pal[v * 4 + 3] / 255, p = o * 4; for (let k = 0; k < 3; k++) out[p + k] = pal[v * 4 + k] * a + out[p + k] * (1 - a); out[p + 3] = Math.max(out[p + 3], pal[v * 4 + 3]);
        if (this.look.ghost) this.pale(out, p, v, Y);
      } }
    });
    this.paper.getContext('2d').putImageData(this.cell, 0, 0);
  }
  pale(o, p, v, Y) { // an echo of the Old Kingdom: washed out, and gone towards the ground
    const G = this.look.ghost, high = (173 - Y) / 92, grey = (o[p] * .3 + o[p + 1] * .55 + o[p + 2] * .15) / 255, wave = .5 + .5 * Math.sin(high * 9), eyes = v >= 13 && v <= 18 && Y < 120, there = Math.min(1, Math.max(0, high / .62)), T = [.78, .98, 1.02];
    for (let k = 0; k < 3; k++) { const q = eyes ? G[k] * 1.9 + .25 : (grey + (o[p + k] / 255 - grey) * .38) * (T[k] + (G[k] - T[k]) * .22) * 1.12 + G[k] * (.06 + .1 * wave); o[p + k] = Math.min(255, q * 255); } o[p + 3] = 255 * (.05 + .82 * there * there * (3 - 2 * there));
  }
  draw(g, x, y, k) { if (!this.shown || !this.frames[this.shown[0]]) return false; this.compose(); g.imageSmoothingEnabled = k !== Math.round(k); g.imageSmoothingQuality = 'high'; g.drawImage(this.paper, x - 96 * k, y - 173 * k, 192 * k, 192 * k); return true; }
}
function OffscreenCanvasOr(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

/** Somebody on an animal: the animal as it is in the game for riders, with the seat measured on every picture. */
class Rider extends Hero {
  constructor(look, clips, beast, saddle) { super(look, clips); this.beast = new Beast(beast); this.saddle = saddle; }
  size() { const [w, h] = this.beast.size(), k = this.saddle.scale; return [Math.max(w * k, 90), Math.max(h * k, 150), Math.max(h * k, 150)]; }
  play(c) { super.play(c); this.beast.play(c === 'run' && !this.beast.clips.run ? 'walk' : c); }
  forward(dt) { const quick = this.clip === 'walk' ? 1.35 : 1; this.beast.row = this.row; const a = this.beast.forward(dt * quick); const s = this.beast.clips[this.beast.now]; const c = Math.floor(this.beast.at * s[8]) % s[1]; this.column = c; if (this.clip === 'run') this.follow = Math.floor(c * 8 / s[1]); else this.follow = null; return a + super.forward(dt); }
  draw(g, x, y, k) {
    const S = this.saddle, runs = this.clip === 'run' && S.run, list = runs ? S.run : this.clip === 'idle' ? S.idle : S.walk, n = list.length / 8, [sx, sy] = list[this.row * n + this.column % n], z = k * S.scale, before = !runs && S.before.includes(this.row);
    const man = () => super.draw(g, x + (sx - S.feet[0]) * z, y + (sy - S.feet[1]) * z + 32 * k, k); let ok;
    if (before) { ok = man(); this.beast.draw(g, x, y, z); } else { ok = this.beast.draw(g, x, y, z); man(); } return ok;
  }
}

function stage(box, actor, options = {}) {
  const canvas = el('canvas'), g = canvas.getContext('2d'), fig = box.querySelector('img'), view = el('div', 'view'), tools = el('div', 'tools'); let W = 0, H = 0, k = 1, foot = 0, exact = null, old = '', alive = false, drag = null, aura = null;
  box.prepend(view); view.append(canvas); if (fig) view.append(fig); canvas.tabIndex = 0; canvas.setAttribute('role', 'img');
  const name = box.dataset.name || ''; const say = () => canvas.setAttribute('aria-label', `${name}, ${TURNS[actor.row]}. ${T('Flèches gauche et droite pour tourner.', 'Left and right arrow keys to turn.')}`);
  const turn = by => { actor.row = (actor.row + by + 8) % 8; old = ''; say(); start(); if (still()) thing.tick(0, 0); };
  const button = (cls, text, label, go) => { const b = el('button', cls, text); b.type = 'button'; if (label) { b.setAttribute('aria-label', label); b.title = label; } b.onclick = go; return b; };
  view.append(button('turn l', '', T('Tourner à gauche', 'Turn left'), () => turn(1)), button('turn r', '', T('Tourner à droite', 'Turn right'), () => turn(-1)));
  canvas.onkeydown = e => { if (e.key === 'ArrowLeft') { turn(1); e.preventDefault(); } if (e.key === 'ArrowRight') { turn(-1); e.preventDefault(); } };
  canvas.onpointerdown = e => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); }; canvas.onpointermove = e => { if (drag == null) return; const d = e.clientX - drag; if (Math.abs(d) > 34) { turn(d < 0 ? 1 : -1); drag = e.clientX; } }; canvas.onpointerup = canvas.onpointercancel = () => drag = null;
  const list = () => { tools.replaceChildren(...actor.list().map(c => { const b = button('', actor.label(c), '', () => { actor.play(c); mark(); start(); }); b.dataset.c = c; return b; }), ...(options.more || [])); mark(); };
  const mark = () => tools.querySelectorAll('[data-c]').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === actor.clip));
  box.append(tools); list(); say();
  function fit() {
    const r = view.getBoundingClientRect(); if (!r.width) return; const q = real(); W = canvas.width = exact?.[0] || Math.round(r.width * q); H = canvas.height = exact?.[1] || Math.round(r.height * q);
    // One painted dot is always a whole number of dots of the screen; only the giants, which are stored smaller, may have any size.
    const [w, h, up] = actor.size(), [wide, above, below] = aura ? [160, 200, 36] : actor.room || [w / .8, up + h * .17, h * .17]; let z = Math.min(W / wide, H / (above + below), 3.2 * q); if (!actor.soft) z = Math.max(1, Math.floor(z));
    k = z; foot = Math.round(aura || actor.room ? H / 2 + (above - below) / 2 * k : H * .5 + up * k * .5 + Math.min(16 * k, H * .04)); old = '';
  }
  const sizes = new ResizeObserver(([e]) => { const s = e.devicePixelContentBoxSize?.[0]; exact = s ? [s.inlineSize, s.blockSize] : null; fit(); start(); });
  try { sizes.observe(canvas, { box: 'device-pixel-content-box' }); } catch { sizes.observe(canvas); }
  const thing = add(box, {
    list, mark, actor, fit, set aura(v) { aura = v; fit(); start(); }, get aura() { return aura; },
    tick(now, dt) {
      if (!W) return; const key = actor.forward(still() && !actor.once ? 0 : dt) + ':' + actor.row + ':' + actor.form; if (key === old && !aura && !actor.fresh) return; old = key; actor.fresh = false;
      g.clearRect(0, 0, W, H); const x = Math.round(W / 2), y = foot, sw = Math.max(26, actor.size()[0] * .36) * k;
      const s = g.createRadialGradient(x, y, 0, x, y, sw); s.addColorStop(0, 'rgba(0,0,0,.55)'); s.addColorStop(.6, 'rgba(0,0,0,.3)'); s.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.translate(x, y); g.scale(1, .36); g.translate(-x, -y); g.fillStyle = s; g.fillRect(x - sw, y - sw, sw * 2, sw * 2); g.restore();
      if (options.person && W > 500) options.person(g, x - Math.max(actor.size()[0] * .5 * k + 62 * k, 0), y, k);
      if (aura) { const R = Math.min(120 * k, W * .49, (H - y) / .42), f = g.createRadialGradient(x, y, 0, x, y, R); f.addColorStop(0, 'rgba(150,225,255,.75)'); f.addColorStop(.55, 'rgba(60,150,255,.34)'); f.addColorStop(1, 'rgba(30,90,255,0)'); g.save(); g.translate(x, y); g.scale(1, .42); g.translate(-x, -y); g.globalAlpha = aura / 4; g.fillStyle = f; g.fillRect(x - R, y - R, R * 2, R * 2); g.restore(); paintAura(g, x, y, k, aura, now, 0, W, H); } const ok = actor.draw(g, x, y, k); if (aura) paintAura(g, x, y, k, aura, now, 1, W, H);
      if (ok && !alive) { alive = true; box.classList.add('alive'); fig?.remove(); mark(); }
      if (!actor.once && tools._was) { tools._was = null; } 
    }
  });
  thing.ratio = () => k; return thing;
}

// ------------------------------------------------ shaders: the foil of the cards and the blaze around a hero, both taken over from the game
const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
#define saturate(x) clamp(x, 0., 1.)
float Hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 Hash2(vec2 p){ float n = Hash(p); return vec2(n, Hash(p + n + 17.17)); }
float Noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(Hash(i), Hash(i + vec2(1, 0)), f.x), mix(Hash(i + vec2(0, 1)), Hash(i + 1.), f.x), f.y); }
float Fbm(vec2 p){ return Noise(p) * .53 + Noise(p * 2.03 + 13.7) * .27 + Noise(p * 4.1 + 31.1) * .13 + Noise(p * 8.3 + 57.9) * .07; }
vec3 Screen(vec3 c){ c = saturate(c); return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
in vec2 uv; out vec4 color;
`;
const CARD = HEAD + `
uniform sampler2D _Back, _Figure, _Name; uniform vec4 _Span, _Tilt, _Light; uniform float _Grade;
const vec2 Card = vec2(168, 232), Heart = vec2(84, 108);
#define T _Tilt.w
vec3 Hue(float h){ return .5 + .5 * cos(6.2832 * (h + vec3(0, .33, .67))); }
float Box(vec2 p, vec2 low, vec2 high, float r){ vec2 d = abs(p - (low + high) * .5) - (high - low) * .5 + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
float Cover(float away){ return saturate(.5 - away / max(_Span.z, .4)); }
vec4 Look(sampler2D s, vec2 c){ vec2 q = c / Card; if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) return vec4(0); return textureLod(s, q, max(0., log2(_Span.z * 2.))); }
vec2 Splinters(vec2 p){ vec2 cell = floor(p), f = fract(p); float best = 8., second = 8., id = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 g = vec2(x, y), d = g + Hash2(cell + g) - f; float q = dot(d, d); if (q < best){ second = best; best = q; id = Hash(cell + g + 3.3); } else if (q < second) second = q; }
  return vec2(id, sqrt(second) - sqrt(best)); }
float Glints(vec2 p, float size, float density, float speed){ vec2 cell = floor(p / size), f = fract(p / size); float all = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 g = cell + vec2(x, y), h = Hash2(g); if (Hash(g + 7.7) > density) continue; vec2 d = abs((vec2(x, y) + h - f) * size);
    float beat = pow(saturate(sin(T * speed * (.6 + h.x) + h.y * 6.2832)), 6.); all += beat * (exp(-dot(d, d) * .55) * 1.6 + exp(-d.x * 1.5 - d.y * .33) * .9 + exp(-d.y * 1.5 - d.x * .33) * .9); }
  return all; }
float Stars(vec2 p, float size){ vec2 cell = floor(p / size), h = Hash2(cell), d = (fract(p / size) - .2 - h * .6) * size; return exp(-dot(d, d) * 2.2) * step(.45, Hash(cell + 5.1)) * (.5 + .5 * sin(T * (1. + h.x * 2.) + h.y * 40.)); }
void main(){
  vec2 p = (uv - .5) * _Span.xy; p.y = -p.y;
  float sy = sin(_Tilt.x), cy = cos(_Tilt.x), sp = sin(_Tilt.y), cp = cos(_Tilt.y);
  vec3 X = vec3(cy, 0, -sy), Y = vec3(sy * sp, cp, cy * sp), N = cross(X, Y); const float Far = 620.;
  vec3 eye = vec3(0, 0, -Far), way = vec3(p, Far), q = eye - way * (dot(eye, N) / dot(way, N)); vec2 c = vec2(dot(q, X), dot(q, Y)) + Card * .5;
  float holo = saturate(_Grade), royal = saturate(_Grade - 1.), mythic = saturate(_Grade - 2.); vec2 lean = _Tilt.xy + (c - Card * .5) / 900.;
  float edge = Box(c, vec2(1), Card - 1., 12.), card = Cover(edge), pic = Cover(max(Box(c, vec2(10.4), Card - 10.4, 5.5), c.y - 189.));
  pic *= Cover(10.7 - abs(c.x - 84.) - abs(c.y - 190.5)) * mix(1., Cover(7.4 - min(abs(c.x - 13.), abs(c.x - 155.)) - abs(c.y - 13.)), royal);
  vec2 off = c - Heart; float r = length(off), a = atan(off.y, off.x); vec4 back = Look(_Back, c); vec3 rgb = back.rgb; float lum = dot(rgb, vec3(.3, .6, .1)); vec3 foil = vec3(0);
  if (_Grade > .5 && _Grade < 1.5){
    vec2 s = Splinters(c / 13.); float bands = pow(.5 + .5 * sin(dot(c, vec2(1, -.62)) * .13 + lean.x * 26. + lean.y * 15. + T * .5), 3.), flash = pow(.5 + .5 * cos(6.2832 * (s.x + lean.x * 2.7 + lean.y * 1.9 + T * .06)), 10.);
    foil = Hue(dot(c, vec2(.6, 1)) / 95. + lean.x * 3. + lean.y * 2.4) * (.10 + .55 * bands + .9 * flash); rgb += foil * (.12 + lum * 1.5) * pic; }
  else if (_Grade > 1.5 && _Grade < 2.5){
    vec2 s = Splinters(c / 21. + 4.); float rays = pow(.5 + .5 * sin(a * 12. + sin(a * 5. + T * .23) * 1.7 + T * .55 + lean.x * 12.), 3.) * smoothstep(14., 60., r);
    float flash = pow(.5 + .5 * cos(6.2832 * (s.x + lean.x * 2.4 + lean.y * 2.1 + T * .08)), 7.), rim = exp(-s.y * 26.); vec3 prism = Hue(r / 120. - T * .09 + s.x * .35 + lean.x * 2.5);
    foil = prism * (.12 + flash * .75 + rim * .35 * flash) + mix(vec3(1, .72, .25), _Light.rgb, .4) * rays * .75; rgb += foil * (.16 + lum * 1.25) * pic; }
  else if (_Grade > 2.5){
    vec2 deep = off - lean * 55.; float turn = T * .05 + r * .004, ss = sin(turn), cc = cos(turn); vec2 w = vec2(deep.x * cc - deep.y * ss, deep.x * ss + deep.y * cc) / 52.;
    float n = Fbm(w + Fbm(w * 1.7 + T * .03) * 1.6), m = Fbm(w * 1.4 + 9.2 - T * .02); vec3 tint = _Light.rgb * _Light.rgb;
    vec3 sky = tint * pow(saturate(n * 1.9 - .55), 2.2) * 1.1 + mix(tint, Hue(m + T * .03 + .55), .55) * pow(saturate(m * 2.1 - .85), 2.) * .75 + vec3(.006, .005, .022);
    sky += Stars(off - lean * 30., 17.) * 1.3 + Stars(off - lean * 60. + 40., 11.) * .9 + Stars(off - lean * 95. + 90., 7.) * .5;
    float halo = exp(-abs(r - 58. - 2. * sin(T)) * .35) * (.45 + .55 * sin(a * 3. - T * .9)) + exp(-abs(r - 66.) * .9) * .5; sky += mix(_Light.rgb, Hue(a / 6.2832 + T * .1), .55) * saturate(halo) * .9;
    float rays = pow(.5 + .5 * sin(a * 9. - T * .4 + sin(a * 4.) * 2.), 5.) * (1. - smoothstep(25., 125., r)); sky += tint * rays * .22 + tint * exp(-r * r / 1100.) * .35; sky *= mix(1., .25, smoothstep(168., 190., c.y)); rgb = mix(rgb, sky, .95 * pic); }
  float frame = card * (1. - pic), plate = Cover(Box(c, vec2(13.6, 191.6), Card - 13.6, 4.)); frame *= 1. - plate;
  float metal = pow(.5 + .5 * sin((c.x + c.y) * .045 + lean.x * 13. + lean.y * 9. + T * .7), 8.);
  rgb += frame * metal * mix(vec3(.5, .55, .65), vec3(1, .8, .4), royal) * (.35 + .45 * holo); rgb = mix(rgb, rgb * (.35 + 1.5 * Hue((c.x - c.y) / 150. + lean.x * 2.6 + T * .05)), frame * holo * (1. - royal) * .75);
  if (mythic > 0.){ float round = a / 6.2832, run = pow(.5 + .5 * cos(6.2832 * (round * 2. - T * .22)), 14.); vec3 dark = lum * lum * 1.1 * (.45 + _Light.rgb); rgb = mix(rgb, dark + Hue(round * 2. + T * .12) * (metal * .5 + .10) + (.4 + _Light.rgb) * run * 1.7, frame * .92); }
  float pop = 1. + .11 * royal + .05 * mythic + .008 * royal * sin(T * 1.6); vec2 foot = vec2(84, 178), near = _Tilt.xy * (15. + 12. * royal), f = (c - foot - near) / pop + foot; vec4 fig = Look(_Figure, f); fig.a *= mix(pic, Cover(c.y - 187.), royal);
  vec2 sh = (c - foot - near * .3 - vec2(3, 4) * royal) / pop + foot; float dim = textureLod(_Figure, sh / Card, 3.6).a * royal * card * Cover(c.y - 187.); rgb *= 1. - dim * .5 * (1. - plate);
  float lit = saturate(fig.a - Look(_Figure, f + vec2(-1.3 - lean.x * 5., -1.5)).a) * holo; vec3 body = fig.rgb + lit * mix(Hue(c.y / 80. + T * .1 + lean.x * 3.), _Light.rgb, .4) * (.45 + .4 * royal); rgb = mix(rgb, body, fig.a);
  float at = dot(c, vec2(.82, .57)), sweep = fract(T * (.13 + .05 * holo) + lean.x * .9 + lean.y * .6) * 640. - 160., g1 = (at - sweep) / 15., g2 = (at - sweep + 30.) / 5., g3 = (at - 105. - _Tilt.x * 330. - _Tilt.y * 240.) / 34.;
  float gloss = exp(-g1 * g1) * .30 + exp(-g2 * g2) * .22, rest0 = exp(-g3 * g3) * .10; rgb += (gloss * mix(vec3(1), Hue(at / 60. + T * .1) * 1.5, holo * .65) + rest0) * card * mix(1., .55, fig.a);
  vec2 write = (c - vec2(17, 193)) / vec2(134, 26); if (write.x > 0. && write.y > 0. && write.x < 1. && write.y < 1.) rgb = mix(rgb, mix(vec3(.034, .016, .007), vec3(.13, .012, .01), royal), texture(_Name, write).a);
  float alpha = max(card, fig.a), up = saturate((Card.y - c.y) / Card.y), away = max(edge, 0.); vec3 outside = vec3(0);
  if (_Grade > .5 && _Grade < 1.5) outside = mix(Hue(a / 6.2832 + T * .08), _Light.rgb, .45) * exp(-away * .26) * (.42 + .12 * sin(T * 1.7));
  else if (_Grade > 1.5){
    vec2 flow = vec2(c.x * .055, c.y * .036 + T * 1.15); float n = Fbm(flow + Fbm(flow * 1.8 + 5.) * .7), tall = 5. + 26. * n * (.35 + .75 * up) * (1. + .2 * mythic), fire = pow(saturate(1. - away / tall), 1.35);
    vec3 gold = mix(vec3(.95, .13, .01), vec3(1, .62, .12), fire) * fire * 1.25 + vec3(1, .85, .5) * pow(fire, 5.) * .7, star = mix(_Light.rgb, Hue(a / 6.2832 * 2. + T * .13 + n), .5); star = star * star * fire * 1.7 + pow(fire, 5.) * .6;
    float arc = pow(1. - abs(2. * Fbm(c * .035 + vec2(0, T * .5)) - 1.), 26.) * exp(-away * .09) * step(.4, Noise(vec2(T * 5., floor(a * 3.)))); outside = mix(gold, star + arc * (.6 + _Light.rgb) * 1.6, mythic);
    vec2 rise = vec2(c.x + sin(c.y * .06 + T) * 4., c.y + T * 26.), cell = floor(rise / 15.), h = Hash2(cell), d = (fract(rise / 15.) - .2 - h * .6) * 15.; float spark = exp(-dot(d, d) * 1.1) * step(.62, Hash(cell + 1.9)) * exp(-away * .055);
    outside += mix(vec3(1, .6, .15), .35 + _Light.rgb, mythic) * spark * 1.5; }
  vec2 rest = .5 - abs(uv - .5); outside *= smoothstep(0., .05, min(rest.x, rest.y)); float glow = saturate(max(outside.r, max(outside.g, outside.b))); vec3 sum = rgb * alpha + outside * (1. - alpha); float whole = alpha + glow * (1. - alpha);
  float glint = Glints(c + near * .5, 34., .18 + .2 * royal + .12 * mythic, 1.1) * holo * (.5 + .5 * royal) * mix(exp(-away * .1), 1., card); vec3 shine = glint * mix(vec3(1), mix(vec3(1, .85, .5), Hue(T * .1 + c.x / 90.), mythic), .5);
  shine += _Tilt.z * (exp(-r * r / 5200.) * 1.6 + .35 * card) * mix(vec3(1), _Light.rgb, .35); shine *= smoothstep(0., .04, min(rest.x, rest.y)); sum += shine; whole = saturate(max(whole, max(shine.r, max(shine.g, shine.b))));
  color = vec4(Screen(sum / max(whole, 1e-3)) * whole, whole);
}`;
const BLAZE = HEAD + `
uniform vec4 _Edge, _Heart, _Size, _Area, _Stage; uniform float _Heavy, _Speed, _Seed, _Outer, _Front, _T;
float Tongues(float y, float rows, float speed, float side, float seed){ float p = y * rows - _T * speed + side * .37 + seed, f = fract(p), size = Hash(vec2(floor(p), side * 7.3 + seed)); return f * f * (.25 + .75 * size) * (1. - smoothstep(.9, 1., f)); }
vec4 Burn(vec2 at, vec3 size, float speed, float seed, float heavy){
  float t = _T * speed, side = at.x < 0. ? -1. : 1., y = at.y / size.z, up = saturate(y), wide = mix(size.x, size.y, pow(up, .75)), across = abs(at.x) / wide, fan = at.x / wide;
  float streak = Noise(vec2(fan * 9. + seed * 3.1, y * 1.3 - t * 2.1)), fine = Noise(vec2(fan * 26. + seed, y * 2.2 - t * 3.4)), lean = y - max(across - .8, 0.) * .62;
  float reach = 1. + (Tongues(lean, 2.6, 2.3 * speed, side, seed) * .68 + Tongues(lean + .13, 5.3, 3.9 * speed, side, seed) * .36) * (.45 + .75 * up) + (fine - .5) * .12, inside = reach - across, top = .62 + .5 * streak + .14 * fine - y;
  float shape = smoothstep(0., .05, inside) * smoothstep(0., .12, top) * smoothstep(0., .09, y + .09 - .11 * across * across), depth = min(inside, top * 1.5), rim = 1. - smoothstep(.1, .42 + .25 * streak, depth), lines = smoothstep(.58, .8, fine) * (1. - smoothstep(.3, .9, depth));
  float hue = saturate(max(rim, lines)), solid = mix(heavy * (.75 + .25 * streak), .92, rim) * (1. - .45 * up * (1. - rim)); vec3 rgb = mix(_Heart.rgb, _Edge.rgb, hue); rgb *= mix(.45, 1., smoothstep(.02, .09, inside)); float a = shape * solid; return vec4(rgb * a, a); }
void main(){
  vec2 p = vec2(mix(_Area.x, _Area.y, uv.x), mix(_Area.z, _Area.w, uv.y)); vec4 c;
  if (_Front > 0.){ vec2 at = p + vec2(0, .16); vec4 near = Burn(at, _Size.xyz * vec3(.92, .9, .8), _Speed * 1.15, _Seed + 23.7, .5); vec3 col = near.rgb / max(near.a, .001); col = mix(col, _Edge.rgb * .55 + .25, .45);
    float side = saturate(abs(at.x) / _Size.x), high = saturate(at.y / 1.5), veil = mix(.42, .13, high) + .2 * side * side, lines = smoothstep(.45, .75, Noise(vec2(at.x / _Size.x * 7. + _Seed, at.y * .7 - _T * _Speed * 1.9)));
    veil *= (.55 + .75 * lines) * (.5 + .7 * _Heavy); float a = near.a * saturate(veil); c = vec4(col * a, a); }
  else { c = Burn(p, _Size.xyz, _Speed, _Seed, _Heavy); if (_Outer > 0.){ vec4 far = Burn(p, _Size.xyz * vec3(1.3, 1.42, 1.3), _Speed * .6, _Seed + 11.3, .05) * _Outer; c += far * (1. - c.a); } }
  vec3 lit = c.rgb / max(c.a, .001); lit /= pow(max(1., max(lit.r, max(lit.g, lit.b))), .45); color = vec4(Screen(lit) * c.a, c.a);
  // It thins out before the edge of the stage, so that it never ends in a straight line.
  vec2 at = vec2(_Stage.x + p.x, _Stage.w - _Stage.y - p.y); color *= smoothstep(0., .2, min(at.x, _Stage.z - at.x) / _Stage.z) * smoothstep(.01, .3, at.y / _Stage.w) * smoothstep(0., .05, 1. - at.y / _Stage.w);
}`;
let GL, glCanvas, programs = {};
function gl() {
  if (GL !== undefined) return GL; glCanvas = document.createElement('canvas'); GL = glCanvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false, depth: false }) || null; if (!GL) return null;
  glCanvas.addEventListener('webglcontextlost', e => { e.preventDefault(); GL = null; document.documentElement.classList.add('no-gl'); });
  GL.bindBuffer(GL.ARRAY_BUFFER, GL.createBuffer()); GL.bufferData(GL.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), GL.STATIC_DRAW); GL.enableVertexAttribArray(0); GL.vertexAttribPointer(0, 2, GL.FLOAT, false, 0, 0); return GL;
}
function program(name, source) {
  if (programs[name]) return programs[name]; const p = GL.createProgram(), part = (type, s) => { const x = GL.createShader(type); GL.shaderSource(x, s); GL.compileShader(x); if (!GL.getShaderParameter(x, GL.COMPILE_STATUS)) throw Error(name + ': ' + GL.getShaderInfoLog(x)); GL.attachShader(p, x); };
  part(GL.VERTEX_SHADER, '#version 300 es\nlayout(location=0) in vec2 a; out vec2 uv; void main(){ uv = a; gl_Position = vec4(a * 2. - 1., 0, 1); }'); part(GL.FRAGMENT_SHADER, source); GL.linkProgram(p); if (!GL.getProgramParameter(p, GL.LINK_STATUS)) throw Error(name + ': ' + GL.getProgramInfoLog(p));
  const u = {}; for (let i = 0, n = GL.getProgramParameter(p, GL.ACTIVE_UNIFORMS); i < n; i++) { const q = GL.getActiveUniform(p, i).name; u[q] = GL.getUniformLocation(p, q); } return programs[name] = { p, u };
}
function paper(w, h) { if (glCanvas.width < w || glCanvas.height < h) { glCanvas.width = Math.max(glCanvas.width, w); glCanvas.height = Math.max(glCanvas.height, h); } GL.viewport(0, glCanvas.height - h, w, h); GL.enable(GL.SCISSOR_TEST); GL.scissor(0, glCanvas.height - h, w, h); GL.clearColor(0, 0, 0, 0); GL.clear(GL.COLOR_BUFFER_BIT); }
const LADDER = [null, { e: [.55, 1.05, 1.7], h: [.95, 1.1, 1.25], heavy: .16, speed: .45, size: [.5, .6, .95], outer: 0 }, { e: [.32, .98, 2.1], h: [1.15, 1.35, 1.5], heavy: .3, speed: .6, size: [.6, .8, 1.6], outer: 0 }, { e: [.12, .85, 2.6], h: [1.05, 1.4, 1.7], heavy: .46, speed: .8, size: [.68, .98, 2.1], outer: 0 }, { e: [.02, .5, 3.2], h: [1, 1.4, 1.85], heavy: .62, speed: 1.15, size: [.86, 1.3, 2.75], outer: .6 }];
function paintAura(g, x, y, k, power, now, front, W0, H0) {
  const A = LADDER[power]; if (!A || !gl()) return; const m = 92 * k, room = A.outer ? 1.42 : 1, half = A.size[1] * room + .95, top = A.size[2] * room * 1.32, low = -.4, w = Math.round(half * 2 * m), h = Math.round((top - low) * m), soft = Math.min(1, 700 / h), W = Math.ceil(w * soft), H = Math.ceil(h * soft);
  const { p, u } = program('blaze', BLAZE); GL.useProgram(p); paper(W, H); GL.uniform4f(u._Edge, ...A.e, 1); GL.uniform4f(u._Heart, ...A.h, 1); GL.uniform4f(u._Size, ...A.size, 0); GL.uniform4f(u._Area, -half, half, low, top); GL.uniform4f(u._Stage, x / m, (H0 - y) / m, W0 / m, H0 / m); GL.uniform1f(u._Heavy, A.heavy); GL.uniform1f(u._Speed, A.speed); GL.uniform1f(u._Seed, 7.3); GL.uniform1f(u._Outer, A.outer); GL.uniform1f(u._Front, front); GL.uniform1f(u._T, (still() ? 3 : now) % 1000); GL.drawArrays(GL.TRIANGLES, 0, 3);
  g.imageSmoothingEnabled = true; g.drawImage(glCanvas, 0, 0, W, H, x - w / 2, y - top * m, w, h);
}

// ------------------------------------------------ cards
const LIGHT = [[1, .93, .8], [1, .45, .15], [.5, .85, 1], [.75, .7, 1], [.6, 1, .75], [.85, .65, .3], [.6, .95, .25], [1, .88, .5], [.68, .35, 1]].map(c => c.map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4));
const cards = new Set(), textures = new Map(), MARGIN = 1.36; let turnOf = 0;
function texture(source, colour = true) { const t = GL.createTexture(); GL.bindTexture(GL.TEXTURE_2D, t); GL.pixelStorei(GL.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); GL.pixelStorei(GL.UNPACK_COLORSPACE_CONVERSION_WEBGL, GL.NONE); GL.texImage2D(GL.TEXTURE_2D, 0, colour ? GL.SRGB8_ALPHA8 : GL.RGBA8, GL.RGBA, GL.UNSIGNED_BYTE, source); GL.generateMipmap(GL.TEXTURE_2D); GL.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_MIN_FILTER, GL.LINEAR_MIPMAP_LINEAR); GL.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_WRAP_S, GL.CLAMP_TO_EDGE); GL.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_WRAP_T, GL.CLAMP_TO_EDGE); return t; }
const load = async name => createImageBitmap(await (await fetch(LIVE + name)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
function written(text) { // the name, as large as the plate allows, in two lines when it is long
  const c = OffscreenCanvasOr(536, 104), g = c.getContext('2d'), fit = (l, m) => { g.font = `bold ${m}px "Liberation Sans", Arial, Helvetica, sans-serif`; return Math.min(m, Math.floor(m * 520 / Math.max(...l.map(t => g.measureText(t).width)))); }; let lines = [text], size = fit(lines, 58);
  if (size < 42 && text.includes(' ')) { let mid = -1; for (let i = 0; i < text.length; i++) if (/\s/.test(text[i]) && (mid < 0 || Math.abs(i - text.length / 2) < Math.abs(mid - text.length / 2))) mid = i; lines = [text.slice(0, mid), text.slice(mid + 1)]; size = fit(lines, 45); }
  g.font = `bold ${size}px "Liberation Sans", Arial, Helvetica, sans-serif`; g.fillStyle = '#fff'; g.textAlign = 'center'; lines.forEach((t, i) => g.fillText(t, 268, 52 + size * .36 - (lines.length === 1 ? 0 : (.5 - i) * size * 1.06))); return c;
}
async function dressCard(d) {
  const key = d.b + d.f + d.n; let t = textures.get(key); if (t) { textures.delete(key); textures.set(key, t); return t; }
  const [b, f] = await Promise.all([load(d.b), load(d.f)]); if (!gl()) throw Error('no gl'); t = { b: texture(b), f: texture(f), n: texture(written(d.n), false) }; b.close(); f.close(); textures.set(key, t);
  if (textures.size > 60) { const inUse = new Set([...cards].filter(c => c.seen).map(c => c.key)); for (const [k, v] of textures) { if (textures.size <= 50) break; if (!inUse.has(k)) { GL.deleteTexture(v.b); GL.deleteTexture(v.f); GL.deleteTexture(v.n); textures.delete(k); for (const c of cards) if (c.key === k) c.tex = null; } } } return t;
}
function card(box, shown) {
  const d = JSON.parse(box.dataset.card), canvas = el('canvas'), me = { d, key: d.b + d.f + d.n, box, el: box, seen: false, tex: null, asked: false, tilt: [0, 0], want: null, born: -1, shown, last: 0, seed: d.i * 1.37 % 20, canvas };
  canvas.setAttribute('aria-hidden', 'true'); box._live = me; cards.add(me); eye.observe(box);
  const lean = e => { const r = box.getBoundingClientRect(); me.want = [Math.max(-.6, Math.min(.6, (e.clientX - r.x - r.width / 2) / r.width * .8)), -Math.max(-.6, Math.min(.6, (e.clientY - r.y - r.height / 2) / r.height * .6))]; start(); };
  box.addEventListener('pointermove', lean); box.addEventListener('pointerdown', lean); for (const e of ['pointerleave', 'pointerup', 'pointercancel']) box.addEventListener(e, x => { if (e !== 'pointerup' || x.pointerType !== 'mouse') me.want = null; });
  me.wake = () => { if (me.asked && me.tex || me.busy) return; me.busy = true; me.asked = true; dressCard(d).then(t => { me.tex = t; me.busy = false; start(); }, () => { me.busy = false; cards.delete(me); }); }; me.tick = () => { }; things.add(me); return me;
}
function drawCards(now) {
  const list = [...cards].filter(c => { if (!c.el.isConnected) { cards.delete(c); return false; } return c.seen && c.tex && (!still() || !c.done) && now - c.last > .03; }); if (!list.length || !GL) return; const from = performance.now(), { p, u } = program('card', CARD); GL.useProgram(p); GL.uniform1i(u._Back, 0); GL.uniform1i(u._Figure, 1); GL.uniform1i(u._Name, 2);
  // Those that wait longest come first; a slow machine draws fewer of them at a time instead of stopping the page.
  list.sort((a, b) => (b.want ? 1e9 : 0) - (a.want ? 1e9 : 0) || a.last - b.last);
  for (const c of list) { drawCard(c, now, u); if (performance.now() - from > 9) break; }
}
function drawCard(c, now, u) {
  const r = c.box.clientWidth; if (!r) return; const q = dots() * (r < 150 ? 1.25 : 1), w = Math.min(1200, Math.ceil(r * MARGIN * q)), h = Math.ceil(w * 232 / 168); if (c.canvas.width !== w) { c.canvas.width = w; c.canvas.height = h; }
  const dt = Math.min(.1, now - c.last || .1); c.last = now; if (c.born < 0) c.born = now; const t = now % 3600 + c.seed, grade = c.d.g, since = now - c.born, s = .045 + .02 * grade, aim = c.want || (still() ? [.05, .03] : [Math.sin(t * .9) * s, Math.cos(t * .7) * s]), f = still() ? 1 : 1 - Math.exp(-9 * dt); c.tilt[0] += (aim[0] - c.tilt[0]) * f; c.tilt[1] += (aim[1] - c.tilt[1]) * f;
  let x = c.tilt[0], flash = 0; if (c.shown && !still()) { x += 1.42 * Math.exp(-5.5 * since) * Math.cos(since * 7); if (grade >= 1) flash = Math.min(1, since * 6) * Math.exp(-4.5 * since) * (.2 + .24 * grade); }
  paper(w, h); [c.tex.b, c.tex.f, c.tex.n].forEach((t, i) => { GL.activeTexture(GL.TEXTURE0 + i); GL.bindTexture(GL.TEXTURE_2D, t); });
  GL.uniform4f(u._Span, 168 * MARGIN, 232 * MARGIN, 168 * MARGIN / w, 0); GL.uniform4f(u._Tilt, x, c.tilt[1], flash, t); GL.uniform4f(u._Light, ...LIGHT[c.d.l], 1); GL.uniform1f(u._Grade, grade); GL.drawArrays(GL.TRIANGLES, 0, 3);
  const g = c.canvas.getContext('2d'); g.clearRect(0, 0, w, h); g.drawImage(glCanvas, 0, 0, w, h, 0, 0, w, h); if (!c.done) { c.done = true; c.box.append(c.canvas); c.box.classList.add('alive'); }
}
// A card taken into the hand.
function hold(box) {
  const d = JSON.parse(box.dataset.card), dialog = el('dialog', 'hold g' + d.g), big = el('div', 'card big g' + d.g), words = el('div', 'words'); big.dataset.card = box.dataset.card; const img = box.querySelector('img'); if (img) { const i = img.cloneNode(); i.loading = 'eager'; big.append(i); }
  words.innerHTML = `<p class="grade">${d.q}</p><h2>${d.n}</h2><p class="gain">${d.t}</p><p class="say">${d.w}</p>`; const go = el('a', 'button', T('Voir le monstre', 'See the monster')); go.href = d.h; const shut = el('button', 'shut', ''); shut.type = 'button'; shut.setAttribute('aria-label', T('Fermer', 'Close')); shut.onclick = () => dialog.close(); words.append(go);
  const all = [...document.querySelectorAll('button.card[data-card]')].filter(b => b.offsetParent), at = all.indexOf(box), next = (by, cls, label) => { const o = all[at + by]; if (!o) return; const b = el('button', 'next ' + cls); b.type = 'button'; b.setAttribute('aria-label', label); b.onclick = () => { dialog.close(); hold(o); }; dialog.append(b); };
  dialog.append(shut, big, words); next(-1, 'l', T('Carte précédente', 'Previous card')); next(1, 'r', T('Carte suivante', 'Next card')); dialog.setAttribute('aria-label', d.n); dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
  dialog.onkeydown = e => { const b = dialog.querySelector(e.key === 'ArrowLeft' ? '.next.l' : e.key === 'ArrowRight' ? '.next.r' : 'x'); if (b) { e.preventDefault(); b.click(); } };
  dialog.onclose = () => { dialog.remove(); box.focus({ preventScroll: true }); }; document.body.append(dialog); dialog.showModal(); const me = card(big, true); me.seen = true; me.wake(); start();
}
document.addEventListener('click', e => { const b = e.target.closest?.('button.card[data-card]'); if (b) hold(b); });

// ------------------------------------------------ the two dragons
function charge(box) {
  const layers = [...box.querySelectorAll('[data-move]')].map(e => ({ e, ...JSON.parse(e.dataset.move) })), air = box.querySelector('canvas'), g = air?.getContext('2d'), W = 1700, H = 980; let mx = 0, my = 0, tx = 0, ty = 0, sparks = null, grains = []; const by = Object.fromEntries(layers.map(l => [l.name, l]));
  const flicker = t => .5 + .22 * Math.sin(t * 5.3) + .15 * Math.sin(t * 11.9 + 1.3) + .13 * Math.sin(t * 19.7 + 4.1), clip = v => v < 0 ? 0 : v > 1 ? 1 : v;
  if (matchMedia('(hover: hover)').matches) addEventListener('pointermove', e => { tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  const looks = []; for (const n of (box.dataset.grains || '').split(' ')) if (n) picture(n, '').then(i => looks.push(i), () => { }); const fresh = (e, first) => { const b = Math.random() < .3; e.x = b ? 702 + 240 * Math.random() : 60 + 1600 * Math.random(); e.y = b ? 290 + 120 * Math.random() : 700 + 260 * Math.random(); if (first) e.y -= 600 * Math.random(); e.vx = -14 - 26 * Math.random(); e.vy = -24 - 44 * Math.random(); e.life = first ? 2 : 0; e.ph = Math.random() * 6.28; e.big = .5 + .6 * Math.random(); e.k = Math.floor(Math.random() * 3); return e; };
  for (let i = 0; i < 46; i++) grains.push(fresh({}, true));
  add(box, { tick(now, dt) {
    if (still()) { this.seen = false; return; } mx += (tx - mx) * (1 - Math.exp(-dt * 3)); my += (ty - my) * (1 - Math.exp(-dt * 3)); const breath = Math.pow(.5 + .5 * Math.sin(now * 1.25), 1.6);
    for (const l of layers) {
      const a = l.time ? (now + (l.start || 0)) / l.time * 6.2832 : 0, s = Math.sin(a), slow = Math.sin(a * .37 + (l.start || 0)); let x = -mx * 9 * (l.depth || 0), y = -my * 5 * (l.depth || 0), sx = 1, sy = 1, turn = 0, seen = 1;
      if (l.move === 'breathe') { sy = 1 + l.grow * s; sx = 1 + l.grow * .6 * s; y += l.dy * slow; } else if (l.move === 'head') { turn = l.angle * (.55 * slow + .3 * s); x += 1.5 * slow; } else if (l.move === 'drift') x += 150 * s;
      if (l.show === 'pour') { seen = clip(.9 + .2 * (flicker(now * 1.1 + (l.start || 0) * 3) - .3)); sx = sy = 1 + .022 * Math.sin(now * 2.3) + .012 * Math.sin(now * 7.1); } else if (l.show === 'clash') { seen = clip(.9 + .2 * (flicker(now * 1.2 + 2) - .3)); sx = sy = 1 + .035 * Math.sin(now * 1.9) + .03 * (flicker(now * 1.4) - .5); } else if (l.show === 'glow') seen = clip(.72 + .18 * Math.sin(now * 1.9) + .22 * (flicker(now * 1.2 + 2) - .5)); else if (l.show === 'strike') { const q = clip(1.5 * flicker(now * .33 + 7) - .32); seen = clip((.35 + .65 * q) * (.6 + .5 * flicker(now * 2.1))); sx = sy = .8 + .5 * q; }
      const px = l.px ?? l.x + l.w / 2, py = l.py ?? l.y + l.h / 2, r = turn * Math.PI / 180; let m = new DOMMatrix([1, 0, 0, 1, x + px, y + py]).rotate(turn).scale(sx, sy).translate(-px, -py); l.m = m; if (l.on && by[l.on]?.m) m = l.m = by[l.on].m.multiply(m);
      // the picture itself starts at its own corner
      const u = box._k || (box._k = box.clientWidth / W), q = m.translate(l.x, l.y); l.e.style.transform = `matrix(${q.a},${q.b},${q.c},${q.d},${(q.e - l.x) * u},${(q.f - l.y) * u})`; if (l.show) l.e.style.opacity = seen;
    }
    if (!g || looks.length < 3) return; const q = Math.min(1, air.clientWidth * dots() / W) || 1; if (air.width !== Math.round(W * q)) { air.width = Math.round(W * q); air.height = Math.round(H * q); } g.setTransform(q, 0, 0, q, 0, 0); g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
    for (const e of grains) { e.life += dt; e.x += (e.vx + 16 * Math.sin(now * .8 + e.ph)) * dt; e.y += e.vy * dt; const k = clip(e.life * 1.4) * clip((e.y - 70) / 150) * clip((e.x - 20) / 60); if (k <= 0 && e.life > .5) { fresh(e); continue; } g.globalAlpha = k * (.45 + .55 * Math.abs(Math.sin(now * 2.3 + e.ph))); const s = 40 * e.big; g.drawImage(looks[e.k], e.x - s / 2, e.y - s / 2, s, s); }
  } }); new ResizeObserver(() => { box._k = 0; }).observe(box);
}

// ------------------------------------------------ what drifts through the air of a place
const AIRS = { Petals: { n: 26, file: 1, vx: [22, 62], vy: [20, 36], s: [9, 17], c: '255,206,222' }, Spores: { n: 34, vx: [-9, 9], vy: [-12, 4], s: [1.5, 3.8], c: '190,255,140', glow: 1 }, Sand: { n: 60, vx: [110, 190], vy: [-8, 14], s: [1, 2.6], c: '255,224,163' }, Snow: { n: 80, vx: [8, 46], vy: [44, 78], s: [1.6, 4], c: '255,255,255' }, Dust: { n: 30, vx: [-9, 16], vy: [-6, 6], s: [1.2, 3], c: '255,235,189' }, Frost: { n: 34, vx: [-7, 7], vy: [4, 16], s: [1.5, 4], c: '178,230,255', glow: 1 } };
function air(box) {
  const A = AIRS[box.dataset.air]; if (!A) return; const c = el('canvas', 'air'); c.setAttribute('aria-hidden', 'true'); box.append(c); const g = c.getContext('2d'), rnd = ([a, b]) => a + (b - a) * Math.random(); let W = 0, H = 0, petals; if (A.file && box.dataset.petals) picture(box.dataset.petals, '').then(i => petals = i, () => { });
  const list = [], fresh = (p, first) => { p.vx = rnd(A.vx); p.vy = rnd(A.vy); p.s = rnd(A.s); p.x = Math.random() * (W + 200) - 100; p.y = first ? Math.random() * H : p.vy > 0 ? -20 : H + 20; if (Math.abs(p.vx) > 90 && !first) { p.x = -20; p.y = Math.random() * H; } p.t = Math.random() * 9; p.k = Math.floor(Math.random() * 4); p.life = first ? 9 : 0; return p; };
  add(c, { tick(now, dt) { if (still()) { this.seen = false; return; } if (!W) { W = c.width = c.clientWidth; H = c.height = c.clientHeight; if (!W) return; for (let i = 0; i < A.n * Math.min(2, W / 1000); i++) list.push(fresh({}, true)); } g.clearRect(0, 0, W, H);
    for (const p of list) { p.life += dt; p.x += (p.vx + 14 * Math.sin(now * .7 + p.t)) * dt; p.y += (p.vy + 8 * Math.cos(now * .9 + p.t * 2)) * dt; if (p.x < -120 || p.x > W + 120 || p.y > H + 30 || p.y < -30) { fresh(p); continue; } const a = Math.min(1, p.life) * (A.glow ? .35 + .65 * Math.abs(Math.sin(now * .8 + p.t)) : .85);
      if (A.file) { if (!petals) continue; const q = petals.height; g.save(); g.globalAlpha = a; g.translate(p.x, p.y); g.rotate(now * .9 + p.t); g.scale(1, .55 + .45 * Math.sin(now * 2 + p.t)); g.drawImage(petals, p.k * q, 0, q, q, -p.s / 2, -p.s / 2, p.s, p.s); g.restore(); }
      else { if (A.glow) { g.fillStyle = `rgba(${A.c},${a * .16})`; g.beginPath(); g.arc(p.x, p.y, p.s * 2.6, 0, 7); g.fill(); } g.fillStyle = `rgba(${A.c},${a * .8})`; g.beginPath(); g.arc(p.x, p.y, p.s / 2, 0, 7); g.fill(); } } } });
  new ResizeObserver(() => { W = 0; list.length = 0; }).observe(c);
}

// ------------------------------------------------ the pages
const json = (e, n) => JSON.parse(e.dataset[n]);
let man; function person(g, x, y, k) { if (!man) return; g.save(); g.globalAlpha = .5; g.drawImage(man, x - man.width / 2 * k, y - man.height * k, man.width * k, man.height * k); g.restore(); }
function beast(box) {
  const d = json(box, 'beast'), a = new Beast(d), more = [];
  if (d.forms.length > 1) { const b = el('button', 'form', T('En fureur', 'Enraged')); b.type = 'button'; b.setAttribute('aria-pressed', 'false'); b.onclick = () => { a.form = 1 - a.form; a.once = null; a.clip = 'idle'; a.at = 0; a.need('idle'); b.setAttribute('aria-pressed', !!a.form); box.classList.toggle('fury', !!a.form); s.list(); start(); }; more.push(b); }
  const s = stage(box, a, { more, person: d.man ? person : null }); if (d.man && !man) picture(d.man, '').then(i => { man = i; a.fresh = true; start(); }, () => { });
}
function hero(box) {
  const d = json(box, 'hero'), a = d.saddle ? new Rider(d.looks[0], d.clips, d.beast, d.saddle) : new Hero(d.looks[0], d.clips), more = []; let who = 0;
  if (d.looks.length > 1) for (const [i, t] of [T('Homme', 'Man'), T('Femme', 'Woman')].entries()) { const b = el('button', 'who', t); b.type = 'button'; b.setAttribute('aria-pressed', i === who); b.onclick = () => { who = i; more.forEach(x => x.classList.contains('who') && x.setAttribute('aria-pressed', x === b)); a.dress(d.looks[i]); start(); }; more.push(b); }
  if (d.aura) { const b = el('button', 'form', T('Aura du niveau maximal', 'Aura of the highest level')); b.type = 'button'; b.setAttribute('aria-pressed', 'false'); b.onclick = () => { s.aura = s.aura ? null : d.aura; b.setAttribute('aria-pressed', !!s.aura); }; more.push(b); }
  const s = stage(box, a, { more }); box._stage = s;
}
function begin(root = document) {
  const all = (q, f) => root.querySelectorAll(q).forEach(e => { if (e._begun) return; e._begun = true; try { f(e); } catch (x) { console.error(x); } });
  all('[data-strip]', strip); all('[data-beast]', beast); all('[data-hero]', hero); all('button.card[data-card], div.card[data-card]', e => card(e, false)); all('[data-charge]', charge); all('[data-air]', air);
}
window.Live = { begin, Hero, stage, book, start, T, el, still }; begin(); dispatchEvent(new Event('live'));
})();
