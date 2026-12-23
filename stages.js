// Every project after Liquefy: its plan lies on a sheet, and Omar's own 3D model is built up through it by a rising cut.
// models/<id>.js holds one model each: triangles, colours and the drawing it stands on. They load only when needed.
const MODELS = {};
const Rise = (() => {
  const { lerp, clamp, smooth } = Liquefy, V = THREE.Vector3, INK = '#4f0b12';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // th = bearing of the camera round the model, ph = tilt from overhead, zoom, zero = level that counts as 0.00 m (model z)
  const LOOK = {
    museum: { th: .5, ph: .98, zoom: 1.12, zero: 10.6 }, science: { th: .5, ph: .98, zoom: 1.2, zero: 6.22 }, fayoum: { th: .4, ph: .88, keep: .18, line: .22, zero: 0 }, mixed: { th: 2.6, ph: 1.12, zero: 1.3 },
    apartment: { th: .42, ph: .72, zero: 0 }, office: { th: .75, ph: .74, zero: 0 }, pastry: { th: -.6, ph: .74, zero: 0 }, ponta: { th: .75, ph: 1.16, zero: -1.52 }, coffee: { th: .4, ph: 1.15 },
    'living-contemporary': { th: -.62, ph: .82, zero: 0 }, 'living-boho': { th: -.62, ph: .82, zero: 0 }, 'living-med': { th: -.62, ph: .82, zero: 0 },
    wardrobe: { th: .35, ph: 1.25 }, strip: { th: .8, ph: .98, zoom: 1.08, zero: 0 }, hospital: { th: .5, ph: 1, zoom: 1.08, zero: 0 } };

  // --- one renderer for all the stages; it moves to the one on screen ---
  const section = { value: 1 };      // 1 while something is cut: the solid parts show in ink
  let R, scene, cam, sun, clip, solid, glass, line, shadow;
  function start() {
    const small = innerWidth < 800;
    R = new THREE.WebGLRenderer({ antialias: true, alpha: true }); R.setPixelRatio(Math.min(devicePixelRatio, small ? 1.6 : 2)); R.setClearColor(0, 0);
    R.localClippingEnabled = true; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.shadowMap.autoUpdate = false; R.domElement.className = 'live';
    scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(26, 1, 1, 1000); clip = new THREE.Plane(new V(0, -1, 0), 0);
    scene.add(new THREE.HemisphereLight('#ffffff', '#cfc4b8', .74 * Math.PI)); sun = new THREE.DirectionalLight('#fff6ea', .62 * Math.PI); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); scene.add(sun, sun.target);
    const make = o => { const mt = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, flatShading: true, clippingPlanes: [clip], clipShadows: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, ...o });
      mt.onBeforeCompile = s => {
        s.uniforms.section = section;
        s.vertexShader = 'attribute vec4 tint; attribute vec4 shade; varying vec3 vTint; varying vec2 vShade;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = pow(tint.rgb, vec3(2.2)); vShade = shade.xy;');
        s.fragmentShader = 'uniform float section; varying vec3 vTint; varying vec2 vShade;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = vTint;')
          .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= .3 + .7 * vShade.x; reflectedLight.directDiffuse *= .7 + .3 * vShade.x;')
          .replace('#include <opaque_fragment>', `if (!gl_FrontFacing && vShade.y * section > .5) outgoingLight = vec3(${new THREE.Color(INK).toArray().map(x => x.toFixed(4))});\n#include <opaque_fragment>`);
      }; mt.customProgramCacheKey = () => 'rise'; return mt; };
    solid = make({}); glass = make({ transparent: true, opacity: .34, depthWrite: false });
    line = new THREE.LineBasicMaterial({ color: '#241c1b', transparent: true, opacity: .5, clippingPlanes: [clip] });
    shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .17 })); shadow.receiveShadow = true; scene.add(shadow);
  }

  // --- unpack a model ---
  const waiting = {};
  const load = id => waiting[id] ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = `models/${id}.js`; s.onload = ok; s.onerror = no; document.head.append(s); }).then(() => unpack(id));
  async function unpack(id) {
    const { h, b, plan } = MODELS[id], z = Uint8Array.from(atob(b), c => c.charCodeAt(0)); delete MODELS[id];
    const u = new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); let o = 0;
    const spots = n => { const a = new Uint16Array(4 * n), N = 3 * n; for (let k = 0; k < 3; k++) for (let i = 0, v = 0, j = o + k * n; i < n; i++, j++) a[4 * i + k] = v = v + u[j] + (u[j + N] << 8) & 65535; o += 2 * N; return new THREE.BufferAttribute(a, 4, true); };
    const bytes = n => { const a = new Uint8Array(n); for (let i = 0, v = 0; i < n; i++) a[i] = v = v + u[o + i] & 255; o += n; return a; };
    const index = n => { const a = new Uint32Array(n); for (let i = 0, v = 0; i < n; i++) a[i] = v = v + (u[o + i] | u[o + n + i] << 8 | u[o + 2 * n + i] << 16 | u[o + 3 * n + i] << 24) >>> 0; o += 4 * n; return new THREE.BufferAttribute(a, 1); };
    const g = new THREE.Group(), [cx, cy] = [0, 1].map(k => (h.lo[k] + h.hi[k]) / 2), look = { th: .6, ph: 1, zoom: 1, ...LOOK[id] };
    const place = m => { m.scale.setScalar(h.s); m.rotation.x = -Math.PI / 2; m.position.set(h.lo[0] - cx, 0, cy - h.lo[1]); m.frustumCulled = false; g.add(m); return m; };
    for (let k = 0; k < 2; k++) {
      const n = h.n[2 * k], q = new THREE.BufferGeometry(); q.setAttribute('position', spots(n));
      const c = bytes(n), a = bytes(n), t = new Uint8Array(4 * n), s = new Uint8Array(4 * n);
      const seen = Array(32).fill(0); a.forEach(v => seen[v >> 1]++); let top = 31; for (let sum = 0; top > 6 && sum < n * .06; top--) sum += seen[top];
      for (let i = 0; i < n; i++) { const p = h.pal[c[i]]; t[4 * i] = p[0]; t[4 * i + 1] = p[1]; t[4 * i + 2] = p[2]; t[4 * i + 3] = 255; s[4 * i] = 255 * Math.min(1, (a[i] >> 1) / top) ** .7; s[4 * i + 1] = (a[i] & 1) * 255; }
      q.setAttribute('tint', new THREE.BufferAttribute(t, 4, true)); q.setAttribute('shade', new THREE.BufferAttribute(s, 4, true)); q.setIndex(index(h.n[2 * k + 1]));
      if (n) { const m = place(new THREE.Mesh(q, k ? glass : solid)); m.castShadow = !k; m.receiveShadow = true; m.renderOrder = k * 2; }
    }
    const e = new THREE.BufferGeometry(); e.setAttribute('position', spots(h.n[4])); place(new THREE.LineSegments(e, line)).renderOrder = 1;
    // the sheet, with the drawing in register under the model
    const W = h.hi[0] - h.lo[0], D = h.hi[1] - h.lo[1], H = h.hi[2] - h.lo[2], r = plan ? plan.r : [h.lo[0], h.lo[1], h.hi[0], h.hi[1]], size = Math.max(W, D), sheet = [r[0] - cx, r[2] - cx, cy - r[3], cy - r[1]], pad = size * .05;
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(sheet[1] - sheet[0] + 2 * pad, sheet[3] - sheet[2] + 2 * pad).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff' })); paper.position.set((sheet[0] + sheet[1]) / 2, -.006 * size, (sheet[2] + sheet[3]) / 2); g.add(paper);
    if (plan) { const im = new Image(); im.src = plan.src; await im.decode(); const tx = new THREE.Texture(im); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; tx.needsUpdate = true;
      const d = new THREE.Mesh(new THREE.PlaneGeometry(sheet[1] - sheet[0], sheet[3] - sheet[2]).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tx })); d.position.set(paper.position.x, -.004 * size, paper.position.z); g.add(d); }
    g.visible = false; scene.add(g);
    return { g, W, D, H, open: h.open, size, sheet: [sheet[0] - pad, sheet[1] + pad, sheet[2] - pad, sheet[3] + pad], zero: (look.zero ?? h.lo[2]) - h.lo[2], cut: clamp((h.cut - h.lo[2]) / H, .05, .9), look };
  }

  // --- the camera frames whatever it is given inside the free part of the stage ---
  const T = Math.tan(13 * Math.PI / 180);
  function frame(M, k, th, ph, w, h, inset) {
    const s = M.sheet, e = k * (1 - (M.look.keep || 0)), x = [lerp(s[0], -M.W / 2, e), lerp(s[1], M.W / 2, e)], z = [lerp(s[2], -M.D / 2, e), lerp(s[3], M.D / 2, e)], y = [0, M.H * k], c = [(x[0] + x[1]) / 2, y[1] * .45, (z[0] + z[1]) / 2], a = w / h;
    const S = Math.sin(ph), C = Math.cos(ph), f = [-S * Math.sin(th), -C, -S * Math.cos(th)], r = [Math.cos(th), 0, -Math.sin(th)], u = [-C * Math.sin(th), S, -C * Math.cos(th)];
    const P = []; for (const i of x) for (const j of y) for (const l of z) { const q = [i - c[0], j - c[1], l - c[2]], dot = v => q[0] * v[0] + q[1] * v[1] + q[2] * v[2]; P.push([dot(r) / (T * a), dot(u) / T, dot(f)]); }
    const fw = 2 * (w - inset.l - inset.r) / w, fh = 2 * (h - inset.t - inset.b) / h, span = d => { let b = [9, -9, 9, -9]; for (const p of P) { const e = d + p[2], X = p[0] / e, Y = p[1] / e; b = [Math.min(b[0], X), Math.max(b[1], X), Math.min(b[2], Y), Math.max(b[3], Y)]; } return b; };
    let lo = M.size * .55, hi = M.size * 40; for (let i = 0; i < 26; i++) { const d = Math.sqrt(lo * hi), b = span(d); if (b[1] - b[0] > fw || b[3] - b[2] > fh) lo = d; else hi = d; }
    const b = span(hi); return { c, d: hi, ox: (b[0] + b[1]) / 2 * w / 2 - (inset.l - inset.r) / 2, oy: -(b[2] + b[3]) / 2 * h / 2 - (inset.t - inset.b) / 2 };
  }

  // --- a stage: sheet, model, bar ---
  let live = null, shown = null, running = false;
  const stages = [];
  const metres = v => v.toFixed(Math.abs(v) < 100 ? 2 : 0) + ' m';
  function add(el) {
    const ids = el.dataset.models.split(','), names = (el.dataset.names || '').split(','), box = document.createElement('div'), track = document.createElement('div');
    box.className = 'stage'; track.className = 'track'; track.append(box); el.append(track);
    const title = el.querySelector('h2').textContent;
    box.innerHTML = `<canvas role="img" aria-label="3D model of ${title} rising out of its plan"></canvas><div class="sunbar"><output><b>Plan</b><span>Loading the model</span></output><label><input type="range" min="0" max="1" step=".002" value="0" aria-label="Height of the cut through ${title}"></label>${ids[1] ? `<div class="set" role="group" aria-label="Model">${ids.map((x, i) => `<button data-i="${i}" aria-pressed="${!i}">${names[i]}</button>`).join('')}</div>` : ''}<div class="set" role="group" aria-label="Drawing or model"><button class="flip">Lay it flat</button></div></div>`;
    const S = { el, track, box, ids, i: 0, copy: box.firstChild, out: box.querySelector('output'), range: box.querySelector('input'), flip: box.querySelector('.flip'), bar: box.querySelector('.sunbar'), head: el.querySelector('.head'), hand: null, at: 0, up: 1, goal: 1, turn: { th: 0, ph: 0 }, key: '', seen: false, ratio: 0 };
    S.range.addEventListener('input', () => { S.hand = +S.range.value; S.at = scrollY; if (S.hand > 0 && !S.goal) S.flip.click(); go(); });
    S.flip.onclick = () => { S.goal = S.goal ? 0 : 1; S.flip.textContent = S.goal ? 'Lay it flat' : 'Stand it up'; go(); };
    box.querySelectorAll('[data-i]').forEach(b => b.onclick = () => pick(S, +b.dataset.i));
    let grab; box.addEventListener('pointerdown', e => { if (e.target.closest('.sunbar')) return; grab = { x: e.clientX, y: e.clientY, ...S.turn }; box.setPointerCapture(e.pointerId); });
    box.addEventListener('pointermove', e => { if (!grab) return; S.turn = { th: grab.th - (e.clientX - grab.x) * .006, ph: e.pointerType === 'touch' ? 0 : clamp(grab.ph - (e.clientY - grab.y) * .004, -1.1, .6) }; S.at = scrollY; go(); });
    for (const x of ['pointerup', 'pointercancel']) box.addEventListener(x, () => grab = null);
    new IntersectionObserver(([e]) => { S.seen = e.isIntersecting; if (S.seen) go(); }).observe(box);
    const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); fetchModel(S); } }, { rootMargin: '160% 0px' }); near.observe(track);
    new ResizeObserver(() => { S.key = ''; go(); }).observe(box);
    stages.push(S); return S;
  }
  function fetchModel(S) { const id = S.ids[S.i]; load(id).then(M => { if (S.ids[S.i] === id) { S.M = M; S.key = ''; S.out.lastChild.textContent = ''; go(); } }).catch(e => { console.warn('Model not loaded', id, e); S.out.lastChild.textContent = 'The model could not load'; }); }
  function pick(S, i) { S.i = i; S.box.querySelectorAll('[data-i]').forEach((b, j) => b.setAttribute('aria-pressed', i === j)); fetchModel(S); S.onpick && S.onpick(i); }

  function draw(S, now) {
    const M = S.M, w = S.box.clientWidth, h = S.box.clientHeight, small = w < 800, r = S.track.getBoundingClientRect(), p = calm ? 1 : clamp(-r.top / Math.max(1, r.height - h));
    if (S.up !== S.goal) { const d = Math.min(.1, (now - S.t) / 1000 || .016) / 1.4; S.up = calm ? S.goal : S.goal > S.up ? Math.min(S.goal, S.up + d) : Math.max(S.goal, S.up - d); } S.t = now;
    const e = smooth(0, 1, S.up), auto = p < .4 ? M.cut * smooth(.08, .34, p) : lerp(M.cut, 1, smooth(.44, .8, p)), v = (S.hand ?? auto) * e, k = (S.hand === null ? smooth(.05, .4, p) : Math.max(smooth(.05, .4, p), smooth(0, .15, S.hand))) * e;
    const key = [S.i, w, h, p.toFixed(4), v.toFixed(4), k.toFixed(4), S.turn.th, S.turn.ph].join(); if (key === S.key) return false; S.key = key;
    if (S.hand === null) S.range.value = v;
    const top = v * M.H - M.zero; S.out.firstChild.textContent = v < .004 ? 'Plan' : metres(top); S.out.lastChild.textContent = v < .004 ? 'Lying flat' : v > .996 && !M.open ? 'Full height' : 'Cut height'; S.range.setAttribute('aria-valuetext', S.out.textContent);
    // picture
    const tall = small && M.sheet[1] - M.sheet[0] > 1.25 * (M.sheet[3] - M.sheet[2]) ? Math.PI / 2 : 0, L = M.look, th = lerp(tall, L.th + (p - .8) * .7, k), ph = lerp(.0005, L.ph, k);
    const inset = { l: w * .03, r: w * .03, t: small ? 14 : S.head.offsetHeight + 8, b: S.bar.offsetHeight + 14 }, F = frame(M, k, th, ph, w, h, inset), d = F.d / lerp(1, L.zoom, k);
    if (R.w !== w || R.h !== h) { R.setSize(R.w = w, R.h = h, false); cam.aspect = w / h; }
    const a = th + S.turn.th * k, t = clamp(ph + S.turn.ph * k, .0005, 1.5), s = Math.sin(t) * d; cam.position.set(F.c[0] + s * Math.sin(a), F.c[1] + Math.cos(t) * d, F.c[2] + s * Math.cos(a)); cam.up.set(0, 1, 0); if (t < .01) cam.up.set(-Math.sin(a), 0, -Math.cos(a)); cam.lookAt(...F.c);
    cam.near = Math.max(d * .02, d - M.size * 1.6); cam.far = d + M.size * 3; cam.setViewOffset(w, h, F.ox, F.oy, w, h);
    if (shown !== M || M.v !== v) {
      if (shown !== M) { if (shown) shown.g.visible = false; shown = M; M.g.visible = true; const q = M.size, c = sun.shadow.camera, b = L.th + (L.sun ?? -1.15), o = Math.hypot(M.W, M.D, M.H) / 2; sun.position.set(Math.sin(b) * q, q * 1.15, Math.cos(b) * q); c.left = c.bottom = -o; c.right = c.top = o; c.near = .01; c.far = q * 4; c.updateProjectionMatrix(); sun.shadow.bias = -.0006; sun.shadow.normalBias = q * .0009; shadow.scale.set(q * 4, 1, q * 4); shadow.position.y = -.002 * q; }
      M.v = v; line.opacity = L.line ?? .5; section.value = v > .996 && !M.open ? 0 : 1; clip.constant = v > .996 ? M.H * 2 : v * M.H - .001 * M.size; M.g.children.forEach(x => { if (x.renderOrder || x.castShadow) x.visible = v > .002; }); R.shadowMap.needsUpdate = true;
    }
    R.render(scene, cam); return true;
  }
  const keep = S => { const c = R.domElement; if (S.copy.width !== c.width || S.copy.height !== c.height) { S.copy.width = c.width; S.copy.height = c.height; } const x = S.copy.getContext('2d'); x.clearRect(0, 0, c.width, c.height); x.drawImage(c, 0, 0); };
  function tick(now) {
    const on = stages.filter(S => S.seen && S.M); let best = null, most = 0;
    for (const S of on) { const r = S.box.getBoundingClientRect(), v = Math.min(innerHeight, r.bottom) - Math.max(0, r.top); if (v > most) { most = v; best = S; } }
    let used = false;      // the renderer is shared: whoever is on screen last gets drawn again
    for (const S of on) if (S !== best) { if (live === S) { S.key = ''; live = null; } if (draw(S, now)) { keep(S); used = true; } }
    if (best) { if (used || live !== best) best.key = ''; draw(best, now); if (live !== best) { best.copy.after(R.domElement); live = best; } }
    running = on.length > 0; if (running) requestAnimationFrame(tick);
  }
  const go = () => { if (!running) { running = true; requestAnimationFrame(tick); } };

  function init(els) {
    if (!('DecompressionStream' in window)) throw Error('This browser cannot unpack the models');
    start(); els.forEach(add); if (calm) document.documentElement.classList.add('calm');
    addEventListener('scroll', () => { for (const S of stages) { if (S.hand !== null && Math.abs(scrollY - S.at) > innerHeight * .4) S.hand = null; if ((S.turn.th || S.turn.ph) && Math.abs(scrollY - S.at) > 40) { S.turn = { th: S.turn.th * .82, ph: S.turn.ph * .82 }; if (Math.abs(S.turn.th) + Math.abs(S.turn.ph) < .01) S.turn = { th: 0, ph: 0 }; } } }, { passive: true });
  }
  return { init, stages, pick, LOOK, info: () => R.info };
})();
