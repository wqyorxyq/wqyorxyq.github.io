/* 水镜遗城: evolution stage, spec explorer, UI motion. Shared by the home page and the project page. */
(() => {
  const base = new URL('assets/wm/', document.currentScript.src).href;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const seen = (el, fn, t = .35) => new IntersectionObserver(es => es.forEach(e => fn(e.isIntersecting)), { threshold: t }).observe(el);
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

  /* Water-mirror transition: the next picture opens through expanding rings, as in the game. */
  function mirrorTo(stage, src, alt, x = 50, y = 50) {
    const old = $('img.now', stage);
    if (old && old.getAttribute('src') === src) return;
    stage.token = (stage.token || 0) + 1;
    const token = stage.token, im = new Image();
    im.alt = alt; im.className = 'next';
    im.onload = () => {
      if (token !== stage.token) return;
      $$('img:not(.now)', stage).forEach(i => i.remove());
      stage.append(im);
      const done = () => { if (old) old.remove(); im.className = 'now'; im.style.cssText = ''; $$('.ring', stage).forEach(r => r.remove()); };
      if (still || !old) return done();
      const rings = [0, .16, .32].map(() => { const r = document.createElement('i'); r.className = 'ring'; r.style.left = x + '%'; r.style.top = y + '%'; stage.append(r); return r; });
      const W = stage.clientWidth, R = Math.hypot(W, stage.clientHeight) * (x === 50 ? .56 : 1.05), t0 = performance.now(), D = 1100;
      (function step(now) {
        if (token !== stage.token) { rings.forEach(r => r.remove()); if (im !== $('img.now', stage) && im.isConnected) im.remove(); return; }
        const k = clamp((now - t0) / D), e = 1 - Math.pow(1 - k, 2.4), r = e * R;
        const m = `radial-gradient(circle at ${x}% ${y}%,#000 ${r * .82}px,#0008 ${r * .9}px,#000 ${r * .94}px,transparent ${r}px)`;
        im.style.webkitMaskImage = m; im.style.maskImage = m;
        rings.forEach((g, i) => { const d = 2 * r * (1 - i * .17); g.style.width = g.style.height = d + 'px'; g.style.opacity = (1 - k) * .9; });
        k < 1 ? requestAnimationFrame(step) : done();
      })(t0);
    };
    im.src = src;
  }

  /* Tabs driving one stage; plays by itself while visible until the visitor takes over. */
  function tabs(root, stage, every, show) {
    const bs = $$('button[data-i]', root); let i = 0, auto = !still, vis = false, timer;
    const go = (n, e) => { i = n; bs.forEach((b, k) => b.setAttribute('aria-pressed', k === n)); show(n, e); };
    const plan = () => { clearTimeout(timer); if (auto && vis) timer = setTimeout(() => { go((i + 1) % bs.length); plan(); }, every); };
    bs.forEach((b, n) => b.addEventListener('click', () => { auto = false; plan(); go(n); }));
    seen(stage, v => { vis = v; plan(); });
    stage.addEventListener('click', e => {
      auto = false; plan();
      const r = stage.getBoundingClientRect(); go((i + 1) % bs.length, [(e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100]);
    });
    return { get i() { return i; }, go };
  }

  /* ---- 手稿 → 白盒 → 实机 ---- */
  $$('.evo').forEach(ev => {
    const stage = $('.stage', ev), note = $('.evo-note', ev), bs = $$('button[data-i]', ev);
    tabs(ev, stage, 3200, (n, at) => {
      mirrorTo(stage, bs[n].dataset.src, bs[n].dataset.alt, ...(at || []));
      stage.classList.toggle('paper', n === 0); note.textContent = bs[n].dataset.note;
    });
  });

  /* ---- UI screens ---- */
  $$('.uis').forEach(u => {
    const stage = $('.stage', u), bs = $$('button[data-i]', u), ls = $$('button[data-lang]', u), cap = $('.uis-note', u); let lang = 'en';
    const show = (n, at) => { mirrorTo(stage, `${base}ui_${bs[n].dataset.s}_${lang}.webp`, bs[n].textContent + ' 界面', ...(at || [])); cap.textContent = bs[n].dataset.note; };
    const t = tabs(u, stage, 3400, show);
    ls.forEach(b => b.addEventListener('click', () => { lang = b.dataset.lang; ls.forEach(o => o.setAttribute('aria-pressed', o === b)); show(t.i); }));
  });

  /* ---- Logo: replays the UMG timeline exported from the project ---- */
  const ease = {
    out_cubic: t => 1 - Math.pow(1 - t, 3), in_out_sine: t => -(Math.cos(Math.PI * t) - 1) / 2,
    out_back: t => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2)
  };
  const key = (f, t, e) => {
    if (t <= f[0][0]) return f[0][1];
    for (let i = 1; i < f.length; i++) if (t < f[i][0]) { const k = (t - f[i - 1][0]) / (f[i][0] - f[i - 1][0]); return f[i - 1][1] + (f[i][1] - f[i - 1][1]) * (ease[e] || (x => x))(k); }
    return f[f.length - 1][1];
  };
  const wipe = (el, r) => { const m = r >= 1 ? 'none' : `linear-gradient(100deg,#000 ${r * 112 - 12}%,transparent ${r * 112}%)`; el.style.webkitMaskImage = m; el.style.maskImage = m; };

  /* One clock per tile: runs only while on screen, click to replay. */
  function player(tile, frame, end) {
    let t0 = null, on = false, raf;
    const tick = n => { if (t0 === null) t0 = n; frame((n - t0) / 1000); if (on) raf = requestAnimationFrame(tick); };
    const replay = () => { t0 = null; if (still) frame(end); };
    if (still) frame(end);
    else seen(tile, v => { if (v === on) return; on = v; cancelAnimationFrame(raf); if (v) raf = requestAnimationFrame(tick); }, .2);
    tile.addEventListener('click', e => { if (!e.target.closest('[data-lang]')) replay(); });
    tile.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); replay(); } });
    return replay;
  }

  $$('.logo-tile').forEach(tile => {
    const box = $('.art', tile), cache = {}; let parts = [], root, replay;
    const load = async l => {
      const j = cache[l] || (cache[l] = await (await fetch(`${base}title_${l}.json`)).json());
      const [W, H] = j.c; box.innerHTML = ''; root = document.createElement('div'); root.className = 'logo-root'; root.style.aspectRatio = W + '/' + H;
      root.classList.toggle('wide', W > H);
      parts = [...j.parts].sort((a, b) => a.z - b.z).map(p => {
        const im = new Image(); im.alt = ''; im.src = base + p.t + '.webp';
        im.style.cssText = `left:${p.p[0] / W * 100}%;top:${p.p[1] / H * 100}%;width:${p.s[0] / W * 100}%`;
        root.append(im); return { im, p };
      });
      box.append(root); if (replay) replay();
    };
    const frame = t => {
      if (!root) return;
      root.style.transform = `translateY(${Math.sin(t * Math.PI / 3) * 1}%)`;
      parts.forEach(({ im, p }) => {
        let o = 1, s = 1, a = 0, rest = 0;
        p.i.forEach(k => {
          const v = key(k.f, t, k.e); rest = Math.max(rest, k.f[k.f.length - 1][0]);
          if (k.k === 'opacity') o = v; else if (k.k === 'scale') s = v; else if (k.k === 'angle') a = v; else wipe(im, v);
        });
        if (t > rest) p.l.forEach(l => {
          const u = t - rest;
          if (l.prop === 'opacity') o *= 1 - (l.max - l.min) * (1 - Math.cos(u * 2 * Math.PI / l.period)) / 2;
          else a += l.linear * u / l.period;
        });
        im.style.opacity = o; im.style.transform = `scale(${s}) rotate(${a}deg)`;
      });
    };
    load('en').then(() => { replay = player(tile, frame, 6); });
    const ls = $$('[data-lang]', tile);
    ls.forEach(b => b.addEventListener('click', () => { ls.forEach(o => o.setAttribute('aria-pressed', o === b)); load(b.dataset.lang); }));
  });

  /* ---- The two hand letterings ---- */
  $$('.letter-a').forEach(tile => {
    const ink = $('.ink', tile), bg = $('.bg', tile);
    player(tile, t => {
      wipe(ink, ease.in_out_sine(clamp((t - .4) / 1.9)));
      const u = Math.max(0, t - 2.3);
      bg.style.transform = `scale(${1.08 + Math.sin(t * .5) * .04}) rotate(${Math.sin(t * .35) * 1.6}deg)`;
      ink.style.transform = `skewX(${Math.sin(u * 1.5) * 1.6}deg) translateY(${Math.sin(u * 1.1) * .8}%)`;
    }, 0 + 2.3);
  });
  $$('.letter-b').forEach(tile => {
    const rows = $$('.ink', tile), bg = $('.bg', tile), sp = $$('.sp', tile);
    player(tile, t => {
      bg.style.opacity = clamp(t / .9) * (.78 + .22 * Math.cos(Math.max(0, t - .9) * 1.5));
      rows.forEach((r, i) => wipe(r, ease.in_out_sine(clamp((t - .4 - i * .65) / .9))));
      sp.forEach((s, i) => { const k = clamp((t - 2.3 - i * .15) / .5); s.style.transform = `scale(${ease.out_back(k)}) rotate(${(i ? 1 : -1) * t * 22}deg)`; s.style.opacity = k; });
    }, 6);
  });

  /* ---- Recorded clips: play only while visible ---- */
  $$('.wm video').forEach(v => { if (still) { v.controls = true; return; } seen(v, on => { on ? v.play().catch(() => {}) : v.pause(); }, .3); });

  /* ---- 白盒规格 ---- */
  $$('.spec').forEach(async sp => {
    const data = await (await fetch(base + 'anchors.json')).json();
    const size = { L01: { P: [39, 24], H: [27, 18] }, L02: { P: [39, 24], H: [27, 15] }, L03: { P: [33, 24], H: [33, 18] } };
    const kind = id => /^M\d_/.test(id) ? 'mirror' : /^(CP|SP)/.test(id) ? 'check' : /^E\d_/.test(id) ? 'proof' : /^N\d/.test(id) ? 'npc' : /^[DGF]\d/.test(id) ? 'gate' : 'mech';
    const svg = $('.anchors svg', sp), out = $('.anchor-info', sp), lv = $$('button[data-lv]', sp), ly = $$('button[data-ly]', sp); let L = 'L01', Y = 'P';
    const NS = 'http://www.w3.org/2000/svg', el = (n, a, t) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (t) e.textContent = t; return e; };
    const pick = (g, a) => {
      $$('g.on', svg).forEach(o => o.classList.remove('on')); g.classList.add('on');
      out.innerHTML = ''; const b = document.createElement('b'), s = document.createElement('span'); b.textContent = `${a[2]} · ${a[7]}`; s.textContent = `格位 ${a[3]} · 高度 ${a[6] / 100} m · 前置：${a[8]}`; out.append(b, s);
    };
    const draw = () => {
      const [w, h] = size[L][Y]; svg.innerHTML = ''; svg.setAttribute('viewBox', `-1 -1 ${w + 2} ${h + 2}`);
      for (let x = 0; x <= w; x += 3) svg.append(el('line', { x1: x, y1: 0, x2: x, y2: h }));
      for (let y = 0; y <= h; y += 3) svg.append(el('line', { x1: 0, y1: y, x2: w, y2: y }));
      let first;
      data.filter(a => a[0] === L && a[1] === Y).forEach(a => {
        const x = a[4] / 100, y = a[5] / 100, g = el('g', { class: kind(a[2]) + (a[6] ? ' up' : ''), tabindex: 0, role: 'button', 'aria-label': a[2] + ' ' + a[7] });
        g.append(el('circle', { cx: x, cy: y, r: 1.5, class: 'hit' }), el('circle', { cx: x, cy: y, r: .55, class: 'dot' }), el('text', { x, y: y - 1.2 }, a[2].replace(/_[PH]$|_(Bridge|Flow|Phase|View|Final)$/, '')));
        ['pointerenter', 'focus', 'click'].forEach(k => g.addEventListener(k, () => pick(g, a)));
        svg.append(g); first = first || [g, a];
      });
      pick(...first);
      $$('[data-for]', sp).forEach(p => { p.hidden = p.dataset.for !== L; });
      lv.forEach(b => b.setAttribute('aria-pressed', b.dataset.lv === L)); ly.forEach(b => b.setAttribute('aria-pressed', b.dataset.ly === Y));
    };
    lv.forEach(b => b.addEventListener('click', () => { L = b.dataset.lv; draw(); }));
    ly.forEach(b => b.addEventListener('click', () => { Y = b.dataset.ly; draw(); }));
    draw();
  });
})();
