/* דף פגישה: המפיק של המערכת כותב בפגישה עם זוג, והדברים הופכים למשימות.
   הדף פרטי למפיק (couple_meetings). מה שהזוג רואה הוא עותק נפרד שהמסד בונה (couple_meeting_shares),
   ורק ממה שסומן במפורש כלא פרטי. הקובץ הזה נטען רק בעמוד המפיק. */
(function () {
'use strict';
/* k הוא המזהה הקבוע של השאלה. אפשר לשנות ניסוח ולהוסיף שאלות, לא לשנות או למחזר מזהה.
   t: משימות מוצעות [מי, מה, כמה ימים לפני החתונה]. c = Claude, b = ברק, z = הזוג. p: פרטי כברירת מחדל */
var Q = [
  [
    {"k": "h1", "q": "איך הכרתם, וכמה זמן אתם ביחד?", "w": "פותח את השיחה, ועוזר לרב ולברכות.", "t": [], "p": 0},
    {"k": "h2", "q": "איך נראה היום המושלם? כל אחד בנפרד", "w": "לכתוב שתי תשובות. ההבדל ביניהן הוא העבודה שלך.", "t": [["c", "להכין דף כיוון לעיצוב ולמוזיקה"]], "p": 0},
    {"k": "h3", "q": "מתי, ואילו תאריכים בטוח לא?", "w": "ימים בשבוע, חגים, נסיעות וחתונות במשפחה.", "t": [["c", "לסמן ביומן תאריכים אפשריים וחסומים"]], "p": 0},
    {"k": "h4", "q": "כמה מוזמנים, ולכמה נוח לכם להתחייב?", "w": "אלה שני מספרים שונים.", "t": [["z", "להתחיל רשימת מוזמנים"]], "p": 0},
    {"k": "h5", "q": "אילו מקומות ראיתם, ומה פסלתם?", "w": "אזור, גן או אולם, חופה בחוץ, תוכנית לגשם.", "t": [["c", "להכין השוואת מקומות"], ["b", "לתאם סיורים במקומות"]], "p": 0},
    {"k": "h6", "q": "מה התקציב, ומי עוזר?", "w": "מסגרת, ומה הכי חשוב לכם בתוכה.", "t": [["c", "לחלק את התקציב לפי ספקים"]], "p": 0},
    {"k": "h7", "q": "איך ייראה הטקס, ומי עורך אותו?", "w": "רב, עורך טקס או בן משפחה.", "t": [["b", "להמליץ על רב או עורך טקס"]], "p": 0},
    {"k": "h8", "q": "במה אתם רוצים אותי, ומה לבד?", "w": "סגירת ספקים, ליווי, יום האירוע.", "t": [["b", "לשלוח הצעה לפי מה שסוכם"]], "p": 0},
    {"k": "h0", "q": "עוד משהו שעלה?", "w": "כל מה שלא נכנס לשאלה אחרת.", "t": [], "p": 0}
  ],
  [
    {"k": "v1", "q": "מי כבר סגור, ומי עוד פתוח?", "w": "מקום, צילום, DJ, עיצוב, שיער ואיפור, רב, אישורי הגעה.", "t": [["c", "לעדכן את טבלת הספקים"], ["b", "להמליץ על ספקים שחסרים"]], "p": 0},
    {"k": "v2", "q": "לכל ספק: מה שולם, מה נשאר, ומי משלם?", "w": "גם מתי ואיך: העברה, צ׳ק או מזומן.", "t": [["c", "לבנות לוח תשלומים"], ["z", "להעלות את החוזים"]], "p": 0},
    {"k": "v3", "q": "עד איזו שעה כל ספק נשאר?", "w": "צלמים, שיער ואיפור, אטרקציות.", "t": [["c", "לבדוק שעות מול החוזים"]], "p": 0},
    {"k": "v4", "q": "איזו מוזיקה מרימה אתכם, ומה לא מנגנים?", "w": "גם מוזיקה של עדות, ובאיזה חלק של הערב.", "t": [["c", "להכין דף ל-DJ"], ["z", "לשלוח שירי חובה ושירים אסורים"]], "p": 0},
    {"k": "v5", "q": "איפה מתארגנים, ומי נמצא שם?", "w": "כתובת מדויקת, שעה ומי עוד צריך איפור.", "t": [["c", "לחשב זמני נסיעה ללו״ז"]], "p": 0},
    {"k": "v6", "q": "האלכוהול של המקום או שלכם?", "w": "מי קונה, מי מביא, ומה אפשר להחזיר.", "t": [["c", "לחשב כמויות אלכוהול"]], "p": 0},
    {"k": "v7", "q": "מי מהאורחים צריך משהו מיוחד?", "w": "נגישות, שפה, כשרות, אלרגיה, הסעה.", "t": [["b", "לעדכן את המקום במנות מיוחדות"]], "p": 0},
    {"k": "v0", "q": "עוד משהו שעלה?", "w": "כל מה שלא נכנס לשאלה אחרת.", "t": [], "p": 0}
  ],
  [
    {"k": "d1", "q": "כמה אישרו, ועד מתי אפשר לשנות התחייבות?", "w": "כולל רזרבות, ילדים ומתי סופרים.", "t": [["c", "להזכיר לפני המועד האחרון לשינוי", 14], ["b", "לסגור מספר סופי עם המקום", 7]], "p": 0},
    {"k": "d2", "q": "מי נכנס לחופה, באיזה סדר ועם איזה שיר?", "w": "חתן, כלה, אחים, ילדים, ומי מחזיק טבעות.", "t": [["c", "לכתוב סדר כניסה ל-DJ ולצלמים"], ["z", "לסגור שיר לשבירת הכוס", 14]], "p": 0},
    {"k": "d3", "q": "מי עומד בחופה, ולמי צריך כיסא?", "w": "שורה ראשונה, שלטי ״שמור״, סבא וסבתא.", "t": [["c", "להכין שלטי ״שמור״ להדפסה", 7]], "p": 0},
    {"k": "d4", "q": "יש משהו במשפחה שחשוב שאדע?", "w": "מי לא יושב עם מי, מצב רפואי, מישהו שחסר.", "t": [["b", "לתדרך את מנהל האירוע בעל פה", 1]], "p": 1},
    {"k": "d5", "q": "מסתובבים בקבלת הפנים? עוברים בין שולחנות?", "w": "כל אחד בנפרד. אילו שולחנות חייבים.", "t": [["z", "לשלוח את מספרי השולחנות החשובים", 5]], "p": 0},
    {"k": "d6", "q": "מתי מחליפים לוק, ומה קורה בזמן הזה?", "w": "שמלה, שיער, אוכל לזוג.", "t": [["c", "לעדכן את הלו״ז בזמני ההחלפה"]], "p": 0},
    {"k": "d7", "q": "הפתעות, ברכות וסרטונים: כן או לא?", "w": "ומי מאשר אם מישהו פונה באמצע הערב.", "t": [["b", "לעדכן DJ ומנהל אירוע מה מאושר", 5]], "p": 0},
    {"k": "d8", "q": "אם משהו משתבש, לספר לכם?", "w": "או לפתור לבד. ולמי פונים קודם.", "t": [["c", "לכתוב בראש התיק למי פונים"]], "p": 0},
    {"k": "d9", "q": "מה כל אחד שותה, ומה לא אוכלים?", "w": "כולל אוכל לפני החופה.", "t": [["b", "לסגור אוכל לזוג בחדר", 3]], "p": 0},
    {"k": "d0", "q": "עוד משהו שעלה?", "w": "כל מה שלא נכנס לשאלה אחרת.", "t": [], "p": 0}
  ],
  [
    {"k": "w1", "q": "אילו מעטפות מזומן יש, ומי מחזיק?", "w": "סכום ושם על כל מעטפה, כולל טיפים.", "t": [["c", "להכין רשימת מעטפות"], ["z", "להביא מעטפות מסומנות", 1]], "p": 0},
    {"k": "w2", "q": "מי המלווים, ומה הטלפון שלהם?", "w": "אחד לכל צד, וגם מי נוהג.", "t": [["b", "לתדרך את המלווים", 2]], "p": 0},
    {"k": "w3", "q": "מה מביאים לאולם, ולאן כל דבר הולך?", "w": "כניסה, בר, רחבה, שירותים, מתנות.", "t": [["c", "להכין רשימת ציוד לפי מיקום"], ["z", "להעביר ציוד לאולם", 1]], "p": 0},
    {"k": "w4", "q": "כל השירים והזמנים סגורים?", "w": "עוברים יחד על הלו״ז, שורה אחרי שורה.", "t": [["c", "לבדוק סתירות בתיק האירוע"], ["b", "להתקשר לכל הספקים", 4]], "p": 0},
    {"k": "w5", "q": "מה עושים אם יורד גשם או חם מאוד?", "w": "מי מחליט, ועד איזו שעה.", "t": [["b", "לסגור תוכנית חלופית עם המקום", 5]], "p": 0},
    {"k": "w6", "q": "מה חייב להיות בחופה?", "w": "טבעות, כתובה, טלית, כוס, יין ואישורים לרב.", "t": [["c", "להכין רשימת חופה לבדיקה"]], "p": 0},
    {"k": "w7", "q": "עם מי חייבים להצטלם?", "w": "משפחה, חברים מחו״ל, סבא וסבתא.", "t": [["c", "להכין רשימה לצלמים"]], "p": 0},
    {"k": "w8", "q": "מי לוקח מתנות וציוד בסוף הלילה?", "w": "וגם איך אתם חוזרים.", "t": [["z", "לבחור מי אחראי בסוף הערב", 3]], "p": 0},
    {"k": "w0", "q": "עוד משהו שעלה?", "w": "כל מה שלא נכנס לשאלה אחרת.", "t": [], "p": 0}
  ]
];
var ST = [['היכרות', 'פגישה ראשונה'], ['ספקים', 'מי סגור ומי לא'], ['פרטים', 'חופה, משפחה, לו״ז'], ['שבוע אחרון', 'סגירת קצוות']];
var OWN = [['c', 'Claude', 'Claude לוקח'], ['b', 'ברק', 'שלך'], ['z', 'הזוג', 'של הזוג']];
var DRAFT = 'bid-meet-draft', COLS = 'id,couple_id,couple_name,stage,notes,tasks,shared,ended_at,created_at,updated_at,rev';
var sb, uid, H, el, main, meets = null, S = null, box = {};
var dirty = {}, timer = 0, busy = null, bad = false, fails = 0;

function uuid() { if (crypto.randomUUID) return crypto.randomUUID(); var b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; var h = [].map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20); }
function iso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function day(s) { var d = H.pdate(s); return d ? new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'numeric', year: 'numeric' }).format(d) : ''; }
function long(s) { var d = H.pdate(s); return d ? new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric' }).format(d) : ''; }
function btn(t, f, cls) { var b = el('button', cls || 'back', t); b.type = 'button'; b.addEventListener('click', f); return b; }
function couples() { return H.rows().filter(function (r) { return r.meta && (r.meta.a || r.meta.b); }); }
function couple(id) { return couples().filter(function (r) { return r.owner_id === id; })[0] || null; }
function nameOf(m) { var r = m.couple_id && couple(m.couple_id); return r ? H.who(r.meta) : m.couple_name || 'בלי שם'; }
function clone(x) { return JSON.parse(JSON.stringify(x)); }
function isP(k) { var n = S.notes[k]; if (n) return n.p !== false; var x = quest(k); return !!(x && x.p); }
function quest(k) { for (var i = 0; i < Q.length; i++) for (var j = 0; j < Q[i].length; j++) if (Q[i][j].k === k) return Q[i][j]; return null; }
function order(k) { for (var i = 0; i < Q.length; i++) for (var j = 0; j < Q[i].length; j++) if (Q[i][j].k === k) return i * 100 + j; return 999; }
/* כל תשובה נשמרת עם הנוסח שנשאל, ועם סימון מפורש אם היא פרטית */
function note(k) { if (!S.notes[k]) { var x = quest(k); S.notes[k] = { q: x ? x.q : '', a: '', p: !!(x && x.p), o: order(k) }; } return S.notes[k]; }
function due(b) {
  var r = S.couple_id && couple(S.couple_id), d = r && H.pdate(r.meta.date); if (b == null || !d) return '';
  d.setDate(d.getDate() - b); var n = new Date(); n.setHours(0, 0, 0, 0); return iso(d < n ? n : d);
}

/* ---------- שמירה ---------- */
function anyDirty() { return !!Object.keys(dirty).length; }
function touch(key) { dirty[key] = 1; keep(); paintSave(); clearTimeout(timer); timer = setTimeout(save, 700); }
/* עותק במכשיר רק עד שהשמירה מצליחה, כדי שניתוק באמצע פגישה לא יאבד כלום */
function keep() { try { localStorage.setItem(DRAFT, JSON.stringify({ uid: uid, S: S, dirty: dirty })); } catch (e) {} }
function forget() { try { localStorage.removeItem(DRAFT); } catch (e) {} }
function body() { return { couple_id: S.couple_id, couple_name: S.couple_name, stage: S.stage, notes: S.notes, tasks: S.tasks, shared: S.shared, ended_at: S.ended_at }; }
function overlay(srv, mine, d) {
  var o = clone(srv);
  Object.keys(d).forEach(function (k) {
    var a = k.slice(0, 2), id = k.slice(2);
    if (a === 'n:') o.notes[id] = mine.notes[id];
    else if (a === 't:') {
      var t = mine.tasks.filter(function (x) { return x.id === id; })[0], i = o.tasks.map(function (x) { return x.id; }).indexOf(id);
      if (!t) { if (i >= 0) o.tasks.splice(i, 1); } else if (i >= 0) { if (o.tasks[i].r && !t.r) t = Object.assign({}, t, { r: o.tasks[i].r }); o.tasks[i] = t; } else o.tasks.push(t);
    } else o[k] = mine[k];
  });
  return o;
}
function save() {
  clearTimeout(timer);
  if (busy) return busy.then(function () { return anyDirty() ? save() : true; });
  if (!S || !anyDirty()) return Promise.resolve(true);
  var cur = S, d = dirty, q; dirty = {};
  if (!cur.rev) q = sb.from('couple_meetings').insert(Object.assign({ id: cur.id }, body())).select(COLS);
  else q = sb.from('couple_meetings').update(body()).eq('id', cur.id).eq('rev', cur.rev).select(COLS);
  busy = Promise.resolve(q).then(function (r) {
    /* ההכנסה הצליחה בפעם הקודמת והתשובה אבדה: ממשיכים כעדכון */
    if (r.error && r.error.code === '23505' && !cur.rev) return again(cur, d);
    if (r.error) throw r.error;
    if (!r.data || !r.data.length) return again(cur, d);
    done(cur, r.data[0]); return true;
  }).then(function (ok) { bad = false; fails = 0; busy = null; if (!anyDirty()) forget(); else { keep(); timer = setTimeout(save, 300); } paintSave(); return ok; },
  function (e) {
    busy = null; Object.keys(d).forEach(function (k) { dirty[k] = 1; }); bad = e && e.code === 'gone' ? 'gone' : true; fails++; keep(); paintSave();
    if (bad !== 'gone') timer = setTimeout(save, Math.min(30000, 2000 * fails)); return false;
  });
  return busy;
}
/* נשמר בינתיים ממכשיר אחר, או ש-Claude הוסיף תוצאה: מחברים ומנסים שוב */
function again(cur, d) {
  return Promise.resolve(sb.from('couple_meetings').select(COLS).eq('id', cur.id).maybeSingle()).then(function (r) {
    if (r.error) throw r.error; if (!r.data) { var e = new Error('gone'); e.code = 'gone'; throw e; }
    var all = Object.assign({}, d, dirty), m = overlay(r.data, cur, all);
    Object.keys(m).forEach(function (k) { cur[k] = m[k]; });
    return Promise.resolve(sb.from('couple_meetings').update({ couple_id: m.couple_id, couple_name: m.couple_name, stage: m.stage, notes: m.notes, tasks: m.tasks, shared: m.shared, ended_at: m.ended_at }).eq('id', cur.id).eq('rev', r.data.rev).select(COLS)).then(function (z) {
      if (z.error) throw z.error; if (!z.data || !z.data.length) throw new Error('conflict');
      done(cur, z.data[0]); if (S === cur && box.root) { tasksDraw(); preview(); } return true;
    });
  });
}
function done(cur, r) {
  cur.rev = r.rev; cur.updated_at = r.updated_at; cur.created_at = r.created_at; if (!dirty.ended_at) cur.ended_at = r.ended_at;
  put(clone(Object.assign({}, r)));
  if (S === cur && location.hash === '#meet') { history.replaceState(history.state, '', '#meet=' + cur.id); }
  if (S === cur && box.del) box.del.hidden = false;
}
function put(r) { meets = (meets || []).filter(function (x) { return x.id !== r.id; }); meets.unshift(r); }
function paintSave() { if (!box.save) return; box.save.textContent = bad === 'gone' ? 'הפגישה נמחקה ממכשיר אחר, ולכן השינוי לא נשמר' : bad ? 'לא נשמר עדיין. מנסים שוב, אל תסגור את הדף' : anyDirty() || busy ? 'שומרים' : S && S.rev ? 'הכול נשמר' : ''; box.save.classList.toggle('bad', !!bad); }
window.addEventListener('beforeunload', function (e) { if (anyDirty() || busy) { save(); e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden' && anyDirty()) save(); });
window.addEventListener('online', function () { if (anyDirty()) save(); });

/* ---------- הדף ---------- */
function blank(c) { var r = c && couple(c); return { id: uuid(), rev: 0, couple_id: r ? r.owner_id : null, couple_name: r ? H.who(r.meta) : '', stage: r ? guess(r) : 0, notes: {}, tasks: [], shared: false, ended_at: null }; }
function guess(r) { var n = H.daysTo(r.meta.date); return n == null || n > 270 ? 0 : n > 60 ? 1 : n > 14 ? 2 : 3; }
function page(id, forCouple) {
  if (S && S.rev && S.id !== id && anyDirty()) save();
  if (id) {
    if (!S || S.id !== id) { var m = (meets || []).filter(function (x) { return x.id === id; })[0]; if (!m) return false; S = clone(m); dirty = {}; bad = false; }
  } else if (!S || S.rev || forCouple !== undefined) { S = blank(forCouple); dirty = {}; bad = false; }
  if (!box.open || box.openFor !== S.id) { box = { open: null, openFor: S.id, fresh: !S.couple_name }; box.open = first(); }
  draw(); return true;
}
function first() { var a = Q[S.stage]; for (var i = 0; i < a.length; i++) if (!((S.notes[a[i].k] || {}).a || '').trim()) return i; return 0; }
function draw() {
  main.textContent = ''; window.scrollTo(0, 0);
  var root = box.root = el('div', 'mt'); main.appendChild(root);
  var top = el('div', 'mt-top'); top.appendChild(btn('חזרה', function () { leaveTo(); })); box.save = el('span', 'mt-save'); box.save.setAttribute('role', 'status'); top.appendChild(box.save); root.appendChild(top);
  var hero = el('section', 'mt-hero'), h = el('h1'), l = el('label', '', 'דף פגישה. עם מי נפגשים?'); l.htmlFor = 'mtWho'; h.appendChild(l); hero.appendChild(h);
  var w = box.who = el('input'); w.id = 'mtWho'; w.autocomplete = 'off'; w.maxLength = 120; w.placeholder = 'שמות הזוג'; w.value = S.couple_name; hero.appendChild(w);
  w.addEventListener('input', function () {
    S.couple_name = w.value; if (S.couple_id) { S.couple_id = null; touch('couple_id'); if (S.shared) { S.shared = false; touch('shared'); } }
    box.fresh = true; touch('couple_name'); found(); share(); preview();
  });
  box.found = el('div', 'mt-found'); box.found.setAttribute('aria-live', 'polite'); hero.appendChild(box.found);
  var sh = el('div', 'mt-share'), seg = el('div', 'mt-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'מי רואה את הדף');
  box.s0 = btn('רק אני', function () { if (!S.shared) return; S.shared = false; touch('shared'); share(); preview(); H.say('הדף שוב פרטי. הזוג לא רואה אותו.'); }, 'x'); box.s1 = btn('', askShare, 'x'); box.s0.id = 'mtOnly'; box.s1.id = 'mtShare';
  seg.appendChild(box.s0); seg.appendChild(box.s1); sh.appendChild(seg); box.sn = el('span'); sh.appendChild(box.sn); hero.appendChild(sh); root.appendChild(hero);
  box.nav = el('div', 'mt-nav'); box.nav.setAttribute('role', 'group'); box.nav.setAttribute('aria-label', 'סוג הפגישה'); root.appendChild(box.nav);
  var work = el('div', 'mt-work'); box.qs = el('section', 'mt-card'); box.qs.setAttribute('aria-label', 'שאלות'); work.appendChild(box.qs);
  var out = el('aside', 'mt-card mt-out'); out.appendChild(el('h2', '', 'משימות מהפגישה')); box.tasks = el('div'); out.appendChild(box.tasks);
  box.end = btn('', function () {
    if (!S.couple_name.trim()) { box.who.focus(); H.say('חסר שם של זוג'); box.endSay.textContent = 'קודם כותבים למעלה את שם הזוג.'; return; }
    S.ended_at = new Date().toISOString(); touch('ended_at'); box.endSay.textContent = 'שומרים';
    save().then(function (ok) { box.endSay.textContent = ok ? 'הפגישה נשמרה, והמשימות שלך ברשימה בעמוד הראשי. Claude יעבור עליה במעבר הקרוב.' : 'עוד לא נשמר. ננסה שוב לבד.'; endBtn(); });
  }, 'back pri'); box.end.id = 'mtEnd'; box.endSay = el('p', 'mt-m'); box.endSay.setAttribute('role', 'status');
  out.appendChild(box.end); out.appendChild(box.endSay); work.appendChild(out); root.appendChild(work);
  var pv = el('section', 'mt-card'); box.pt = el('h2'); pv.appendChild(box.pt); box.pv = el('div', 'mt-pv'); pv.appendChild(box.pv); box.hid = el('p', 'mt-m'); pv.appendChild(box.hid); root.appendChild(pv);
  box.del = btn('מחיקת הפגישה', askDelete); box.del.id = 'mtDel'; box.del.hidden = !S.rev; root.appendChild(box.del);
  found(); share(); navDraw(); qsDraw(); tasksDraw(); preview(); endBtn(); paintSave();
}
function endBtn() { box.end.textContent = S.ended_at ? 'סיום ושמירה שוב' : 'סיום פגישה'; }
function leaveTo() { save(); if (history.state && history.state.o) history.back(); else { history.replaceState(null, '', location.pathname); H.route(); } }
function pick(r) {
  S.couple_id = r.owner_id; S.couple_name = H.who(r.meta); box.who.value = S.couple_name; box.fresh = false;
  touch('couple_id'); touch('couple_name');
  if (!Object.keys(S.notes).length) { S.stage = guess(r); touch('stage'); box.open = first(); }
  /* מועדים למשימות שנוספו לפני שבחרו זוג */
  S.tasks.forEach(function (t) { if (!t.due && t.b != null) { t.due = due(t.b); touch('t:' + t.id); } });
  found(); share(); navDraw(); qsDraw(); tasksDraw(); preview();
}
function found() {
  var f = box.found, r = S.couple_id && couple(S.couple_id), v = S.couple_name.trim(); f.textContent = '';
  if (r) { var n = H.daysTo(r.meta.date); f.appendChild(el('b', '', [long(r.meta.date) || 'עוד אין תאריך', r.meta.venue].filter(Boolean).join(', '))); if (n != null) f.appendChild(el('div', '', n < 0 ? 'אחרי החתונה' : 'החתונה ' + H.inDays(n))); return; }
  if (S.couple_id) { f.appendChild(el('div', '', 'הזוג הפסיק לשתף את הדשבורד. מה שכתבת נשאר כאן.')); return; }
  var all = couples(), words = v.split(/\s+/).map(function (x) { return x.replace(/^ו(?=.{2,})/, ''); }).filter(Boolean);
  var m = all.filter(function (x) { var t = H.who(x.meta); return !words.length || t.indexOf(v) >= 0 || words.every(function (y) { return t.indexOf(y) >= 0; }); }).slice(0, 6);
  f.appendChild(el('div', '', !v ? (m.length ? 'כותבים שם, או בוחרים:' : 'כותבים את שמות הזוג.') : m.length > 1 ? 'יש יותר מזוג אחד שמתאים. מי מהם?' : m.length ? 'הכוונה אליהם?' : 'זוג בלי דשבורד משותף. הכול נשמר, ואפשר לחבר אותו אחר כך.'));
  var q = el('div', 'mt-r'); m.forEach(function (x) { var b = btn('', function () { pick(x); }); b.appendChild(el('b', '', H.who(x.meta))); b.appendChild(document.createTextNode([day(x.meta.date) || 'עוד אין תאריך', x.meta.venue].filter(Boolean).join(', '))); q.appendChild(b); }); if (m.length) f.appendChild(q);
}
function share() {
  var ok = !!(S.couple_id && couple(S.couple_id)); box.s0.setAttribute('aria-pressed', String(!S.shared)); box.s1.setAttribute('aria-pressed', String(!!S.shared)); box.s1.disabled = !ok && !S.shared;
  box.s1.textContent = S.shared ? 'משותף עם הזוג' : 'לשתף עם הזוג';
  box.sn.textContent = S.shared ? 'הזוג רואה את הסיכום והמשימות שלו, לצפייה בלבד.' : ok ? 'הזוג לא רואה את הדף.' : 'אפשר לשתף אחרי שבוחרים זוג עם דשבורד משותף.';
}
function askShare() {
  if (S.shared) return;
  var d = dlg('לשתף את הסיכום עם הזוג?', 'זה מה שיופיע אצלם בדשבורד. גם מה שתוסיף אחר כך יופיע, חוץ ממה שמסומן ״רק אצלי״.'), pv = el('div', 'mt-pv mt-in'); fill(pv); d.b.appendChild(pv);
  d.row([['לשתף', function () { S.shared = true; touch('shared'); save(); share(); preview(); d.d.close(); H.say('הדף משותף עם הזוג'); }, 'cl-btn cl-pri', 'mtShareYes'], ['ביטול', function () { d.d.close(); }, 'cl-btn']]);
}
function askDelete() {
  var d = dlg('למחוק את הפגישה?', 'התשובות והמשימות יימחקו, גם אצל הזוג אם שיתפת. אי אפשר לשחזר.'), er = el('p', 'cl-err'); er.hidden = true; er.setAttribute('role', 'alert'); d.b.appendChild(er);
  d.row([['למחוק', function () {
    var id = S.id; clearTimeout(timer);
    (busy || Promise.resolve()).then(function () { return sb.from('couple_meetings').delete().eq('id', id); }).then(function (r) {
      if (r.error) throw r.error; clearTimeout(timer); dirty = {}; forget(); bad = false; meets = meets.filter(function (x) { return x.id !== id; }); S = null; box = {}; d.d.close(); history.replaceState(null, '', location.pathname); H.route(); H.say('הפגישה נמחקה');
    }).catch(function () { er.textContent = 'לא נמחק. בדקו את החיבור ונסו שוב.'; er.hidden = false; });
  }, 'cl-btn cl-danger', 'mtDelYes'], ['ביטול', function () { d.d.close(); }, 'cl-btn']]);
}
function dlg(t, sub) {
  var d = el('dialog', 'cl-dlg'), b = el('div', 'cl-in'), h = el('h3', '', t), back = document.activeElement; h.id = 'mtDt'; h.tabIndex = -1; d.setAttribute('aria-labelledby', 'mtDt'); b.appendChild(h); b.appendChild(el('p', 'mt-p', sub)); d.appendChild(b); document.body.appendChild(d);
  d.addEventListener('close', function () { d.remove(); if (back && back.isConnected) back.focus(); });
  return { d: d, b: b, row: function (a) { var q = el('div', 'cl-row'); a.forEach(function (x) { var y = btn(x[0], x[1], x[2]); if (x[3]) y.id = x[3]; q.appendChild(y); }); b.appendChild(q); d.showModal(); h.focus(); } };
}
function navDraw() {
  box.nav.textContent = '';
  ST.forEach(function (x, i) { var b = btn(x[0], function () { S.stage = i; box.open = first(); touch('stage'); navDraw(); qsDraw(); preview(); box.nav.children[i].focus(); }, 'x'); b.appendChild(el('small', '', x[1])); b.setAttribute('aria-pressed', String(S.stage === i)); box.nav.appendChild(b); });
}
function go(i) { box.open = i; qsDraw(); var a = document.getElementById('mtA'); if (a) { a.focus({ preventScroll: true }); a.closest('.mt-q').scrollIntoView({ block: 'nearest' }); } }
function grow(a) { a.style.height = 'auto'; a.style.height = a.scrollHeight + 2 + 'px'; }
function qsDraw() {
  box.qs.textContent = '';
  Q[S.stage].forEach(function (x, i) {
    var d = el('div', 'mt-q'), n = S.notes[x.k], txt = n && n.a.trim(); box.qs.appendChild(d);
    if (box.open !== i) { var b = btn('', function () { go(i); }, 'x'); b.appendChild(el('b', '', x.q)); if (txt) { b.appendChild(el('i', '', isP(x.k) ? 'רק אצלי' : 'נכתב')); b.appendChild(el('span', '', n.a)); } d.appendChild(b); return; }
    d.classList.add('on'); var l = el('label', 'mt-l', x.q); l.htmlFor = 'mtA'; d.appendChild(l); d.appendChild(el('p', 'mt-m', x.w));
    var a = el('textarea'); a.id = 'mtA'; a.value = n ? n.a : ''; a.placeholder = 'כותבים חופשי'; a.maxLength = 6000; d.appendChild(a); requestAnimationFrame(function () { grow(a); });
    a.addEventListener('input', function () { note(x.k).a = a.value; grow(a); touch('n:' + x.k); preview(); });
    var pl = el('label', 'pck'), c = el('input'); c.type = 'checkbox'; c.id = 'mtP'; c.checked = isP(x.k); pl.appendChild(c); pl.appendChild(document.createTextNode('רק אצלי, גם אם הדף משותף')); d.appendChild(pl);
    c.addEventListener('change', function () { note(x.k).p = c.checked; touch('n:' + x.k); preview(); });
    var s = el('div', 'mt-sug'), left = x.t.filter(function (t) { return !S.tasks.some(function (y) { return y.k === x.k && y.x === t[1]; }); }); d.appendChild(el('p', 'mt-m', 'להוסיף משימה'));
    left.forEach(function (t) { var z = btn('', function () { add(x.k, t[0], t[1], t[2]); qsDraw(); }); z.appendChild(el('b', '', OWN.filter(function (o) { return o[0] === t[0]; })[0][1] + ': ')); z.appendChild(document.createTextNode(t[1])); s.appendChild(z); });
    s.appendChild(btn('משימה אחרת', function () { var id = add(x.k, 'b', ''); var f = document.getElementById('mt-' + id); f.focus(); f.scrollIntoView({ block: 'center' }); })); d.appendChild(s);
    var ft = el('div', 'mt-foot'); ft.appendChild(i ? btn('הקודמת', function () { go(i - 1); }) : el('span')); if (i < Q[S.stage].length - 1) ft.appendChild(btn('השאלה הבאה', function () { go(i + 1); }, 'back pri')); d.appendChild(ft);
  });
}
function add(k, w, x, b) { var t = { id: uuid().slice(0, 8), w: w, x: x, k: k, due: due(b), done: false }; if (b != null) t.b = b; note(k); S.tasks.push(t); touch('n:' + k); touch('t:' + t.id); tasksDraw(); preview(); return t.id; }
function tasksDraw() {
  box.tasks.textContent = '';
  OWN.forEach(function (o) {
    var L = S.tasks.filter(function (t) { return t.w === o[0]; }), h = el('h3', '', o[2]); h.appendChild(el('span', '', String(L.length))); box.tasks.appendChild(h);
    if (!L.length) box.tasks.appendChild(el('p', 'mt-m', 'עוד אין משימות.'));
    L.forEach(function (t) {
      var r = el('div', 'mt-t'), x = el('textarea'); x.id = 'mt-' + t.id; x.rows = 1; x.value = t.x; x.placeholder = 'מה צריך לעשות?'; x.maxLength = 500; x.setAttribute('aria-label', 'משימה'); r.appendChild(x);
      x.addEventListener('input', function () { t.x = x.value; grow(x); touch('t:' + t.id); preview(); });
      var rm = btn('×', function () { S.tasks = S.tasks.filter(function (y) { return y.id !== t.id; }); touch('t:' + t.id); tasksDraw(); qsDraw(); preview(); }, 'x'); rm.setAttribute('aria-label', 'הסרת המשימה: ' + t.x); r.appendChild(rm);
      var m = el('div', 'mt-tm'), s = el('select'); s.setAttribute('aria-label', 'מי לוקח: ' + t.x); OWN.forEach(function (y) { var p = el('option', '', y[1]); p.value = y[0]; s.appendChild(p); }); s.value = t.w;
      s.addEventListener('change', function () { t.w = s.value; touch('t:' + t.id); tasksDraw(); preview(); var f = document.getElementById('mt-' + t.id); if (f) f.focus(); }); m.appendChild(s);
      var d = el('input'); d.type = 'date'; d.value = t.due || ''; d.setAttribute('aria-label', 'עד מתי: ' + t.x); d.addEventListener('change', function () { t.due = d.value; touch('t:' + t.id); preview(); }); m.appendChild(d); r.appendChild(m);
      if (t.r) { var g = el('details', 'mt-res'); g.appendChild(el('summary', '', 'מה Claude הכין')); g.appendChild(el('p', '', t.r)); r.appendChild(g); }
      box.tasks.appendChild(r); requestAnimationFrame(function () { grow(x); });
    });
  });
}
/* אותו כלל כמו במסד: רק מה שסומן במפורש כלא פרטי */
function open(k) { return !!(S.notes[k] && S.notes[k].p === false); }
function fill(p) {
  p.textContent = ''; var a = Object.keys(S.notes).filter(function (k) { return open(k) && S.notes[k].a.trim(); }).sort(function (x, y) { return S.notes[x].o - S.notes[y].o; }), z = S.tasks.filter(function (t) { return t.w === 'z' && t.x.trim() && open(t.k); });
  if (!a.length && !z.length) { p.appendChild(el('p', 'mt-m', 'עוד אין מה להראות.')); return; }
  a.forEach(function (k) { p.appendChild(el('b', '', S.notes[k].q)); p.appendChild(el('p', '', S.notes[k].a.trim())); });
  if (z.length) { p.appendChild(el('b', '', 'מה נשאר לכם')); var u = el('ul'); z.forEach(function (t) { u.appendChild(el('li', '', t.x.trim() + (t.due ? ', עד ' + day(t.due) : ''))); }); p.appendChild(u); }
}
function preview() {
  box.pt.textContent = S.shared ? 'הזוג רואה עכשיו' : 'מה הזוג יראה, אם תשתף'; fill(box.pv);
  var n = Object.keys(S.notes).filter(function (k) { return !open(k) && S.notes[k].a.trim(); }).length; box.hid.textContent = n ? (n === 1 ? 'תשובה אחת נשארת' : n + ' תשובות נשארות') + ' רק אצלך.' : '';
}

/* ---------- בעמוד הראשי ובעמוד הזוג ---------- */
function mark(m, t, on, li) {
  t.done = on; li.classList.toggle('done', on);
  if (S && S.id === m.id) { S.tasks.forEach(function (x) { if (x.id === t.id) x.done = on; }); }
  /* קוראים, משנים רק את הסימון, וכותבים. אם מישהו כתב בינתיים, מנסים שוב */
  var n = 0; function go() {
    return Promise.resolve(sb.from('couple_meetings').select(COLS).eq('id', m.id).maybeSingle()).then(function (r) {
      if (r.error || !r.data) throw r.error || new Error('gone'); var L = r.data.tasks.map(function (x) { return x.id === t.id ? Object.assign({}, x, { done: on }) : x; });
      return Promise.resolve(sb.from('couple_meetings').update({ tasks: L }).eq('id', m.id).eq('rev', r.data.rev).select(COLS)).then(function (z) { if (z.error) throw z.error; if (!z.data.length) { if (n++ < 3) return go(); throw new Error('conflict'); } var i = meets.map(function (x) { return x.id; }).indexOf(m.id); if (i >= 0) meets[i] = z.data[0]; if (S && S.id === m.id && !anyDirty()) { S.rev = z.data[0].rev; S.tasks = clone(z.data[0].tasks); } });
    });
  }
  return go().then(function () { H.say(on ? 'סומן שבוצע' : 'הסימון הוסר'); }, function () { t.done = !on; li.classList.toggle('done', !on); li.querySelector('input').checked = !on; H.say('לא נשמר. נסו שוב.'); });
}
function start(c) { S = null; box = {}; history.pushState({ o: 'meet' }, '', '#meet'); page('', c || null); document.title = 'דף פגישה | Before I Do Event'; if (!c) document.getElementById('mtWho').focus(); }
function openIt(id) { history.pushState({ o: 'meet' }, '', '#meet=' + id); H.route(); }
function listOf(a, w) {
  var u = el('ul', 'plain asks'); a.forEach(function (m) { var li = el('li'), g = el('span', 'grow', (w ? '' : nameOf(m) + ' · ') + ST[m.stage][0]); g.appendChild(el('br')); g.appendChild(el('small', '', day(String(m.created_at).slice(0, 10)) + (m.shared ? ' · משותף עם הזוג' : ' · רק אצלי') + (m.ended_at ? '' : ' · עוד לא נסגרה'))); li.appendChild(g); var b = btn('פתיחה', function () { openIt(m.id); }); b.setAttribute('aria-label', 'פתיחת הפגישה: ' + nameOf(m) + ', ' + ST[m.stage][0]); li.appendChild(b); u.appendChild(li); }); return u;
}
function homeBox() {
  if (!meets) return; var w = el('section', 'mt-home'), t = el('div', 'mt-hd'); w.id = 'meets'; t.appendChild(el('h2', '', 'פגישות')); var nb = btn('פגישה חדשה', function () { start(); }, 'back pri'); nb.id = 'mtNew'; t.appendChild(nb); w.appendChild(t);
  var mine = []; meets.forEach(function (m) { m.tasks.forEach(function (x) { if (x.w === 'b' && !x.done && String(x.x || '').trim()) mine.push([m, x]); }); });
  mine.sort(function (a, b) { return (a[1].due || '9') < (b[1].due || '9') ? -1 : 1; });
  if (mine.length) {
    w.appendChild(el('h3', '', 'המשימות שלי מפגישות')); var u = el('ul', 'plain asks'); u.id = 'mtMine';
    mine.forEach(function (z) { var li = el('li'), l = el('label', 'pck grow'), c = el('input'), s = el('span', '', z[1].x); c.type = 'checkbox'; c.addEventListener('change', function () { mark(z[0], z[1], c.checked, li); }); s.appendChild(el('br')); s.appendChild(el('small', '', nameOf(z[0]) + (z[1].due ? ' · עד ' + day(z[1].due) : ''))); l.appendChild(c); l.appendChild(s); li.appendChild(l); u.appendChild(li); }); w.appendChild(u);
  }
  if (meets.length) { w.appendChild(el('h3', '', 'הפגישות האחרונות')); w.appendChild(listOf(meets.slice(0, 6))); if (meets.length > 6) { var d = el('details'); d.style.marginTop = '12px'; d.appendChild(el('summary', '', 'כל שאר הפגישות (' + (meets.length - 6) + ')')); d.appendChild(listOf(meets.slice(6))); w.appendChild(d); } }
  else w.appendChild(el('p', 'sub', 'כותבים בפגישה עם זוג, והדברים הופכים למשימות. רק אתה רואה את זה, עד שתבחר לשתף.'));
  main.appendChild(w);
}
function coupleBox(r) {
  if (!meets) return; var a = meets.filter(function (m) { return m.couple_id === r.owner_id; }), t = el('div', 'mt-hd'); t.appendChild(el('h2', '', 'פגישות')); t.appendChild(btn('פגישה חדשה', function () { start(r.owner_id); }, 'back pri')); main.appendChild(t);
  if (a.length) main.appendChild(listOf(a, true));
}
/* טיוטה שלא הספיקה להישמר, למשל כשהרשת נפלה: ממשיכים לשמור אותה ברקע */
function resume() {
  var d = null; try { d = JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch (e) {}
  if (!d || !d.S || d.uid !== uid || !Object.keys(d.dirty || {}).length) return Promise.resolve();
  S = d.S; dirty = d.dirty; box = {}; return save().then(function () {});
}
window.BID_MEET = {
  init: function (o) { H = o; sb = o.sb; uid = o.uid; el = o.el; main = o.main; },
  load: function () {
    return Promise.resolve(sb.from('couple_meetings').select(COLS).order('updated_at', { ascending: false }).limit(300)).then(function (r) { if (!r.error && Array.isArray(r.data)) { var one = meets === null; meets = r.data; if (one) return resume(); } }).then(null, function () {});
  },
  is: function (h) { return !!meets && /^meet(=|$)/.test(h); },
  page: function (h) { return page(h.slice(5)); },
  away: function () { if (S && anyDirty()) save(); box = {}; },
  dirty: function () { return anyDirty() || !!busy; },
  home: homeBox, couple: coupleBox, key: function () { return JSON.stringify(meets); }
};
})();
