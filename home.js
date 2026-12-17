(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer: fine)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---------------- routing + wipe transition ---------------- */
  const views = { home: $('#home'), play: $('#play'), build: $('#build') };
  const wipe = $('.wipe');
  const colors = { play: '#0a35c9', build: '#f4f3ef', home: '#0b0b0c' };
  let current = null, origin = { x: innerWidth / 2, y: innerHeight / 2 };

  const nameFromHash = () => (location.hash.slice(1) in views ? location.hash.slice(1) : 'home');

  function show(name) {
    for (const [k, el] of Object.entries(views)) el.hidden = k !== name;
    $$('[data-nav]').forEach(a => a.setAttribute('aria-current', a.dataset.nav === name));
    document.querySelector('meta[name="theme-color"]').content = colors[name];
    current = name;
    document.body.dataset.view = name;
    window.scrollTo(0, 0);
    observeReveals(views[name]);
    if (name === 'play') playFx.start(); else playFx.stop();
  }

  function go(name) {
    if (name === current) return;
    if (reduce || !wipe.animate) return show(name);
    const { x, y } = origin;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    wipe.style.background = colors[name];
    wipe.animate(
      [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${r}px at ${x}px ${y}px)` }],
      { duration: 650, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'forwards' }
    ).finished.then(() => {
      show(name);
      return wipe.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, easing: 'ease-out', fill: 'forwards' }).finished;
    }).then(() => { wipe.getAnimations().forEach(a => a.cancel()); wipe.style.clipPath = 'circle(0 at 50% 50%)'; });
  }

  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (a) origin = { x: e.clientX || innerWidth / 2, y: e.clientY || innerHeight / 2 };
  }, true);
  addEventListener('hashchange', () => go(nameFromHash()));
  addEventListener('keydown', e => { if (e.key === 'Escape' && current !== 'home') location.hash = ''; });

  /* ---------------- reveal on scroll ---------------- */
  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { threshold: .12 })
    : null;
  function observeReveals(root) {
    $$('.reveal', root).forEach(el => io ? io.observe(el) : el.classList.add('in'));
  }

  /* ---------------- grid field (Play persona): 3 m level-grid light-up wave ---------------- */
  // A faint square grid; on hover, cells light up ring by ring (square rings) from the
  // centre of the hovered block, then switch off in the same order.
  const CELL = 48, STEP = 60, LIFE = 720;
  function gridField(canvas, { host = canvas.parentElement, fixed = false, hotSel = null } = {}) {
    const ctx = canvas.getContext('2d');
    let w, h, dpr, raf = 0, running = false, pulses = [], lastEl = null;
    const resize = () => {
      dpr = Math.min(devicePixelRatio || 1, 2);
      const b = fixed ? { width: innerWidth, height: innerHeight } : canvas.getBoundingClientRect();
      w = b.width; h = b.height;
      canvas.width = w * dpr; canvas.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const origin = () => fixed ? { left: 0, top: 0 } : canvas.getBoundingClientRect();
    // pulse centred on a box (viewport coords), snapped to the grid
    const pulseBox = box => {
      const o = origin();
      const cx = Math.floor((box.left + box.width / 2 - o.left) / CELL);
      const cy = Math.floor((box.top + box.height / 2 - o.top) / CELL);
      const R = Math.min(14, Math.ceil(Math.max(box.width, box.height) / 2 / CELL) + 2);
      pulses.push({ cx, cy, R, t0: performance.now() });
      if (pulses.length > 4) pulses.shift();
    };
    const pulsePoint = e => pulseBox({ left: e.clientX - CELL * 5, top: e.clientY - CELL * 5, width: CELL * 10, height: CELL * 10 });
    if (!hotSel) host.addEventListener('pointerenter', () => pulseBox(host.getBoundingClientRect()));
    else host.addEventListener('pointermove', e => {
      const el = e.target.closest(hotSel);
      if (el && el !== lastEl) pulseBox(el.getBoundingClientRect());
      lastEl = el;
    });
    host.addEventListener('pointerleave', () => { lastEl = null; });
    host.addEventListener('pointerdown', e => { if (!e.target.closest('a, button')) pulsePoint(e); });

    const drawGrid = () => {
      ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = CELL + .5; x < w; x += CELL) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
      for (let y = CELL + .5; y < h; y += CELL) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
      ctx.stroke();
    };
    const cell = (gx, gy, a, front) => {
      const x = gx * CELL, y = gy * CELL;
      if (x > w || y > h || x + CELL < 0 || y + CELL < 0) return;
      ctx.fillStyle = `rgba(255,255,255,${a * .16})`;
      ctx.fillRect(x + 1, y + 1, CELL - 1, CELL - 1);
      if (front) { ctx.strokeStyle = `rgba(255,255,255,${a * .55})`; ctx.strokeRect(x + 1.5, y + 1.5, CELL - 2, CELL - 2); }
    };
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const now = performance.now();
      ctx.clearRect(0, 0, w, h);
      drawGrid();
      for (const p of pulses) {
        const e = now - p.t0;
        for (let k = 0; k <= p.R; k++) {
          const local = e - k * STEP;
          if (local <= 0 || local >= LIFE) continue;
          const a = Math.sin(Math.PI * local / LIFE) * (1 - k / (p.R + 1));
          const front = local < LIFE * .35;
          if (k === 0) { cell(p.cx, p.cy, a, front); continue; }
          for (let i = -k; i <= k; i++) {
            cell(p.cx + i, p.cy - k, a, front); cell(p.cx + i, p.cy + k, a, front);
            if (i !== -k && i !== k) { cell(p.cx - k, p.cy + i, a, front); cell(p.cx + k, p.cy + i, a, front); }
          }
        }
      }
      pulses = pulses.filter(p => now - p.t0 < p.R * STEP + LIFE);
    };
    addEventListener('resize', resize); resize();
    return {
      start() { if (running) return; running = true; resize(); if (reduce) { drawGrid(); return; } raf = requestAnimationFrame(tick); },
      stop() { running = false; cancelAnimationFrame(raf); ctx.clearRect(0, 0, w, h); }
    };
  }
  const doorFx = gridField($('#doorCanvas'));
  const playFx = gridField($('#playCanvas'), { host: $('#play'), fixed: true, hotSel: '.feature, .tcard' });
  doorFx.start();

  /* ---------------- frosted floating light (follows the pointer) ---------------- */
  function frost(host, fixed) {
    if (!fine || reduce) return;
    const f = document.createElement('span');
    f.className = 'frost' + (fixed ? ' fixed' : ''); f.setAttribute('aria-hidden', 'true');
    $('canvas', host).after(f);
    let tx = 0, ty = 0, x = 0, y = 0, on = false, raf = 0;
    const loop = () => {
      x += (tx - x) * .09; y += (ty - y) * .09;
      f.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      raf = (on || Math.abs(tx - x) + Math.abs(ty - y) > .5) ? requestAnimationFrame(loop) : 0;
    };
    host.addEventListener('pointermove', e => {
      const b = fixed ? { left: 0, top: 0 } : host.getBoundingClientRect();
      tx = e.clientX - b.left; ty = e.clientY - b.top;
      if (!on) { on = true; f.classList.add('on'); if (!x && !y) { x = tx; y = ty; } }
      if (!raf) raf = requestAnimationFrame(loop);
    });
    host.addEventListener('pointerleave', () => { on = false; f.classList.remove('on'); });
  }
  frost($('.door-play'), false);
  frost($('#play'), true);

  /* ---------------- water reflection shimmer ---------------- */
  const turb = $('#waterTurb');
  if (turb && !reduce) {
    let t = 0;
    (function wave() {
      if (current === 'play') { t += .012; turb.setAttribute('baseFrequency', `${0.012 + Math.sin(t) * .003} ${0.09 + Math.cos(t * .8) * .02}`); }
      requestAnimationFrame(wave);
    })();
  }

  /* ---------------- tilt + sheen (Play cards) ---------------- */
  if (fine && !reduce) {
    $$('[data-tilt]').forEach(el => {
      const host = el.closest('a') || el;
      host.addEventListener('pointermove', e => {
        const b = el.getBoundingClientRect();
        const px = (e.clientX - b.left) / b.width, py = (e.clientY - b.top) / b.height;
        el.style.transform = `rotateX(${(.5 - py) * 8}deg) rotateY(${(px - .5) * 10}deg)`;
        el.style.setProperty('--mx', px * 100 + '%'); el.style.setProperty('--my', py * 100 + '%');
      });
      host.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });
  }

  /* ---------------- Build persona: a 1 / 0 / −1 matrix watermark under a linear map ----------------
     The background is a faint field of 3×3 matrices whose entries are only 1, 0 and −1
     (identity, 90° rotation, reflection, Prewitt edge kernel). Hover applies a 2×2 matrix T
     to the whole field about an origin, and the entries near the pointer light up.
     The readout shows T and det(T). Leaving eases T back to I. */
  const fmt = v => (v < 0 ? '−' : ' ') + Math.abs(v).toFixed(2);
  const KERNELS = [
    [1, 0, 0, 0, 1, 0, 0, 0, 1],     // I
    [0, -1, 0, 1, 0, 0, 0, 0, 1],    // R(90°)
    [1, 0, 0, 0, -1, 0, 0, 0, 1],    // reflection
    [-1, 0, 1, -1, 0, 1, -1, 0, 1]   // Prewitt x
  ];
  const entry = (i, j) => {
    const bi = Math.floor(i / 3), bj = Math.floor(j / 3);
    const k = KERNELS[(((bi + 2 * bj) % 4) + 4) % 4];
    return k[(((j % 3) + 3) % 3) * 3 + (((i % 3) + 3) % 3)];
  };
  function matrixField(canvas, { fixed = false, cell = 44, size = 12, base = .09, radius = 170, readouts = [] } = {}) {
    const ctx = canvas.getContext('2d');
    const mono = getComputedStyle(document.body).getPropertyValue('--mono');
    let w = 0, h = 0, dpr = 1, raf = 0, inited = false;
    const M = [1, 0, 0, 1], T = [1, 0, 0, 1], O = { x: 0, y: 0 }, OT = { x: 0, y: 0 };
    const H = { x: -999, y: -999, k: 0 }, HT = { x: -999, y: -999, k: 0 };
    const resize = () => {
      dpr = Math.min(devicePixelRatio || 1, 2);
      const b = fixed ? { width: innerWidth, height: innerHeight } : canvas.getBoundingClientRect();
      w = b.width; h = b.height;
      canvas.width = w * dpr; canvas.height = h * dpr;
      kick();
    };
    const map = (x, y) => [O.x + M[0] * (x - O.x) + M[1] * (y - O.y), O.y + M[2] * (x - O.x) + M[3] * (y - O.y)];
    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      // canvas setTransform(a,b,c,d,e,f): x' = a·x + c·y + e, y' = b·x + d·y + f
      const e = O.x - M[0] * O.x - M[1] * O.y, f = O.y - M[2] * O.x - M[3] * O.y;
      ctx.setTransform(dpr * M[0], dpr * M[2], dpr * M[1], dpr * M[3], dpr * e, dpr * f);
      ctx.font = `500 ${size}px ${mono}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const i0 = Math.floor(-.25 * w / cell), i1 = Math.ceil(1.25 * w / cell);
      const j0 = Math.floor(-.25 * h / cell), j1 = Math.ceil(1.25 * h / cell);
      const lit = [];
      ctx.fillStyle = `rgba(11,11,12,${base})`;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = (i + .5) * cell, y = (j + .5) * cell, v = entry(i, j);
        const t = v < 0 ? '−1' : String(v);
        if (H.k > .01) {
          const p = map(x, y), d = Math.hypot(p[0] - H.x, p[1] - H.y);
          if (d < radius) { lit.push([x, y, t, H.k * (1 - d / radius) ** 2]); continue; }
        }
        ctx.fillText(t, x, y);
      }
      // faint brackets around each 3×3 block
      ctx.strokeStyle = `rgba(11,11,12,${base * .55})`; ctx.lineWidth = 1 / dpr * dpr * .8;
      ctx.beginPath();
      for (let bj = Math.floor(j0 / 3); bj <= Math.ceil(j1 / 3); bj++) for (let bi = Math.floor(i0 / 3); bi <= Math.ceil(i1 / 3); bi++) {
        const L = bi * 3 * cell + cell * .12, R = (bi * 3 + 3) * cell - cell * .12, Tp = bj * 3 * cell + cell * .18, B = (bj * 3 + 3) * cell - cell * .18, k = cell * .14;
        ctx.moveTo(L + k, Tp); ctx.lineTo(L, Tp); ctx.lineTo(L, B); ctx.lineTo(L + k, B);
        ctx.moveTo(R - k, Tp); ctx.lineTo(R, Tp); ctx.lineTo(R, B); ctx.lineTo(R - k, B);
      }
      ctx.stroke();
      // entries near the pointer: same glyph, lit in blue
      for (const [x, y, t, k] of lit) {
        ctx.fillStyle = `rgba(11,11,12,${base * (1 - k)})`; ctx.fillText(t, x, y);
        ctx.fillStyle = `rgba(10,53,201,${Math.min(.9, k * .95)})`; ctx.fillText(t, x, y);
      }
    };
    // readout in math convention (y up): A = F·M·F with F = diag(1, −1)
    const writeOut = () => readouts.forEach(r => {
      const v = [M[0], -M[1], -M[2], M[3]];
      r.cells.forEach((el, i) => { el.textContent = fmt(v[i]); });
      r.det.textContent = fmt(M[0] * M[3] - M[1] * M[2]).trim();
    });
    const step = () => {
      let moving = false;
      for (let i = 0; i < 4; i++) { const d = T[i] - M[i]; if (Math.abs(d) > 1e-4) { M[i] += d * .1; moving = true; } else M[i] = T[i]; }
      for (const k of ['x', 'y']) {
        const d = OT[k] - O[k]; if (Math.abs(d) > .3) { O[k] += d * .2; moving = true; } else O[k] = OT[k];
        const dh = HT[k] - H[k]; if (Math.abs(dh) > .3) { H[k] += dh * .2; moving = true; } else H[k] = HT[k];
      }
      const dk = HT.k - H.k; if (Math.abs(dk) > .005) { H.k += dk * .12; moving = true; } else H.k = HT.k;
      draw(); writeOut();
      raf = moving ? requestAnimationFrame(step) : 0;
    };
    function kick() { if (!raf) raf = requestAnimationFrame(step); }
    addEventListener('resize', resize);
    if (!fixed && 'ResizeObserver' in window) new ResizeObserver(() => resize()).observe(canvas);
    return {
      resize,
      set(t, ox, oy) {
        T.splice(0, 4, t[0], -t[1], -t[2], t[3]);   // math (y up) -> screen (y down)
        OT.x = ox; OT.y = oy;
        if (!inited || reduce) { O.x = OT.x; O.y = OT.y; inited = true; }
        if (reduce) M.splice(0, 4, ...T);
        kick();
      },
      reset() { T.splice(0, 4, 1, 0, 0, 1); kick(); },
      point(x, y) {
        if (H.k < .02) { H.x = x; H.y = y; }
        HT.x = x; HT.y = y; HT.k = 1; kick();
      },
      unpoint() { HT.k = 0; kick(); }
    };
  }
  const readoutOf = root => ({ cells: $$('.mx i', root), det: $('.det b', root) });

  // Door: the pointer position chooses T = R(θ) · H(k) · S(sx, sy)
  const bd = $('.door-build');
  if (bd) {
    const g = matrixField($('#matDoor'), { cell: 34, size: 11, base: .1, radius: 150, readouts: [readoutOf($('.mat', bd))] });
    requestAnimationFrame(() => { g.resize(); const b = bd.getBoundingClientRect(); g.set([1, 0, 0, 1], b.width / 2, b.height / 2); });
    bd.addEventListener('pointermove', e => {
      const b = bd.getBoundingClientRect();
      const px = Math.max(-1, Math.min(1, ((e.clientX - b.left) / b.width - .5) * 2));
      const py = Math.max(-1, Math.min(1, ((e.clientY - b.top) / b.height - .5) * 2));
      const th = px * 14 * Math.PI / 180, k = -py * .35, sx = 1 + px * .12, sy = 1 - py * .1;
      const cs = Math.cos(th), sn = Math.sin(th);
      // A = R(θ)·H(k)·S(sx, sy) in math convention (y up)
      g.set([sx * cs, sy * (cs * k - sn), sx * sn, sy * (sn * k + cs)], b.width / 2, b.height / 2);
      if (fine) g.point(e.clientX - b.left, e.clientY - b.top);
    });
    bd.addEventListener('pointerleave', () => { g.reset(); g.unpoint(); });
  }

  // Build view: each project is one matrix, applied about its row's index cell
  const mv = $('#matView');
  if (mv) {
    const hud = $('.mat-hud'), label = $('.t', hud), view = $('#build');
    let cur = null;
    const g = matrixField(mv, { fixed: true, cell: 44, size: 12, base: .085, radius: 190, readouts: [readoutOf(hud)] });
    const startBuild = () => requestAnimationFrame(() => { g.resize(); g.set([1, 0, 0, 1], innerWidth / 2, innerHeight / 2); });
    addEventListener('hashchange', () => { if (location.hash === '#build') setTimeout(startBuild, 700); });
    if (location.hash === '#build') startBuild();
    const origin = a => { const r = $('.i', a).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    $$('[data-m]').forEach(a => {
      a.addEventListener('pointerenter', () => {
        cur = a;
        g.set(a.dataset.m.split(',').map(Number), ...origin(a));
        label.textContent = 'T = ' + a.dataset.t; hud.classList.add('on');
      });
      a.addEventListener('pointerleave', () => { cur = null; g.reset(); label.textContent = 'T = I · 恒等变换'; hud.classList.remove('on'); });
    });
    if (fine) {
      view.addEventListener('pointermove', e => g.point(e.clientX, e.clientY));
      view.addEventListener('pointerleave', () => g.unpoint());
    }
    addEventListener('scroll', () => { if (cur) g.set(cur.dataset.m.split(',').map(Number), ...origin(cur)); }, { passive: true });
  }

  /* ---------------- Build list hover preview ---------------- */
  const peek = $('.peek');
  if (peek && fine) {
    const img = $('img', peek);
    let tx = 0, ty = 0, cx = 0, cy = 0, on = false;
    $$('[data-peek]').forEach(a => {
      a.addEventListener('pointerenter', () => { img.src = a.dataset.peek; peek.classList.add('on'); on = true; });
      a.addEventListener('pointerleave', () => { peek.classList.remove('on'); on = false; });
    });
    addEventListener('pointermove', e => { tx = e.clientX + 190; ty = e.clientY; });
    (function follow() {
      cx += (tx - cx) * .18; cy += (ty - cy) * .18;
      if (on || peek.classList.contains('on')) peek.style.left = cx + 'px', peek.style.top = cy + 'px';
      requestAnimationFrame(follow);
    })();
  }

  show(nameFromHash());
})();
