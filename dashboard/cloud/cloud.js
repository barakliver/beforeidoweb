/* Before I Do: דשבורד החתונה באתר. כניסה עם Google, שמירה בחשבון ושיתוף עם המפיק.
   הקובץ הזה רץ לפני הדשבורד: הוא מחזיק את ההפעלה עד שיודעים מי מחובר, ואז נותן לדשבורד
   את אותו ממשק שמירה שהוא מכיר (window.claude.use('db')), רק שמאחוריו יושב Supabase.
   מה שנשמר בחשבון: פרטי החתונה, התקציב, המוזמנים, המשימות, הלו"ז ותמונת הרקע.
   מסמכים שצורפו לספקים נשארים במכשיר בלבד. */
(function () {
'use strict';

var CFG = window.BID_CLOUD || {};
var LS = 'bid-wedding-v1', PHOTO = 'bid-photo-v1', SEEN = 'bid-seen', UIDK = 'bid-cloud-uid', BASEK = 'bid-cloud-base';
var DOCS = ['meta', 'lines', 'guests', 'tasks', 'schedule'];
var COLS = 'owner_id,meta,lines,guests,tasks,schedule,client_updated_at,rev,guest_edit_at,guest_edit_by';
var BIDO = 'before-i-do';   /* מפתח השיתוף של המפיק של המערכת. המייל שלו לא מופיע בדף */
/* ?couple=<id>: מפיק שקיבל הרשאת עריכה עובד בדשבורד של זוג */
var GUEST = (function () { try { var c = new URLSearchParams(location.search).get('couple'); return !CFG.manual && /^[0-9a-f-]{36}$/i.test(c || '') ? c : ''; } catch (e) { return ''; } })();
var root = document.documentElement;
var rawSet = Storage.prototype.setItem, rawRemove = Storage.prototype.removeItem, rawGet = Storage.prototype.getItem;
var mem = {};   /* בעריכה של זוג אחר שום דבר מהנתונים לא נשמר במכשיר של המפיק */

var sb = null, user = null, row = null, rowErr = null, isProducer = false;
var startFn = null, ready = false, started = false, live = false;
var pending = 0, known = 0, photoTimer = 0, lastCheck = 0;
var ov = null, acctDlg = null, base = null, stale = false, saveBad = false, lastTouch = 0;

root.classList.add('cl-wait');

/* ---------- אחסון מקומי ---------- */
function ls() { try { return window.localStorage; } catch (e) { return null; } }
function virt(k) { return !!GUEST && /^bid-/.test(k); }
function lsGet(k) { if (virt(k)) return k in mem ? mem[k] : null; try { return rawGet.call(ls(), k); } catch (e) { return null; } }
function lsSet(k, v) { if (virt(k)) { mem[k] = String(v); return true; } try { rawSet.call(ls(), k, v); return true; } catch (e) { return false; } }
function lsDel(k) { if (virt(k)) { delete mem[k]; return; } try { rawRemove.call(ls(), k); } catch (e) {} }
function readLocal() { try { var s = JSON.parse(lsGet(LS) || 'null'); return s && s.v === 1 && s.meta && Array.isArray(s.lines) ? s : null; } catch (e) { return null; } }
function wipeLocal() {
  lsDel(LS); lsDel(PHOTO); lsDel(SEEN); lsDel(BASEK);
  if (GUEST) return;
  try { window.indexedDB.deleteDatabase('bid-files'); } catch (e) {}
}
function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

/* תמונת הרקע נשמרת בדשבורד ב-localStorage. כאן מקשיבים לשינוי ומעלים אותה לחשבון. */
function isLocal(s) { try { return s === window.localStorage; } catch (e) { return false; } }
Storage.prototype.getItem = function (k) { return virt(k) && isLocal(this) ? lsGet(k) : rawGet.apply(this, arguments); };
Storage.prototype.setItem = function (k, v) {
  if (virt(k) && isLocal(this)) { lsSet(k, v); return; }
  rawSet.apply(this, arguments);
  if (live && k === PHOTO && isLocal(this)) photoPush(String(v));
};
Storage.prototype.removeItem = function (k) {
  if (virt(k) && isLocal(this)) { lsDel(k); return; }
  rawRemove.apply(this, arguments);
  if (live && k === PHOTO && isLocal(this)) photoPush('');
};
function photoPush(v) {
  clearTimeout(photoTimer);
  photoTimer = setTimeout(function () {
    if (!user || !sb) return;
    var q = v ? sb.from('couple_photos').upsert({ owner_id: user.id, photo: v }, { onConflict: 'owner_id' })
              : sb.from('couple_photos').delete().eq('owner_id', user.id);
    q.then(function (res) { if (res && res.error && window.console) console.warn('photo sync:', res.error.message); });
  }, 700);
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
function mergeObj(b, m, t) {
  b = b || {}; var out = {};
  Object.keys(Object.assign({}, t, m)).forEach(function (k) {
    var v = same(m[k], b[k]) ? t[k] : m[k];
    if (v !== undefined) out[k] = v;
  });
  return out;
}
function byId(a) { var o = {}; (a || []).forEach(function (x) { if (x && x.id) o[x.id] = x; }); return o; }
function merge(b, m, t) {
  if (same(t, b) || same(m, t)) return m;
  if (same(m, b)) return t;
  if (m == null || t == null) return m;
  if (!Array.isArray(m)) return mergeObj(b, m, t);
  if (!Array.isArray(t) || m.concat(t).some(function (x) { return !x || !x.id; })) return m;
  var B = byId(b), M = byId(m), T = byId(t), out = [];
  t.forEach(function (x) {
    if (M[x.id]) out.push(mergeObj(B[x.id], M[x.id], x));   /* קיים אצל שנינו */
    else if (!B[x.id]) out.push(x);                          /* הצד השני הוסיף */
  });
  m.forEach(function (x) { if (!T[x.id] && !B[x.id]) out.push(x); });   /* אני הוספתי */
  return out;
}
function docsOf(r) { var o = {}; DOCS.forEach(function (n) { o[n] = r && r[n] != null ? r[n] : null; }); return o; }
function keepBase() { lsSet(BASEK, JSON.stringify({ uid: owner(), docs: base })); }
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
    pending--; saveBad = false; paintGuest();
  }, function (e) {
    pending--; saveBad = true; paintGuest(e && e.code === 'denied');
    throw e;
  });
}
/* בחשבון יש דברים שעוד לא על המסך: מרעננים, אבל רק כשאף אחד לא באמצע משהו */
function refreshWhenIdle() {
  if (!stale || pending || saveBad || !live || Date.now() - lastTouch < 2500 || document.visibilityState !== 'visible') return;
  var a = document.activeElement;
  if (document.querySelector('dialog[open]') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox')) return;
  location.reload();
}
function checkRemote() {
  if (document.visibilityState !== 'visible' || !live || !user || pending || rowErr || !row || Date.now() - lastCheck < 15000) return;
  lastCheck = Date.now();
  sb.from('couple_dashboards').select('rev').eq('owner_id', owner()).maybeSingle().then(function (r) {
    if (r.error) return;
    if (!r.data) { if (GUEST) paintGuest(true); return; }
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

window.claude = {
  hot: { ready: function (fn) { startFn = fn; go(); }, snapshot: function () {} },
  use: function (name) { return Promise.resolve(name === 'db' ? db : name === 'user' ? userApi : null); }
};

/* ---------- מסך הכניסה ---------- */
function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
function body(fn) { if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }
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
function pageUrl() { return location.origin + CFG.base + (GUEST ? '/shared' : CFG.page || ''); }
function signIn(btn) {
  if (!sb) return;
  if (btn) { btn.disabled = true; btn.textContent = 'עוברים ל-Google'; }
  sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: pageUrl(), queryParams: { prompt: 'select_account' } } })
    .then(function (res) { if (res && res.error) throw res.error; })
    .catch(function () { showGate('err'); });
}
function showGate(state) {
  body(function () {
    var o = overlay(), c = el('div', 'cl-card');
    var logo = el('img', 'cl-logo'); logo.src = CFG.base + '/img/logo-light.png'; logo.alt = 'Before I Do Events'; logo.width = 136; logo.height = 181;
    c.appendChild(logo);
    c.appendChild(el('h1', '', CFG.title || 'דשבורד החתונה'));
    c.appendChild(el('p', 'cl-gift', 'מתנה מ-Before I Do'));
    c.appendChild(el('hr', 'cl-rule'));

    var msg = el('p', 'cl-msg'); msg.setAttribute('role', 'alert'); msg.hidden = true; c.appendChild(msg);
    if (state === 'err') { msg.hidden = false; msg.textContent = 'הכניסה לא הושלמה. נסו שוב.'; }
    if (state === 'net') { msg.hidden = false; msg.textContent = 'אין חיבור כרגע. בדקו את האינטרנט ונסו שוב.'; }
    if (state === 'lib') { msg.hidden = false; msg.textContent = 'משהו לא נטען. רעננו את העמוד ונסו שוב.'; }

    if (inApp()) {
      c.appendChild(el('p', '', 'כדי להיכנס עם Google צריך דפדפן רגיל. מתוך אינסטגרם או פייסבוק Google לא מאפשרת כניסה.'));
      var ua = navigator.userAgent || '', clean = location.host + CFG.base + (CFG.page || '');
      if (/Android/i.test(ua)) { var a1 = el('a', 'cl-go', 'לפתוח ב-Chrome'); a1.href = 'intent://' + clean + '#Intent;scheme=https;package=com.android.chrome;end'; c.appendChild(a1); }
      else if (/iPhone|iPad|iPod/i.test(ua)) { var a2 = el('a', 'cl-go', 'לפתוח ב-Safari'); a2.href = 'x-safari-https://' + clean; c.appendChild(a2); }
      var ol = el('ol', 'cl-steps');
      ol.appendChild(el('li', '', 'לוחצים על שלוש הנקודות למעלה'));
      ol.appendChild(el('li', '', 'בוחרים "פתיחה בדפדפן"'));
      c.appendChild(ol);
      var cp = el('button', 'cl-alt', 'העתקת הקישור'); cp.type = 'button';
      cp.addEventListener('click', function () {
        var done = function () { cp.textContent = 'הקישור הועתק'; };
        try { navigator.clipboard.writeText(pageUrl()).then(done, function () { cp.textContent = pageUrl(); }); } catch (e) { cp.textContent = pageUrl(); }
      });
      c.appendChild(cp);
      var any = el('button', 'cl-link', 'לנסות להיכנס מכאן בכל זאת'); any.type = 'button';
      any.addEventListener('click', function () { signIn(null); });
      c.appendChild(any);
    } else {
      c.appendChild(el('p', '', CFG.lead || 'נכנסים עם Google, והכל נשמר בחשבון שלכם ומחכה לכם בכל מכשיר.'));
      var go1 = el('button', 'cl-go', state === 'net' || state === 'lib' ? 'לנסות שוב' : 'כניסה עם Google'); go1.type = 'button'; go1.id = 'clSignIn';
      go1.addEventListener('click', function () { if (state === 'net' || state === 'lib') location.reload(); else signIn(go1); });
      c.appendChild(go1);
      if (state !== 'net' && state !== 'lib') checkProvider(go1, msg);
    }

    c.appendChild(el('p', 'cl-fine', CFG.fine || 'רק אתם רואים את הנתונים שלכם, ומי שתבחרו לשתף.'));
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
  try { startFn({}); } finally { live = true; mountAccount(); }
}

function load() {
  var uid = owner();
  var all = Promise.all([
    sb.from('couple_dashboards').select(COLS).eq('owner_id', uid).maybeSingle(),
    sb.from('couple_photos').select('photo').eq('owner_id', uid).maybeSingle(),
    sb.from('couple_shares').select('owner_id,can_edit').neq('owner_id', user.id)
  ]);
  /* מי שכבר עבד כאן עם החשבון הזה לא מחכה לרשת איטית או מנותקת: אחרי כמה שניות פותחים מהעותק שבמכשיר */
  var hasCopy = lsGet(UIDK) === uid && !!readLocal(), gaveUp = false, touched = false;
  var first = !hasCopy ? all : Promise.race([all, new Promise(function (_, rej) {
    setTimeout(function () { gaveUp = true; rej(new Error('slow')); }, navigator.onLine === false ? 0 : 3500);
  })]);
  if (hasCopy) {
    var mark = function () { touched = true; };
    document.addEventListener('pointerdown', mark, true); document.addEventListener('keydown', mark, true);
    /* הרשת חזרה אחרי שכבר פתחנו מהעותק: אם עוד לא נגעו בכלום, טוענים מחדש כדי לחזור לשמירה בחשבון */
    all.then(function (a) {
      if (!gaveUp || !started || touched || a[0].error) return;
      try { if (sessionStorage.getItem('bid-cloud-rl')) return; sessionStorage.setItem('bid-cloud-rl', '1'); } catch (e) { return; }
      location.reload();
    }, function () {});
  }
  return first.then(function (a) {
    if (a[0].error) throw a[0].error;
    row = a[0].data || null;
    var cloudPhoto = (a[1].data && a[1].data.photo) || '';
    isProducer = !!(a[2].data && a[2].data.length);   /* מישהו שיתף אותי */
    if (GUEST && (!row || !row.meta || !(a[2].data || []).some(function (x) { return x.owner_id === GUEST && x.can_edit; }))) { var de = new Error('no access'); de.code = 'denied'; throw de; }
    var prev = lsGet(UIDK), cloudHas = !!(row && row.meta);
    /* מכשיר ששימש חשבון אחר, או נתונים אנונימיים מול חשבון שכבר מלא: החשבון קובע */
    if ((prev && prev !== uid) || (!prev && cloudHas)) wipeLocal();
    lsSet(UIDK, uid);
    known = (row && row.client_updated_at) || 0;
    var local = readLocal(), old = null;
    try { old = JSON.parse(lsGet(BASEK) || 'null'); } catch (e) {}
    old = old && old.uid === uid ? old.docs : null;
    base = docsOf(row);
    if (cloudHas) {
      /* מה ששונה כאן בלי רשת מתמזג עם מה ששמור בחשבון */
      var st = {}, mine = !!(local && !local.demo && (old || known < (local.updatedAt || 0)));
      DOCS.forEach(function (n) { st[n] = mine ? merge(old ? old[n] : base[n], local[n], base[n]) : base[n]; });
      var changed = mine && DOCS.some(function (n) { return !same(st[n], base[n]); });
      lsSet(LS, JSON.stringify({ v: 1, demo: false, updatedAt: changed ? Math.max(Date.now(), known + 1) : (known || 1), meta: st.meta, lines: st.lines || [], guests: st.guests || [], tasks: st.tasks || [], schedule: st.schedule || [] }));
      lsSet(SEEN, '1');
    }
    keepBase();
    if (cloudPhoto) lsSet(PHOTO, cloudPhoto);
    else if (!GUEST && lsGet(PHOTO)) { var keep = lsGet(PHOTO); setTimeout(function () { photoPush(keep); }, 0); }
    if (row) return null;
    /* כניסה ראשונה: פותחים שורה ריקה, וכך נרשם גם מועד ההסכמה לתנאים */
    return sb.from('couple_dashboards').insert({ owner_id: uid, consent_version: CFG.consent }).then(function (r) {
      if (r.error && r.error.code !== '23505') throw r.error;
      row = { owner_id: uid, rev: 1 }; base = docsOf(row);
      return r.error ? fetchRow().then(function (x) { row = x || row; base = docsOf(row); }) : null;
    });
  }).then(function () { ready = true; go(); }, function (e) {
    /* כבר עבדו כאן עם החשבון הזה ואין רשת: ממשיכים מהעותק שבמכשיר, והסנכרון יחזור בטעינה הבאה */
    if (e && e.code === 'denied') showDenied();
    else if (lsGet(UIDK) === uid && readLocal()) { rowErr = e || new Error('offline'); ready = true; go(); }
    else showGate('net');
  });
}

function boot() {
  if (!window.supabase || !window.supabase.createClient || !CFG.url || !CFG.key) { showGate('lib'); return; }
  showLoading();
  var q = new URLSearchParams(location.search), failed = q.has('error') || q.has('error_description');
  try {
    sb = window.supabase.createClient(CFG.url, CFG.key, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true } });
  } catch (e) { showGate('lib'); return; }
  sb.auth.getSession().then(function (res) {
    var s = res && res.data && res.data.session;
    if (failed) { try { history.replaceState(null, '', location.pathname + (GUEST ? '?couple=' + GUEST : '')); } catch (e) {} }
    if (!s) { showGate(failed ? 'err' : 'in'); return null; }
    user = s.user;
    return load();
  }).catch(function () { showGate('net'); });

  sb.auth.onAuthStateChange(function (ev) {
    if (ev === 'SIGNED_OUT' && started) { try { location.replace(pageUrl()); } catch (e) {} }
  });

  /* עבודה משותפת: בודקים מדי פעם אם נשמר משהו ממקום אחר, ומרעננים כשנוח */
  document.addEventListener('visibilitychange', checkRemote);
  setInterval(checkRemote, 20000);
  setInterval(refreshWhenIdle, 1000);
  ['pointerdown', 'keydown', 'input'].forEach(function (t) { document.addEventListener(t, function () { lastTouch = Date.now(); }, true); });
  window.addEventListener('beforeunload', function (e) { if (GUEST && saveBad) { e.preventDefault(); e.returnValue = ''; } });
}

/* ---------- החשבון: שיתוף, יציאה, מחיקה ---------- */
function leave() {
  wipeLocal(); lsDel(UIDK);
  var done = function () { location.replace(pageUrl()); };
  started = false;
  sb.auth.signOut().then(done, done);
}
/* ---------- מפיק שעורך דשבורד של זוג ---------- */
var guestBar = null;
function mountGuest() {
  root.classList.add('cl-guest');
  guestBar = el('div', 'cl-gbar'); guestBar.setAttribute('role', 'status');
  var m = (row && row.meta) || {};
  guestBar.appendChild(el('b', '', 'עורכים עבור ' + (m.a || '') + ' ו' + (m.b || '')));
  guestBar.appendChild(el('span', '', ''));
  var a = el('a', 'cl-btn', 'חזרה לזוגות'); a.href = CFG.base + '/shared'; guestBar.appendChild(a);
  var w = document.querySelector('main.wrap'); w.insertBefore(guestBar, w.firstChild);
  paintGuest();
}
function paintGuest(denied) {
  if (!GUEST || !guestBar) return;
  guestBar.classList.toggle('bad', saveBad || !!denied);
  guestBar.children[1].textContent = denied ? 'אין יותר הרשאת עריכה. מה ששיניתם עכשיו לא נשמר.' : saveBad ? 'השינוי האחרון לא נשמר. בדקו את החיבור ורעננו.' : 'כל שינוי נשמר אצל הזוג.';
}
function showDenied() {
  body(function () {
    var o = overlay(), c = el('div', 'cl-card');
    c.appendChild(el('h1', '', 'אין הרשאת עריכה'));
    c.appendChild(el('p', '', 'הזוג עוד לא נתן לכם הרשאת עריכה, או שהסיר אותה.'));
    var a = el('a', 'cl-go', 'חזרה לזוגות'); a.href = CFG.base + '/shared'; c.appendChild(a); o.appendChild(c);
  });
}
function mountAccount() {
  if (GUEST) { if (user) mountGuest(); return; }
  if (!user || document.getElementById('clAcct')) return;
  var chip = document.getElementById('save');
  var b = el('button', 'cl-acct'); b.type = 'button'; b.id = 'clAcct';
  b.setAttribute('aria-label', 'החשבון שלכם');
  var mail = user.email || '';
  b.appendChild(el('i', '', (mail.charAt(0) || '♥')));
  b.appendChild(el('span', '', 'החשבון'));
  b.addEventListener('click', openAccount);
  if (chip && chip.parentNode) chip.parentNode.insertBefore(b, chip.nextSibling); else document.body.appendChild(b);
}
/* שיתוף לפי מייל. ברירת המחדל: אף אחד. הזוג מוסיף, בוחר צפייה או עריכה, ומסיר. */
function shareBox(err) {
  var box = el('div', 'cl-box'); box.id = 'clShare';
  box.appendChild(el('b', '', 'מי עוד רואה את הדשבורד'));
  var list = el('ul', 'cl-shares'), empty = el('small', '', 'כרגע רק אתם.'), items = [];
  function fail(t) { err.hidden = false; err.textContent = t || 'לא הצלחנו לעדכן את השיתוף. נסו שוב.'; }
  function run(q, then) { err.hidden = true; return q.then(function (r) { if (r.error) throw r.error; then(); draw(); }).catch(function (e) { fail(e && e.code === '23514' ? 'אי אפשר להוסיף: בדקו את המייל. אפשר לשתף עד 10 אנשים.' : ''); draw(); }); }
  function label(e) { return e === BIDO ? 'Before I Do Event' : e; }
  function level(val, name) {
    var s = el('select', 'cl-inp'); s.setAttribute('aria-label', 'הרשאה עבור ' + name);
    [['view', 'צפייה בלבד'], ['edit', 'צפייה ועריכה']].forEach(function (o) { var x = el('option', '', o[1]); x.value = o[0]; s.appendChild(x); });
    s.value = val ? 'edit' : 'view'; return s;
  }
  function T() { return sb.from('couple_shares'); }
  function add(email, edit) {
    if (items.some(function (x) { return x.email === email; })) { fail('המייל הזה כבר ברשימה.'); return Promise.resolve(); }
    return run(T().insert({ owner_id: user.id, email: email, can_edit: edit }), function () { items.push({ email: email, can_edit: edit }); inp.value = ''; });
  }
  function draw() {
    list.textContent = ''; empty.hidden = items.length > 0; quick.hidden = items.some(function (x) { return x.email === BIDO; }); link.hidden = !items.length;
    items.forEach(function (x) {
      var li = el('li'), nm = el('span', x.email === BIDO ? '' : 'cl-em', label(x.email)), s = level(x.can_edit, label(x.email));
      s.addEventListener('change', function () { var want = s.value === 'edit'; s.disabled = true; run(T().update({ can_edit: want }).eq('owner_id', user.id).eq('email', x.email), function () { x.can_edit = want; }); });
      var rm = el('button', 'cl-link', 'הסרה'); rm.type = 'button'; rm.setAttribute('aria-label', 'הסרת ' + label(x.email));
      rm.addEventListener('click', function () { rm.disabled = true; run(T().delete().eq('owner_id', user.id).eq('email', x.email), function () { items.splice(items.indexOf(x), 1); }); });
      li.appendChild(nm); li.appendChild(s); li.appendChild(rm); list.appendChild(li);
    });
  }
  box.appendChild(empty); box.appendChild(list);
  var form = el('form', 'cl-add'); form.noValidate = true;
  var lb = el('label', '', 'לשתף עם מפיק או מישהו קרוב, לפי מייל'); lb.htmlFor = 'clEmail'; form.appendChild(lb);
  var inp = el('input', 'cl-inp'); inp.id = 'clEmail'; inp.type = 'email'; inp.dir = 'ltr'; inp.placeholder = 'name@gmail.com'; inp.autocomplete = 'off'; form.appendChild(inp);
  var lv = level(false, 'המייל החדש'); lv.id = 'clLevel'; form.appendChild(lv);
  var ok = el('button', 'cl-btn cl-pri', 'שיתוף'); ok.type = 'submit'; ok.id = 'clAdd'; form.appendChild(ok);
  form.addEventListener('submit', function (e) {
    e.preventDefault(); var v = inp.value.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { fail('כתבו כתובת מייל מלאה.'); inp.focus(); return; }
    if (v === String(user.email || '').toLowerCase()) { fail('זה המייל שלכם. כתבו את המייל של מי שרוצים לשתף.'); return; }
    ok.disabled = true; add(v, lv.value === 'edit').then(function () { ok.disabled = false; });
  });
  box.appendChild(form);
  var quick = el('button', 'cl-btn', 'לשתף עם Before I Do Event'); quick.type = 'button'; quick.id = 'clQuick';
  quick.addEventListener('click', function () { quick.disabled = true; add(BIDO, lv.value === 'edit').then(function () { quick.disabled = false; }); });
  box.appendChild(quick);
  var link = el('button', 'cl-btn', 'העתקת קישור לשליחה'); link.type = 'button'; link.id = 'clCopy';
  link.addEventListener('click', function () { var u = location.origin + CFG.base + '/shared'; try { navigator.clipboard.writeText(u).then(function () { link.textContent = 'הקישור הועתק'; }, function () { link.textContent = u; }); } catch (e) { link.textContent = u; } });
  box.appendChild(link);
  box.appendChild(el('small', '', 'הם נכנסים עם Google באותו מייל בדיוק. הם יראו הכל: תקציב, ספקים, מוזמנים ותמונה. לא נשלחת להם הודעה, אז שלחו להם את הקישור. אפשר להסיר בכל רגע.'));
  quick.hidden = link.hidden = true;
  T().select('email,can_edit').eq('owner_id', user.id).order('created_at').then(function (r) { if (r.error) throw r.error; items = r.data || []; draw(); }).catch(function () { fail('לא הצלחנו לטעון את רשימת השיתוף.'); });
  return box;
}
function openAccount() {
  if (!acctDlg) { acctDlg = el('dialog', 'cl-dlg'); acctDlg.setAttribute('aria-labelledby', 'clAcctT'); document.body.appendChild(acctDlg); }
  var d = acctDlg; d.textContent = '';
  var box = el('div', 'cl-in');
  var h = el('h3', '', 'החשבון שלכם'); h.id = 'clAcctT'; box.appendChild(h);
  box.appendChild(el('p', 'cl-mail', user.email || ''));

  var err = el('p', 'cl-err'); err.setAttribute('role', 'alert'); err.hidden = true;

  box.appendChild(shareBox(err));
  if (row && row.guest_edit_at) box.appendChild(el('p', 'cl-note', 'עריכה אחרונה של מי ששיתפתם: ' + (row.guest_edit_by || '') + ', ' + new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(row.guest_edit_at))));

  box.appendChild(el('p', 'cl-note', 'מסמכים שצירפתם לספקים נשמרים רק במכשיר הזה, ולא בחשבון.'));
  box.appendChild(err);

  if (isProducer) { var pl = el('a', 'cl-btn', 'זוגות ששיתפו איתי'); pl.href = CFG.base + '/shared'; box.appendChild(pl); }

  var rowB = el('div', 'cl-row');
  var out = el('button', 'cl-btn', 'יציאה מהחשבון'); out.type = 'button'; out.id = 'clOut';
  out.addEventListener('click', function () {
    out.disabled = true; out.textContent = 'יוצאים';
    var t0 = Date.now();
    (function tick() { if (pending && Date.now() - t0 < 4000) setTimeout(tick, 150); else leave(); })();
  });
  var close = el('button', 'cl-btn cl-pri', 'סגירה'); close.type = 'button';
  close.addEventListener('click', function () { d.close(); });
  rowB.appendChild(out); rowB.appendChild(close); box.appendChild(rowB);

  /* מחיקה: שני שלבים, כדי שלא יקרה בטעות */
  var del = el('div', 'cl-del'); del.hidden = true;
  del.appendChild(el('p', '', 'למחוק את החשבון ואת כל מה ששמרתם? אי אפשר לשחזר אחר כך.'));
  var delRow = el('div', 'cl-row');
  var yes = el('button', 'cl-btn cl-danger', 'כן, למחוק הכל'); yes.type = 'button'; yes.id = 'clDelYes';
  var no = el('button', 'cl-btn', 'לא למחוק'); no.type = 'button';
  no.addEventListener('click', function () { del.hidden = true; });
  yes.addEventListener('click', function () {
    yes.disabled = true; no.disabled = true; err.hidden = true;
    sb.rpc('delete_my_dashboard_account').then(function (r) {
      if (r.error) throw r.error;
      leave();
    }).catch(function () {
      yes.disabled = false; no.disabled = false; err.hidden = false; err.textContent = 'המחיקה לא הצליחה. נסו שוב.';
    });
  });
  delRow.appendChild(yes); delRow.appendChild(no); del.appendChild(delRow);
  box.appendChild(del);

  var foot = el('div', 'cl-foot');
  var pv = el('a', '', 'מדיניות פרטיות'); pv.href = CFG.base + '/privacy'; foot.appendChild(pv);
  var dl = el('button', '', 'מחיקת החשבון והנתונים'); dl.type = 'button'; dl.id = 'clDel';
  dl.addEventListener('click', function () { del.hidden = false; yes.focus(); });
  foot.appendChild(dl); box.appendChild(foot);

  d.appendChild(box);
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  close.focus();
}

window.BID_CLOUD_API = { client: function () { return sb; }, user: function () { return user; }, signIn: signIn, showGate: showGate, hideGate: hideGate, leave: leave, el: el };

if (!CFG.manual) boot();
else window.BID_CLOUD_API.boot = function (onUser) {
  /* עמוד המפיק משתמש באותה כניסה, בלי הדשבורד עצמו */
  if (!window.supabase || !CFG.url) { showGate('lib'); return; }
  showLoading();
  sb = window.supabase.createClient(CFG.url, CFG.key, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true } });
  sb.auth.getSession().then(function (res) {
    var s = res && res.data && res.data.session;
    if (!s) { showGate('in'); return; }
    user = s.user; onUser(sb, user);
  }).catch(function () { showGate('net'); });
};
})();
