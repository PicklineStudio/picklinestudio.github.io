// Draws the CubiX worlds with the game's own art, and runs the small playable taste.
// Distances and jump times come from the game: spacing 2.4, rise 1 or 2, flights of 0.22 s and 0.30 s.
(() => {
const DX = 2.4, PW = 1.6, CUBE = .86, FLY = {small: .22, big: .30}, ARC = {small: .85, big: 1.3};
const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
const cache = {};
const img = n => cache[n] || (cache[n] = Object.assign(new Image(), {src: `assets/${n}.webp`}));
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// Layers: image, size, bottom edge as a share of the height, parallax, fill below, overlap between tiles, drift
const WORLDS = {
  valley: {ramp: ['#2f84df', '#6cc4f8 45%', '#ddf3ff'], layers: [['l-clouds', 1, .62, .03, 0, 0, 6], ['l-distant', 1.15, .84, .05, '#98cdf4'], ['l-middle', 1.1, .99, .12, '#40a97e'], ['l-near', .95, 1.16, .24, '#0d8b7a']]},
  clouds: {sky: 'sky-clouds', layers: [['c-mid', 1, .92, .07, 0, .22, 4], ['c-near', 1.15, 1.13, .2, 0, .2]]},
  edge: {sky: 'sky-edge', dark: 1, layers: [['e-earth', 1.35, 1.0, .03, 0, .02], ['e-near', 1.15, 1.18, .16]]},
  universe: {sky: 'sky-universe', dark: 1, layers: [['u-far', 1.35, .98, .05], ['u-near', 1.2, 1.12, .16, '#6647cd']]}
};
const ORDER = ['valley', 'clouds', 'edge', 'universe'], PER_WORLD = 14;
const PALE = {obsidian: 1, cosmic: 1};
const scenes = [];
let paused = reduce;

class Scene {
  constructor(el) {
    this.el = el; this.c = el.querySelector('canvas'); this.g = this.c.getContext('2d');
    this.world = el.dataset.scene; this.brand = 'brand' in el.dataset;
    const crew = (el.dataset.crew || 'classic').split(',');
    this.p = []; this.tallRun = 0; this.first = -12;
    for (let i = 0; i < 40; i++) this.grow();
    this.actors = crew.map((skin, k) => ({skin, i: -k, t: -1, land: 9, wait: 0, blink: 1 + Math.random() * 4}));
    this.lead = this.actors[0];
    this.cam = {...this.top(0)}; this.t = 0; this.idle = .8; this.dust = [];
    this.mode = 'show'; this.height = 0; this.sky = ORDER.indexOf(this.world);
    this.seen = false;
    new ResizeObserver(() => this.size()).observe(this.c);
    new IntersectionObserver(e => { this.seen = e[0].isIntersecting; wake(); }, {rootMargin: '80px'}).observe(this.c);
    this.size(); this.hud();
  }
  grow() {
    const n = this.p.length, i = n + this.first;
    const tall = n > 1 && this.tallRun < 2 && Math.random() < .36;
    this.tallRun = tall ? this.tallRun + 1 : 0;
    this.p.push({tall, y: n ? this.p[n - 1].y + (tall ? 2 : 1) : -12, drop: 0});
    return i;
  }
  at(i) { while (i - this.first >= this.p.length) this.grow(); return this.p[Math.max(0, i - this.first)]; }
  top(i) { return {x: i * DX, y: this.at(i).y}; }
  size() {
    const r = this.c.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    if (!r.width) return;
    this.w = r.width; this.h = r.height; this.c.width = r.width * d; this.c.height = r.height * d;
    this.g.setTransform(d, 0, 0, d, 0, 0);
    const slim = this.w < 760;
    this.u = slim ? clamp(this.w / 6.6, 48, 84) : clamp(this.w / 13.2, 70, 132);
    this.ax = slim ? .6 : .69; this.ay = +(slim ? this.el.dataset.ayS || .66 : this.el.dataset.ay || .5);
    const row = !slim && 'brand' in this.el.dataset && this.el.querySelector('.row');
    if (row) { // keep the followers below the hero buttons
      const box = this.el.getBoundingClientRect(), b = row.lastElementChild.getBoundingClientRect(), k = Math.ceil((this.w * this.ax - this.u * .5 - (b.right - box.left)) / (2.4 * this.u));
      this.ay = clamp((b.bottom - box.top + 14 + (.9 - k) * this.u) / this.h, this.ay, .62);
    }
    this.draw();
  }
  // Jumps
  jump(a, type) {
    const from = this.top(a.i), next = this.at(a.i + 1), ok = (type === 'big') === next.tall;
    Object.assign(a, {t: 0, type, from, to: this.top(a.i + 1), ok, T: ok ? FLY[type] : type === 'big' ? .4 : .2, wait: 0});
    if (ok) a.i++;
  }
  pos(a) {
    if (a.t < 0) { const p = this.top(a.i); return {x: p.x, y: p.y - (a === this.lead ? this.at(a.i).drop : 0) + (a.fall || 0)}; }
    const s = Math.min(a.t / a.T, 1), f = a.from;
    if (a.ok) return {x: lerp(f.x, a.to.x, s), y: lerp(f.y, a.to.y, s) + ARC[a.type] * 4 * s * (1 - s)};
    const fall = Math.max(0, a.t - a.T - .055), drop = 26 * fall * fall;
    if (a.type === 'small') return {x: f.x + s * (DX - PW / 2 - CUBE / 2), y: f.y + 1.9 * s * (1.55 - s) - drop};
    // Overjump: through 1.45 and 2.40 at the thirds, 1.55 at contact
    const y = 1.45 * 13.5 * s * (s - 2/3) * (s - 1) - 2.4 * 13.5 * s * (s - 1/3) * (s - 1) + 1.55 * 4.5 * s * (s - 1/3) * (s - 2/3);
    return {x: f.x + s * (2 * DX - PW / 2 - CUBE / 2), y: f.y + y - drop};
  }
  press(type) {
    const l = this.lead;
    if (this.mode === 'over') { if (this.over < .45) return; this.begin(); }
    const demo = this.mode === 'show'; if (demo) this.begin();
    if (l.t >= 0) { if (l.ok && !demo) this.next = type; return; }
    // The first jump teaches: a wrong press only points at the right button
    if (!this.height && (type === 'big') !== this.at(l.i + 1).tall) {
      this.say(this.at(l.i + 1).tall ? 'Tall pillar ahead: press BIG' : 'Normal pillar ahead: press SMALL'); return;
    }
    this.jump(l, type); this.clock = 0;
  }
  begin() {
    this.mode = 'play'; this.height = 0; this.clock = 0; this.next = null; this.at(this.lead.i).drop = 0; this.lead.fall = 0; this.lead.demo = this.lead.t >= 0;
    this.el.classList.add('playing'); this.el.classList.remove('over'); this.say('Small or big? Look at the next pillar'); this.hud(); wake();
  }
  end(why) {
    this.mode = 'over'; this.over = 0; this.why = why; this.el.classList.add('over');
    this.say(`${why}. You climbed ${this.height}`); this.hud();
  }
  say(s) { const o = this.el.querySelector('.say'); if (o) o.textContent = s; }
  hud() { const o = this.el.querySelector('.count'); if (o) o.textContent = this.height; }
  puff(p, n = 5) { for (let k = 0; k < n; k++) this.dust.push({x: p.x + (k / (n - 1) - .5) * .7, y: p.y, vx: (k / (n - 1) - .5) * 2.6, t: 0}); }
  step(dt) {
    this.t += dt;
    const l = this.lead, play = this.mode === 'play';
    if (this.mode === 'show' && l.t < 0 && (this.idle -= dt) < 0) { this.jump(l, this.at(l.i + 1).tall ? 'big' : 'small'); this.idle = .75 + Math.random() * .5; }
    if (play && l.t < 0 && this.height) {
      this.clock += dt;
      const limit = lerp(3, 1.5, Math.min(this.height / 120, 1)), P = this.at(l.i);
      this.risk = clamp((this.clock / limit - .55) / .45, 0, 1);
      if (this.clock > limit) { P.drop += dt * (4 + P.drop * 7); if (P.drop > 9) { this.risk = 0; this.end('Too late'); } }
    } else this.risk = 0;
    if (this.mode === 'over') {
      this.over += dt;
      if (this.over > .3 && !this.back) { // the explorer drops back in on the last pillar
        this.back = true; l.t = -1; l.fall = 5; l.v = 0; this.at(l.i).drop = 0;
      }
      if (l.fall > 0) { l.v += 60 * dt; l.fall -= l.v * dt; if (l.fall <= 0) { l.fall = 0; l.land = 0; this.puff(this.top(l.i)); } }
      if (this.over > 9) { this.mode = 'show'; this.height = 0; this.idle = .8; this.el.classList.remove('playing', 'over'); this.say(''); }
    } else this.back = false;
    this.actors.forEach((a, k) => {
      a.land += dt; a.blink -= dt; if (a.blink < -.13) a.blink = 1.5 + Math.random() * 4;
      if (a.t >= 0) {
        a.t += dt;
        if (a.ok && a.t >= a.T) {
          a.t = -1; a.land = 0; this.puff(this.top(a.i), k ? 3 : 5);
          if (!k && a.demo) a.demo = false;
          else if (!k && play) {
            this.height += this.at(a.i).tall ? 2 : 1; this.clock = 0; this.hud();
            if (this.height < 4) this.say('Small for normal pillars, big for tall ones'); else this.say('');
            if (this.next) { const n = this.next; this.next = null; this.jump(a, n); }
          }
        } else if (!a.ok && a.t > a.T + .7 && !k && play) this.end(a.type === 'small' ? 'Jump too small' : 'Jump too big');
      } else if (k && a.i < this.actors[k - 1].i - 1 && (a.wait += dt) > .05) this.jump(a, this.at(a.i + 1).tall ? 'big' : 'small');
    });
    this.dust = this.dust.filter(d => (d.t += dt) < .26);
    const f = l.t >= 0 && l.ok ? this.pos(l) : this.top(l.i), e = 1 - Math.exp(-dt / (play ? .13 : .28));
    this.cam.x += (f.x - this.cam.x) * e; this.cam.y += (f.y - this.cam.y) * e;
    if (this.brand) {
      const want = this.mode === 'show' ? 0 : clamp((this.height - PER_WORLD + 4) / PER_WORLD, 0, 3);
      const k = Math.floor(want), into = clamp((want - k) * PER_WORLD / 4, 0, 1);
      this.sky += (Math.min(3, k + into) - this.sky) * (1 - Math.exp(-dt / .35));
      document.body.classList.toggle('night', this.sky > 1.5);
    }
  }
  back0(name) {
    const g = this.g, W = WORLDS[name], {w, h} = this;
    if (W.sky) {
      const s = img(W.sky);
      if (s.naturalWidth) {
        const k = Math.max(w / s.width, h * 1.02 / s.height), sw = s.width * k, fx = w < 760 ? .78 : .5;
        g.drawImage(s, -(sw - w) * fx, 0, sw, s.height * k);
      }
    } else {
      const G = this.brand ? g.createLinearGradient(0, 0, w * .75, h * .9) : g.createLinearGradient(0, 0, 0, h * .8);
      (this.brand ? ['#ffffff', '#ece6ff 30%', '#a9d4ff 68%', '#8fd0ff'] : W.ramp).forEach((c, i, A) => { const [q, o] = c.split(' '); G.addColorStop(o ? parseFloat(o) / 100 : i / (A.length - 1), q); });
      g.fillStyle = G; g.fillRect(0, 0, w, h);
    }
    const base = clamp(h / 900, .62, 1.25);
    for (const [n, size, bottom, par, fill, over = 0, drift = 0] of W.layers) {
      const m = img(n); if (!m.naturalWidth) continue;
      const k = size * base, lw = m.width * k, lh = m.height * k, step = lw * (1 - over), y = h * bottom - lh;
      let x = -((this.cam.x * this.u * par + this.t * drift) % step); if (x > 0) x -= step; x -= over * lw;
      for (; x < w; x += step) g.drawImage(m, x, y, lw + (over ? 0 : 1), lh);
      if (fill) { g.fillStyle = fill; g.fillRect(0, y + lh - 1, w, h); }
    }
  }
  draw() {
    const g = this.g, u = this.u, {w, h} = this; if (!w) return;
    const X = x => (x - this.cam.x) * u + w * this.ax, Y = y => h * this.ay - (y - this.cam.y) * u;
    const a = Math.floor(this.sky), f = this.sky - a;
    this.back0(ORDER[a]);
    if (f > .01) { g.globalAlpha = f; this.back0(ORDER[Math.min(3, a + 1)]); g.globalAlpha = 1; }
    const night = this.sky > 1.4;
    const i0 = Math.floor(this.cam.x / DX - w * this.ax / u / DX) - 1, i1 = Math.ceil(this.cam.x / DX + w * (1 - this.ax) / u / DX) + 1;
    for (let i = Math.max(i0, this.first); i <= i1; i++) {
      const P = this.at(i), k = P.tall ? 'tall' : 'normal', cap = img('p-cap-' + k), body = img('p-body-' + k), risk = i === this.lead.i ? this.risk || 0 : 0;
      const pw = PW * u, ch = (P.tall ? .3 : .15) * u, x = X(i * DX) - pw / 2 + (risk ? Math.sin(this.t * 60) * risk * 2.5 : 0), y = Y(P.y - P.drop);
      if (y > h) continue;
      if (cap.naturalWidth && body.naturalWidth) { g.drawImage(body, x, y + ch - 1, pw, h - y); g.drawImage(cap, x, y, pw, ch); }
      if (risk) { g.fillStyle = `rgba(255,122,41,${risk * .6})`; g.beginPath(); g.roundRect(x, y, pw, h, ch * .6); g.fill(); }
      if (night) { g.strokeStyle = 'rgba(214,226,255,.65)'; g.lineWidth = 2; g.beginPath(); g.roundRect(x, y, pw, h, .12 * u); g.stroke(); }
    }
    g.fillStyle = '#fff';
    for (const d of this.dust) { g.globalAlpha = 1 - d.t / .26; g.beginPath(); g.arc(X(d.x + d.vx * d.t), Y(d.y + .1 + d.t * .5), u * .07 * (1.2 - d.t * 2), 0, 7); g.fill(); }
    g.globalAlpha = 1;
    [...this.actors].reverse().forEach(o => {
      const q = this.pos(o), x = X(q.x), y = Y(q.y); if (x < -u || x > w + u || y > h + u * 2) return;
      let sx = 1, sy = 1;
      if (o.t >= 0 && o.t < .1) { const k = o.t < .03 ? o.t / .03 : 1 - (o.t - .03) / .07; sx -= .06 * k; sy += .07 * k; }
      else if (o.t < 0 && o.land < .1) { const k = o.land < .04 ? o.land / .04 : 1 - (o.land - .04) / .06; sx += .08 * k; sy -= .1 * k; }
      const c = CUBE * u;
      g.save(); g.translate(x, y); g.scale(sx, sy);
      const b = img('b-' + o.skin), e = img(PALE[o.skin] ? 'f-pale' : 'f-dark');
      if (b.naturalWidth) g.drawImage(b, -c / 2, -c, c, c);
      if (e.naturalWidth) { const bl = o.blink < 0 ? .12 : 1; g.translate(o.t >= 0 ? c * .03 : 0, -c * .55); g.scale(1, bl); g.drawImage(e, -c / 2, -c * .45, c, c); }
      g.restore();
    });
  }
}
let last = 0, on = false;
function frame(now) {
  const dt = Math.min((now - last) / 1000, .04); last = now;
  let busy = false;
  for (const s of scenes) if (s.seen && (!paused || s.mode !== 'show')) { s.step(dt); s.draw(); busy = true; }
  if (busy && !document.hidden) requestAnimationFrame(frame); else on = false;
}
function wake() { if (!on) { on = true; last = performance.now(); requestAnimationFrame(frame); } }
document.addEventListener('visibilitychange', wake);
if (document.fonts) document.fonts.ready.then(() => scenes.forEach(s => s.size()));

document.querySelectorAll('[data-scene]').forEach(el => {
  const s = el.scene = new Scene(el); scenes.push(s);
  el.querySelectorAll('[data-jump]').forEach(b => b.addEventListener('click', () => { s.press(b.dataset.jump); wake(); }));
});
const redraw = () => scenes.forEach(s => s.draw());
Object.values(cache).forEach(m => m.addEventListener('load', redraw));
['clouds', 'edge', 'universe'].forEach(n => { if (document.querySelector('[data-brand]')) { img(WORLDS[n].sky).onload = redraw; WORLDS[n].layers.forEach(l => img(l[0]).onload = redraw); } });
document.querySelectorAll('.motion').forEach(b => {
  const set = () => { b.textContent = paused ? 'Play motion' : 'Pause motion'; };
  set(); b.addEventListener('click', () => { paused = !paused; document.querySelectorAll('.motion').forEach(x => x.textContent = paused ? 'Play motion' : 'Pause motion'); wake(); });
});
// Characters outside the canvas hop when touched
document.querySelectorAll('.hop').forEach(b => {
  const go = () => { b.classList.remove('up'); void b.offsetWidth; b.classList.add('up'); };
  b.addEventListener('pointerenter', go); b.addEventListener('click', go);
});
wake();
})();
