// The guests: a seated figure built from instanced parts. Two levels of detail, so only people near the camera cost much.
// kit: { T, merge, at, scene, max }
function makePeople({ T, merge, at, scene, max }) {
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true }); // one-sided: every part is closed or faces out
  const V = (x, y, z) => new T.Vector3(x, y, z), rad = Math.PI / 180, mix = (a, b, k) => a + (b - a) * k;
  const step = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  const NECK = V(0, 1.08, -.005), HEAD = V(0, 1.205, .006); // neck pivot and head centre, metres above the ground

  // One point on the head, by angle from the nose (az) and height (el), in degrees; k pushes it out from the skin
  function skull(az, el, k = 1) {
    const a = az * rad, e = el * rad, y = Math.sin(e), c = Math.cos(e); let x = Math.sin(a) * c, z = Math.cos(a) * c;
    const low = Math.max(0, -y), jaw = 1 - .34 * low ** 1.7;
    x *= .099 * jaw; z *= (z > 0 ? .107 - .006 * (1 - low) : .118) * (z > 0 ? 1 - .1 * low : 1 - .3 * low);
    return V(HEAD.x + x * k, HEAD.y + y * (y > 0 ? .122 : .13) * k, HEAD.z + z * k);
  }
  function shell(w, h, f) { // a closed skin around the head; f(az, el) gives its distance
    const g = new T.SphereGeometry(1, w, h), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = i % (w + 1) / w, v = Math.floor(i / (w + 1)) / h, az = u * 360 - 180, q = skull(az, 90 - v * 180, f(az, 90 - v * 180)); p.setXYZ(i, q.x, q.y, q.z); }
    g.computeVertexNormals(); const n = g.attributes.normal; // close the seam at the back
    for (let r = 0; r <= h; r++) { const a = r * (w + 1), b = a + w, s = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, s.x, s.y, s.z); n.setXYZ(b, s.x, s.y, s.z); }
    return g;
  }
  const blob = (x, y, z, sx, sy, sz, w, h, turn = 0) => new T.SphereGeometry(1, w, h).applyMatrix4(new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, turn, 0)), V(sx, sy, sz)));
  function limb(pts, radii, seg, round) { // a tapered tube with closed ends
    const c = new T.CatmullRomCurve3(pts.map(p => V(...p))), g = new T.TubeGeometry(c, seg, 1, round), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = Math.floor(i / (round + 1)) / seg, o = c.getPointAt(k), j = k * (radii.length - 1), n = Math.min(radii.length - 2, Math.floor(j)), r = mix(radii[n], radii[n + 1], j - n); p.setXYZ(i, o.x + (p.getX(i) - o.x) * r, o.y + (p.getY(i) - o.y) * r, o.z + (p.getZ(i) - o.z) * r); }
    g.computeVertexNormals(); return g;
  }
  const wide = (prof, y) => { for (let i = 1; i < prof.length; i++) if (y <= prof[i][0]) return mix(prof[i - 1][1], prof[i][1], (y - prof[i - 1][0]) / (prof[i][0] - prof[i - 1][0])); return prof.at(-1)[1]; };
  function torso(prof, depth, seg) { return new T.LatheGeometry(prof.map(([y, r]) => new T.Vector2(r, y)), seg).applyMatrix4(new T.Matrix4().makeScale(1, 1, depth)); }
  function panel(prof, depth, rows, out) { // a strip lying on the chest: rows of [y, x from, x to]
    const p = [], n = [], idx = [], cols = 6; rows = rows.flatMap((q, i) => { const t = rows[i + 1]; return t ? Array.from({ length: 5 }, (_, j) => q.map((v, c) => mix(v, t[c], j / 5))) : [q]; }); // short steps, to follow the chest
    for (const [y, a, b] of rows) for (let i = 0; i <= cols; i++) { const x = mix(a, b, i / cols), r = wide(prof, y), z = depth * Math.sqrt(Math.max(0, r * r - x * x)) + out; p.push(x, y, z); n.push(x * .8 / r, .1, 1); }
    for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < cols; i++) { const a = r * (cols + 1) + i, b = a + cols + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setIndex(idx); return g;
  }

  // Torso outlines: [height, half width]
  const SUIT = [[.46, 0], [.47, .15], [.56, .158], [.68, .15], [.82, .172], [.92, .184], [.975, .176], [1.01, .145], [1.035, .09], [1.05, .055]];
  const GOWN = [[.46, 0], [.47, .15], [.56, .15], [.66, .122], [.71, .117], [.79, .132], [.86, .146], [.915, .146]];
  const BUST = [[.88, .1], [.915, .143], [.955, .15], [.99, .14], [1.015, .1], [1.035, .06], [1.06, .043]];

  function rig(near) {
    const N = near ? 1 : 0, s = (a, b) => near ? a : b, parts = {};
    const blush = (x, y, z) => { const c = [skull(38, -20), skull(-38, -20)], d = Math.min(...c.map(q => q.distanceTo(V(x, y, z)))), k = N * .55 * (1 - step(.008, .042, d)); return [1, 1 - .3 * k, 1 - .32 * k]; };
    const ears = [-1, 1].flatMap(k => near ? [[blob(k * .1, HEAD.y - .012, HEAD.z - .006, .012, .026, .017, 10, 8, k * .3), '#fff']] : []);
    parts.head = [[shell(s(30, 10), s(24, 7), () => 1), blush], [limb([[0, 1.02, -.012], [0, 1.08, -.006], [0, 1.14, .002]], [.046, .042, .044], s(5, 2), s(14, 7)), '#f3e4dc'], ...ears];
    if (near) { const p = skull(0, -11), q = skull(0, 9); parts.head.push([limb([[0, q.y, q.z - .006], [0, mix(p.y, q.y, .4), p.z + .001], [0, p.y, p.z + .007]], [.006, .0085, .011], 5, 8), '#fff'], [blob(0, p.y - .001, p.z + .006, .0125, .009, .01, 10, 8), '#fbe3dc']); }

    // Face: eyes with a small light in them, brows, a gentle smile
    const face = fem => {
      const f = [], arc = (list, k, r) => limb(list.map(([a, e]) => { const q = skull(a, e, k); return [q.x, q.y, q.z]; }), r, 8, 6);
      for (const k of [-1, 1]) {
        const e = skull(k * 23, 1.5, .985), t = k * 20 * rad;
        if (!near) { f.push([blob(e.x, e.y, e.z, .012, .016, .008, 6, 4, t), '#2b2024']); continue; }
        f.push([blob(e.x, e.y, e.z, .0172, .0118, .0085, 14, 10, t), '#fffdf9']);
        const i = skull(k * 22, 1.5, 1.045); f.push([blob(i.x, i.y, i.z, .0106, .0116, .0055, 12, 10, t), '#4a3226'], [blob(i.x, i.y, i.z + .0025, .006, .0068, .0046, 10, 8, t), '#17110f'], [blob(i.x + .0036, i.y + .0045, i.z + .0062, .0024, .0024, .0015, 6, 5), '#ffffff']);
        f.push([arc([[k * 12.5, 3], [k * 18, 7.6], [k * 26, 8], [k * 34, 3.5]], 1.062, fem ? [.0012, .0028, .0032, .0022] : [.001, .002, .002, .001]), '#2a1d1b']);
        if (fem) f.push([arc([[k * 31, 6], [k * 35, 7.5], [k * 38, 10.5]], 1.066, [.0026, .002, .0006]), '#2a1d1b']);
        f.push([arc([[k * 12, 17], [k * 21, fem ? 21.5 : 20], [k * 34, 16.5]], 1.022, fem ? [.002, .003, .0012] : [.0034, .0042, .0022]), '#4a3429']);
        if (fem) { const j = V(k * .104, HEAD.y - .043, HEAD.z - .002); f.push([blob(j.x, j.y, j.z, .0062, .0062, .0062, 8, 6), '#E3BE6A']); }
      }
      if (near) {
        const lip = fem ? '#C2545A' : '#A8625A';
        f.push([arc([[-17, -31.5], [-9, -36], [0, -37.6], [9, -36], [17, -31.5]], 1.012, fem ? [.0012, .0042, .0052, .0042, .0012] : [.001, .0036, .0044, .0036, .001]), lip]);
        if (fem) f.push([arc([[-15, -31.8], [-5, -32.6], [0, -33.4], [5, -32.6], [15, -31.8]], 1.014, [.001, .0036, .003, .0036, .001]), '#B0474F']);
      }
      return f;
    };
    parts.faceW = face(true); parts.faceM = face(false);

    // Hair: a shell that sinks under the skin along the hairline
    const cap = (line, thick, wave, part = 0) => shell(s(56, 18), s(36, 9), (az, el) => {
      const a = Math.abs(az + part * step(20, 60, el)), edge = a < 48 ? mix(line, line - 4, a / 48) : a < 78 ? mix(line - 4, -16, step(48, 78, a)) : a < 104 ? mix(-16, 2, step(78, 92, a)) - 30 * step(94, 104, a) : -38 - 14 * step(104, 150, a);
      const on = step(edge - 4, edge + s(9, 14), el), ripple = near ? Math.sin(az * .32 + el * .06) * .012 * wave * step(80, 55, el) : 0;
      return mix(.9, 1 + thick * (1 + .55 * step(15, 75, el)) + ripple, on);
    });
    const strands = (g, amp) => { if (!near) return g; const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + amp * Math.sin(Math.atan2(x, -z) * 13) + amp * .8 * Math.sin(y * 48 + x * 14); p.setX(i, x * k); p.setZ(i, (z + .03) * k - .03); } g.computeVertexNormals(); return g; };
    const mass = (y, sy, sx, sz, z) => strands(blob(0, y, z, sx, sy, sz, s(34, 10), s(22, 7)), .035);
    const lock = (k, bottom, r) => limb([[k * .083, 1.275, .045], [k * .107, 1.2, .034], [k * .112, 1.11, .03], [k * .1, 1.03, .062], [k * .085, bottom, .085]], [.012, r, r * 1.12, r, .004], s(16, 6), s(10, 5));
    const tone = (x, y) => { const k = .8 + .3 * step(1.02, 1.33, y); return [k, k, k]; };
    parts.hLong = [[cap(39, .1, 1, 16), tone], [mass(1.1, .185, .122, .07, -.062), tone], [lock(1, .93, .026), tone], [lock(-1, .93, .026), tone]];
    parts.hBob = [[cap(37, .12, .7, -14), tone], [mass(1.165, .115, .126, .088, -.03), tone], [lock(1, 1.065, .025), tone], [lock(-1, 1.065, .025), tone]];
    parts.hBun = [[cap(40, .06, .6), tone], [strands(blob(0, 1.3, -.105, .056, .052, .05, s(20, 8), s(14, 6)), .03), tone], [limb([[.084, 1.25, .056], [.1, 1.19, .05], [.094, 1.12, .062]], [.004, .0055, .001], s(8, 3), 5), tone], [limb([[-.084, 1.25, .056], [-.1, 1.19, .05], [-.094, 1.12, .062]], [.004, .0055, .001], s(8, 3), 5), tone]];
    parts.hShort = [[cap(41, .085, .8, 22), tone]];
    parts.hCrop = [[cap(44, .035, 0), tone]];
    const curls = (el0, el1, k, r, n, fem) => { const out = [[cap(40, .06, 0), tone]]; for (let i = 0; i < n; i++) { const el = 90 - (90 - el0) * Math.sqrt((i + .5) / n), az = i * 137.5 % 360 - 180, a = Math.abs(az); if (a < 62 && el < 34 || a < (fem ? 78 : 96) && el < 4) continue; const q = skull(az, Math.max(el, el1), k), z = r * (.82 + (i * 7 % 5) * .08); out.push([blob(q.x, q.y, q.z, z, z, z, s(8, 5), s(6, 3)), tone]); } return out; };
    parts.hCurlyM = curls(-20, -20, 1.06, s(.024, .036), s(110, 22), false); parts.hCurlyW = curls(-58, -58, 1.17, s(.034, .05), s(120, 26), true);
    parts.beard = [[shell(s(44, 12), s(30, 9), (az, el) => { const a = Math.abs(az), top = a < 24 ? -23 : mix(-23, -2, step(24, 74, a)), lips = near ? step(19, 13, a) * step(-28, -31, el) * step(-42, -39, el) : 0; return mix(.93, 1.035, step(top + 2, top - 6, el) * step(96, 84, a) * (1 - lips)); }), tone]];

    // Dress, with bare shoulders and arms
    const arm = (r, seg = s(18, 5)) => [-1, 1].map(k => limb([[k * (r.at(-1) - .06), .985, -.006], [k * r.at(-1), .962, -.004], [k * (r.at(-1) + .022), .885, .006], [k * (r.at(-1) + .02), .808, .08], [k * .15, .79, .24], [k * .092, .797, .4]], r.slice(0, -1), seg, s(12, 4)));
    const hands = [-1, 1].flatMap(k => near ? [[blob(k * .088, .797, .435, .025, .015, .036, 12, 8, -k * .4), '#fff'], [blob(k * .066, .802, .425, .009, .009, .021, 8, 6, -k * .9), '#fff'], ...[0, 1, 2, 3].map(i => [blob(k * (.094 - i * .0125), .794, .466 + (i === 1 || i === 2 ? .005 : 0), .0066, .0075, .021, 7, 6, -k * .35), '#fbeae3'])] : [[blob(k * .088, .797, .44, .025, .016, .044, 6, 4, -k * .4), '#fff']]);
    parts.skinW = [[torso(BUST, .66, s(28, 10)), '#fff'], ...arm([.026, .037, .034, .03, .027, .02, .147]).map(g => [g, '#fff']), ...hands];
    parts.skinM = hands;
    const fold = g => { if (near) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), k = 1 + (.55 - y) * .1 * Math.sin(x * 70); if (y < .5) p.setZ(i, (p.getZ(i) - .3) * k + .3); } g.computeVertexNormals(); } return g; };
    parts.gown = [[torso(GOWN, .7, s(28, 10)), (x, y) => { const k = .84 + .16 * step(.6, .85, y); return [k, k, k]; }], [blob(0, .545, .17, .165, .078, .27, s(22, 10), s(14, 6)), '#e8e8e8'], [fold(new T.CylinderGeometry(.145, .19, .5, s(36, 10), s(8, 1), true).applyMatrix4(at(0, .3, .32, 0, 1, 1, .72))), '#dcdcdc'], [torso([[.688, .121], [.7, .1235], [.722, .1235], [.734, .121]], .705, s(28, 8)), '#b9b9b9']];
    if (near) for (const k of [-1, 1]) parts.gown.push([limb([...[.9, .93, .96, .985, 1.002].map((y, i) => [y, 1, i]), ...[1.002, .985, .96, .93, .9].map((y, i) => [y, -1, 4 - i])].map(([y, f, i]) => { const x = .075 + i * .004; return [k * x, y + .003, f * (.66 * Math.sqrt(Math.max(0, wide(BUST, y) ** 2 - x * x)) + .004)]; }), [.0065, .0065], 28, 6), '#fff']);

    // Jacket or shirt, trousers, shoes
    const D = .64, legs = [-1, 1].flatMap(k => [[limb([[k * .075, .55, -.02], [k * .085, .55, .2], [k * .088, .52, .36], [k * .088, .32, .385], [k * .088, .09, .37]], [.078, .074, .064, .052, .046], s(16, 4), s(12, 5)), '#8d8f98'], [blob(k * .09, .045, .42, .042, .042, .1, s(12, 5), s(8, 3)), '#33302f']]);
    const sleeves = arm([.04, .056, .051, .045, .038, .031, .158]).map(g => [g, '#fff']);
    const cuff = [-1, 1].map(k => blob(k * .108, .797, .392, .031, .029, .02, s(14, 6), s(8, 4), -k * .4));
    parts.suit = [[torso(SUIT, D, s(30, 9)), '#fff'], ...sleeves, ...legs]; parts.shirt = [[torso(SUIT, D * .96, s(30, 9)), '#fff'], ...sleeves, ...legs];
    const V1 = [[.7, -.004, .004], [.78, -.026, .026], [.86, -.044, .044], [.94, -.056, .056], [1, -.052, .052], [1.035, -.046, .046]];
    const collar = k => limb([[k * .008, 1.018, .072], [k * .038, 1.046, .055], [k * .052, 1.056, .005], [k * .02, 1.06, -.046], [0, 1.06, -.05]], [.006, .0125, .0125, .011, .011], s(12, 4), s(8, 5));
    parts.suitTrim = [[panel(SUIT, D, V1, .004), '#ffffff'], [collar(1), '#ffffff'], [collar(-1), '#ffffff'], ...(near ? cuff : []).map(g => [g, '#ffffff'])];
    parts.tie = [[panel(SUIT, D, [[.72, -.003, .003], [.78, -.019, .019], [.88, -.017, .017], [.985, -.0095, .0095]], .009), '#fff'], [blob(0, .998, SUIT[7][1] * D * .86, .0135, .0135, .01, s(10, 5), s(8, 4)), '#e6e6e6']];
    parts.lapel = near ? [-1, 1].map(k => { const rows = [[.7, .004, .016], [.78, .024, .05], [.87, .044, .084], [.9, .049, .095], [.905, .05, .074], [.96, .058, .078], [1.02, .05, .068]].map(([y, a, b]) => k > 0 ? [y, a, b] : [y, -b, -a]); return [panel(SUIT, D, rows, .0075), '#c9c9cf']; }) : [];
    parts.shirtTrim = near ? [[collar(1), '#ffffff'], [collar(-1), '#ffffff'], [panel(SUIT, D * .96, [[.5, -.011, .011], [.75, -.011, .011], [1.01, -.011, .011]], .007), '#f3f1ec'], ...[.62, .72, .82, .92].map(y => [blob(0, y, wide(SUIT, y) * D * .96 + .009, .0055, .0055, .003, 7, 5), '#c9c4ba'])] : [];

    const out = {};
    for (const k in parts) { if (!parts[k].length) continue; const m = new T.InstancedMesh(merge(parts[k]), paint, max); m.setColorAt(0, new T.Color('#fff')); m.count = 0; m.castShadow = !/face|Trim|tie|lapel/.test(k); m.receiveShadow = near && !/face|head|beard|^h[A-Z]/.test(k); m.userData.tris = m.geometry.attributes.position.count / 3; m.frustumCulled = false; scene.add(m); out[k] = m; }
    return out;
  }

  const rigs = [rig(false), rig(true)], C = a => a.map(h => new T.Color(h)), white = new T.Color('#fff');
  const skin = C(['#F6D3BA', '#EBBE9E', '#D9A27C', '#B97F5A', '#8E5F43', '#F1CBB0']), hair = C(['#3B2720', '#5E3D29', '#8A5A35', '#231A1A', '#C9A066', '#A8573A']), grey = C(['#C9C6C4', '#A9A5A3']);
  const gowns = C(['#C98A8F', '#7E9A80', '#33497A', '#DCC39A', '#8E3B4C', '#8FA6CF', '#2F6B62', '#E3B7A6', '#6B5480', '#4F6BA5']), suits = C(['#2A3654', '#3C3F4A', '#55617C', '#B59F80', '#24262E', '#6E7683']), shirts = C(['#F5F6FA', '#B9CBE8', '#EBCFCB', '#E6DCC6', '#7F97C4', '#AFC0A3']), ties = C(['#8E3B4C', '#4F6BA5', '#C9A35C', '#5E7D66', '#2A3654']);
  const body = new T.Matrix4(), turn = new T.Matrix4(), up = new T.Matrix4().makeTranslation(NECK.x, NECK.y, NECK.z), down = new T.Matrix4().makeTranslation(-NECK.x, -NECK.y, -NECK.z), pose = new T.Matrix4();

  // list: [{ guest, x, z, a, near }]
  return function show(list) {
    for (const r of rigs) for (const k in r) r[k].count = 0;
    for (const { guest: g, x, z, a, near } of list) {
      const r = rigs[near ? 1 : 0], h = n => ((g.id + 11) * 2654435761 >>> n) % 997, put = (k, m, c) => { const o = r[k]; if (!o) return; o.setMatrixAt(o.count, m); o.setColorAt(o.count, c); o.count++; };
      const size = .965 + h(3) % 8 / 100, old = h(5) % 9 === 0, hc = old ? grey[h(7) % 2] : hair[h(7) % 6], sc = skin[h(9) % 6];
      body.copy(at(x, 0, z, a + (h(4) % 11 - 5) * .012, g.fem ? .95 : 1.02, size, 1));
      turn.makeRotationFromEuler(new T.Euler((h(6) % 9 - 3) * .018, (h(8) % 21 - 10) * .042, (h(10) % 9 - 4) * .014, 'YXZ'));
      pose.copy(body).multiply(up).multiply(turn).multiply(down);
      put('head', pose, sc);
      if (g.fem) { put('faceW', pose, white); put(['hLong', 'hBob', 'hBun', 'hLong', 'hCurlyW'][h(11) % 5], pose, hc); put('skinW', body, sc); put('gown', body, gowns[h(12) % 10]); }
      else {
        put('faceM', pose, white); put(['hShort', 'hCrop', 'hShort', 'hCurlyM'][h(11) % 4], pose, hc); if (h(13) % 5 < 2) put('beard', pose, hc); put('skinM', body, sc);
        if (h(12) % 5 < 3) { const c = suits[h(14) % 6]; put('suit', body, c); put('suitTrim', body, white); put('lapel', body, c); if (h(15) % 3) put('tie', body, ties[h(2) % 5]); }
        else { put('shirt', body, shirts[h(14) % 6]); put('shirtTrim', body, white); }
      }
    }
    for (const r of rigs) for (const k in r) { const o = r[k]; o.visible = o.count > 0; o.instanceMatrix.needsUpdate = true; o.instanceColor.needsUpdate = true; }
  };
}
