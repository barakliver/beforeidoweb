{
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const plan = $('#plan'), panel = $('#panel'), labels = $('#labels'), ghost = $('#ghost'), KEY = 'seating-couple';
let world = $('#world'), rows, cfg, seats = [], history = [], view = 'plan', table = null, guest = null, held = null, filter = '', query = '', garden = null, evening = false, broken = false, setup = false, part = 'move', item = null, naming = false, gf = 'all', gq = '';
const GUESTS = window.GUESTS = [];
const load = s => { ({ rows, cfg } = s); };
try { const s = JSON.parse(localStorage.getItem(KEY)); load(s && Array.isArray(s.rows) && s.cfg ? s : sample()); } catch { load(sample()); }
rows.forEach((g, party) => { g.ids = []; for (let i = 0; i < g.count; i++) { g.ids.push(GUESTS.length); const f = g.name.split(' ')[0]; GUESTS.push({ id: GUESTS.length, party, fem: g.count === 1 ? WOMEN.has(f) : i % 2 === party % 2 }); } });
layout(cfg);

const snap = () => JSON.stringify({ rows: rows.map(({ ids, ...g }) => g), cfg });
const restore = s => { const o = JSON.parse(s); o.rows.forEach((g, i) => { g.ids = rows[i].ids; }); const g3 = c => JSON.stringify({ ...c, names: 0 }), re = g3(o.cfg) !== g3(cfg); load(o); layout(cfg); if (re) drop3d(); };
const row = id => rows[GUESTS[id].party], full = id => row(id).name;
// Chairs come from the rows: whoever has this table id sits here, in list order.
function fill() { seats = TABLES.map(t => { const r = t.seats.map(() => null); let k = 0; for (const g of rows) if (g.table === t.id && g.status !== 'no') for (const p of g.ids) if (k < r.length) r[k++] = p; return r; }); }
const where = id => { for (let t = 0; t < seats.length; t++) { const s = seats[t].indexOf(id); if (s >= 0) return [t, s]; } return null; };
const taken = t => seats[t].filter(s => s !== null).length, free = t => seats[t].length - taken(t);
const people = n => n === 1 ? 'אורח אחד' : n + ' אורחים', color = g => SIDES[row(g).side][1], tableOf = g => TABLES.findIndex(t => t.id === g.table);
const coming = () => rows.filter(g => g.status !== 'no'), sum = a => a.reduce((n, g) => n + g.count, 0);
let msgT; const say = t => { const m = $('#msg'); m.textContent = t; m.classList.add('on'); clearTimeout(msgT); msgT = setTimeout(() => m.classList.remove('on'), 2600); };

const keep = () => { history.push(snap()); if (history.length > 60) history.shift(); };
function changed() { try { localStorage.setItem(KEY, snap()); } catch {} fill(); garden?.people(seats); draw(); drawGuests(); }
function place(ids, t) {
  const g = row(ids[0]), room = free(t) + (g.table === TABLES[t].id ? g.count : 0), n = g.count;
  if (room < n) { say(room ? `ב${TABLES[t].base} נשארו ${room === 1 ? 'מקום אחד' : room + ' מקומות'}, וצריך ${n}` : `${TABLES[t].base} מלא`); return false; }
  keep(); g.table = TABLES[t].id; held = null; guest = null; changed(); say(`${g.name}: ${TABLES[t].base}`); return true;
}
function unseat(ids) { keep(); row(ids[0]).table = null; held = null; guest = null; changed(); say('חזרו לרשימת הממתינים'); }
function resize(d) { // tables were added or removed; whoever no longer fits goes back to the waiting list
  keep(); Object.assign(cfg, d); layout(cfg); let out = 0; const left = {}; TABLES.forEach(t => left[t.id] = t.seats.length);
  for (const g of rows) if (g.table) { if (g.status !== 'no' && left[g.table] >= g.count) left[g.table] -= g.count; else { g.table = null; if (g.status !== 'no') out += g.count; } }
  drop3d(); changed(); if (out) say(`${people(out)} ${out === 1 ? 'חזר' : 'חזרו'} לרשימת הממתינים`);
}
// ---- Moving things on the map ----
const ITEMS = () => [...PROPS, ...TABLES], thing = id => ITEMS().find(p => p.id === id), title = p => p.base || p.name;
function reshape(f, msg) { keep(); f(); layout(cfg); drop3d(); changed(); if (msg) say(msg); }
function move(id, x, z) {
  const p = thing(id), c = free2(p, ...inside(p, x, z), ITEMS().filter(o => o !== p)); if (!c) { say('אין שם מקום'); draw(); return; }
  reshape(() => { p.x = c[0]; p.z = c[1]; for (const o of ITEMS()) if (o === p || cfg.pos[o.id] || Math.hypot(o.x - o.home[0], o.z - o.home[1]) > .01) cfg.pos[o.id] = [+o.x.toFixed(2), +o.z.toFixed(2)]; });
  const n = thing(id); if (Math.hypot(n.x - x, n.z - z) > .7) say('היה שם צפוף, אז זה עבר למקום הפנוי הכי קרוב');
}
function turn(id) { const p = thing(id), n = { ...p, turn: (p.turn + 1) % 4 }, c = free2(n, ...inside(n, p.x, p.z), ITEMS().filter(o => o !== p)); if (!c) return say('אין מקום לסובב כאן'); reshape(() => { p.x = c[0]; p.z = c[1]; for (const o of ITEMS()) if (o === p || Math.hypot(o.x - o.home[0], o.z - o.home[1]) > .01) cfg.pos[o.id] = [+o.x.toFixed(2), +o.z.toFixed(2)]; cfg.turn[id] = n.turn; }); }
function drop3d() { if (!garden) return; garden.end(); garden = null; const c = world.cloneNode(); world.replaceWith(c); world = c; }

// ---- Plan from above ----
let trees; function plant() { trees = []; let k = 5; const r = () => (k = k * 16807 % 2147483647) / 2147483647; for (let z = -20; z < 19; z += 2.3) for (const s of [-1, 1]) trees.push([s * (HALF + 1.2 + r() * .5), z + r(), .75 + r() * .45]); }
function drawPlan(over = null) {
  plant();
  const V = HALF + 1.1, K = LOOKS[cfg.look], cloth = CLOTHS[cfg.cloth][1];
  const prop = (p, body) => `<g class="p" data-m="${p.id}" ${setup ? `tabindex="0" role="button" aria-label="${p.name}"` : ''}><g transform="translate(${p.x} ${p.z}) rotate(${-90 * (p.turn || 0)})">${body}${setup && item === p.id ? `<rect x="${-(p.r || p.hx) - .1}" y="${-(p.r || p.hz) - .1}" width="${2 * (p.r || p.hx) + .2}" height="${2 * (p.r || p.hz) + .2}" rx="1" fill="none" stroke="#33497A" stroke-width=".2"/>` : ''}</g>`;
  const word = (p, t, dy = 0, fill = K.ink) => `<text x="${p.x}" y="${p.z + .4 + dy}" text-anchor="middle" font-size="1.15" font-weight="600" fill="${fill}">${t}</text></g>`;
  const s = [`<svg viewBox="${-V} -20.2 ${V * 2} 38.2" role="group" aria-label="מפת השולחנות">
  <rect x="-200" y="-200" width="400" height="400" fill="${K.ground}"/>
  ${cfg.look === 'garden' ? `<g fill="${K.edge}">${trees.map(([x, z, r]) => `<circle cx="${x}" cy="${z}" r="${r}"/>`).join('')}</g>` : cfg.look === 'beach' ? `<rect x="-200" y="-220" width="400" height="200.6" fill="${K.edge}"/>` : `<rect x="${-HALF - .8}" y="-20" width="${HALF * 2 + 1.6}" height="37.8" rx="1.2" fill="${K.yard}" stroke="${K.edge}" stroke-width=".45"/>`}
  ${cfg.look === 'hall' ? '' : `<path d="M0 40V7" stroke="${K.yard}" stroke-width="2.1"/><rect x="${-HALF + .3}" y="-15.2" width="${HALF * 2 - .6}" height="23" rx="3" fill="${K.yard}"/><ellipse cx="${CHUPPAH.x}" cy="${CHUPPAH.z}" rx="3.3" ry="3.1" fill="${K.yard}"/>`}
  ${prop(FLOOR, `<circle r="${FLOOR.r}" fill="#E4C79F" stroke="#C9A477" stroke-width=".12"/><circle r="3.75" fill="none" stroke="#95A7CC" stroke-width=".5"/>`)}${word(FLOOR, 'רחבה')}
  ${prop(STAGE, `<rect x="${-STAGE.w / 2}" y="-2" width="${STAGE.w}" height="4" rx=".7" fill="#4F6BA5"/><rect x="-1.1" y="1.7" width="2.2" height=".7" rx=".2" fill="#DCE2EF"/>`)}${word(STAGE, 'במה', 0, '#fff')}
  ${prop(CHUPPAH, '<rect x="-1.6" y="-1.5" width="3.2" height="3" rx=".5" fill="#fff" stroke="#95A7CC" stroke-width=".12"/>')}${word(CHUPPAH, 'חופה')}
  ${prop(BAR, '<rect x="-2.5" y="-1.3" width="5" height="2.6" rx=".6" fill="#fff" stroke="#95A7CC" stroke-width=".12"/><rect x="-2.3" y="-1.1" width="4.6" height=".7" rx=".3" fill="#4F6BA5"/>')}${word(BAR, 'בר', BAR.turn % 2 ? 0 : BAR.turn === 2 ? -.35 : .35)}
  ${prop(LOUNGE, '<rect x="-2.9" y="-2" width="5.8" height="4" rx="1" fill="#fff" stroke="#95A7CC" stroke-width=".12"/>')}${word(LOUNGE, 'ישיבה')}`];
  TABLES.forEach((t, i) => {
    const n = taken(i), on = over === i, sel = table === i, need = held?.length || drag?.ids.length || 0, no = need && free(i) + (held || drag.ids).filter(g => seats[i].includes(g)).length < need;
    const fill = on ? (no ? '#C6CCDA' : '#33497A') : sel ? '#33497A' : setup && item === t.id ? '#33497A' : cloth, ink = (on && !no) || sel || (setup && item === t.id) ? '#fff' : '#1E2A44';
    s.push(`<g class="t" data-t="${i}" data-m="${t.id}" tabindex="0" role="button" aria-label="${t.name}, ${n} מתוך ${t.seats.length}" ${no && !on ? 'opacity=".45"' : ''}><circle cx="${t.x}" cy="${t.z}" r="2.1" fill="transparent"/>`);
    t.seats.forEach((q, k) => { const g = seats[i][k]; s.push(`<circle cx="${q.x.toFixed(2)}" cy="${q.z.toFixed(2)}" r=".3" ${g === null ? 'fill="#FBF8F1" stroke="#9AA3B8" stroke-width=".07"' : row(g).status === 'pending' ? `fill="#fff" stroke="${color(g)}" stroke-width=".17"` : `fill="${color(g)}"`}/>`); });
    const line = n === t.seats.length ? 'stroke="#4F6BA5" stroke-width=".2"' : 'stroke="#95A7CC" stroke-width=".08"', [w, h] = t.turn % 2 ? [1.2, 4.5] : [4.5, 1.2];
    s.push(t.kind === 'round' ? `<circle class="top" cx="${t.x}" cy="${t.z}" r="1.02" fill="${fill}" ${line}/>` : `<rect class="top" x="${t.x - w / 2}" y="${t.z - h / 2}" width="${w}" height="${h}" rx=".35" fill="${fill}" ${line}/>`);
    s.push(`<text x="${t.x}" y="${t.z + .42}" text-anchor="middle" font-size="1.2" font-weight="700" fill="${ink}">${t.short}</text></g>`);
  });
  plan.innerHTML = s.join('') + '</svg>';
}
const point = (x, y) => new DOMPoint(x, y).matrixTransform(plan.firstChild.getScreenCTM().inverse());
function planTable(x, y) { // nearest table under a screen point
  const svg = plan.firstChild, b = plan.getBoundingClientRect(); if (x < b.left || x > b.right || y < b.top || y > b.bottom) return null;
  const p = point(x, y); let best = null, bd = 2.25;
  TABLES.forEach((t, i) => { const d = off(t, p.x, p.y); if (d < bd) bd = d, best = i; }); return best;
}
function tapTable(i) { if (i === null) { if (table !== null || held) { table = null; held = null; guest = null; draw(); } return; } if (held) { place(held, i); return; } table = i; guest = null; setup = naming = false; draw(); }
let grab = null, moved = false;
function itemAt(x, y) { const p = point(x, y); let best = null, bd = .55; for (const o of ITEMS()) { const [a, b] = half(o), d = o.r ? Math.hypot(p.x - o.x, p.y - o.z) - o.r : Math.hypot(Math.max(0, Math.abs(p.x - o.x) - a), Math.max(0, Math.abs(p.y - o.z) - b)); if (d < bd) bd = d, best = o; } return best; }
plan.addEventListener('pointerdown', e => { moved = false; if (!setup || e.button || grab) return; const o = itemAt(e.clientX, e.clientY); if (!o) return; const p = point(e.clientX, e.clientY); grab = { o, id: e.pointerId, dx: o.x - p.x, dz: o.z - p.y, x: e.clientX, y: e.clientY, on: false }; });
addEventListener('pointermove', e => {
  if (!grab || e.pointerId !== grab.id) return; const { o } = grab;
  if (!grab.on) { if (Math.hypot(e.clientX - grab.x, e.clientY - grab.y) < 7) return; grab.on = true; item = o.id; draw(); try { plan.setPointerCapture(e.pointerId); } catch {} }
  const p = point(e.clientX, e.clientY); let [x, z] = inside(o, p.x + grab.dx, p.y + grab.dz), gx = null, gz = null; // lines up with its neighbours
  for (const q of ITEMS()) if (q !== o) { if (gx === null && Math.abs(q.x - x) < .3) gx = q.x; if (gz === null && Math.abs(q.z - z) < .3) gz = q.z; } [x, z] = inside(o, gx ?? x, gz ?? z);
  grab.at = [x, z]; const el = plan.querySelector(`[data-m="${o.id}"]`), bad = ITEMS().some(q => q !== o && hits(o, x, z, q)); el.setAttribute('transform', `translate(${x - o.x} ${z - o.z})`); el.setAttribute('opacity', bad ? .5 : 1);
  let g = plan.querySelector('#guide'); if (!g) { el.parentNode.append(el); el.insertAdjacentHTML('beforebegin', '<path id="guide" stroke="#33497A" stroke-width=".1" stroke-dasharray=".4 .3"/>'); g = plan.querySelector('#guide'); }
  g.setAttribute('d', (gx === null ? '' : `M${gx} -20V18`) + (gz === null ? '' : `M${-HALF} ${gz}H${HALF}`));
});
const letGo = e => { if (!grab || e.pointerId !== grab.id) return; const g = grab; grab = null; if (!g.on) return; moved = true; setTimeout(() => moved = false, 80); if (e.type === 'pointerup' && g.at) move(g.o.id, ...g.at); else draw(); };
addEventListener('pointerup', letGo); addEventListener('pointercancel', letGo);
plan.addEventListener('click', e => {
  if (moved) { moved = false; return; } if (!setup) return tapTable(planTable(e.clientX, e.clientY));
  const o = itemAt(e.clientX, e.clientY); if (o) { item = item === o.id ? null : o.id; part = 'move'; draw(); } else if (item) { const p = point(e.clientX, e.clientY); move(item, p.x, p.y); }
});
plan.addEventListener('keydown', e => {
  const t = e.target.closest?.('[data-m]'); if (!t) return; const id = t.dataset.m, back = () => plan.querySelector(`[data-m="${id}"]`)?.focus(), step = { ArrowUp: [0, -.5], ArrowDown: [0, .5], ArrowLeft: [-.5, 0], ArrowRight: [.5, 0] }[e.key];
  if (setup && step) { e.preventDefault(); const o = thing(id), n = inside(o, o.x + step[0], o.z + step[1]); item = id; if (ITEMS().some(q => q !== o && hits(o, ...n, q))) say('אין לשם מקום'); else move(id, ...n); back(); }
  else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (setup) { item = item === id ? null : id; draw(); } else if (t.dataset.t) tapTable(+t.dataset.t); back(); }
});

// ---- Panel ----
const chip = (g, on) => `<button class="g${g.status === 'pending' ? ' wait' : ''}" data-ids="${g.ids}" aria-pressed="${on}"><i style="--c:${SIDES[g.side][1]}"></i>${esc(g.name)}${g.count > 1 ? `<b>${g.count}</b>` : ''}</button>`;
const same = (a, b) => a && b && a.join() === b.join();
const step = (k, label, v, lo, hi) => `<div class="step"><span>${label}</span><button class="ic" data-n="${k}" data-by="-1" ${v <= lo ? 'disabled' : ''} aria-label="${label}, פחות">−</button><b>${v}</b><button class="ic" data-n="${k}" data-by="1" ${v >= hi ? 'disabled' : ''} aria-label="${label}, עוד">+</button></div>`;
const cap = () => TABLES.reduce((n, t) => n + t.seats.length, 0);
function drawPanel() {
  const old = panel.querySelector('.list'), hold = old && [old.dataset.k, old.scrollLeft, old.scrollTop], typing = document.activeElement?.id === 'find';
  let h = '', k = '';
  if (view === 'seat' && guest !== null) {
    const [t, s] = where(guest), q = TABLES[t].seats[s], m = (o, r = 0) => Math.max(1, Math.round(Math.hypot(q.x - o.x, q.z - o.z) - r));
    h = `<div class="row"><h2>${esc(full(guest))}<small>${esc(TABLES[t].base)}. לבמה ${m(STAGE, 2)} מ׳, לרחבה ${m(FLOOR, FLOOR.r)} מ׳</small></h2><button class="ic" data-step="-1" aria-label="הכיסא הקודם בשולחן">‹</button><button class="ic" data-step="1" aria-label="הכיסא הבא בשולחן">›</button></div>
    <div class="acts"><button class="alt" data-look="table">לשולחן</button><button class="alt" data-look="floor">לרחבה</button><button class="alt" data-look="stage">לבמה</button><button class="alt" data-look="chuppah">לחופה</button></div>`;
  } else if (table !== null) {
    const T = TABLES[table], here = rows.filter(g => g.table === T.id && g.status !== 'no'), n = taken(table); k = 't' + T.id;
    h = naming ? `<form class="row" id="nameF"><input id="tname" maxlength="24" value="${esc(T.label)}" placeholder="למשל: חברים מהצבא" aria-label="שם ל${T.base}"><button class="main">שמירה</button></form>`
      : `<div class="row"><h2>${esc(T.name)}<small>${n} מתוך ${T.seats.length} יושבים</small></h2>${view === 'plan' ? '<button class="alt" data-name>שם</button>' : '<button class="ic" data-tab="-1" aria-label="השולחן הקודם">‹</button><button class="ic" data-tab="1" aria-label="השולחן הבא">›</button>'}<button class="alt" data-close>סגירה</button></div>`;
    h += here.length ? `<div class="list" data-k="${k}">${here.map(g => chip(g, guest !== null && row(guest) === g)).join('')}</div>` : '<p>השולחן ריק. סוגרים, וגוררים אליו מוזמנים מהרשימה.</p>';
    if (guest !== null) h += `<div class="acts"><button class="main" data-sit>מה רואים מהכיסא</button>${view === 'plan' ? '<button class="alt" data-move>להעביר</button><button class="alt" data-off>להוריד</button>' : ''}</div>`;
    else if (here.length) h += '<p>בוחרים שם כדי להעביר, להוריד, או לשבת בכיסא שלו.</p>';
  } else if (view !== 'plan') {
    h = `<div class="row"><h2>כך זה נראה<small>נוגעים בשולחן כדי לראות מי יושב בו</small></h2><button class="alt" data-tab="1">לשולחן הראשון</button></div>`;
  } else if (setup) {
    const need = sum(coming()), c = cap(), o = item && thing(item);
    h = `<div class="row"><h2>עריכת המפה<small>${part === 'tables' ? `${c} מקומות ל־${need} מוזמנים. ${c >= need ? (c === need ? 'בדיוק' : 'נשארים ' + (c - need)) : 'חסרים ' + (need - c)}` : part === 'look' ? 'נראה כך גם בתלת־ממד' : o ? `נבחר: ${esc(title(o))}` : 'גוררים שולחן, במה, רחבה, חופה או בר'}</small></h2><button class="main" data-done>סיום</button></div>
    <div class="seg" role="group" aria-label="מה עורכים">${[['move', 'להזיז'], ['tables', 'שולחנות'], ['look', 'מראה']].map(([k, n]) => `<button data-part="${k}" aria-pressed="${part === k}">${n}</button>`).join('')}</div>`;
    if (part === 'tables') h += `${step('round', 'שולחנות עגולים', cfg.round, 1, MAXR)}${step('per', 'מקומות בעגול', cfg.per, 6, 12)}${step('long', 'שולחנות אבירים', cfg.long, 0, MAXL)}<div class="acts"><button class="alt" data-clear>להוריד את כולם מהשולחנות</button></div>`;
    else if (part === 'look') h += `<div class="pick"><span>המקום</span>${Object.entries(LOOKS).map(([k, v]) => `<button data-look3="${k}" aria-pressed="${cfg.look === k}"><i style="background:linear-gradient(${v.edge} 30%,${v.ground} 30% 60%,${v.yard} 60%)"></i>${v.name}</button>`).join('')}</div><div class="pick"><span>המפות</span>${Object.entries(CLOTHS).map(([k, v]) => `<button data-cloth="${k}" aria-pressed="${cfg.cloth === k}"><i style="background:${v[1]}"></i>${v[0]}</button>`).join('')}</div>`;
    else h += `<div class="acts">${o?.turns ? '<button class="main" data-turn>לסובב</button>' : ''}<button class="alt" data-home ${Object.keys(cfg.pos).length || Object.values(cfg.turn).some(Boolean) ? '' : 'disabled'}>להחזיר הכול למקום</button></div><p>${o ? 'גוררים, או נוגעים במקום החדש.' : 'השולחנות מתיישרים לבד עם השכנים שלהם.'}</p>`;
  } else {
    const wait = coming().filter(g => tableOf(g) < 0), shown = wait.filter(g => (!filter || g.side === filter) && (!query || g.name.includes(query))); k = 'w' + filter + query;
    h = `<div class="row"><h2>עוד בלי שולחן<small>${held ? 'עכשיו נוגעים בשולחן' : people(sum(wait))}</small></h2><input id="find" type="search" placeholder="חיפוש שם" aria-label="חיפוש שם" value="${esc(query)}"></div>
    <div class="tabs">${[['', 'כולם'], ...Object.entries(SIDES).map(([k, v]) => [k, v[0]])].map(([f, n]) => `<button data-f="${f}" aria-pressed="${filter === f}">${n}</button>`).join('')}<button data-setup>עריכת המפה</button></div>`;
    h += shown.length ? `<div class="list" data-k="${k}">${shown.map(g => chip(g, same(held, g.ids))).join('')}</div>` : `<p>${wait.length ? 'אין כאן שם כזה.' : 'לכולם יש שולחן.'}</p>`;
    h += '<p>גוררים מוזמנים לשולחן. עיגול ריק: עוד לא ענו.</p>';
  }
  panel.innerHTML = h;
  const now = panel.querySelector('.list'); if (hold && now?.dataset.k === hold[0]) { now.scrollLeft = hold[1]; now.scrollTop = hold[2]; }
  if (typing) { const f = $('#find'); if (f) { f.focus(); f.setSelectionRange(query.length, query.length); } }
}
let drag = null;
function draw() {
  const all = sum(coming()), n = seats.flat().filter(g => g !== null).length; $('#count').textContent = `${n} מתוך ${all} יושבים`; $('#undo').disabled = !history.length;
  drawPlan(); drawPanel(); drawLabels();
}
panel.addEventListener('input', e => { if (e.target.id === 'find' && !e.isComposing) { query = e.target.value.trim(); drawPanel(); } });
panel.addEventListener('compositionend', e => { query = e.target.value.trim(); drawPanel(); });
panel.addEventListener('submit', e => { e.preventDefault(); const v = $('#tname').value.trim(), id = TABLES[table].id; naming = false; keep(); if (v) cfg.names[id] = v; else delete cfg.names[id]; layout(cfg); changed(); });
let skip = false;
panel.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; if (skip) { skip = false; return; } const d = b.dataset;
  if (d.ids) { const ids = d.ids.split(',').map(Number); if (table !== null) guest = guest === ids[0] ? null : ids[0]; else held = same(held, ids) ? null : ids; draw(); }
  else if ('f' in d) { filter = d.f; held = null; draw(); }
  else if ('setup' in d) { setup = true; part = 'move'; item = held = null; draw(); }
  else if (d.part) { part = d.part; item = null; draw(); }
  else if (d.look3) reshape(() => cfg.look = d.look3);
  else if (d.cloth) reshape(() => cfg.cloth = d.cloth);
  else if ('turn' in d) turn(item);
  else if ('home' in d) { item = null; reshape(() => { cfg.pos = {}; cfg.turn = {}; }, 'הכול חזר למקום. אפשר לבטל למעלה'); }
  else if ('done' in d) { setup = false; draw(); }
  else if (d.n) resize({ [d.n]: cfg[d.n] + +d.by });
  else if ('clear' in d) { keep(); rows.forEach(g => g.table = null); setup = false; changed(); say('כולם חזרו לרשימה. אפשר לבטל למעלה'); }
  else if ('name' in d) { naming = true; draw(); $('#tname').focus(); }
  else if ('close' in d) { table = guest = null; naming = false; if (view === 'room') garden.room(null); draw(); }
  else if (d.tab) { table = table === null ? 0 : (table + +d.tab + TABLES.length) % TABLES.length; guest = null; if (view === 'room') garden.room(table); draw(); }
  else if ('sit' in d) go('seat');
  else if ('off' in d) unseat([guest]);
  else if ('move' in d) { held = row(guest).ids; table = null; guest = null; draw(); say('נוגעים בשולחן החדש'); }
  else if (d.look) garden.look(d.look === 'table' ? table : d.look);
  else if (d.step) { const row = seats[table].filter(g => g !== null); guest = row[(row.indexOf(guest) + +d.step + row.length) % row.length]; garden.seat(...where(guest)); draw(); }
});

// ---- Dragging: up from the list on a phone, sideways on a wide screen ----
panel.addEventListener('pointerdown', e => { const b = e.target.closest('[data-ids]'); skip = false; if (!b || view !== 'plan' || e.button) return; drag = { ids: b.dataset.ids.split(',').map(Number), b, id: e.pointerId, x: e.clientX, y: e.clientY, on: false, over: null }; });
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.on) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 9) return; drag.on = true; held = null; ghost.hidden = false; try { panel.setPointerCapture(e.pointerId); } catch {} }
  const t = planTable(e.clientX, e.clientY - (e.pointerType === 'touch' ? 26 : 0)), n = drag.ids.length;
  const name = full(drag.ids[0]) + (n > 1 ? ', ' + n : '');
  ghost.innerHTML = `${esc(name)}<small>${t === null ? 'גוררים לשולחן' : `${TABLES[t].base}, ${free(t) ? 'פנויים ' + free(t) : 'מלא'}`}</small>`;
  const w = ghost.offsetWidth; ghost.style.transform = `translate(${Math.min(innerWidth - w - 6, Math.max(6, e.clientX - w / 2))}px,${Math.max(4, e.clientY - (e.pointerType === 'touch' ? 112 : 70))}px)`;
  if (t !== drag.over || !drag.seen) { drag.over = t; drag.seen = true; drawPlan(t); }
});
const end = e => {
  if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; ghost.hidden = true; if (!d.on) return; skip = true; setTimeout(() => skip = false, 80);
  if (e.type === 'pointerup' && d.over !== null) { if (place(d.ids, d.over)) return; } drawPlan();
};
addEventListener('pointerup', end); addEventListener('pointercancel', end);
panel.addEventListener('contextmenu', e => { if (e.target.closest('[data-ids]')) e.preventDefault(); });
panel.addEventListener('dragstart', e => e.preventDefault());

// ---- Names and numbers over the 3D garden ----
let tags = [];
function drawLabels() {
  labels.innerHTML = ''; tags = []; if (view !== 'room') return;
  const put = (el, x, y, z, out) => { labels.append(el); tags.push({ el, x, y, z, out, w: el.offsetWidth, h: el.offsetHeight }); };
  if (table === null) TABLES.forEach(t => { const el = document.createElement('span'); el.className = 'num'; el.textContent = t.short; put(el, t.x, 1.45, t.z); });
  else { const t = TABLES[table]; rows.filter(g => g.table === t.id && g.status !== 'no').forEach((g, i) => { const at = g.ids.map(p => seats[table].indexOf(p)).filter(s => s >= 0); if (!at.length) return; const q = t.seats[at[at.length >> 1]], el = document.createElement('button'), on = guest !== null && row(guest) === g; el.className = 'who'; el.textContent = g.name; el.setAttribute('aria-pressed', on); el.onclick = () => { guest = on ? null : g.ids[0]; draw(); }; put(el, q.x, 1.25, q.z, [q.x - t.x, q.z - t.z]); if (t.kind === 'long' && !(t.turn % 2)) tags.at(-1).lane = i % 2; }); }
  moveLabels();
}
function moveLabels() {
  if (!garden || !tags.length) return; const W = world.clientWidth, H = world.clientHeight, c = table !== null && garden.project(TABLES[table].x, .75, TABLES[table].z), done = [];
  for (const g of tags) {
    let [x, y, ok] = garden.project(g.x, g.y, g.z);
    if (c) { const dx = x - c[0], dy = y - c[1], d = Math.hypot(dx, dy) || 1; if (g.lane === undefined) { x += dx / d * 22; y += dy / d * 20; } else y += (g.out[1] < 0 ? -1 : 1) * (20 + g.lane * 32); x = Math.min(W - g.w / 2 - 4, Math.max(g.w / 2 + 4, x));
      for (let i = 0; i < 6; i++) { const hit = done.find(o => Math.abs(o.x - x) < (o.w + g.w) / 2 + 3 && Math.abs(o.y - y) < 32); if (!hit) break; y = hit.y + (dy < 0 ? -33 : 33); } done.push({ x, y, w: g.w }); }
    g.el.style.transform = `translate(${(x - g.w / 2).toFixed(1)}px,${(y - g.h / 2).toFixed(1)}px)`; g.el.style.visibility = ok && x > -60 && x < W + 60 && y > -40 && y < H + 40 ? '' : 'hidden';
  }
}

// ---- Views ----
function ensure() {
  if (garden || broken) return !!garden;
  try { garden = createGarden(world, { look: cfg.look, cloth: cfg.cloth, tap: i => { table = i; guest = null; garden.room(i); draw(); }, frame: moveLabels, fps: (n, r) => { $('#fps').textContent = `${n} תמונות בשנייה, ${GUESTS.length} אורחים, חדות ${r.toFixed(1)}`; } }); garden.people(seats); window.garden = garden; }
  catch (e) { console.error(e); broken = true; say('המכשיר הזה לא מציג תלת־ממד. המפה עובדת כרגיל.'); }
  return !!garden;
}
function go(v) {
  if (v !== 'plan' && !ensure()) return;
  const was = view; held = null; setup = false; item = null;
  if (v === 'seat') { // no guest chosen yet: take the first at this table, or the first in the garden
    if (guest === null || !where(guest)) guest = (table !== null ? seats[table] : seats.flat()).find(g => g !== null) ?? seats.flat().find(g => g !== null) ?? null;
    if (guest === null) { say('קודם מושיבים אורח'); return; } table = where(guest)[0];
  }
  view = v; world.classList.toggle('off', v === 'plan'); plan.classList.toggle('off', v !== 'plan'); plan.inert = v !== 'plan'; $('#time').hidden = v === 'plan'; $('#fps').hidden = v === 'plan' || !BIG;
  document.documentElement.toggleAttribute('data-eve', evening && v !== 'plan');
  document.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
  draw();
  if (v === 'plan') garden?.leave(); else requestAnimationFrame(() => { garden.enter(was === 'plan'); v === 'room' ? garden.room(table) : garden.seat(...where(guest)); if (v === 'room' && was === 'seat') draw(); });
}
$('#views').onclick = e => { const v = e.target.dataset.v; if (v && v !== view) go(v); };
$('#time').onclick = e => { const v = e.target.dataset.e; if (!v) return; evening = v === '1'; document.documentElement.toggleAttribute('data-eve', evening); document.querySelectorAll('[data-e]').forEach(b => b.setAttribute('aria-pressed', b.dataset.e === v)); garden.setEvening(evening); };
$('#undo').onclick = () => { if (!history.length) return; restore(history.pop()); fill(); if (table !== null && !TABLES[table]) table = null; if (guest !== null && !where(guest)) guest = null; if (view !== 'plan' && !garden) go('plan'); if (view === 'seat') { if (guest === null) { changed(); go('room'); return; } table = where(guest)[0]; garden.seat(...where(guest)); } changed(); };
plan.addEventListener('mousedown', e => e.preventDefault());

// ---- The guest list, as in the dashboard ----
const TXT = { yes: 'מגיעים', pending: 'עוד לא ענו', no: 'לא מגיעים' };
function drawGuests() {
  const c = coming(), all = sum(c), n = seats.flat().filter(g => g !== null).length, list = rows.filter(g => (gf === 'all' || (gf === 'none' ? g.status !== 'no' && tableOf(g) < 0 : g.status === gf)) && (!gq || g.name.includes(gq)));
  $('#entry').innerHTML = `<div><b>סידור הושבה</b><span>${n} מתוך ${all} כבר ליד שולחן</span><div class="bar"><i style="width:${all ? n / all * 100 : 0}%"></i></div></div><button class="main" data-open>לסידור ההושבה</button>`;
  $('#gf').innerHTML = [['all', 'הכול'], ['yes', TXT.yes], ['pending', TXT.pending], ['no', TXT.no], ['none', 'בלי שולחן']].map(([k, t]) => `<button data-gf="${k}" aria-pressed="${gf === k}">${t}</button>`).join('');
  $('#gl').innerHTML = list.map(g => { const t = tableOf(g), i = rows.indexOf(g); return `<li><div class="gn"><b>${esc(g.name)}</b><small>${SIDES[g.side][0]} · ${people(g.count)}</small></div><div class="st" role="group" aria-label="אישור הגעה של ${esc(g.name)}">${Object.entries(TXT).map(([k, x]) => `<button data-st="${k}" data-i="${i}" class="${k}" aria-pressed="${g.status === k}">${x}</button>`).join('')}</div>${g.status === 'no' ? '<span class="tb"></span>' : `<button class="tb${t < 0 ? ' none' : ''}" data-tb="${i}">${t < 0 ? 'לבחור שולחן' : TABLES[t].base}</button>`}</li>`; }).join('') || '<li><small>אין כאן אף אחד.</small></li>';
}
function screen(s) { const g = s === 'guests'; $('#guests').hidden = !g; $('#app').hidden = g; if (g) { if (view !== 'plan') go('plan'); table = guest = held = null; setup = naming = false; draw(); drawGuests(); } else draw(); scrollTo(0, 0); }
$('#gq').oninput = e => { gq = e.target.value.trim(); drawGuests(); };
$('#guests').onclick = e => {
  const b = e.target.closest('button'), d = b?.dataset; if (!b) return;
  if ('open' in d) screen('app');
  else if (d.gf) { gf = d.gf; drawGuests(); }
  else if (d.st) { const g = rows[d.i], t = tableOf(g); if (g.status === d.st) return; keep(); g.status = d.st; if (d.st === 'no') g.table = null; changed(); if (d.st === 'no' && t >= 0) say(`${g.name} לא מגיעים. התפנו ${g.count} מקומות ב${TABLES[t].base}`.replace('התפנו 1 מקומות', 'התפנה מקום אחד')); $(`[data-i="${d.i}"][data-st="${d.st}"]`)?.focus(); }
  else if (d.tb) { const g = rows[d.tb], t = tableOf(g); screen('app'); if (t < 0) { held = g.ids; say(`${g.name}: נוגעים בשולחן`); } else { table = t; guest = g.ids[0]; } draw(); }
};
$('#back').onclick = () => screen('guests');
fill(); draw(); drawGuests();
}
