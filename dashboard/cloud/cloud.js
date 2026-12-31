/* Before I Do: דשבורד החתונה באתר. כניסה עם Google, שמירה בחשבון ושיתוף עם המפיק.
   הקובץ הזה רץ לפני הדשבורד: הוא מחזיק את ההפעלה עד שיודעים מי מחובר, ואז נותן לדשבורד
   את אותו ממשק שמירה שהוא מכיר (window.claude.use('db')), רק שמאחוריו יושב Supabase.
   מה שנשמר בחשבון: פרטי החתונה, התקציב, המוזמנים, המשימות, הלו"ז ותמונת הרקע.
   מסמכים שצורפו לספקים והחוזה עם Before I Do: באחסון פרטי. רואים אותם מי שפתח ובן או בת הזוג. */
(function () {
'use strict';

var CFG = window.BID_CLOUD || {};
var LS = 'bid-wedding-v1', PHOTO = 'bid-photo-v1', SEEN = 'bid-seen', UIDK = 'bid-cloud-uid', BASEK = 'bid-cloud-base', PDIRTY = 'bid-cloud-photo-new', ATK = 'bid-cloud-at', PAT = 'bid-cloud-photo-at';
var DOCS = ['meta', 'lines', 'guests', 'tasks', 'schedule'];
var COLS = 'owner_id,meta,lines,guests,tasks,schedule,client_updated_at,rev,guest_edit_at,guest_edit_by,created_at';
var BIDO = 'before-i-do';   /* מפתח השיתוף של המפיק של המערכת. המייל שלו לא מופיע בדף */
/* ?couple=<id>: מפיק שקיבל הרשאת עריכה עובד בדשבורד של זוג */
var GUEST = (function () { try { var c = new URLSearchParams(location.search).get('couple'); return !CFG.manual && /^[0-9a-f-]{36}$/i.test(c || '') ? c : ''; } catch (e) { return ''; } })();
/* &with=1: מי ששותפו בתור בן או בת הזוג. זה הדשבורד שלהם, ולא עמוד של מפיק */
var MATE = !!GUEST && /[?&]with=1(&|$)/.test(location.search);
var root = document.documentElement;
var rawSet = Storage.prototype.setItem, rawRemove = Storage.prototype.removeItem, rawGet = Storage.prototype.getItem;
var mem = {};   /* בעריכה של זוג אחר שום דבר מהנתונים לא נשמר במכשיר של המפיק */

var sb = null, user = null, row = null, rowErr = null, isProducer = false, isSystem = false;
var startFn = null, ready = false, started = false, live = false;
var pending = 0, known = 0, photoTimer = 0, lastCheck = 0;
var ov = null, acctDlg = null, base = null, stale = false, saveBad = false, lastTouch = 0, mine = null, denied = false, gone = false, gated = false;

root.classList.add('cl-wait');

/* ---------- אחסון מקומי ---------- */
function ls() { try { return window.localStorage; } catch (e) { return null; } }
function virt(k) { return !!GUEST && /^bid-/.test(k); }
function lsGet(k) { if (virt(k)) return k in mem ? mem[k] : null; try { return rawGet.call(ls(), k); } catch (e) { return null; } }
function lsSet(k, v) { if (virt(k)) { mem[k] = String(v); return true; } try { rawSet.call(ls(), k, v); return true; } catch (e) { return false; } }
function lsDel(k) { if (virt(k)) { delete mem[k]; return; } try { rawRemove.call(ls(), k); } catch (e) {} }
function readLocal() { try { var s = JSON.parse(lsGet(LS) || 'null'); return s && s.v === 1 && s.meta && Array.isArray(s.lines) ? s : null; } catch (e) { return null; } }
function wipeLocal() {
  lsDel(LS); lsDel(PHOTO); lsDel(SEEN); lsDel(BASEK); lsDel(PDIRTY); lsDel(PAT); lsDel('bid-off'); mine = null;
  if (GUEST) return;
  try { window.indexedDB.deleteDatabase('bid-files'); } catch (e) {}
}
function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

/* תמונת הרקע נשמרת בדשבורד ב-localStorage. כאן מקשיבים לשינוי ומעלים אותה לחשבון. */
function isLocal(s) { try { return s === window.localStorage; } catch (e) { return false; } }
Storage.prototype.getItem = function (k) { return virt(k) && isLocal(this) ? lsGet(k) : rawGet.apply(this, arguments); };
Storage.prototype.setItem = function (k, v) {
  if (virt(k) && isLocal(this)) { lsSet(k, v); if (MATE && live && k === PHOTO) { lsSet(PDIRTY, '1'); photoPush(); } return; }
  if (gone && /^bid-/.test(k) && isLocal(this)) return;   /* אחרי יציאה לא נכתב כלום */
  rawSet.apply(this, arguments);
  if (!isLocal(this)) return;
  /* העותק והבסיס שלו נכתבים תמיד יחד, כדי ששתי לשוניות פתוחות לא יתבלבלו ביניהן */
  if (live && k === LS && base) { mine = joinTabs(String(v)); keepBase(); }
  if (live && k === PHOTO) { lsSet(PDIRTY, '1'); photoPush(); }
};
Storage.prototype.removeItem = function (k) {
  if (virt(k) && isLocal(this)) { lsDel(k); if (MATE && live && k === PHOTO) { lsSet(PDIRTY, '1'); photoPush(); } return; }
  rawRemove.apply(this, arguments);
  if (live && k === PHOTO && isLocal(this)) { lsSet(PDIRTY, '1'); photoPush(); }
};
/* שתי לשוניות של אותו זוג: מה שנכתב באחת מתמזג לתוך השנייה, גם בלי רשת */
var other = null;
function parse(x) { try { var o = JSON.parse(x); return o && o.meta && !o.demo ? o : null; } catch (e) { return null; } }
function mixDocs(b, m, t) { var o = {}; DOCS.forEach(function (n) { o[n] = merge(b[n], m[n], t[n]); }); return o; }
function joinTabs(v) {
  var m = parse(v), q = other; other = null; if (!q || !m) return v;
  var o = mixDocs(q.base, m, q.theirs); if (DOCS.every(function (n) { return same(o[n], m[n]); })) return v;
  setTimeout(function () { window.BID_UI.apply(o, Date.now(), true); }, 0);
  return JSON.stringify(Object.assign({}, m, o));
}
function drainTabs() {
  var a = document.activeElement;
  if (!other || !live || document.querySelector('dialog[open]') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox')) return;
  var m = window.BID_UI.docs(), q = other; other = null; if (!m || m.demo) return;
  var o = mixDocs(q.base, m, q.theirs); if (!DOCS.every(function (n) { return same(o[n], m[n]); })) window.BID_UI.apply(o, Date.now(), true);
}
/* תמונה שעוד לא עלתה מסומנת, ומנסים שוב עד שהיא בחשבון */
function photoPush() { clearTimeout(photoTimer); photoTimer = setTimeout(photoNow, 700); }
function photoNow() {
  clearTimeout(photoTimer);
  if ((GUEST && !MATE) || !user || !sb || !lsGet(PDIRTY)) return Promise.resolve(true);
  var v = lsGet(PHOTO) || '';
  var q = v ? sb.from('couple_photos').upsert({ owner_id: owner(), photo: v }, { onConflict: 'owner_id' })
            : sb.from('couple_photos').delete().eq('owner_id', owner());
  return q.then(function (res) {
    if (res && res.error) throw res.error;
    if ((lsGet(PHOTO) || '') === v) { lsDel(PDIRTY); lsDel(PAT); return true; }
    return photoNow();
  }).catch(function () { photoTimer = setTimeout(photoNow, 15000); return false; });
}

/* ---------- שמירה בחשבון: אותו ממשק שהדשבורד מכיר ---------- */
function isNet(e) { return !e || !e.code || /fetch|network|timeout/i.test(String(e.message || '')); }
function owner() { return GUEST || user.id; }

/* מיזוג: כשהזוג והמפיק עורכים יחד, כל אחד שומר רק את מה שהוא עצמו שינה.
   base הוא מה שהיה על המסך כשהתחילו, mine מה שיש עכשיו על המסך, theirs מה ששמור בחשבון. */
function canon(x) {
  if (Array.isArray(x)) return '[' + x.map(canon).join(',') + ']';
  if (x && typeof x === 'object') return '{' + Object.keys(x).filter(function (k) { return x[k] !== undefined; }).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(x[k]); }).join(',') + '}';
  return x === undefined ? 'null' : JSON.stringify(x);
}
function same(a, b) { return canon(a) === canon(b); }
/* שדה ריק ושדה שעוד לא קיים הם אותו דבר, אחרת טופס שנשמר ריק מוחק מה שהצד השני כתב */
function blank(x) { return x === undefined || x === null || x === ''; }
function eq(a, b) { return (blank(a) && blank(b)) || same(a, b); }
function mergeObj(b, m, t) {
  b = b || {}; var out = {};
  Object.keys(Object.assign({}, t, m)).forEach(function (k) {
    var v = k === 'files' && Array.isArray(m[k]) && Array.isArray(t[k]) ? merge(b[k] || [], m[k], t[k]) : eq(m[k], b[k]) ? t[k] : m[k];
    if (v !== undefined) out[k] = v;
  });
  return out;
}
function byId(a) { var o = {}; (a || []).forEach(function (x) { if (x && x.id) o[x.id] = x; }); return o; }
function merge(b, m, t) {
  if (same(t, b) || same(m, t)) return m;
  if (same(m, b)) return t;
  if (t == null) return b == null ? m : t;   /* אופס ממקום אחר: האיפוס קובע */
  if (m == null) return m;
  if (!Array.isArray(m)) return mergeObj(b, m, t);
  if (!Array.isArray(t) || m.concat(t).some(function (x) { return !x || !x.id; })) return m;
  var B = byId(b), M = byId(m), T = byId(t), out = [];
  t.forEach(function (x) {
    if (M[x.id]) out.push(mergeObj(B[x.id], M[x.id], x));   /* קיים אצל שנינו */
    else if (!B[x.id] || !same(x, B[x.id])) out.push(x);     /* הצד השני הוסיף, או שינה שורה שמחקתי: העריכה נשארת */
  });
  m.forEach(function (x) { if (!T[x.id] && (!B[x.id] || !same(x, B[x.id]))) out.push(x); });   /* אני הוספתי, או שיניתי שורה שנמחקה אצל השני: העריכה נשמרת */
  return out;
}
function docsOf(r) { var o = {}; DOCS.forEach(function (n) { o[n] = r && r[n] != null ? r[n] : null; }); return o; }
function keepBase() { if (gone) return; if (mine != null) lsSet(LS, mine); lsSet(BASEK, JSON.stringify({ uid: owner(), docs: base })); }
function oldBase(uid) { try { var o = JSON.parse(lsGet(BASEK) || 'null'); return o && o.uid === uid ? o.docs : null; } catch (e) { return null; } }
/* יש במכשיר משהו שעוד לא בחשבון? */
function unsaved() {
  if (!user) return false;
  if (lsGet(PDIRTY)) return true;
  var l = readLocal(); if (!l || l.demo) return false;
  var b = base || oldBase(user.id); return !b || DOCS.some(function (n) { return !same(l[n], b[n] == null && n !== 'meta' ? [] : b[n]); });
}
function fetchRow() {
  return sb.from('couple_dashboards').select(COLS).eq('owner_id', owner()).maybeSingle().then(function (r) { if (r.error) throw r.error; return r.data || null; });
}
function save(patch) {
  pending++;
  var tries = 0, races = 0, key = DOCS.filter(function (n) { return n in patch; })[0];
  function attempt() {
    var body = {}; Object.keys(patch).forEach(function (k) { body[k] = patch[k]; });
    body[key] = merge(base[key], patch[key], row[key] == null ? null : row[key]);
    if (body.client_updated_at) body.client_updated_at = Math.max(body.client_updated_at, (row.client_updated_at || 0) + 1);
    return sb.from('couple_dashboards').update(body).eq('owner_id', owner()).eq('rev', row.rev).select('rev').then(function (res) {
      if (res.error) throw res.error;
      if (res.data && res.data.length) { row[key] = body[key]; if ('client_updated_at' in body) row.client_updated_at = body.client_updated_at; row.rev = res.data[0].rev; return body[key]; }
      /* מישהו אחר שמר בינתיים: מביאים את הגרסה שלו, ממזגים ומנסים שוב */
      return fetchRow().then(function (r) {
        if (!r || r.rev === row.rev || ++races > 5) { var e = new Error('no access'); e.code = 'denied'; throw e; }
        row = r; return attempt();
      });
    }).catch(function (e) {
      if (e.code !== 'denied' && ++tries < 3 && isNet(e)) return wait(tries * 1500).then(attempt);
      throw e;
    });
  }
  return attempt().then(function () {
    base[key] = patch[key]; keepBase();
    known = Math.max(known, row.client_updated_at || 0);
    if (DOCS.some(function (n) { return !same(base[n], row[n] == null ? null : row[n]); })) stale = true;
    pending--; saveBad = false; denied = false;
    if (GUEST && row.meta == null) { gone = true; softReload(); return; }   /* הזוג אופס בינתיים: לא מראים "נשמר" */
    paintGuest();
  }, function (e) {
    pending--; saveBad = true; denied = !!(e && e.code === 'denied'); paintGuest();
    throw e;
  });
}
/* בחשבון יש דברים שעוד לא על המסך: מרעננים, אבל רק כשאף אחד לא באמצע משהו */
function busyHere() { var a = document.activeElement; return !!document.querySelector('dialog[open]') || !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox'); }
function refreshWhenIdle() {
  if (!stale || pending || saveBad || !live || Date.now() - lastTouch < 2500 || document.visibilityState !== 'visible') return;
  if (busyHere()) return;
  if (window.BID_UI.dirty()) return;
  stale = false;
  fetchRow().then(function (r) {
    if (!r || pending || window.BID_UI.dirty() || busyHere()) { stale = !!r; return; }
    if (!r.meta) { softReload(); return; }
    var was = canon(base); row = r; base = docsOf(r); known = r.client_updated_at || 0;
    if (canon(base) === was) return;
    window.BID_UI.apply(base, known); window.BID_UI.toast('הדשבורד התעדכן');
  }, function () { stale = true; });
}
/* טעינה מחדש בלי לאבד את המקום בעמוד */
function softReload() {
  try { sessionStorage.setItem(ATK, JSON.stringify([root.dataset.view || 'top', window.scrollY])); } catch (e) {}
  location.reload();
}
function backToPlace() {
  var at = null; try { at = JSON.parse(sessionStorage.getItem(ATK) || 'null'); sessionStorage.removeItem(ATK); } catch (e) {}
  if (!at) return;
  var a = document.querySelector('.nav [data-go="' + String(at[0]).replace(/\W/g, '') + '"]'); if (a && at[0] !== 'top') a.click();
  setTimeout(function () { window.scrollTo(0, at[1] || 0); }, 60);
}
/* עלתה גרסה חדשה של האתר: דף שנשאר פתוח נטען מחדש לבד. רק כשהכול שמור, אין טופס פתוח, ודקה בלי מגע.
   version.json והמספר שבדף נכתבים יחד בבנייה (tools/build_site_edition.py) */
var NEWK = 'bid-cloud-new', IDLE = 60000, moving = 0, newer = '', lastMove = Date.now(), lastAsk = 0, asking = false;
function askVersion() { return fetch(CFG.base + '/version.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { return (j && j.v) || ''; }); }
function checkVersion() {
  if (!CFG.v || newer || document.visibilityState !== 'visible' || Date.now() - lastAsk < 60000) return;
  lastAsk = Date.now();
  askVersion().then(function (v) { if (v && v !== CFG.v) { newer = v; updateWhenIdle(); } }).catch(function () {});
}
function canReload() {
  if (gone || !user || moving || navigator.onLine === false || Date.now() - lastMove < IDLE || busyHere() || (ov && !ov.hidden)) return false;
  if (CFG.manual) return !(window.BID_MEET && (window.BID_MEET.is(location.hash.slice(1)) || window.BID_MEET.dirty()));   /* לא באמצע דף פגישה */
  return live && !rowErr && !pending && !saveBad && !lsGet(PDIRTY) && !window.BID_UI.dirty() && !window.BID_UI.docs().demo;
}
function updateWhenIdle() {
  if (!newer || asking || !canReload()) return;
  /* טעינה אחת לגרסה. אם הדף עדיין ישן, מנסים שוב רק אחרי עשר דקות */
  try { var t = JSON.parse(sessionStorage.getItem(NEWK) || 'null'); if (t && t[0] === newer && Date.now() - t[1] < 600000) return; } catch (e) { return; }
  asking = true;   /* בודקים שוב שיש רשת, כדי לא להחליף דף עובד בדף שגיאה */
  askVersion().then(function (v) {
    asking = false; if (v === CFG.v) { newer = ''; return; }
    if (!v || !canReload()) return;
    newer = v;
    try { sessionStorage.setItem(NEWK, JSON.stringify([v, Date.now()])); } catch (e) { return; }
    if (CFG.manual) location.reload(); else softReload();
  }).catch(function () { asking = false; });
}
function watchVersion() {
  if (!CFG.v) return;
  ['pointerdown', 'pointermove', 'touchmove', 'wheel', 'keydown', 'input'].forEach(function (t) { document.addEventListener(t, function () { lastMove = Date.now(); }, { capture: true, passive: true }); });
  document.addEventListener('visibilitychange', checkVersion); window.addEventListener('focus', checkVersion);
  setInterval(checkVersion, 300000); setInterval(updateWhenIdle, 5000);
}
/* פתחנו מהעותק שבמכשיר כי לא הייתה רשת: בודקים מתי היא חוזרת, ואז מסתנכרנים */
function recover() {
  var f = document.activeElement;
  if (!rowErr || !live || !sb || (f && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName) && f.type !== 'checkbox') || document.querySelector('dialog[open]') || Date.now() - lastTouch < 2500) return;
  sb.auth.getSession().then(function (r) { return r.data && r.data.session ? fetchRow() : Promise.reject(); }).then(function () {
    try { var last = +sessionStorage.getItem('bid-cloud-rc') || 0; if (Date.now() - last < 60000) return; sessionStorage.setItem('bid-cloud-rc', Date.now()); sessionStorage.setItem('bid-cloud-slow', '1'); } catch (e) { return; }
    softReload();
  }, function () {});
}
function checkRemote() {
  if (document.visibilityState !== 'visible' || !live || !user || pending || rowErr || !row || Date.now() - lastCheck < 15000) return;
  lastCheck = Date.now();
  sb.from('couple_dashboards').select('rev').eq('owner_id', owner()).maybeSingle().then(function (r) {
    if (r.error) return;
    if (!r.data) { if (GUEST) { denied = true; paintGuest(); } return; }
    if (!pending && r.data.rev > row.rev) stale = true;
  }, function () {});
}
function docRef(n) {
  return {
    get: function () {
      if (rowErr) return Promise.reject(rowErr);
      var r = row || {};
      var has = n === 'meta' ? r.meta != null : r[n] != null;
      return Promise.resolve({
        exists: has,
        metadata: { fromCache: false },
        data: function () { return n === 'meta' ? { meta: r.meta, updatedAt: r.client_updated_at || 0 } : { items: r[n] }; }
      });
    },
    set: function (b) {
      var p = {};
      if (n === 'meta') { p.meta = b.meta; p.client_updated_at = b.updatedAt || Date.now(); } else p[n] = b.items;
      return save(p);
    },
    delete: function () {
      if (GUEST) return Promise.reject(new Error('guest'));   /* רק הזוג מוחק */
      var p = {};
      if (n === 'meta') { p.meta = null; p.client_updated_at = null; } else p[n] = null;
      return save(p);
    }
  };
}
var db = { collection: function () { return { doc: docRef }; } };
var userApi = { id: function () { return Promise.resolve(user ? user.id : null); } };

/* ---------- מסמכים: אחסון פרטי. נתיב: <הזוג>/docs/<קובץ>, והחוזה איתנו ב-<הזוג>/bido/<קובץ> ---------- */
var BUCKET = 'couple-files';
function files() { return sb.storage.from(BUCKET); }
function uuid() { var h = rnd().slice(0, 32); return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-'); }
function fileErr(e) { var s = String((e && (e.statusCode || e.status)) || ''), x = new Error((e && e.message) || 'storage'); x.code = s === '413' ? 'too_large' : s === '415' ? 'unsupported_type' : /^40[013]$/.test(s) ? 'denied' : 'store_unavailable'; return x; }
function putFile(path, blob, type) { moving++; var end = function () { moving--; }, q = files().upload(path, blob, { contentType: type, upsert: false }).then(function (r) { if (r.error) throw fileErr(r.error); return path; }); q.then(end, end); return q; }
function getFile(path) { return files().download(path).then(function (r) { if (r.error || !r.data) throw fileErr(r.error); return r.data; }); }
function dropFiles(paths) { return !paths.length ? Promise.resolve() : files().remove(paths).then(function (r) { if (r.error) throw fileErr(r.error); }); }
function dropAll(kinds) {
  return Promise.all(kinds.map(function (k) { return files().list(owner() + '/' + k, { limit: 1000 }).then(function (r) { if (r.error) throw fileErr(r.error); return (r.data || []).map(function (f) { return owner() + '/' + k + '/' + f.name; }); }); }))
    .then(function (a) { return dropFiles([].concat.apply([], a)); });
}
var assets = {
  own: true,   /* האחסון הוא של האתר: מסמך לא נשאר במכשיר במקום בחשבון */
  upload: function (blob, o) { var id = uuid(); return putFile(owner() + '/docs/' + id, blob, o.type).then(function () { return { id: id }; }); },
  get: function (id) { return getFile(owner() + '/docs/' + id); },
  delete: function (id) { return dropFiles([owner() + '/docs/' + id]); },
  clear: function () { return GUEST ? Promise.reject(new Error('guest')) : dropAll(['docs']); }
};

window.claude = {
  hot: { ready: function (fn) { startFn = fn; go(); }, snapshot: function () {} },
  use: function (name) { return Promise.resolve(name === 'db' ? db : name === 'user' ? userApi : name === 'assets' && user && (!GUEST || MATE) ? assets : null); }
};

/* ---------- מסך הכניסה ---------- */
function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
/* עד שהעמוד נטען הכול מחכה בתור, לפי הסדר. אחרת מסך הטעינה היה מצויר מעל תשובה שהגיעה מהר */
var queue = document.readyState === 'loading' ? [] : null;
if (queue) document.addEventListener('DOMContentLoaded', function () { var q = queue; queue = null; q.forEach(function (fn) { fn(); }); });
function body(fn) { if (queue) queue.push(fn); else fn(); }
function overlay() {
  if (!ov) { ov = el('div', 'cl-ov'); ov.id = 'clGate'; document.body.appendChild(ov); }
  ov.hidden = false; ov.textContent = '';
  return ov;
}
function showLoading() {
  body(function () {
    if (started) return;
    var o = overlay(), c = el('div', 'cl-card');
    var h = el('img', 'cl-load'); h.src = CFG.base + '/img/heart.png'; h.alt = ''; h.width = 44; h.height = 41;
    var p = el('p', 'cl-fine', 'רגע, פותחים את הדשבורד שלכם');
    p.setAttribute('role', 'status');
    c.appendChild(h); c.appendChild(p); o.appendChild(c);
  });
}
function inApp() { return /Instagram|FBAN|FBAV|FB_IAB|FBIOS|TikTok|musical_ly|Snapchat|LinkedInApp|Line\/|; wv\)/i.test(navigator.userAgent || ''); }
/* כתובת החזרה חייבת להתאים לרשימה ב-Supabase, ולכן בלי פרמטרים. מפיק שלא מחובר חוזר לרשימת הזוגות. */
function pageUrl() { return location.origin + CFG.base + (GUEST && !MATE ? '/shared' : CFG.page || ''); }
/* כניסה מהכתובת שלנו: Google מחזירה לכאן אישור חתום (id_token), ו-Supabase בודק אותו.
   כך במסך של Google כתוב beforeido.co.il. חוזרים תמיד ל-/dashboard, כי Google דורשת כתובת מדויקת אחת */
var OWNK = 'bid-g-nonce';
function ownOn() {
  try { if (new URLSearchParams(location.search).get('g') === '1') sessionStorage.setItem('bid-g', '1'); } catch (e) {}
  var t = false; try { t = sessionStorage.getItem('bid-g') === '1'; } catch (e) {}
  return !!(CFG.gid && CFG.home && location.origin === CFG.home && (CFG.own || t) && window.crypto && crypto.subtle);
}
function rnd() { return [].map.call(crypto.getRandomValues(new Uint8Array(24)), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
function ownSignIn() {
  var raw = rnd(), st = rnd() + (CFG.manual || (GUEST && !MATE) ? '.shared' : '');
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)).then(function (h) {
    var hash = [].map.call(new Uint8Array(h), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    rawSet.call(localStorage, OWNK, JSON.stringify({ n: raw, s: st, at: Date.now() }));
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: CFG.gid, redirect_uri: CFG.home + CFG.base, response_type: 'id_token', scope: 'openid email profile', nonce: hash, state: st, prompt: 'select_account' }));
  });
}
/* מה ש-Google החזירה. נמחק מהכתובת מיד */
var back1 = (function () {
  try {
    if (CFG.manual || !/[#&](id_token|error)=/.test(location.hash) || !/[#&]state=/.test(location.hash)) return null;
    var h = new URLSearchParams(location.hash.slice(1)), k = JSON.parse(rawGet.call(localStorage, OWNK) || 'null'); rawRemove.call(localStorage, OWNK);
    history.replaceState(null, '', location.pathname + location.search);
    var ok = k && k.s === h.get('state') && Date.now() - k.at < 36e5;
    return { token: ok ? h.get('id_token') : '', nonce: k && k.n, shared: /\.shared$/.test(h.get('state') || '') };
  } catch (e) { return { token: '' }; }
})();
function ownFinish() {
  if (!back1) return Promise.resolve();
  if (!back1.token) return Promise.reject(new Error('google'));
  return sb.auth.signInWithIdToken({ provider: 'google', token: back1.token, nonce: back1.nonce }).then(function (r) { if (r.error) throw r.error; if (back1.shared) { location.replace(CFG.base + '/shared'); return new Promise(function () {}); } });
}
function signIn(btn) {
  if (!sb) return;
  if (btn) { btn.disabled = true; btn.textContent = 'עוברים ל-Google'; }
  if (ownOn()) { ownSignIn().catch(function () { showGate('err'); }); return; }
  sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: pageUrl(), queryParams: { prompt: 'select_account' } } })
    .then(function (res) { if (res && res.error) throw res.error; })
    .catch(function () { showGate('err'); });
}
function showGate(state) {
  body(function () {
    var o = overlay(), c = el('div', 'cl-card');
    var logo = el('img', 'cl-logo'); logo.src = CFG.base + '/img/logo-light.png'; logo.alt = 'Before I Do Events'; logo.width = 136; logo.height = 181;
    c.appendChild(logo);
    c.appendChild(el('h1', '', CFG.title || 'החתונה שלכם, צעד אחרי צעד'));
    c.appendChild(el('p', 'cl-gift', 'דשבורד לתכנון החתונה, מתנה מ-Before I Do'));
    c.appendChild(el('hr', 'cl-rule'));

    var msg = el('p', 'cl-msg'); msg.setAttribute('role', 'alert'); msg.hidden = true; c.appendChild(msg);
    try { if (sessionStorage.getItem('bid-out')) { sessionStorage.removeItem('bid-out'); msg.hidden = false; msg.textContent = 'יצאתם מהחשבון. אם הייתם באמצע שינוי, הוא לא נשמר.'; } } catch (e) {}
    if (state === 'err') { msg.hidden = false; msg.textContent = 'הכניסה לא הושלמה. נסו שוב.'; }
    if (state === 'net') { msg.hidden = false; msg.textContent = 'אין חיבור כרגע. בדקו את האינטרנט ונסו שוב.'; }
    if (state === 'lib') { msg.hidden = false; msg.textContent = 'משהו לא נטען. רעננו את העמוד ונסו שוב.'; }

    if (inApp()) {
      var ua = navigator.userAgent || '', clean = location.host + CFG.base + (CFG.page || ''), full = 'https://' + clean;
      var ios = /iPhone|iPad|iPod/i.test(ua), droid = /Android/i.test(ua), insta = /Instagram/i.test(ua);
      c.appendChild(el('p', '', 'עוד צעד קטן: Google לא מאפשרת כניסה מתוך אינסטגרם או פייסבוק, אז פותחים את הדשבורד בדפדפן הרגיל.'));
      var box = el('div', 'cl-out');
      if (ios || droid) {
        var go = el('a', 'cl-go', droid ? 'פתיחה ב-Chrome' : 'פתיחה בדפדפן');
        /* אינסטגרם באייפון חוסמת את x-safari מאז מרץ 2026. הקישור הפנימי שלה הוא היחיד שדווח שעובד, ורק בלחיצה אמיתית */
        go.href = droid ? 'intent://' + clean + '#Intent;scheme=https;package=com.android.chrome;end' : insta ? 'instagram://extbrowser/?url=' + encodeURIComponent(full) : 'x-safari-https://' + clean;
        go.addEventListener('click', function (e) {
          if (ios && !insta) { e.preventDefault(); try { window.open(go.href, '_blank'); } catch (x) {} }
          /* אם עדיין כאן אחרי רגע, הכפתור נחסם: עוברים לדרך הידנית */
          setTimeout(function () {
            if (document.hidden) return;
            how.textContent = 'הכפתור נחסם כאן. ככה פותחים בעצמכם:'; box.classList.add('on');
            go.className = 'cl-alt'; box.insertAdjacentElement('afterend', go); box.scrollIntoView({ block: 'center' });
          }, 2500);
        });
        c.appendChild(go);
      }
      var how = el('p', 'cl-how', ios || droid ? 'לא נפתח? ככה פותחים בעצמכם:' : 'ככה עושים את זה:'); how.setAttribute('role', 'status');
      box.appendChild(how);
      var ol = el('ol', 'cl-steps');
      ol.appendChild(el('li', '', 'גוללים לראש העמוד'));
      var l2 = el('li', '', 'לוחצים על '); l2.appendChild(el('b', 'cl-dots', '•••')); l2.appendChild(document.createTextNode(' בפינת המסך')); ol.appendChild(l2);
      ol.appendChild(el('li', '', 'בוחרים פתיחה בדפדפן'));
      box.appendChild(ol); c.appendChild(box);
      var cp = el('button', 'cl-alt', 'העתקת הקישור'); cp.type = 'button';
      var tip = el('p', 'cl-fine', ''); tip.hidden = true; tip.setAttribute('role', 'status');
      cp.addEventListener('click', function () {
        var done = function () { cp.textContent = 'הקישור הועתק'; tip.hidden = false; tip.textContent = ios ? 'עכשיו פותחים את Safari ומדביקים בשורת הכתובת.' : 'עכשיו פותחים את הדפדפן ומדביקים בשורת הכתובת.'; };
        try { navigator.clipboard.writeText(pageUrl()).then(done, function () { cp.textContent = pageUrl(); }); } catch (e) { cp.textContent = pageUrl(); }
      });
      c.appendChild(cp); c.appendChild(tip);
      var any = el('button', 'cl-link', 'לנסות להיכנס מכאן בכל זאת'); any.type = 'button';
      any.addEventListener('click', function () { signIn(null); });
      c.appendChild(any);
    } else {
      c.appendChild(el('p', '', CFG.lead || 'בכל רגע תדעו מה הצעד הבא, כמה החתונה עולה ואילו ספקים כבר סגרתם. נכנסים עם Google, והנתונים נשמרים בחשבון שלכם.'));
      var go1 = el('button', 'cl-go', state === 'net' || state === 'lib' ? 'לנסות שוב' : 'כניסה עם Google'); go1.type = 'button'; go1.id = 'clSignIn';
      go1.addEventListener('click', function () { if (state === 'net' || state === 'lib') location.reload(); else signIn(go1); });
      c.appendChild(go1);
      if (state !== 'net' && state !== 'lib') checkProvider(go1, msg);
    }

    c.appendChild(el('p', 'cl-fine', CFG.fine || 'את הדשבורד רואים רק אתם, ומי שתבחרו לשתף. אנחנו לא מעבירים את הפרטים שלכם לספקי חתונות.'));
    var terms = el('p', 'cl-fine'); terms.appendChild(document.createTextNode('בכניסה אתם מאשרים את '));
    var ta = el('a', '', 'מדיניות הפרטיות והתנאים'); ta.href = CFG.base + '/privacy'; terms.appendChild(ta);
    c.appendChild(terms);
    o.appendChild(c);
  });
}
/* אם הכניסה עם Google עוד לא הופעלה בשרת, אומרים את זה במקום לשלוח לדף שגיאה */
function checkProvider(btn, msg) {
  try {
    fetch(CFG.url + '/auth/v1/settings', { headers: { apikey: CFG.key } }).then(function (r) { return r.ok ? r.json() : null; }).then(function (s) {
      if (!s || !s.external || s.external.google !== false) return;
      btn.disabled = true; msg.hidden = false; msg.textContent = 'הכניסה עם Google עוד לא הופעלה. חזרו בעוד כמה דקות.';
    }, function () {});
  } catch (e) {}
}
function hideGate() { if (ov) { ov.hidden = true; ov.textContent = ''; } }

/* ---------- הפעלה ---------- */
function go() {
  if (!ready || !startFn || started) return;
  started = true;
  hideGate(); root.classList.remove('cl-wait');
  try { startFn({}); } finally { live = true; mountAccount(); backToPlace(); rsvp(); }
}

/* חשבון אחר נכנס, ובמכשיר נשארו דברים של הקודם שעוד לא נשמרו: שואלים לפני שמוחקים */
function askSwitch() {
  var prev = lsGet(UIDK), l = readLocal();
  if (GUEST || !prev || prev === user.id || !l || l.demo) return Promise.resolve();
  var b = oldBase(prev), left = !!lsGet(PDIRTY) || !b || DOCS.some(function (n) { return !same(l[n], b[n] == null && n !== 'meta' ? [] : b[n]); });
  return docsHere().then(function (n) {
    if (!left && !n) return;
    return new Promise(function (go2) {
      body(function () {
        var o = overlay(), c = el('div', 'cl-card'); c.appendChild(el('h1', '', 'נשארו כאן שינויים מחשבון אחר'));
        c.appendChild(el('p', '', 'במכשיר הזה נשארו מהחשבון הקודם ' + (left && n ? 'שינויים ומסמכים שלא נשמרו' : left ? 'שינויים שלא נשמרו' : 'מסמכים') + '. אם תמשיכו, הם יימחקו.'));
        var a = el('button', 'cl-go', 'לחזור ולהיכנס לחשבון הקודם'); a.type = 'button'; a.addEventListener('click', function () { forgetLogin(function () { location.replace(pageUrl()); }); }); c.appendChild(a);
        var d = el('button', 'cl-alt', 'להמשיך ולמחוק'); d.type = 'button'; d.id = 'clWipe'; d.addEventListener('click', function () { showLoading(); go2(); }); c.appendChild(d);
        o.appendChild(c); a.focus();
      });
    });
  });
}
function load() { return askSwitch().then(loadNow); }
function loadNow() {
  var uid = owner();
  var all = Promise.all([
    sb.from('couple_dashboards').select(COLS).eq('owner_id', uid).maybeSingle(),
    sb.from('couple_shares').select('owner_id,can_edit,partner').neq('owner_id', user.id),
    /* המפיק של המערכת מקבל רשימה, כל השאר מקבלים רשימה ריקה. תקלה כאן לא עוצרת את הדשבורד */
    GUEST ? null : sb.rpc('producer_couples').then(function (r) { return r; }, function () { return null; })
  ]);
  /* התמונה כבדה, ולכן נטענת בנפרד ולא מעכבת את הנתונים */
  /* קודם שואלים רק מתי היא השתנתה. אם זו התמונה שכבר במכשיר, לא מורידים אותה שוב */
  var pic = null, picQ = sb.from('couple_photos').select('updated_at').eq('owner_id', uid).maybeSingle().then(function (x) {
    if (x.error) return;
    var at = (x.data && x.data.updated_at) || '';
    if (!at) { pic = { v: '', at: '' }; return; }
    if (lsGet(PAT) === at && lsGet(PHOTO)) return;
    return sb.from('couple_photos').select('photo').eq('owner_id', uid).maybeSingle().then(function (y) { if (!y.error) pic = { v: (y.data && y.data.photo) || '', at: at }; });
  }).then(null, function () {});
  function usePhoto() {
    if (!pic || gone || lsGet(PDIRTY)) return;
    if (pic.at) lsSet(PAT, pic.at); else lsDel(PAT);
    if ((lsGet(PHOTO) || '') === pic.v) return;
    if (pic.v) lsSet(PHOTO, pic.v); else lsDel(PHOTO);
    if (started) window.BID_UI.photo();
  }
  /* מי שכבר עבד כאן עם החשבון הזה לא מחכה לרשת איטית או מנותקת: אחרי כמה שניות פותחים מהעותק שבמכשיר */
  /* אחרי שגילינו שהרשת איטית אבל עובדת, מחכים לה יותר */
  var slow = false; try { slow = !!sessionStorage.getItem('bid-cloud-slow'); sessionStorage.removeItem('bid-cloud-slow'); } catch (e) {}
  var hasCopy = lsGet(UIDK) === uid && !!readLocal(), gaveUp = false, touched = false;
  var first = !hasCopy ? all : Promise.race([all, new Promise(function (_, rej) {
    setTimeout(function () { gaveUp = true; rej(new Error('slow')); }, navigator.onLine === false ? 0 : slow ? 25000 : 3500);
  })]);
  if (hasCopy) {
    var mark = function () { touched = true; };
    document.addEventListener('pointerdown', mark, true); document.addEventListener('keydown', mark, true);
    /* הרשת חזרה אחרי שכבר פתחנו מהעותק: אם עוד לא נגעו בכלום, טוענים מחדש כדי לחזור לשמירה בחשבון */
    all.then(function (a) {
      if (!gaveUp || !started || touched || a[0].error) return;
      try { if (sessionStorage.getItem('bid-cloud-rl')) return; sessionStorage.setItem('bid-cloud-rl', '1'); } catch (e) { return; }
      softReload();
    }, function () {});
  }
  return first.then(function (a) {
    if (a[0].error) throw a[0].error;
    row = a[0].data || null;
    isProducer = !!(a[1].data && a[1].data.length);   /* מישהו שיתף אותי */
    isSystem = !!(a[2] && !a[2].error && Array.isArray(a[2].data) && a[2].data.length);
    if (GUEST && (!row || !row.meta || !(a[1].data || []).some(function (x) { return x.owner_id === GUEST && x.can_edit; }))) { var de = new Error('no access'); de.code = 'denied'; de.reset = !!(row && !row.meta && (a[1].data || []).some(function (x) { return x.owner_id === GUEST && x.can_edit; })); throw de; }
    /* הקישור של בן הזוג, אבל השיתוף הוא כבר לא כזה: עריכה רגילה */
    if (MATE && (a[1].data || []).some(function (x) { return x.owner_id === GUEST && x.can_edit && !x.partner; })) { location.replace(CFG.base + '?couple=' + GUEST); return new Promise(function () {}); }
    /* שותפו בתור בן או בת הזוג, ואין להם דשבורד משלהם: נכנסים ישר לדשבורד המשותף */
    var sh = (a[1].data || []).filter(function (x) { return x.partner; }), mineHere = !!readLocal() && (lsGet(UIDK) || uid) === uid;
    if (!GUEST && !(row && row.meta) && !isSystem && !mineHere && sh.length === 1 && !/[?&]own=1(&|$)/.test(location.search)) { location.replace(CFG.base + '?couple=' + encodeURIComponent(sh[0].owner_id) + '&with=1'); return new Promise(function () {}); }
    var prev = lsGet(UIDK), cloudHas = !!(row && row.meta);
    /* מכשיר ששימש חשבון אחר, או נתונים אנונימיים מול חשבון שכבר מלא: החשבון קובע */
    if ((prev && prev !== uid) || (!prev && cloudHas)) wipeLocal();
    lsSet(UIDK, uid);
    known = (row && row.client_updated_at) || 0;
    var old = oldBase(uid);
    /* הדשבורד אופס במכשיר אחר, והמכשיר הזה כבר היה מסונכרן: לא מחזירים את מה שנמחק */
    if (!cloudHas && old && old.meta) { wipeLocal(); lsSet(UIDK, uid); old = null; }
    var local = readLocal();
    base = docsOf(row);
    if (cloudHas) {
      /* מה ששונה כאן בלי רשת מתמזג עם מה ששמור בחשבון */
      var st = {}, own = !!(local && !local.demo && (old || known < (local.updatedAt || 0)));
      DOCS.forEach(function (n) { st[n] = own ? merge(old ? old[n] : base[n], local[n], base[n]) : base[n]; });
      var changed = own && DOCS.some(function (n) { return !same(st[n], base[n]); });
      lsSet(LS, JSON.stringify({ v: 1, demo: false, updatedAt: changed ? Math.max(Date.now(), known + 1) : (known || 1), meta: st.meta, lines: st.lines || [], guests: st.guests || [], tasks: st.tasks || [], schedule: st.schedule || [] }));
      lsSet(SEEN, '1');
    }
    keepBase();
    /* תמונה: מה ששונה כאן ועוד לא עלה קודם, ואחרת החשבון קובע */
    if (!GUEST && !row && lsGet(PHOTO)) lsSet(PDIRTY, '1');
    if (lsGet(PDIRTY)) photoPush();
    if (row) return Promise.race([picQ, wait(1200)]).then(function () { usePhoto(); if (!pic) picQ.then(usePhoto); });
    if (!local && (a[1].data || []).length) return askShared().then(open1);
    return open1();
    function open1() {
    /* כניסה ראשונה: פותחים שורה ריקה, וכך נרשם גם מועד ההסכמה לתנאים */
    return sb.from('couple_dashboards').insert({ owner_id: uid, consent_version: CFG.consent }).then(function (r) {
      if (r.error && r.error.code === '23503') { leave(); return new Promise(function () {}); }   /* החשבון נמחק ממכשיר אחר */
      if (r.error && r.error.code !== '23505') throw r.error;
      row = { owner_id: uid, rev: 1 }; base = docsOf(row);
      return r.error ? fetchRow().then(function (x) { row = x || row; base = docsOf(row); }) : null;
    });
    }
  }).then(function () {
    ready = true; go();
    /* רק אחרי שהחשבון ענה שאין בו תמונה מבקשים אותה. תקלה או רשת איטית לא נחשבות "אין" */
    picQ.then(function () { return offQ; }).then(function () { if (started && pic && !pic.v && !gone && (!GUEST || MATE) && !lsGet(PHOTO)) window.BID_UI.photoNone(user.id); });
  }, function (e) {
    /* כבר עבדו כאן עם החשבון הזה ואין רשת: ממשיכים מהעותק שבמכשיר, והסנכרון יחזור בטעינה הבאה */
    if (e && e.code === 'denied') showDenied(e.reset);
    else if (lsGet(UIDK) === uid && readLocal()) { rowErr = e || new Error('offline'); ready = true; go(); }
    else showGate('net');
  });
}

/* שיתפו אותו, ועוד אין לו דשבורד משלו (בן זוג, הורה): קודם מציעים את מה ששותף */
function askShared() {
  return new Promise(function (go2) {
    body(function () {
      var o = overlay(), c = el('div', 'cl-card');
      c.appendChild(el('h1', '', 'שיתפו אתכם בדשבורד')); c.appendChild(el('p', '', 'אפשר לפתוח את מה ששיתפו אתכם, או להתחיל דשבורד לחתונה שלכם.'));
      var a = el('a', 'cl-go', 'לדשבורד ששיתפו אתכם'); a.href = CFG.base + '/shared'; c.appendChild(a);
      var b = el('button', 'cl-alt', 'להתחיל דשבורד חדש'); b.type = 'button'; b.id = 'clOwn'; b.addEventListener('click', function () { showLoading(); go2(); }); c.appendChild(b);
      o.appendChild(c); a.focus();
    });
  });
}
/* מי שמחובר כאן לפי הדפדפן, גם כשאין רשת לחדש את החיבור */
function storedUser() {
  try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^sb-.*-auth-token$/.test(k)) { var v = JSON.parse(rawGet.call(localStorage, k)); if (v && v.user) return v.user; } } } catch (e) {}
  return null;
}
function boot() {
  if (!window.supabase || !window.supabase.createClient || !CFG.url || !CFG.key) { showGate('lib'); return; }
  showLoading(); ownOn();
  var q = new URLSearchParams(location.search), failed = q.has('error') || q.has('error_description');
  try {
    sb = window.supabase.createClient(CFG.url, CFG.key, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true } });
  } catch (e) { showGate('lib'); return; }
  var su = GUEST ? null : storedUser(), copy = su && lsGet(UIDK) === su.id && !!readLocal(), late = false;
  function offline() { if (started || user || gated) return; late = true; user = su; rowErr = new Error('offline'); ready = true; go(); }
  if (back1) copy = false;
  if (copy) setTimeout(offline, navigator.onLine === false ? 300 : 5000);
  ownFinish().then(null, function (e) { if (e && e.name === 'AuthRetryableFetchError') throw e; failed = true; }).then(function () { return sb.auth.getSession(); }).then(function (res) {
    var s = res && res.data && res.data.session;
    if (late) return null;
    if (!s && copy && res && res.error && isNet(res.error)) { offline(); return null; }
    if (failed) { try { history.replaceState(null, '', location.pathname + (GUEST ? '?couple=' + GUEST + (MATE ? '&with=1' : '') : '')); } catch (e) {} }
    if (!s) { gated = true; showGate(failed ? 'err' : 'in'); return null; }
    user = s.user;
    return load();
  }).catch(function () { if (copy) offline(); else showGate('net'); });

  sb.auth.onAuthStateChange(function (ev) {
    if (ev !== 'SIGNED_OUT' || !started) return;
    /* הכניסה פגה באמצע טופס (ולא יציאה מרצון): נותנים לסיים, השמירה נשארת במכשיר ועולה בכניסה הבאה */
    /* מפיק: לא משאירים את הנתונים של הזוג על המסך */
    if (GUEST && !gone) { try { if (window.BID_UI.dirty() || document.querySelector('dialog[open]')) sessionStorage.setItem('bid-out', '1'); } catch (e) {} gone = true; document.body.textContent = ''; location.replace(pageUrl()); return; }
    (function out() {
      if (!gone && lsGet(UIDK) && document.querySelector('dialog[open]')) { setTimeout(out, 700); return; }
      try { location.replace(pageUrl()); } catch (e) {}
    })();
  });

  /* עבודה משותפת: בודקים מדי פעם אם נשמר משהו ממקום אחר, ומרעננים כשנוח */
  document.addEventListener('visibilitychange', checkRemote);
  window.addEventListener('storage', function (e) {
    if (e.key === LS && !GUEST && live) { var t = parse(e.newValue), b0 = other ? other.base : parse(e.oldValue); if (t && b0) { other = { base: b0, theirs: t }; drainTabs(); } return; }
    if (e.key === BASEK && !GUEST) { lastCheck = 0; checkRemote(); } });
  window.addEventListener('online', function () { recover(); if (lsGet(PDIRTY)) photoNow(); });
  setInterval(recover, 12000); setInterval(drainTabs, 1000);
  setInterval(checkRemote, 20000);
  setInterval(refreshWhenIdle, 1000);
  ['pointerdown', 'keydown', 'input'].forEach(function (t) { document.addEventListener(t, function () { lastTouch = Date.now(); }, true); });
  window.addEventListener('beforeunload', function (e) { if (GUEST && live && !gone && (saveBad || pending || window.BID_UI.dirty() || (MATE && lsGet(PDIRTY)))) { e.preventDefault(); e.returnValue = ''; } });
}

/* ---------- החשבון: שיתוף, יציאה, מחיקה ---------- */
function leave() {
  try { sessionStorage.removeItem('bid-setup'); } catch (e) {}
  gone = true;
  lsDel('bid-meet-draft');   /* טיוטת פגישה של המפיק */
  /* במכשיר יש עותק של חשבון אחר: לא נוגעים בו. מי שייכנס לדשבורד יישאל */
  var prev = lsGet(UIDK); if (!prev || !user || prev === user.id) { wipeLocal(); lsDel(UIDK); }
  var done = function () { location.replace(pageUrl()); };
  started = false;
  forgetLogin(done);
}
/* גם בלי רשת: החיבור נמחק מהמכשיר הזה */
function forgetLogin(done) {
  var forget = function () { try { Object.keys(localStorage).forEach(function (k) { if (/^sb-.*-auth-token/.test(k)) rawRemove.call(localStorage, k); }); } catch (e) {} done(); };
  Promise.race([sb.auth.signOut({ scope: 'local' }), wait(4000)]).then(forget, forget);
}
/* מה יימחק מהמכשיר אם יוצאים עכשיו */
function docsHere() {
  return new Promise(function (ok) {
    try {
      var q = window.indexedDB.open('bid-files', 1);
      q.onupgradeneeded = function () { q.transaction.abort(); };   /* אין כאן מסמכים, ולא יוצרים כלום */
      q.onerror = function (e) { if (e.preventDefault) e.preventDefault(); ok(0); };
      q.onsuccess = function () { try { var c = q.result.transaction('f').objectStore('f').count(); c.onsuccess = function () { q.result.close(); ok(c.result); }; c.onerror = function () { ok(0); }; } catch (e) { ok(0); } };
    } catch (e) { ok(0); }
  });
}
function exitWarn() {
  var mineHere = lsGet(UIDK) === user.id, l = mineHere ? readLocal() : null;
  return (l && !l.demo ? docsHere() : Promise.resolve(0)).then(function (n) {
    var w = [];
    if (mineHere && unsaved()) w.push('יש שינויים שעוד לא נשמרו בחשבון, ובלי חיבור הם יימחקו.');
    if (window.BID_MEET && window.BID_MEET.dirty()) w.push('יש פגישה שעוד לא נשמרה, ויציאה מוחקת את מה שלא נשמר.');
    if (n) w.push((n === 1 ? 'מסמך אחד שצירפתם שמור' : n + ' מסמכים שצירפתם שמורים') + ' רק במכשיר הזה, ' + (n === 1 ? 'ויציאה מוחקת אותו.' : 'ויציאה מוחקת אותם.'));
    return w.join(' ');
  });
}
function exitAsk() { exitWarn().then(exitCard); }
function exitCard(t) {
  if (!t) { leave(); return; }
  var d = el('dialog', 'cl-dlg'), b = el('div', 'cl-in'), h = el('h3', '', 'לצאת מהחשבון?'), p = el('p', '', t), q = el('div', 'cl-row'), y = el('button', 'cl-btn cl-danger', 'לצאת בכל זאת'), n = el('button', 'cl-btn', 'להישאר');
  h.id = 'clExT'; d.setAttribute('aria-labelledby', 'clExT'); y.type = n.type = 'button'; y.id = 'clOutYes'; p.style.margin = 0;
  y.addEventListener('click', leave); n.addEventListener('click', function () { d.close(); }); d.addEventListener('close', function () { d.remove(); });
  q.appendChild(y); q.appendChild(n); b.appendChild(h); b.appendChild(p); b.appendChild(q); d.appendChild(b); document.body.appendChild(d); d.showModal(); n.focus();
}
/* ---------- מפיק שעורך דשבורד של זוג ---------- */
var guestBar = null;
function mountGuest() {
  if (MATE) { mountMate(); return; }
  root.classList.add('cl-guest'); document.title = ((row && row.meta && row.meta.a) || '') + ' ו' + ((row && row.meta && row.meta.b) || '') + ' | Before I Do Event';
  guestBar = el('div', 'cl-gbar');
  var m = (row && row.meta) || {};
  guestBar.appendChild(el('b', '', 'הדשבורד של ' + (m.a || '') + ' ו' + (m.b || '')));
  var gs = el('span', '', ''); gs.setAttribute('role', 'status'); guestBar.appendChild(gs);
  var a = el('a', 'cl-btn', 'חזרה'); a.href = CFG.base + '/shared#' + GUEST; guestBar.appendChild(a);
  a.addEventListener('click', function (e) {
    if (denied || !window.BID_UI.dirty()) return;
    e.preventDefault(); a.textContent = 'שומרים';
    window.BID_UI.flush(12000).then(function (ok) { a.textContent = 'חזרה'; if (ok && !saveBad) location.href = a.href; else { saveBad = true; paintGuest(); } });
  });
  setInterval(paintGuest, 400);
  var w = document.querySelector('main.wrap'); w.insertBefore(guestBar, w.firstChild);
  paintGuest();
}
/* אותו מסך כמו לכל זוג. מוסתר רק מה ששייך לחשבון של מי שפתח: גיבוי ואיפוס */
function mountMate() {
  root.classList.add('cl-mate');
  var chip = document.getElementById('save'), b = el('button', 'cl-acct'), mail = user.email || ''; b.type = 'button'; b.id = 'clAcct'; b.setAttribute('aria-label', 'החשבון שלכם');
  b.appendChild(el('i', '', mail.charAt(0) || '♥')); b.appendChild(el('span', '', 'החשבון שלכם')); b.addEventListener('click', mateAccount);
  if (chip && chip.parentNode) chip.parentNode.insertBefore(b, chip.nextSibling); else document.body.appendChild(b);
  var sh = document.getElementById('clShareGo'); if (sh) sh.addEventListener('click', mateAccount);
  /* פס למעלה רק כשמשהו לא נשמר */
  guestBar = el('div', 'cl-gbar'); guestBar.appendChild(el('b', '', 'שימו לב')); var gs = el('span'); gs.setAttribute('role', 'status'); guestBar.appendChild(gs);
  var w = document.querySelector('main.wrap'); w.insertBefore(guestBar, w.firstChild); setInterval(paintGuest, 400); paintGuest();
  contract();
}
/* החשבון של בן או בת הזוג: יציאה, או פתיחת דשבורד נפרד. השיתוף והמחיקה נשארים אצל מי שפתחו */
function mateAccount() {
  var d = el('dialog', 'cl-dlg'), b = el('div', 'cl-in'), h = el('h3', '', 'החשבון שלכם'), q = el('div', 'cl-row'), err = el('p', 'cl-err');
  h.id = 'clMateT'; d.setAttribute('aria-labelledby', 'clMateT'); err.setAttribute('role', 'alert'); err.hidden = true;
  b.appendChild(h); b.appendChild(el('p', 'cl-mail', user.email || ''));
  b.appendChild(el('p', 'cl-note', 'הדשבורד הזה משותף, וכל שינוי נשמר אצל כולם. את רשימת השיתוף מנהל מי שפתח אותו.'));
  b.appendChild(err);
  function leaving(btn, then) {
    var t = btn.textContent; btn.disabled = true; btn.textContent = 'שומרים';
    Promise.all([window.BID_UI.flush(12000), Promise.race([photoNow(), wait(12000)])]).then(function (z) { var ok = z[0] && !lsGet(PDIRTY); btn.disabled = false; btn.textContent = t; if (denied || (ok && !saveBad)) then(); else { err.hidden = false; err.textContent = 'השינוי האחרון עוד לא נשמר. בדקו את החיבור ונסו שוב.'; } });
  }
  var out = el('button', 'cl-btn', 'יציאה מהחשבון'), own = el('a', '', 'להתחיל דשבורד נפרד'), x = el('button', 'cl-btn', 'סגירה'); out.type = x.type = 'button'; out.id = 'clOut'; own.id = 'clMateOwn'; own.href = CFG.base + '?own=1';
  out.addEventListener('click', function () { leaving(out, leave); });
  own.addEventListener('click', function (e) { e.preventDefault(); leaving(own, function () { location.href = own.href; }); });
  x.addEventListener('click', function () { d.close(); }); d.addEventListener('close', function () { d.remove(); });
  q.appendChild(x); q.appendChild(out); b.appendChild(q);
  var foot = el('div', 'cl-foot'), pv = el('a', '', 'מדיניות פרטיות'); pv.href = CFG.base + '/privacy'; foot.appendChild(own); foot.appendChild(pv); b.appendChild(foot);
  d.appendChild(b); document.body.appendChild(d); d.showModal(); h.tabIndex = -1; h.focus();
}
function paintGuest() {
  if (!GUEST || !guestBar) return;
  var bad = saveBad || denied, t = denied ? 'אין יותר הרשאת עריכה.' + (saveBad || window.BID_UI.dirty() ? ' מה ששיניתם עכשיו לא נשמר.' : '') : saveBad ? 'השינוי האחרון עוד לא נשמר. מנסים שוב, אל תסגרו את העמוד.' : window.BID_UI.dirty() ? 'שומרים' : 'הכול נשמר';
  guestBar.classList.toggle('bad', bad); if (MATE) guestBar.hidden = !bad;
  if (guestBar.children[1].textContent !== t) guestBar.children[1].textContent = t;
}
function showDenied(reset) {
  body(function () {
    var o = overlay(), c = el('div', 'cl-card');
    c.appendChild(el('h1', '', reset ? 'הדשבורד התחיל מחדש' : 'אין הרשאת עריכה'));
    c.appendChild(el('p', '', reset ? 'הזוג התחיל את הדשבורד מחדש. אפשר לחזור אחרי שהפרטים ימולאו.' : 'עוד לא נתנו לכם הרשאת עריכה, או שהסירו אותה.'));
    var a = el('a', 'cl-go', 'חזרה'); a.href = CFG.base + (MATE ? '' : '/shared'); c.appendChild(a); o.appendChild(c);
  });
}
function mountAccount() {
  if (GUEST) { if (user) { mountGuest(); calledOff(); } return; }
  if (!user || document.getElementById('clAcct')) return;
  var chip = document.getElementById('save');
  var b = el('button', 'cl-acct'); b.type = 'button'; b.id = 'clAcct';
  b.setAttribute('aria-label', 'חשבון ושיתוף');
  var mail = user.email || '';
  b.appendChild(el('i', '', (mail.charAt(0) || '♥')));
  b.appendChild(el('span', '', 'חשבון ושיתוף'));
  b.addEventListener('click', openAccount);
  /* מתוך ״לתכנן יחד״: מי שמתחתנים יחד גם עורכים יחד */
  window.BID_SHARE = function () { openAccount(); var l = document.getElementById('clLevel'), m = document.getElementById('clEmail'); if (l) l.value = 'mate'; if (m) m.focus(); };
  var sh = document.getElementById('clShareGo'); if (sh) sh.addEventListener('click', openAccount);
  if (chip && chip.parentNode) chip.parentNode.insertBefore(b, chip.nextSibling); else document.body.appendChild(b);
  if (isSystem) { var w = document.querySelector('main.wrap'); w.insertBefore(switcher('own'), w.firstChild); }
  askedAccess(); meetings(); contract(); policyNews(); calledOff();
}
/* מי שהוא גם זוג וגם המפיק של המערכת, מאותו מייל: מעבר בלחיצה בין שני הדשבורדים */
function switcher(at) {
  var n = el('nav', 'cl-switch'); n.setAttribute('aria-label', 'מעבר בין הדשבורדים שלכם');
  [['own', 'החתונה שלי', ''], ['producer', 'דשבורד המפיק', '/shared']].forEach(function (x) {
    var a = el('a', '', x[1]); a.href = CFG.base + x[2]; if (x[0] === at) a.setAttribute('aria-current', 'page'); n.appendChild(a);
  });
  return n;
}
/* Before I Do Event ביקשו לצפות. כלום לא נפתח עד שהזוג מאשר, והאישור הוא לצפייה בלבד */
function askedAccess() {
  if (GUEST || !user || rowErr || document.getElementById('clReq')) return;
  sb.from('couple_access_requests').select('status').eq('owner_id', user.id).eq('status', 'pending').maybeSingle().then(function (r) {
    if (r.error || !r.data) return;
    return sb.from('couple_shares').select('email').eq('owner_id', user.id).eq('email', BIDO).maybeSingle().then(function (x) { if (!x.error && !x.data) drawAsk(); });
  }).then(null, function () {});
}
function drawAsk() {
  if (document.getElementById('clReq')) return;
  var c = el('section', 'cl-req'), h = el('h2', '', 'Before I Do Event מבקשים לצפות בדשבורד שלכם'), said = el('p', 'cl-said'), q = el('div', 'cl-row');
  c.id = 'clReq'; h.id = 'clReqT'; h.tabIndex = -1; c.setAttribute('aria-labelledby', 'clReqT'); said.setAttribute('role', 'status');
  c.appendChild(h);
  var p = el('p', '', 'אם תאשרו, נראה את התקציב, הספקים, המוזמנים, המשימות, הלו״ז והתמונה, בלי לערוך. את המסמכים שצירפתם לא רואים בצפייה הזאת. אפשר להפסיק בכל רגע בחלון ״חשבון ושיתוף״.'); c.appendChild(p);
  var yes = el('button', 'cl-btn cl-pri', 'לאשר צפייה'), no = el('button', 'cl-btn', 'לא עכשיו'); yes.type = no.type = 'button'; yes.id = 'clReqYes'; no.id = 'clReqNo';
  function answer(ok) {
    yes.disabled = no.disabled = true; said.textContent = '';
    sb.rpc('answer_access_request', { p_approve: ok }).then(function (r) {
      if (r.error) throw r.error;
      q.remove(); p.textContent = r.data === 'approved' ? 'אישרתם. מעכשיו נוכל לצפות בדשבורד. כדי להפסיק: ״חשבון ושיתוף״, ואז ״הסרה״.' : r.data === 'declined' ? 'בסדר גמור. לא ראינו כלום, ולא נבקש שוב בחודש הקרוב.' : 'הבקשה כבר לא פתוחה.';
      h.textContent = r.data === 'approved' ? 'תודה, אנחנו איתכם' : 'קיבלנו'; h.focus();
      setTimeout(function () { c.remove(); }, 12000);
    }).catch(function (e) { yes.disabled = no.disabled = false; said.textContent = e && e.code === '23514' ? 'הדשבורד כבר משותף עם 10 אנשים. הסירו מישהו בחלון ״חשבון ושיתוף״ ונסו שוב.' : 'זה לא נשמר. בדקו את החיבור ונסו שוב.'; });
  }
  yes.addEventListener('click', function () { answer(true); }); no.addEventListener('click', function () { answer(false); });
  q.appendChild(yes); q.appendChild(no); c.appendChild(q); c.appendChild(said);
  var w = document.querySelector('main.wrap'), top = window.scrollY < 160, t0 = lastTouch;
  /* הדפדפן שומר את המקום בעמוד ומזיז את ההודעה אל מחוץ למסך. מי שבראש העמוד צריך לראות אותה */
  if (top) root.style.overflowAnchor = 'none';
  w.insertBefore(c, w.firstChild);
  if (top) { window.scrollTo(0, 0); [60, 250, 600].forEach(function (ms) { setTimeout(function () { if (lastTouch === t0 && window.scrollY < 500) window.scrollTo(0, 0); if (ms === 600) root.style.overflowAnchor = ''; }, ms); }); }
}
/* החתונה בוטלה, והמפיק סימן: בלי ספירה לאחור ובלי מזל טוב. נשמר במכשיר, כדי שלא יופיעו לרגע בכניסה הבאה */
var offQ = null;
function calledOff() {
  if ((GUEST && !MATE) || !user || rowErr) return;
  var K = 'bid-off', id = owner();
  function draw(on) { root.classList.toggle('bid-off', on); }
  draw(lsGet(K) === id);
  offQ = sb.from('couple_closures').select('reason').eq('owner_id', id).eq('reason', 'cancelled').maybeSingle().then(function (r) {
    if (r.error) return;
    if (r.data) lsSet(K, id); else if (lsGet(K) === id) lsDel(K);
    draw(!!r.data);
  }, function () {});
}
/* אישורי הגעה בקישור. האורח עונה בעמוד rsvp בלי כניסה, והתשובה נשמרת בטבלה נפרדת (couple_rsvp).
   כאן קוראים אותה ומכניסים לרשימת המוזמנים, רק כשהכול שמור ואף אחד לא באמצע משהו */
var rsLast = '', rsOn = false, rsBusy = false, rsWait = [];
function rsvp() {
  if (!user || rowErr) return;
  window.BID_RSVP = null;
  function url(t) { return location.origin + CFG.base + '/rsvp#' + t; }
  function links(ids) {
    /* הקישור נוצר רק להזמנה שכבר שמורה בחשבון */
    return window.BID_UI.flush(8000).then(function (saved) {
      if (!saved || !row || !row.meta) throw new Error('unsaved');
      var out = {}, parts = []; for (var i = 0; i < ids.length; i += 500) parts.push(ids.slice(i, i + 500));
      return parts.reduce(function (p, part) {
        return p.then(function () { return sb.rpc('rsvp_links', { p_owner: owner(), p_guests: part }); }).then(function (r) { if (r.error) throw r.error; (r.data || []).forEach(function (x) { out[x.guest_id] = url(x.token); }); });
      }, Promise.resolve()).then(function () { return out; });
    });
  }
  function ask() {
    if (rsBusy || gone || document.visibilityState !== 'visible') return; rsBusy = true;
    var q = sb.from('couple_rsvp').select('guest_id,status,count,answered_at').eq('owner_id', owner()).not('answered_at', 'is', null).order('answered_at', { ascending: false });
    (rsLast ? q.gt('answered_at', rsLast) : q).then(function (r) {
      rsBusy = false; if (r.error || gone) return;
      if (!rsOn) { rsOn = true; window.BID_RSVP = { links: links }; if (!busyHere()) window.BID_UI.rsvpOn(); }
      if (r.data && r.data.length) { rsLast = r.data[0].answered_at; rsWait = rsWait.concat(r.data); take(); }
    }, function () { rsBusy = false; });
  }
  function take() {
    if (!rsWait.length || gone || stale || pending || saveBad || busyHere() || window.BID_UI.dirty() || document.visibilityState !== 'visible') return;
    var a = rsWait; rsWait = []; a.sort(function (x, y) { return Date.parse(x.answered_at) - Date.parse(y.answered_at); }); window.BID_UI.rsvp(a);
  }
  ask(); setInterval(ask, 30000); setInterval(take, 1500); document.addEventListener('visibilitychange', ask);
}
/* סיכומי פגישות ש-Before I Do Event שיתפו עם הזוג. לקריאה בלבד, במסך הבית */
function meetings() {
  if (GUEST || !user || rowErr || document.getElementById('clMeets')) return;
  sb.from('couple_meeting_shares').select('meeting_id,content,updated_at').order('updated_at', { ascending: false }).then(function (r) {
    if (r.error || !r.data || !r.data.length || document.getElementById('clMeets')) return;
    var top = document.getElementById('top'); if (!top) return;
    var c = el('section', 'cl-req cl-meets'), h = el('h2', '', 'סיכומי הפגישות שלנו'); c.id = 'clMeets'; h.id = 'clMeetsT'; c.setAttribute('aria-labelledby', 'clMeetsT'); c.dataset.screen = 'top'; c.appendChild(h);
    c.appendChild(el('p', '', 'מה שסיכמתם עם Before I Do Event. לצפייה בלבד.'));
    var fmt = function (s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? +m[3] + '.' + +m[2] + '.' + m[1] : ''; };
    r.data.forEach(function (x) {
      var k = x.content || {}, d = el('details'), n = (k.tasks || []).filter(function (t) { return !t.done; }).length;
      d.appendChild(el('summary', '', 'פגישה, ' + fmt(k.date) + (n ? (n === 1 ? ' · משימה אחת לכם' : ' · ' + n + ' משימות לכם') : '')));
      var b = el('div', 'cl-mbody');
      if ((k.tasks || []).length) { b.appendChild(el('b', '', 'מה נשאר לכם')); var u = el('ul'); k.tasks.forEach(function (t) { u.appendChild(el('li', t.done ? 'done' : '', t.x + (t.due ? ', עד ' + fmt(t.due) : ''))); }); b.appendChild(u); }
      (k.answers || []).forEach(function (a) { b.appendChild(el('b', '', a.q)); b.appendChild(el('p', '', a.a)); });
      if (!b.childNodes.length) b.appendChild(el('p', '', 'עוד אין כאן סיכום.'));
      d.appendChild(b); c.appendChild(d);
    });
    top.parentNode.insertBefore(c, top.nextSibling);
  }, function () {});
}
/* החוזה של הזוג עם Before I Do. המפיק מעלה, הזוג רק פותח */
function contract() {
  if ((GUEST && !MATE) || !user || rowErr) return;
  sb.from('couple_contracts').select('path,name,type,size').eq('owner_id', owner()).maybeSingle().then(function (r) {
    if (r.error || !r.data || !r.data.path || document.getElementById('clContract')) return;
    var x = r.data, top = document.getElementById('top'); if (!top) return;
    var c = el('section', 'cl-req'), h = el('h2', '', 'החוזה שלכם עם Before I Do'), q = el('div', 'cl-row'), b = el('button', 'cl-btn', 'פתיחת החוזה');
    c.id = 'clContract'; h.id = 'clContractT'; c.setAttribute('aria-labelledby', 'clContractT'); c.dataset.screen = 'top';
    c.appendChild(h); c.appendChild(el('p', '', 'רואים אותו רק שניכם ואנחנו.'));
    b.type = 'button'; b.addEventListener('click', function () { window.BID_UI.doc({ name: x.name || 'החוזה', type: x.type || 'application/pdf' }, function () { return getFile(x.path); }); });
    q.appendChild(b); c.appendChild(q); top.parentNode.insertBefore(c, top.nextSibling);
  }, function () {});
}
/* הבטחנו בעמוד הפרטיות להודיע כאן על שינוי מהותי. מי שנרשם לפני העדכון רואה את זה פעם אחת */
function policyNews() {
  var K = 'bid-policy-seen';
  if (GUEST || !row || !row.created_at || String(row.created_at).slice(0, 10) >= CFG.policy || lsGet(K) === CFG.policy || document.getElementById('clNews')) return;
  var c = el('section', 'cl-req'), h = el('h2', '', 'עדכנו את מדיניות הפרטיות'), q = el('div', 'cl-row'), a = el('a', 'cl-btn', 'לקריאה'), b = el('button', 'cl-btn cl-pri', 'הבנתי'); c.id = 'clNews'; h.id = 'clNewsT'; c.setAttribute('aria-labelledby', 'clNewsT'); c.dataset.screen = 'top';
  c.appendChild(h); c.appendChild(el('p', '', 'כשנכנסים לדשבורד, אנחנו רואים את השם והמייל שלכם. את תוכן הדשבורד אנחנו לא רואים בלי אישור שלכם.'));
  /* מי שנרשם לפני 31.12.2026 אולי עוד לא ראה את העדכון הקודם, על המסמכים */
  if (String(row.created_at).slice(0, 10) < '2026-12-31') c.appendChild(el('p', '', 'מסמכים שתצרפו לספקים יישמרו מעכשיו בחשבון שלכם, ואם אנחנו מפיקים לכם את החתונה, אנחנו עשויים לשמור עותק גם אצלנו לגיבוי ולעבור עליו, גם בעזרת AI, כדי להשלים פרטים בדשבורד. הוספנו גם הסבר על החוזה ועל סיכומי הפגישות: מה נשמר, מי רואה, ואיך מוחקים.'));
  a.href = CFG.base + '/privacy'; b.type = 'button'; b.addEventListener('click', function () { lsSet(K, CFG.policy); c.remove(); });
  q.appendChild(b); q.appendChild(a); c.appendChild(q); var top = document.getElementById('top'); if (top) top.parentNode.insertBefore(c, top.nextSibling);
}
/* שיתוף לפי מייל. ברירת המחדל: אף אחד. הזוג מוסיף, בוחר צפייה או עריכה, ומסיר. */
function shareBox() {
  var err;
  var box = el('div', 'cl-box'); box.id = 'clShare';
  box.appendChild(el('b', '', 'מי עוד רואה את הדשבורד'));
  var list = el('ul', 'cl-shares'), empty = el('small', '', 'כרגע רק אתם.'), items = [];
  err = el('p', 'cl-err'); err.id = 'clShareErr'; err.setAttribute('role', 'alert'); err.hidden = true;
  var said = el('p', 'cl-said'); said.setAttribute('role', 'status');
  function fail(t, field) { said.textContent = ''; err.hidden = false; err.textContent = t || 'לא הצלחנו לעדכן את השיתוף. נסו שוב.'; if (field) { inp.setAttribute('aria-invalid', 'true'); inp.focus(); } }
  function clearErr() { err.hidden = true; inp.removeAttribute('aria-invalid'); }
  function run(q, then, words, at) { clearErr(); return q.then(function (r) { if (r.error) throw r.error; then(); draw(); said.textContent = words; var f = at && list.querySelector('[data-em="' + CSS.escape(at) + '"]'); (f || inp).focus(); }).catch(function (e) { fail(e && e.code === '23514' ? (items.length >= 10 ? 'הגעתם ל-10 אנשים, וזה המקסימום. כדי להוסיף, הסירו מישהו מהרשימה.' : 'המייל לא נראה תקין. בדקו אותו ונסו שוב.') : '', !!e && e.code === '23514'); draw(); }); }
  function label(e) { return e === BIDO ? 'Before I Do Event' : e; }
  function kind(x) { return x.partner ? 'mate' : x.can_edit ? 'edit' : 'view'; }
  function level(val, name, bido) {
    var s = el('select', 'cl-inp'); s.setAttribute('aria-label', 'הרשאה עבור ' + name);
    [['view', 'צפייה בלבד'], ['edit', 'צפייה ועריכה'], ['mate', 'בן או בת הזוג']].forEach(function (o) { if (o[0] === 'mate' && bido) return; var x = el('option', '', o[1]); x.value = o[0]; s.appendChild(x); });
    s.value = val; return s;
  }
  function T() { return sb.from('couple_shares'); }
  function add(email, how1) {
    var edit = how1 !== 'view', mate = how1 === 'mate';
    if (items.some(function (x) { return x.email === email; })) { fail('המייל הזה כבר ברשימה.', true); return Promise.resolve(); }
    return run(T().insert({ owner_id: user.id, email: email, can_edit: edit, partner: mate }), function () { items.push({ email: email, can_edit: edit, partner: mate }); inp.value = ''; lv.value = ''; }, email === BIDO ? 'השיתוף הופעל. צוות Before I Do Event יכול עכשיו לראות ' + (edit ? 'ולערוך ' : '') + 'את הדשבורד שלכם. אין צורך לשלוח לנו קישור.' : 'הדשבורד משותף עכשיו עם ' + label(email) + '. נשאר לשלוח את הקישור.');
  }
  function draw() {
    list.textContent = ''; empty.hidden = items.length > 0; quick.hidden = items.some(function (x) { return x.email === BIDO; }); link.hidden = how.hidden = !items.some(function (x) { return x.email !== BIDO; });
    items.forEach(function (x) {
      var li = el('li'), nm = el('span', x.email === BIDO ? '' : 'cl-em', label(x.email)), s = level(kind(x), label(x.email), x.email === BIDO); s.dataset.em = x.email;
      s.addEventListener('change', function () { var want = s.value !== 'view', mate = s.value === 'mate'; s.disabled = true; run(T().update({ can_edit: want, partner: mate }).eq('owner_id', user.id).eq('email', x.email), function () { x.can_edit = want; x.partner = mate; }, 'ההרשאה עודכנה.', x.email); });
      var rm = el('button', 'cl-link', 'הסרה'); rm.type = 'button'; rm.setAttribute('aria-label', 'הסרת ' + label(x.email));
      rm.addEventListener('click', function () { rm.disabled = true; run(T().delete().eq('owner_id', user.id).eq('email', x.email), function () { items.splice(items.indexOf(x), 1); }, label(x.email) + ' כבר לא רואה את הדשבורד.'); });
      li.appendChild(nm); li.appendChild(s); li.appendChild(rm); list.appendChild(li);
    });
  }
  box.appendChild(empty); box.appendChild(list);
  var form = el('form', 'cl-add'); form.noValidate = true;
  var lb = el('label', '', 'עם מי עוד לשתף? בן הזוג או בת הזוג, ההורים או המפיק'); lb.htmlFor = 'clEmail'; form.appendChild(lb);
  var inp = el('input', 'cl-inp'); inp.id = 'clEmail'; inp.type = 'email'; inp.dir = 'ltr'; inp.placeholder = 'name@gmail.com'; inp.autocomplete = 'off'; inp.setAttribute('aria-describedby', 'clShareErr'); inp.addEventListener('input', clearErr); form.appendChild(inp); form.appendChild(err);
  var lv = level('view', 'המייל החדש'); lv.id = 'clLevel';
  /* בלי ברירת מחדל: מי שמשתף אומר בעצמו מה מותר */
  var none = el('option', '', 'צפייה או עריכה?'); none.value = ''; lv.insertBefore(none, lv.firstChild); lv.value = '';
  lv.options[1].textContent = 'צפייה בלבד, למשל להורים'; lv.options[2].textContent = 'צפייה ועריכה, למשל למפיק'; lv.options[3].textContent = 'בן או בת הזוג: עריכה של הכול, כולל התמונה והמסמכים';
  function picked() { if (lv.value) return true; err.hidden = false; err.textContent = 'בחרו קודם: רק צפייה, או גם עריכה.'; lv.focus(); return false; }
  lv.addEventListener('change', clearErr); form.appendChild(lv);
  var ok = el('button', 'cl-btn cl-pri', 'שיתוף'); ok.type = 'submit'; ok.id = 'clAdd'; form.appendChild(ok);
  form.addEventListener('submit', function (e) {
    e.preventDefault(); var v = inp.value.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { fail('כתבו כתובת מייל מלאה.', true); return; }
    if (v === String(user.email || '').toLowerCase()) { fail('זה המייל שלכם. כתבו את המייל של מי שתרצו לשתף.', true); return; }
    if (!picked()) return;
    ok.disabled = true; add(v, lv.value).then(function () { ok.disabled = false; });
  });
  box.appendChild(form); box.appendChild(said);
  var quick = el('button', 'cl-btn', 'שיתוף עם Before I Do Event'); quick.type = 'button'; quick.id = 'clQuick';
  var sureT = 0, word = quick.textContent;
  /* כאן נפתח כל הדשבורד בלחיצה, אז אומרים קודם מה זה נותן */
  lv.addEventListener('change', function () { sureT = 0; quick.textContent = word; });
  quick.addEventListener('click', function () {
    if (!picked()) return;
    if (lv.value === 'mate') { err.hidden = false; err.textContent = 'לשיתוף עם Before I Do Event בוחרים צפייה או עריכה.'; lv.focus(); return; }
    if (!sureT) { sureT = Date.now(); quick.textContent = lv.value === 'edit' ? 'לאשר? נוכל לראות ולערוך, חוץ מהמסמכים' : 'לאשר? נוכל לראות, בלי לערוך ובלי המסמכים'; return; }
    if (Date.now() - sureT < 400) return; sureT = 0; quick.textContent = word; quick.disabled = true; add(BIDO, lv.value).then(function () { quick.disabled = false; }); });
  var link = el('button', 'cl-btn', 'העתקת קישור לשליחה'); link.type = 'button'; link.id = 'clCopy';
  link.addEventListener('click', function () { var u = location.origin + CFG.base + '/shared'; try { navigator.clipboard.writeText(u).then(function () { said.textContent = 'הקישור הועתק. הדביקו אותו בהודעה.'; }, function () { link.textContent = u; }); } catch (e) { link.textContent = u; } });
  box.appendChild(el('small', '', 'מי שתבחרו יראה את התקציב, הספקים, המוזמנים והתמונה. את המסמכים שצירפתם פותח בדשבורד רק בן או בת הזוג. אפשר להפסיק את השיתוף בכל רגע.'));
  var how = el('small', '', 'הוספתם מישהו לפי מייל? שלחו את הקישור. הכניסה היא עם Google, מאותה כתובת מייל.'); how.hidden = true; box.appendChild(how);
  box.appendChild(link);
  box.appendChild(quick);
  quick.hidden = link.hidden = empty.hidden = true;
  T().select('email,can_edit,partner').eq('owner_id', user.id).order('created_at').then(function (r) { if (r.error) throw r.error; items = r.data || []; draw(); }).catch(function () { fail('לא הצלחנו לטעון את רשימת השיתוף. סגרו ונסו שוב.'); });
  return box;
}
function openAccount() {
  if (!acctDlg) { acctDlg = el('dialog', 'cl-dlg'); acctDlg.setAttribute('aria-labelledby', 'clAcctT'); document.body.appendChild(acctDlg); }
  var d = acctDlg; d.textContent = '';
  var box = el('div', 'cl-in');
  var h = el('h3', '', 'חשבון ושיתוף'); h.id = 'clAcctT'; box.appendChild(h);
  box.appendChild(el('p', 'cl-mail', user.email || ''));

  var err = el('p', 'cl-err'); err.setAttribute('role', 'alert'); err.hidden = true;

  box.appendChild(shareBox());
  if (row && row.guest_edit_at) box.appendChild(el('p', 'cl-note', 'עריכה אחרונה של מי ששיתפתם: ' + (row.guest_edit_by || '') + ', ' + new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(row.guest_edit_at))));

  box.appendChild(el('p', 'cl-note', 'מסמכים שתצרפו לספקים נשמרים בחשבון. מסמך שכתוב לידו ״במכשיר הזה בלבד״ נמחק ביציאה מהחשבון.'));
  box.appendChild(err);

  if (isProducer && !isSystem) { var pl = el('a', 'cl-btn', 'זוגות ששיתפו אתכם'); pl.href = CFG.base + '/shared'; box.appendChild(pl); }

  var rowB = el('div', 'cl-row');
  var out = el('button', '', 'יציאה מהחשבון'); out.type = 'button'; out.id = 'clOut';
  /* לפני יציאה: שומרים הכול, ואם משהו יימחק מהמכשיר אומרים את זה קודם */
  var ask = el('div', 'cl-del'); ask.hidden = true; var askT = el('p', ''); askT.setAttribute('role', 'alert'); ask.appendChild(askT);
  var askR = el('div', 'cl-row'), go3 = el('button', 'cl-btn cl-danger', 'לצאת בכל זאת'), stay = el('button', 'cl-btn', 'להישאר');
  go3.type = stay.type = 'button'; go3.id = 'clOutYes'; go3.addEventListener('click', leave); stay.addEventListener('click', function () { ask.hidden = true; out.focus(); });
  askR.appendChild(go3); askR.appendChild(stay); ask.appendChild(askR);
  out.addEventListener('click', function () {
    out.disabled = true; out.textContent = 'שומרים לפני היציאה';
    Promise.all([window.BID_UI.flush(6000), Promise.race([photoNow(), wait(6000)])]).then(function () {
      out.disabled = false; out.textContent = 'יציאה מהחשבון';
      return exitWarn();
    }).then(function (t) {
      if (!t) { leave(); return; }
      askT.textContent = t; ask.hidden = false; stay.focus();
    });
  });
  var close = el('button', 'cl-btn', 'סגירה'); close.type = 'button';
  close.addEventListener('click', function () { d.close(); });
  rowB.appendChild(close); box.appendChild(rowB); box.appendChild(ask);

  /* מחיקה: שני שלבים, כדי שלא יקרה בטעות */
  var del = el('div', 'cl-del'); del.hidden = true;
  var delP = el('p', ''); delP.setAttribute('role', 'alert'); del.appendChild(delP);
  var delRow = el('div', 'cl-row');
  var yes = el('button', 'cl-btn cl-danger', 'כן, למחוק הכול'); yes.type = 'button'; yes.id = 'clDelYes';
  var no = el('button', 'cl-btn', 'לא למחוק'); no.type = 'button';
  no.addEventListener('click', function () { del.hidden = true; delP.textContent = ''; dl.focus(); });
  yes.addEventListener('click', function () {
    yes.disabled = true; no.disabled = true; err.hidden = true;
    /* קודם הקבצים, ורק אז החשבון. אם קובץ לא נמחק, השרת עוצר והחשבון נשאר */
    dropAll(['docs', 'bido']).then(function () { return sb.rpc('delete_my_dashboard_account'); }).then(function (r) {
      if (r.error) throw r.error;
      leave();
    }).catch(function () {
      yes.disabled = false; no.disabled = false; err.hidden = false; err.textContent = 'המחיקה לא הצליחה. נסו שוב.';
    });
  });
  delRow.appendChild(yes); delRow.appendChild(no); del.appendChild(delRow);
  box.appendChild(del);

  var foot = el('div', 'cl-foot');
  var pv = el('a', '', 'מדיניות פרטיות'); pv.href = CFG.base + '/privacy'; foot.appendChild(out); foot.appendChild(pv);
  var dl = el('button', '', 'מחיקת החשבון והנתונים'); dl.type = 'button'; dl.id = 'clDel';
  dl.addEventListener('click', function () { del.hidden = false; delP.textContent = 'למחוק את החשבון ואת כל מה ששמרתם? אי אפשר לשחזר אחר כך.'; no.focus(); });
  foot.appendChild(dl); box.appendChild(foot);

  d.appendChild(box);
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  h.tabIndex = -1; h.focus(); d.scrollTop = 0; window.BID_UI.guard();
}

window.BID_CLOUD_API = { client: function () { return sb; }, user: function () { return user; }, signIn: signIn, showGate: showGate, hideGate: hideGate, leave: leave, exit: exitAsk, el: el, switcher: switcher, uuid: uuid, putFile: putFile, getFile: getFile, dropFiles: dropFiles };

watchVersion();
if (!CFG.manual) boot();
else window.BID_CLOUD_API.boot = function (onUser) {
  /* עמוד המפיק משתמש באותה כניסה, בלי הדשבורד עצמו */
  if (!window.supabase || !CFG.url) { showGate('lib'); return; }
  showLoading(); ownOn();
  sb = window.supabase.createClient(CFG.url, CFG.key, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true } });
  sb.auth.getSession().then(function (res) {
    var s = res && res.data && res.data.session;
    if (!s) { showGate('in'); return; }
    user = s.user; onUser(sb, user);
  }).catch(function () { showGate('net'); });
  sb.auth.onAuthStateChange(function (ev) { if (ev === 'SIGNED_OUT' && user) { document.body.textContent = ''; location.replace(pageUrl()); } });
};
})();
