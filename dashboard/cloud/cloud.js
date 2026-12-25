/* Before I Do: דשבורד החתונה באתר. כניסה עם Google, שמירה בחשבון ושיתוף עם המפיק.
   הקובץ הזה רץ לפני הדשבורד: הוא מחזיק את ההפעלה עד שיודעים מי מחובר, ואז נותן לדשבורד
   את אותו ממשק שמירה שהוא מכיר (window.claude.use('db')), רק שמאחוריו יושב Supabase.
   מה שנשמר בחשבון: פרטי החתונה, התקציב, המוזמנים, המשימות, הלו"ז ותמונת הרקע.
   מסמכים שצורפו לספקים נשארים במכשיר בלבד. */
(function () {
'use strict';

var CFG = window.BID_CLOUD || {};
var LS = 'bid-wedding-v1', PHOTO = 'bid-photo-v1', SEEN = 'bid-seen', UIDK = 'bid-cloud-uid';
var COLS = 'owner_id,meta,lines,guests,tasks,schedule,client_updated_at,shared_with_producer';
var root = document.documentElement;
var rawSet = Storage.prototype.setItem, rawRemove = Storage.prototype.removeItem;

var sb = null, user = null, row = null, rowErr = null, isProducer = false;
var startFn = null, ready = false, started = false, live = false;
var pending = 0, known = 0, photoTimer = 0, lastCheck = 0;
var ov = null, acctDlg = null;

root.classList.add('cl-wait');

/* ---------- אחסון מקומי ---------- */
function ls() { try { return window.localStorage; } catch (e) { return null; } }
function lsGet(k) { try { return ls().getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { rawSet.call(ls(), k, v); return true; } catch (e) { return false; } }
function lsDel(k) { try { rawRemove.call(ls(), k); } catch (e) {} }
function readLocal() { try { var s = JSON.parse(lsGet(LS) || 'null'); return s && s.v === 1 && s.meta && Array.isArray(s.lines) ? s : null; } catch (e) { return null; } }
function wipeLocal() {
  lsDel(LS); lsDel(PHOTO); lsDel(SEEN);
  try { window.indexedDB.deleteDatabase('bid-files'); } catch (e) {}
}
function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

/* תמונת הרקע נשמרת בדשבורד ב-localStorage. כאן מקשיבים לשינוי ומעלים אותה לחשבון. */
function isLocal(s) { try { return s === window.localStorage; } catch (e) { return false; } }
Storage.prototype.setItem = function (k, v) {
  rawSet.apply(this, arguments);
  if (live && k === PHOTO && isLocal(this)) photoPush(String(v));
};
Storage.prototype.removeItem = function (k) {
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
function save(patch) {
  pending++;
  var body = { owner_id: user.id, consent_version: CFG.consent };
  Object.keys(patch).forEach(function (k) { body[k] = patch[k]; });
  var tries = 0;
  function attempt() {
    return sb.from('couple_dashboards').upsert(body, { onConflict: 'owner_id' }).then(function (res) {
      if (res.error) throw res.error;
    }).catch(function (e) {
      if (++tries < 3 && isNet(e)) return wait(tries * 1500).then(attempt);
      throw e;
    });
  }
  return attempt().then(function () {
    row = row || { owner_id: user.id, shared_with_producer: false };
    Object.keys(patch).forEach(function (k) { row[k] = patch[k]; });
    if (patch.client_updated_at) known = Math.max(known, patch.client_updated_at);
    pending--;
  }, function (e) { pending--; throw e; });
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
function pageUrl() { return location.origin + CFG.base + (CFG.page || ''); }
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

    c.appendChild(el('p', 'cl-fine', CFG.fine || 'רק אתם רואים את הנתונים שלכם. Before I Do Event רואה אותם רק אם תבחרו לשתף.'));
    var terms = el('p', 'cl-fine'); terms.appendChild(document.createTextNode('בכניסה אתם מאשרים את '));
    var ta = el('a', '', 'התנאים ומדיניות הפרטיות'); ta.href = CFG.base + '/privacy'; terms.appendChild(ta);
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
  var uid = user.id;
  var all = Promise.all([
    sb.from('couple_dashboards').select(COLS).eq('owner_id', uid).maybeSingle(),
    sb.from('couple_photos').select('photo').eq('owner_id', uid).maybeSingle(),
    sb.from('profiles').select('role').eq('id', uid).maybeSingle()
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
    isProducer = !!(a[2].data && a[2].data.role === 'producer');
    var prev = lsGet(UIDK), cloudHas = !!(row && row.meta);
    /* מכשיר ששימש חשבון אחר, או נתונים אנונימיים מול חשבון שכבר מלא: החשבון קובע */
    if ((prev && prev !== uid) || (!prev && cloudHas)) wipeLocal();
    lsSet(UIDK, uid);
    known = (row && row.client_updated_at) || 0;
    var local = readLocal();
    if (cloudHas && (!local || local.demo || known >= (local.updatedAt || 0))) {
      lsSet(LS, JSON.stringify({ v: 1, demo: false, updatedAt: known || Date.now(), meta: row.meta, lines: row.lines || [], guests: row.guests || [], tasks: row.tasks || [], schedule: row.schedule || [] }));
      lsSet(SEEN, '1');
    }
    if (cloudPhoto) lsSet(PHOTO, cloudPhoto);
    else if (lsGet(PHOTO)) { var keep = lsGet(PHOTO); setTimeout(function () { photoPush(keep); }, 0); }
    if (row) return null;
    /* כניסה ראשונה: פותחים שורה ריקה, וכך נרשם גם מועד ההסכמה לתנאים */
    return sb.from('couple_dashboards').insert({ owner_id: uid, consent_version: CFG.consent }).then(function (r) {
      if (r.error && r.error.code !== '23505') throw r.error;
      row = { owner_id: uid, shared_with_producer: false };
    });
  }).then(function () { ready = true; go(); }, function (e) {
    /* כבר עבדו כאן עם החשבון הזה ואין רשת: ממשיכים מהעותק שבמכשיר, והסנכרון יחזור בטעינה הבאה */
    if (lsGet(UIDK) === uid && readLocal()) { rowErr = e || new Error('offline'); ready = true; go(); }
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
    if (failed) { try { history.replaceState(null, '', location.pathname); } catch (e) {} }
    if (!s) { showGate(failed ? 'err' : 'in'); return null; }
    user = s.user;
    return load();
  }).catch(function () { showGate('net'); });

  sb.auth.onAuthStateChange(function (ev) {
    if (ev === 'SIGNED_OUT' && started) { try { location.replace(pageUrl()); } catch (e) {} }
  });

  /* חזרה ללשונית אחרי זמן: אם במכשיר אחר שמרו גרסה חדשה יותר, טוענים אותה */
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible' || !live || !user || pending || rowErr) return;
    if (Date.now() - lastCheck < 60000 || document.querySelector('dialog[open]')) return;
    lastCheck = Date.now();
    sb.from('couple_dashboards').select('client_updated_at').eq('owner_id', user.id).maybeSingle().then(function (r) {
      var remote = (r && r.data && r.data.client_updated_at) || 0, l = readLocal(), mine = (l && l.updatedAt) || 0;
      if (remote > Math.max(known, mine) && !pending && !document.querySelector('dialog[open]')) location.reload();
    }, function () {});
  });
}

/* ---------- החשבון: שיתוף, יציאה, מחיקה ---------- */
function leave() {
  wipeLocal(); lsDel(UIDK);
  var done = function () { location.replace(pageUrl()); };
  started = false;
  sb.auth.signOut().then(done, done);
}
function mountAccount() {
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
function openAccount() {
  if (!acctDlg) { acctDlg = el('dialog', 'cl-dlg'); acctDlg.setAttribute('aria-labelledby', 'clAcctT'); document.body.appendChild(acctDlg); }
  var d = acctDlg; d.textContent = '';
  var box = el('div', 'cl-in');
  var h = el('h3', '', 'החשבון שלכם'); h.id = 'clAcctT'; box.appendChild(h);
  box.appendChild(el('p', 'cl-mail', user.email || ''));

  var err = el('p', 'cl-err'); err.setAttribute('role', 'alert'); err.hidden = true;

  /* שיתוף עם ברק: כבוי כברירת מחדל, והזוג מחליט */
  var share = el('div', 'cl-box');
  var lab = el('label', 'cl-sw'); lab.appendChild(el('span', '', 'לשתף עם Before I Do Event'));
  var sw = el('input'); sw.type = 'checkbox'; sw.id = 'clShare'; sw.setAttribute('role', 'switch');
  sw.checked = !!(row && row.shared_with_producer);
  lab.appendChild(sw); share.appendChild(lab);
  var exp = el('small');
  var paint = function () { exp.textContent = sw.checked ? 'דלוק. Before I Do Event יכול לראות את הדשבורד שלכם, בלי לערוך. אפשר לכבות בכל רגע.' : 'כבוי. רק אתם רואים את הדשבורד.'; };
  paint(); share.appendChild(exp);
  sw.addEventListener('change', function () {
    var want = sw.checked; sw.disabled = true; err.hidden = true;
    sb.from('couple_dashboards').update({ shared_with_producer: want }).eq('owner_id', user.id).then(function (r) {
      if (r.error) throw r.error;
      if (row) row.shared_with_producer = want;
    }).catch(function () {
      sw.checked = !want; err.hidden = false; err.textContent = 'לא הצלחנו לעדכן את השיתוף. נסו שוב.';
    }).then(function () { sw.disabled = false; paint(); });
  });
  box.appendChild(share);

  box.appendChild(el('p', 'cl-note', 'מסמכים שצירפתם לספקים נשמרים רק במכשיר הזה, ולא בחשבון.'));
  box.appendChild(err);

  if (isProducer) { var pl = el('a', 'cl-btn', 'דשבורדים ששיתפו איתי'); pl.href = CFG.base + '/shared'; box.appendChild(pl); }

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
  var pv = el('a', '', 'פרטיות ותנאים'); pv.href = CFG.base + '/privacy'; foot.appendChild(pv);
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
