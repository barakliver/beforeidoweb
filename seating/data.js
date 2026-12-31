// Made-up wedding, in the shape the dashboard already keeps: one row per invitation, plus a table id on the row.
const BIG = false, SIDES = { bride: ['צד הכלה', '#4F6BA5'], groom: ['צד החתן', '#EF453D'], both: ['משותף', '#7F9A62'] };
// Everything that can be moved on the map. Half sizes hx/hz, or a radius r, keep things from landing on each other.
const FLOOR = { id: 'floor', name: 'הרחבה', x: 0, z: -8, r: 4.6 }, STAGE = { id: 'stage', name: 'הבמה', x: 0, z: -17.2, w: 9.6, d: 4, hx: 4.9, hz: 2.25, turns: 1 }, CHUPPAH = { id: 'chuppah', name: 'החופה', x: 0, z: 13.4, hx: 1.8, hz: 1.7 };
const BAR = { id: 'bar', name: 'הבר', x: -9.2, z: 13.3, hx: 2.6, hz: 1.5, turns: 1 }, LOUNGE = { id: 'lounge', name: 'פינת הישיבה', x: 9.2, z: 13.1, hx: 3, hz: 2.1, turns: 1 }, PROPS = [STAGE, FLOOR, CHUPPAH, BAR, LOUNGE];
for (const p of PROPS) p.home = [p.x, p.z];
const LOOKS = { // map colours; the 3D view reads the same key
  garden: { name: 'גן', ground: '#B9CDA3', edge: '#93AF7C', yard: '#F3ECDD', ink: '#1E2A44' },
  beach: { name: 'חוף', ground: '#EFE0BF', edge: '#7FB2C9', yard: '#DDBF93', ink: '#1E2A44' },
  hall: { name: 'אולם', ground: '#DDE2EC', edge: '#95A7CC', yard: '#EBDCC4', ink: '#1E2A44' } };
const CLOTHS = { white: ['לבן', '#FCFAF5'], blue: ['כחול', '#B4C3E2'], blush: ['ורוד', '#F2CFC8'], sage: ['ירוק', '#C3D1B2'] };
const half = p => p.r ? [p.r, p.r] : (p.turn || 0) % 2 ? [p.hz, p.hx] : [p.hx, p.hz];
const inside = (p, x, z) => { const [a, b] = half(p); return [Math.min(HALF + .6 - a, Math.max(a - HALF - .6, x)), Math.min(18 - b, Math.max(b - 20, z))]; };
function hits(p, x, z, q) {
  const [a, b] = half(p), [c, e] = half(q), dx = Math.abs(x - q.x), dz = Math.abs(z - q.z), t = .02;
  if (p.r && q.r) return Math.hypot(dx, dz) < p.r + q.r - t;
  if (!p.r && !q.r) return dx < a + c - t && dz < b + e - t;
  const [u, v, w] = p.r ? [c, e, p.r] : [a, b, q.r]; return Math.hypot(Math.max(0, dx - u), Math.max(0, dz - v)) < w - t;
}
function free2(p, x, z, others) { // the nearest clear spot, or null
  for (let q = 0; q < 26; q += .4) for (let i = 0, n = q ? 24 : 1; i < n; i++) { const c = inside(p, x + Math.cos(i / n * 6.2832) * q, z + Math.sin(i / n * 6.2832) * q); if (!others.some(o => hits(p, ...c, o))) return c; }
  return null;
}
let HALF = 15, TABLES = [], PER = 12;
const MAXR = 50, MAXL = 2;
function layout(cfg) { // {round, long, per, names, pos, turn, look, cloth} -> positions and chairs. Ids stay the same when tables are added.
  cfg.pos ??= {}; cfg.turn ??= {}; cfg.look ??= 'garden'; cfg.cloth ??= 'white';
  const k = cfg.round <= 18 ? 2 : cfg.round <= 28 ? 3 : cfg.round <= 40 ? 4 : 5, cols = [7.9, 12.3, 16.8, 21.2, 25.6].slice(0, k), spots = [];
  HALF = [15, 19.5, 24, 28.5][k - 2]; PER = cfg.per; TABLES = [];
  for (const z of [-12.6, -8.2, -3.8, .6]) for (const x of [...cols].reverse()) spots.push([x, z], [-x, z]);
  spots.push([3, 5.2], [-3, 5.2]); if (k > 2) for (const x of cols.slice(1)) spots.push([x, 5], [-x, 5]);
  for (let i = 0; i < cfg.round; i++) TABLES.push({ id: 'r' + (i + 1), x: spots[i][0], z: spots[i][1], kind: 'round', r: 1.75, base: 'שולחן ' + (i + 1), short: '' + (i + 1) });
  for (let i = 0; i < cfg.long; i++) { const s = ['א׳', 'ב׳'][i]; TABLES.push({ id: 'l' + (i + 1), x: i ? -3.1 : 3.1, z: .2, kind: 'long', hx: 2.95, hz: 1.35, turns: 1, base: 'אבירים ' + s, short: s }); }
  // moved things first, then the rest around them
  const all = [...PROPS, ...TABLES], done = []; for (const p of PROPS) [p.x, p.z] = p.home;
  for (const p of all) { p.home ??= [p.x, p.z]; p.turn = cfg.turn[p.id] || 0; }
  for (const p of [...all.filter(p => cfg.pos[p.id]), ...all.filter(p => !cfg.pos[p.id])]) { const c = inside(p, ...(cfg.pos[p.id] || p.home)); [p.x, p.z] = free2(p, ...c, done) || c; done.push(p); }
  for (const t of TABLES) {
    t.label = cfg.names[t.id] || ''; t.name = t.base + (t.label ? ', ' + t.label : ''); t.seats = [];
    if (t.kind === 'round') for (let i = 0; i < PER; i++) { const a = i / PER * Math.PI * 2 - Math.PI / 2; t.seats.push({ x: t.x + Math.cos(a) * 1.44, z: t.z + Math.sin(a) * 1.44, a: Math.atan2(-Math.cos(a), -Math.sin(a)) }); }
    else {
      for (let i = 0; i < 5; i++) t.seats.push({ x: t.x + (i - 2) * .86, z: t.z - .98, a: 0 });
      t.seats.push({ x: t.x + 2.62, z: t.z, a: -Math.PI / 2 });
      for (let i = 4; i >= 0; i--) t.seats.push({ x: t.x + (i - 2) * .86, z: t.z + .98, a: Math.PI });
      t.seats.push({ x: t.x - 2.62, z: t.z, a: Math.PI / 2 });
      for (let k = 0; k < t.turn; k++) for (const q of t.seats) { const x = q.x - t.x, z = q.z - t.z; q.x = t.x + z; q.z = t.z - x; q.a += Math.PI / 2; }
    }
  }
}
const off = (t, x, z) => { const l = t.kind === 'long', v = t.turn % 2, a = Math.abs(x - t.x), b = Math.abs(z - t.z); return Math.hypot(Math.max(0, a - (l && !v ? 1.6 : 0)), Math.max(0, b - (l && v ? 1.6 : 0))); }; // distance from a table
function sample() {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = a => a[rnd() * a.length | 0];
  const F = 'נועה תמר יעל מאיה שירה דנה רוני הילה אורית מיכל ליאור איתי יונתן עומר גיא אורי דניאל אלון נדב רועי טל שחר עדי אסף גל יובל רותם אביב נטע אמיר ורד צביקה רחל משה אסתר יוסי חנה דוד מרים שמואל'.split(' ');
  const L = 'אלמוג ברקאי גלעד דרור הראל זמיר חרמון טביב ירדן כרמון לביא מעיין נבון סהר עוז פלג צור קורן רביב שקד תבור אשל בזלת גורן דקל'.split(' ');
  const rows = [], used = new Set(); let left = 188;
  while (left > 0) {
    const side = pick(['bride', 'bride', 'groom', 'groom', 'both']), n = Math.min(left, side === 'both' ? pick([1, 2, 2]) : pick([2, 3, 4, 4, 5])), a = pick(F), b = pick(F), l = pick(L);
    const name = n > 2 ? 'משפחת ' + l : n === 2 && a !== b ? a + ' ו' + b + ' ' + l : a + ' ' + l; if (used.has(name)) continue; used.add(name);
    const r = rnd(); rows.push({ id: 'g' + rows.length, name, count: n, side, status: r < .72 ? 'yes' : r < .94 ? 'pending' : 'no', table: null }); left -= n;
  }
  const cfg = { round: 14, long: 2, per: 12, names: { l1: 'משפחה קרובה', r1: 'חברים מהצבא' } }; layout(cfg);
  const order = [...TABLES].sort((a, b) => (b.kind === 'long') - (a.kind === 'long')); let k = 0, room = 12, n = 0;
  for (const s of ['bride', 'groom', 'both']) for (const g of rows) if (g.side === s && g.status !== 'no') { if (++n % 6 === 0) continue; if (room < g.count) { k++; room = 12; } if (!order[k]) break; g.table = order[k].id; room -= g.count; }
  return { rows, cfg };
}
const WOMEN = new Set('נועה תמר יעל מאיה שירה דנה רוני הילה אורית מיכל שחר רותם נטע ורד רחל אסתר חנה מרים'.split(' '));
