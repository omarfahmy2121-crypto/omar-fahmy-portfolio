{
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], { lerp, clamp, smooth } = Liquefy;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- the opening ----
  const top = $('#top'), stage = $('#stage'), canvas = $('#model'), time = $('#time'), clock = $('#clock'), name = $('#name'), flip = $('#flip');
  const from = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  let day = 'mar', manual = false, manualAt = 0, turn = { th: 0, ph: 0 }, build = 0, goal = 1, M, dirty = true, running = false, last = 0;
  // camera stops, one per caption: th = compass bearing round the model, ph = tilt from overhead, d = distance
  const PLAN = { th: 0, ph: .001, d: 640, x: 26, y: 0, z: 8 };
  const STOPS = [
    { th: .56, ph: 1.04, d: 560, x: 16, y: 0, z: -6, sx: .11, sy: .115, t: 8.4 },
    { th: 1.32, ph: 1.13, d: 350, x: 22, y: 8, z: -14, sx: .1, sy: .02, t: 10.2 },
    { th: 2.72, ph: 1.24, d: 285, x: -8, y: 10, z: -44, sx: .09, sy: -.02, t: 14.6 },
    { th: 5.6, ph: 1.4, d: 330, x: 6, y: 14, z: 0, sx: .1, sy: .02, t: 16.6 },
    { th: 5.8, ph: 1.2, d: 300, x: 4, y: 8, z: 14, sx: .11, sy: .02, t: 18.54 }];
  const narrow = () => stage.clientWidth < 800;
  function at(p) {
    const f = clamp(p) * (STOPS.length - 1), i = Math.min(STOPS.length - 2, Math.floor(f)), k = smooth(0, 1, f - i), v = {};
    for (const key in STOPS[0]) v[key] = lerp(STOPS[i][key], STOPS[i + 1][key], k);
    return v;
  }
  const progress = () => clamp(-top.getBoundingClientRect().top / Math.max(1, top.offsetHeight - innerHeight));
  const hhmm = h => { const n = Math.round(h * 60); return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0'); };
  const pct = v => Math.round(v * 20) * 5 + '%';
  function sunUi(t, s) {
    clock.firstChild.textContent = hhmm(t);
    clock.lastChild.textContent = s.alt > 1 ? `Sun ${Math.round(s.alt)}° high, ${from[Math.round(s.az / 45) % 8]}` : s.alt > -14 ? (t < 12 ? 'Before sunrise' : 'After sunset') : 'Night';
    time.setAttribute('aria-valuetext', hhmm(t) + ', ' + clock.lastChild.textContent);
  }
  let shown = {};
  function frame(now) {
    const dt = Math.min(.2, (now - last) / 1000 || .016); last = now;
    const p = progress(), v = at(p), n = narrow();
    if (build !== goal) { build = calm ? goal : goal > build ? Math.min(goal, build + dt / 3.4) : Math.max(goal, build - dt / 2); dirty = true; }
    if (!manual && Math.abs(+time.value - v.t) > .005) { time.value = v.t; }
    const t = manual ? +time.value : v.t, e = smooth(0, 1, build), key = [p.toFixed(4), t.toFixed(3), day, build, turn.th, turn.ph, stage.clientWidth, stage.clientHeight].join();
    if (key !== shown.key || dirty) {
      dirty = false; shown.key = key;
      if (shown.build !== build) M.setBuild(shown.build = build);
      if (shown.t !== t + day) { shown.t = t + day; sunUi(t, M.setSun(day, t)); }
      const w = stage.clientWidth, h = stage.clientHeight, fit = n ? clamp(1.5 * h / w / 1.55, 1.15, 2.2) : Math.max(1, 1.62 * h / w), view = {};
      for (const k of ['th', 'ph', 'd', 'x', 'y', 'z']) view[k] = lerp(PLAN[k], v[k] + (turn[k] || 0), e);
      view.ph = clamp(view.ph, .001, 1.45); view.d *= fit;
      view.sx = n ? 0 : lerp(.1, v.sx, e); view.sy = n ? lerp(-.04, -.07, e) : lerp(.04, v.sy, e);
      M.setView(view); M.draw();
      name.style.transform = `translateY(${-p * h * 1.6}px)`; name.style.visibility = p > .5 ? 'hidden' : '';
    }
    running = visible; if (running) requestAnimationFrame(frame);
  }
  let visible = true; const go = () => { if (M && !running) { running = true; last = performance.now(); requestAnimationFrame(frame); } };
  const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) go(); }); seen.observe(stage);

  try {
    M = Liquefy.create(canvas, (sky, s) => { top.style.setProperty('--sky', '#' + sky.getHexString()); top.style.setProperty('--on', s.alt < 4.5 ? '#fff' : '#100c0c'); });
    M.setSun(day, 8.4); if (calm || progress() > .05) build = 1;
    M.ready.then(() => { dirty = true; go(); });
    const ro = new ResizeObserver(() => { M.size(); dirty = true; }); ro.observe(stage);
  } catch (err) { console.warn('3D view unavailable', err); $('.fall').style.display = 'block'; canvas.style.display = $('.sunbar').style.display = 'none'; }

  time.addEventListener('input', () => { manual = true; manualAt = scrollY; });
  addEventListener('scroll', () => { if (manual && Math.abs(scrollY - manualAt) > innerHeight * .5) manual = false; if (Math.abs(turn.th) + Math.abs(turn.ph) > 0 && Math.abs(scrollY - turn.at) > 40) { turn.th *= .82; turn.ph *= .82; if (Math.abs(turn.th) < .01) turn = { th: 0, ph: 0, at: scrollY }; } }, { passive: true });
  $$('#days button').forEach(b => b.onclick = () => { day = b.dataset.d; manual = true; manualAt = scrollY; $$('#days button').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  flip.onclick = () => { goal = goal ? 0 : 1; flip.textContent = goal ? 'Lay it flat' : 'Stand it up'; };
  let grab; canvas.addEventListener('pointerdown', e => { grab = { x: e.clientX, y: e.clientY, th: turn.th, ph: turn.ph }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!grab) return; turn = { th: grab.th - (e.clientX - grab.x) * .006, ph: e.pointerType === 'touch' ? 0 : clamp(grab.ph - (e.clientY - grab.y) * .004, -.9, .5), at: scrollY }; });
  for (const x of ['pointerup', 'pointercancel']) canvas.addEventListener(x, () => grab = null);

  // ---- every other project stands up from its own plan ----
  try { Rise.init($$('.rise')); } catch (err) { console.warn('3D stages unavailable', err); $$('.rise').forEach(r => r.classList.add('plain')); }

  // ---- list of work ----
  const peek = $('#peek'), rows = $$('#work li a'); peek.innerHTML = rows.map((a, i) => `<img src="${a.querySelector('img').getAttribute('src')}" alt="" loading="lazy"${i ? '' : ' class="on"'}>`).join('');
  rows.forEach((a, i) => ['pointerenter', 'focus'].forEach(x => a.addEventListener(x, () => [...peek.children].forEach((im, j) => im.classList.toggle('on', i === j)))));

  // ---- drag the line: it also moves by itself as the picture passes, until someone takes hold ----
  const wipes = $$('.wipe').map(f => { const box = f.firstElementChild, input = f.querySelector('input'), o = { box, input, held: false }; const put = () => box.style.setProperty('--p', input.value + '%'); input.addEventListener('input', () => { o.held = true; put(); }); o.put = put; return o; });
  let tick = false; const sweep = () => { tick = false; if (calm) return; for (const w of wipes) { if (w.held) continue; const r = w.box.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) continue; w.input.value = lerp(8, 92, smooth(.12, .88, (innerHeight - r.top) / (innerHeight + r.height))); w.put(); } };
  addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(sweep); } }, { passive: true }); wipes.forEach(w => w.input.step = .1); sweep();

  // ---- 400 keys, one room, three schemes ----
  $('#keys').innerHTML = Array.from({ length: 400 }, (_, i) => `<i${i >= 388 ? ' class="k"' : i >= 340 ? ' class="j"' : ''}></i>`).join('');
  { const f = $('#living-swap'), im = [...f.querySelectorAll('img')], bt = [...f.querySelectorAll('button')], cap = f.querySelector('figcaption'); bt.forEach((b, i) => b.onclick = () => { bt.forEach((x, j) => { x.setAttribute('aria-pressed', i === j); im[j].classList.toggle('on', i === j); }); cap.textContent = b.dataset.t; });
    const S = Rise.stages.find(s => s.el.closest('#living')); if (S) { S.onpick = i => { if (bt[i].getAttribute('aria-pressed') !== 'true') bt[i].click(); }; bt.forEach((b, i) => b.addEventListener('click', () => { if (S.i !== i) Rise.pick(S, i); })); } }
}
