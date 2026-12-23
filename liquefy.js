// Liquefy: the master plan stands up into the hotel, lit by the sun over Ismailia.
// Massing comes from geometry.js; floor heights (4 m) come from the section's level tags.
const Liquefy = (() => {
  const S = GEO.S, CX = 640, CY = 560, LAT = 30.6, LON = 32.27;
  const NORTH = 0;            // degrees to turn north clockwise from the plan's arrow
  const m = ([x, y]) => [(x - CX) * S, (y - CY) * S];          // plan px -> metres east, south
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  // --- sun ---------------------------------------------------------------
  const DAYS = { jun: { doy: 172, tz: 3 }, mar: { doy: 79, tz: 2 }, dec: { doy: 355, tz: 2 } };
  function sunAt(day, clock) {
    const { doy, tz } = DAYS[day], g = 2 * Math.PI / 365 * (doy - 1 + (clock - 12) / 24);
    const eq = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g) - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g));
    const dec = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g) - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g) - .002697 * Math.cos(3 * g) + .00148 * Math.sin(3 * g);
    const ha = ((clock * 60 + eq + 4 * LON - 60 * tz) / 4 - 180) * Math.PI / 180, la = LAT * Math.PI / 180;
    const up = Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha);
    const e = -Math.cos(dec) * Math.sin(ha), n = Math.cos(la) * Math.sin(dec) - Math.sin(la) * Math.cos(dec) * Math.cos(ha);
    const alt = Math.asin(up) * 180 / Math.PI, az = (Math.atan2(e, n) * 180 / Math.PI + 360) % 360;
    const a = (az + NORTH) * Math.PI / 180, h = Math.cos(alt * Math.PI / 180);
    return { alt, az, dir: [Math.sin(a) * h, up, -Math.cos(a) * h] };
  }

  const inside = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) c = !c; } return c; };

  // --- colour of the light, keyed by sun height. Dusk tones are from the portfolio cover ---
  const KEYS = [
    [-14, '#24060a', '#b9a3b4', .30, '#ff9a6a', 0], [-7, '#4f0b12', '#c4a0a8', .42, '#ff9a6a', 0], [-3, '#6e2529', '#d8a9a4', .56, '#ff9a6a', 0],
    [1, '#a9615a', '#f0c4b4', .66, '#ff9c68', .34], [6, '#dcb199', '#f6dfd0', .66, '#ffb27c', .42], [14, '#efe3d6', '#f6ece4', .62, '#ffd9b0', .46], [30, '#f3f1ed', '#f1f3f5', .60, '#fff3e2', .48], [90, '#f5f4f1', '#f2f5f8', .60, '#fffaf2', .48]];
  function tone(alt) {
    let i = 0; while (i < KEYS.length - 2 && alt > KEYS[i + 1][0]) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = clamp((alt - a[0]) / (b[0] - a[0])), c = (x, y) => new THREE.Color(x).lerp(new THREE.Color(y), t);
    return { sky: c(a[1], b[1]), amb: c(a[2], b[2]), ambI: lerp(a[3], b[3], t), sun: c(a[4], b[4]), sunI: lerp(a[5], b[5], t) };
  }

  // --- geometry helpers ------------------------------------------------------
  const V = THREE.Vector3;
  function tidy(poly, min = .5) { const o = []; for (const p of poly) if (!o.length || Math.hypot(p[0] - o.at(-1)[0], p[1] - o.at(-1)[1]) > min) o.push(p); return o; }
  function inset(poly, d) {
    const n = poly.length; let A = 0; for (let i = 0; i < n; i++) { const [a, b] = poly[i], [c, e] = poly[(i + 1) % n]; A += a * e - c * b; }
    const s = A > 0 ? 1 : -1;
    return poly.map((p, i) => {
      const a = poly[(i + n - 1) % n], b = poly[(i + 1) % n];
      const u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v);
      const n1 = [-u[1] / lu * s, u[0] / lu * s], n2 = [-v[1] / lv * s, v[0] / lv * s], k = Math.max(.45, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
      return [p[0] + (n1[0] + n2[0]) / k * d, p[1] + (n1[1] + n2[1]) / k * d];
    });
  }
  const shape = poly => new THREE.Shape(poly.map(([e, s]) => new THREE.Vector2(e, -s)));
  function slab(poly, h, y = 0, hole) {
    const sh = shape(poly); if (hole) sh.holes.push(new THREE.Path(hole.map(([e, s]) => new THREE.Vector2(e, -s))));
    return new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y, 0);
  }
  function cut(pl, d) {
    pl = pl.slice();
    while (d > 0 && pl.length > 1) {
      const L = Math.hypot(pl[1][0] - pl[0][0], pl[1][1] - pl[0][1]);
      if (L > d) { const t = d / L; pl[0] = [lerp(pl[0][0], pl[1][0], t), lerp(pl[0][1], pl[1][1], t)]; break; }
      d -= L; pl.shift();
    }
    return pl;
  }
  function along(pl, step) { // evenly spaced points with their direction
    const o = []; let left = 0;
    for (let i = 0; i < pl.length - 1; i++) {
      const [a, b] = [pl[i], pl[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dir = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      let d = left; for (; d <= L; d += step) o.push({ p: [a[0] + dir[0] * d, a[1] + dir[1] * d], dir });
      left = d - L;
    }
    return o;
  }
  function wall(pl, y0, y1) {
    const v = [], ix = []; pl.forEach(([e, s]) => v.push(e, y0, s, e, y1, s)); for (let i = 0; i < pl.length - 1; i++) ix.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  }

  // --- the scene -----------------------------------------------------------------
  function create(canvas, onTone) {
    const small = Math.min(innerWidth, innerHeight) < 700;
    const R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min(devicePixelRatio, small ? 1.6 : 2)); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.shadowMap.autoUpdate = false;
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 60, 2600);
    const amb = new THREE.HemisphereLight('#fff', '#e9e4dc', 1), sun = new THREE.DirectionalLight('#fff', 1);
    sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 2048 : 4096); Object.assign(sun.shadow.camera, { left: -200, right: 200, top: 200, bottom: -200, near: 10, far: 900 });
    sun.shadow.bias = -.0005; sun.shadow.normalBias = .25; scene.add(amb, sun, sun.target);
    const glow = [new THREE.PointLight('#ffb878', 0, 90, 1.4), new THREE.PointLight('#ffb878', 0, 80, 1.4)];
    glow[0].position.set(-12, 6, -88); glow[1].position.set(2, 9, 34); scene.add(...glow);
    const fill = new THREE.DirectionalLight('#fff', 0); scene.add(fill, fill.target); // soft bounce from the side away from the sun, so shaded fronts keep their relief
    const L = (color, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
    const card = L('#efe6d9'), edge = L('#f5eee3'), glass = L('#9fb0b6'), pane = L('#6f95a8'), timber = L('#a8714d'), garden = L('#b7c19b'), pathM = L('#e2d3bb'), leaf = L('#ffffff', { flatShading: true }), trunk = L('#8a7562');
    const add = (g, geo, mat, cast = true) => { const o = new THREE.Mesh(geo, mat); o.castShadow = cast; o.receiveShadow = true; g.add(o); return o; };

    // the printed sheet
    const [pw, ph] = GEO.size, c0 = m([pw / 2, ph / 2]), sheet = new THREE.Group(); sheet.position.set(c0[0], 0, c0[1]); scene.add(sheet);
    add(sheet, new THREE.BoxGeometry(pw * S, .9, ph * S).translate(0, -.47, 0), L('#ffffff'), false);
    const flat = new THREE.PlaneGeometry(pw * S, ph * S).rotateX(-Math.PI / 2), clean = add(sheet, flat, L('#ffffff'), false), drawn = add(sheet, flat, L('#ffffff', { transparent: true }), false); drawn.position.y = .03;
    const ready = Promise.all([[clean, PLAN_CLEAN], [drawn, PLAN_DRAWN]].map(([o, src]) => new Promise(done => new THREE.TextureLoader().load(src, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = R.capabilities.getMaxAnisotropy(); o.material.map = t; o.material.needsUpdate = true; done(); }, undefined, done))));
    const table = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .16 })); table.position.y = -.95; table.receiveShadow = true; scene.add(table);

    // pools
    const water = L('#a9d3dc', { emissive: '#1f8c98', emissiveIntensity: 0 }), poolG = new THREE.Group(); scene.add(poolG);
    GEO.pools.forEach(p => add(poolG, new THREE.ShapeGeometry(shape(p.map(m))).rotateX(-Math.PI / 2).translate(0, .06, 0), water, false));

    // floors, each one a group that grows out of the one below
    const parts = [], F = GEO.fac, bay = 4.6 / S, d4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new V(0, 1, 0), nightMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.DoubleSide }), lobbyMat = new THREE.MeshBasicMaterial({ color: '#ffc98f', transparent: true, opacity: 0, side: THREE.DoubleSide });
    const finB = new THREE.BoxGeometry(.24, 1, 1.5), planter = new THREE.BoxGeometry(3.3, .7, .6), win = new THREE.PlaneGeometry(3.3, 2.5);
    GEO.floors.forEach((f, k) => {
      const g = new THREE.Group(), h = f.z1 - f.z0, poly = tidy(f.poly.map(m)); g.position.y = f.z0; scene.add(g); parts.push({ g, z0: f.z0, h });
      add(g, slab(poly, .45, h - .45), edge); add(g, slab(inset(poly, 1.6), h - .45), k ? card : glass);
      add(g, slab(poly, .95, h, inset(poly, .22)), edge);
      if (!k) add(g, slab(poly, .4, 3.6), edge);
      const st = k ? GEO.steps[k + 1] : [0, 0, 0], fins = [], wins = [], plants = [];
      const run = (line, trim) => along(cut(line, trim), bay).forEach(({ p, dir }, i, all) => {
        const nrm = inside([p[0] - dir[1] * 6, p[1] + dir[0] * 6], f.poly) ? [-dir[1], dir[0]] : [dir[1], -dir[0]], w = m(p), rot = Math.atan2(nrm[0], nrm[1]);
        fins.push([w[0] + nrm[0] * .85, w[1] + nrm[1] * .85, rot]); if (i === all.length - 1) return;
        const c = [w[0] + dir[0] * 2.3, w[1] + dir[1] * 2.3];
        for (let y = 0; y < h; y += 4) { wins.push([c[0] + nrm[0] * 1.5, y + 1.75, c[1] + nrm[1] * 1.5, rot]); if ((k || y) && rnd() < .62) plants.push([c[0] - nrm[0] * .12, y + .72, c[1] - nrm[1] * .12, rot]); }
      });
      if (k) run(F.NWs, st[0]); run(F.SEs, st[1]); run(F.SEn, st[1]); run(F.NEs, st[2]);
      const inst = (geo, mat, list, fn, tint) => { const o = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((v, i) => { fn(v); o.setMatrixAt(i, d4); if (tint) o.setColorAt(i, tint()); }); o.frustumCulled = false; g.add(o); return o; };
      const f1 = inst(finB, card, fins, v => d4.compose(new V(v[0], (h - .45) / 2, v[1]), q.setFromAxisAngle(Y, v[2]), new V(1, h - .45, 1))); f1.castShadow = f1.receiveShadow = true;
      inst(win, pane, wins, v => d4.compose(new V(v[0], v[1], v[2]), q.setFromAxisAngle(Y, v[3] + Math.PI), new V(1, 1, 1))).receiveShadow = true;
      inst(win, nightMat, wins, v => d4.compose(new V(v[0], v[1], v[2]), q.setFromAxisAngle(Y, v[3] + Math.PI), new V(1.01, 1.01, 1)).multiply(new THREE.Matrix4().makeTranslation(0, 0, .06)), () => { const r = rnd(); return new THREE.Color(r < .56 ? '#43292c' : r < .78 ? '#f6b673' : r < .92 ? '#ffd3a0' : '#d98d4c'); });
      const pl = inst(planter, L('#ffffff'), plants, v => d4.compose(new V(v[0], v[1], v[2]), q.setFromAxisAngle(Y, v[3]), new V(1, .7 + rnd() * .7, 1)), () => new THREE.Color('#7f9465').lerp(new THREE.Color('#a5b184'), rnd())); pl.castShadow = pl.receiveShadow = true;
      // glazed hub between the wings, and the glazed inner curve
      const hub = [F.NWs.at(-1), F.SEs.at(-1)].map(m), bend = GEO.curve.map(m), out = 1.0;
      const hubIn = hub.map(([e, s]) => [e + .6 * out, s - .6 * out]);
      add(g, wall(hubIn, 0, h - .45), Object.assign(pane.clone(), { side: THREE.DoubleSide }), false); const c1 = new THREE.Mesh(wall(hub.map(([e, s]) => [e + .5, s - .5]), 0, h - .45), lobbyMat); g.add(c1);
      add(g, wall(bend.map(([e, s]) => [e - .5, s]), 0, h - .45), Object.assign(pane.clone(), { side: THREE.DoubleSide }), false); g.add(new THREE.Mesh(wall(bend.map(([e, s]) => [e - .35, s]), 0, h - .45), lobbyMat));
    });

    // roof garden on the podium
    const pod = parts[0].g; add(pod, new THREE.ShapeGeometry(shape(inset(GEO.garden.map(m), 1.1))).rotateX(-Math.PI / 2).translate(0, 8.04, 0), garden, false);
    { const a = [], b = []; along(GEO.path, 6).forEach(({ p, dir }) => { const w = m(p); a.push([w[0] - dir[1] * 1.5, w[1] + dir[0] * 1.5]); b.push([w[0] + dir[1] * 1.5, w[1] - dir[0] * 1.5]); });
      const v = [], ix = []; a.forEach((p, i) => { v.push(p[0], 8.1, p[1], b[i][0], 8.1, b[i][1]); if (i) ix.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i - 1, 2 * i, 2 * i + 1); });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); add(pod, g, Object.assign(pathM, { side: THREE.DoubleSide }), false); }
    // pavilion, stair cores, entrance canopy
    { const g = new THREE.Group(); scene.add(g); parts.push({ g, z0: 8, h: 2.5 }); g.position.y = 8; add(g, slab(GEO.pav.map(m), 2.5), card); }
    { const g = new THREE.Group(); scene.add(g); parts.push({ g, z0: 28, h: 3 }); g.position.y = 28; GEO.cores.forEach(c => add(g, slab(inset(c.map(m), .5), 3), card)); }
    { const g = new THREE.Group(); scene.add(g); parts.push({ g, z0: 0, h: 11.5 }); const c = GEO.canopy.map(m); add(g, slab(c, 1.3, 10.2), timber);
      const n = 34; for (let i = 0; i <= n; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.35, 10.2, .7), timber); b.position.set(lerp(c[0][0], c[1][0], i / n), 5.1, lerp(c[0][1], c[1][1], i / n) + .4); b.castShadow = true; if (i < 9 || i > n - 9) g.add(b); } }
    // the waved screen over the entrance: louvres pushed in and out along their height
    { const g = new THREE.Group(); scene.add(g); parts.push({ g, z0: 8, h: 20, late: 1 }); g.position.y = 8;
      const v = [], ix = [], line = along(GEO.screen, 1.05 / S), N = 10; add(g, wall(GEO.screen.map(p => { const w = m(p); return [w[0], w[1] - .35]; }), 0, 19.4), L('#7f8788', { side: THREE.DoubleSide }), false);
      line.forEach(({ p, dir }, i) => { const w = m(p), s = i * 1.05, y0 = .9 + 2.6 * (1 + Math.sin(s * .085 + 2.4)) * (Math.sin(s * .031) ** 2), y1 = 19.4 - 1.3 * (1 + Math.sin(s * .13));
        const nrm = [-dir[1], dir[0]], b = v.length / 3;
        for (let j = 0; j <= N; j++) { const y = lerp(y0, y1, j / N), o = 1.9 + 1.5 * Math.sin(s * .1 + y * .24), a = [w[0] + nrm[0] * o, w[1] + nrm[1] * o], c = [a[0] - nrm[0] * 1.1, a[1] - nrm[1] * 1.1], t = [dir[0] * .24, dir[1] * .24];
          v.push(a[0] - t[0], y, a[1] - t[1], a[0] + t[0], y, a[1] + t[1], c[0] - t[0], y, c[1] - t[1], c[0] + t[0], y, c[1] + t[1]);
          if (j) { const e = b + 4 * j, u = e - 4; [[0, 1], [2, 0], [1, 3]].forEach(([x, z]) => ix.push(u + x, u + z, e + x, u + z, e + z, e + x)); } } });
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo.setIndex(ix); const flatG = geo.toNonIndexed(); flatG.computeVertexNormals(); add(g, flatG, L('#ffffff', { side: THREE.DoubleSide })); }

    // trees, from the dark circles on the plan, plus the roof garden's
    const roof = []; for (let i = 0; i < 900 && roof.length < 34; i++) { const p = [150 + rnd() * 760, 180 + rnd() * 390]; if (!inside(p, GEO.garden) || inside(p, GEO.floors[1].poly) || inside(p, GEO.pav)) continue; if (roof.some(r => Math.hypot(r[0] - p[0], r[1] - p[1]) < 26) || GEO.path.some(r => Math.hypot(r[0] - p[0], r[1] - p[1]) < 15) || GEO.floors[1].poly.some(r => Math.hypot(r[0] - p[0], r[1] - p[1]) < 14)) continue; roof.push([p[0], p[1], 6 + rnd() * 3.5, 8]); }
    const all = [...GEO.trees.map(t => [...t, 0]), ...roof], crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), leaf, all.length), stem = new THREE.InstancedMesh(new THREE.CylinderGeometry(.16, .22, 1, 5), trunk, all.length);
    all.forEach((t, i) => crown.setColorAt(i, new THREE.Color('#6f8557').lerp(new THREE.Color('#a9b587'), rnd()))); crown.castShadow = stem.castShadow = crown.receiveShadow = true; crown.frustumCulled = stem.frustumCulled = false; scene.add(crown, stem);
    const plant = t => { all.forEach(([x, y, r, z], i) => { const w = m([x, y]), s = clamp(r * S, 1.5, 3.8) * Math.max(.001, smooth(0, 1, t * 1.7 - (i % 17) / 24)), hh = s * 1.15 + 1; crown.setMatrixAt(i, d4.compose(new V(w[0], z + hh + s * .55, w[1]), q.setFromAxisAngle(Y, i), new V(s, s * .92, s))); stem.setMatrixAt(i, d4.compose(new V(w[0], z + hh / 2, w[1]), q.identity(), new V(s / 2.4, hh, s / 2.4))); }); crown.instanceMatrix.needsUpdate = stem.instanceMatrix.needsUpdate = true; };

    // --- state -> picture
    const st = { build: 0, view: null, alt: null };
    function setBuild(b) {
      if (b === st.build && st.done) return; st.build = b; st.done = true; const h = smooth(0, 1, b) * 33;
      parts.forEach(({ g, z0, h: hh, late }) => { const s = clamp((h - z0 - (late ? 6 : 0)) / (late ? 19 : hh)); g.visible = s > .05; g.scale.y = Math.max(.05, s); });
      drawn.material.opacity = 1 - smooth(0, .12, b); drawn.visible = drawn.material.opacity > .01; poolG.visible = b > .1; plant(clamp((b - .45) / .55)); crown.visible = stem.visible = b > .45; R.shadowMap.needsUpdate = true;
    }
    function setSun(day, clock) {
      const s = sunAt(day, clock), t = tone(s.alt), night = smooth(5, -4, s.alt);
      const d = s.alt > 1.2 ? s.dir : [s.dir[0], .02, s.dir[2]]; sun.position.set(d[0] * 450, d[1] * 450, d[2] * 450);
      sun.color.copy(t.sun); sun.intensity = t.sunI * Math.PI / Math.max(.42, s.dir[1]); if (s.alt < 1) sun.intensity *= clamp(s.alt + .2);
      amb.color.copy(t.amb); amb.intensity = t.ambI * Math.PI; amb.groundColor.copy(t.amb).multiplyScalar(.82);
      nightMat.opacity = night; nightMat.visible = night > .01; lobbyMat.opacity = night * .4; lobbyMat.visible = night > .01; water.emissiveIntensity = night * .9; glow.forEach(g => g.intensity = night * 170); fill.position.set(-d[0] * 300 + d[2] * 160, 120, -d[2] * 300 - d[0] * 160); fill.color.copy(t.amb); fill.intensity = .5 * (1 - night * .6); table.material.opacity = lerp(.16, 0, night);
      R.shadowMap.needsUpdate = true; onTone(t.sky, s); return s;
    }
    function setView(v) { st.view = v; const sp = Math.sin(v.ph) * v.d; cam.position.set(v.x + sp * Math.sin(v.th), v.y + Math.cos(v.ph) * v.d, v.z + sp * Math.cos(v.th)); cam.lookAt(v.x, v.y, v.z); const { clientWidth: w, clientHeight: h } = canvas; cam.setViewOffset(w, h, -v.sx * w, -v.sy * h, w, h); }
    function size() { const { clientWidth: w, clientHeight: h } = canvas; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); if (st.view) setView(st.view); }
    size(); setBuild(0);
    return { ready, setBuild, setSun, setView, size, draw: () => R.render(scene, cam), info: () => R.info.render };
  }
  return { create, sunAt, DAYS, lerp, clamp, smooth };
})();
