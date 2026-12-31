{
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const plan = $('#plan'), world = $('#world'), panel = $('#panel'), labels = $('#labels'), ghost = $('#ghost'), KEY = BIG ? 'seating3d-big' : 'seating3d';
let seats = sampleSeats(), history = [], view = 'plan', table = null, guest = null, held = null, filter = -1, query = '', garden = null, evening = false, broken = false;
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.length === TABLES.length && s.every((r, i) => r.length === TABLES[i].seats.length && r.every(g => g === null || GUESTS[g]))) seats = s; } catch {}

const where = id => { for (let t = 0; t < seats.length; t++) { const s = seats[t].indexOf(id); if (s >= 0) return [t, s]; } return null; };
const taken = t => seats[t].filter(s => s !== null).length, free = t => seats[t].length - taken(t);
const full = g => GUESTS[g].first + ' ' + GUESTS[g].last;
const people = n => n === 1 ? 'אורח אחד' : n + ' אורחים';
const color = g => GROUPS[GUESTS[g].group][1];
let msgT; const say = t => { const m = $('#msg'); m.textContent = t; m.classList.add('on'); clearTimeout(msgT); msgT = setTimeout(() => m.classList.remove('on'), 2600); };

function commit(next) { history.push(seats); if (history.length > 60) history.shift(); seats = next; changed(); }
function changed() { try { localStorage.setItem(KEY, JSON.stringify(seats)); } catch {} garden?.people(seats); draw(); }
function place(ids, t) {
  const next = seats.map(r => r.map(s => ids.includes(s) ? null : s)), row = next[t], n = ids.length;
  const room = row.filter(s => s === null).length;
  if (room < n) { say(room ? `ב${TABLES[t].name} נשארו ${room === 1 ? 'מקום אחד' : room + ' מקומות'}, וצריך ${n}` : `${TABLES[t].name} מלא`); return false; }
  let at = row.findIndex((_, i) => ids.every((_, k) => row[(i + k) % row.length] === null)); // sit together when possible
  if (at >= 0) ids.forEach((g, k) => row[(at + k) % row.length] = g); else ids.forEach(g => row[row.indexOf(null)] = g);
  held = null; guest = null; commit(next); say(`${n === 1 ? full(ids[0]) : people(n)}: ${TABLES[t].name}`); return true;
}
function unseat(ids) { held = null; guest = null; commit(seats.map(r => r.map(s => ids.includes(s) ? null : s))); say('חזרו לרשימת הממתינים'); }

// ---- Plan from above ----
const trees = []; { let k = 5; const r = () => (k = k * 16807 % 2147483647) / 2147483647; for (let z = -20; z < 19; z += 2.3) for (const s of [-1, 1]) trees.push([s * (HALF + 1.2 + r() * .5), z + r(), .75 + r() * .45]); }
function drawPlan(over = null) {
  const V = HALF + 1.1, s = [`<svg viewBox="${-V} -20.2 ${V * 2} 38.2" role="group" aria-label="מפת השולחנות">
  <rect x="-200" y="-200" width="400" height="400" fill="#B9CDA3"/>
  <g fill="#93AF7C">${trees.map(([x, z, r]) => `<circle cx="${x}" cy="${z}" r="${r}"/>`).join('')}</g>
  <path d="M0 40V7" stroke="#F3ECDD" stroke-width="2.1"/><rect x="${-HALF + .3}" y="-15.2" width="${HALF * 2 - .6}" height="23" rx="3" fill="#F3ECDD"/><ellipse cy="${CHUPPAH.z}" rx="3.3" ry="3.1" fill="#F3ECDD"/>
  <circle cx="${FLOOR.x}" cy="${FLOOR.z}" r="${FLOOR.r}" fill="#E4C79F"/><circle cx="${FLOOR.x}" cy="${FLOOR.z}" r="3.75" fill="none" stroke="#95A7CC" stroke-width=".5"/>
  <rect x="${-STAGE.w / 2}" y="${STAGE.z - 2}" width="${STAGE.w}" height="4" rx=".7" fill="#4F6BA5"/>
  <rect x="-1.6" y="${CHUPPAH.z - 1.5}" width="3.2" height="3" rx=".5" fill="#fff" stroke="#95A7CC" stroke-width=".12"/>
  <g transform="rotate(-14 -9.2 12.6)"><rect x="-11.4" y="12.1" width="4.4" height="1.5" rx=".4" fill="#4F6BA5"/></g>
  <rect x="6.6" y="11" width="5.2" height="3.6" rx="1" fill="#F3ECDD"/>
  <g text-anchor="middle" font-size="1.15" font-weight="600" fill="#1E2A44"><text y="${STAGE.z + .4}" fill="#fff">במה</text><text y="${FLOOR.z + .4}">רחבה</text><text y="${CHUPPAH.z + .4}">חופה</text><text x="-9.2" y="15.4">בר</text><text x="9.2" y="13.2">פינת ישיבה</text></g>`];
  TABLES.forEach((t, i) => {
    const n = taken(i), on = over === i, sel = table === i, need = held?.length || drag?.ids.length || 0, no = need && free(i) + (held || drag.ids).filter(g => seats[i].includes(g)).length < need;
    const fill = on ? (no ? '#C6CCDA' : '#33497A') : sel ? '#33497A' : n === 12 ? '#D5DEEF' : '#fff', ink = (on && !no) || sel ? '#fff' : '#1E2A44';
    s.push(`<g class="t" data-t="${i}" tabindex="0" role="button" aria-label="${t.name}, ${n} מתוך 12" ${no && !on ? 'opacity=".45"' : ''}><circle cx="${t.x}" cy="${t.z}" r="2.1" fill="transparent"/>`);
    t.seats.forEach((q, k) => { const g = seats[i][k]; s.push(`<circle cx="${q.x.toFixed(2)}" cy="${q.z.toFixed(2)}" r=".3" ${g === null ? 'fill="#FBF8F1" stroke="#9AA3B8" stroke-width=".07"' : `fill="${color(g)}"`}/>`); });
    s.push(t.kind === 'round' ? `<circle class="top" cx="${t.x}" cy="${t.z}" r="1.02" fill="${fill}" stroke="#95A7CC" stroke-width=".08"/>` : `<rect class="top" x="${t.x - 2.25}" y="${t.z - .6}" width="4.5" height="1.2" rx=".35" fill="${fill}" stroke="#95A7CC" stroke-width=".08"/>`);
    s.push(`<text x="${t.x}" y="${t.z + .42}" text-anchor="middle" font-size="1.2" font-weight="700" fill="${ink}">${t.short}</text></g>`);
  });
  plan.innerHTML = s.join('') + '</svg>';
}
function planTable(x, y) { // nearest table under a screen point
  const svg = plan.firstChild, b = plan.getBoundingClientRect(); if (x < b.left || x > b.right || y < b.top || y > b.bottom) return null;
  const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM().inverse()); let best = null, bd = 2.25;
  TABLES.forEach((t, i) => { const d = Math.hypot(Math.max(0, Math.abs(p.x - t.x) - (t.kind === 'long' ? 1.6 : 0)), p.y - t.z); if (d < bd) bd = d, best = i; }); return best;
}
function tapTable(i) { if (i === null) { if (table !== null || held) { table = null; held = null; guest = null; draw(); } return; } if (held) { if (place(held, i)) return; return; } table = i; guest = null; draw(); }
plan.addEventListener('click', e => tapTable(planTable(e.clientX, e.clientY)));
plan.addEventListener('keydown', e => { const t = e.target.closest?.('.t'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); const i = +t.dataset.t; tapTable(i); plan.querySelector(`[data-t="${i}"]`)?.focus(); } });

// ---- Panel ----
const chip = (ids, name, n, group, on) => `<button class="g" data-ids="${ids}" aria-pressed="${on}"><i style="background:${GROUPS[group][1]}"></i>${esc(name)}${n > 1 ? `<b>${n}</b>` : ''}</button>`;
const same = (a, b) => a && b && a.join() === b.join();
function drawPanel() {
  const old = panel.querySelector('.list'), keep = old && [old.dataset.k, old.scrollLeft, old.scrollTop], typing = document.activeElement?.id === 'find';
  let h = '', k = '';
  if (view === 'seat' && guest !== null) {
    const [t, s] = where(guest), q = TABLES[t].seats[s], m = (o, r = 0) => Math.max(1, Math.round(Math.hypot(q.x - o.x, q.z - o.z) - r));
    h = `<div class="row"><h2>${esc(full(guest))}<small>${TABLES[t].name}. לבמה ${m(STAGE, 2)} מ׳, לרחבה ${m(FLOOR, FLOOR.r)} מ׳</small></h2><button class="ic" data-step="-1" aria-label="האורח הקודם בשולחן">›</button><button class="ic" data-step="1" aria-label="האורח הבא בשולחן">‹</button></div>
    <div class="acts"><button class="alt" data-look="table">לשולחן</button><button class="alt" data-look="floor">לרחבה</button><button class="alt" data-look="stage">לבמה</button><button class="alt" data-look="chuppah">לחופה</button></div>`;
  } else if (table !== null) {
    const ids = seats[table].filter(g => g !== null); k = 't' + table;
    h = `<div class="row"><h2>${TABLES[table].name}<small>${ids.length} מתוך 12 יושבים</small></h2><button class="ic" data-tab="-1" aria-label="השולחן הקודם">›</button><button class="ic" data-tab="1" aria-label="השולחן הבא">‹</button><button class="alt" data-close>סגירה</button></div>`;
    h += ids.length ? `<div class="list" data-k="${k}">${ids.map(g => chip([g], full(g), 1, GUESTS[g].group, guest === g)).join('')}</div>` : '<p>השולחן ריק. גוררים אליו אורחים מהרשימה.</p>';
    if (guest !== null) h += `<div class="acts"><button class="main" data-sit>מה רואים מהכיסא</button>${view === 'plan' ? '<button class="alt" data-move>להעביר</button><button class="alt" data-off>להוריד</button>' : ''}</div>`;
    else if (ids.length) h += '<p>בוחרים שם כדי לשבת בכיסא שלו.</p>';
  } else if (view !== 'plan') {
    h = `<div class="row"><h2>הגן שלכם<small>נוגעים בשולחן כדי לראות מי יושב בו</small></h2><button class="alt" data-tab="1">לשולחן הראשון</button></div>`;
  } else {
    const wait = PARTIES.map((p, i) => ({ ...p, i, left: p.ids.filter(g => !sat.has(g)) })).filter(p => p.left.length), total = wait.reduce((a, p) => a + p.left.length, 0);
    const shown = wait.filter(p => (filter < 0 || p.group === filter) && (!query || p.name.includes(query) || p.left.some(g => full(g).includes(query)))); k = 'w' + filter + query;
    h = `<div class="row"><h2>עוד לא יושבים<small>${held ? 'עכשיו נוגעים בשולחן' : people(total)}</small></h2><input id="find" type="search" placeholder="חיפוש שם" aria-label="חיפוש שם" value="${esc(query)}"></div>
    <div class="tabs">${[['כולם'], ...GROUPS].map(([n], i) => `<button data-f="${i - 1}" aria-pressed="${filter === i - 1}">${n}</button>`).join('')}<button data-reset>להתחיל מחדש</button></div>`;
    h += shown.length ? `<div class="list" data-k="${k}">${shown.map(p => chip(p.left, p.left.length < p.ids.length && p.left.length === 1 ? full(p.left[0]) : p.name, p.left.length, p.group, same(held, p.left))).join('')}</div>` : `<p>${total ? 'אין שם כזה ברשימת הממתינים.' : 'כולם יושבים.'}</p>`;
    h += '<p>גוררים משפחה לשולחן. האורחים כאן לדוגמה.</p>';
  }
  panel.innerHTML = h;
  const now = panel.querySelector('.list'); if (keep && now?.dataset.k === keep[0]) { now.scrollLeft = keep[1]; now.scrollTop = keep[2]; }
  if (typing) { const f = $('#find'); if (f) { f.focus(); f.setSelectionRange(query.length, query.length); } }
}
let sat = new Set(), drag = null;
function draw() {
  sat = new Set(seats.flat().filter(g => g !== null));
  $('#count').textContent = `${sat.size} מתוך ${GUESTS.length} יושבים`; $('#undo').disabled = !history.length;
  drawPlan(); drawPanel(); drawLabels();
}
panel.addEventListener('input', e => { if (e.target.id === 'find' && !e.isComposing) { query = e.target.value.trim(); drawPanel(); } });
panel.addEventListener('compositionend', e => { query = e.target.value.trim(); drawPanel(); });
let skip = false;
panel.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; if (skip) { skip = false; return; } const d = b.dataset;
  if (d.ids) { const ids = d.ids.split(',').map(Number); if (table !== null) guest = guest === ids[0] ? null : ids[0]; else held = same(held, ids) ? null : ids; draw(); }
  else if (d.f) { filter = +d.f; held = null; draw(); }
  else if ('reset' in d) { table = guest = held = null; commit(sampleSeats()); say('חזרנו לסידור ההתחלתי'); }
  else if ('close' in d) { table = guest = null; if (view === 'room') garden.room(null); draw(); }
  else if (d.tab) { table = table === null ? 0 : (table + +d.tab + TABLES.length) % TABLES.length; guest = null; if (view === 'room') garden.room(table); draw(); }
  else if ('sit' in d) go('seat');
  else if ('off' in d) unseat([guest]);
  else if ('move' in d) { held = [guest]; table = null; guest = null; draw(); say('נוגעים בשולחן החדש'); }
  else if (d.look) garden.look(d.look === 'table' ? table : d.look);
  else if (d.step) { const row = seats[table].filter(g => g !== null); guest = row[(row.indexOf(guest) + +d.step + row.length) % row.length]; garden.seat(...where(guest)); draw(); }
});

// ---- Dragging: up from the list on a phone, sideways on a wide screen ----
panel.addEventListener('pointerdown', e => { const b = e.target.closest('[data-ids]'); skip = false; if (!b || view !== 'plan' || e.button) return; drag = { ids: b.dataset.ids.split(',').map(Number), b, id: e.pointerId, x: e.clientX, y: e.clientY, on: false, over: null }; });
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.on) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 9) return; drag.on = true; held = null; ghost.hidden = false; try { panel.setPointerCapture(e.pointerId); } catch {} }
  const t = planTable(e.clientX, e.clientY - (e.pointerType === 'touch' ? 26 : 0)), n = drag.ids.length;
  const name = n > 1 ? PARTIES[GUESTS[drag.ids[0]].party].name + ', ' + n : full(drag.ids[0]);
  ghost.innerHTML = `${esc(name)}<small>${t === null ? 'גוררים לשולחן' : `${TABLES[t].name}, ${free(t) ? 'פנויים ' + free(t) : 'מלא'}`}</small>`;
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
  else { const t = TABLES[table], names = seats[table].map(g => g === null ? '' : GUESTS[g].first);
    t.seats.forEach((q, i) => { const g = seats[table][i]; if (g === null) return; const el = document.createElement('button'); el.className = 'who'; el.textContent = GUESTS[g].first + (names.filter(n => n === names[i]).length > 1 ? ' ' + GUESTS[g].last[0] + '׳' : ''); el.setAttribute('aria-pressed', guest === g); el.onclick = () => { guest = guest === g ? null : g; draw(); }; put(el, q.x, 1.25, q.z, [q.x - t.x, q.z - t.z]); if (t.kind === 'long' && i % 6 !== 5) tags.at(-1).lane = i % 2; }); }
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
  try { garden = createGarden(world, { tap: i => { table = i; guest = null; garden.room(i); draw(); }, frame: moveLabels, fps: (n, r) => { $('#fps').textContent = `${n} תמונות בשנייה, ${GUESTS.length} אורחים, חדות ${r.toFixed(1)}`; } }); garden.people(seats); window.garden = garden; }
  catch (e) { console.error(e); broken = true; say('המכשיר הזה לא מציג תלת־ממד. המפה עובדת כרגיל.'); }
  return !!garden;
}
function go(v) {
  if (v !== 'plan' && !ensure()) return;
  const was = view; held = null;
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
$('#undo').onclick = () => { if (!history.length) return; seats = history.pop(); if (guest !== null && !where(guest)) guest = null; if (view === 'seat') { if (guest === null) { changed(); go('room'); return; } table = where(guest)[0]; garden.seat(...where(guest)); } changed(); };
plan.addEventListener('mousedown', e => e.preventDefault());
addEventListener('hashchange', () => location.reload());
draw();
}
