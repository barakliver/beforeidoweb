/* BOOK:start  יצוא ל-PDF לפי פרקים. עומד לבד: אותו קוד רץ גם בעמוד המפיק (tools/build_site_edition.py מעתיק אותו) */
window.BID_BOOK = (() => {
  const W = 1240, H = 1754, M = 96, R = W - M, INK = '#1E2A44', BLUE = '#33497A', LINKC = '#4F6BA5', GREY = '#5A6782', HAIR = '#DCE2EF', SOFT = '#EEF1F8', L = '\u2066', P = '\u2069';
  const nfm = new Intl.NumberFormat('he-IL'), nis = n => L + '₪' + nfm.format(Math.round(+n || 0)) + P, arr = a => (Array.isArray(a) ? a : []).filter(x => x && typeof x === 'object');
  const day = s => { const [y, m, d] = String(s || '').split('-').map(Number); return y && m && d ? new Date(y, m - 1, d) : null; };
  const dl = new Intl.DateTimeFormat('he-IL', {weekday:'long', day:'numeric', month:'long', year:'numeric'}), ds = new Intl.DateTimeFormat('he-IL', {day:'numeric', month:'numeric', year:'2-digit'});
  const key = t => { const [h, m] = String(t || '0:0').split(':').map(Number), v = (h || 0) * 60 + (m || 0); return v < 360 ? v + 1440 : v; };
  const PH = [['p12', 'שנה ומעלה לפני', 365], ['p9', '9 עד 12 חודשים לפני', 270], ['p6', '6 עד 9 חודשים לפני', 180], ['p3', '3 עד 6 חודשים לפני', 90], ['p1', 'חודש עד 3 חודשים לפני', 30], ['pm', 'החודש האחרון', 7], ['pw', 'השבוע האחרון', 0]];
  const CH = [['over', 'תמונת מצב'], ['budget', 'תקציב וספקים'], ['guests', 'רשימת מוזמנים'], ['tasks', 'משימות'], ['day', 'לו״ז יום החתונה']];
  const ST = {open:'מחפשים', talks:'בודקים הצעות', closed:'סגור'}, GS = {yes:'מגיעים', no:'לא מגיעים', pending:'עוד לא ענו'}, gst = g => g.status === 'yes' || g.status === 'no' ? g.status : 'pending';
  const GF = [['all', 'כולם'], ['yes', 'רק מי שמגיעים'], ['pending', 'רק מי שעוד לא ענו'], ['no', 'רק מי שלא מגיעים']];
  const TF = [['all', 'כל השלבים'], ['open', 'רק מה שעוד פתוח']].concat(PH.map(p => [p[0], p[1]]));
  const MF = [['yes', 'עם סכומים'], ['no', 'בלי סכומים, מתאים לשליחה לספקים']];
  const tel = p => { const n = String(p || '').replace(/[^\d+]/g, ''); return n.length >= 9 ? 'tel:' + n : ''; };

  /* דף אחד על קנבס אחד: כל עמוד שנגמר הופך לתמונה, כדי שגם רשימה ארוכה לא תמלא את הזיכרון של הטלפון */
  async function paper(o){
    const fam = o.font, c = document.createElement('canvas'), jp = [], pages = []; c.width = W; c.height = H; const x = c.getContext('2d'); let links = null, n = 0;
    try { await Promise.all(['300', '400', '600', '700'].map(w => document.fonts.load(w + ' 40px ' + fam, 'אבג'))); } catch (e) {}
    const logo = await new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = o.logo; });
    const k = {x, y:M, logo,
      font(w, s, col){ x.font = w + ' ' + s + 'px ' + fam; x.fillStyle = col; },
      flush(){ if (!links) return; x.textAlign = 'center'; k.font('400', 22, GREY); x.fillText('Before I Do Event · עמוד ' + n, W / 2, H - 48); const b = atob(c.toDataURL('image/jpeg', .9).split(',')[1]), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); if (!u.length) throw new Error('canvas'); jp.push(new Blob([u], {type:'image/jpeg'})); pages.push({links}); links = null; },
      page(){ k.flush(); n++; links = []; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.direction = 'rtl'; x.textAlign = 'right'; x.textBaseline = 'alphabetic'; k.y = M + 20; },
      room(h){ if (k.y + h <= H - 100) return false; k.page(); return true; },
      wrap(t, w){ return String(t).split('\n').flatMap(p => { const out = []; let l = ''; p.split(/\s+/).forEach(q => { while (x.measureText(q).width > w && q.length > 1) { let i = q.length; while (i > 1 && x.measureText(q.slice(0, i)).width > w) i--; if (l) { out.push(l); l = ''; } out.push(q.slice(0, i)); q = q.slice(i); } const n = l ? l + ' ' + q : q; if (x.measureText(n).width > w && l) { out.push(l); l = q; } else l = n; }); out.push(l); return out; }); },
      text(t, r, y, url, s){ x.textAlign = 'right'; x.fillText(t, r, y); if (url) links.push([r - x.measureText(t).width, y - s, r, y + s * .35, url]); },
      end(t, y){ x.textAlign = 'left'; x.fillText(t, M, y); x.textAlign = 'right'; },
      rule(col, h){ x.fillStyle = col || SOFT; x.fillRect(M, k.y, W - 2 * M, h || 2); },
      done(){ k.flush(); c.width = c.height = 0; return {jp, pages}; }};
    return k;
  }
  /* תא הוא רשימה של שורות: [טקסט, משקל, צבע, קישור] */
  function table(k, cols, rows, head){
    const S = 25, LH = 35, top = () => { if (!head) return; k.font('600', 22, GREY); let r = R; cols.forEach(c => { k.text(c.t, r, k.y); r -= c.w; }); k.y += 18; k.rule(HAIR); k.y += 40; };
    top();
    rows.forEach(row => {
      const cells = row.map((cell, i) => cell.filter(z => z && z[0]).flatMap(z => { k.font(z[1] || '400', S, INK); return k.wrap(z[0], cols[i].w - 18).map(t => [t, z[1] || '400', z[2] || INK, z[3]]); }));
      const max = Math.max(1, ...cells.map(c => c.length));
      if (k.room(Math.min(max, 20) * LH + 6)) top();
      for (let i = 0; i < max; i++) { if (i && k.room(LH)) top(); let r = R; cells.forEach((c, j) => { const z = c[i]; if (z) { k.font(z[1], S, z[3] ? LINKC : z[2]); k.text(z[0], r, k.y, z[3], S); } r -= cols[j].w; }); k.y += LH; }
      k.y -= 12; k.rule(); k.y += 40;
    });
  }
  function title(k, t, sub){ k.font('300', 48, INK); k.text(t, R, k.y + 34); k.y += 78; if (sub) { k.font('400', 26, GREY); k.wrap(sub, W - 2 * M).forEach(q => { k.text(q, R, k.y); k.y += 38; }); k.y += 8; } }
  function h3(k, t, end, need){ k.room(need || 150); k.y += 12; k.font('600', 32, BLUE); k.text(t, R, k.y); if (end) { k.font('400', 25, GREY); k.end(end, k.y); } k.y += 18; k.rule(HAIR); k.y += 42; }
  function kv(k, a, b){ k.font('600', 27, INK); const v = k.wrap(String(b), 560); k.font('400', 27, GREY); const t = k.wrap(String(a), W - 2 * M - 600), n = Math.max(v.length, t.length); k.room(n * 38 + 8); for (let i = 0; i < n; i++) { if (t[i]) { k.font('400', 27, GREY); k.text(t[i], R, k.y); } if (v[i]) { k.font('600', 27, INK); k.end(v[i], k.y); } k.y += 38; } k.y -= 14; k.rule(); k.y += 40; }
  function empty(k, t){ k.font('400', 27, GREY); k.text(t, R, k.y); k.y += 50; }
  function figs(k, a){ const w = (W - 2 * M) / a.length; a.forEach(([t, v], i) => { const r = R - i * w; k.font('400', 23, GREY); k.text(t, r, k.y); k.font('600', 36, INK); k.text(v, r, k.y + 48); }); k.y += 106; }

  function sums(s){
    const m = s.meta || {}, o = {planned:0, com:0, paid:0, owed:0, fore:0, closed:0, vend:0, yes:0, no:0, pending:0};
    arr(s.lines).forEach(l => { const pl = +l.planned || 0, pr = +l.price || 0, c = l.status === 'closed'; o.planned += pl; o.paid += +l.paid || 0; o.fore += pr > 0 ? pr : pl; if (c && pr > 0) { o.com += pr; o.owed += Math.max(pr - (+l.paid || 0), 0); } if (!l.reserve) { o.vend++; if (c) o.closed++; } });
    arr(s.guests).forEach(g => { o[gst(g)] += +g.count || 1; }); o.people = o.yes + o.no + o.pending; o.b = +m.budget || 0;
    const d = day(m.date), n = new Date(); o.left = d ? Math.round((d - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5) : null; if (o.left === -1 && n.getHours() < 6) o.left = 0;
    o.ci = PH.length - 1; if (o.left != null) for (let i = 0; i < PH.length; i++) if (o.left > PH[i][2]) { o.ci = i; break; }
    return o;
  }
  const of2 = (a, b) => a + ' מתוך ' + b, phI = t => Math.max(0, PH.findIndex(p => p[0] === t.ph));
  const DRAW = {
    over(k, s, v, o){
      const m = s.meta, c = sums(s), d = day(m.date), money = v.money !== 'no', T = arr(s.tasks), late = c.left >= 0 ? T.filter(t => !t.done && phI(t) < c.ci) : [];
      title(k, 'תמונת מצב');
      h3(k, 'החתונה'); kv(k, 'תאריך', d ? dl.format(d) : 'עוד לא נקבע'); if (m.time) kv(k, 'קבלת פנים', L + m.time + P); kv(k, 'מקום', m.venue || 'עוד לא נסגר'); if (c.left != null && c.left >= 0) { kv(k, 'ימים לחופה', c.left ? nfm.format(c.left) : 'היום'); kv(k, 'השלב', PH[c.ci][1]); }
      if (money) { h3(k, 'תקציב'); kv(k, 'תקציב כולל', c.b ? nis(c.b) : 'עוד לא נקבע'); kv(k, 'הצפי כרגע', nis(c.fore)); kv(k, 'סוכם עם ספקים', nis(c.com)); kv(k, 'שולם', nis(c.paid)); kv(k, 'נשאר לשלם לספקים שנסגרו', nis(c.owed)); if (c.b) kv(k, c.b < c.fore ? 'חריגה' : 'צפוי להישאר מהתקציב', nis(Math.abs(c.b - c.fore))); }
      h3(k, 'ספקים', of2(c.closed, c.vend) + ' סגורים'); arr(s.lines).filter(l => !l.reserve).forEach(l => kv(k, l.name || '', l.status === 'closed' && l.vendor ? l.vendor : ST[l.status] || ST.open));
      h3(k, 'מוזמנים'); kv(k, 'ברשימה', c.people ? nfm.format(c.people) : 'עוד אין'); if (c.people) { kv(k, 'מגיעים', nfm.format(c.yes)); kv(k, 'עוד לא ענו', nfm.format(c.pending)); kv(k, 'לא מגיעים', nfm.format(c.no)); } if (+m.guests) kv(k, 'הערכה', nfm.format(+m.guests));
      h3(k, 'משימות', of2(T.filter(t => t.done).length, T.length) + ' בוצעו'); if (late.length) { k.font('600', 27, INK); k.text('להשלים קודם', R, k.y); k.y += 42; late.forEach(t => { k.font('400', 27, INK); k.wrap(o.fem(t.t || ''), W - 2 * M).forEach(q => { k.room(40); k.font('400', 27, INK); k.text(q, R, k.y); k.y += 40; }); }); } else empty(k, 'אין משימות שנשארו מאחור.');
    },
    budget(k, s, v){
      const c = sums(s), money = v.money !== 'no', Q = arr(s.lines), D = (n, w) => [[+n > 0 ? nis(n) : '', w]];
      title(k, money ? 'תקציב וספקים' : 'ספקים', of2(c.closed, c.vend) + ' ספקים סגורים');
      if (money) {
        k.y += 10; figs(k, [['תקציב כולל', c.b ? nis(c.b) : 'עוד לא נקבע'], ['סוכם עם ספקים', nis(c.com)], ['שולם', nis(c.paid)], ['נשאר לשלם', nis(c.owed)]]);
        table(k, [{t:'סעיף', w:340}, {t:'סטטוס', w:172}, {t:'מתוכנן', w:134}, {t:'מחיר', w:134}, {t:'שולם', w:134}, {t:'נשאר', w:134}],
          Q.map(l => [[[l.name || '', '600'], [l.vendor], [l.phone && L + l.phone + P, '400', INK, tel(l.phone)], [l.note, '400', GREY]], [[l.reserve ? 'כסף בצד' : ST[l.status] || ST.open, '400', GREY]], D(l.planned), D(l.price), D(l.paid), l.status === 'closed' && +l.price > 0 ? [[nis(Math.max(l.price - (+l.paid || 0), 0))]] : []])
            .concat([[[['סה״כ', '700']], [], D(c.planned, '700'), D(Q.reduce((a, l) => a + (+l.price || 0), 0), '700'), D(c.paid, '700'), D(c.owed, '700')]]), true);
      } else { k.y += 20; table(k, [{t:'סעיף', w:320}, {t:'ספק', w:320}, {t:'טלפון', w:220}, {t:'סטטוס', w:188}], Q.filter(l => !l.reserve).map(l => [[[l.name || '', '600']], [[l.vendor]], [[l.phone && L + l.phone + P, '400', INK, tel(l.phone)]], [[ST[l.status] || ST.open, '400', GREY]]]), true); }
    },
    guests(k, s, v){
      const m = s.meta, c = sums(s), f = v.gf || 'all', sd = g => g.side === 'bride' ? 'הצד של ' + (m.a || '') : g.side === 'groom' ? 'הצד של ' + (m.b || '') : 'משותף';
      const G = arr(s.guests).filter(g => f === 'all' || gst(g) === f).sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'he')), n = G.reduce((a, g) => a + (+g.count || 1), 0);
      title(k, 'רשימת מוזמנים', f === 'all' ? '' : GS[f] + ': ' + (n === 1 ? 'אורח אחד' : nfm.format(n) + ' אורחים'));
      if (!G.length) return empty(k, f === 'all' ? 'עוד אין מוזמנים ברשימה.' : 'אין כרגע מוזמנים בסימון הזה.');
      k.y += 10; if (f === 'all') figs(k, [['ברשימה', nfm.format(c.people)], ['מגיעים', nfm.format(c.yes)], ['עוד לא ענו', nfm.format(c.pending)], ['לא מגיעים', nfm.format(c.no)]]);
      table(k, [{t:'שם', w:370}, {t:'צד', w:220}, {t:'כמה', w:90}, {t:'אישור הגעה', w:168}, {t:'טלפון', w:200}], G.map(g => [[[g.name || '', '600']], [[sd(g), '400', GREY]], [[String(+g.count || 1)]], [[GS[gst(g)], gst(g) === 'yes' ? '600' : '400', gst(g) === 'yes' ? INK : GREY]], [[g.phone && L + g.phone + P, '400', INK, tel(g.phone)]]]), true);
    },
    tasks(k, s, v, o){
      const f = v.tp || 'all', d = day(s.meta.date), one = PH.find(p => p[0] === f), T = arr(s.tasks).filter(t => f === 'all' || (f === 'open' ? !t.done : PH[phI(t)][0] === f)), all = arr(s.tasks); let any = false;
      title(k, 'משימות', one ? '' : of2(all.filter(t => t.done).length, all.length) + ' בוצעו' + (f === 'open' ? '. כאן רק מה שעוד פתוח.' : ''));
      PH.forEach((p, i) => {
        const ts = T.filter(t => phI(t) === i); if (!ts.length) return; any = true;
        let due = ''; if (d) { const q = new Date(d); q.setDate(q.getDate() - Math.max(p[2], 1)); due = 'עד ' + ds.format(q); }
        h3(k, p[1], due, 190);
        ts.forEach(t => {
          k.font(t.done ? '400' : '600', 28, INK); const a = k.wrap(o.fem(t.t || ''), W - 2 * M - 56); k.font('400', 25, GREY); const b = [t.who, t.note].filter(Boolean).flatMap(q => k.wrap(q, W - 2 * M - 56)); k.room(Math.min(a.length + b.length, 12) * 40 + 16);
          const x = k.x, y = k.y; x.lineWidth = 3; x.strokeStyle = LINKC; x.fillStyle = LINKC; x.beginPath(); if (x.roundRect) x.roundRect(R - 28, y - 25, 28, 28, 8); else x.arc(R - 14, y - 11, 14, 0, 7); if (t.done) x.fill(); else x.stroke();
          if (t.done) { x.strokeStyle = '#fff'; x.lineWidth = 4; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(R - 21, y - 11); x.lineTo(R - 16, y - 6); x.lineTo(R - 7, y - 17); x.stroke(); }
          a.forEach(q => { k.room(40); k.font(t.done ? '400' : '600', 28, t.done ? GREY : INK); k.text(q, R - 48, k.y); k.y += 40; });
          b.forEach(q => { k.room(36); k.font('400', 25, GREY); k.text(q, R - 48, k.y); k.y += 36; });
          if (t.phone) { k.room(36); k.font('400', 25, LINKC); k.text(L + t.phone + P, R - 48, k.y, tel(t.phone), 25); k.y += 36; }
          k.y += 12;
        });
      });
      if (!any) empty(k, f === 'open' ? 'הכול בוצע.' : 'אין משימות בשלב הזה.');
    },
    day(k, s, v, o){
      const m = s.meta, Q = arr(s.schedule).slice().sort((a, b) => key(a.time) - key(b.time)), sd = w => w === 'bride' ? m.a : w === 'groom' ? m.b : '';
      title(k, 'לו״ז יום החתונה'); if (!Q.length) return empty(k, 'הלו״ז עוד ריק.'); k.y += 14;
      table(k, [{w:150}, {w:W - 2 * M - 150}], Q.map(r => [[[L + (r.time || '') + P, '700', BLUE]], [[(r.title || '') + (sd(r.w) ? ' (' + sd(r.w) + ')' : ''), /חופה/.test(r.title) ? '700' : '600']].concat(o.det(r).map(z => [z[0], '400', GREY, z[1]]))]), false);
    }
  };
  /* v: {ch:[פרקים], money, gf, tp} */
  async function make(s, v, o){
    o = Object.assign({fem:t => t, det:r => [r.info, r.note].filter(Boolean).map(t => [t, ''])}, o); s = Object.assign({}, s, {meta:s.meta || {}});
    const k = await paper(o), m = s.meta, ch = CH.filter(c => v.ch.includes(c[0])), one = ch.length === 1, d = day(m.date), nm = (m.a || '') + ' ו' + (m.b || '');
    k.page(); if (k.logo) k.x.drawImage(k.logo, M, M - 30, 120, 120 * k.logo.height / k.logo.width);
    k.font('600', 40, BLUE); k.wrap(nm, W - 2 * M - 160).forEach(q => { k.text(q, R, k.y + 10); k.y += 50; });
    k.font('400', 27, GREY); k.wrap([d && dl.format(d), m.venue].filter(Boolean).join(' · '), W - 2 * M - 160).forEach(q => { k.text(q, R, k.y + 6); k.y += 40; }); k.text('נכון ל-' + ds.format(new Date()), R, k.y + 6);
    k.y = Math.max(k.y + 50, M + 160); k.rule(HAIR); k.y += 50;
    ch.forEach((c, i) => { if (i) k.page(); DRAW[c[0]](k, s, v, o); });
    const r = k.done(), what = one ? (ch[0][0] === 'budget' && v.money === 'no' ? 'ספקים' : ch[0][1]) : ch.length === CH.length ? 'תיק החתונה' : ch.map(c => c[1]).join(', '), name = what + ' - ' + nm, blob = await file(r.jp, r.pages, W, H, name);
    return {what, name, jp:r.jp, file:new File([blob], name.replace(/[^\u0590-\u05FFA-Za-z0-9 _-]/g, '').slice(0, 90) + '.pdf', {type:'application/pdf'})};
  }
  /* PDF מינימלי: כל עמוד הוא תמונה, והטלפונים והכתובות לחיצים */
  async function file(jp, pages, W, H, title){
    const enc = new TextEncoder(), parts = [], at = []; let len = 0; const add = b => { b = typeof b === 'string' ? enc.encode(b) : b; parts.push(b); len += b.length; };
    const pw = 595.28, ph = 841.89, k = pw / W, obj = (n, body, bin) => { at[n] = len; add(n + ' 0 obj\n' + body); if (bin) { add('\nstream\n'); add(bin); add('\nendstream'); } add('\nendobj\n'); };
    const hex = t => 'FEFF' + [...Array(t.length).keys()].map(i => t.charCodeAt(i).toString(16).padStart(4, '0')).join('').toUpperCase(), uri = u => u.replace(/[\\()]/g, c => '\\' + c);
    add('%PDF-1.4\n'); const base = i => 4 + i * 3;
    obj(1, '<< /Type /Catalog /Pages 2 0 R /Lang (he) /ViewerPreferences << /Direction /R2L >> >>');
    obj(2, '<< /Type /Pages /Count ' + pages.length + ' /Kids [' + pages.map((_, i) => base(i) + ' 0 R').join(' ') + '] >>');
    obj(3, '<< /Title <' + hex(title) + '> /Producer (Before I Do) >>');
    for (let i = 0; i < pages.length; i++) {
      const b = base(i), img = new Uint8Array(await jp[i].arrayBuffer()), cont = enc.encode('q ' + pw + ' 0 0 ' + ph + ' 0 0 cm /I Do Q');
      obj(b, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pw + ' ' + ph + '] /Resources << /XObject << /I ' + (b + 2) + ' 0 R >> >> /Contents ' + (b + 1) + ' 0 R /Annots [' + pages[i].links.map(l => '<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [' + [l[0] * k, ph - l[3] * k, l[2] * k, ph - l[1] * k].map(n => n.toFixed(1)).join(' ') + '] /A << /S /URI /URI (' + uri(l[4]) + ') >> >>').join(' ') + '] >>');
      obj(b + 1, '<< /Length ' + cont.length + ' >>', cont);
      obj(b + 2, '<< /Type /XObject /Subtype /Image /Width ' + W + ' /Height ' + H + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + img.length + ' >>', img);
    }
    const n = 4 + pages.length * 3, xr = len; add('xref\n0 ' + n + '\n0000000000 65535 f \n'); for (let i = 1; i < n; i++) add(String(at[i]).padStart(10, '0') + ' 00000 n \n');
    add('trailer\n<< /Size ' + n + ' /Root 1 0 R /Info 3 0 R >>\nstartxref\n' + xr + '\n%%EOF');
    return new Blob(parts, {type:'application/pdf'});
  }
  return {make, file, CH, GF, TF, MF};
})();
/* BOOK:end */
