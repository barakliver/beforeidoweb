// Sample layout and made-up guests. Metres; x to the right, z towards the chuppah.
const BIG = location.hash === '#big'; // load test: 600 seats
const GROUPS = [['משפחת הכלה', '#4F6BA5'], ['משפחת החתן', '#EF453D'], ['חברים', '#7F9A62'], ['עבודה', '#D9A441']];
const HALF = BIG ? 28.5 : 15;            // half width of the garden
const FLOOR = { x: 0, z: -8, r: 4.6 }, STAGE = { x: 0, z: -17.2, w: 9.6, d: 4 }, CHUPPAH = { x: 0, z: 13.4 };
const TABLES = [];
{
  const cols = BIG ? [7.9, 12.3, 16.8, 21.2, 25.6] : [7.9, 12.3];
  const round = (x, z) => TABLES.push({ x, z, kind: 'round', name: 'שולחן ' + (TABLES.length + 1), short: '' + (TABLES.length + 1) });
  for (const z of [-12.6, -8.2, -3.8, .6]) for (const x of [...cols].reverse()) round(x, z), round(-x, z);
  round(3, 5.2); round(-3, 5.2);
  if (BIG) for (const x of cols.slice(1)) round(x, 5), round(-x, 5);
  ['א׳', 'ב׳'].forEach((s, i) => TABLES.push({ x: i ? -3.1 : 3.1, z: .2, kind: 'long', name: 'אבירים ' + s, short: s }));
  for (const t of TABLES) {
    t.seats = [];
    if (t.kind === 'round') for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2 - Math.PI / 2;
      t.seats.push({ x: t.x + Math.cos(a) * 1.44, z: t.z + Math.sin(a) * 1.44, a: Math.atan2(-Math.cos(a), -Math.sin(a)) });
    } else {
      for (let i = 0; i < 5; i++) t.seats.push({ x: t.x + (i - 2) * .86, z: t.z - .98, a: 0 });
      t.seats.push({ x: t.x + 2.62, z: t.z, a: -Math.PI / 2 });
      for (let i = 4; i >= 0; i--) t.seats.push({ x: t.x + (i - 2) * .86, z: t.z + .98, a: Math.PI });
      t.seats.push({ x: t.x - 2.62, z: t.z, a: Math.PI / 2 });
    }
  }
}
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = a => a[rnd() * a.length | 0];
const GUESTS = [], PARTIES = [];
{
  const F = 'נועה תמר יעל מאיה שירה דנה רוני הילה אורית מיכל ליאור איתי יונתן עומר גיא אורי דניאל אלון נדב רועי טל שחר עדי אסף גל יובל רותם אביב נטע אמיר ורד צביקה רחל משה אסתר יוסי חנה דוד מרים שמואל'.split(' ');
  const W = new Set('נועה תמר יעל מאיה שירה דנה רוני הילה אורית מיכל שחר רותם נטע ורד רחל אסתר חנה מרים'.split(' ')); // which sample figure to draw
  const L = 'אלמוג ברקאי גלעד דרור הראל זמיר חרמון טביב ירדן כרמון לביא מעיין נבון סהר עוז פלג צור קורן רביב שקד תבור אשל בזלת גורן דקל'.split(' ');
  const total = TABLES.length * 12 - 8;
  const quota = [.3, .3, .26, .14];
  quota.forEach((q, group) => {
    let left = Math.round(total * q);
    while (left > 0) {
      const n = Math.min(left, group < 2 ? pick([2, 3, 4, 4, 5]) : pick([1, 2, 2]));
      const last = pick(L), ids = [], names = [];
      while (names.length < n) { const f = pick(F); if (!names.includes(f)) names.push(f); }
      for (const first of names) { ids.push(GUESTS.length); GUESTS.push({ id: GUESTS.length, first, last, fem: W.has(first), group, party: PARTIES.length }); }
      PARTIES.push({ ids, group, name: n > 2 ? 'משפחת ' + last : n === 2 ? names[0] + ' ו' + names[1] + ' ' + last : names[0] + ' ' + last });
      left -= n;
    }
  });
}
// Starting point: most of the garden is seated, some families are still waiting.
function sampleSeats() {
  const seats = TABLES.map(t => t.seats.map(() => null));
  const order = TABLES.map((_, i) => i).sort((a, b) => (TABLES[b].kind === 'long') - (TABLES[a].kind === 'long'));
  const byGroup = [2, 0, 1, 3]; let k = 0, n = 0;
  for (const g of byGroup) {
    for (const p of PARTIES) if (p.group === g) {
      if (++n % 8 === 0) continue;
      while (order[k] !== undefined && seats[order[k]].filter(s => s === null).length < p.ids.length) k++;
      if (order[k] === undefined) return seats;
      for (const id of p.ids) seats[order[k]][seats[order[k]].indexOf(null)] = id;
    }
    if (seats[order[k]]?.some(s => s !== null) && g !== 3) k++;
  }
  return seats;
}
