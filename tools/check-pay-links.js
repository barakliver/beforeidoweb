#!/usr/bin/env node
// Check that the Grow payment links are alive.
//
//   node tools/check-pay-links.js
//
// A dead payment link is the quietest way this site can fail. Nothing looks
// broken: the pages build, the buttons react, the checkout walks through all
// three steps — and the last click lands on "עמוד לא פעיל". No error reaches
// us, the order simply never arrives, and the only signal is an absence.
//
// Grow answers 200 for a dead link too, so the status code proves nothing.
// What it does change is the page title, and that is what we read.
//
// Exits non-zero when any link is dead, so it can gate a deploy or run from
// a scheduled job.

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');

// Titles Grow serves instead of a payment form. Matched on the title alone:
// the body of those pages also carries the site chrome, so a substring search
// over the whole document would be looser than it looks.
const DEAD_TITLES = [
  'עמוד לא פעיל',            // the page exists but is switched off or expired
  'לא נמצאה בקשת תשלום',     // no such payment request — deleted or wrong id
];

// ── where the links live ────────────────────────────────────────────────────
// Read from build-site.js rather than copied here, so this cannot drift from
// what the build actually writes into the pages.
//
// Every link literal in the file, not the shape they are arranged in: an
// earlier version parsed the PAY object, and the moment the two keys were
// pointed at one shared constant it quietly found nothing and checked only
// the built pages. A check that stops checking without saying so is worse
// than no check.
function payLinks() {
  const src = fs.readFileSync(path.join(ROOT, 'tools', 'build-site.js'), 'utf8');
  const urls = [...src.matchAll(/https:\/\/pay\.grow\.link\/[^'"\s]+/g)].map(m => m[0]);
  if (!urls.length) {
    console.error('no payment link found in tools/build-site.js — has it moved?');
    process.exit(2);
  }
  return [...new Set(urls)];
}

// Every built page that carries a link, so a stale build is caught too: the
// source can be fixed and the deployed HTML still point at the dead one.
function linksInBuiltPages() {
  const found = new Map();
  const walk = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!['node_modules', '.git', 'assets', 'tools'].includes(entry.name)) walk(p);
      } else if (entry.name.endsWith('.html')) {
        for (const [url] of fs.readFileSync(p, 'utf8').matchAll(/https:\/\/pay\.grow\.link\/[^"'\s<)]+/g)) {
          if (!found.has(url)) found.set(url, []);
          found.get(url).push(path.relative(ROOT, p));
        }
      }
    }
  };
  walk(ROOT);
  return found;
}

// ── asking Grow ─────────────────────────────────────────────────────────────
function fetchTitle(url) {
  const r = spawnSync('curl', [
    '-sS', '-L', '--max-redirs', '5', '--max-time', '25',
    '-w', '\n@@STATUS:%{http_code}', url,
  ], { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });

  if (r.error && r.error.code === 'ENOENT') {
    console.error('curl is not installed; this check needs it.');
    process.exit(2);
  }
  if (r.status !== 0) return { error: (r.stderr || '').trim() || `curl exited ${r.status}` };

  const body = r.stdout || '';
  const status = (body.match(/@@STATUS:(\d+)\s*$/) || [])[1];
  const title = (body.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1];
  return { status, title: (title || '').replace(/\s+/g, ' ').trim() };
}

function classify(res) {
  if (res.error) return { ok: false, why: res.error };
  if (res.status !== '200') return { ok: false, why: `HTTP ${res.status}` };
  const dead = DEAD_TITLES.find(t => res.title.includes(t));
  if (dead) return { ok: false, why: `Grow says "${dead}"` };
  // We do not know what every live page is titled, so a page that is not one
  // of the known failures counts as alive — and its title is printed, because
  // the only person who can confirm it is the right product is a human.
  return { ok: true, why: res.title ? `"${res.title}"` : 'no title, but not a known failure page' };
}

// ── run ─────────────────────────────────────────────────────────────────────
const configured = payLinks();
const inPages = linksInBuiltPages();
const seen = new Map();   // url → label
for (const url of configured) seen.set(url, 'build-site.js');
for (const url of inPages.keys()) {
  seen.set(url, seen.has(url) ? 'build-site.js + built pages' : 'built pages only');
}

console.log(`checking ${seen.size} payment link(s)\n`);

let failed = 0;
for (const [url, label] of seen) {
  const verdict = classify(fetchTitle(url));
  const pages = inPages.get(url) || [];
  console.log(`${verdict.ok ? 'ok     ' : 'DEAD   '} ${label}`);
  console.log(`        ${url}`);
  console.log(`        ${verdict.why}`);
  if (pages.length) console.log(`        on: ${[...new Set(pages)].join(', ')}`);
  else console.log('        not in any built page — rebuild before deploying');
  console.log('');
  if (!verdict.ok) failed++;
}

// A link that no page carries is not reported as a failure: it is either an
// old one left in a file we do not build from, or a new one not yet built in.
if (failed) {
  console.log(`${failed} of ${seen.size} payment link(s) will not take money.`);
  console.log('Fix in Grow (the page may only need switching back on), then run this again.');
  process.exit(1);
}
console.log('every payment link answers with a live page.');
