// The garden in 3D. Everything still is merged or instanced, and a frame is drawn only when something changes.
function createGarden(canvas, hooks) {
  const LOOK = hooks.look, HALL = LOOK === 'hall', SEA = LOOK === 'beach', GARDEN = !HALL && !SEA, CLOTH = CLOTHS[hooks.cloth][1];
  const T = THREE, C = h => new T.Color(h), M = () => new T.Matrix4();
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  let ratio = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(ratio);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(50, 1, .08, 260);
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let s = 99; const R = (a = 1, b) => { s = (s * 16807) % 2147483647; const u = s / 2147483647; return b === undefined ? u * a : a + u * (b - a); };

  const at = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx) => M().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, ry, 0)), new T.Vector3(sx, sy, sz));
  function merge(parts) {
    const p = [], n = [], c = [];
    for (const [geo, color, m] of parts) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone(); if (m) g.applyMatrix4(m);
      const q = g.attributes.position, each = typeof color === 'function', k = each ? null : C(color); for (const v of q.array) p.push(v); for (const v of g.attributes.normal.array) n.push(v);
      for (let i = 0; i < q.count; i++) each ? c.push(...color(q.getX(i), q.getY(i), q.getZ(i))) : c.push(k.r, k.g, k.b);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
    return g;
  }
  const paint = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  function add(geo, cast = true, recv = true) { const m = new T.Mesh(geo, paint); m.castShadow = cast; m.receiveShadow = recv; scene.add(m); return m; }
  function many(geo, list, cast = true, recv = true, mat = paint) {
    const m = new T.InstancedMesh(geo, mat, list.length); list.forEach((x, i) => m.setMatrixAt(i, x));
    m.castShadow = cast; m.receiveShadow = recv; m.frustumCulled = false; scene.add(m); return m;
  }
  const box = (w, h, d) => new T.BoxGeometry(w, h, d), cyl = (a, b, h, n = 10) => new T.CylinderGeometry(a, b, h, n), ball = (r, d = 1) => new T.IcosahedronGeometry(r, d), lathe = (pts, n = 20) => new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), n);
  const soft = (r, d = 2) => new T.SphereGeometry(r, 7 * d, 5 * d);
  const board = (size, draw) => { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };

  // Sky, stars and hills
  const skyMat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: C('#fff') }, b: { value: C('#fff') }, c: { value: C('#fff') } },
    vertexShader: 'varying float h;void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying float h;uniform vec3 a,b,c;void main(){vec3 k=mix(c,b,smoothstep(-.02,.22,h));k=mix(k,a,smoothstep(.18,.8,h));gl_FragColor=vec4(k,1.);\n#include <colorspace_fragment>\n}' });
  scene.add(new T.Mesh(new T.SphereGeometry(220, 24, 16), skyMat));
  scene.fog = new T.Fog('#fff', 60, 210);
  const starGeo = new T.BufferGeometry(), sp = [];
  for (let i = 0; i < 260; i++) { const a = R(6.283), y = R(.25, 1), q = Math.sqrt(1 - y * y); sp.push(Math.cos(a) * q * 200, y * 200, Math.sin(a) * q * 200); }
  starGeo.setAttribute('position', new T.Float32BufferAttribute(sp, 3));
  const stars = new T.Points(starGeo, new T.PointsMaterial({ color: '#dfe7ff', size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: .8 })); scene.add(stars);
  const hills = []; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283 + R(.3), d = R(120, 160); hills.push([soft(1, 2), i % 2 ? '#8FA58B' : '#A3B49C', at(Math.cos(a) * d, -9, Math.sin(a) * d, 0, R(34, 60), R(14, 25), R(34, 60))]); }
  if (GARDEN) add(merge(hills), false, false);

  // Ground
  const SIZE = HALF * 2 + 34;
  const ground = new T.Mesh(new T.PlaneGeometry(SIZE, SIZE), new T.MeshLambertMaterial({ map: board(2048, (g, n) => {
    const k = n / SIZE; g.fillStyle = HALL ? '#C9A477' : SEA ? '#E8D6AE' : '#8FAE74'; g.fillRect(0, 0, n, n);
    if (HALL) { const w = k * .5, l = k * 3; for (let y = 0, j = 0; y < n; y += w, j++) for (let x = -(j % 3) * l / 3; x < n; x += l) { g.fillStyle = `hsl(${R(29, 34)} ${R(36, 46)}% ${R(60, 68)}%)`; g.fillRect(x, y, l - 1, w - 1); } return; }
    for (let i = 0; i < 2600; i++) { g.fillStyle = SEA ? (R() > .5 ? '#F5E8C822' : '#D3BB8A22') : R() > .5 ? '#9DBB8017' : '#7C9C6420'; g.beginPath(); g.ellipse(R(n), R(n), R(10, 70), R(6, 34), R(3), 0, 7); g.fill(); }
    g.translate(n / 2, n / 2); g.scale(k, k);
    g.strokeStyle = g.fillStyle = SEA ? '#CDA877' : '#E6DCC8'; g.lineCap = 'round'; g.lineWidth = 2.1;
    g.beginPath(); g.moveTo(0, HALF + 17); g.lineTo(0, 7.6); g.stroke();
    g.beginPath(); g.ellipse(CHUPPAH.x, CHUPPAH.z, 3.3, 3.1, 0, 0, 7); g.fill();
    g.beginPath(); g.roundRect(-HALF + .3, -15.2, HALF * 2 - .6, 23, 3); g.fill();
    if (SEA) { g.strokeStyle = '#A9834F66'; g.lineWidth = .04; for (let z = -15; z < 7.8; z += .32) { g.beginPath(); g.moveTo(-HALF + .5, z); g.lineTo(HALF - .5, z); g.stroke(); } return; }
    for (let i = 0; i < 5200; i++) { g.fillStyle = R() > .5 ? '#D3C5AA44' : '#FFF9EC55'; g.beginPath(); g.arc(R(-HALF + .6, HALF - .6), R(-15, 7.6), R(.03, .1), 0, 7); g.fill(); }
  }) }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const field = new T.Mesh(new T.CircleGeometry(215, 40), new T.MeshLambertMaterial({ color: HALL ? '#C9D0DE' : SEA ? '#E8D6AE' : '#8FAE74' })); field.rotation.x = -Math.PI / 2; field.position.y = -.06; scene.add(field);

  if (HALL) { // walls and ceiling are drawn from the inside only, so the room can be seen from outside
    const w = HALF * 2 + 2.8, z0 = -20.6, z1 = 18.6, d = z1 - z0, zc = (z0 + z1) / 2, hh = 6.4, inner = new T.MeshLambertMaterial({ vertexColors: true }), q = [], wall = (len, x, z, ry) => { const m = at(x, 0, z, ry), n = Math.round(len / 3.2);
      q.push([new T.PlaneGeometry(len, hh), '#EFE9DD', m.clone().multiply(at(0, hh / 2, 0))], [new T.PlaneGeometry(len, 1), '#95A7CC', m.clone().multiply(at(0, .5, .02))]);
      for (let i = 0; i < n; i++) q.push([new T.PlaneGeometry(1.5, 3.6), '#F9F5EC', m.clone().multiply(at((i + .5) * len / n - len / 2, 3.2, .02))]); };
    wall(w, 0, z0, 0); wall(w, 0, z1, Math.PI); wall(d, -w / 2, zc, Math.PI / 2); wall(d, w / 2, zc, -Math.PI / 2);
    q.push([new T.PlaneGeometry(w, d).rotateX(Math.PI / 2), '#F6F1E6', at(0, hh, zc)]);
    const m = new T.Mesh(merge(q), inner); scene.add(m); ground.scale.set(w / SIZE, d / SIZE, 1); ground.position.z = zc;
  }
  if (SEA) { const m = new T.Mesh(new T.PlaneGeometry(430, 190), new T.MeshLambertMaterial({ color: '#5FA3BF' })); m.rotation.x = -Math.PI / 2; m.position.set(0, .02, -28 - 95); scene.add(m); const f = new T.Mesh(new T.PlaneGeometry(430, 1.1), new T.MeshLambertMaterial({ color: '#F3FAFB' })); f.rotation.x = -Math.PI / 2; f.position.set(0, .04, -28); scene.add(f); }

  // Round dance floor, planks laid in rings
  const dance = new T.Mesh(new T.CircleGeometry(FLOOR.r, 64), new T.MeshLambertMaterial({ map: board(1024, (g, n) => {
    const r = n / 2; g.translate(r, r);
    for (let ring = 7; ring >= 0; ring--) { const ro = r * (ring + 1) / 8, m = 10 + ring * 7;
      for (let i = 0; i < m; i++) { const a = i / m * 6.2832, l = R(66, 78); g.fillStyle = ring === 6 ? (i % 2 ? '#95A7CC' : '#F4F6FB') : `hsl(${R(29, 35)} ${R(40, 50)}% ${l}%)`; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, ro, a, a + 6.2832 / m + .004); g.fill(); g.strokeStyle = '#8a673f38'; g.lineWidth = 2; g.stroke(); } }
    g.fillStyle = '#4F6BA5'; g.beginPath(); g.arc(0, 0, r / 8, 0, 7); g.fill();
  }) }));
  dance.rotation.x = -Math.PI / 2; dance.position.set(FLOOR.x, .05, FLOOR.z); dance.receiveShadow = true; scene.add(dance);
  add(merge([[cyl(FLOOR.r + .12, FLOOR.r + .12, .04, 64), '#B98F5E', at(FLOOR.x, .02, FLOOR.z)]]), false);

  // Stage with three arches and a small band
  const st = [], put = (p, out) => { const m = at(p.x, 0, p.z, p.turn * Math.PI / 2); for (const o of out) st.push([o[0], o[1], m.clone().multiply(o[2])]); }, sg = [], S = (g, c, x, y, z, ry, ...k) => sg.push([g, c, at(x, y, z, ry, ...k)]);
  S(box(STAGE.w, .5, STAGE.d), '#F3EEE4', 0, .25, 0); S(box(STAGE.w - .1, .03, STAGE.d - .1), '#C79E6D', 0, .515, 0); S(box(2.2, .25, .5), '#E3DACA', 0, .125, STAGE.d / 2 + .25);
  const arch = (w, h) => { const q = new T.Shape(); q.moveTo(-w / 2, 0); q.lineTo(-w / 2, h - w / 2); q.absarc(0, h - w / 2, w / 2, Math.PI, 0, true); q.lineTo(w / 2, 0); return new T.ExtrudeGeometry(q, { depth: .14, bevelEnabled: false, curveSegments: 20 }); };
  S(arch(2.7, 3.7), '#95A7CC', -2.5, .5, -1.75); S(arch(2.7, 3.7), '#95A7CC', 2.5, .5, -1.75); S(arch(3.1, 4.6), '#4F6BA5', 0, .5, -1.55);
  S(box(1.5, .1, .42), '#26304a', -2.5, 1.42, .1, .25); S(box(1.36, .03, .2), '#fff', -2.45, 1.485, .2, .25); S(box(.07, .9, .3), '#26304a', -3, .97, .2, .25); S(box(.07, .9, .3), '#26304a', -2, .97, 0, .25);
  S(cyl(.36, .36, .4, 20).rotateX(Math.PI / 2), '#F4F6FB', 0, .9, -.5); S(cyl(.37, .37, .06, 20).rotateX(Math.PI / 2), '#C9302A', 0, .9, -.28);
  S(cyl(.2, .2, .22, 16), '#C9302A', -.4, 1.35, -.6); S(cyl(.2, .2, .22, 16), '#C9302A', .4, 1.35, -.6); S(cyl(.28, .28, .35, 16), '#C9302A', .8, .9, -.4);
  for (const x of [-.85, .95]) { S(cyl(.015, .015, 1.1, 5), '#777', x, 1.05, -.75); S(cyl(.3, .3, .02, 18), '#DDB65A', x, 1.62, -.75); }
  S(cyl(.02, .02, 1.5, 6), '#26304a', 0, 1.25, 1.1); S(soft(.055), '#26304a', 0, 2.02, 1.1); S(cyl(.02, .02, 1.5, 6), '#26304a', 2.3, 1.25, .8); S(soft(.055), '#26304a', 2.3, 2.02, .8);
  for (const x of [-4.2, 4.2]) { S(box(.62, 1.5, .55), '#26304a', x, 1.27, 1.2); S(cyl(.21, .21, .03, 18).rotateX(Math.PI / 2), '#4b587a', x, 1.05, 1.49); S(cyl(.12, .12, .03, 14).rotateX(Math.PI / 2), '#4b587a', x, 1.6, 1.49); }

  const bloom = ['#fff', '#FBE9E4', '#F0B7AE', '#EF6F66', '#F7F3EA', '#C9302A'], leaf = ['#6F8C5B', '#8AA274'];
  const flowers = (out, x, y, z, w, h, n, r) => { for (let i = 0; i < n; i++) out.push([ball(1, 1), i % 4 === 0 ? leaf[i % 2] : bloom[R(6) | 0], at(x + R(-w, w), y + R(-h, h), z + R(-w, w), R(3), r * R(.7, 1.3))]); };
  for (const x of [-4.5, -3.3, 3.3, 4.5]) flowers(sg, x, .55, 1.85, .45, .1, 12, .15); put(STAGE, sg);

  // Chuppah
  const ch = CHUPPAH, h = 2.75;
  for (const x of [-1.45, 1.45]) for (const z of [-1.3, 1.3]) { st.push([cyl(.05, .06, h, 8), '#B08D66', at(ch.x + x, h / 2, ch.z + z)]); flowers(st, ch.x + x, h - .1, ch.z + z, .26, .28, 18, .13); flowers(st, ch.x + x, .15, ch.z + z, .28, .1, 9, .13); }
  const cloth = new T.PlaneGeometry(3.1, 2.8, 14, 14).rotateX(-Math.PI / 2), cp = cloth.attributes.position;
  for (let i = 0; i < cp.count; i++) { const u = cp.getX(i) / 1.55, v = cp.getZ(i) / 1.4; cp.setY(i, -.38 * (1 - u * u) * (1 - v * v) + (Math.max(Math.abs(u), Math.abs(v)) > .99 ? -.22 : 0)); }
  cloth.computeVertexNormals(); st.push([cloth, '#FFFFFF', at(ch.x, h + .04, ch.z)]);
  if (GARDEN && Math.abs(ch.x) < .5) for (let i = 0; i < 7; i++) for (const x of [-1.35, 1.35]) flowers(st, x, .1, 8.2 + i * .42, .08, .04, 2, .08);

  // Bar and lounge
  const bx = 0, bz = -.7, bo = [], lo = []; bo.push([box(4.2, 1.05, .8), '#4F6BA5', at(bx, .525, bz, .25)], [box(4.5, .08, 1), '#F6F1E6', at(bx, 1.09, bz, .25)], [box(4, 1.7, .3), '#F3EEE4', at(bx + .4, .85, bz + 1.6, .25)]);
  for (let i = 0; i < 9; i++) bo.push([cyl(.05, .06, .34, 8), ['#6F8C5B', '#C98F4A', '#95A7CC'][i % 3], at(bx + .4 + (i - 4) * .38, 1.87, bz + 1.6 - (i - 4) * .097)]);
  const sofa = (x, z, r) => { const q = at(x, 0, z, r); for (const [g, c, a, b, d] of [[box(2, .42, .8), '#F6F1E6', 0, .3, 0], [box(2, .5, .2), '#EAE2D2', 0, .62, -.38], [box(.2, .34, .8), '#EAE2D2', -1, .58, 0], [box(.2, .34, .8), '#EAE2D2', 1, .58, 0], [soft(.2), '#95A7CC', -.6, .66, -.16], [soft(.2), '#EF6F66', .6, .66, -.16]]) lo.push([g, c, q.clone().multiply(at(a, b, d))]); };
  sofa(0, 1.3, Math.PI); sofa(-2.1, -.9, Math.PI / 2); sofa(2.1, -.9, -Math.PI / 2); lo.push([cyl(.55, .5, .4, 24), '#B98F5E', at(0, .2, -.8)]); flowers(lo, 0, .5, -.8, .12, .06, 7, .09); put(BAR, bo); put(LOUNGE, lo);

  // Hedge around the garden
  const hedge = (x, z, w, d) => st.push([box(w, 1.15, d), '#5F7F50', at(x, .57, z)], [box(w - .12, .1, d - .12), '#75965F', at(x, 1.19, z)]);
  const X = HALF + 1.4; if (GARDEN) { hedge(-X, -1, .9, 39); hedge(X, -1, .9, 39); hedge(0, -20.6, X * 2, .9); hedge(-(X + 2.2) / 2, 18.6, X - 2.2, .9); hedge((X + 2.2) / 2, 18.6, X - 2.2, .9); }
  add(merge(st));

  // Olive trees and cypresses
  const ol = [[cyl(.12, .24, 1.7, 7), '#8A7560', at(0, .85, 0)]]; for (const [x, y, z, r] of [[0, 2.7, 0, 1.15], [.85, 2.3, .2, .8], [-.8, 2.35, -.2, .85], [.1, 2.3, .85, .75], [-.1, 2.4, -.85, .8], [.3, 3.4, .1, .7]]) ol.push([ball(r, 1), r > 1 ? '#8FA582' : r > .78 ? '#7F9874' : '#A0B391', at(x, y, z, r * 9)]);
  const cy = [[cyl(.12, .14, .6, 6), '#7a6550', at(0, .3, 0)], [lathe([[0, .45], [.52, .6], [.74, 1.8], [.62, 3.6], [.32, 5.4], [0, 6.4]], 9), '#55744C']];
  const oT = [], cT = []; let guard = 0;
  while (oT.length < (BIG ? 34 : 24) && guard++ < 900) { const x = R(-X - 13, X + 13), z = R(-33, 31); if (Math.abs(x) > X + 2 || z < -23 || (z > 21 && Math.abs(x) > 3.5)) oT.push(at(x, 0, z, R(6), R(.95, 1.5))); }
  for (let x = -X + 1; x <= X; x += 3) cT.push(at(x + R(.6), 0, -22.4 + R(.5), R(6), R(.85, 1.25)));
  for (let z = -16; z < 18; z += 6.6) for (const k of [-1, 1]) cT.push(at(k * (X + 1.7), 0, z + R(1), R(6), R(.8, 1.1)));
  if (GARDEN) { many(merge(ol), oT); many(merge(cy), cT); }
  if (SEA) { // palms along both sides
    const pm = [[cyl(.11, .2, 4.6, 7), '#A08560', at(0, 2.3, 0)]], fr = new T.PlaneGeometry(.62, 2.5, 2, 6), fp = fr.attributes.position; for (let i = 0; i < fp.count; i++) { const u = (fp.getY(i) + 1.25) / 2.5; fp.setXYZ(i, fp.getX(i) * Math.sin(Math.PI * (.12 + u * .88)), .55 * Math.sin(u * 2.6) - u * u * 1.1 - Math.abs(fp.getX(i)) * .5, u * 2.5); } fr.computeVertexNormals();
    for (let i = 0; i < 11; i++) pm.push([fr, i % 2 ? '#6F9460' : '#88A86F', at(0, 4.55, 0, i / 11 * 6.2832, 1, i % 2 ? 1 : .6, 1)]);
    const pT = []; for (let z = -20; z < 22; z += 5.2) for (const k of [-1, 1]) pT.push(at(k * (X + 1.6 + R(1.4)), 0, z + R(1.4), R(6), R(.95, 1.35))); many(merge(pm), pT);
  }

  let mode = 'room', focus = null;

  // Tables, dressed
  const drape = (top, low, seg) => { const g = lathe([[low, .02], [top + .02, .5], [top, .74], [top - .03, .76], [0, .76]], seg), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < .6) { const a = Math.atan2(p.getZ(i), p.getX(i)), f = 1 + (.76 - y) * .09 * Math.sin(a * 16); p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); } } g.computeVertexNormals(); return g; };
  function setting(out, x, z, a) { out.push([cyl(.15, .15, .012, 18), '#95A7CC', at(x, .768, z)], [cyl(.125, .125, .014, 18), '#fff', at(x, .772, z)], [cyl(.035, .02, .15, 8), '#DDE8F2', at(x + Math.cos(a) * .2, .84, z - Math.sin(a) * .2)]); }
  const centre = (out, x) => { out.push([cyl(.1, .13, .1, 12), '#4F6BA5', at(x, .81, 0)]); flowers(out, x, .93, 0, .15, .06, 20, .072); for (const [a, b] of [[.34, .1], [-.3, .2], [0, -.36]]) out.push([cyl(.028, .028, .13, 8), '#FFF6E2', at(x + a, .825, b)]); };
  const rt = [[drape(.98, 1.02, 64), CLOTH]]; for (let i = 0; i < PER; i++) { const a = i / PER * 6.2832 - Math.PI / 2; setting(rt, Math.cos(a) * .76, Math.sin(a) * .76, Math.atan2(-Math.cos(a), -Math.sin(a))); } centre(rt, 0);
  const lt = [[box(4.5, .06, 1.12), '#B98F5E', at(0, .73, 0)], [box(4.5, .012, .4), CLOTH, at(0, .766, 0)]]; for (const x of [-1.9, 1.9]) for (const z of [-.42, .42]) lt.push([box(.1, .7, .1), '#A57C4E', at(x, .35, z)]);
  for (let i = -2; i < 3; i++) { setting(lt, i * .86, -.38, 0); setting(lt, i * .86, .38, Math.PI); } setting(lt, 2.03, 0, -Math.PI / 2); setting(lt, -2.03, 0, Math.PI / 2); for (const x of [-1.25, 0, 1.25]) centre(lt, x);
  const T1 = TABLES.filter(t => t.kind === 'round'), T2 = TABLES.filter(t => t.kind === 'long');
  if (T1.length) many(merge(rt), T1.map(t => at(t.x, 0, t.z))); if (T2.length) many(merge(lt), T2.map(t => at(t.x, 0, t.z, t.turn * Math.PI / 2)));

  // Chairs and people
  const wood = '#C39A6A', cg = [[box(.42, .04, .4), '#F6F1E6', at(0, .45, 0)]];
  for (const x of [-.18, .18]) { cg.push([box(.035, .9, .035), wood, at(x, .45, -.19)], [box(.035, .44, .035), wood, at(x, .22, .17)]); } for (const y of [.6, .74, .88]) cg.push([box(.36, .045, .025), wood, at(0, y, -.19)]);
  const SEATS = TABLES.flatMap((t, ti) => t.seats.map((q, si) => ({ ...q, ti, si })));
  many(merge(cg), SEATS.map(q => at(q.x, 0, q.z, q.a)));
  const show = makePeople({ T, merge, at, scene, max: SEATS.length });
  let filled = [], away = -1;
  function people(seats) { // full detail around the table in view, light figures everywhere else
    if (seats) filled = seats; const o = away >= 0 ? SEATS[away] : focus === null ? null : TABLES[focus], reach = away >= 0 ? 5 : 4;
    show(SEATS.flatMap((q, i) => { const id = filled[q.ti]?.[q.si] ?? null; return id === null || i === away ? [] : [{ guest: GUESTS[id], x: q.x, z: q.z, a: q.a, near: !!o && Math.hypot(q.x - o.x, q.z - o.z) < reach }]; }));
    shade();
  }

  // String lights, candles and their glow
  const zs = [-14.6, -8.8, -3, 2.8, 8.2], wire = [], bulbs = [], posts = [], PX = HALF - .1;
  for (const z of zs) for (const x of [-PX, PX]) posts.push([cyl(.05, .07, 5, 7), '#8A7560', at(x, 2.5, z)]);
  const hang = (x1, z1, x2, z2) => { const n = Math.round(Math.hypot(x2 - x1, z2 - z1) / .95); let o; for (let i = 0; i <= n; i++) { const u = i / n, p = [x1 + (x2 - x1) * u, 4.95 - 1.15 * 4 * u * (1 - u), z1 + (z2 - z1) * u]; if (o) wire.push(...o, ...p); if (i && i < n) bulbs.push([p[0], p[1] - .09, p[2]]); o = p; } };
  zs.forEach((z, i) => { hang(-PX, z, PX, z); if (zs[i + 1]) i % 2 ? hang(PX, z, -PX, zs[i + 1]) : hang(-PX, z, PX, zs[i + 1]); });
  if (!HALL) add(merge(posts)); const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.Float32BufferAttribute(wire, 3)); const wires = new T.LineSegments(wg, new T.LineBasicMaterial({ color: '#5b5a60' })); scene.add(wires);
  const bulbMat = new T.MeshBasicMaterial({ color: '#FFF3D6' }); const bulbMesh = many(ball(.06, 1), bulbs.map(b => at(...b)), false, false, bulbMat);
  const halo = board(64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#ffe2a8'); r.addColorStop(.25, '#ffc96a88'); r.addColorStop(1, '#ffb84a00'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const glow = (pts, size, op) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts.flat(), 3)); const p = new T.Points(g, new T.PointsMaterial({ map: halo, size, transparent: true, opacity: op, depthWrite: false, blending: T.AdditiveBlending, fog: false })); p.frustumCulled = false; scene.add(p); return p; };
  const candles = TABLES.flatMap(t => (t.kind === 'round' ? [0] : [-1.25, 0, 1.25]).flatMap(o => [[.34, .1], [-.3, .2], [0, -.36]].map(([a, b]) => t.turn % 2 ? [t.x + b, .92, t.z - o - a] : [t.x + o + a, .92, t.z + b])));
  const pool = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), poolMat = new T.MeshBasicMaterial({ map: halo, transparent: true, opacity: .34, depthWrite: false, blending: T.AdditiveBlending });
  const bulbGlow = glow(bulbs, .75, .85), night = [stars, bulbGlow, glow(candles, .3, .9), many(pool, [...TABLES.map(t => at(t.x, .03, t.z, t.turn * Math.PI / 2, t.kind === 'round' ? 6 : 9, 1, 6)), at(FLOOR.x, .07, FLOOR.z, 0, 12, 1, 12), at(CHUPPAH.x, .03, CHUPPAH.z, 0, 8, 1, 8), at(STAGE.x, .54, STAGE.z, 0, 9, 1, 5)], false, false, poolMat)];

  // Light
  const hemi = new T.HemisphereLight('#fff', '#fff', 1), sun = new T.DirectionalLight('#fff', 1); scene.add(hemi, sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .05; sun.shadow.radius = 3;
  Object.assign(sun.shadow.camera, { left: -HALF - 8, right: HALF + 8, top: 27, bottom: -27, near: 1, far: 120 });
  const lamps = [[FLOOR.x, 4.6, FLOOR.z], [-HALF * .62, 4.4, -2], [HALF * .62, 4.4, -2], [CHUPPAH.x, 4, CHUPPAH.z - 2.4], [STAGE.x, 4.5, STAGE.z + 2.6]].map(p => { const l = new T.PointLight('#FFC981', 0, 26, 1.1); l.position.set(...p); scene.add(l); return l; });
  let evening = false;
  function setEvening(e) {
    evening = e;
    const [a, b, c] = e ? ['#101B3C', '#3C4C82', '#D79A8C'] : ['#6F9BD6', '#BFD6EF', '#FBF3E4'];
    skyMat.uniforms.a.value.set(a); skyMat.uniforms.b.value.set(b); skyMat.uniforms.c.value.set(c);
    scene.fog.color.set(e ? '#4A5078' : '#DCE6EE'); hemi.color.set(e ? '#8FA3DC' : '#EAF2FF'); hemi.groundColor.set(HALL ? (e ? '#7A6660' : '#F4ECDD') : e ? '#4d4252' : '#C9BE9C'); hemi.intensity = e ? .85 : 1.75;
    sun.color.set(e ? '#A9B9EE' : '#FFEFD2'); sun.intensity = e ? .55 : 2.5; sun.position.set(e ? 18 : -24, 38, e ? 14 : 20);
    lamps.forEach((l, i) => l.intensity = e ? (i === 4 ? 9 : 16) : 0); night.forEach(o => o.visible = e); overhead(); bulbMat.color.set(e ? '#FFE9B8' : '#FFF9EC');
    shade();
  }
  function overhead() { const on = mode === 'seat' || focus === null; wires.visible = bulbMesh.visible = on; bulbGlow.visible = on && evening; } // out of the way when looking down at one table
  function shade() { renderer.shadowMap.needsUpdate = true; wake(); }

  // Cameras: orbit around the garden, or sit in a chair. Any change glides from the last pose.
  let W = 1, H = 1;
  const orb = { x: 0, y: .5, z: -3, r: 40, th: .42, ph: .95 }, goal = { ...orb }, sit = { x: 0, y: 1.2, z: 0, yaw: 0, pitch: 0 }, look = { yaw: 0, pitch: 0 };
  const from = { p: new T.Vector3(), q: new T.Quaternion(), f: 50 }, pos = new T.Vector3(), quat = new T.Quaternion(), eul = new T.Euler(0, 0, 0, 'YXZ'), tmp = M(), up = new T.Vector3(0, 1, 0), aim = new T.Vector3();
  let glide = 1, glideMs = 1200, fov = 50;
  const vfov = (hd, min, max) => Math.min(max, Math.max(min, 2 * Math.atan(Math.tan(hd * Math.PI / 360) / cam.aspect) * 180 / Math.PI));
  const start = ms => { from.p.copy(cam.position); from.q.copy(cam.quaternion); from.f = cam.fov; glide = calm ? 1 : 0; glideMs = ms; wake(); };
  const home = () => { const t = Math.tan(vfov(40, 42, 58) * Math.PI / 360) * cam.aspect; return { x: 0, y: .5, z: -3.5, r: Math.min(78, Math.max(29, (HALF + 2.5) / t)), th: .3, ph: .9 }; };
  function pose() {
    if (mode === 'seat') { pos.set(sit.x, sit.y, sit.z); eul.set(sit.pitch, sit.yaw, 0); quat.setFromEuler(eul); fov = vfov(62, 58, 84); }
    else { const q = Math.sin(orb.ph) * orb.r; aim.set(orb.x, orb.y, orb.z); pos.set(orb.x + Math.sin(orb.th) * q, orb.y + Math.cos(orb.ph) * orb.r, orb.z + Math.cos(orb.th) * q); quat.setFromRotationMatrix(tmp.lookAt(pos, aim, up)); fov = vfov(40, 42, 58); }
  }
  let raf = 0, last = 0, slow = 0, frames = 0, fpsAt = 0, active = false;
  function wake() { if (!raf && active) { last = 0; raf = requestAnimationFrame(tick); } }
  function tick(now) {
    raf = 0; if (!active) return;
    const dt = last ? Math.min(60, now - last) : 16; if (last) { if (now - last > 25 && now - last < 200) slow++; else slow = Math.max(0, slow - .5); frames++; }
    if (slow > 14 && ratio > 1) { ratio = Math.max(1, ratio - .35); renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); slow = 0; } // weaker phones get fewer pixels, not fewer frames
    if (now - fpsAt > 500) { if (fpsAt && last) hooks.fps(Math.round(frames * 1000 / (now - fpsAt)), ratio); fpsAt = now; frames = 0; }
    last = now;
    const k = 1 - Math.exp(-dt / 90); let moving = 0;
    for (const n in goal) { const d = goal[n] - orb[n]; orb[n] += d * k; moving += Math.abs(d); }
    for (const n in look) { const d = look[n] - sit[n]; sit[n] += d * k; moving += Math.abs(d); }
    pose();
    if (glide < 1) { glide = Math.min(1, glide + dt / glideMs); const e = glide < .5 ? 4 * glide ** 3 : 1 - (-2 * glide + 2) ** 3 / 2; cam.position.lerpVectors(from.p, pos, e); cam.quaternion.slerpQuaternions(from.q, quat, e); cam.fov = from.f + (fov - from.f) * e; }
    else { cam.position.copy(pos); cam.quaternion.copy(quat); cam.fov = fov; }
    cam.updateProjectionMatrix(); cam.updateMatrixWorld(); renderer.render(scene, cam); hooks.frame(glide >= 1);
    if (glide < 1 || moving > .002) raf = requestAnimationFrame(tick);
  }
  const ro = new ResizeObserver(() => { const w = canvas.clientWidth, h2 = canvas.clientHeight; if (!w || !h2) return; W = w; H = h2; cam.aspect = W / H; renderer.setSize(W, H, false); if (raf) cancelAnimationFrame(raf), raf = 0; if (active) { last = 0; tick(performance.now()); } }); ro.observe(canvas);
  canvas.addEventListener('webglcontextrestored', shade);

  // Touch and mouse
  const fingers = new Map(); let travel = 0, pinch = 0, mid = null;
  const clampGoal = () => { goal.r = Math.min(BIG ? 95 : 74, Math.max(3.2, goal.r)); goal.ph = Math.min(1.46, Math.max(.08, goal.ph)); goal.x = Math.min(HALF, Math.max(-HALF, goal.x)); goal.z = Math.min(16, Math.max(-18, goal.z)); };
  const drop = () => { if (glide < 1) { glide = 1; } };
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 1) travel = 0; pinch = 0; });
  canvas.addEventListener('pointermove', e => {
    const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f[0], dy = e.clientY - f[1]; f[0] = e.clientX; f[1] = e.clientY; travel += Math.abs(dx) + Math.abs(dy); if (travel < 7) return;
    if (mode === 'seat') { look.yaw += dx * .0045; look.pitch = Math.min(1.1, Math.max(-1, look.pitch + dy * .0045)); }
    else if (fingers.size > 1) {
      const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (pinch) { goal.r *= pinch / d; const u = goal.r * .0014, x = (m[0] - mid[0]) * u, z = (m[1] - mid[1]) * u, c = Math.cos(goal.th), n = Math.sin(goal.th); goal.x -= x * c + z * n; goal.z -= z * c - x * n; } pinch = d; mid = m;
    } else { goal.th -= dx * .006; goal.ph -= dy * .005; }
    clampGoal(); drop(); wake();
  });
  const lift = e => { if (!fingers.delete(e.pointerId)) return; pinch = 0; if (e.type === 'pointerup' && travel < 7 && !fingers.size && mode === 'room') { const b = canvas.getBoundingClientRect(); hooks.tap(tableAt(e.clientX - b.left, e.clientY - b.top)); } };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('wheel', e => { e.preventDefault(); if (mode === 'seat') return; goal.r *= Math.exp(e.deltaY * .001); clampGoal(); drop(); wake(); }, { passive: false });
  const ray = new T.Raycaster(), plane = new T.Plane(up, -.75), hit = new T.Vector3();
  function tableAt(x, y) { ray.setFromCamera({ x: x / W * 2 - 1, y: 1 - y / H * 2 }, cam); if (!ray.ray.intersectPlane(plane, hit)) return null; let best = null, bd = 2.3; TABLES.forEach((t, i) => { const d = off(t, hit.x, hit.z); if (d < bd) bd = d, best = i; }); return best; }
  const v = new T.Vector3();
  const face = (x, y, z) => { const dx = x - sit.x, dz = z - sit.z, d = Math.hypot(dx, dz); let yaw = Math.atan2(-dx, -dz); while (yaw - look.yaw > Math.PI) yaw -= 2 * Math.PI; while (yaw - look.yaw < -Math.PI) yaw += 2 * Math.PI; look.yaw = yaw; look.pitch = Math.atan2(y - sit.y, d); };

  setEvening(false);
  return {
    people, setEvening,
    enter(fromPlan) { active = true; if (fromPlan) { const g = home(); cam.position.set(0, g.r * 1.15, -1.4); cam.up.set(0, 1, 0); cam.quaternion.setFromEuler(new T.Euler(-Math.PI / 2, 0, 0)); cam.fov = vfov(40, 42, 58); start(1900); } wake(); },
    leave() { active = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
    room(i) { const was = mode; mode = 'room'; const o = focus, sat = away >= 0; focus = i; away = -1; if (sat || o !== i) people(); overhead(); if (was !== 'room' || o !== i) start(1100); if (i === null) Object.assign(goal, home()); else { const t = TABLES[i], q = Math.tan(vfov(40, 42, 58) * Math.PI / 360); Object.assign(goal, { x: t.x, y: .7, z: t.z, r: Math.max((t.kind === 'long' ? 3.7 : 2.35) / (q * cam.aspect), 2.9 / q), ph: .92, th: 0 }); } Object.assign(orb, goal); wake(); },
    seat(ti, si) { const i = SEATS.findIndex(q => q.ti === ti && q.si === si), q = SEATS[i], t = TABLES[ti]; mode = 'seat'; overhead(); away = i; people(); start(1500); sit.x = q.x; sit.z = q.z; sit.y = 1.24; look.yaw = 0; if (t.kind === 'round') face(t.x, .98, t.z); else face(q.x + Math.sin(q.a) * 1.5, .98, q.z + Math.cos(q.a) * 1.5); Object.assign(sit, look); wake(); },
    look(w) { drop(); w === 'stage' ? face(STAGE.x, 1.7, STAGE.z) : w === 'chuppah' ? face(CHUPPAH.x, 1.6, CHUPPAH.z) : w === 'floor' ? face(FLOOR.x, .7, FLOOR.z) : face(TABLES[w].x, .98, TABLES[w].z); wake(); },
    project(x, y, z) { v.set(x, y, z).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H, v.z < 1]; },
    end() { active = false; if (raf) cancelAnimationFrame(raf); raf = 0; ro.disconnect(); renderer.dispose(); renderer.forceContextLoss(); },
    info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, ratio }),
  };
}
